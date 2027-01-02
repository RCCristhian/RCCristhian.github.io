// Se genera desde control-finanzas (npm run cuentas). No editar a mano.
// src/utils/format.ts
function roundMoney(val) {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}
function convertCurrency(amount, from, to, settings) {
  if (from === to) return roundMoney(amount);
  const fromRate = settings.ratesPerUsd[from] || 1;
  const toRate = settings.ratesPerUsd[to] || 1;
  const inUsd = amount / fromRate;
  return roundMoney(inUsd * toRate);
}
function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function addPeriodToDate(isoDate, frequency) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const addMonths = (n) => {
    const lastDay = new Date(y, m - 1 + n + 1, 0).getDate();
    date.setFullYear(y, m - 1 + n, Math.min(d, lastDay));
  };
  if (frequency === "weekly") date.setDate(date.getDate() + 7);
  else if (frequency === "biweekly") date.setDate(date.getDate() + 15);
  else if (frequency === "monthly") addMonths(1);
  else if (frequency === "bimonthly") addMonths(2);
  else if (frequency === "yearly") addMonths(12);
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, "0");
  const nd = String(date.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

// src/utils/recurring.ts
var isInstallmentBill = (b) => typeof b.remainingInstallments === "number" && b.remainingInstallments > 0;
var groupOf = (b) => isInstallmentBill(b) ? "cuotas" : b.categoryId === "cat_subscriptions" ? "subs" : "fixed";

// src/utils/salary.ts
var canAuto = (frequency) => frequency === "monthly" || frequency === "biweekly";
function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
function payDates(src, month) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return [...new Set(src.payDays.map((d) => `${month}-${String(Math.min(d, last)).padStart(2, "0")}`))].sort();
}

// src/utils/free.ts
function datesIn(b, month, isNow) {
  let date = b.dueDate;
  let n = 0;
  const cuotas = groupOf(b) === "cuotas" ? b.remainingInstallments || 0 : Infinity;
  for (let i = 0; i < 600 && i < cuotas && date.slice(0, 7) <= month; i++) {
    if (isNow || date.slice(0, 7) === month) n++;
    if (b.frequency === "once") break;
    date = addPeriodToDate(date, b.frequency);
  }
  return n;
}
function payDaysLeft(s, data, month) {
  const got = data.transactions.filter((t) => t.type === "income" && t.incomeSourceId === s.id);
  const dates = payDates(s, month);
  if (s.autoFrom)
    return dates.filter((d) => d > s.autoFrom && !got.some((t) => t.date >= addDays(d, -5) && t.date <= addDays(d, 5)));
  return dates.slice(got.filter((t) => t.date.startsWith(month)).length);
}
function freeOfMonth(data, month, today) {
  const main = data.settings.primaryCurrency;
  const toMain = (n, cur) => convertCurrency(n, cur, main, data.settings);
  const isNow = month === today.slice(0, 7);
  const fixed = { subs: 0, fixed: 0, cuotas: 0 };
  const bills = new Map(data.bills.map((b) => [b.id, b]));
  let got = 0;
  let coming = 0;
  let unpaid = 0;
  let other = 0;
  let nextPay;
  for (const t of data.transactions) {
    if (!t.date.startsWith(month)) continue;
    const v = toMain(t.amount, t.currency);
    if (t.type === "income") got += v;
    else if (t.type === "expense") {
      if (!t.billId) other += v;
      else {
        const b = bills.get(t.billId);
        const group = b?.totalInstallments || typeof b?.remainingInstallments === "number" ? "cuotas" : t.categoryId === "cat_subscriptions" ? "subs" : "fixed";
        fixed[group] += v;
      }
    }
  }
  for (const b of data.bills) {
    if (b.status !== "pending") continue;
    const v = toMain(b.amount, b.currency) * datesIn(b, month, isNow);
    fixed[groupOf(b)] += v;
    unpaid += v;
  }
  for (const s of data.incomeSources) {
    if (!s.active) continue;
    if (canAuto(s.frequency)) {
      for (const date of payDaysLeft(s, data, month)) {
        coming += toMain(s.amount, s.currency);
        if (!nextPay || date < nextPay.date) nextPay = { name: s.name, date };
      }
    } else if (s.frequency === "weekly") {
      const had = data.transactions.filter((t) => t.incomeSourceId === s.id && t.type === "income" && t.date.startsWith(month)).reduce((a, t) => a + toMain(t.amount, t.currency), 0);
      coming += Math.max(0, toMain(s.amount, s.currency) * 52 / 12 - had);
    }
  }
  const out = fixed.subs + fixed.fixed + fixed.cuotas + other;
  return {
    got: roundMoney(got),
    coming: roundMoney(coming),
    nextPay,
    fixed: { subs: roundMoney(fixed.subs), fixed: roundMoney(fixed.fixed), cuotas: roundMoney(fixed.cuotas) },
    unpaid: roundMoney(unpaid),
    other: roundMoney(other),
    free: roundMoney(got + coming - out)
  };
}

