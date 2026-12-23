const CHANNELS = [
  {
    id: "penza",
    title: "Пенза",
    channel: "Работа Пенза | Без вахты",
    inPhrase: "в Пензе",
    link: "https://max.ru/channel_penza_work",
  },
  {
    id: "kamyshin",
    title: "Камышин",
    channel: "Работа Камышин | Без вахты",
    inPhrase: "в Камышине",
    link: "https://max.ru/channel_kamyshin_work",
  },
  {
    id: "surgut",
    title: "Сургут",
    channel: "Работа Сургут | Без вахты",
    inPhrase: "в Сургуте",
    link: "https://max.ru/channel_surgut_work",
  },
  {
    id: "tyumen",
    title: "Тюмень",
    channel: "Работа Тюмень | Без вахты",
    inPhrase: "в Тюмени",
    link: "https://max.ru/channel_tyumen_work",
  },
  {
    id: "remote",
    title: "Удалёнка",
    channel: "Удалённая работа | Вакансии",
    inPhrase: "на удалёнке",
    link: "https://max.ru/channel_udalenka_work",
    remote: true,
  },
];

const CATEGORIES = [
  "Нефть и газ",
  "Строительство",
  "Торговля",
  "Транспорт и логистика",
  "Медицина",
  "Образование",
  "IT и связь",
  "Производство",
  "Общепит",
  "Административный персонал",
  "Другое",
];

const SCHEDULES = ["5/2", "2/2", "сменный", "полный день", "удалённо"];
const EXPERIENCE = ["не требуется", "требуется", "от 1 года", "1–3 года", "3–6 лет", "более 6 лет"];
const SALARY_MODES = [
  { id: "from", label: "от" },
  { id: "to", label: "до" },
  { id: "exact", label: "одна сумма" },
];
const SALARY_PERIODS = [
  { id: "month", label: "месяц", phrase: "в месяц" },
  { id: "hour", label: "час", phrase: "в час" },
  { id: "shift", label: "смена", phrase: "за смену" },
];
const CONTACT_METHODS = [
  { id: "phone", label: "Телефон" },
  { id: "link", label: "По ссылке" },
];

const DESC_LIMIT = 2500;
const STORE_DRAFT = "hr-vacancy-draft";
const STORE_DRAFT_OLD = "hr-vacancy-beta-draft";
const BOT_USERNAME =
  (document.querySelector('meta[name="hr-bot"]') || {}).content || "se13866640_bot";
const SUBSCRIBE_MSG =
  "Чтобы продолжить, нажмите Старт у бота и подпишитесь на канал, куда отправляете вакансию";
const PIN_PAY_HINT = "Перейдите в бота, чтобы оплатить закреп";
const PIN_HINT_PAID = "Закреп платный. Сумма — как в боте, для этого города.";
const PIN_HINT_POST = "Публикация платная. Сумма — как в боте, для этого города.";
const BOT_PAY_NEED = "Вам необходимо перейти в бота, чтобы оплатить. Счёт придёт сообщением в чат.";
const BUSY_MIN_MS = 800;
const SUCCESS_WAIT = "Ожидайте. Пока можете перейти в «Мои» и следить за статусом вашей вакансии.";
const SUCCESS_PAY = "Счёт ушёл в чат с ботом. Оплатите там — статус появится в «Мои».";

const apiState = {
  identified: false,
  userId: null,
  fixVacancyId: null,
  mode: "pin_paid",
  leftover: 0,
  modes: {},
  ctaNoPin: "Отправить на модерацию",
  ctaPin: "Оплатить закреп в боте",
  pinChoice: "nopin",
  mine: [],
  mineError: "",
  apiBase: "",
  apiCandidates: [],
  apiReady: false,
  apiDiscoveredAt: 0,
  apiDiscoverPromise: null,
  submitInFlight: false,
  pinPrice: 0,
  pricePost: 0,
};

const $ = (id) => document.getElementById(id);
const state = {
  channel: "surgut",
  category: "",
  schedules: [],
  salaryMode: "from",
  salaryPeriod: "month",
  contactMethod: "phone",
};

function channelById(id) {
  const key = id === "saratov" ? "remote" : id;
  return CHANNELS.find((c) => c.id === key) || CHANNELS[2];
}

function clearFormStorage() {
  try {
    localStorage.removeItem(STORE_DRAFT);
    localStorage.removeItem(STORE_DRAFT_OLD);
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem(STORE_DRAFT);
    sessionStorage.removeItem(STORE_DRAFT_OLD);
  } catch {
    /* ignore */
  }
}

function resetFormFields() {
  const keepChannel = state.channel;
  state.category = "";
  state.schedules = [];
  state.salaryMode = "from";
  state.salaryPeriod = "month";
  state.contactMethod = "phone";
  state.channel = keepChannel;
  apiState.fixVacancyId = null;
  apiState.pinChoice = "nopin";
  setFixBanner("");
  ["title", "company", "schedule", "experience", "salary", "description", "phone", "contact-link", "category"].forEach(
    (id) => {
      const el = $(id);
      if (el) el.value = "";
    }
  );
  renderAllChips();
  renderChannelOpen();
  renderRules();
  renderPreview();
}

function bindMaxWebApp() {
  try {
    const wa = window.WebApp;
    if (!wa) return;
    if (typeof wa.ready === "function") wa.ready();
    if (typeof wa.expand === "function") wa.expand();
  } catch {
    /* no Max bridge */
  }
}

function maxInitData() {
  try {
    const wa = window.WebApp;
    if (wa && wa.initData) return String(wa.initData);
  } catch {
    /* no Max bridge */
  }
  return "";
}

function maxStartParam() {
  try {
    const wa = window.WebApp;
    const unsafe = wa && wa.initDataUnsafe;
    if (unsafe && unsafe.start_param) return String(unsafe.start_param);
  } catch {
    /* no Max bridge */
  }
  return "";
}

function botChatUrl() {
  const name = String(BOT_USERNAME || "se13866640_bot").replace(/^@/, "");
  return name ? `https://max.ru/${name}` : "";
}

function hideBotPaySheet() {
  const sheet = $("bot-pay-step");
  if (sheet) sheet.hidden = true;
}

function hideBusy() {
  const sheet = $("busy-step");
  if (sheet) sheet.hidden = true;
}

