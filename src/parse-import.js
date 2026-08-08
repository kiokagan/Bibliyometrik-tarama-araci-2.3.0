/* parse-import.js - WoS duz metin, RIS, BibTeX ve CSV disa aktarim dosyalarini cozumler.
   Universite agindan indirilen WoS/Scopus disa aktarim dosyalari icin en dayanikli yoldur. */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util, N = BT.normalize;

  function splitCsvLine(line, sep) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) {
        if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else {
        if (ch === '"') q = true;
        else if (ch === sep) { out.push(cur); cur = ''; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  function detectSep(head) {
    var c = (head.match(/,/g) || []).length, s = (head.match(/;/g) || []).length, t = (head.match(/\t/g) || []).length;
    if (t >= c && t >= s) return '\t';
    return s > c ? ';' : ',';
  }

  function parseCsvRows(text) {
    var lines = text.replace(/^\ufeff/, '').split(/\r?\n/);
    // coklu satirli alanlari birlestir (tirnak dengesi)
    var merged = [], buf = '', qcount = 0;
    lines.forEach(function (l) {
      buf = buf ? buf + '\n' + l : l;
      qcount = (buf.match(/"/g) || []).length;
      if (qcount % 2 === 0) { merged.push(buf); buf = ''; }
    });
    if (buf) merged.push(buf);
    var sep = detectSep(merged[0] || '');
    return merged.filter(function (l) { return l.trim(); }).map(function (l) { return splitCsvLine(l, sep); });
  }

  /* ---------- WoS duz metin (FN/VR ... ER/EF) ---------- */
  function parseWosPlain(text) {
    var recs = [], cur = null, tag = null;
    text.replace(/^\ufeff/, '').split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^([A-Z][A-Z0-9])\s(.*)$/);
      if (line.indexOf('ER') === 0 && line.trim() === 'ER') { if (cur) recs.push(cur); cur = null; tag = null; return; }
      if (line.trim() === 'EF') return;
      if (m) {
        tag = m[1];
        if (tag === 'PT') { cur = {}; }
        if (!cur) cur = {};
        if (!cur[tag]) cur[tag] = [];
        cur[tag].push(m[2]);
      } else if (/^\s{3}\S/.test(line) && cur && tag) {
        cur[tag].push(line.trim());
      }
    });
    if (cur && Object.keys(cur).length) recs.push(cur);

    return recs.map(function (o) {
      var r = N.blank();
      r.source = 'İçe aktarma (WoS)';
      function one(t) { return (o[t] && o[t][0]) || ''; }
      function join(t, s) { return (o[t] || []).join(s || '; '); }
      r.title = join('TI', ' ');
      r.journal = join('SO', ' ');
      r.abstract = join('AB', ' ');
      r.year = Number(one('PY')) || null;
      r.doi = one('DI');
      r.issn = one('SN') || one('EI');
      r.publisher = join('PU', ' ');
      r.volume = one('VL'); r.issue = one('IS');
      r.pages = [one('BP'), one('EP')].filter(Boolean).join('-');
      r.typeRaw = one('DT'); r.type = N.mapType(r.typeRaw);
      r.language = (one('LA') || '').slice(0, 2).toLowerCase();
      r.citedBy = Number(one('TC')) || Number(one('Z9')) || 0;
      r.refCount = Number(one('NR')) || 0;
      r.uid = one('UT');
      r.pmid = one('PM');
      r.keywords = (join('DE', '; ').split(';').map(function (s) { return s.trim(); }).filter(Boolean));
      r.dbKeywords = (join('ID', '; ').split(';').map(function (s) { return s.trim(); }).filter(Boolean));
      r.categories = (join('WC', '; ').split(';').map(function (s) { return s.trim(); }).filter(Boolean));
      var af = (o.AF && o.AF.length ? o.AF : o.AU) || [];
      af.forEach(function (nm, i) { r.authors.push({ name: nm.replace(/\s*,\s*/, ', '), orcid: '', id: '', affil: [], countries: [], position: i + 1, corresponding: false }); });
      (o.C1 || []).forEach(function (c1) {
        var temiz = c1.replace(/^\[[^\]]*\]\s*/, '');
        if (BT.sources && BT.sources.adresCozumle) BT.sources.adresCozumle(temiz, r.institutions, r.countries);
        else {
          var inst = temiz.split(',')[0];
          if (inst) r.institutions.push(inst.trim());
        }
      });
      r.references = (o.CR || []).slice();
      r.refYears = (o.CR || []).map(function (c) { var mm = c.match(/,\s*(1[5-9]\d{2}|20\d{2}|21\d{2})\s*,/); return mm ? Number(mm[1]) : null; }).filter(Boolean);
      return N.finalize(r);
    });
  }

  /* ---------- RIS ---------- */
  function parseRis(text) {
    var recs = [], cur = null, lastTag = null;
    text.replace(/^\ufeff/, '').split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^([A-Z][A-Z0-9])\s{2}-\s?(.*)$/);
      if (m) {
        lastTag = m[1];
        if (lastTag === 'TY') { cur = { TY: [m[2]] }; return; }
        if (!cur) cur = {};
        if (lastTag === 'ER') { recs.push(cur); cur = null; return; }
        (cur[lastTag] = cur[lastTag] || []).push(m[2]);
      } else if (cur && lastTag && line.trim()) {
        var arr = cur[lastTag];
        if (arr && arr.length) arr[arr.length - 1] += ' ' + line.trim();
      }
    });
    if (cur) recs.push(cur);
    return recs.map(function (o) {
      var r = N.blank();
      r.source = 'İçe aktarma (RIS)';
      function one(t) { return (o[t] && o[t][0]) || ''; }
      r.title = one('TI') || one('T1') || one('BT');
      r.journal = one('JO') || one('JF') || one('T2') || one('JA');
      r.abstract = one('AB') || one('N2');
      r.year = Number((one('PY') || one('Y1') || '').slice(0, 4)) || null;
      r.doi = one('DO');
      r.issn = one('SN');
      r.publisher = one('PB');
      r.volume = one('VL'); r.issue = one('IS');
      r.pages = [one('SP'), one('EP')].filter(Boolean).join('-');
      r.url = one('UR');
      r.language = (one('LA') || '').slice(0, 2).toLowerCase();
      r.typeRaw = one('TY'); r.type = N.mapType(r.typeRaw === 'JOUR' ? 'article' : r.typeRaw);
      r.keywords = (o.KW || []);
      r.citedBy = Number(one('Z9')) || 0;
      (o.AU || o.A1 || []).forEach(function (nm, i) { r.authors.push({ name: nm, orcid: '', id: '', affil: [], countries: [], position: i + 1, corresponding: false }); });
      (o.AD || []).forEach(function (a) { r.institutions.push(a.split(',')[0]); });
      return N.finalize(r);
    });
  }

  /* ---------- BibTeX ---------- */
  function parseBibtex(text) {
    var recs = [];
    var re = /@(\w+)\s*\{\s*([^,]*),([\s\S]*?)\n\}/g, m;
    while ((m = re.exec(text))) {
      var type = m[1].toLowerCase(), body = m[3], f = {};
      var fre = /(\w+)\s*=\s*(\{([\s\S]*?)\}|"([^"]*)"|([^,\n]+))\s*,?/g, fm;
      while ((fm = fre.exec(body))) {
        f[fm[1].toLowerCase()] = (fm[3] !== undefined ? fm[3] : (fm[4] !== undefined ? fm[4] : fm[5] || '')).replace(/\s+/g, ' ').trim();
      }
      var r = N.blank();
      r.source = 'İçe aktarma (BibTeX)';
      r.title = (f.title || '').replace(/[{}]/g, '');
      r.journal = (f.journal || f.booktitle || '').replace(/[{}]/g, '');
      r.abstract = f.abstract || '';
      r.year = Number(f.year) || null;
      r.doi = f.doi || '';
      r.issn = f.issn || '';
      r.publisher = f.publisher || '';
      r.volume = f.volume || ''; r.issue = f.number || ''; r.pages = (f.pages || '').replace(/--/g, '-');
      r.typeRaw = type; r.type = N.mapType(type === 'article' ? 'article' : (type === 'inproceedings' ? 'proceedings-article' : (type === 'incollection' ? 'book-chapter' : type)));
      r.keywords = (f.keywords || '').split(/[;,]/).map(function (s) { return s.trim(); }).filter(Boolean);
      (f.author || '').split(/\s+and\s+/).forEach(function (nm, i) {
        nm = nm.replace(/[{}]/g, '').trim();
        if (!nm) return;
        if (nm.indexOf(',') > 0) { var p = nm.split(','); nm = (p[1] || '').trim() + ' ' + p[0].trim(); }
        r.authors.push({ name: nm.trim(), orcid: '', id: '', affil: [], countries: [], position: i + 1, corresponding: false });
      });
      recs.push(N.finalize(r));
    }
    return recs;
  }

  /* ---------- CSV (WoS / Scopus disa aktarim) ---------- */
  var CSV_MAP = {
    title: ['title', 'article title', 'document title', 'ti'],
    authors: ['authors', 'author full names', 'author(s) id', 'au', 'af'],
    year: ['publication year', 'year', 'py'],
    journal: ['source title', 'source_title', 'journal', 'so', 'publication name'],
    doi: ['doi', 'di'],
    abstract: ['abstract', 'ab'],
    keywords: ['author keywords', 'de', 'index keywords', 'keywords'],
    keywordsPlus: ['keywords plus', 'id'],
    citedBy: ['times cited, wos core', 'cited by', 'total citations', 'tc', 'z9', 'times cited'],
    volume: ['volume', 'vl'], issue: ['issue', 'is'],
    pages: ['page start', 'beginning page', 'bp', 'pages'],
    pagesEnd: ['page end', 'ending page', 'ep'],
    publisher: ['publisher', 'pu'],
    issn: ['issn', 'sn'],
    language: ['language of original document', 'language', 'la'],
    docType: ['document type', 'dt'],
    affiliations: ['affiliations', 'addresses', 'c1', 'authors with affiliations'],
    categories: ['web of science categories', 'wc', 'subject areas'],
    refs: ['cited references', 'cr', 'references'],
    refCount: ['cited reference count', 'nr'],
    oa: ['open access designations', 'open access', 'oa'],
    funders: ['funding orgs', 'funding details', 'fu']
  };

  function parseCsv(text) {
    var rows = parseCsvRows(text);
    if (rows.length < 2) return [];
    var head = rows[0].map(function (h) { return String(h || '').trim().toLowerCase().replace(/^"|"$/g, ''); });
    function colOf(keys) {
      for (var i = 0; i < keys.length; i++) {
        var idx = head.indexOf(keys[i]);
        if (idx >= 0) return idx;
      }
      for (var j = 0; j < head.length; j++) {
        for (var k = 0; k < keys.length; k++) if (head[j].indexOf(keys[k]) === 0) return j;
      }
      return -1;
    }
    var C = {};
    Object.keys(CSV_MAP).forEach(function (k) { C[k] = colOf(CSV_MAP[k]); });
    if (C.title < 0) return [];

    return rows.slice(1).map(function (row) {
      function g(k) { return C[k] >= 0 ? String(row[C[k]] === undefined ? '' : row[C[k]]).trim() : ''; }
      var r = N.blank();
      r.source = 'İçe aktarma (CSV)';
      r.title = g('title');
      if (!r.title) return null;
      r.journal = g('journal');
      r.abstract = g('abstract');
      r.year = Number(g('year')) || null;
      r.doi = g('doi');
      r.issn = g('issn');
      r.publisher = g('publisher');
      r.volume = g('volume'); r.issue = g('issue');
      r.pages = [g('pages'), g('pagesEnd')].filter(Boolean).join('-');
      r.citedBy = Number(g('citedBy')) || 0;
      r.refCount = Number(g('refCount')) || 0;
      r.typeRaw = g('docType'); r.type = N.mapType(r.typeRaw);
      r.language = (g('language') || '').slice(0, 2).toLowerCase();
      r.keywords = g('keywords').split(/[;|]/).map(function (s) { return s.trim(); }).filter(Boolean);
      r.dbKeywords = g('keywordsPlus').split(/[;|]/).map(function (s) { return s.trim(); }).filter(Boolean);
      r.categories = g('categories').split(/[;|]/).map(function (s) { return s.trim(); }).filter(Boolean);
      r.funders = g('funders').split(/[;|]/).map(function (s) { return s.trim(); }).filter(Boolean);
      r.isOA = /gold|green|bronze|hybrid|yes|all open/i.test(g('oa'));
      g('authors').split(/;/).forEach(function (nm, i) {
        nm = nm.trim(); if (!nm) return;
        r.authors.push({ name: nm, orcid: '', id: '', affil: [], countries: [], position: i + 1, corresponding: false });
      });
      g('affiliations').split(/;/).forEach(function (a) {
        a = a.trim(); if (!a) return;
        var temiz2 = a.replace(/^\[[^\]]*\]\s*/, '');
        if (BT.sources && BT.sources.adresCozumle) BT.sources.adresCozumle(temiz2, r.institutions, r.countries);
        else r.institutions.push(temiz2.split(',')[0].trim());
      });
      var refs = g('refs');
      if (refs) {
        r.references = refs.split(/;/).map(function (s) { return s.trim(); }).filter(Boolean);
        r.refYears = r.references.map(function (c) { var mm = c.match(/,\s*(1[5-9]\d{2}|20\d{2})\s*,/); return mm ? Number(mm[1]) : null; }).filter(Boolean);
      }
      return N.finalize(r);
    }).filter(Boolean);
  }

  function parseAny(text, filename) {
    var t = text.slice(0, 4000);
    var name = (filename || '').toLowerCase();
    if (/^\s*FN\s/m.test(t) || /^PT\s[A-Z]/m.test(t)) return { type: 'WoS düz metin', records: parseWosPlain(text) };
    if (/^TY\s{2}-/m.test(t)) return { type: 'RIS', records: parseRis(text) };
    if (/@\w+\s*\{/.test(t)) return { type: 'BibTeX', records: parseBibtex(text) };
    if (name.slice(-4) === '.csv' || name.slice(-4) === '.txt' || /[;,\t]/.test(t.split('\n')[0])) return { type: 'CSV', records: parseCsv(text) };
    return { type: 'bilinmiyor', records: [] };
  }

  BT.importer = {
    parseAny: parseAny, parseWosPlain: parseWosPlain, parseRis: parseRis,
    parseBibtex: parseBibtex, parseCsv: parseCsv, parseCsvRows: parseCsvRows
  };
})(typeof self !== 'undefined' ? self : globalThis);
