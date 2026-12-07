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
const STARTAPP_LIMIT = 512;
const START_PAYLOAD_LIMIT = 128;
const BOT_USERNAME =
  (document.querySelector('meta[name="hr-bot"]') || {}).content || "se13866640_bot";
const PIN_CHOICES = [
  { id: "pin", label: "С закреплённым сообщением" },
  { id: "nopin", label: "Без закреплённого сообщения" },
];

const apiState = {
  identified: false,
  userId: null,
  fixVacancyId: null,
  mode: "free",
  leftover: 0,
  modes: {},
  ctaNoPin: "Отправить на модерацию",
  ctaPin: "Оплатить закреп в боте",
  pinChoice: "nopin",
  mine: [],
  mineError: "",
};

const $ = (id) => document.getElementById(id);
const state = {
  channel: "surgut",
  category: "Торговля",
  schedules: [],
  salaryMode: "from",
  salaryPeriod: "month",
  contactMethod: "phone",
};

function channelById(id) {
  const key = id === "saratov" ? "remote" : id;
  return CHANNELS.find((c) => c.id === key) || CHANNELS[2];
}

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore broken storage */
  }
  return fallback;
}

function loadDraft() {
  return readStore(STORE_DRAFT, readStore("hr-vacancy-beta-draft", {}));
}