function showBusy(text) {
  const sheet = $("busy-step");
  const msg = $("busy-msg");
  if (msg) {
    msg.textContent = text || "Отправляем вакансию. Это займёт несколько секунд.";
  }
  $("pin-step").hidden = true;
  hideBotPaySheet();
  const success = $("success");
  if (success) success.hidden = true;
  if (sheet) sheet.hidden = false;
}

function waitBusyMin(started) {
  const left = BUSY_MIN_MS - (Date.now() - started);
  if (left <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, left));
}

function readApiAmount(raw) {
  if (raw == null || raw === "") return null;
  if (typeof raw === "boolean") return null;
  const n = Number(String(raw).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.round(n));
}

function pinChipPrice(id) {
  const pin = Math.max(0, Number(apiState.pinPrice) || 0);
  const post = Math.max(0, Number(apiState.pricePost) || 0);
  if (id === "pin") {
    return (pinPostIsPaid() ? post : 0) + pin;
  }
  if (pinPostIsPaid()) return post;
  return 0;
}

function showBotPaySheet() {
  const sheet = $("bot-pay-step");
  const link = $("bot-pay-open");
  const title = $("bot-pay-title");
  const msg = $("bot-pay-msg");
  const amount = pinChipPrice(apiState.pinChoice);
  const url = botChatUrl();
  if (link && url) link.href = url;
  if (title) title.textContent = amount > 0 ? formatRub(amount) : "Оплата в боте";
  if (msg) msg.textContent = BOT_PAY_NEED;
  $("pin-step").hidden = true;
  if (sheet) sheet.hidden = false;
}

function pinChipIsPaid(id) {
  if (id === "pin") return pinAddonIsPaid();
  return pinChipPrice(id) > 0;
}

function submitGoesToBot() {
  return pinChipIsPaid(apiState.pinChoice);
}

function openMaxOrWeb(url) {
  if (!url) return;
  const wa = window.WebApp;
  try {
    if (wa && typeof wa.openMaxLink === "function") wa.openMaxLink(url);
  } catch {
    /* WebView may ignore openMaxLink */
  }
  try {
    window.open(url, "_blank", "noopener");
  } catch {
    window.location.href = url;
  }
}

function providerHeaders(base) {
  const headers = {};
  if (/\.loca\.lt$/i.test(new URL(base || window.location.origin).hostname)) {
    headers["Bypass-Tunnel-Reminder"] = "1";
  }
  if (/(?:\.pinggy-free\.link|\.free\.pinggy\.net|\.pinggy\.io|\.pinggy\.link)$/i.test(new URL(base || window.location.origin).hostname)) {
    headers["X-Pinggy-No-Screen"] = "1";
  }
  return headers;
}

async function boundedJson(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, Object.assign({}, options, {
      cache: "no-store", signal: ctrl.signal,
    }));
    let data = null;
    try { data = await res.json(); } catch { /* gateway error may be HTML */ }
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
}

async function apiHealth(base) {
  try {
    const { res, data } = await boundedJson((base || "") + "/api/health", {
      headers: providerHeaders(base),
    }, 4000);
    return res.ok && data && data.ok === true && data.miniapp === true && data.ready !== false;
  } catch {
    return false;
  }
}

