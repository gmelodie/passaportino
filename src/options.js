"use strict";
const $ = (id) => document.getElementById(id), f = $("f");
const TEXT = ["address", "height", "eyes", "marital", "children", "expiredPassport", "nationality", "phone", "private"];
const DOCS = [
  { title: "Documento de identidade", keywords: "identidade, identita, identity, rg, cnh" },
  { title: "Comprovante de residência", keywords: "residencia, residenza, residence, comprovante, endereco, indirizzo" },
  { title: "Tudo num PDF só (identidade + residência)", keywords: "", all: true },
  { title: "Outro documento", keywords: "" }, { title: "Outro documento", keywords: "" }];
let docs = [], recording = [];
const status = (t) => { $("st").textContent = t; };

function drawDocs() {
  $("docs").replaceChildren(...docs.map((d, i) => {
    const box = document.createElement("div"); box.className = "item";
    const file = document.createElement("input"); file.type = "file"; file.accept = ".pdf,.jpg,.jpeg,.png";
    const lab = document.createElement("label"); lab.append(d.file ? `${d.title}: ${d.file} (${Math.ceil(d.size / 1024)} KB)` : d.title, file);
    const kw = document.createElement("input"); kw.value = d.keywords; kw.oninput = () => { d.keywords = kw.value; };
    const kl = document.createElement("label"); kl.append("Palavras-chave", kw);
    file.onchange = async () => {
      const x = file.files[0]; if (!x) return;
      if (x.size > 1048576) return status("Passa de 1 MB: o portal recusa. Comprima o arquivo.");
      const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(x); });
      Object.assign(d, { file: x.name, type: x.type, size: x.size, data: url.slice(url.indexOf(",") + 1) });
      drawDocs(); status("Documento carregado. Falta salvar.");
    };
    box.append(lab);
    if (!d.all) box.append(kl);
    if (d.file) { const b = document.createElement("button"); b.type = "button"; b.textContent = "Remover arquivo";
      b.onclick = () => { docs[i] = { title: d.title, keywords: d.keywords, all: d.all }; drawDocs(); status("Falta salvar."); }; box.append(b); }
    return box;
  }));
}
function addCustom(c = { q: "", a: "" }) {
  const box = document.createElement("div"); box.className = "item row custom";
  for (const [k, t] of [["q", "Trecho da pergunta"], ["a", "Resposta"]]) {
    const l = document.createElement("label"), i = document.createElement("input"); i.dataset.k = k; i.value = c[k]; l.append(t, i); box.append(l);
  }
  const b = document.createElement("button"); b.type = "button"; b.textContent = "Remover"; b.onclick = () => box.remove(); box.append(b);
  $("custom").append(box);
}
function drawRec() { $("rec").value = recording.length ? JSON.stringify(recording, null, 1) : "Nada gravado ainda."; }

async function load() {
  const s = await chrome.storage.local.get(["profile", "settings", "recording"]);
  const p = s.profile || {}, c = { weekday: 1, time: "16:00", service: "", serviceId: "5402", notify: true, autofill: true, record: true, ...s.settings };
  TEXT.forEach((k) => { f.elements[k].value = p[k] ?? ""; });
  ["weekday", "time", "service", "serviceId"].forEach((k) => { f.elements[k].value = c[k]; });
  ["notify", "autofill", "record"].forEach((k) => { f.elements[k].checked = c[k]; });
  docs = p.docs || DOCS.map((d) => ({ ...d }));
  if (!docs.some((d) => d.all)) docs.splice(2, 0, { ...DOCS[2] });
  $("custom").replaceChildren(); (p.custom || []).forEach(addCustom);
  recording = s.recording || []; drawDocs(); drawRec();
}
f.onsubmit = async (e) => {
  e.preventDefault();
  const profile = Object.fromEntries(TEXT.map((k) => [k, f.elements[k].value.trim()]));
  profile.docs = docs;
  profile.custom = [...document.querySelectorAll(".custom")].map((b) => ({ q: b.querySelector("[data-k=q]").value.trim(), a: b.querySelector("[data-k=a]").value.trim() })).filter((c) => c.q && c.a);
  const settings = { weekday: Number(f.elements.weekday.value), time: f.elements.time.value, service: f.elements.service.value.trim(), serviceId: f.elements.serviceId.value.trim() };
  ["notify", "autofill", "record"].forEach((k) => { settings[k] = f.elements[k].checked; });
  try { await chrome.storage.local.set({ profile, settings }); status("Salvo. Recarregue a aba do Prenot@mi, se estiver aberta."); }
  catch (err) { status("Não salvou: " + err.message); }
};
$("add").onclick = () => addCustom();
$("export").onclick = () => {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([$("rec").value], { type: "application/json" }));
  a.download = "gravacao-prenotami.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("clearrec").onclick = async () => { await chrome.storage.local.remove("recording"); recording = []; drawRec(); };
let armed = 0;
$("wipe").onclick = async () => {
  if (Date.now() - armed > 5000) { armed = Date.now(); return status("Clique de novo em 5 segundos para apagar tudo."); }
  await chrome.storage.local.clear(); await load(); status("Tudo apagado.");
};
chrome.storage.onChanged.addListener((c) => { if (c.recording) { recording = c.recording.newValue || []; drawRec(); } });
load();
