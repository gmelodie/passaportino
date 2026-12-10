importScripts("schedule.js");
const BEFORE = [15, 3]; // minutos antes da abertura

async function plan() {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.alarms.clearAll();
  if (settings && settings.notify === false) return;
  for (const min of BEFORE) {
    const lead = min * 60e3;
    chrome.alarms.create(`t-${min}`, { when: PPSchedule.nextOpening(Date.now() + lead + 1000, settings) - lead });
  }
}
chrome.alarms.onAlarm.addListener(async (a) => {
  const min = Number(a.name.slice(2));
  if (Date.now() - a.scheduledTime < 2 * 60e3) chrome.notifications.create(a.name, {
    type: "basic", iconUrl: chrome.runtime.getURL("icons/128.png"), requireInteraction: true,
    title: `Prenot@mi abre em ${min} min`,
    message: min > 5 ? "Faça login agora: o login cai em poucas horas. No e-mail, deixe aberta a busca \"OTP Code\"."
      : "Deixe uma aba só no Prenot@mi, na lista Prenota, e espere a contagem."
  });
  plan();
});
chrome.runtime.onInstalled.addListener(({ reason }) => { plan(); if (reason === "install") chrome.runtime.openOptionsPage(); });
chrome.runtime.onStartup.addListener(plan);
chrome.storage.onChanged.addListener((c) => { if (c.settings) plan(); });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((m) => { if (m === "options") chrome.runtime.openOptionsPage(); });
