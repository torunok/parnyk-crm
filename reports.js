const $ = (id) => document.getElementById(id);

const els = {
  reportPeriod: $("reportPeriod"),
  reportValue: $("reportValue"),
  reportFrom: $("reportFrom"),
  reportTo: $("reportTo"),
  backupLink: $("backupLink"),
  printReports: $("printReports"),
  reportTotal: $("reportTotal"),
  reportCount: $("reportCount"),
  reportQty: $("reportQty"),
  reportAvg: $("reportAvg"),
  byProduct: $("byProduct"),
  byCustomer: $("byCustomer"),
  byPayment: $("byPayment"),
  byDay: $("byDay"),
  toast: $("toast"),
};

const state = {
  settings: { currency: "грн" },
  report: { summary: {}, by_product: [], by_customer: [], by_payment: [], by_day: [] },
};

function todayParts() {
  const now = new Date();
  return { year: String(now.getFullYear()), month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}` };
}

function fmtMoney(value) {
  return Number(value || 0).toLocaleString("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (state.settings.currency || "грн");
}

function fmtQty(value) {
  return Number(value || 0).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
}

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2200);
}

async function api(path, options = {}) {
  if (window.GreenhouseCloud?.enabled) return window.GreenhouseCloud.api(path, options);
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || "Помилка запиту");
  return data;
}

function reportParams() {
  const params = new URLSearchParams({ period: els.reportPeriod.value });
  if (els.reportPeriod.value === "month") params.set("value", els.reportValue.value || todayParts().month);
  if (els.reportPeriod.value === "year") params.set("value", todayParts().year);
  if (els.reportPeriod.value === "custom") {
    if (els.reportFrom.value) params.set("from", els.reportFrom.value);
    if (els.reportTo.value) params.set("to", els.reportTo.value);
  }
  return params;
}

async function loadReport() {
  const [settingsData, report] = await Promise.all([
    api("/api/state"),
    api(`/api/reports?${reportParams().toString()}`),
  ]);
  state.settings = settingsData.settings || state.settings;
  state.report = report;
  render();
}

function render() {
  const s = state.report.summary || {};
  els.reportTotal.textContent = fmtMoney(s.total);
  els.reportCount.textContent = s.count || 0;
  els.reportQty.textContent = fmtQty(s.quantity);
  els.reportAvg.textContent = fmtMoney(s.average);
  renderList(els.byProduct, state.report.by_product || []);
  renderList(els.byCustomer, state.report.by_customer || []);
  renderList(els.byPayment, state.report.by_payment || []);
  renderList(els.byDay, state.report.by_day || []);
}

function renderList(root, rows) {
  if (!rows.length) {
    root.innerHTML = `<p class="empty">Немає даних за цей період</p>`;
    return;
  }
  root.innerHTML = rows.slice(0, 12).map((row) => `<div class="report-row">
    <span>${escapeHtml(row.label)}</span>
    <strong>${fmtMoney(row.total)}</strong>
    <small>${row.count || 0} продажів · ${fmtQty(row.quantity || 0)}</small>
  </div>`).join("");
}

async function downloadBackup(event) {
  if (!window.GreenhouseCloud?.enabled) return;
  event.preventDefault();
  try {
    const data = await api("/api/backup.json");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `greenhouse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    showToast(err.message);
  }
}

function bind() {
  els.reportValue.value = todayParts().month;
  [els.reportPeriod, els.reportValue, els.reportFrom, els.reportTo].forEach((el) => {
    el.addEventListener("change", () => loadReport().catch((err) => showToast(err.message)));
  });
  els.backupLink.addEventListener("click", downloadBackup);
  els.printReports.addEventListener("click", () => window.print());
}

bind();
loadReport().catch((err) => showToast(err.message));
