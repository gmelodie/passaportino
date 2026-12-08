// Grava só a ESTRUTURA das telas de agendamento. Nunca lê o valor dos campos.
(function (root) {
  "use strict";
  const PATHS = /^\/(Services|BookingCalendar)(\/|$)/i;
  const MAX = 40;

  function makeRedact(profile) {
    const { norm } = root.PPMatch;
    const secrets = [profile.address, profile.phone, ...(profile.custom || []).map((c) => c.a), ...(profile.private || "").split(",")]
      .map((s) => String(s || "").trim()).filter((s) => norm(s).length >= 4);
    return (s) => {
      let t = String(s || "");
      for (const x of secrets) t = t.replace(new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[oculto]");
      return t.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
        .replace(/\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/g, "[data]")
        .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[id]")
        .replace(/\b(?=[\w-]*\d)[\w-]{24,}\b/g, "[token]")
        .replace(/\d(?:[\s.-]?\d){4,}/g, "[número]").slice(0, 600);
    };
  }
  // Caminho sem query e sem fragmento; mantém o id do serviço.
  function safePath(url) {
    try {
      const u = new URL(url, location.href);
      const path = u.pathname.replace(/\/[^/]{20,}(?=\/|$)/g, (m) => (/\d/.test(m) ? "/[token]" : m));
      return (u.origin === location.origin ? "" : u.origin) + path;
    } catch { return ""; }
  }

  function snapshot(profile) {
    if (!PATHS.test(location.pathname)) return null;
    const D = root.PPDom, r = makeRedact(profile), all = (s, n = 80) => [...document.querySelectorAll(s)].slice(0, n);
    const kind = D.page();
    const snap = {
      page: kind, path: safePath(location.href), lang: document.documentElement.lang || "",
      forms: all("form").map((f) => ({ id: f.id, action: safePath(f.getAttribute("action") || ""), method: f.method })),
      controls: all("input, select, textarea").map((el) => ({
        tag: el.tagName.toLowerCase(), type: el.type, id: r(el.id), name: r(el.name), visible: D.visible(el),
        ...(el.type === "hidden" ? {} : {
          label: r(D.labelOf(el)), required: el.required, maxLength: el.maxLength > 0 ? el.maxLength : undefined,
          accept: el.accept || undefined,
          options: el.tagName === "SELECT" ? [...el.options].slice(0, 60).map((o) => r(D.clean(o.textContent))) : undefined
        })
      })),
      buttons: all("main button, form button, .jconfirm button, input[type=submit], input[type=button], a.button, a.btn")
        .map((b) => ({ id: r(b.id), type: b.type, cls: b.className, text: r(D.clean(b.textContent)) })),
      popups: all(D.SEL.popup).map((p) => r(D.ownText(p))),
      captcha: all(D.SEL.captcha).map((c) => ({ tag: c.tagName.toLowerCase(), cls: c.className, src: c.src ? safePath(c.src) : "" })),
      endpoints: [...new Set(performance.getEntriesByType("resource")
        .filter((e) => ["xmlhttprequest", "fetch"].includes(e.initiatorType) && e.name.startsWith(location.origin))
        .map((e) => safePath(e.name)))]
    };
    if (kind === "services") snap.services = all(`${D.SEL.services} tbody tr`).map((tr) => ({
      cells: [...tr.cells].map((c) => r(D.clean(c.textContent))),
      link: safePath(tr.querySelector("a")?.getAttribute("href") || "") }));
    if (kind === "calendar") {
      const count = {};
      all(`${D.SEL.calendar} [class], [class*=fascia]`, 500).forEach((e) => {
        const k = `${e.tagName.toLowerCase()}.${e.getAttribute("class").trim().split(/\s+/).join(".")}`;
        count[k] = (count[k] || 0) + 1;
      });
      snap.calendarClasses = count;
    }
    return snap;
  }

  let last = "", queue = Promise.resolve();
  function record(profile) {
    const snap = snapshot(profile);
    if (!snap) return queue;
    const sig = JSON.stringify(snap);
    if (sig === last) return queue;
    last = sig;
    queue = queue.then(async () => {
      const { recording = [] } = await chrome.storage.local.get("recording");
      if (recording.some((x) => JSON.stringify(x.snap) === sig)) return;
      recording.push({ at: new Date().toISOString(), snap });
      await chrome.storage.local.set({ recording: recording.slice(-MAX) });
    }).catch(() => {});
    return queue;
  }
  root.PPRecorder = { record, makeRedact };
})(globalThis);