async function discoverApi(force = false) {
  if (!force && apiState.apiReady && Date.now() - apiState.apiDiscoveredAt < 15000) {
    return apiState.apiBase;
  }
  if (apiState.apiDiscoverPromise) return apiState.apiDiscoverPromise;
  const work = (async function () {
    const stamp = Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    // Raw main is preferred over a potentially delayed GitHub Pages CDN.
    const sources = [
      "https://raw.githubusercontent.com/DMS158/glavny-hr/main/api.json?v=" + stamp,
      "https://dms158.github.io/glavny-hr/api.json?v=" + stamp,
      "api.json?v=" + stamp,
    ];
    const found = await Promise.all(sources.map(async function (url) {
      try {
        const { res, data } = await boundedJson(url, {}, 3500);
        const value = String((data && (data.api || data.url)) || "").replace(/\/$/, "");
        if (!res.ok || !/^https:\/\//i.test(value)) return null;
        const parsed = new URL(value);
        return parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/" ? null : value;
      } catch { return null; }
    }));
    const candidates = Array.from(new Set(found.filter(Boolean)));
    // Include a previously known live endpoint if discovery sources are briefly unavailable.
    if (apiState.apiBase && !candidates.includes(apiState.apiBase)) {
      candidates.push(apiState.apiBase);
    }
    // Same-origin local server, if the HTML is served directly from MAXHR.
    candidates.push("");
    const checks = await Promise.all(candidates.map(apiHealth));
    apiState.apiCandidates = candidates.filter((_, i) => checks[i]);
    apiState.apiReady = apiState.apiCandidates.length > 0;
    apiState.apiBase = apiState.apiReady ? apiState.apiCandidates[0] : "";
    apiState.apiDiscoveredAt = Date.now();
    return apiState.apiBase;
  })();
  apiState.apiDiscoverPromise = work;
  try { return await work; }
  finally { apiState.apiDiscoverPromise = null; }
}

function apiUrlWithAuth(path, initData, isLoca) {
  let url = (apiState.apiBase || "") + path;
  const bits = [];
  if (initData) bits.push("initData=" + encodeURIComponent(initData));
  if (isLoca) bits.push("bypass-tunnel-reminder=1");
  if (!bits.length) return url;
  return url + (url.indexOf("?") >= 0 ? "&" : "?") + bits.join("&");
}

async function apiFetch(path, opts) {
  const initData = maxInitData();
  const method = String((opts && opts.method) || "GET").toUpperCase();
  const isGet = method === "GET";
  if (!apiState.apiReady || Date.now() - apiState.apiDiscoveredAt > 15000) {
    await discoverApi();
  }
  if (!apiState.apiReady) throw new Error("network");
  const timeoutMs = isGet ? 25000 : 30000;
  for (let attempt = 0; attempt < (isGet ? 2 : 1); attempt += 1) {
    const isLoca = /loca\.lt/i.test(apiState.apiBase || "");
    const headers = providerHeaders(apiState.apiBase);
    if (!isGet) headers["Content-Type"] = "text/plain;charset=UTF-8";
    Object.assign(headers, (opts && opts.headers) || {});
    const url = apiUrlWithAuth(path, initData, isLoca);
    const fetchOpts = Object.assign({}, opts, { headers });
    if (!isGet && fetchOpts.body && typeof fetchOpts.body !== "string") {
      fetchOpts.body = JSON.stringify(fetchOpts.body);
    }
    try {
      const result = await boundedJson(url, fetchOpts, timeoutMs);
      // A JSON response from the app is authoritative, even if it is a business error.
      if (result.data && typeof result.data.ok === "boolean") return result;
      // Do not mistake a provider's gateway HTML page for a bot response.
      if (!result.res.ok || !result.data) throw new Error("gateway");
      return result;
    } catch (err) {
      apiState.apiReady = false;
      apiState.apiDiscoveredAt = 0;
      // GETs are safe after a tunnel change; never automatically repeat a POST whose
      // response was lost because the first request may already have reached the bot.
      if (isGet && attempt === 0) {
        await discoverApi(true);
        if (apiState.apiReady) continue;
      }
      const aborted = err && (err.name === "AbortError" || err.code === 20);
      const error = new Error(aborted ? "timeout" : "network");
      error.cause = err;
      error.timeout = aborted;
      error.timeoutMs = timeoutMs;
      throw error;
    }
  }
  throw new Error("network");
}

function parseStartMeta(start) {
  const s = String(start || "");
  const meta = { city: "", leftover: 0, modes: {}, current: "" };
  const cityM = s.match(/emp_([a-z]+)/i);
  if (cityM) meta.city = cityM[1] === "saratov" ? "remote" : cityM[1];
  const cur = s.match(/emp_[a-z]+_([FPW])/i);
  if (cur) meta.current = cur[1];
  const left = s.match(/_L(\d+)/);
  if (left) meta.leftover = parseInt(left[1], 10) || 0;
  const chipToCh = { p: "penza", k: "kamyshin", s: "surgut", t: "tyumen", r: "remote" };
  for (const mm of s.matchAll(/_([skptr])([FPW])/g)) {
    meta.modes[chipToCh[mm[1]] || mm[1]] = mm[2];
  }
  if (meta.city && meta.current && !meta.modes[meta.city]) meta.modes[meta.city] = meta.current;
  return meta;
}

function formatRub(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  return `${v} ₽`;
}

function applyPricesFromApi(data) {
  if (!data || typeof data !== "object") return;
  if (data.mode) apiState.mode = data.mode;
  const leftover = readApiAmount(data.leftover);
  if (leftover != null) apiState.leftover = leftover;
  const pin = readApiAmount(data.pin_price);
  if (pin != null) apiState.pinPrice = pin;
  const post = readApiAmount(data.price_post);
  if (post != null) apiState.pricePost = post;
  if (data.cta_no_pin) apiState.ctaNoPin = data.cta_no_pin;
  if (data.cta_pin) apiState.ctaPin = data.cta_pin;
}

function letterToMode(letter) {
  if (letter === "W") return "paid";
  if (letter === "P" || letter === "F") return "pin_paid";
  return "";
}

function applyModeForChannel(channelId) {
  const letter = apiState.modes[channelId] || apiState.modes[channelId === "remote" ? "saratov" : channelId];
  const mode = letterToMode(letter) || apiState.mode || "pin_paid";
  apiState.mode = mode;
  const leftover = apiState.leftover;
  if (mode === "paid") {
    apiState.ctaNoPin = leftover > 0 ? "Отправить на модерацию" : "Оплатить публикацию в боте";
    apiState.ctaPin = leftover > 0 ? "Оплатить закреп в боте" : "Оплатить в боте";
  } else if (mode === "pin_paid") {
    apiState.ctaNoPin = "Отправить на модерацию";
    apiState.ctaPin = "Оплатить закреп в боте";
  } else {
    apiState.ctaNoPin = "Отправить на модерацию";
    apiState.ctaPin = "Оплатить закреп в боте";
  }
}

function chipId(item) {
  if (typeof item === "string" || typeof item === "number") return String(item);
  if (item && item.id != null && item.id !== "") return String(item.id);
  return String(item || "");
}

function chipLabel(item) {
  if (typeof item === "string" || typeof item === "number") return String(item);
  return String((item && (item.label || item.title)) || item || "");
}

function selectedChipValue(containerId) {
  const box = $(containerId);
  if (!box) return "";
  const on = box.querySelector(".chip.is-on");
  if (!on) return "";
  return String(on.getAttribute("data-id") || on.textContent || "").trim();
}

function categoryFromIndex(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return "";
  if (/^\d+$/.test(s)) {
    const idx = parseInt(s, 10);
    if (idx >= 0 && idx < CATEGORIES.length) return CATEGORIES[idx];
  }
  return s;
}

function setCategory(value) {
  const v = categoryFromIndex(typeof value === "string" ? value.trim() : chipLabel(value).trim());
  state.category = v;
  const hidden = $("category");
  if (hidden) hidden.value = v;
  const box = $("cat-chips");
  if (box) box.setAttribute("data-selected", v);
}

function readCategory() {
  const hidden = $("category") ? $("category").value.trim() : "";
  const box = $("cat-chips");
  const fromBox = box ? String(box.getAttribute("data-selected") || "").trim() : "";
  const raw =
    categoryFromIndex(state.category) ||
    categoryFromIndex(hidden) ||
    categoryFromIndex(fromBox) ||
    categoryFromIndex(selectedChipValue("cat-chips"));
  if (raw && state.category !== raw) setCategory(raw);
  return raw;
}

function selectedListFor(selected, multi) {
  if (multi) return (Array.isArray(selected) ? selected : []).map(String);
  if (selected == null || selected === "") return [];
  return [String(selected)];
}

function syncChipOn(el, selected, { multi = false } = {}) {
  if (!el) return;
  const selectedList = selectedListFor(selected, multi);
  el.querySelectorAll(".chip").forEach((btn) => {
    const on = selectedList.includes(String(btn.getAttribute("data-id") || ""));
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function chips(el, items, selected, onPick, { multi = false } = {}) {
  if (!el) return;
  el._chipItems = items;
  el._chipOnPick = onPick;
  el._chipMulti = multi;
  const signature = items.map(chipId).join("\0");
  if (el.dataset.chipSig !== signature || !el.querySelector(".chip")) {
    el.innerHTML = "";
    el.dataset.chipSig = signature;
    items.forEach((item) => {
      const id = chipId(item);
      const label = chipLabel(item);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.setAttribute("data-id", id);
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = label;
      el.appendChild(btn);
    });
  }
  syncChipOn(el, selected, { multi });
  if (el.dataset.chipBound === "1") return;
  el.dataset.chipBound = "1";
  let fromPointer = false;
  const pick = (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest(".chip") : null;
    if (!btn || !el.contains(btn)) return;
    const id = String(btn.getAttribute("data-id") || "");
    const itemsNow = el._chipItems || [];
    const item = itemsNow.find((it) => chipId(it) === id) || id;
    const handler = el._chipOnPick;
    if (typeof handler === "function") handler(item);
  };
  el.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    fromPointer = true;
    pick(ev);
  });
  el.addEventListener("click", (ev) => {
    if (fromPointer) {
      fromPointer = false;
      return;
    }
    pick(ev);
  });
}

function phoneDigits(raw) {
  return String(raw || "")
    .replace(/доб\.?\s*\d{1,6}/i, "")
    .replace(/\D/g, "");
}

function isValidPhone(raw) {
  const d = phoneDigits(raw);
  if (d.length === 6 || d.length === 7) return true;
  if (d.length === 10) return true;
  if (d.length === 11 && (d[0] === "7" || d[0] === "8")) return true;
  return false;
}

function isValidLink(raw) {
  const s = String(raw || "").trim();
  if (!s) return false;
  if (s.startsWith("@") && s.length >= 2) return true;
  if (/^https?:\/\/\S+/i.test(s)) return true;
  if (/^(t\.me|telegram\.me|vk\.com|vkontakte\.ru|max\.ru)\//i.test(s)) return true;
  return false;
}

function moneyDigits(raw) {
  return String(raw || "").replace(/[^\d]/g, "");
}

function formatMoney(raw) {
  const d = moneyDigits(raw);
  if (!d) return "";
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function periodPhrase(id) {
  return (SALARY_PERIODS.find((p) => p.id === id) || SALARY_PERIODS[0]).phrase;
}

function salaryDisplay(d) {
  const amount = formatMoney(d.salary);
  if (!amount) return "Зарплата не указана";
  const period = periodPhrase(d.salaryPeriod);
  if (d.salaryMode === "to") return `до ${amount} ₽ ${period}`;
  if (d.salaryMode === "exact") return `${amount} ₽ ${period}`;
  return `от ${amount} ₽ ${period}`;
}

function scheduleLine(d) {
  const custom = (d.scheduleCustom || "").trim();
  const parts = [...(d.schedules || [])];
  if (custom && !parts.includes(custom)) parts.push(custom);
  return parts.join(", ");
}

function contactLines(d) {
  const lines = [];
  if ((d.phone || "").trim()) lines.push(`📞 Контакт работодателя: ${d.phone.trim()}`);
  if ((d.contactLink || "").trim()) lines.push(`🔗 Отклик: ${d.contactLink.trim()}`);
  return lines;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function mdLite(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|\n)\* (.+)/g, "$1• $2");
}

function formatMissing(names) {
  if (!names.length) return "";
  if (names.length === 1) return "Заполните " + names[0];
  return "Заполните: " + names.join(", ");
}

function readForm() {
  const category = readCategory();
  return {
    channel: state.channel,
    category,
    title: $("title").value.trim(),
    company: $("company").value.trim(),
    schedules: [...state.schedules],
    scheduleCustom: $("schedule").value.trim(),
    experience: $("experience").value.trim(),
    salary: $("salary").value.trim(),
    salaryMode: state.salaryMode,
    salaryPeriod: state.salaryPeriod,
    description: $("description").value.trim(),
    phone: $("phone").value.trim(),
    contactLink: $("contact-link").value.trim(),
    contactMethod: state.contactMethod,
  };
}

function missingFields(d) {
  const miss = [];
  if (!d.channel) miss.push("канал");
  if (!categoryFromIndex(d.category)) miss.push("категорию");
  if (!d.title || d.title.length < 2) miss.push("должность");
  if (!d.company || d.company.length < 2) miss.push("компанию");
  if (!scheduleLine(d)) miss.push("график");
  if (!d.experience) miss.push("опыт");
  if (!moneyDigits(d.salary) || !d.salaryPeriod) miss.push("зарплату");
  const phoneOk = d.phone && isValidPhone(d.phone);
  const linkOk = d.contactLink && isValidLink(d.contactLink);
  if (d.phone && !isValidPhone(d.phone)) miss.push("корректный телефон");
  else if (d.contactLink && !isValidLink(d.contactLink)) miss.push("ссылку или @ник");
  else if (!phoneOk && !linkOk) miss.push("контакты");
  return miss;
}

function formatPost(d) {
  const ch = channelById(d.channel);
  const company = d.company || "Компания не указана";
  const title = d.title || "Без названия";
  const lines = [
    `📍 ${ch.title}`,
    `📂 Категория: ${d.category || "не выбрана"}`,
    `🏢 Организация: ${company}`,
    "",
    `🔨 Должность: **${title}**`,
    `💰 Зарплата: ${salaryDisplay(d)}`,
    `🕒 График: ${scheduleLine(d) || "Не указан"}`,
  ];
  if (d.experience) lines.push(`📋 Опыт: ${d.experience}`);
  lines.push("", ...contactLines(d));
  if (d.description) {
    const desc = d.description.length > 900 ? d.description.slice(0, 897) + "..." : d.description;
    lines.push("", "📄 " + desc);
  }
  return lines.join("\n");
}

function channelShortName(ch) {
  return ch.channel.replace(" | Без вахты", "").replace(" | Вакансии", "");
}

function postHeadHtml(ch) {
  const name = channelShortName(ch);
  const letter = (name.replace("Работа ", "").replace("Удалённая ", "").trim()[0] || "Р").toUpperCase();
  return `<div class="post-head"><div class="post-ava">${escapeHtml(letter)}</div><div><div class="post-ch">${escapeHtml(name)}</div><div class="post-time">сейчас</div></div></div>`;
}

function renderChannelOpen() {
  const ch = channelById(state.channel);
  const box = $("channel-open");
  if (!box) return;
  if (ch.link) {
    box.innerHTML = `<a href="${escapeHtml(ch.link)}" target="_blank" rel="noopener">${escapeHtml(ch.link)}</a>`;
  } else {
    box.textContent = "ссылка канала";
  }
}

function renderRules() {
  const el = $("channel-rules");
  if (!el) return;
  const ch = channelById(state.channel);
  if (ch.rules_html) {
    el.innerHTML = `<h3>📋 Правила канала</h3>${ch.rules_html}`;
    return;
  }
  let where;
  let can;
  if (ch.remote) {
    where = "удалённая работа <strong>по всей России</strong>";
    can = `<li>только удалёнка, не офис в городе</li>
      <li>без вахты и «гибрида ради офиса»</li>`;
  } else {
    where = `работа <strong>только ${escapeHtml(ch.inPhrase)}</strong>`;
    can = `<li>адрес и выход — ${escapeHtml(ch.inPhrase)}</li>
      <li>не другой город и не вахта</li>`;
  }
  el.innerHTML = `
    <h3>📋 Правила канала</h3>
    <p>Публикуем: ${where}.</p>
    <p class="rules-ok">✅ Можно</p>
    <ul>${can}
      <li>зарплата цифрой</li>
      <li>живые контакты для отклика</li>
    </ul>
    <p class="rules-no">🚫 Не публикуем</p>
    <ul>
      <li>вахту и вахтовый метод</li>
      <li>курьеров и доставку</li>
    </ul>
    <p class="rules-foot">Модератор может отклонить. Нажимая кнопку — соглашаетесь.</p>
  `;
}

function renderSalaryLive() {
  const el = $("salary-live");
  if (!el) return;
  const d = readForm();
  el.textContent = moneyDigits(d.salary) ? salaryDisplay(d) : "В посте: сумма и период";
}

function renderPreview() {
  const d = readForm();
  const ch = channelById(d.channel);
  const body =
    d.title || d.company || d.description
      ? mdLite(formatPost(d))
      : `<p class="empty">Заполните форму — здесь появится пост для канала.</p>`;
  $("channel-post").innerHTML = postHeadHtml(ch) + body;
  const n = d.description.length;
  $("desc-count").textContent = `${n}/${DESC_LIMIT}`;
  $("preview-count").textContent = `${n}/${DESC_LIMIT}`;
  renderSalaryLive();
}

function showError(msg, id = "form-error") {
  const el = $(id);
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = msg;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setTab(name) {
  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.tab === name);
  });
  document.querySelectorAll(".tab").forEach((t) => {
    t.classList.toggle("is-active", t.id === "tab-" + name);
  });
  if (name === "preview") renderPreview();
  $("scroll").scrollTop = 0;
}

function setNav(name) {
  const screen = name === "mine" ? "mine" : "home";
  document.querySelectorAll(".tabbar-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.nav === screen);
  });
  document.querySelectorAll(".screen").forEach((s) => {
    s.classList.toggle("is-active", s.dataset.screen === screen);
  });
  if (screen === "mine") renderMine();
  else setTab(document.querySelector(".seg-btn.is-active")?.dataset.tab || "write");
  const sc = $("scroll");
  if (sc) sc.scrollTop = 0;
}

