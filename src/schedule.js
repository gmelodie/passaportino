// Próxima abertura. São Paulo é UTC-3 fixo (sem horário de verão desde 2019).
(function (root) {
  "use strict";
  const TZ = -3 * 3600e3, DAY = 86400e3;
  const DEFAULT = { weekday: 1, time: "16:00" }; // segunda = primeiro passaporte
  // Às 16:00:00 e 16:00:01 o site ainda responde "lotado"; às 16:00:04 já abriu (30/11).
  const LAG = 3000;

  // Continua apontando para a abertura atual por `graceMin` minutos depois dela.
  function nextOpening(nowMs, cfg, graceMin = 0) {
    const { weekday, time } = { ...DEFAULT, ...cfg };
    const [h, m] = time.split(":").map(Number);
    const local = new Date(nowMs + TZ);
    const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    const ahead = (Number(weekday) - local.getUTCDay() + 7) % 7;
    const t = midnight + ahead * DAY + (h * 60 + m) * 60e3 - TZ;
    return t + graceMin * 60e3 < nowMs ? t + 7 * DAY : t;
  }

  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000)), p = (n) => String(n).padStart(2, "0");
    const d = Math.floor(s / 86400);
    return (d ? d + "d " : "") + [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(p).join(":");
  }
  root.PPSchedule = { DEFAULT, LAG, nextOpening, fmt };
})(globalThis);
