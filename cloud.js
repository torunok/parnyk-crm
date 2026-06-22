(function () {
  const cfg = window.GREENHOUSE_CLOUD || {};
  const enabled = Boolean(cfg.enabled && cfg.supabaseUrl && cfg.supabaseAnonKey);
  const DEFAULT_SETTINGS = { business_name: "Парник", owner_line: "", currency: "грн" };
  const DEFAULT_PRODUCTS = [
    { name: "Огірок", unit: "кг", price: 40 },
    { name: "Помідор", unit: "кг", price: 55 },
    { name: "Перець", unit: "кг", price: 70 },
    { name: "Зелень", unit: "пуч.", price: 15 },
  ];

  window.GreenhouseCloud = {
    enabled,
    api: enabled ? cloudApi : null,
    auth: enabled ? { getUser, updatePassword, signOut } : null,
  };

  if (!enabled) return;

  let client;
  let authPromise;

  function supabaseClient() {
    if (!client) {
      if (!window.supabase?.createClient) throw new Error("Supabase SDK не завантажився");
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    }
    return client;
  }

  function money(value) {
    return Math.round(Number(value || 0) * 100) / 100;
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function cleanText(value, limit = 120) {
    return String(value || "").trim().slice(0, limit);
  }

  function parseBody(options) {
    if (!options?.body) return {};
    if (typeof options.body === "string") return JSON.parse(options.body || "{}");
    return options.body;
  }

  function saleFromDb(row) {
    return {
      id: row.id,
      date: row.sale_date,
      time: row.sale_time || "",
      customer: row.customer || "",
      product: row.product || "",
      quantity: money(row.quantity),
      unit: row.unit || "кг",
      price: money(row.price),
      total: money(row.total),
      payment: row.payment || "Готівка",
      note: row.note || "",
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at || "",
    };
  }

  function saleToDb(payload) {
    const quantity = money(payload.quantity);
    const price = money(payload.price);
    if (!cleanText(payload.product)) throw new Error("Вкажіть назву товару");
    if (quantity <= 0) throw new Error("Кількість має бути більшою за нуль");
    if (price < 0) throw new Error("Ціна не може бути відʼємною");
    return {
      id: cleanText(payload.id, 40) || crypto.randomUUID(),
      sale_date: cleanText(payload.date, 20) || today(),
      sale_time: cleanText(payload.time, 8) || new Date().toTimeString().slice(0, 5),
      customer: cleanText(payload.customer, 80) || "Покупець",
      product: cleanText(payload.product, 120),
      quantity,
      unit: cleanText(payload.unit, 16) || "кг",
      price,
      total: money(quantity * price),
      payment: cleanText(payload.payment, 20) || "Готівка",
      note: cleanText(payload.note, 200),
      created_at: cleanText(payload.created_at, 30) || nowIso(),
      updated_at: nowIso(),
    };
  }

  function activeSales(rows) {
    return rows.filter((row) => !row.deleted_at);
  }

  function makeSummary(rows) {
    const total = money(rows.reduce((sum, row) => sum + Number(row.total || 0), 0));
    const quantity = money(rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0));
    const by_payment = {};
    const by_product = {};
    rows.forEach((row) => {
      by_payment[row.payment] = money((by_payment[row.payment] || 0) + row.total);
      const item = by_product[row.product] || { quantity: 0, total: 0, unit: row.unit };
      item.quantity = money(item.quantity + row.quantity);
      item.total = money(item.total + row.total);
      by_product[row.product] = item;
    });
    return {
      count: rows.length,
      quantity,
      total,
      average: rows.length ? money(total / rows.length) : 0,
      by_payment,
      by_product,
    };
  }

  function makeTotalCard(rows) {
    const summary = makeSummary(rows);
    return {
      total: summary.total,
      count: summary.count,
      invoices: new Set(rows.map((row) => row.date).filter(Boolean)).size,
    };
  }

  function makeRollups(sales) {
    const now = new Date();
    const year = String(now.getFullYear());
    const month = `${year}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthRows = sales.filter((row) => monthKey(row.date) === month);
    const yearRows = sales.filter((row) => yearKey(row.date) === year);
    return {
      month: makeTotalCard(monthRows),
      year: makeTotalCard(yearRows),
      all: makeTotalCard(sales),
      month_label: month,
      year_label: year,
    };
  }

  async function logAction(action, label = "", saleId = "", details = {}) {
    try {
      await ensureAuth();
      await supabaseClient().from("greenhouse_audit").insert({
        action,
        label: cleanText(label, 180),
        sale_id: cleanText(saleId, 40),
        details,
      });
    } catch (error) {
      if (!String(error.message || "").includes("greenhouse_audit")) console.warn(error);
    }
  }

  async function ensureAuth() {
    const sb = supabaseClient();
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session;
    if (!authPromise) authPromise = showLogin();
    return authPromise;
  }

  async function getUser() {
    await ensureAuth();
    const { data, error } = await supabaseClient().auth.getUser();
    if (error) throw new Error(error.message);
    return data.user;
  }

  async function updatePassword(password) {
    await ensureAuth();
    const clean = String(password || "");
    if (clean.length < 8) throw new Error("Пароль має містити мінімум 8 символів");
    const { error } = await supabaseClient().auth.updateUser({ password: clean });
    if (error) throw new Error(error.message);
    return true;
  }

  async function signOut() {
    const { error } = await supabaseClient().auth.signOut();
    if (error) throw new Error(error.message);
    window.location.href = "./";
  }

  function showLogin() {
    return new Promise((resolve, reject) => {
      const root = document.createElement("div");
      root.className = "auth-screen";
      root.innerHTML = `
        <form class="auth-box">
          <p class="kicker">Вхід</p>
          <h2>Парник CRM</h2>
          <label><span>Email</span><input name="email" type="email" autocomplete="username" required></label>
          <label><span>Пароль</span><input name="password" type="password" autocomplete="current-password" required></label>
          <button class="button button--primary full" type="submit">Увійти</button>
          <p class="auth-error" role="alert"></p>
        </form>
      `;
      document.body.appendChild(root);
      const form = root.querySelector("form");
      const errorEl = root.querySelector(".auth-error");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        errorEl.textContent = "";
        const email = form.email.value.trim();
        const password = form.password.value;
        const { data, error } = await supabaseClient().auth.signInWithPassword({ email, password });
        if (error) {
          errorEl.textContent = "Невірний email або пароль";
          return;
        }
        root.remove();
        authPromise = null;
        resolve(data.session);
      });
      setTimeout(() => form.email.focus(), 0);
    });
  }

  async function dbSelect(table, queryFn) {
    await ensureAuth();
    let query = supabaseClient().from(table).select("*");
    if (queryFn) query = queryFn(query);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async function loadSales() {
    const rows = await dbSelect("greenhouse_sales", (q) => q.order("sale_date", { ascending: true }).order("sale_time", { ascending: true }));
    return rows.map(saleFromDb);
  }

  async function loadProducts() {
    const rows = await dbSelect("greenhouse_products", (q) => q.order("sort_order", { ascending: true }).order("name", { ascending: true }));
    if (rows.length) return rows.map((r) => ({ name: r.name, unit: r.unit, price: money(r.price) }));
    await saveProducts({ products: DEFAULT_PRODUCTS });
    return DEFAULT_PRODUCTS;
  }

  async function loadSettings() {
    const rows = await dbSelect("greenhouse_settings");
    if (rows[0]) {
      return {
        business_name: rows[0].business_name || DEFAULT_SETTINGS.business_name,
        owner_line: rows[0].owner_line || "",
        currency: rows[0].currency || DEFAULT_SETTINGS.currency,
      };
    }
    await saveSettings(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }

  function rowsForDate(sales, date) {
    return sales.filter((row) => row.date === date).sort((a, b) => `${a.time}${a.created_at}`.localeCompare(`${b.time}${b.created_at}`));
  }

  async function stateFor(dateValue = today()) {
    const [sales, products, settings] = await Promise.all([loadSales(), loadProducts(), loadSettings()]);
    const rows = rowsForDate(activeSales(sales), dateValue);
    return { ok: true, date: dateValue, settings, products, sales: rows, summary: makeSummary(rows) };
  }

  function monthKey(value) {
    return String(value || "").slice(0, 7);
  }

  function yearKey(value) {
    return String(value || "").slice(0, 4);
  }

  function archiveFromRows(sales, params) {
    const period = params.get("period") || "day";
    const sort = params.get("sort") || "desc";
    const sortBy = params.get("sort_by") || "date";
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const search = cleanText(params.get("search"), 120).toLowerCase();
    const customer = cleanText(params.get("customer"), 80).toLowerCase();
    const product = cleanText(params.get("product"), 80).toLowerCase();
    const payment = cleanText(params.get("payment"), 40).toLowerCase();
    const minTotal = params.get("min_total") ? money(params.get("min_total")) : null;
    const maxTotal = params.get("max_total") ? money(params.get("max_total")) : null;
    const options = { customers: new Set(), products: new Set(), payments: new Set() };
    const rows = activeSales(sales).filter((row) => {
      if (row.customer) options.customers.add(row.customer);
      if (row.product) options.products.add(row.product);
      if (row.payment) options.payments.add(row.payment);
      if (from && row.date < from) return false;
      if (to && row.date > to) return false;
      if (customer && !row.customer.toLowerCase().includes(customer)) return false;
      if (product && !row.product.toLowerCase().includes(product)) return false;
      if (payment && row.payment.toLowerCase() !== payment) return false;
      if (minTotal !== null && row.total < minTotal) return false;
      if (maxTotal !== null && row.total > maxTotal) return false;
      if (search && !Object.values(row).join(" ").toLowerCase().includes(search)) return false;
      return true;
    });
    const grouped = {};
    rows.forEach((row) => {
      const key = period === "month" ? monthKey(row.date) : period === "year" ? yearKey(row.date) : row.date;
      grouped[key] ||= { key, label: key, rows: [] };
      grouped[key].rows.push(row);
    });
    const reverse = sort !== "asc";
    const groups = Object.values(grouped).map((group) => {
      const groupRows = group.rows.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      if (reverse) groupRows.reverse();
      return { key: group.key, label: group.label, sales: groupRows, summary: makeSummary(groupRows) };
    });
    const sorters = {
      total: (g) => g.summary.total,
      count: (g) => g.summary.count,
      quantity: (g) => g.summary.quantity,
      date: (g) => g.key,
    };
    groups.sort((a, b) => {
      const av = (sorters[sortBy] || sorters.date)(a);
      const bv = (sorters[sortBy] || sorters.date)(b);
      return av > bv ? 1 : av < bv ? -1 : 0;
    });
    if (reverse) groups.reverse();
    return {
      ok: true,
      period,
      sort,
      sort_by: sortBy,
      from,
      to,
      groups,
      summary: makeSummary(rows),
      rollups: makeRollups(activeSales(sales)),
      count_groups: groups.length,
      options: {
        customers: Array.from(options.customers).sort(),
        products: Array.from(options.products).sort(),
        payments: Array.from(options.payments).sort(),
      },
    };
  }

  async function archiveFor(params) {
    return archiveFromRows(await loadSales(), params);
  }

  async function saveSale(payload) {
    await ensureAuth();
    const row = saleToDb(payload);
    const { error } = await supabaseClient().from("greenhouse_sales").upsert(row, { onConflict: "id" });
    if (error) throw new Error(error.message);
    await logAction(payload.id ? "sale.update" : "sale.create", `${row.customer} · ${row.product}`, row.id, row);
    return stateFor(row.sale_date);
  }

  async function deleteSale(payload) {
    await ensureAuth();
    const { data: before } = await supabaseClient().from("greenhouse_sales").select("*").eq("id", payload.id).maybeSingle();
    const { error } = await supabaseClient().from("greenhouse_sales").update({ deleted_at: nowIso(), updated_at: nowIso() }).eq("id", payload.id);
    if (error) throw new Error(error.message.includes("deleted_at") ? "Потрібно застосувати оновлений supabase/schema.sql для відновлюваного видалення" : error.message);
    if (before) await logAction("sale.delete", `${before.customer || ""} · ${before.product || ""}`, payload.id, saleFromDb(before));
    return stateFor(payload.date || today());
  }

  async function deleteInvoice(payload) {
    await ensureAuth();
    let query = supabaseClient().from("greenhouse_sales").update({ deleted_at: nowIso(), updated_at: nowIso() });
    if (payload.period === "year") {
      query = query.gte("sale_date", `${payload.key}-01-01`).lte("sale_date", `${payload.key}-12-31`);
    } else if (payload.period === "month") {
      const [year, month] = String(payload.key).split("-").map(Number);
      const end = new Date(year, month, 0).toISOString().slice(0, 10);
      query = query.gte("sale_date", `${payload.key}-01`).lte("sale_date", end);
    } else {
      query = query.eq("sale_date", payload.key);
    }
    const { error } = await query;
    if (error) throw new Error(error.message.includes("deleted_at") ? "Потрібно застосувати оновлений supabase/schema.sql для відновлюваного видалення" : error.message);
    await logAction("invoice.delete", `${payload.period || "day"} ${payload.key}`, "", payload);
    return { ok: true };
  }

  async function restoreSale(payload) {
    await ensureAuth();
    const { data: before } = await supabaseClient().from("greenhouse_sales").select("*").eq("id", payload.id).maybeSingle();
    const { error } = await supabaseClient().from("greenhouse_sales").update({ deleted_at: null, updated_at: nowIso() }).eq("id", payload.id);
    if (error) throw new Error(error.message);
    if (before) await logAction("sale.restore", `${before.customer || ""} · ${before.product || ""}`, payload.id, saleFromDb(before));
    return stateFor(before?.sale_date || today());
  }

  async function saveProducts(payload) {
    await ensureAuth();
    const rows = (payload.products || []).filter((p) => cleanText(p.name)).map((p, index) => ({
      name: cleanText(p.name, 80),
      unit: cleanText(p.unit, 16) || "кг",
      price: money(p.price),
      sort_order: index,
    }));
    const sb = supabaseClient();
    const del = await sb.from("greenhouse_products").delete().not("name", "is", null);
    if (del.error) throw new Error(del.error.message);
    if (rows.length) {
      const ins = await sb.from("greenhouse_products").insert(rows);
      if (ins.error) throw new Error(ins.error.message);
    }
    await logAction("products.update", "Оновлено товари", "", { count: rows.length });
    return { ok: true, products: rows.map((r) => ({ name: r.name, unit: r.unit, price: r.price })) };
  }

  async function saveSettings(payload) {
    await ensureAuth();
    const row = {
      id: true,
      business_name: cleanText(payload.business_name, 120) || DEFAULT_SETTINGS.business_name,
      owner_line: cleanText(payload.owner_line, 200),
      currency: cleanText(payload.currency, 12) || DEFAULT_SETTINGS.currency,
      updated_at: nowIso(),
    };
    const { error } = await supabaseClient().from("greenhouse_settings").upsert(row, { onConflict: "id" });
    if (error) throw new Error(error.message);
    await logAction("settings.update", "Оновлено налаштування", "", row);
    return { ok: true, settings: { business_name: row.business_name, owner_line: row.owner_line, currency: row.currency } };
  }

  function reportRange(params) {
    const period = params.get("period") || "month";
    const value = params.get("value") || "";
    const now = new Date();
    let start = new Date(now);
    let end = new Date(now);
    if (period === "week") {
      const day = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - day);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
    } else if (period === "month") {
      const [year, month] = (value || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`).split("-").map(Number);
      start = new Date(year, month - 1, 1);
      end = new Date(year, month, 0);
    } else if (period === "year") {
      const year = Number(value || now.getFullYear());
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31);
    } else if (period === "custom") {
      return { period, from: params.get("from") || "", to: params.get("to") || "" };
    }
    return { period, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }

  function reportsFromRows(sales, params) {
    const range = reportRange(params);
    const rows = activeSales(sales).filter((row) => (!range.from || row.date >= range.from) && (!range.to || row.date <= range.to));
    const bucket = (fn) => {
      const out = {};
      rows.forEach((row) => {
        const key = fn(row) || "-";
        const item = out[key] || { label: key, count: 0, quantity: 0, total: 0 };
        item.count += 1;
        item.quantity = money(item.quantity + row.quantity);
        item.total = money(item.total + row.total);
        out[key] = item;
      });
      return Object.values(out).sort((a, b) => b.total - a.total);
    };
    return { ok: true, ...range, summary: makeSummary(rows), by_product: bucket((r) => r.product), by_customer: bucket((r) => r.customer), by_payment: bucket((r) => r.payment), by_day: bucket((r) => r.date) };
  }

  async function reportsFor(params) {
    return reportsFromRows(await loadSales(), params);
  }

  async function activityFor() {
    await ensureAuth();
    let audit = [];
    try {
      const { data } = await supabaseClient().from("greenhouse_audit").select("*").order("created_at", { ascending: false }).limit(200);
      audit = (data || []).map((row) => ({ id: row.id, time: row.created_at, action: row.action, label: row.label, sale_id: row.sale_id, details: row.details || {} }));
    } catch (error) {
      audit = [];
    }
    const sales = await loadSales();
    return { ok: true, audit, deleted_sales: sales.filter((row) => row.deleted_at).sort((a, b) => String(b.deleted_at).localeCompare(String(a.deleted_at))).slice(0, 200) };
  }

  async function backupForDownload() {
    const [sales, products, settings] = await Promise.all([loadSales(), loadProducts(), loadSettings()]);
    const activity = await activityFor();
    return { ok: true, version: 1, created_at: nowIso(), settings, products, sales, audit: activity.audit };
  }

  function csvLine(values) {
    return values.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(";");
  }

  function csvForRows(rows) {
    const head = ["Дата", "Час", "Покупець", "Товар", "Кількість", "Од.", "Ціна", "Сума", "Оплата", "Примітка"];
    return "\ufeff" + [csvLine(head), ...rows.map((r) => csvLine([r.date, r.time, r.customer, r.product, r.quantity, r.unit, r.price, r.total, r.payment, r.note]))].join("\n");
  }

  function downloadText(text, filename) {
    const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleCsvClick(event) {
    const link = event.target.closest('a[href*="api/export.csv"], a[href*="api/report.csv"]');
    if (!link) return;
    event.preventDefault();
    try {
      const url = new URL(link.href);
      const sales = await loadSales();
      if (url.pathname.endsWith("/export.csv")) {
        const date = url.searchParams.get("date") || today();
        downloadText(csvForRows(rowsForDate(activeSales(sales), date)), `greenhouse-${date}.csv`);
        return;
      }
      const params = url.searchParams;
      let rows = [];
      if (params.get("period") === "month" && params.get("value")) {
        rows = activeSales(sales).filter((r) => monthKey(r.date) === params.get("value"));
      } else if (params.get("period") === "year" && params.get("value")) {
        rows = activeSales(sales).filter((r) => yearKey(r.date) === params.get("value"));
      } else {
        rows = archiveFromRows(sales, params).groups.flatMap((g) => g.sales);
      }
      downloadText(csvForRows(rows), "greenhouse-report.csv");
    } catch (error) {
      alert(error.message);
    }
  }

  async function handleBackupClick(event) {
    const link = event.target.closest('a[href*="api/backup.json"]');
    if (!link || !enabled) return;
    event.preventDefault();
    try {
      const data = await backupForDownload();
      downloadText(JSON.stringify(data, null, 2), `greenhouse-backup-${today()}.json`);
    } catch (error) {
      alert(error.message);
    }
  }

  async function cloudApi(path, options = {}) {
    const url = new URL(path, window.location.origin);
    const payload = parseBody(options);
    if (url.pathname === "/api/state") return stateFor(url.searchParams.get("date") || today());
    if (url.pathname === "/api/archive") return archiveFor(url.searchParams);
    if (url.pathname === "/api/reports") return reportsFor(url.searchParams);
    if (url.pathname === "/api/activity") return activityFor();
    if (url.pathname === "/api/backup.json") return backupForDownload();
    if (url.pathname === "/api/sale") return saveSale(payload);
    if (url.pathname === "/api/sale/delete") return deleteSale(payload);
    if (url.pathname === "/api/sale/restore") return restoreSale(payload);
    if (url.pathname === "/api/invoice/delete") return deleteInvoice(payload);
    if (url.pathname === "/api/products") return saveProducts(payload);
    if (url.pathname === "/api/settings") return saveSettings(payload);
    throw new Error("Маршрут не знайдено");
  }

  document.addEventListener("click", handleCsvClick);
  document.addEventListener("click", handleBackupClick);
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch(() => {});
    });
  }
})();
