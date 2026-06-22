const $ = (id) => document.getElementById(id);

const els = {
  auditList: $("auditList"),
  deletedList: $("deletedList"),
  toast: $("toast"),
};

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

function fmtDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("uk-UA");
}

async function loadActivity() {
  const data = await api("/api/activity");
  renderAudit(data.audit || []);
  renderDeleted(data.deleted_sales || []);
}

function renderAudit(rows) {
  if (!rows.length) {
    els.auditList.innerHTML = `<p class="empty">Журнал поки порожній</p>`;
    return;
  }
  els.auditList.innerHTML = rows.map((row) => `<div class="activity-row">
    <strong>${escapeHtml(row.label || row.action)}</strong>
    <span>${escapeHtml(actionLabel(row.action))}</span>
    <small>${escapeHtml(fmtDate(row.time || row.created_at))}</small>
  </div>`).join("");
}

function renderDeleted(rows) {
  if (!rows.length) {
    els.deletedList.innerHTML = `<p class="empty">Видалених рядків немає</p>`;
    return;
  }
  els.deletedList.innerHTML = rows.map((row) => `<div class="activity-row activity-row--action">
    <div>
      <strong>${escapeHtml(row.customer)} · ${escapeHtml(row.product)}</strong>
      <span>${escapeHtml(row.date)} · ${escapeHtml(row.quantity)} ${escapeHtml(row.unit)} · ${escapeHtml(row.total)} грн</span>
      <small>Видалено: ${escapeHtml(fmtDate(row.deleted_at))}</small>
    </div>
    <button class="button button--quiet restore-sale" data-id="${escapeHtml(row.id)}" type="button">Відновити</button>
  </div>`).join("");
}

function actionLabel(action) {
  return {
    "sale.create": "Додано продаж",
    "sale.update": "Оновлено продаж",
    "sale.delete": "Видалено продаж",
    "sale.restore": "Відновлено продаж",
    "invoice.delete": "Видалено накладну",
    "products.update": "Оновлено товари",
    "settings.update": "Оновлено налаштування",
  }[action] || action;
}

async function restoreSale(id) {
  try {
    await api("/api/sale/restore", { method: "POST", body: JSON.stringify({ id }) });
    showToast("Рядок відновлено");
    loadActivity().catch((err) => showToast(err.message));
  } catch (err) {
    showToast(err.message);
  }
}

els.deletedList.addEventListener("click", (event) => {
  const btn = event.target.closest(".restore-sale");
  if (btn) restoreSale(btn.dataset.id);
});

loadActivity().catch((err) => showToast(err.message));