function renderMine() {
  const box = $("mine-list");
  const items = apiState.mine;
  $("mine-dot").hidden = items.length === 0;
  $("mine-dot").textContent = String(items.length);
  const legend = `<div class="mine-legend">
      <p>Список и статусы — из бота, не с устройства. Закрытие приложения их не стирает.</p>
      <ul>
        <li><span class="st">ожидает оплату</span> / не оплачено — ${PIN_PAY_HINT}</li>
        <li><span class="st">оплачено</span> — платёж подтверждён, дальше модерация</li>
        <li><span class="st">на модерации</span> / необходимо проверить — у администратора</li>
        <li><span class="st">на исправлении</span> — нажмите карточку, поправьте и отправьте снова</li>
        <li><span class="st">опубликована</span> / <span class="st">отклонено</span></li>
        <li><span class="st">удалено</span> / <span class="st">заблокировано</span> — строка остаётся, править нельзя</li>
      </ul>
      <button class="cta mine-ask" type="button" id="mine-ask">Обновить статусы</button>
    </div>`;
  const errHtml = apiState.mineError
    ? `<div class="mine-empty">${escapeHtml(apiState.mineError)}</div>`
    : "";
  if (!apiState.identified) {
    box.innerHTML =
      legend +
      `<div class="mine-empty">Откройте из Макса — список и статусы берутся из бота.</div>`;
    bindMineAsk();
    return;
  }
  if (!items.length) {
    box.innerHTML =
      legend +
      (errHtml ||
        `<div class="mine-empty">Пока нет вакансий. После отправки они появятся здесь со статусом из бота.</div>`);
    bindMineAsk();
    return;
  }
  const cards = items
    .map((it) => {
      const hint = it.hint
        ? `<div class="micro mine-hint">${escapeHtml(it.hint)}</div>`
        : "";
      const comment = it.comment
        ? `<div class="micro">${escapeHtml(it.comment)}</div>`
        : "";
      const edit = Boolean(it.can_edit);
      const cls = edit ? "mine-card is-edit" : "mine-card is-static";
      const role = edit ? ' role="button" tabindex="0"' : "";
      return `<article class="${cls}" data-id="${escapeHtml(String(it.id || ""))}"${role}>
        <strong>${escapeHtml(it.title)}</strong>
        <div class="micro">${escapeHtml(it.city)} · ${escapeHtml(it.company)}</div>
        <span class="st">${escapeHtml(it.status)}</span>
        ${hint}${comment}
      </article>`;
    })
    .join("");
  box.innerHTML = legend + errHtml + cards;
  bindMineAsk();
  bindMineCards();
}

