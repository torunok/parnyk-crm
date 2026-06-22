const $ = (id) => document.getElementById(id);

const els = {
  archivePeriod: $("archivePeriod"),
  archiveSort: $("archiveSort"),
  archiveSortBy: $("archiveSortBy"),
  quickRange: $("quickRange"),
  archiveFrom: $("archiveFrom"),
  archiveTo: $("archiveTo"),
  archiveSearch: $("archiveSearch"),
  filterCustomer: $("filterCustomer"),
  filterProduct: $("filterProduct"),
  filterPayment: $("filterPayment"),
  filterMinTotal: $("filterMinTotal"),
  filterMaxTotal: $("filterMaxTotal"),
  reportMonth: $("reportMonth"),
  reportYear: $("reportYear"),
  customerOptions: $("customerOptions"),
  productOptions: $("productOptions"),
  activeFilters: $("activeFilters"),
  csvFiltered: $("csvFiltered"),
  csvMonth: $("csvMonth"),
  csvYear: $("csvYear"),
  archiveReset: $("archiveReset"),
  rollupMonthLabel: $("rollupMonthLabel"),
  rollupMonthTotal: $("rollupMonthTotal"),
  rollupMonthInvoices: $("rollupMonthInvoices"),
  rollupMonthCount: $("rollupMonthCount"),
  rollupYearLabel: $("rollupYearLabel"),
  rollupYearTotal: $("rollupYearTotal"),
  rollupYearInvoices: $("rollupYearInvoices"),
  rollupYearCount: $("rollupYearCount"),
  rollupAllTotal: $("rollupAllTotal"),
  rollupAllInvoices: $("rollupAllInvoices"),
  rollupAllCount: $("rollupAllCount"),
  archiveTotal: $("archiveTotal"),
  archiveCount: $("archiveCount"),
  archiveGroups: $("archiveGroups"),
  archiveInvoices: $("archiveInvoices"),
  printArchive: $("printArchive"),
  toast: $("toast"),
};

const state = {
  settings: { currency: "грн", business_name: "Парник", owner_line: "" },
  archive: { groups: [], summary: {}, rollups: {}, count_groups: 0, options: {} },
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fmtMoney(value) {
  const n = Number(value || 0);
  return n.toLocaleString("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (state.settings.currency || "грн");
}

function fmtQty(value) {
  return Number(value || 0).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2200);
}

function todayParts() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return { year: String(yyyy), month: `${yyyy}-${mm}` };
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function setQuickRange(value) {
  const now = new Date();
  const start = new Date(now);
  const end = new Date(now);
  if (value === "today") {
    // already today
  } else if (value === "yesterday") {
    start.setDate(start.getDate() - 1);
    end.setDate(end.getDate() - 1);
  } else if (value === "7d") {
    start.setDate(start.getDate() - 6);
  } else if (value === "30d") {
    start.setDate(start.getDate() - 29);
  } else if (value === "this_month") {
    start.setDate(1);
  } else if (value === "last_month") {
    start.setMonth(start.getMonth() - 1, 1);
    end.setDate(1);
    end.setDate(0);
  } else if (value === "this_year") {
    start.setMonth(0, 1);
  } else {
    return;
  }
  els.archiveFrom.value = isoDate(start);
  els.archiveTo.value = isoDate(end);
}

async function api(path, options = {}) {
  if (window.GreenhouseCloud?.enabled) {
    return window.GreenhouseCloud.api(path, options);
  }
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || "Помилка запиту");
  return data;
}

function groupLabel(group) {
  if (els.archivePeriod.value === "month") {
    const [year, month] = String(group.key).split("-");
    return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("uk-UA", { month: "long", year: "numeric" });
  }
  if (els.archivePeriod.value === "year") return String(group.key);
  return String(group.key).split("-").reverse().join(".");
}

function monthLabel(value) {
  const [year, month] = String(value || "").split("-");
  if (!year || !month) return "Цей місяць";
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("uk-UA", { month: "long", year: "numeric" });
}

