const $ = (id) => document.getElementById(id);

const els = {
  reportPeriod: $("reportPeriod"),
  reportValue: $("reportValue"),
  reportFrom: $("reportFrom"),
  reportTo: $("reportTo"),
  backupLink: $("backupLink"),
  printReports: $("printReports"),
  downloadPdfBtn: $("downloadPdfBtn"),
  downloadJpegBtn: $("downloadJpegBtn"),
  reportPeriod: $("reportPeriod"),
  reportTotal: $("reportTotal"),
  reportCount: $("reportCount"),
  reportQty: $("reportQty"),
  reportAvg: $("reportAvg"),
  byProduct: $("byProduct"),
  byCustomer: $("byCustomer"),
  byPayment: $("byPayment"),
  byDay: $("byDay"),
  loading: $("loading"),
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

function setLoading(active) {
  els.loading.classList.toggle("show", active);
  els.loading.setAttribute("aria-hidden", active ? "false" : "true");
  [els.printReports, els.downloadPdfBtn, els.downloadJpegBtn].forEach((btn) => {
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

function periodLabel() {
  const from = state.report.from ? state.report.from.split("-").reverse().join(".") : "";
  const to = state.report.to ? state.report.to.split("-").reverse().join(".") : "";
  if (from && to && from !== to) return `${from} - ${to}`;
  return from || to || "Весь період";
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

function drawSection(ctx, title, rows, x, y, width) {
  drawText(ctx, title, x, y, { font: "700 25px Segoe UI" });
  y += 42;
  if (!rows.length) {
    drawText(ctx, "Немає даних", x, y, { font: "22px Segoe UI", color: "#637066" });
    return y + 44;
  }
  rows.slice(0, 8).forEach((row, index) => {
    const rowY = y + index * 46;
    if (index % 2 === 0) {
      ctx.fillStyle = "#fbfcf8";
      ctx.fillRect(x - 10, rowY - 8, width + 20, 42);
    }
    wrapText(ctx, row.label, width - 210).slice(0, 1).forEach((line) => {
      drawText(ctx, line, x, rowY, { font: "22px Segoe UI" });
    });
    drawText(ctx, fmtMoney(row.total), x + width, rowY, { font: "700 22px Segoe UI", align: "right" });
  });
  return y + Math.min(rows.length, 8) * 46 + 20;
}

function reportCanvas() {
  const scale = 2;
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f7f8f4";
  ctx.fillRect(0, 0, width, 170);
  ctx.strokeStyle = "#1d2520";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(70, 170);
  ctx.lineTo(width - 70, 170);
  ctx.stroke();

  drawText(ctx, "Звіт", 70, 42, { font: "700 24px Segoe UI", color: "#637066" });
  drawText(ctx, state.settings.business_name || "Парник", 70, 76, { font: "700 44px Segoe UI" });
  drawText(ctx, periodLabel(), 70, 126, { font: "24px Segoe UI", color: "#637066" });
  drawText(ctx, new Date().toLocaleString("uk-UA"), width - 70, 82, { font: "24px Segoe UI", color: "#637066", align: "right" });

  const s = state.report.summary || {};
  const cards = [
    ["Сума", fmtMoney(s.total)],
    ["Продажів", s.count || 0],
    ["Кількість", fmtQty(s.quantity)],
    ["Середній чек", fmtMoney(s.average)],
  ];
  const cardW = (width - 140 - 36) / 4;
  cards.forEach(([label, value], index) => {
    const x = 70 + index * (cardW + 12);
    ctx.fillStyle = "#eef3ea";
    ctx.fillRect(x, 220, cardW, 96);
    drawText(ctx, label, x + 18, 238, { font: "700 18px Segoe UI", color: "#637066" });
    drawText(ctx, value, x + 18, 268, { font: "700 28px Segoe UI" });
  });

  let y = 370;
  y = drawSection(ctx, "По товарах", state.report.by_product || [], 70, y, 500);
  y = drawSection(ctx, "По покупцях", state.report.by_customer || [], 70, y, 500);
  let rightY = 370;
  rightY = drawSection(ctx, "По оплаті", state.report.by_payment || [], 670, rightY, 500);
  drawSection(ctx, "По днях", state.report.by_day || [], 670, rightY, 500);

  drawText(ctx, "Збережено у Парник CRM", 70, height - 70, { font: "20px Segoe UI", color: "#637066" });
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

async function downloadReport(type) {
  try {
    setLoading(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const canvas = reportCanvas();
    const suffix = (state.report.from || "start") + "_" + (state.report.to || "end");
    if (type === "jpeg") {
      downloadBlob(await jpegBlobFromCanvas(canvas), `zvit-${suffix}.jpg`);
    } else {
      downloadBlob(await pdfBlobFromCanvas(canvas), `zvit-${suffix}.pdf`);
    }
    showToast(type === "jpeg" ? "JPEG завантажено" : "PDF завантажено");
  } catch (err) {
    showToast(err.message);
  } finally {
    setLoading(false);
  }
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
  els.downloadPdfBtn.addEventListener("click", () => downloadReport("pdf"));
  els.downloadJpegBtn.addEventListener("click", () => downloadReport("jpeg"));
}

bind();
loadReport().catch((err) => showToast(err.message));