function bindMineAsk() {
  const btn = $("mine-ask");
  if (btn) btn.addEventListener("click", () => refreshMine());
}

function bindMineCards() {
  document.querySelectorAll(".mine-card.is-edit").forEach((card) => {
    const open = () => {
      const id = Number(card.getAttribute("data-id") || 0);
      const row = apiState.mine.find((it) => Number(it.id) === id);
      if (row) openRevisionFromMine(row);
    };
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });
}

function setFixBanner(text) {
  const el = $("fix-banner");
  if (!el) return;
  const t = String(text || "").trim();
  el.hidden = !t;
  el.textContent = t ? `Модератор просит поправить: ${t}` : "";
}

function openRevisionFromMine(it) {
  if (!it || !it.can_edit) return;
  apiState.fixVacancyId = it.id;
  const draft = it.fields && typeof it.fields === "object" ? it.fields : it;
  applyDraft(draft);
  renderAllChips();
  renderChannelOpen();
  renderRules();
  renderPreview();
  renderPinStep();
  setFixBanner(it.comment || draft.comment || "");
  setNav("home");
  setTab("write");
}

function showSubscribe(data) {
  const sheet = $("subscribe-step");
  const msg = $("subscribe-msg");
  const link = $("subscribe-open");
  const bot = $("subscribe-bot");
  const titleEl = $("subscribe-title");
  const retry = $("subscribe-retry");
  const needSub = !!(data && data.need_subscribe);
  const needStart = !!(data && data.need_start);
  // Уже подписан — только Старт. Уже нажал Старт — только канал.
  // Оба нет — сначала канал; кнопку бота сервер пришлёт следующим ответом.
  const showChannel = needSub || (!needSub && !needStart);
  const showBot = needStart && !needSub;
  if (msg) msg.textContent = (data && data.message) || SUBSCRIBE_MSG;
  const url = (data && (data.channel_url || data.channelUrl)) || channelById(state.channel).link || "";
  const title = (data && (data.channel_title || data.channelTitle)) || channelById(state.channel).channel || "";
  if (link) {
    link.hidden = !showChannel;
    link.href = url || "#";
    link.textContent = title ? `Открыть «${title}»` : "Открыть канал";
    link.onclick = (e) => {
      e.preventDefault();
      if (showChannel) openMaxOrWeb(url);
    };
  }
  if (bot) {
    const botUrl = botChatUrl();
    bot.hidden = !showBot;
    if (botUrl) bot.href = botUrl;
    bot.textContent = "Открыть бота";
    bot.onclick = (e) => {
      e.preventDefault();
      if (showBot) openMaxOrWeb(botUrl);
    };
  }
  if (titleEl) titleEl.textContent = showBot ? "Старт у бота" : "Два условия";
  if (retry) {
    retry.textContent = showBot
      ? "Я нажал Старт — отправить снова"
      : "Я подписался — отправить снова";
  }
  hideBusy();
  $("pin-step").hidden = true;
  if (sheet) sheet.hidden = false;
}

