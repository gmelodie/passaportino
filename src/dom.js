// Leitura do portal. Todos os seletores ficam aqui: se o site mudar, mude aqui.
(function (root) {
  "use strict";
  const SEL = {
    services: "#dataTableServices",
    bookingLink: 'a[href*="/Services/Booking/"]',
    form: "#bookingForm",
    privacy: "#PrivacyCheck",
    next: "#btnAvanti",
    otpSend: "#otp-send",
    otpSent: "#IdOtpSent",
    otpInvalid: "#IdOtpInvalid",
    calendar: "#datetimepicker",
    nextMonth: ".dtpicker-next",
    day: ".availableDay",
    slot: ".fascia:not(.notAvailableFascia)",
    picked: ".fascia.act, .fascia.active",
    book: "#btnPrenotaNoOtp",
    popup: ".jconfirm",
    logout: '#logoutForm, form[action*="LogOff" i], a[href*="LogOff" i]',
    captcha: 'iframe[src*="captcha"], iframe[src*="challenges.cloudflare"], .g-recaptcha, .h-captcha, .cf-turnstile'
  };
  // Ids reais das listas do 5402 (vistos em 01/12/2026). O servidor só confere o valor enviado.
  const KNOWN = {
    bookingType: [["1", "Agendamento único"], ["2", "Agendamento múltiplo"]],
    marital: [["13", "Casado/a"], ["14", "Divorciado/a"], ["15", "Viúvo/a"], ["16", "Solteiro/Solteira"], ["17", "Separado/a"], ["18", "Em união civil"]],
    eyes: [["22", "Azul"], ["23", "Castanho"], ["24", "Cinza"], ["25", "Preto"], ["26", "Verde"]]
  };
  const CONTROLS = "input:not([type=hidden]), select, textarea";
  const BUTTONISH = ["button", "submit", "reset", "image"];
  const FIRST_PASSPORT = /prim[oa]\s+(passaporto|emissione|rilascio)|primeir[oa]\s+(passaporte|emissao)|first\s+(passport|issue)/;
  const BOOKED = /currently booked|sono esauriti|non ci sono date|todos os agendamentos|esgotad/i;
  const TIME = /\d\d:\d\d\s*-\s*\d\d:\d\d/;
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const isOtp = (el) => /otp/i.test(`${el.id} ${el.name || ""}`);
  const popups = () => [...document.querySelectorAll(SEL.popup)].filter(visible);

  function formRoot() {
    const f = document.querySelector(SEL.form);
    if (f) return f;
    const anchor = document.querySelector(`${SEL.privacy}, ${SEL.next}`);
    return anchor ? anchor.closest("form") : null;
  }

  function page() {
    const text = document.body ? document.body.innerText.slice(0, 3000) : "";
    if (/access temporarily restricted|potentially automated/i.test(text)) return "blocked";
    if (/^\/Home/i.test(location.pathname) && /ReturnUrl/i.test(location.search)) return "login";
    if (/^\/Error/i.test(location.pathname)) return "error";
    if (visible(document.querySelector(SEL.calendar)) || visible(document.querySelector(SEL.day))) return "calendar";
    if (visible(formRoot())) return "form";
    if (document.querySelector(`${SEL.services}, ${SEL.bookingLink}`)) return "services";
    return "other";
  }

  // Aviso "lotado": o site volta para a lista e abre um modal.
  const booked = () => popups().some((p) => BOOKED.test(p.textContent));
  const calendarError = () => popups().find((p) => /(^|\s)(erro|errore|error)\s*!/i.test(p.textContent));

  // Horários do dia: hora e vagas ficam em spans separados, "09:00 - 09:30" e "(3)".
  function slots() {
    return [...document.querySelectorAll(SEL.slot)].filter((el) => visible(el) && TIME.test(el.textContent)).map((el) => ({
      el, time: el.textContent.match(TIME)[0], n: Number((el.textContent.match(/\((\d+)\)/) || [0, 0])[1])
    }));
  }

  // Texto do elemento sem controles, opções e botões.
  function ownText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll("input, select, textarea, button, script, style").forEach((n) => n.remove());
    return clean(c.textContent);
  }

  function labelOf(el) {
    const byFor = el.labels && [...el.labels].map(ownText).filter(Boolean).join(" ");
    if (byFor) return byFor;
    const refs = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean)
      .map((id) => document.getElementById(id)).filter(Boolean).map(ownText).join(" ");
    if (clean(refs)) return clean(refs);
    if (el.getAttribute("aria-label")) return clean(el.getAttribute("aria-label"));
    // Sobe enquanto o bloco só contém este controle.
    for (let p = el.parentElement; p && p.tagName !== "FORM" && p !== document.body; p = p.parentElement) {
      if (p.querySelectorAll(CONTROLS).length > 1) break;
      const t = ownText(p);
      if (t) return t;
    }
    // Rótulo solto logo antes do controle.
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
      if (s.matches(CONTROLS) && s.type !== "hidden") break;
      const t = ownText(s);
      if (t) return t;
    }
    return clean(el.getAttribute("placeholder"));
  }

  function fields(rootEl) {
    return [...rootEl.querySelectorAll(CONTROLS)].filter((el) => {
      if (BUTTONISH.includes(el.type) || isOtp(el) || el.matches(SEL.privacy)) return false;
      if (el.id === "BookingNotes" || /recaptcha|captcha|turnstile/i.test(`${el.id} ${el.name}`)) return false;
      return !el.disabled && !el.readOnly && (visible(el) || (el.type === "file" && visible(el.parentElement)));
    }).map((el) => {
      const kind = el.tagName === "SELECT" ? "select" : el.type === "file" ? "file"
        : ["checkbox", "radio"].includes(el.type) ? "choice" : "text";
      return { el, kind, label: labelOf(el), maxLength: el.maxLength > 0 ? el.maxLength : 0,
        required: el.required || /\*/.test(labelOf(el)),
        options: kind === "select" ? [...el.options].map((o) => clean(o.textContent)) : undefined };
    });
  }

  // Linha do primeiro passaporte; null se não houver exatamente uma.
  function targetService(custom) {
    const norm = root.PPMatch.norm, want = norm(custom);
    const hits = [...document.querySelectorAll(`${SEL.services} tbody tr`)].filter((tr) => {
      const t = norm(tr.textContent);
      return want ? t.includes(want) : FIRST_PASSPORT.test(t);
    });
    return hits.length === 1 ? { row: hits[0], link: hits[0].querySelector(SEL.bookingLink) } : null;
  }
  root.PPDom = { SEL, KNOWN, CONTROLS, clean, visible, isOtp, formRoot, page, booked, calendarError, slots, labelOf, ownText, fields, targetService };
})(globalThis);