async function loadArchive() {
  const params = new URLSearchParams({
    period: els.archivePeriod.value,
    sort: els.archiveSort.value,
    sort_by: els.archiveSortBy.value,
  });
  if (els.archiveFrom.value) params.set("from", els.archiveFrom.value);
  if (els.archiveTo.value) params.set("to", els.archiveTo.value);
  if (els.archiveSearch.value.trim()) params.set("search", els.archiveSearch.value.trim());
  if (els.filterCustomer.value.trim()) params.set("customer", els.filterCustomer.value.trim());
  if (els.filterProduct.value.trim()) params.set("product", els.filterProduct.value.trim());
  if (els.filterPayment.value) params.set("payment", els.filterPayment.value);
  if (els.filterMinTotal.value) params.set("min_total", els.filterMinTotal.value);
  if (els.filterMaxTotal.value) params.set("max_total", els.filterMaxTotal.value);

  const [settingsData, archiveData] = await Promise.all([
    api("/api/state"),
    api(`/api/archive?${params.toString()}`),
  ]);
  state.settings = settingsData.settings || state.settings;
  state.archive = {
    groups: archiveData.groups || [],
    summary: archiveData.summary || {},
    rollups: archiveData.rollups || {},
    count_groups: archiveData.count_groups || 0,
    options: archiveData.options || {},
  };
  render();
}

function render() {
  const archive = state.archive;
  els.archiveTotal.textContent = fmtMoney(archive.summary.total || 0);
  els.archiveCount.textContent = archive.summary.count || 0;
  els.archiveGroups.textContent = archive.count_groups || 0;
  renderRollups();
  renderOptions();
  renderActiveFilters();

  if (!archive.groups.length) {
    els.archiveInvoices.innerHTML = `<article class="invoice invoice--archive"><p class="empty">Збережених накладних за вибраними фільтрами немає</p></article>`;
    return;
  }

  els.archiveInvoices.innerHTML = archive.groups.map((group) => invoiceMarkup(group)).join("");
}

function renderRollups() {
  const rollups = state.archive.rollups || {};
  const month = rollups.month || {};
  const year = rollups.year || {};
  const all = rollups.all || {};
  els.rollupMonthLabel.textContent = monthLabel(rollups.month_label);
  els.rollupMonthTotal.textContent = fmtMoney(month.total || 0);
  els.rollupMonthInvoices.textContent = month.invoices || 0;
  els.rollupMonthCount.textContent = month.count || 0;
  els.rollupYearLabel.textContent = rollups.year_label ? `${rollups.year_label} рік` : "Цей рік";
  els.rollupYearTotal.textContent = fmtMoney(year.total || 0);
  els.rollupYearInvoices.textContent = year.invoices || 0;
  els.rollupYearCount.textContent = year.count || 0;
  els.rollupAllTotal.textContent = fmtMoney(all.total || 0);
  els.rollupAllInvoices.textContent = all.invoices || 0;
  els.rollupAllCount.textContent = all.count || 0;
}

function updateCsvLinks() {
  const filtered = new URLSearchParams({ period: "custom" });
  if (els.archiveFrom.value) filtered.set("from", els.archiveFrom.value);
  if (els.archiveTo.value) filtered.set("to", els.archiveTo.value);
  if (els.filterCustomer.value.trim()) filtered.set("customer", els.filterCustomer.value.trim());
  if (els.filterProduct.value.trim()) filtered.set("product", els.filterProduct.value.trim());
  if (els.filterPayment.value) filtered.set("payment", els.filterPayment.value);
  if (els.filterMinTotal.value) filtered.set("min_total", els.filterMinTotal.value);
  if (els.filterMaxTotal.value) filtered.set("max_total", els.filterMaxTotal.value);
  els.csvFiltered.href = `api/report.csv?${filtered.toString()}`;

  const month = els.reportMonth.value || todayParts().month;
  const year = els.reportYear.value || todayParts().year;
  els.csvMonth.href = `api/report.csv?period=month&value=${encodeURIComponent(month)}`;
  els.csvYear.href = `api/report.csv?period=year&value=${encodeURIComponent(year)}`;
}

