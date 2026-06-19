const $ = (id) => document.getElementById(id);

const els = {
  cloudStatus: $("cloudStatus"),
  adminEmail: $("adminEmail"),
  passwordForm: $("passwordForm"),
  newPassword: $("newPassword"),
  repeatPassword: $("repeatPassword"),
  logoutBtn: $("logoutBtn"),
  toast: $("toast"),
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function setStatus(text, ok) {
  els.cloudStatus.textContent = text;
  els.cloudStatus.classList.toggle("status-pill--ok", ok);
  els.cloudStatus.classList.toggle("status-pill--warn", !ok);
}

async function loadAdmin() {
  if (!window.GreenhouseCloud?.enabled || !window.GreenhouseCloud.auth) {
    setStatus("Локальний режим", false);
    els.adminEmail.textContent = "Хмара вимкнена";
    return;
  }
  const user = await window.GreenhouseCloud.auth.getUser();
  setStatus("Підключено", true);
  els.adminEmail.textContent = user?.email || "-";
}

async function changePassword(event) {
  event.preventDefault();
  const password = els.newPassword.value;
  const repeat = els.repeatPassword.value;
  if (password !== repeat) {
    showToast("Паролі не співпадають");
    return;
  }
  try {
    await window.GreenhouseCloud.auth.updatePassword(password);
    els.passwordForm.reset();
    showToast("Пароль оновлено");
  } catch (error) {
    showToast(error.message);
  }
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
}

bindActionMenu();
els.passwordForm.addEventListener("submit", changePassword);
els.logoutBtn.addEventListener("click", () => window.GreenhouseCloud?.auth?.signOut());
loadAdmin().catch((error) => {
  setStatus("Помилка", false);
  showToast(error.message);
});