function pinCtaLabel() {
  return apiState.pinChoice === "pin" ? apiState.ctaPin : apiState.ctaNoPin;
}

function pinPostIsPaid() {
  return apiState.mode === "paid" && !(Number(apiState.leftover || 0) > 0);
}

function pinAddonIsPaid() {
  return true;
}

function bindPinChoices() {
  const chipsEl = $("pin-choice-chips");
  if (!chipsEl || chipsEl.dataset.chipBound === "1") return;
  chipsEl.dataset.chipBound = "1";
  const pick = (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest(".chip") : null;
    if (!btn || !chipsEl.contains(btn)) return;
    const id = String(btn.getAttribute("data-id") || "");
    if (id !== "pin" && id !== "nopin") return;
    apiState.pinChoice = id;
    renderPinStep();
    if (pinChipIsPaid(id)) showBotPaySheet();
    else hideBotPaySheet();
  };
  chipsEl.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    pick(ev);
  });
}

function renderPinStep() {
  bindPinChoices();
  const chipsEl = $("pin-choice-chips");
  if (chipsEl) {
    chipsEl.querySelectorAll(".chip").forEach((btn) => {
      const id = String(btn.getAttribute("data-id") || "");
      const on = id === apiState.pinChoice;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      const badge = btn.querySelector(".chip-badge");
      const amount = pinChipPrice(id);
      const paid = pinChipIsPaid(id);
      if (badge) {
        badge.textContent = paid
          ? amount > 0
            ? `платно · ${formatRub(amount)}`
            : "платно"
          : "бесплатно";
        badge.classList.toggle("chip-badge-pay", paid);
        badge.classList.toggle("chip-badge-free", !paid);
      }
      btn.classList.toggle("pin-opt-pay", id === "pin");
    });
  }
  const hint = $("pin-hint");
  if (hint) {
    const pin = Number(apiState.pinPrice) || 0;
    const post = Number(apiState.pricePost) || 0;
    if (pinPostIsPaid()) {
      hint.textContent =
        post > 0
          ? `Публикация ${formatRub(post)}. Закреп ${formatRub(pin)}. ${BOT_PAY_NEED}`
          : PIN_HINT_POST;
    } else if (pin > 0) {
      hint.textContent = `Закреп ${formatRub(pin)}. ${BOT_PAY_NEED}`;
    } else {
      hint.textContent = PIN_HINT_PAID;
    }
    hint.hidden = false;
  }
  const btn = $("cta-pin-send");
  if (btn) btn.textContent = pinCtaLabel();
}

function applyDraft(d) {
  if (!d) return;
  const channelId = d.channel || d.city || state.channel;
  state.channel = channelId === "saratov" ? "remote" : channelId;
  setCategory(d.category || state.category || "");
  state.salaryMode = d.salaryMode || "from";
  state.salaryPeriod = d.salaryPeriod || "month";
  if (Array.isArray(d.schedules)) {
    state.schedules = d.schedules.filter((s) => SCHEDULES.includes(s));
    $("schedule").value = d.scheduleCustom || "";
  } else if (d.schedule && SCHEDULES.includes(d.schedule)) {
    state.schedules = [d.schedule];
    $("schedule").value = "";
  } else {
    state.schedules = [];
    $("schedule").value = d.schedule || d.scheduleCustom || "";
  }
  $("title").value = d.title || "";
  $("company").value = d.company || "";
  $("experience").value = d.experience || "";
  $("salary").value = d.salary || "";
  $("description").value = d.description || "";
  $("phone").value = d.phone || "";
  const oldExtra = d.contactLink || (d.contactMode === "max" ? d.extra : "") || "";
  $("contact-link").value = oldExtra;
  if (d.contactMethod === "phone" || d.contactMethod === "link") {
    state.contactMethod = d.contactMethod;
  } else if (oldExtra && !d.phone) {
    state.contactMethod = "link";
  } else {
    state.contactMethod = "phone";
  }
}

function renderContactMethod() {
  const chipsEl = $("contact-method-chips");
  if (!chipsEl) return;
  chips(chipsEl, CONTACT_METHODS, state.contactMethod, (m) => {
    state.contactMethod = m.id;
    renderContactMethod();
  });
  $("contact-phone-block").hidden = state.contactMethod !== "phone";
  $("contact-link-block").hidden = state.contactMethod !== "link";
}

