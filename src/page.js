// Mundo da página: só aqui se vê window.jQuery. Sob carga o /bundles/jquery do site
// falha (30/11) e aí as listas não chegam e "Envie um novo código" não faz nada.
(function () {
  "use strict";
  const report = (state) => document.dispatchEvent(new CustomEvent("pp-page", { detail: state }));
  document.addEventListener("pp-fix", () => {
    if (window.jQuery) return report("ok");
    const src = [...document.scripts].map((s) => s.src).find((s) => /jquery/i.test(s) && !/confirm/i.test(s));
    if (!src) return report("missing");
    const s = document.createElement("script");
    s.src = src + (src.includes("?") ? "&" : "?") + "r=" + Date.now();
    s.onload = () => report(window.jQuery ? "fixed" : "failed");
    s.onerror = () => report("failed");
    document.head.append(s);
  });
})();