// src/utils/worth.ts
function worthOf(data, accounts = data.accounts) {
  const primary = data.settings.primaryCurrency;
  const toMain = (n, cur) => convertCurrency(n, cur, primary, data.settings);
  const other = /* @__PURE__ */ new Map();
  let assets = 0;
  let debts = 0;
  for (const a of accounts) {
    if (a.includeInNetWorth === false) continue;
    if (a.type === "credit_card") debts += toMain(a.balance, a.currency);
    else if (a.currency === primary) assets += a.balance;
    else other.set(a.currency, (other.get(a.currency) || 0) + a.balance);
  }
  for (const d of data.debts)
    if (d.direction === "i_owe") debts += toMain(Math.max(0, d.totalAmount - d.paidAmount), d.currency);
  return {
    main: roundMoney(assets - debts),
    assets: roundMoney(assets),
    debts: roundMoney(debts),
    other: [...other].map(([currency, amount]) => ({ currency, amount: roundMoney(amount) })).filter((x) => Math.abs(x.amount) >= 0.01)
  };
}

// src/utils/forecast.ts
function usualDaily(data, month, today) {
  const first = data.transactions.reduce((a, t) => t.date < a ? t.date : a, "9999");
  const full = [1, 2, 3].map((n) => shiftMonth(month, -n)).filter((m) => first <= `${m}-03`);
  const average = full.length ? full.reduce((a, m) => a + freeOfMonth(data, m, today).other, 0) / full.length : 0;
  return roundMoney(Math.max(average, freeOfMonth(data, month, today).other));
}
function forecast(data, netWorth, today) {
  const month = today.slice(0, 7);
  const spent = freeOfMonth(data, month, today).other;
  const own = typeof data.settings.dailyEstimate === "number";
  const usual = own ? data.settings.dailyEstimate : usualDaily(data, month, today);
  const build = (key, start, daily) => {
    const income = freeOfMonth(data, key, today).coming;
    const { fixed } = freeOfMonth({ ...data, transactions: [] }, key, today);
    const out = roundMoney(fixed.subs + fixed.fixed + fixed.cuotas + daily);
    return { month: key, start: roundMoney(start), income, fixed, daily, out, end: roundMoney(start + income - out) };
  };
  const a = build(month, netWorth, roundMoney(Math.max(0, usual - spent)));
  return { months: [a, build(shiftMonth(month, 1), a.end, usual)], spent, usual, own };
}

// src/utils/autopay.ts
var SINCE = "2027-01-02";
var startOf = (b) => b.autoFrom ?? (groupOf(b) === "subs" ? SINCE : "");
var isAutoBill = (b) => startOf(b) !== "";
var paysAlone = (b) => b.status === "pending" && isAutoBill(b) && b.dueDate >= startOf(b);

// src/utils/docs.ts
var DOC_KINDS = [
  { id: "warranty", label: "Garantía", icon: "🧾", remind: 30, hint: "Ej. Laptop, refrigeradora" },
  { id: "id", label: "Documento", icon: "🪪", remind: 60, hint: "Ej. DNI, pasaporte, brevete" },
  { id: "insurance", label: "Seguro", icon: "🛡️", remind: 30, hint: "Ej. SOAT, seguro de salud" },
  { id: "domain", label: "Dominio o web", icon: "🌐", remind: 30, hint: "Ej. mi página web" },
  { id: "license", label: "Licencia", icon: "🔑", remind: 30, hint: "Ej. programa, antivirus" },
  { id: "other", label: "Otro", icon: "📄", remind: 30, hint: "Ej. contrato de alquiler" }
];
var kindOf = (d) => DOC_KINDS.find((k) => k.id === d.kind) || DOC_KINDS[DOC_KINDS.length - 1];
var dayNumber = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
var daysLeft = (d, today) => dayNumber(d.expires) - dayNumber(today);
function leftText(d, today) {
  const n = daysLeft(d, today);
  const abs = Math.abs(n);
  const many = (v, one, more) => `${v} ${v === 1 ? one : more}`;
  const span = abs < 60 ? many(abs, "día", "días") : abs < 730 ? many(Math.floor(abs / 30.44), "mes", "meses") : many(Math.floor(abs / 365.25), "año", "años");
  return n === 0 ? "Vence hoy" : n === 1 ? "Vence mañana" : n > 0 ? `Vence en ${span}` : n === -1 ? "Venció ayer" : `Venció hace ${span}`;
}
export {
  daysLeft,
  forecast,
  freeOfMonth,
  kindOf,
  leftText,
  paysAlone,
  worthOf
};