function renderOptions() {
  const opts = state.archive.options || {};
  els.customerOptions.innerHTML = (opts.customers || []).map((v) => `<option value="${escapeHtml(v)}"></option>`).join("");
  els.productOptions.innerHTML = (opts.products || []).map((v) => `<option value="${escapeHtml(v)}"></option>`).join("");
  const current = els.filterPayment.value;
  els.filterPayment.innerHTML = `<option value="">Будь-яка оплата</option>` +
    (opts.payments || []).map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  els.filterPayment.value = current;
}

function activeFilterItems() {
  const items = [];
  if (els.archiveFrom.value || els.archiveTo.value) items.push(["Період", `${els.archiveFrom.value || "початок"} - ${els.archiveTo.value || "кінець"}`]);
  if (els.archiveSearch.value.trim()) items.push(["Пошук", els.archiveSearch.value.trim()]);
  if (els.filterCustomer.value.trim()) items.push(["Покупець", els.filterCustomer.value.trim()]);
  if (els.filterProduct.value.trim()) items.push(["Товар", els.filterProduct.value.trim()]);
  if (els.filterPayment.value) items.push(["Оплата", els.filterPayment.value]);
  if (els.filterMinTotal.value) items.push(["Сума від", els.filterMinTotal.value]);
  if (els.filterMaxTotal.value) items.push(["Сума до", els.filterMaxTotal.value]);
  if (els.archiveSortBy.value !== "date") items.push(["Сортування", els.archiveSortBy.options[els.archiveSortBy.selectedIndex].textContent]);
  return items;
}

function renderActiveFilters() {
  const items = activeFilterItems();
  if (!items.length) {
    els.activeFilters.innerHTML = "";
    return;
  }
  els.activeFilters.innerHTML = items.map(([k, v]) => `<span><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</span>`).join("");
}

function invoiceMarkup(group) {
  const rows = group.sales || [];
  const editDate = rows[0]?.date || group.key;
  const products = Object.entries(group.summary.by_product || {})
    .sort((a, b) => Number(b[1].total || 0) - Number(a[1].total || 0))
    .map(([name, item]) => `<div class="invoice-product">
      <span>${escapeHtml(name)}</span>
      <strong>${fmtQty(item.quantity)} ${escapeHtml(item.unit)} · ${fmtMoney(item.total)}</strong>
    </div>`)
    .join("");

  const saleRows = rows.map((row) => `<tr>
    <td data-label="Дата">${escapeHtml(row.date.split("-").reverse().join("."))}</td>
    <td data-label="Час">${escapeHtml(row.time)}</td>
    <td data-label="Покупець">${escapeHtml(row.customer)}</td>
    <td data-label="Товар">${escapeHtml(row.product)}</td>
    <td data-label="К-сть" class="num">${fmtQty(row.quantity)} ${escapeHtml(row.unit)}</td>
    <td data-label="Ціна" class="num">${fmtMoney(row.price)}</td>
    <td data-label="Сума" class="num"><strong>${fmtMoney(row.total)}</strong></td>
  </tr>`).join("");

  return `<article class="invoice invoice--archive">
    <div class="invoice__head">
      <div>
        <p class="kicker">Накладна</p>
        <h2>${escapeHtml(state.settings.business_name || "Парник")}</h2>
        <p>${escapeHtml(state.settings.owner_line || "")}</p>
      </div>
      <div class="invoice-meta">
        <strong>${escapeHtml(groupLabel(group))}</strong>
        <span>${group.summary.count || 0} продажів</span>
        <div class="invoice-actions">
          <a class="button button--quiet" href="./?date=${encodeURIComponent(editDate)}">Редагувати</a>
          <button class="button button--danger delete-invoice" type="button"
            data-period="${escapeHtml(els.archivePeriod.value)}"
            data-key="${escapeHtml(group.key)}"
            data-label="${escapeHtml(groupLabel(group))}">Видалити</button>
        </div>
      </div>
    </div>
    <div class="invoice-products">${products || ""}</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Дата</th><th>Час</th><th>Покупець</th><th>Товар</th><th>К-сть</th><th>Ціна</th><th>Сума</th>
          </tr>
        </thead>
        <tbody>${saleRows}</tbody>
      </table>
    </div>
    <div class="invoice__total">
      <span>Разом</span>
      <strong>${fmtMoney(group.summary.total || 0)}</strong>
    </div>
  </article>`;
}

