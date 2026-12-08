// Cola tudo. Regra do projeto: este arquivo NUNCA clica, envia formulário,
// recarrega a página ou resolve captcha. Só preenche, destaca e avisa.
(async function () {
  "use strict";
  const D = PPDom, S = PPSchedule, { SEL } = D;
  const store = await chrome.storage.local.get(["profile", "settings"]);
  const profile = store.profile || {}, settings = { ...S.DEFAULT, record: true, autofill: true, ...store.settings };
  const loadedAt = Date.now(), touched = new WeakSet(), filled = new WeakSet(), focused = new WeakSet();
  let offset = 0, synced = false;

  // ---------- painel ----------
  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>
    :host{all:initial}
    section{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:290px;max-height:70vh;overflow:auto;box-sizing:border-box;
      background:#14211b;color:#f2f5f1;border-radius:10px;padding:14px 16px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px #0006}
    header{display:flex;justify-content:space-between;align-items:center;font-weight:600}
    button{font:inherit;color:inherit;background:#2c4337;border:0;border-radius:6px;padding:4px 10px;cursor:pointer}
    button:focus-visible{outline:2px solid #ffd166}
    #clock{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;margin:6px 0 0}
    #sync,.why{color:#b5c4ba;font-size:12px} #msg{margin:8px 0;font-weight:600}
    ul{margin:6px 0;padding-left:18px} li{margin:3px 0} .min #body{display:none}
  </style><section aria-label="passaportino"><header><span>passaportino</span><button id="min" aria-label="Minimizar ou abrir painel">–</button></header>
  <div id="body"><div id="clock"></div><div id="sync"></div><div id="msg" role="status"></div><ul id="list"></ul><button id="opt">Meus dados</button></div></section>`;
  const $ = (id) => shadow.getElementById(id);
  document.documentElement.append(host);
  $("min").onclick = () => shadow.querySelector("section").classList.toggle("min");
  $("opt").onclick = () => chrome.runtime.sendMessage("options").catch(() => {});

  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function show(msg, items = []) {
    setText($("msg"), msg);
    $("list").replaceChildren(...items.map(([label, why, el]) => {
      const li = document.createElement("li"), w = document.createElement("div");
      li.textContent = label || "(campo sem texto)"; w.className = "why"; w.textContent = why; li.append(w);
      if (el) { li.style.cursor = "pointer"; li.onclick = () => { el.scrollIntoView({ block: "center" }); el.focus(); }; }
      return li;
    }));
  }
  const mark = (el, color) => { if (el) { el.style.outline = color ? `3px solid ${color}` : ""; el.style.outlineOffset = color ? "2px" : ""; } };
  const GREEN = "#1a9c5b", ORANGE = "#e07a00";

  // ---------- relógio do servidor: no máximo 1 pedido leve a cada 30 min ----------
  async function syncClock() {
    const { clock } = await chrome.storage.local.get("clock");
    if (clock && Math.abs(Date.now() - clock.at) < 30 * 60e3) { offset = clock.offset; synced = true; return; }
    try {
      const t0 = Date.now(), res = await fetch("/robots.txt", { cache: "no-store", credentials: "omit" }), t1 = Date.now();
      const date = Date.parse(res.headers.get("date"));
      if (!date || Number(res.headers.get("age")) > 0) return; // resposta de cache não serve
      offset = date + 500 - (t0 + t1) / 2; // o header tem precisão de 1 s
      synced = true;
      await chrome.storage.local.set({ clock: { at: t1, offset } });
    } catch { /* fica no relógio local */ }
  }
  function tick() {
    const now = Date.now() + offset, left = S.nextOpening(now, settings, 20) - now;
    setText($("clock"), left > 0 ? S.fmt(left) : "ABERTO");
    setText($("sync"), synced ? "Relógio do servidor (margem de ~1 s)" : "Relógio do seu computador");
    if (D.page() === "services") services(left);
  }

  // ---------- etapas ----------
  let servicesKey = "";
  function services(left) {
    const t = D.targetService(settings.service), stale = Date.now() - loadedAt > 10 * 60e3;
    let msg;
    if (!t) msg = "Não identifiquei o serviço de primeiro passaporte. Informe o nome dele em Meus dados.";
    else if (!t.link) msg = "Achei o serviço, mas sem link para reservar.";
    else if (left <= 0) msg = "Agora: clique em Prenota. Se disser esgotado, tente de novo com calma: já houve relato de abertura às 16h09.";
    else if (left < 5 * 60e3 && stale) msg = "Faltam menos de 5 min e esta página está parada há tempo. Recarregue uma vez para conferir o login.";
    else msg = "Serviço encontrado. Espere aqui e clique em Prenota na hora.";
    const key = msg + !!t;
    if (key === servicesKey) return;
    servicesKey = key;
    if (t) mark(t.link || t.row, GREEN);
    show(msg);
  }

  const isEmpty = (f) => f.kind === "select" ? f.el.selectedIndex <= 0 : f.kind === "file" ? !f.el.files.length : !f.el.value;
  const fire = (el) => ["input", "change"].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));

  function toFile(doc) {
    const bytes = Uint8Array.from(atob(doc.data), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], doc.file, { type: doc.type }));
    return dt.files;
  }
  function fill(f) {
    const a = PPMatch.answerFor(f, profile);
    if (a.skip) return a.skip;
    try {
      if (a.doc) f.el.files = toFile(a.doc);
      else if ("index" in a) f.el.selectedIndex = a.index;
      else f.el.value = a.value;
    } catch { return "não consegui preencher"; }
    filled.add(f.el);
    fire(f.el);
    return isEmpty(f) && !(f.kind === "select" && a.index === 0) ? "o site recusou o valor" : null;
  }

  function form() {
    const rootEl = D.formRoot(), todo = [];
    let done = 0;
    for (const f of D.fields(rootEl)) {
      if (!f.el.isConnected) continue;
      let why = null;
      if (f.kind === "choice") {
        const group = f.el.type === "radio" && f.el.name ? [...rootEl.querySelectorAll("input[type=radio]")].filter((x) => x.name === f.el.name) : [f.el];
        if (group[0] !== f.el || group.some((x) => x.checked || touched.has(x))) continue;
        why = "marque você";
      } else if (!touched.has(f.el) && !filled.has(f.el) && isEmpty(f)) {
        why = settings.autofill ? fill(f) : "preenchimento desligado";
      } else if (isEmpty(f) && !filled.has(f.el)) why = "vazio";
      if (why) { todo.push([f.label, why, f.el]); mark(f.el, ORANGE); }
      else { done++; mark(f.el, GREEN); }
    }
    const otp = [...rootEl.querySelectorAll("input:not([type=hidden])")].find((el) => D.isOtp(el) && !["button", "submit"].includes(el.type) && D.visible(el));
    if (otp && !otp.value) { todo.push(["Código OTP", "peça o código, veja o e-mail e cole aqui", otp]); mark(otp, ORANGE); } else mark(otp, otp && GREEN);
    const priv = rootEl.querySelector(SEL.privacy);
    if (priv && !priv.checked) { todo.push(["Privacidade", "leia e marque você", priv]); mark(priv, ORANGE); } else mark(priv, priv && GREEN);
    if (document.querySelector(SEL.captcha)) todo.push(["Captcha", "se aparecer, resolva você", null]);
    show(todo.length ? `${done} campos prontos. Falta:` : `${done} campos prontos. Confira e clique em Avanti.`, todo);
  }

  let marked = [];
  function calendar() {
    marked.forEach((el) => mark(el, "")); marked = [];
    const days = [...document.querySelectorAll(SEL.day)].filter(D.visible);
    const slots = [...document.querySelectorAll(SEL.slot)].filter(D.visible);
    const pick = slots[0] || days[0];
    if (pick) { mark(pick, ORANGE); marked.push(pick); if (!focused.has(pick)) { focused.add(pick); pick.scrollIntoView({ block: "center" }); } }
    show(slots.length ? "Clique no horário destacado e depois em Prenota."
      : days.length ? `${days.length} dia(s) com vaga neste mês. Clique no destacado.`
      : "Nenhum dia livre neste mês. Avance o mês pela seta.");
  }

  function popupOtp() {
    const el = [...document.querySelectorAll(`${SEL.popup} input`)].find((x) => D.isOtp(x) && D.visible(x));
    if (!el) return false;
    mark(el, ORANGE);
    if (!focused.has(el)) { focused.add(el); el.focus(); }
    show("Cole o código OTP do e-mail e confirme. Confira dia e horário antes: em São Paulo não dá para cancelar pelo sistema.");
    return true;
  }

  function update() {
    const kind = D.page();
    if (kind !== "services") servicesKey = "";
    if (popupOtp()) { /* popup tem prioridade */ }
    else if (kind === "form") form();
    else if (kind === "calendar") calendar();
    else if (kind === "blocked") show("O portal restringiu o acesso. Pare, resolva a verificação se houver uma, e não fique insistindo.");
    else if (kind === "other") show(document.querySelector(SEL.logout) ? "Abra a aba Prenota para ver os serviços." : "Faça login e abra a aba Prenota.");
    if (settings.record) PPRecorder.record(profile);
  }

  // Só eventos reais do usuário contam: o que você mexer não é sobrescrito.
  for (const t of ["input", "change"]) document.addEventListener(t, (e) => { if (e.isTrusted) { touched.add(e.target); later(); } }, true);
  let timer = 0;
  const later = () => { if (!timer) timer = setTimeout(() => { timer = 0; update(); }, 100); };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "disabled"] });

  update(); tick(); setInterval(tick, 250);
  syncClock();
})();
