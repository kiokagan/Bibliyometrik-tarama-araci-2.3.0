/* harvest.js - Web of Science ve Scopus sonuc sayfalarindan veri cikarimi (data extraction).
   Not: Bu yol, kurum agindan giris yapilmis oturumlarda API anahtari olmadan
   veri almak icin tasarlanmistir. Site arayuzleri degistiginde secicilerin
   guncellenmesi gerekebilir; en dayanikli yol disa aktarim dosyasi ice aktarmaktir. */
(function () {
  'use strict';
  if (window.__btHarvestLoaded) return;
  window.__btHarvestLoaded = true;

  function txt(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function qs(root, sel) { try { return root.querySelector(sel); } catch (e) { return null; } }
  function qsa(root, sel) { try { return Array.prototype.slice.call(root.querySelectorAll(sel)); } catch (e) { return []; } }

  function numFrom(s) {
    var m = String(s || '').replace(/[.\s]/g, '').match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  /* ---------- Web of Science ---------- */
  function harvestWos() {
    var out = [];
    var items = qsa(document, 'app-records-list app-record, .search-results-item, [data-ta="summary-record"]');
    if (!items.length) items = qsa(document, 'div[id^="record_"]');
    items.forEach(function (it) {
      var titleEl = qs(it, 'a[data-ta="summary-record-title-link"], .title a, a.title-link, h3 a, a[href*="/doc/"]');
      var title = txt(titleEl);
      if (!title) return;
      var href = titleEl && titleEl.getAttribute('href') || '';
      var uid = (href.match(/WOS:[^/?]+/) || [])[0] || (href.match(/\/doc\/([^/?]+)/) || [])[1] || '';
      var authors = qsa(it, '[data-ta="summary-record-authors"] span, .summary-authors span, span[id^="author-"]')
        .map(txt).filter(function (s) { return s && s.length > 1 && s !== ';'; });
      if (!authors.length) {
        var au = txt(qs(it, '.summary-authors, [data-ta="summary-record-authors"]'));
        if (au) authors = au.split(';').map(function (s) { return s.trim(); }).filter(Boolean);
      }
      var src = txt(qs(it, '[data-ta="summary-record-source"], .summary-source, .source-title'));
      var yearM = txt(it).match(/\b(19|20|21)\d{2}\b/);
      var cited = 0;
      var citedEl = qs(it, '[data-ta="summary-record-times-cited"], .cited-count, a[href*="citing"]');
      if (citedEl) cited = numFrom(txt(citedEl));
      var doi = (txt(it).match(/10\.\d{4,9}\/[^\s;,"'<>]+/) || [])[0] || '';
      out.push({
        title: title, authorsRaw: authors.join('; '), journal: src,
        year: yearM ? Number(yearM[0]) : null, citedBy: cited, doi: doi, uid: uid,
        url: href ? (href.indexOf('http') === 0 ? href : location.origin + href) : ''
      });
    });
    return out;
  }

  /* ---------- Scopus ---------- */
  function harvestScopus() {
    var out = [];
    var rows = qsa(document, 'tr.searchArea, table#resultDataRow tr, [data-testid="results-list-item"], .result-item-content');
    if (!rows.length) rows = qsa(document, 'div.resultsItem, li.searchResultItem');
    rows.forEach(function (tr) {
      var titleEl = qs(tr, 'a.ddmDocTitle, [data-testid="document-title"], h3 a, a[href*="eid="]');
      var title = txt(titleEl);
      if (!title || title.length < 5) return;
      var href = (titleEl && titleEl.getAttribute('href')) || '';
      var eid = (href.match(/eid=([^&]+)/) || [])[1] || '';
      var authorsEl = qs(tr, '.authorList, [data-testid="authors-list"], td.dataCol2');
      var srcEl = qs(tr, '.srcTitle, [data-testid="source-title"], td.dataCol4');
      var citedEl = qs(tr, '.citedByCol a, [data-testid="cited-by-count"], td.dataCol6 a');
      var t = txt(tr);
      var yearM = t.match(/\b(19|20|21)\d{2}\b/);
      out.push({
        title: title, authorsRaw: txt(authorsEl), journal: txt(srcEl),
        year: yearM ? Number(yearM[0]) : null, citedBy: numFrom(txt(citedEl)),
        doi: (t.match(/10\.\d{4,9}\/[^\s;,"'<>]+/) || [])[0] || '', eid: eid,
        url: href ? (href.indexOf('http') === 0 ? href : location.origin + href) : ''
      });
    });
    return out;
  }

  /* ---------- Genel yedek cozumleyici ---------- */
  function harvestGeneric() {
    var out = [];
    qsa(document, 'a[href*="doi.org/10."], a[href*="/doi/10."]').forEach(function (a) {
      var title = txt(a);
      if (title.length < 12) return;
      var doi = (a.getAttribute('href').match(/10\.\d{4,9}\/[^\s;,"'<>?]+/) || [])[0] || '';
      var box = a.closest('li, tr, article, div');
      var t = txt(box).slice(0, 800);
      var yearM = t.match(/\b(19|20|21)\d{2}\b/);
      out.push({ title: title, doi: doi, year: yearM ? Number(yearM[0]) : null, authorsRaw: '', journal: '', citedBy: 0, url: a.href });
    });
    return out;
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.type !== 'HARVEST_PAGE') return;
    var site = /webofscience/.test(location.host) ? 'wos' : (/scopus/.test(location.host) ? 'scopus' : 'diger');
    var records = [];
    var note = '';
    try {
      if (site === 'wos') records = harvestWos();
      else if (site === 'scopus') records = harvestScopus();
      if (!records.length) { records = harvestGeneric(); note = 'Siteye özgü seçiciler eşleşmedi, genel çözümleyici kullanıldı.'; }
    } catch (e) {
      note = 'Veri çıkarımı hatası: ' + (e.message || e);
    }
    // benzersizlestir
    var seen = {}, uniq = [];
    records.forEach(function (r) {
      var k = (r.doi || r.title).toLowerCase();
      if (seen[k]) return;
      seen[k] = 1; uniq.push(r);
    });
    sendResponse({ site: site, records: uniq, note: note, url: location.href });
    return true;
  });
})();
