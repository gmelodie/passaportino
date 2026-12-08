// Decide a resposta de cada pergunta pelo TEXTO dela (os números dos campos
// mudam por consulado). Na dúvida não preenche: devolve o motivo.
(function (root) {
  "use strict";
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[*\s]+/g, " ").trim();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hasWord = (text, w) => !!w && new RegExp(`(^|[^a-z0-9])${esc(w)}($|[^a-z0-9])`).test(text);

  const YES = ["si", "sim", "yes"], NO = ["no", "nao"];
  const MARITAL = {
    solteiro: ["solteiro", "celibe", "single"],
    solteira: ["solteira", "nubile", "solteiro", "single"],
    casado: ["casado", "casada", "coniugato", "coniugata", "sposato", "sposata", "married"],
    divorciado: ["divorciado", "divorciada", "divorziato", "divorziata", "divorced"],
    viuvo: ["viuvo", "viuva", "vedovo", "vedova", "widowed", "widow", "widower"],
    uniao: ["unito civilmente", "unita civilmente", "unione civile", "uniao civil", "civil union"]
  };
  const NEGATED = /(^|\s)(non|nao|not|senza|sem|without)\s/;
  const COUNT = /numero|quant[iao]|n[.°º]|how many|number/;

  // Índice da única opção que casa; null se nenhuma ou mais de uma.
  function findOption(options, wanted) {
    const opts = options.map(norm), want = wanted.map(norm).filter(Boolean);
    for (const test of [(o, w) => o === w, hasWord]) {
      for (const w of want) {
        const hits = opts.flatMap((o, i) => (test(o, w) ? [i] : []));
        if (hits.length === 1) return hits[0];
        if (hits.length > 1) return null;
      }
    }
    return null;
  }
  const isYesNo = (options) => findOption(options, YES) !== null && findOption(options, NO) !== null;

  const RULES = [
    { key: "bookingType", re: /tipo (di |della )?prenotazione|tipo de (reserva|agendamento)|booking type|type of booking/,
      answer: (p, f) => f.options && ["singola", "prenotazione singola", "individual", "unica", "single"] },
    { key: "address", re: /indirizzo|endereco|address/, not: /e-?mail|posta elettronica/,
      answer: (p, f) => !f.options && p.address },
    { key: "height", re: /statura|altezza|altura|height/, answer: (p, f) => !f.options && p.height },
    { key: "eyes", re: /occhi|olhos|\beyes?\b/, answer: (p) => p.eyes },
    { key: "marital", re: /stato civile|estado civil|marital|civil status/,
      answer: (p, f) => f.options ? MARITAL[p.marital] : MARITAL[p.marital]?.[1] },
    { key: "children", re: /\bfigli\b|\bfilhos\b|children/,
      answer: (p, f, q) => {
        if (p.children === "" || p.children == null) return null;
        const n = Number(p.children);
        if (f.options && isYesNo(f.options)) return n > 0 ? YES : NO;
        return COUNT.test(q) ? (f.options ? [String(n)] : String(n)) : null;
      } },
    { key: "expiredPassport",
      re: /(passaport\w*|passport).*(scadut|scadenza|vencid|vencer|expir)|expired.*passport/,
      answer: (p, f) => f.options && p.expiredPassport ? (p.expiredPassport === "sim" ? YES : NO) : null },
    { key: "phone", re: /telefon|cellulare|celular|phone/, answer: (p, f) => !f.options && p.phone }
  ];

  // field: { label, kind: "text"|"select"|"file", options?, maxLength? }
  // -> { value } | { index } | { doc } | { skip: motivo }
  function answerFor(field, profile) {
    const q = norm(field.label);
    if (!q) return { skip: "pergunta sem texto" };

    if (field.kind === "file") {
      const hits = (profile.docs || []).filter((d) => d.data &&
        String(d.keywords || "").split(",").some((k) => hasWord(q, norm(k))));
      if (hits.length === 1) return { doc: hits[0] };
      return { skip: hits.length ? "mais de um documento serve" : "nenhum documento salvo serve" };
    }

    const options = field.kind === "select" ? field.options : null;
    const custom = (profile.custom || []).filter((c) => norm(c.q) && q.includes(norm(c.q)));
    let wanted;
    if (custom.length) {
      if (new Set(custom.map((c) => c.a)).size > 1) return { skip: "mais de uma resposta extra serve" };
      wanted = options ? [custom[0].a] : custom[0].a;
    } else {
      const hits = RULES.filter((r) => r.re.test(q) && !(r.not && r.not.test(q)));
      if (hits.length !== 1) return { skip: hits.length ? "pergunta ambígua" : "pergunta desconhecida" };
      if (options && isYesNo(options) && NEGATED.test(` ${q} `)) return { skip: "pergunta com negação" };
      wanted = hits[0].answer(profile, { options }, q);
    }
    if (!wanted || !wanted.length) return { skip: "sem resposta nos seus dados" };
    if (options) {
      const index = findOption(options, wanted);
      return index === null ? { skip: "nenhuma opção bate com sua resposta" } : { index };
    }
    if (field.maxLength > 0 && wanted.length > field.maxLength) return { skip: `passa de ${field.maxLength} caracteres` };
    return { value: wanted };
  }
  root.PPMatch = { norm, hasWord, findOption, answerFor };
})(globalThis);
