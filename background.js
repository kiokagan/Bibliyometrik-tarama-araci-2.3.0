/* background.js - eklenti simgesine tiklandiginda uygulama sekmesini acar
   ve sayfa hasadi mesajlarini yonlendirir. */

const APP_URL = 'app.html';

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL(APP_URL);
  const tabs = await chrome.tabs.query({ url: url + '*' });
  if (tabs.length) {
    chrome.tabs.update(tabs[0].id, { active: true });
    chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    chrome.tabs.create({ url });
  }
});

chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL(APP_URL) });
});

/* Uygulama sayfasindan gelen "sayfadan veri cikar" istegini ilgili sekmeye ilet */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'HARVEST_REQUEST') {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({
          url: ['https://*.webofscience.com/*', 'https://*.scopus.com/*']
        });
        if (!tabs.length) {
          sendResponse({ ok: false, error: 'Açık bir Web of Science veya Scopus sekmesi bulunamadı. Kurum ağında ilgili sonuç sayfasını açın.' });
          return;
        }
        const results = [];
        for (const t of tabs) {
          try {
            // Icerik betigi yuklenmemis olabilir; once enjekte etmeyi dene
            try {
              await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['content/harvest.js'] });
            } catch (e) { /* zaten yuklu olabilir */ }
            const r = await chrome.tabs.sendMessage(t.id, { type: 'HARVEST_PAGE' });
            if (r && r.records) results.push({ url: t.url, title: t.title, records: r.records, site: r.site, note: r.note });
          } catch (e) {
            results.push({ url: t.url, error: String(e.message || e) });
          }
        }
        sendResponse({ ok: true, results });
      } catch (e) {
        sendResponse({ ok: false, error: String(e.message || e) });
      }
    })();
    return true; // asenkron yanit
  }
});