async function deleteInvoice(period, key, label) {
  const scope = period === "day" ? "цю накладну" : "цю групу накладних";
  if (!confirm(`Видалити ${scope}: ${label}? Рядки можна буде відновити в журналі.`)) return;
  try {
    await api("/api/invoice/delete", {
      method: "POST",
      body: JSON.stringify({ period, key }),
    });
    showToast("Накладну видалено");
    loadArchive().catch((err) => showToast(err.message));
  } catch (err) {
    showToast(err.message);
  }
}

function bind() {
  bindActionMenu();
  const parts = todayParts();
  els.reportMonth.value = parts.month;
  els.reportYear.value = parts.year;
  [els.archivePeriod, els.archiveSort, els.archiveSortBy, els.archiveFrom, els.archiveTo, els.filterPayment].forEach((el) => {
    el.addEventListener("change", () => {
      if (el === els.archiveFrom || el === els.archiveTo) els.quickRange.value = "";
      updateCsvLinks();
      loadArchive().catch((err) => showToast(err.message));
    });
  });
  els.quickRange.addEventListener("change", () => {
    setQuickRange(els.quickRange.value);
    updateCsvLinks();
    loadArchive().catch((err) => showToast(err.message));
  });
  [els.reportMonth, els.reportYear].forEach((el) => {
    el.addEventListener("change", updateCsvLinks);
  });
  [els.archiveSearch, els.filterCustomer, els.filterProduct, els.filterMinTotal, els.filterMaxTotal].forEach((el) => {
    el.addEventListener("input", () => {
      clearTimeout(el.timer);
      el.timer = setTimeout(() => {
        updateCsvLinks();
        loadArchive().catch((err) => showToast(err.message));
      }, 250);
    });
  });
  els.archiveReset.addEventListener("click", () => {
    els.archivePeriod.value = "day";
    els.archiveSort.value = "desc";
    els.archiveFrom.value = "";
    els.archiveTo.value = "";
    els.quickRange.value = "";
    els.archiveSearch.value = "";
    els.archiveSortBy.value = "date";
    els.filterCustomer.value = "";
    els.filterProduct.value = "";
    els.filterPayment.value = "";
    els.filterMinTotal.value = "";
    els.filterMaxTotal.value = "";
    els.reportMonth.value = todayParts().month;
    els.reportYear.value = todayParts().year;
    updateCsvLinks();
    loadArchive().catch((err) => showToast(err.message));
  });
  els.printArchive.addEventListener("click", () => window.print());
  els.archiveInvoices.addEventListener("click", (event) => {
    const btn = event.target.closest(".delete-invoice");
    if (!btn) return;
    deleteInvoice(btn.dataset.period, btn.dataset.key, btn.dataset.label);
  });
  updateCsvLinks();
}

function bindActionMenu() {
  const menu = document.querySelector(".actions-menu");
  if (!menu) return;
  const sync = () => {
    menu.open = !window.matchMedia("(max-width: 760px)").matches;
  };
  sync();
  window.addEventListener("resize", sync);
  document.addEventListener("click", (event) => {
    if (window.matchMedia("(max-width: 760px)").matches && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && window.matchMedia("(max-width: 760px)").matches) menu.open = false;
  });
  menu.querySelectorAll("a, button").forEach((el) => {
    if (el.classList.contains("actions-menu__toggle")) return;
    el.addEventListener("click", () => {
      if (window.matchMedia("(max-width: 760px)").matches) menu.open = false;
    });
  });
}

bind();
loadArchive().catch((err) => showToast(err.message));
