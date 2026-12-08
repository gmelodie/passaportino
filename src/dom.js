// Leitura do portal. Todos os seletores ficam aqui: se o site mudar, mude aqui.
(function (root) {
  "use strict";
  const SEL = {
    services: "#dataTableServices",
    bookingLink: 'a[href*="/Services/Booking/"]',
    form: "#bookingForm",
    privacy: "#PrivacyCheck",
    next: "#btnAvanti",
    calendar: "#datetimepicker",
    day: ".availableDay",
    slot: ".fascia.act, .fascia.active",
    popup: ".jconfirm",
    logout: "#logoutForm",
    captcha: 'iframe[src*="captcha"], iframe[src*="challenges.cloudflare"], .g-recaptcha, .h-captcha, .cf-turnstile'
  };
  const CONTROLS = "input:not([type=hidden]), select, textarea";
  const BUTTONISH = ["button", "submit", "reset", "image"];
  const FIRST_PASSPORT = /prim[oa]\s+(passaporto|emissione|rilascio)|primeir[oa]\s+(passaporte|emissao)|first\s+(passport|issue)/;
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const isOtp = (el) => /otp/i.test(`${el.id} ${el.name || ""}`);

  function formRoot() {
    const f = document.querySelector(SEL.form);
    if (f) return f;
    const anchor = document.querySelector(`${SEL.privacy}, ${SEL.next}`);
    return anchor ? anchor.closest("form") : null;
  }

  function page() {
    const text = document.body ? document.body.innerText.slice(0, 3000) : "";
    if (/access temporarily restricted|potentially automated/i.test(text)) return "blocked";
    if (visible(document.querySelector(SEL.calendar)) || visible(document.querySelector(SEL.day))) return "calendar";
    if (visible(formRoot())) return "form";
    if (document.querySelector(`${SEL.services}, ${SEL.bookingLink}`)) return "services";
    return "other";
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
  root.PPDom = { SEL, CONTROLS, clean, visible, isOtp, formRoot, page, labelOf, ownText, fields, targetService };
})(globalThis);
