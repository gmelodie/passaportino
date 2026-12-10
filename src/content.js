// Cola tudo. Regra do projeto: este arquivo NUNCA clica, envia formulário,
// recarrega a página ou resolve captcha. Só preenche, destaca e avisa.
(async function () {
  "use strict";
  const D = PPDom, S = PPSchedule, { SEL } = D;
  const store = await chrome.storage.local.get(["profile", "settings", "booked"]);
  const profile = store.profile || {}, settings = { ...S.DEFAULT, serviceId: "5402", record: true, autofill: true, ...store.settings };
  const loadedAt = Date.now(), touched = new WeakSet(), focused = new WeakSet();
  const filled = new WeakMap(), refills = new WeakMap(), emptySince = new WeakMap(), marks = new WeakMap();
  const LIST_WAIT = 6000, MAX_REFILLS = 10, SLOW_AFTER = 4 * 60e3, GAP = [4000, 12000];
  let offset = 0, synced = false, booked = store.booked || { at: 0, n: 0 }, bookedSeen = false, jquery = "";

  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>
    :host{all:initial}
    section{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:290px;max-height:70vh;overflow:auto;box-sizing:border-box;
      background:#14211b;color:#f2f5f1;border-radius:10px;padding:14px 16px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px #0006}
    header{display:flex;justify-content:space-between;align-items:center;font-weight:600}
    button{font:inherit;color:inherit;background:#2c4337;border:0;border-radius:6px;padding:4px 10px;cursor:pointer}
    button:focus-visible,a:focus-visible{outline:2px solid #ffd166}
    #clock{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;margin:6px 0 0}
    #sync,.why{color:#b5c4ba;font-size:12px} #msg{margin:8px 0;font-weight:600}
    #go{display:block;margin:8px 0;padding:8px 10px;border-radius:6px;text-align:center;text-decoration:none;font-weight:700;background:#1a9c5b;color:#fff}
    #go[aria-disabled=true]{background:#2c4337;color:#b5c4ba;cursor:default}
    ul{margin:6px 0;padding-left:18px} li{margin:3px 0} .min #body{display:none}
  </style><section aria-label="passaportino"><header><span>passaportino</span><button id="min" aria-label="Minimizar ou abrir painel">–</button></header>
  <div id="body"><div id="clock"></div><div id="sync"></div><a id="go" hidden></a><div id="msg" role="status"></div><ul id="list"></ul><button id="opt">Meus dados</button></div></section>`;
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
  // Só escreve quando muda: o observador também vê o atributo style.
  const mark = (el, color) => {
    if (!el || (marks.get(el) || "") === (color || "")) return;
    marks.set(el, color || "");
    el.style.outline = color ? `3px solid ${color}` : ""; el.style.outlineOffset = color ? "2px" : "";
  };
  const GREEN = "#1a9c5b", ORANGE = "#e07a00";

  // Relógio do servidor: no máximo 1 pedido leve a cada 30 min.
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
    const now = Date.now() + offset, opening = S.nextOpening(now, settings, 20), left = opening + S.LAG - now, kind = D.page();
    setText($("clock"), left > 0 ? S.fmt(left) : "ABERTO");
    setText($("sync"), (synced ? "Relógio do servidor (margem de ~1 s)" : "Relógio do seu computador") + `. Contagem até ${settings.time}:0${S.LAG / 1000}.`);
    if (kind === "services") services(left, opening);
    go(kind, now, opening);
  }

  // Link direto: o mesmo pedido do Prenota, sem a lista, que trava no pico.
  function serviceId() {
    const t = D.page() === "services" && D.targetService(settings.service);
    const m = t && t.link && t.link.getAttribute("href").match(/Booking\/(\d+)/);
    return m ? m[1] : settings.serviceId;
  }
  function go(kind, now, opening) {
    const a = $("go"), id = serviceId();
    const logged = kind === "services" || kind === "error" || (kind === "other" && document.querySelector(SEL.logout));
    if (!id || !logged) { a.hidden = true; return; }
    const gap = now - opening > SLOW_AFTER ? GAP[1] : GAP[0];
    const wait = Math.max(opening + S.LAG, booked.at > opening - 60e3 ? booked.at + gap : 0) - now;
    a.hidden = false;
    if (wait > 0) {
      a.removeAttribute("href"); a.setAttribute("aria-disabled", "true");
      setText(a, wait > 60e3 ? "Abrir o formulário (na hora)" : `Abrir o formulário em ${Math.ceil(wait / 1000)} s`);
    } else {
      a.href = `/Services/Booking/${id}`; a.removeAttribute("aria-disabled");
      setText(a, "Abrir o formulário");
    }
  }

  let servicesKey = "";
  function services(left, opening) {
    const t = D.targetService(settings.service), stale = Date.now() - loadedAt > 10 * 60e3, now = Date.now() + offset;
    if (D.booked() && !bookedSeen) {
      bookedSeen = true;
      booked = { at: now, n: booked.at > opening - 60e3 ? booked.n + 1 : 1 };
      chrome.storage.local.set({ booked }).catch(() => {});
    }
    let msg;
    if (bookedSeen) msg = `Lotado (tentativa ${booked.n}). Tente de novo quando o botão liberar: com mais pressa, a sessão cai.`;
    else if (left <= 0) msg = "Agora: clique em Abrir o formulário. Use uma aba só: o site atende um pedido por vez para cada login.";
    else if (left < 5 * 60e3 && stale) msg = "Faltam menos de 5 min e esta página está parada há tempo. Recarregue uma vez para conferir o login.";
    else if (!t) msg = "Não achei o serviço na lista. O botão usa o número salvo em Meus dados.";
    else msg = "Espere aqui. Na hora, use o botão do painel: ele pula a lista, que demora minutos para carregar no pico.";
    const key = msg + !!t;
    if (key === servicesKey) return;
    servicesKey = key;
    if (t) mark(t.link || t.row, GREEN);
    show(msg);
  }

  const isEmpty = (f) => f.kind === "select" ? f.el.selectedIndex <= 0 : f.kind === "file" ? !f.el.files.length : !f.el.value;
  const valueOf = (el) => el.type === "file" ? (el.files[0]?.name || "") : el.value;
  const fire = (el) => ["input", "change"].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
  const later = () => { if (!timer) timer = setTimeout(() => { timer = 0; update(); }, 100); };
  let timer = 0, usedKnown = false;

  function toFile(doc) {
    const bytes = Uint8Array.from(atob(doc.data), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], doc.file, { type: doc.type }));
    return dt.files;
  }
  // As listas chegam por AJAX segundos depois (01/12). Passado o prazo, uso os ids conhecidos.
  function knownOptions(f) {
    const known = D.KNOWN[PPMatch.keyFor(f.label)];
    if (f.kind !== "select" || f.el.options.length > 1 || !known) return null;
    if (!emptySince.has(f.el)) { emptySince.set(f.el, Date.now()); setTimeout(later, LIST_WAIT + 50); }
    if (Date.now() - emptySince.get(f.el) < LIST_WAIT) return "a lista ainda não chegou (site lento)";
    known.forEach(([v, t]) => f.el.add(new Option(t, v)));
    f.options = [...f.el.options].map((o) => D.clean(o.textContent));
    usedKnown = true;
    return null;
  }
  function fill(f) {
    const wait = knownOptions(f);
    if (wait) return wait;
    const a = PPMatch.answerFor(f, profile);
    if (a.skip) return a.skip;
    try {
      if (a.doc) f.el.files = toFile(a.doc);
      else if ("index" in a) f.el.selectedIndex = a.index;
      else f.el.value = a.value;
    } catch { return "não consegui preencher"; }
    filled.set(f.el, valueOf(f.el));
    fire(f.el);
    return isEmpty(f) && !(f.kind === "select" && a.index === 0) ? "o site recusou o valor" : null;
  }
  // Quando a lista atrasada chega, o site zera a escolha: preenche de novo.
  function wiped(el) {
    if (!filled.has(el) || touched.has(el) || filled.get(el) === valueOf(el)) return false;
    filled.delete(el);
    refills.set(el, (refills.get(el) || 0) + 1);
    return true;
  }

  function otpStatus(rootEl, todo) {
    const otp = [...rootEl.querySelectorAll("input:not([type=hidden])")].find((el) => D.isOtp(el) && !["button", "submit"].includes(el.type) && D.visible(el));
    const send = document.querySelector(SEL.otpSend);
    if (!otp) return mark(send, "");
    if (D.visible(document.querySelector(SEL.otpInvalid)) && !touched.has(otp)) {
      todo.push(["Código OTP", "recusado: peça outro. Se repetir, a sessão caiu: faça login em outra aba", send || otp]); mark(otp, ORANGE); mark(send, ORANGE);
    } else if (otp.value) { mark(otp, GREEN); mark(send, ""); }
    else if (D.visible(document.querySelector(SEL.otpSent))) {
      todo.push(["Código OTP", "enviado: busque \"OTP Code\" no e-mail e cole aqui. Não peça outro: o novo anula este", otp]); mark(otp, ORANGE); mark(send, "");
    } else {
      todo.push(["Código OTP", "clique em Envie um novo código: o site só manda quando você pede", send || otp]); mark(otp, ORANGE); mark(send, ORANGE);
    }
  }

  let fixAsked = false;
  function form() {
    if (!fixAsked) { fixAsked = true; setTimeout(() => document.dispatchEvent(new CustomEvent("pp-fix")), 1500); }
    const rootEl = D.formRoot(), todo = [], all = D.fields(rootEl), uploads = all.filter((f) => f.kind === "file").length;
    let done = 0;
    for (const f of all) {
      if (!f.el.isConnected) continue;
      let why = null;
      if (f.kind === "choice") {
        const group = f.el.type === "radio" && f.el.name ? [...rootEl.querySelectorAll("input[type=radio]")].filter((x) => x.name === f.el.name) : [f.el];
        if (group[0] !== f.el || group.some((x) => x.checked || touched.has(x))) continue;
        why = "marque você";
      } else if (!touched.has(f.el) && (wiped(f.el) || !filled.has(f.el)) && refills.get(f.el) > MAX_REFILLS) {
        why = "o site apaga a escolha: escolha você";
      } else if (!touched.has(f.el) && !filled.has(f.el) && isEmpty(f)) {
        why = settings.autofill ? fill({ ...f, uploads }) : "preenchimento desligado";
      } else if (isEmpty(f) && !filled.has(f.el)) why = "vazio";
      if (why) { todo.push([f.label, why, f.el]); mark(f.el, ORANGE); }
      else { done++; mark(f.el, GREEN); }
    }
    otpStatus(rootEl, todo);
    const priv = rootEl.querySelector(SEL.privacy);
    if (priv && !priv.checked) { todo.push(["Privacidade", "leia e marque você", priv]); mark(priv, ORANGE); } else mark(priv, priv && GREEN);
    if (document.querySelector(SEL.captcha) && rootEl.querySelector(SEL.next)?.disabled) todo.push(["Captcha", "o Avançar libera quando ele passar; se pedir clique, clique você", null]);
    const notes = [usedKnown && "Listas atrasadas: usei os códigos conhecidos.",
      jquery === "fixed" && "A página veio incompleta: recarreguei o jQuery do site.",
      jquery === "failed" && "A página veio incompleta e não consertou: abra o formulário de novo."].filter(Boolean).join(" ");
    show(`${done} campos prontos. ${notes} ${todo.length ? "Falta:" : "Confira e clique em Avançar. No aviso do navegador, clique OK."}`.replace(/\s+/g, " "), todo);
  }

  // Calendário: abre no mês atual, todo vermelho. Horário com mais vagas, evitando o 1º (onde todos clicam).
  let marked = [];
  const taken = new Set(), errSeen = new WeakSet();
  const bestSlot = (free) => free.map((s, i) => ({ ...s, score: s.n - (i === 0 && free.length > 1 ? 1.5 : 0) })).sort((a, b) => b.score - a.score)[0];
  function calendar() {
    const slots = D.slots(), picked = document.querySelector(SEL.picked), err = D.calendarError();
    if (err && !errSeen.has(err)) { errSeen.add(err); const p = slots.find((s) => s.el === picked); if (p) taken.add(p.time); }
    const free = slots.filter((s) => s.n > 0 && !taken.has(s.time)), lost = err ? "Esse horário foi pego. " : "";
    const days = [...document.querySelectorAll(SEL.day)].filter(D.visible), book = document.querySelector(SEL.book);
    let el, msg;
    if (free.some((s) => s.el === picked) && D.visible(book)) [el, msg] = [book, "Confira dia e horário e clique em Reservar."];
    else if (free.length) { const b = bestSlot(free); [el, msg] = [b.el, `${lost}Clique no horário destacado (${b.n} vagas) e depois em Reservar.`]; }
    else if (days.length) [el, msg] = [days[0], `${lost}${days.length} dia(s) com vaga neste mês. Clique no destacado.`];
    else [el, msg] = [[...document.querySelectorAll(SEL.nextMonth)].find(D.visible), "Nenhum dia com vaga neste mês. Clique na seta destacada: a 1ª vaga costuma estar 1 ou 2 meses à frente."];
    marked.filter((m) => m !== el).forEach((m) => mark(m, ""));
    marked = el ? [el] : [];
    if (el) { mark(el, ORANGE); if (!focused.has(el)) { focused.add(el); el.scrollIntoView({ block: "center" }); } }
    show(msg);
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
    else if (kind === "blocked") show("O portal restringiu o acesso por excesso de pedidos. Resolva a verificação nesta aba e espere uns minutos antes de tentar de novo.");
    else if (kind === "login") show("A sessão caiu. Faça login de novo e volte pelo botão Abrir o formulário.");
    else if (kind === "error") show("O site deu erro. Abra o formulário de novo pelo botão, sem pressa.");
    else if (kind === "other") show(document.querySelector(SEL.logout) ? "Abra a aba Prenota para ver os serviços." : "Faça login e abra a aba Prenota.");
    if (settings.record) PPRecorder.record(profile);
  }

  // Só eventos reais do usuário contam: o que você mexer não é sobrescrito.
  for (const t of ["input", "change"]) document.addEventListener(t, (e) => { if (e.isTrusted) { touched.add(e.target); later(); } }, true);
  document.addEventListener("pp-page", (e) => { jquery = e.detail; later(); });
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "disabled", "style"] });

  update(); tick(); setInterval(tick, 250);
  syncClock();
})();
