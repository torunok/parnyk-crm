const $ = (id) => document.getElementById(id);

const state = {
  date: "",
  products: [],
  sales: [],
  settings: {},
  summary: {},
  editing: null,
};

const els = {
  workDate: $("workDate"),
  businessTitle: $("businessTitle"),
  saleForm: $("saleForm"),
  saleId: $("saleId"),
  customer: $("customer"),
  product: $("product"),
  quantity: $("quantity"),
  unit: $("unit"),
  price: $("price"),
  total: $("total"),
  payment: $("payment"),
  note: $("note"),
  saveBtn: $("saveBtn"),
  repeatBtn: $("repeatBtn"),
  resetBtn: $("resetBtn"),
  productChips: $("productChips"),
  productList: $("productList"),
  customerList: $("customerList"),
  salesBody: $("salesBody"),
  search: $("search"),
  csvLink: $("csvLink"),
  printBtn: $("printBtn"),
  downloadPdfBtn: $("downloadPdfBtn"),
  downloadJpegBtn: $("downloadJpegBtn"),
  statTotal: $("statTotal"),
  statCount: $("statCount"),
  statQty: $("statQty"),
  statAvg: $("statAvg"),
  invoiceTitle: $("invoiceTitle"),
  ownerLine: $("ownerLine"),
  invoiceDate: $("invoiceDate"),
  invoiceNumber: $("invoiceNumber"),
  invoiceRows: $("invoiceRows"),
  invoiceTotal: $("invoiceTotal"),
  productsEditor: $("productsEditor"),
  addProduct: $("addProduct"),
  saveProducts: $("saveProducts"),
  businessName: $("businessName"),
  ownerSetting: $("ownerSetting"),
  saveSettings: $("saveSettings"),
  loading: $("loading"),
  toast: $("toast"),
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function fmtMoney(value) {
  const n = Number(value || 0);
  return n.toLocaleString("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (state.settings.currency || "грн");
}

function fmtQty(value) {
  return Number(value || 0).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2200);
}

function setLoading(active) {
  els.loading.classList.toggle("show", active);
  els.loading.setAttribute("aria-hidden", active ? "false" : "true");
  [els.downloadPdfBtn, els.downloadJpegBtn, els.printBtn].forEach((btn) => {
    btn.disabled = active;
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || "Помилка запиту");
  }
  return data;
}

async function load(date = els.workDate.value || today()) {
  const data = await api(`/api/state?date=${encodeURIComponent(date)}`);
  Object.assign(state, {
    date: data.date,
    products: data.products || [],
    sales: data.sales || [],
    settings: data.settings || {},
    summary: data.summary || {},
  });
  render();
}

function productByName(name) {
  return state.products.find((p) => p.name.toLowerCase() === String(name).trim().toLowerCase());
}

function calculateTotal() {
  const q = Number(els.quantity.value || 0);
  const p = Number(els.price.value || 0);
  els.total.value = (q * p).toFixed(2);
}

function applyProduct(name) {
  const item = productByName(name);
  if (!item) return;
  els.product.value = item.name;
  els.unit.value = item.unit;
  els.price.value = item.price;
  if (!els.quantity.value) els.quantity.focus();
  calculateTotal();
}

function resetForm() {
  state.editing = null;
  els.saleId.value = "";
  els.saleForm.reset();
  els.unit.value = "кг";
  els.total.value = "0.00";
  els.saveBtn.textContent = "Додати рядок";
  els.customer.focus();
}

function fillForm(row) {
  state.editing = row.id;
  els.saleId.value = row.id;
  els.customer.value = row.customer;
  els.product.value = row.product;
  els.quantity.value = row.quantity;
  els.unit.value = row.unit;
  els.price.value = row.price;
  els.payment.value = row.payment;
  els.note.value = row.note || "";
  calculateTotal();
  els.saveBtn.textContent = "Зберегти зміни";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function recentDuplicate(payload) {
  return state.sales.some((row) => row.customer === (payload.customer || "Покупець")
    && row.product === payload.product
    && Number(row.quantity) === Number(payload.quantity)
    && Number(row.price) === Number(payload.price)
    && row.payment === payload.payment
    && row.created_at
    && Date.now() - new Date(row.created_at).getTime() < 120000);
}

async function submitSale(event) {
  event.preventDefault();
  const payload = {
    id: els.saleId.value,
    date: state.date,
    customer: els.customer.value,
    product: els.product.value,
    quantity: els.quantity.value,
    unit: els.unit.value,
    price: els.price.value,
    payment: els.payment.value,
    note: els.note.value,
  };
  if (!state.editing && recentDuplicate(payload) && !confirm("Схожий рядок вже додавали щойно. Додати ще раз?")) return;
  try {
    const wasEditing = Boolean(state.editing);
    const data = await api("/api/sale", { method: "POST", body: JSON.stringify(payload) });
    state.sales = data.sales || [];
    state.summary = data.summary || {};
    render();
    resetForm();
    showToast(wasEditing ? "Рядок оновлено" : "Продаж додано");
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteSale(id) {
  if (!confirm("Видалити цей рядок?")) return;
  try {
    const data = await api("/api/sale/delete", {
      method: "POST",
      body: JSON.stringify({ id, date: state.date }),
    });
    state.sales = data.sales || [];
    state.summary = data.summary || {};
    render();
    showToast("Рядок видалено");
  } catch (err) {
    showToast(err.message);
  }
}

function repeatLastSale() {
  const last = state.sales[state.sales.length - 1];
  if (!last) {
    showToast("Ще немає рядка для повторення");
    return;
  }
  els.customer.value = last.customer;
  els.product.value = last.product;
  els.quantity.value = last.quantity;
  els.unit.value = last.unit;
  els.price.value = last.price;
  els.payment.value = last.payment;
  els.note.value = last.note || "";
  calculateTotal();
  els.quantity.focus();
}

function render() {
  els.businessTitle.textContent = `${state.settings.business_name || "Парник"} CRM`;
  els.businessName.value = state.settings.business_name || "Парник";
  els.ownerSetting.value = state.settings.owner_line || "";
  els.csvLink.href = `api/export.csv?date=${encodeURIComponent(state.date)}`;
  renderStats();
  renderProducts();
  renderTable();
  renderInvoice();
}

function renderStats() {
  const s = state.summary || {};
  els.statTotal.textContent = fmtMoney(s.total);
  els.statCount.textContent = s.count || 0;
  els.statQty.textContent = fmtQty(s.quantity || 0);
  els.statAvg.textContent = fmtMoney(s.average || 0);
}

function renderProducts() {
  els.productList.innerHTML = state.products.map((p) => `<option value="${escapeHtml(p.name)}"></option>`).join("");
  const customers = [...new Set(state.sales.map((s) => s.customer).filter(Boolean))];
  els.customerList.innerHTML = customers.map((c) => `<option value="${escapeHtml(c)}"></option>`).join("");
  els.productChips.innerHTML = state.products.map((p) => (
    `<button type="button" class="chip" data-product="${escapeHtml(p.name)}">${escapeHtml(p.name)} · ${fmtMoney(p.price)}/${escapeHtml(p.unit)}</button>`
  )).join("");
  els.productsEditor.innerHTML = state.products.map((p) => productRow(p)).join("");
}

function productRow(p = { name: "", unit: "кг", price: 0 }) {
  return `<div class="product-row">
    <input class="product-name" value="${escapeHtml(p.name)}" placeholder="Товар">
    <input class="product-unit" value="${escapeHtml(p.unit)}" placeholder="кг">
    <input class="product-price" type="number" min="0" step="0.01" value="${escapeHtml(p.price)}" placeholder="0">
    <button class="button icon-btn product-remove" type="button" title="Видалити">×</button>
  </div>`;
}

function filteredSales() {
  const q = els.search.value.trim().toLowerCase();
  if (!q) return state.sales;
  return state.sales.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(q)));
}

function renderTable() {
  const rows = filteredSales();
  if (!rows.length) {
    els.salesBody.innerHTML = `<tr><td class="empty" colspan="8">За цю дату ще немає продажів</td></tr>`;
    return;
  }
  els.salesBody.innerHTML = rows.map((r) => `<tr>
    <td data-label="Час">${escapeHtml(r.time)}</td>
    <td data-label="Покупець">${escapeHtml(r.customer)}</td>
    <td data-label="Товар"><strong>${escapeHtml(r.product)}</strong>${r.note ? `<br><small>${escapeHtml(r.note)}</small>` : ""}</td>
    <td data-label="К-сть" class="num">${fmtQty(r.quantity)} ${escapeHtml(r.unit)}</td>
    <td data-label="Ціна" class="num">${fmtMoney(r.price)}</td>
    <td data-label="Сума" class="num"><strong>${fmtMoney(r.total)}</strong></td>
    <td data-label="Оплата">${escapeHtml(r.payment)}</td>
    <td data-label="Дії">
      <div class="row-actions">
        <button class="button icon-btn edit-row" data-id="${escapeHtml(r.id)}" title="Редагувати" type="button">✎</button>
        <button class="button icon-btn delete-row" data-id="${escapeHtml(r.id)}" title="Видалити" type="button">×</button>
      </div>
    </td>
  </tr>`).join("");
}

function renderInvoice() {
  els.invoiceTitle.textContent = state.settings.business_name || "Парник";
  els.ownerLine.textContent = state.settings.owner_line || "";
  els.invoiceDate.textContent = state.date.split("-").reverse().join(".");
  els.invoiceNumber.textContent = `№ Н-${state.date.replaceAll("-", "")}`;
  if (!state.sales.length) {
    els.invoiceRows.innerHTML = `<p class="empty">Накладна заповниться після додавання продажів.</p>`;
  } else {
    els.invoiceRows.innerHTML = state.sales.map((r) => `<div class="invoice-line">
      <div>
        <strong>${escapeHtml(r.product)}</strong>
        <small>${escapeHtml(r.customer)} · ${fmtQty(r.quantity)} ${escapeHtml(r.unit)} × ${fmtMoney(r.price)}</small>
      </div>
      <strong>${fmtMoney(r.total)}</strong>
    </div>`).join("");
  }
  els.invoiceTotal.textContent = fmtMoney((state.summary || {}).total || 0);
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function drawText(ctx, text, x, y, options = {}) {
  ctx.font = options.font || "28px Segoe UI";
  ctx.fillStyle = options.color || "#1d2520";
  ctx.textAlign = options.align || "left";
  ctx.textBaseline = "top";
  ctx.fillText(String(text ?? ""), x, y);
}

function invoiceCanvas() {
  if (!state.sales.length) throw new Error("Немає рядків для накладної");

  const scale = 2;
  const width = 1240;
  const rowHeight = 58;
  const baseHeight = 560;
  const height = Math.max(1754, baseHeight + state.sales.length * rowHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f7f8f4";
  ctx.fillRect(0, 0, width, 160);
  ctx.strokeStyle = "#1d2520";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(70, 160);
  ctx.lineTo(width - 70, 160);
  ctx.stroke();

  drawText(ctx, "Накладна", 70, 44, { font: "700 24px Segoe UI", color: "#637066" });
  drawText(ctx, state.settings.business_name || "Парник", 70, 78, { font: "700 44px Segoe UI" });
  drawText(ctx, state.settings.owner_line || "", 70, 126, { font: "22px Segoe UI", color: "#637066" });
  drawText(ctx, `№ Н-${state.date.replaceAll("-", "")}`, width - 70, 48, {
    font: "700 24px Segoe UI",
    color: "#637066",
    align: "right",
  });
  drawText(ctx, state.date.split("-").reverse().join("."), width - 70, 82, {
    font: "700 34px Segoe UI",
    align: "right",
  });

  const columns = [
    ["Час", 70],
    ["Покупець", 170],
    ["Товар", 390],
    ["К-сть", 690],
    ["Ціна", 835],
    ["Сума", 1010],
  ];
  let y = 210;
  ctx.fillStyle = "#eef3ea";
  ctx.fillRect(70, y - 12, width - 140, 54);
  columns.forEach(([label, x]) => drawText(ctx, label, x, y, { font: "700 22px Segoe UI", color: "#637066" }));
  y += 58;

  state.sales.forEach((row, index) => {
    if (index % 2 === 1) {
      ctx.fillStyle = "#fbfcf8";
      ctx.fillRect(70, y - 12, width - 140, rowHeight);
    }
    drawText(ctx, row.time, 70, y, { font: "23px Segoe UI" });
    wrapText(ctx, row.customer, 180).slice(0, 2).forEach((line, i) => {
      drawText(ctx, line, 170, y + i * 25, { font: "23px Segoe UI" });
    });
    wrapText(ctx, row.product, 260).slice(0, 2).forEach((line, i) => {
      drawText(ctx, line, 390, y + i * 25, { font: "700 23px Segoe UI" });
    });
    drawText(ctx, `${fmtQty(row.quantity)} ${row.unit}`, 690, y, { font: "23px Segoe UI" });
    drawText(ctx, fmtMoney(row.price), 835, y, { font: "23px Segoe UI" });
    drawText(ctx, fmtMoney(row.total), width - 70, y, { font: "700 23px Segoe UI", align: "right" });
    ctx.strokeStyle = "#dfe5dc";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(70, y + rowHeight - 16);
    ctx.lineTo(width - 70, y + rowHeight - 16);
    ctx.stroke();
    y += rowHeight;
  });

  y += 34;
  ctx.fillStyle = "#1d2520";
  ctx.fillRect(70, y, width - 140, 76);
  drawText(ctx, "Разом", 96, y + 22, { font: "700 30px Segoe UI", color: "#ffffff" });
  drawText(ctx, fmtMoney((state.summary || {}).total || 0), width - 96, y + 18, {
    font: "700 36px Segoe UI",
    color: "#ffffff",
    align: "right",
  });

  drawText(ctx, `Згенеровано ${new Date().toLocaleString("uk-UA")}`, 70, height - 70, {
    font: "20px Segoe UI",
    color: "#637066",
  });
  return canvas;
}

function jpegBlobFromCanvas(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
}

function bytesFromString(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i) & 0xff;
  return bytes;
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

async function pdfBlobFromCanvas(canvas) {
  const jpeg = new Uint8Array(await (await jpegBlobFromCanvas(canvas)).arrayBuffer());
  const pageW = 595.28;
  const pageH = 841.89;
  const imgW = pageW - 40;
  const imgH = imgW * (canvas.height / canvas.width);
  const drawH = Math.min(imgH, pageH - 40);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    `q\n${imgW} 0 0 ${drawH} 20 ${pageH - drawH - 20} cm\n/Im0 Do\nQ`,
  ];
  const parts = [bytesFromString("%PDF-1.4\n")];
  const offsets = [0];
  objects.forEach((obj, index) => {
    offsets.push(parts.reduce((sum, part) => sum + part.length, 0));
    if (index === 3) {
      parts.push(bytesFromString(`4 0 obj\n${obj}`), jpeg, bytesFromString("\nendstream\nendobj\n"));
    } else {
      const id = index + 1;
      const contentBytes = bytesFromString(obj);
      const stream = index === 4
        ? `${id} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n${obj}\nendstream\nendobj\n`
        : `${id} 0 obj\n${obj}\nendobj\n`;
      parts.push(bytesFromString(stream));
    }
  });
  const xrefOffset = parts.reduce((sum, part) => sum + part.length, 0);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  parts.push(bytesFromString(xref));
  return new Blob([concatBytes(parts)], { type: "application/pdf" });
}

async function downloadInvoice(type) {
  try {
    setLoading(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const canvas = invoiceCanvas();
    const date = state.date || today();
    if (type === "jpeg") {
      const blob = await jpegBlobFromCanvas(canvas);
      downloadBlob(blob, `nakladna-${date}.jpg`);
    } else {
      const blob = await pdfBlobFromCanvas(canvas);
      downloadBlob(blob, `nakladna-${date}.pdf`);
    }
    showToast(type === "jpeg" ? "JPEG завантажено" : "PDF завантажено");
  } catch (err) {
    showToast(err.message);
  } finally {
    setLoading(false);
  }
}

async function saveProducts() {
  const products = [...els.productsEditor.querySelectorAll(".product-row")].map((row) => ({
    name: row.querySelector(".product-name").value,
    unit: row.querySelector(".product-unit").value,
    price: row.querySelector(".product-price").value,
  }));
  try {
    const data = await api("/api/products", { method: "POST", body: JSON.stringify({ products }) });
    state.products = data.products;
    renderProducts();
    showToast("Товари збережено");
  } catch (err) {
    showToast(err.message);
  }
}

async function saveSettings() {
  try {
    const data = await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({
        business_name: els.businessName.value,
        owner_line: els.ownerSetting.value,
        currency: state.settings.currency || "грн",
      }),
    });
    state.settings = data.settings;
    render();
    showToast("Налаштування збережено");
  } catch (err) {
    showToast(err.message);
  }
}

function bind() {
  bindActionMenu();
  const params = new URLSearchParams(window.location.search);
  els.workDate.value = params.get("date") || today();
  els.workDate.addEventListener("change", () => load(els.workDate.value));
  els.saleForm.addEventListener("submit", submitSale);
  els.repeatBtn.addEventListener("click", repeatLastSale);
  els.resetBtn.addEventListener("click", resetForm);
  els.quantity.addEventListener("input", calculateTotal);
  els.price.addEventListener("input", calculateTotal);
  els.product.addEventListener("input", () => applyProduct(els.product.value));
  els.productChips.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-product]");
    if (btn) applyProduct(btn.dataset.product);
  });
  els.salesBody.addEventListener("click", (event) => {
    const edit = event.target.closest(".edit-row");
    const del = event.target.closest(".delete-row");
    if (edit) fillForm(state.sales.find((r) => r.id === edit.dataset.id));
    if (del) deleteSale(del.dataset.id);
  });
  els.search.addEventListener("input", renderTable);
  els.printBtn.addEventListener("click", () => window.print());
  els.downloadPdfBtn.addEventListener("click", () => downloadInvoice("pdf"));
  els.downloadJpegBtn.addEventListener("click", () => downloadInvoice("jpeg"));
  els.addProduct.addEventListener("click", () => {
    els.productsEditor.insertAdjacentHTML("beforeend", productRow());
  });
  els.productsEditor.addEventListener("click", (event) => {
    if (event.target.closest(".product-remove")) {
      event.target.closest(".product-row").remove();
    }
  });
  els.saveProducts.addEventListener("click", saveProducts);
  els.saveSettings.addEventListener("click", saveSettings);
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
load(els.workDate.value).catch((err) => showToast(err.message));