function renderAllChips() {
  chips($("channel-chips"), CHANNELS, state.channel, (c) => {
    state.channel = c.id;
    applyModeForChannel(c.id);
    loadModeFromApi();
    renderPinStep();
    renderAllChips();
    renderChannelOpen();
    renderRules();
    renderPreview();
  });
  chips($("cat-chips"), CATEGORIES, state.category, (c) => {
    setCategory(c);
    syncChipOn($("cat-chips"), state.category);
  });
  chips(
    $("schedule-chips"),
    SCHEDULES,
    state.schedules,
    (s) => {
      const i = state.schedules.indexOf(s);
      if (i >= 0) state.schedules.splice(i, 1);
      else state.schedules.push(s);
      renderAllChips();
      renderPreview();
    },
    { multi: true }
  );
  chips($("exp-chips"), EXPERIENCE, $("experience").value, (s) => {
    $("experience").value = s;
    renderAllChips();
  });
  chips($("salary-mode-chips"), SALARY_MODES, state.salaryMode, (m) => {
    state.salaryMode = m.id;
    renderAllChips();
    renderPreview();
  });
  chips($("salary-period-chips"), SALARY_PERIODS, state.salaryPeriod, (p) => {
    state.salaryPeriod = p.id;
    renderAllChips();
    renderPreview();
  });
  renderContactMethod();
}

function wrapSelection(before, after = before) {
  const el = $("description");
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const v = el.value;
  el.value = v.slice(0, start) + before + v.slice(start, end) + after + v.slice(end);
  el.focus();
  el.setSelectionRange(start + before.length, end + before.length);
  renderPreview();
}

async function openPinStep() {
  const d = readForm();
  const miss = missingFields(d);
  const onPreview = $("tab-preview").classList.contains("is-active");
  showError("");
  showError("", "preview-error");
  if (miss.length) {
    const msg = formatMissing(miss);
    if (onPreview) showError(msg, "preview-error");
    else showError(msg);
    return;
  }
  if (!apiState.identified) {
    const msg = "Откройте мини-приложение из Макса, чтобы отправить вакансию.";
    if (onPreview) showError(msg, "preview-error");
    else showError(msg);
    return;
  }
  showError("", "pin-error");
  $("pin-step").hidden = false;
  renderPinStep();
  await loadModeFromApi();
}

function rememberMineFromServer(row) {
  if (!row || !row.id) return;
  apiState.mine = [row, ...apiState.mine.filter((it) => it.id !== row.id)].slice(0, 50);
}

function goToMineAfterSubmit(data) {
  const paidPath = data && data.status === "pending_payment";
  const row = data && data.vacancy;
  if (row) {
    if (paidPath && !row.status) row.status = "ожидает оплату";
    rememberMineFromServer(row);
  }
  hideBusy();
  hideBotPaySheet();
  $("pin-step").hidden = true;
  resetFormFields();
  clearFormStorage();
  renderMine();
  refreshMine();
  const title = $("success-title");
  const msg = $("success-msg");
  if (paidPath) {
    if (title) title.textContent = "Счёт в боте";
    if (msg) msg.textContent = SUCCESS_PAY;
  } else {
    if (title) title.textContent = "Отправлено на модерацию";
    if (msg) msg.textContent = SUCCESS_WAIT;
  }
  const sheet = $("success");
  if (sheet) sheet.hidden = false;
}

function optimisticMineRow(form, pin) {
  const ch = (CHANNELS || []).find((c) => c.id === form.channel) || {};
  return {
    id: apiState.fixVacancyId || -Date.now(),
    title: form.title || "Без названия",
    company: form.company || "",
    city: ch.title || "",
    city_id: form.channel,
    status: pin ? "ожидает оплату" : "на модерации",
    hint: "",
    comment: "",
    can_edit: false,
    fields: {},
  };
}

function showMineSending(row) {
  rememberMineFromServer(row);
  showBusy();
}

function restorePinStep() {
  hideBusy();
  hideBotPaySheet();
  const success = $("success");
  if (success) success.hidden = true;
  $("pin-step").hidden = false;
  setNav("home");
}