function saveDraft() {
  localStorage.setItem(STORE_DRAFT, JSON.stringify(readForm()));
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

function bytesToB64Url(bytes) {
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function gzipUtf8(str) {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream("gzip"));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

function compactPayload(op, extra) {
  const channel = extra.channel || extra.city || "surgut";
  const chipMap = { penza: "p", kamyshin: "k", surgut: "s", tyumen: "t", remote: "r", saratov: "r", udalenka: "r" };
  const catIdx = CATEGORIES.indexOf(extra.category);
  const sched = scheduleLine(extra);
  return {
    o: op === "list" || op === "request_list" ? "l" : "s",
    c: chipMap[channel] || "s",
    k: catIdx >= 0 ? catIdx : extra.category || "",
    t: extra.title || "",
    n: extra.company || "",
    g: sched,
    e: extra.experience || "",
    a: moneyDigits(extra.salary),
    m: { from: "f", to: "t", exact: "x" }[extra.salaryMode] || "f",
    p: { month: "m", hour: "h", shift: "s" }[extra.salaryPeriod] || "m",
    h: extra.phone || "",
    u: extra.contactLink || "",
    d: extra.description || "",
    v: extra.with_pin ? 1 : 0,
    ...(extra.vacancy_id ? { f: extra.vacancy_id } : {}),
  };
}

async function encodeStartapp(op, extra) {
  if (op === "list" || op === "request_list") return "hrlist";
  const compact = compactPayload(op, extra);
  const tryToken = async (obj) => {
    const json = JSON.stringify(obj);
    const gz = await gzipUtf8(json);
    if (!gz) return null;
    const token = "HR1z_" + bytesToB64Url(gz);
    if (token.length <= STARTAPP_LIMIT && /^[A-Za-z0-9_-]+$/.test(token)) return token;
    return null;
  };
  let token = await tryToken(compact);
  if (token) return token;
  token = await tryToken({ ...compact, d: "" });
  if (token) return token;
  token = await tryToken({
    ...compact,
    d: "",
    t: String(compact.t || "").slice(0, 40),
    n: String(compact.n || "").slice(0, 40),
    g: String(compact.g || "").slice(0, 40),
    e: String(compact.e || "").slice(0, 24),
  });
  return token;
}

function botChatLink(startPayload) {
  const base = "https://max.ru/" + BOT_USERNAME;
  if (!startPayload) return base;
  return base + "?start=" + encodeURIComponent(startPayload);
}

function openBotChat(url) {
  const wa = window.WebApp;
  try {
    if (wa && typeof wa.openMaxLink === "function") wa.openMaxLink(url);
  } catch {
    /* Max may ignore openMaxLink while WebView is open */
  }
  window.location.href = url;
}

async function shareTokenToBot(token) {
  const wa = window.WebApp;
  const payload = { text: token };
  if (wa && typeof wa.shareMaxContent === "function") {
    const res = await wa.shareMaxContent(payload);
    return res && res.status === "cancelled" ? "cancelled" : "share";
  }
  if (wa && typeof wa.shareContent === "function") {
    const res = await wa.shareContent(payload);
    return res && res.status === "cancelled" ? "cancelled" : "share";
  }
  return null;
}

async function sendToBot(op, extra) {
  const wa = window.WebApp;
  if (!wa && !window.location) throw new Error("no Max bridge");
  const token = await encodeStartapp(op, extra);
  if (!token) throw new Error("no start");
  if (token.length <= START_PAYLOAD_LIMIT) {
    openBotChat(botChatLink(token));
    return "start";
  }
  try {
    const how = await shareTokenToBot(token);
    if (how === "cancelled") throw new Error("share cancelled");
    if (how === "share") {
      try {
        if (wa && typeof wa.close === "function") wa.close();
      } catch {
        /* stay in webview until user closes */
      }
      return "share";
    }
  } catch (err) {
    if (String((err && err.message) || err).includes("cancelled")) throw err;
  }
  openBotChat(botChatLink(token));
  return "start";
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

function letterToMode(letter) {
  if (letter === "W") return "paid";
  if (letter === "P") return "pin_paid";
  if (letter === "F") return "free";
  return "";
}

function applyModeForChannel(channelId) {
  const letter = apiState.modes[channelId] || apiState.modes[channelId === "remote" ? "saratov" : channelId];
  const mode = letterToMode(letter) || apiState.mode || "free";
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
  const banner = $("mode-banner");
  if (banner) {
    if (mode === "paid") {
      banner.textContent =
        leftover > 0
          ? "Город платный, но у вас есть слот — без закрепа вакансия уйдёт на модерацию."
          : "Город платный: после отправки бот пришлёт счёт на публикацию в этот чат.";
    } else if (mode === "pin_paid") {
      banner.textContent = "Публикация бесплатная. Закреп — по желанию, оплата только в чате с ботом.";
    } else {
      banner.textContent = "Публикация бесплатная. Без закрепа — сразу на модерацию, ответ придёт в чат с ботом.";
    }
    banner.hidden = false;
  }
}

function chips(el, items, selected, onPick, { multi = false } = {}) {
  el.innerHTML = "";
  const selectedList = multi
    ? selected.map(String)
    : selected == null
      ? []
      : [String(selected)];
  items.forEach((item) => {
    const id = item.id != null ? item.id : item;
    const label = item.label || item.title || String(item);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (selectedList.includes(String(id)) ? " is-on" : "");
    btn.textContent = label;
    btn.addEventListener("click", () => onPick(item));
    el.appendChild(btn);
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

function readForm() {
  return {
    channel: state.channel,
    category: state.category,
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
  if (!d.category) miss.push("категорию");
  if (!d.title || d.title.length < 2) miss.push("должность");
  if (!d.company || d.company.length < 2) miss.push("компанию");
  if (!scheduleLine(d)) miss.push("график");
  if (!d.experience) miss.push("опыт");
  if (!moneyDigits(d.salary) || !d.salaryPeriod) miss.push("зарплату");
  const phoneOk = d.phone && isValidPhone(d.phone);
  const linkOk = d.contactLink && isValidLink(d.contactLink);
  if (d.phone && !isValidPhone(d.phone)) miss.push("корректный телефон");
  else if (d.contactLink && !isValidLink(d.contactLink)) miss.push("ссылку или @ник");
  else if (!phoneOk && !linkOk) miss.push("телефон или ссылку");
  return miss;
}

function formatPost(d) {
  const ch = channelById(d.channel);
  const company = d.company || "Компания не указана";
  const title = d.title || "Без названия";
  const lines = [
    `📍 ${ch.title}`,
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
  document.querySelectorAll(".tabbar-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.nav === name);
  });
  document.querySelectorAll(".screen").forEach((s) => {
    s.classList.toggle("is-active", s.dataset.screen === name);
  });
  if (name === "mine") renderMine();
  else setTab(document.querySelector(".seg-btn.is-active")?.dataset.tab || "write");
  $("scroll").scrollTop = 0;
}

function renderMine() {
  const box = $("mine-list");
  const items = apiState.mine;
  $("mine-dot").hidden = items.length === 0;
  $("mine-dot").textContent = String(items.length);
  const legend = `<div class="mine-legend">
      <p>Живые статусы бот пишет <strong>в чат</strong>, не на эту страницу.</p>
      <ul>
        <li><span class="st">ожидает оплату</span> — счёт и реквизиты в чате с ботом</li>
        <li><span class="st">на модерации</span> — у администратора, ждите ответ в чате</li>
        <li><span class="st">необходимо исправить</span> — откройте форму снова из бота</li>
        <li><span class="st">опубликована</span> / <span class="st">отклонено</span></li>
      </ul>
      <button class="cta mine-ask" type="button" id="mine-ask">Запросить статусы в чате с ботом</button>
    </div>`;
  if (!apiState.identified) {
    box.innerHTML =
      legend +
      `<div class="mine-empty">Откройте «Главный HR» из чата с ботом в Максе — не из обычного браузера. Тогда форма уйдёт боту.</div>`;
    bindMineAsk();
    return;
  }
  if (apiState.mineError) {
    box.innerHTML = legend + `<div class="mine-empty">${escapeHtml(apiState.mineError)}</div>`;
    bindMineAsk();
    return;
  }
  if (!items.length) {
    box.innerHTML =
      legend +
      `<div class="mine-empty">В этой сессии ещё ничего не отправляли. После отправки карточка появится здесь, а статус — в чате с ботом.</div>`;
    bindMineAsk();
    return;
  }
  box.innerHTML = items
    .map(
      (it) => `<article class="mine-card">
        <strong>${escapeHtml(it.title)}</strong>
        <div class="micro">${escapeHtml(it.city)} · ${escapeHtml(it.company)}</div>
        <span class="st">${escapeHtml(it.status)}</span>
      </article>`
    )
    .join("");
  box.innerHTML = legend + box.innerHTML;
  bindMineAsk();
}

function bindMineAsk() {
  const btn = $("mine-ask");
  if (!btn) return;
  btn.addEventListener("click", () => refreshMine({ requestBot: true }));
}

function pinCtaLabel() {
  return apiState.pinChoice === "pin" ? apiState.ctaPin : apiState.ctaNoPin;
}

function renderPinStep() {
  const chipsEl = $("pin-choice-chips");
  if (!chipsEl) return;
  chips(chipsEl, PIN_CHOICES, apiState.pinChoice, (c) => {
    apiState.pinChoice = c.id;
    renderPinStep();
  });
  const hint = $("pin-hint");
  if (hint) {
    if (apiState.mode === "paid" && apiState.leftover <= 0) {
      hint.textContent =
        "Публикация в этом городе платная. После отправки бот пришлёт счёт в чат. Карту сюда не вводим.";
    } else if (apiState.mode === "paid" && apiState.leftover > 0) {
      hint.textContent =
        "Есть оплаченный слот: без закрепа — сразу на модерацию. Закреп сверх слота — отдельный счёт в чате.";
    } else if (apiState.mode === "pin_paid") {
      hint.textContent =
        "Без закрепа — сразу на модерацию. С закрепом бот пришлёт счёт в этот чат, не картой здесь.";
    } else {
      hint.textContent =
        "Без закрепа — сразу на модерацию. С закрепом, если он платный в городе, счёт придёт в чат с ботом.";
    }
  }
  const btn = $("cta-pin-send");
  if (btn) btn.textContent = pinCtaLabel();
}

function applyDraft(d) {
  if (!d) return;
  const channelId = d.channel || d.city || state.channel;
  state.channel = channelId === "saratov" ? "remote" : channelId;
  state.category = d.category || state.category;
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
    saveDraft();
  });
  $("contact-phone-block").hidden = state.contactMethod !== "phone";
  $("contact-link-block").hidden = state.contactMethod !== "link";
}

function renderAllChips() {
  chips($("channel-chips"), CHANNELS, state.channel, (c) => {
    state.channel = c.id;
    applyModeForChannel(c.id);
    renderPinStep();
    renderAllChips();
    renderChannelOpen();
    renderRules();
    renderPreview();
    saveDraft();
  });
  chips($("cat-chips"), CATEGORIES, state.category, (c) => {
    state.category = c;
    renderAllChips();
    saveDraft();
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
      saveDraft();
    },
    { multi: true }
  );
  chips($("exp-chips"), EXPERIENCE, $("experience").value, (s) => {
    $("experience").value = s;
    renderAllChips();
    saveDraft();
  });
  chips($("salary-mode-chips"), SALARY_MODES, state.salaryMode, (m) => {
    state.salaryMode = m.id;
    renderAllChips();
    renderPreview();
    saveDraft();
  });
  chips($("salary-period-chips"), SALARY_PERIODS, state.salaryPeriod, (p) => {
    state.salaryPeriod = p.id;
    renderAllChips();
    renderPreview();
    saveDraft();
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
  saveDraft();
}

function openPinStep() {
  const d = readForm();
  const miss = missingFields(d);
  const onPreview = $("tab-preview").classList.contains("is-active");
  showError("");
  showError("", "preview-error");
  if (miss.length) {
    const msg = "Сначала заполните: " + miss.join(", ") + ".";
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
  renderPinStep();
  $("pin-step").hidden = false;
}

function rememberMineFromForm(d, status) {
  const ch = channelById(d.channel);
  apiState.mine = [
    {
      title: d.title || "Без названия",
      company: d.company || "",
      city: ch.title,
      status,
    },
    ...apiState.mine.filter((it) => it.title !== d.title),
  ].slice(0, 50);
}

async function submitVacancy() {
  const d = readForm();
  showError("", "pin-error");
  const btn = $("cta-pin-send");
  if (btn) btn.disabled = true;
  try {
    const extra = {
      ...d,
      with_pin: apiState.pinChoice === "pin",
    };
    if (apiState.fixVacancyId) extra.vacancy_id = apiState.fixVacancyId;
    const how = await sendToBot("submit", extra);
    apiState.fixVacancyId = null;
    $("pin-step").hidden = true;
    const paidPath =
      extra.with_pin || apiState.mode === "paid" && apiState.leftover <= 0;
    rememberMineFromForm(d, paidPath ? "ожидает оплату" : "на модерации");
    renderPreview();
    $("result-post").innerHTML = $("channel-post").innerHTML;
    const sheet = $("success");
    const title = sheet.querySelector("h3");
    const p = sheet.querySelector("p");
    if (how === "share") {
      if (title) title.textContent = "Выберите чат с ботом";
      if (p)
        p.textContent =
          "Откроется «Поделиться». Нажмите чат с этим ботом и отправьте. Только после этого придёт счёт или «на модерации». Пока не выбрали чат — бот ничего не получил.";
    } else if (paidPath) {
      if (title) title.textContent = "Смотрите чат с ботом";
      if (p)
        p.textContent =
          "Открываем чат. Счёт на оплату придёт туда, не картой здесь. Если чат молчит — форма не дошла, нажмите отправку ещё раз.";
    } else {
      if (title) title.textContent = "Смотрите чат с ботом";
      if (p)
        p.textContent =
          "Открываем чат. «Принял на модерацию» или счёт появятся только там. Если чат молчит — форма не дошла.";
    }
    sheet.hidden = false;
  } catch (err) {
    const msg = String((err && err.message) || err);
    if (msg.includes("cancelled")) {
      showError("Не отправили: в «Поделиться» не выбран чат с ботом.", "pin-error");
    } else {
      showError("Нет моста Max. Откройте страницу из мини-приложения в Максе, не из браузера.", "pin-error");
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

function refreshMine({ requestBot = false } = {}) {
  if (!apiState.identified) {
    apiState.mineError = "";
    renderMine();
    return;
  }
  if (requestBot) {
    sendToBot("request_list", {})
      .then(() => {
        apiState.mineError = "Список статусов бот отправит в чат с ботом. Здесь — только что отправленные в этой сессии.";
        renderMine();
      })
      .catch(() => {
        apiState.mineError = "Не удалось запросить статусы. Откройте мини-приложение из Макса.";
        renderMine();
      });
    return;
  }
  renderMine();
}

function bootstrap() {
  const initData = maxInitData();
  const start = maxStartParam();
  if (/^HR1z_|^HR1_/.test(start) || start === "hrlist") {
    apiState.identified = true;
  }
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
  applyDraft(loadDraft());
  bootstrap();
  renderAllChips();
  renderChannelOpen();
  renderRules();
  renderPreview();
  refreshMine();

  ["title", "company", "schedule", "experience", "salary", "description", "contact-link"].forEach((id) => {
    $(id).addEventListener("input", () => {
      renderAllChips();
      renderPreview();
      saveDraft();
    });
  });
  $("phone").addEventListener("input", () => {
    renderPreview();
    saveDraft();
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
      if (b.dataset.nav === "mine") refreshMine({ requestBot: true });
    });
  });
  $("cta-send").addEventListener("click", openPinStep);
  $("cta-send-preview").addEventListener("click", openPinStep);
  $("cta-pin-send").addEventListener("click", submitVacancy);
  $("pin-back").addEventListener("click", () => {
    $("pin-step").hidden = true;
  });
  $("success-ok").addEventListener("click", () => {
    $("success").hidden = true;
    setNav("mine");
    refreshMine({ requestBot: true });
  });
  document.querySelectorAll("[data-action='noop']").forEach((b) => {
    b.addEventListener("click", (e) => e.preventDefault());
  });
}

init();