async function submitVacancy() {
  if (apiState.submitInFlight) return;
  apiState.submitInFlight = true;
  showError("", "pin-error");
  const btn = $("cta-pin-send");
  if (btn) btn.disabled = true;
  try {
    // A form can stay open longer than the temporary tunnel lifespan.
    // Always check the current public endpoint before sending a mutation.
    await discoverApi(true);
    if (!apiState.apiReady) {
      showError("Сервер бота недоступен. Подождите минуту и нажмите отправку ещё раз.", "pin-error");
      return;
    }
    const d = readForm();
    const extra = {
      ...d,
      with_pin: apiState.pinChoice === "pin",
    };
    if (apiState.fixVacancyId) extra.vacancy_id = apiState.fixVacancyId;
    const payload = {
      initData: maxInitData(),
      city: d.channel,
      channel: d.channel,
      category: d.category,
      pin: apiState.pinChoice === "pin",
      fields: extra,
      with_pin: extra.with_pin,
      ...extra,
    };
    if (apiState.fixVacancyId) payload.vacancy_id = apiState.fixVacancyId;
    const goBot = submitGoesToBot();
    const started = Date.now();
    showMineSending(optimisticMineRow(d, extra.with_pin));
    const { res, data } = await apiFetch("/api/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await waitBusyMin(started);
    if (data && (data.need_subscribe || data.need_start)) {
      restorePinStep();
      showSubscribe(data);
      return;
    }
    if (!res.ok || !data || !data.ok) {
      restorePinStep();
      showError(
        (data && (data.message || data.error)) || "Не удалось отправить. Попробуйте ещё раз.",
        "pin-error"
      );
      return;
    }
    if (goBot) openMaxOrWeb(botChatUrl());
    goToMineAfterSubmit(data);
  } catch (err) {
    restorePinStep();
    const msg = err && err.timeout
      ? "Сервер не ответил вовремя. Проверьте «Мои», прежде чем отправлять повторно."
      : "Связь с ботом прервалась. Проверьте «Мои» и, если вакансии нет, попробуйте ещё раз.";
    showError(msg, "pin-error");
  } finally {
    apiState.submitInFlight = false;
    if (btn) btn.disabled = false;
  }
}

function mineFailText(res, data, err) {
  if (err && err.timeout) {
    return (
      "Сервер не ответил вовремя" +
      (err.timeoutMs ? " (" + Math.round(err.timeoutMs / 1000) + "с)" : "") +
      ". Список ниже — как был; нажмите «Обновить статусы»."
    );
  }
  if (data && data.error) return String(data.error);
  const status = res && res.status ? res.status : 0;
  if (status) {
    return "Не удалось загрузить список (HTTP " + status + "). Нажмите «Обновить статусы».";
  }
  const detail = err && err.message ? String(err.message) : "сеть/CORS";
  return "Не удалось загрузить список (" + detail + "). Нажмите «Обновить статусы».";
}

async function loadMineOnce() {
  const bases = preferLocaUrls(
    [apiState.apiBase]
      .concat(apiState.apiCandidates || [])
      .filter(function (u, i, a) {
        return a.indexOf(u) === i;
      })
  );
  if (!bases.length) bases.push("");
  let lastRes = null;
  let lastData = null;
  let lastErr = null;
  for (let i = 0; i < bases.length; i += 1) {
    apiState.apiBase = bases[i];
    try {
      const { res, data } = await apiFetch("/api/mine");
      lastRes = res;
      lastData = data;
      if (data && data.ok && Array.isArray(data.items)) {
        apiState.mine = data.items;
        apiState.mineError = "";
        apiState.identified = data.identified !== false;
        return true;
      }
      if (data && data.reason === "open_in_max") {
        apiState.identified = false;
        apiState.mineError =
          (data && data.error) || "Откройте из Макса — список и статусы берутся из бота.";
        return true;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  apiState.mineError = mineFailText(lastRes, lastData, null);
  return false;
}

async function refreshMine() {
  if (!apiState.identified) {
    apiState.mineError = "Откройте из Макса — список и статусы берутся из бота.";
    renderMine();
    return;
  }
  if (!apiState.apiReady && !apiState.apiBase) {
    await discoverApi();
  }
  if (!apiState.apiReady && !apiState.apiBase) {
    apiState.mineError =
      "Нет связи с ботом через интернет. Нажмите «Обновить статусы».";
    renderMine();
    return;
  }
  try {
    await loadMineOnce();
  } catch (err) {
    apiState.mineError = mineFailText(null, null, err);
  }
  renderMine();
}

async function loadBootstrapFix() {
  try {
    const { data } = await apiFetch("/api/bootstrap");
    if (!data || !data.ok) return;
    if (data.identified) apiState.identified = true;
    applyPricesFromApi(data);
    const formEmpty =
      !String(state.category || "").trim() &&
      !($("title") && $("title").value.trim()) &&
      !($("company") && $("company").value.trim());
    if (data.fix && data.fix.id && formEmpty) {
      apiState.fixVacancyId = data.fix.id;
      applyDraft(data.fix);
      renderAllChips();
      renderPreview();
      setFixBanner(data.fix.comment || "");
    }
    applyModeForChannel(state.channel);
    renderPinStep();
  } catch {
    /* start_param mode is enough */
  }
}

async function loadModeFromApi() {
  try {
    const { data } = await apiFetch("/api/mode?city=" + encodeURIComponent(state.channel));
    if (!data || !data.ok) return;
    applyPricesFromApi(data);
    applyModeForChannel(state.channel);
    renderPinStep();
  } catch {
    /* keep start_param mode */
  }
}

function bootstrap() {
  const initData = maxInitData();
  const start = maxStartParam();
  let userId = null;
  try {
    const wa = window.WebApp;
    const unsafe = wa && wa.initDataUnsafe;
    if (unsafe && unsafe.user && unsafe.user.id) userId = unsafe.user.id;
  } catch {
    /* no Max bridge */
  }
  apiState.identified = Boolean(initData) || Boolean(userId);
  apiState.userId = userId;
  const meta = parseStartMeta(start);
  if (meta.city) {
    state.channel = meta.city === "saratov" ? "remote" : meta.city;
  }
  apiState.leftover = meta.leftover;
  apiState.modes = meta.modes || {};
  if (meta.current) apiState.mode = letterToMode(meta.current) || apiState.mode;
  applyModeForChannel(state.channel);
}

function init() {
  bindMaxWebApp();
  clearFormStorage();
  bootstrap();
  renderAllChips();
  renderChannelOpen();
  renderRules();
  renderPreview();
  refreshMine();

  ["title", "company", "schedule", "salary", "description", "contact-link"].forEach((id) => {
    $(id).addEventListener("input", () => {
      renderPreview();
    });
  });
  $("experience").addEventListener("input", () => {
    chips($("exp-chips"), EXPERIENCE, $("experience").value, (s) => {
      $("experience").value = s;
      renderAllChips();
    });
    renderPreview();
  });
  $("phone").addEventListener("input", () => {
    renderPreview();
  });
  document.querySelectorAll("[data-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.fmt === "bold") wrapSelection("**", "**");
      if (btn.dataset.fmt === "italic") wrapSelection("_", "_");
      if (btn.dataset.fmt === "ul") wrapSelection("* ", "");
    });
  });
  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => setTab(b.dataset.tab));
  });
  document.querySelectorAll(".tabbar-btn").forEach((b) => {
    b.addEventListener("click", () => {
      setNav(b.dataset.nav);
      if (b.dataset.nav === "mine") refreshMine();
    });
  });
  $("cta-send").addEventListener("click", openPinStep);
  $("cta-send-preview").addEventListener("click", openPinStep);
  $("cta-pin-send").addEventListener("click", submitVacancy);
  const botPayOpen = $("bot-pay-open");
  if (botPayOpen) {
    const url = botChatUrl();
    if (url) botPayOpen.href = url;
    botPayOpen.addEventListener("click", (e) => {
      e.preventDefault();
      submitVacancy();
    });
  }
  const botPayBack = $("bot-pay-back");
  if (botPayBack) {
    botPayBack.addEventListener("click", () => {
      hideBotPaySheet();
      $("pin-step").hidden = false;
    });
  }
  $("pin-back").addEventListener("click", () => {
    $("pin-step").hidden = true;
  });
  $("success-ok").addEventListener("click", () => {
    $("success").hidden = true;
    setNav("mine");
    refreshMine();
  });
  const subRetry = $("subscribe-retry");
  if (subRetry) {
    subRetry.addEventListener("click", () => {
      $("subscribe-step").hidden = true;
      $("pin-step").hidden = false;
      submitVacancy();
    });
  }
  const subBack = $("subscribe-back");
  if (subBack) {
    subBack.addEventListener("click", () => {
      $("subscribe-step").hidden = true;
    });
  }
  document.querySelectorAll("[data-action='noop']").forEach((b) => {
    b.addEventListener("click", (e) => e.preventDefault());
  });

  discoverApi()
    .then(() => loadBootstrapFix())
    .then(() => loadModeFromApi())
    .then(() => refreshMine())
    .catch(() => {});
}

init();
