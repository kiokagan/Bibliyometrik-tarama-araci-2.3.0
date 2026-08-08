/* sources.js - veri kaynagi adaptorleri ve sorgu kurucu
   Her adaptor: {id, label, needsKey, test(cfg), search(plan, cfg, onBatch)} */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util, N = BT.normalize;
  var Log = U.Log;

  /* ================= SORGU KURUCU ================= */
  /* satir: {text, field, op, exact}
     field: all|title|abstract|keyword|author|source|institution|country|doi
     op   : AND|OR|NOT */

  function groupRows(rows) {
    var g = { AND: [], OR: [], NOT: [] };
    (rows || []).forEach(function (r) {
      if (!r || !String(r.text || '').trim()) return;
      var op = (r.op || 'AND').toUpperCase();
      if (!g[op]) op = 'AND';
      g[op].push({ text: String(r.text).trim(), field: r.field || 'all', exact: !!r.exact });
    });
    return g;
  }

  function q(term) {
    var t = term.text.replace(/"/g, '');
    return (term.exact || /\s/.test(t)) ? '"' + t + '"' : t;
  }

  /* ---- OpenAlex ---- */
  var OA_FIELD = {
    all: 'default.search', title: 'title.search', abstract: 'abstract.search',
    keyword: 'title_and_abstract.search', authorkeyword: null, author: 'raw_author_name.search',
    institution: 'raw_affiliation_strings.search', country: 'institutions.country_code',
    doi: 'doi', source: null /* istemci tarafinda suzulur */
  };

  function buildOpenAlex(plan) {
    var g = groupRows(plan.rows), filters = [], clientFilters = [];
    /* OpenAlex süzgeçleri virgülle ayrılır ve aynı anahtarın iki kez yazılması
       geçersizdir: sunucu yalnızca birini uygular, diğer terim sessizce düşer.
       Bu nedenle aynı alana düşen AND terimleri tek bir süzgeç değeri içinde
       boolean AND ile birleştirilir. Ayrıca kesişim, sunucunun davranışından
       bağımsız olarak istemci tarafında da zorlanır. */
    var byKey = Object.create(null), keyOrder = [];
    g.AND.forEach(function (t) {
      var f = OA_FIELD[t.field];
      if (!f) { clientFilters.push({ field: t.field, text: t.text, mode: 'include' }); return; }
      var key = (t.field === 'country') ? 'institutions.country_code' : (t.field === 'doi' ? 'doi' : f);
      var val = (t.field === 'country') ? t.text.toLowerCase() : (t.field === 'doi' ? U.cleanDoi(t.text) : q(t));
      if (!byKey[key]) { byKey[key] = []; keyOrder.push(key); }
      byKey[key].push({ val: val, term: t });
    });
    keyOrder.forEach(function (key) {
      var list = byKey[key];
      if (key === 'doi' || key === 'institutions.country_code') {
        filters.push(key + ':' + list.map(function (x) { return x.val; }).join('|'));
        return;
      }
      filters.push(key + ':' + list.map(function (x) { return x.val; }).join(' AND '));
      /* İkinci ve sonraki terimler için istemci tarafı kesişim güvencesi */
      list.slice(1).forEach(function (x) {
        clientFilters.push({ field: x.term.field, text: x.term.text, mode: 'include' });
      });
    });
    if (g.OR.length) {
      // Ayni alandaki OR terimleri tek deger icinde birlestirilir. Anahtar daha once
      // kullanildiysa yeni bir filtre yazilmaz, var olan degere eklenir: aksi hâlde
      // yinelenen anahtar yuzunden terimlerden biri sessizce dusar.
      var sameField = g.OR.every(function (t) { return t.field === g.OR[0].field; });
      var orKey = sameField ? (OA_FIELD[g.OR[0].field] || 'title_and_abstract.search') : 'title_and_abstract.search';
      var orVals = (orKey === 'institutions.country_code')
        ? g.OR.map(function (t) { return t.text.toLowerCase(); })
        : g.OR.map(function (t) { return q(t); });
      var mevcut = -1;
      for (var fi = 0; fi < filters.length; fi++) {
        if (filters[fi].indexOf(orKey + ':') === 0) { mevcut = fi; break; }
      }
      if (orKey === 'institutions.country_code') {
        if (mevcut >= 0) filters[mevcut] += '|' + orVals.join('|');
        else filters.push(orKey + ':' + orVals.join('|'));
      } else if (mevcut >= 0) {
        filters[mevcut] += ' AND (' + orVals.join(' OR ') + ')';
      } else {
        filters.push(orKey + ':(' + orVals.join(' OR ') + ')');
      }
      clientFilters.push({
        mode: 'includeAny',
        field: sameField ? g.OR[0].field : 'all',
        texts: g.OR.map(function (t) { return t.text; })
      });
    }
    g.NOT.forEach(function (t) { clientFilters.push({ field: t.field, text: t.text, mode: 'exclude' }); });

    if (plan.yearFrom || plan.yearTo) {
      filters.push('publication_year:' + (plan.yearFrom || 1500) + '-' + (plan.yearTo || new Date().getFullYear()));
    }
    if (plan.oaOnly) filters.push('is_oa:true');
    if (plan.minCites) filters.push('cited_by_count:>' + (plan.minCites - 1));
    if (plan.languages && plan.languages.length === 1) filters.push('language:' + plan.languages[0]);
    if (plan.excludeParatext !== false) filters.push('type:!paratext');
    return { filter: filters.join(','), clientFilters: clientFilters };
  }

  /* ---- WoS / Scopus / EuropePMC alan haritalari ---- */
  /* Alan eslemesi, arayuzdeki etiketin anlamiyla birebir ortusmelidir.
     "keyword" alani basligi, ozu ve anahtar sozcukleri birlikte tarar
     (WoS'ta TS, Scopus'ta TITLE-ABS-KEY, Europe PMC'de varsayilan alan).
     Yalnizca yazarin verdigi anahtar sozcukleri aramak icin ayri bir
     alan bulunur: authorkeyword. */
  var WOS_FIELD = { all: 'ALL', title: 'TI', abstract: 'AB', keyword: 'TS', authorkeyword: 'AK', author: 'AU', source: 'SO', institution: 'OG', country: 'CU', doi: 'DO' };
  var SCO_FIELD = { all: 'ALL', title: 'TITLE', abstract: 'ABS', keyword: 'TITLE-ABS-KEY', authorkeyword: 'KEY', author: 'AUTHOR-NAME', source: 'SRCTITLE', institution: 'AFFIL', country: 'AFFILCOUNTRY', doi: 'DOI' };
  var EPMC_FIELD = { all: '', title: 'TITLE', abstract: 'ABSTRACT', keyword: '', authorkeyword: 'KW', author: 'AUTH', source: 'JOURNAL', institution: 'AFF', country: 'AFF', doi: 'DOI' };

  function buildFielded(plan, map, style) {
    var g = groupRows(plan.rows), parts = [];
    function unit(t) {
      var f = map[t.field];
      var v = q(t);
      if (style === 'wos') return (f || 'TS') + '=(' + v + ')';
      if (style === 'scopus') return (f || 'TITLE-ABS-KEY') + '(' + v + ')';
      return f ? f + ':' + v : v; // epmc
    }
    g.AND.forEach(function (t) { parts.push(unit(t)); });
    if (g.OR.length) parts.push('(' + g.OR.map(unit).join(' OR ') + ')');
    var base = parts.join(' AND ') || (style === 'wos' ? 'TS=(*)' : '*');
    if (g.NOT.length) {
      // NOT onceligi veri tabanlarina gore degistigi icin cekirdek sorgu parantezlenir
      base = '(' + base + ')';
      g.NOT.forEach(function (t) { base += ' NOT ' + unit(t); });
      base = '(' + base + ')';
    } else if (parts.length > 1) {
      base = '(' + base + ')';
    }

    if (style === 'wos') {
      if (plan.yearFrom || plan.yearTo) base += ' AND PY=' + (plan.yearFrom || 1900) + '-' + (plan.yearTo || new Date().getFullYear());
      if (plan.wosDocTypes && plan.wosDocTypes.length) base += ' AND DT=(' + plan.wosDocTypes.join(' OR ') + ')';
      if (plan.languages && plan.languages.length) base += ' AND LA=(' + plan.languages.map(langName).join(' OR ') + ')';
    } else if (style === 'scopus') {
      if (plan.yearFrom) base += ' AND PUBYEAR > ' + (plan.yearFrom - 1);
      if (plan.yearTo) base += ' AND PUBYEAR < ' + (plan.yearTo + 1);
      if (plan.scopusDocTypes && plan.scopusDocTypes.length) base += ' AND (' + plan.scopusDocTypes.map(function (d) { return 'DOCTYPE(' + d + ')'; }).join(' OR ') + ')';
      if (plan.oaOnly) base += ' AND OPENACCESS(1)';
    } else {
      if (plan.yearFrom || plan.yearTo) base += ' AND (PUB_YEAR:[' + (plan.yearFrom || 1900) + ' TO ' + (plan.yearTo || new Date().getFullYear()) + '])';
      if (plan.oaOnly) base += ' AND (OPEN_ACCESS:y)';
    }
    return base;
  }

  function langName(code) {
    var m = { tr: 'Turkish', en: 'English', de: 'German', fr: 'French', es: 'Spanish', ru: 'Russian', ar: 'Arabic', it: 'Italian', pt: 'Portuguese', zh: 'Chinese' };
    return m[code] || code;
  }

  /* ================= ISTEMCI TARAFI SUZGEC ================= */
  function fieldText(rec, field) {
    if (field === 'source') return rec.journal;
    if (field === 'title') return rec.title;
    if (field === 'abstract') return rec.abstract;
    if (field === 'author') return (rec.authors || []).map(function (a) { return a.name; }).join(' ');
    if (field === 'institution') return (rec.institutions || []).join(' ');
    if (field === 'country') return (rec.countries || []).join(' ');
    if (field === 'authorkeyword') return (rec.keywords || []).concat(rec.dbKeywords || []).join(' ');
    if (field === 'keyword') return [rec.title, rec.abstract, (rec.keywords || []).join(' '), (rec.dbKeywords || []).join(' ')].join(' ');
    return [rec.title, rec.abstract, (rec.keywords || []).join(' '), (rec.dbKeywords || []).join(' ')].join(' ');
  }

  function passClientFilters(rec, cfs) {
    if (!cfs || !cfs.length) return true;
    for (var i = 0; i < cfs.length; i++) {
      var c = cfs[i];
      if (c.mode === 'includeAny') {
        var hayA = U.normKey(fieldText(rec, c.field));
        var bulundu = false;
        for (var j = 0; j < c.texts.length; j++) {
          if (hayA.indexOf(U.normKey(c.texts[j])) >= 0) { bulundu = true; break; }
        }
        if (!bulundu) return false;
        continue;
      }
      var hay = '';
      if (c.field === 'source') hay = rec.journal;
      else if (c.field === 'title') hay = rec.title;
      else if (c.field === 'abstract') hay = rec.abstract;
      else if (c.field === 'author') hay = (rec.authors || []).map(function (a) { return a.name; }).join(' ');
      else if (c.field === 'institution') hay = (rec.institutions || []).join(' ');
      else if (c.field === 'country') hay = (rec.countries || []).join(' ');
      else if (c.field === 'authorkeyword') hay = (rec.keywords || []).concat(rec.dbKeywords || []).join(' ');
      else if (c.field === 'keyword') hay = [rec.title, rec.abstract, (rec.keywords || []).join(' '), (rec.dbKeywords || []).join(' ')].join(' ');
      else hay = [rec.title, rec.abstract, (rec.keywords || []).join(' ')].join(' ');
      var hit = U.normKey(hay).indexOf(U.normKey(c.text)) >= 0;
      if (c.mode === 'include' && !hit) return false;
      if (c.mode === 'exclude' && hit) return false;
    }
    return true;
  }

  /* ================= ADRES DIZESI COZUMLEME ================= */
  /* Ana kurum (universite, enstitu) alt birimden (bolum, fakulte, okul) once secilir:
     "School of Education, University of Glasgow" dizesinde dogru cevap universitedir. */
  /* Kurum secimi uc katmanlidir. Universite ve esdegerleri her zaman once
     gelir; "College of Nursing, King Saud University" dizesinde dogru cevap
     universitedir. Ikinci katman bagimsiz enstitu ve hastaneler, ucuncu katman
     ise baska aday bulunamadiginda kullanilan alt birimlerdir. */
  var KURUM_ANA = /(universit|universidad|universidade|universita|universiti|universitas|universiteit|univ\b|hochschule|politeknik|polytechnic)/i;
  var KURUM_ORTA = /(institut|instituto|academy|akademi|hospital|hastane|research cent(er|re)|national cent(er|re)|college\b)/i;
  var KURUM_ALT = /(school|faculty|facultad|fakult|department|departamento|bolum|laborator|centre|center|okul|program)/i;
  var TEMIZ = /\s*\(\s*[A-ZÇĞİÖŞÜ]{2,8}\s*\)\s*$/;

  function kurumAdiCikar(raw) {
    var parcalar = String(raw || '').split(/[,;]/).map(function (x) {
      return x.replace(/^\s*(the)\s+/i, '').replace(/\s*\d[\d\s-]*$/, '').replace(TEMIZ, '').trim();
    }).filter(function (x) { return x.length > 5 && x.length < 90; });
    var i;
    for (i = 0; i < parcalar.length; i++) if (KURUM_ANA.test(parcalar[i])) return parcalar[i];
    for (i = 0; i < parcalar.length; i++) if (KURUM_ORTA.test(parcalar[i])) return parcalar[i];
    for (i = 0; i < parcalar.length; i++) if (KURUM_ALT.test(parcalar[i])) return parcalar[i];
    return '';
  }

  var ULKE_ADI = U.ULKE_ADI;

  /* ABD eyalet kisaltmalari: adres cogu zaman ulke yerine eyaletle biter */
  var ABD_EYALET = {};
  ('alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|' +
    'indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|' +
    'montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|' +
    'oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|' +
    'west virginia|wisconsin|wyoming|district of columbia').split('|').forEach(function (x) { ABD_EYALET[x] = 1; });

  function ulkeKoduCikar(raw) {
    var parcalar = String(raw || '').split(/[,;]/).map(function (x) {
      return x.trim().toLowerCase().replace(/[.\d]+$/g, '').replace(/^the\s+/, '').replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    for (var i = parcalar.length - 1; i >= Math.max(0, parcalar.length - 4); i--) {
      var p = parcalar[i];
      if (ULKE_ADI[p]) return ULKE_ADI[p];
      if (ABD_EYALET[p]) return 'US';
      /* "Abha 61421 Saudi Arabia" gibi birlesik yazimlar icin son iki sozcuk */
      var sozcukler = p.split(' ');
      if (sozcukler.length > 1) {
        var son2 = sozcukler.slice(-2).join(' ');
        if (ULKE_ADI[son2]) return ULKE_ADI[son2];
        var son1 = sozcukler[sozcukler.length - 1];
        if (ULKE_ADI[son1]) return ULKE_ADI[son1];
      }
    }
    return '';
  }

  /* Adres dizesini kurum ve ulkeye ayirir. Butun kaynaklarda kullanilir:
     Europe PMC ve Crossref tam adres dizesi dondurur, bu dizeler oldugu gibi
     kurum adi sayilirsa her kayit ayri bir kurum uretir ve siralama parcalanir. */
  function adresCozumle(raw, kurumlar, ulkeler) {
    var k = kurumAdiCikar(raw);
    if (k) kurumlar.push(k);
    else if (String(raw || '').length && String(raw).length < 70) kurumlar.push(String(raw).trim());
    var u = ulkeKoduCikar(raw);
    if (u && ulkeler.indexOf(u) < 0) ulkeler.push(u);
    return k;
  }

  /* ================= YARDIMCI: OpenAlex ozet cozumu ================= */
  function invertedToText(inv) {
    if (!inv) return '';
    var arr = [];
    Object.keys(inv).forEach(function (w) {
      (inv[w] || []).forEach(function (pos) { arr[pos] = w; });
    });
    return arr.join(' ').replace(/\s+/g, ' ').trim();
  }

  /* ================= ADAPTORLER ================= */

  /* ---------- OpenAlex ---------- */
  var openalex = {
    id: 'openalex', label: 'OpenAlex', needsKey: true, keyLabel: 'OpenAlex API anahtarı (openalex.org/settings/api)',
    limiter: new U.Limiter(180),
    base: 'https://api.openalex.org/works',
    /* grants alani OpenAlex'ten kaldirildi; yerine funders ve awards geldi. */
    selectFields: 'id,doi,display_name,title,publication_year,publication_date,type,language,cited_by_count,' +
      'authorships,primary_location,biblio,keywords,topics,open_access,referenced_works,referenced_works_count,' +
      'abstract_inverted_index,funders,awards,ids',
    buildUrl: function (plan, cfg, cursor, page, noSelect) {
      var b = buildOpenAlex(plan);
      var p = [];
      if (b.filter) p.push('filter=' + encodeURIComponent(b.filter));
      p.push('per_page=' + Math.min(100, plan.pageSize || 100));
      if (page) p.push('page=' + page); else p.push('cursor=' + encodeURIComponent(cursor || '*'));
      var sort = plan.sort === 'citations' ? 'cited_by_count:desc' : (plan.sort === 'date' ? 'publication_date:desc' : '');
      if (sort) p.push('sort=' + sort);
      if (!noSelect) p.push('select=' + encodeURIComponent(this.selectFields));
      if (cfg.openalexKey) p.push('api_key=' + encodeURIComponent(cfg.openalexKey));
      if (cfg.mail) p.push('mailto=' + encodeURIComponent(cfg.mail));
      return this.base + '?' + p.join('&');
    },
    map: function (w) {
      var r = N.blank();
      r.source = 'OpenAlex';
      r.openalexId = String(w.id || '').split('/').pop();
      r.doi = w.doi || (w.ids && w.ids.doi) || '';
      r.title = w.display_name || w.title || '';
      r.abstract = invertedToText(w.abstract_inverted_index);
      r.year = w.publication_year || null;
      r.date = w.publication_date || '';
      r.typeRaw = w.type || '';
      r.type = N.mapType(w.type);
      r.language = w.language || '';
      r.citedBy = w.cited_by_count || 0;
      r.refCount = w.referenced_works_count || (w.referenced_works || []).length;
      r.references = (w.referenced_works || []).map(function (x) { return String(x).split('/').pop(); });
      (w.authorships || []).forEach(function (a, i) {
        var insts = (a.institutions || []).map(function (x) { return x.display_name; }).filter(Boolean);
        var ctys = (a.institutions || []).map(function (x) { return x.country_code; }).filter(Boolean);
        if (!ctys.length && a.countries) ctys = a.countries;
        /* OpenAlex kurumu eslestiremediginde ham adres dizesi kalir.
           Dizeden kurum adi ve ulke cikarilarak kapsam yukseltilir. */
        if (!insts.length && (a.raw_affiliation_strings || []).length) {
          (a.raw_affiliation_strings || []).forEach(function (raw) {
            var kurum = kurumAdiCikar(raw);
            if (kurum) insts.push(kurum);
            var ulke = ulkeKoduCikar(raw);
            if (ulke && ctys.indexOf(ulke) < 0) ctys.push(ulke);
          });
        }
        r.authors.push({
          name: (a.author && a.author.display_name) || a.raw_author_name || '',
          orcid: (a.author && a.author.orcid) ? String(a.author.orcid).split('/').pop() : '',
          id: (a.author && a.author.id) ? String(a.author.id).split('/').pop() : '',
          affil: insts.length ? insts : (a.raw_affiliation_strings || []),
          countries: ctys, position: i + 1,
          corresponding: !!a.is_corresponding
        });
        r.institutions = r.institutions.concat(insts);
        r.countries = r.countries.concat(ctys);
      });
      var loc = w.primary_location || {};
      var src = loc.source || {};
      r.journal = src.display_name || '';
      r.issn = src.issn_l || (src.issn && src.issn[0]) || '';
      r.publisher = src.host_organization_name || '';
      r.url = loc.landing_page_url || (r.doi ? 'https://doi.org/' + U.cleanDoi(r.doi) : '');
      var bib = w.biblio || {};
      r.volume = bib.volume || ''; r.issue = bib.issue || '';
      r.pages = [bib.first_page, bib.last_page].filter(Boolean).join('-');
      r.dbKeywords = (w.keywords || []).map(function (k) { return k.display_name || k.keyword; }).filter(Boolean);
      r.topics = (w.topics || []).map(function (t) { return t.display_name; }).filter(Boolean);
      r.categories = (w.topics || []).map(function (t) { return (t.field && t.field.display_name) || ''; }).filter(Boolean);
      r.funders = (w.funders || []).map(function (f) { return f.display_name || f.funder_display_name; }).filter(Boolean);
      if (!r.funders.length) {
        r.funders = (w.awards || []).map(function (a) { return (a.funder && a.funder.display_name) || a.funder_display_name; }).filter(Boolean);
      }
      if (!r.funders.length && w.grants) {  // eski anlik goruntuler icin geri uyumluluk
        r.funders = (w.grants || []).map(function (gr) { return gr.funder_display_name; }).filter(Boolean);
      }
      var oa = w.open_access || {};
      r.isOA = !!oa.is_oa; r.oaStatus = oa.oa_status || '';
      r.pmid = (w.ids && w.ids.pmid) ? String(w.ids.pmid).split('/').pop() : '';
      return N.finalize(r);
    },
    test: function (cfg) {
      var self = this;
      var url = this.base + '?per_page=1&select=' + encodeURIComponent(this.selectFields) +
        (cfg.openalexKey ? '&api_key=' + encodeURIComponent(cfg.openalexKey) : '');
      return U.httpJson(url, { source: 'OpenAlex', retries: 2 }).then(function (j) {
        return { ok: true, note: 'Çalışıyor · dizinde ' + (j.meta ? j.meta.count : '?') + ' kayıt' };
      }).catch(function (e) {
        if (/401|403/.test(String(e.message))) {
          throw new Error('Anahtar reddedildi. openalex.org/settings/api adresinden alınan anahtarı Ayarlar sekmesine girin.');
        }
        if (/400|Invalid query parameters/i.test(String(e.message))) {
          // alan listesi degismis olabilir; sade istekle yeniden dene
          return U.httpJson(self.base + '?per_page=1' + (cfg.openalexKey ? '&api_key=' + encodeURIComponent(cfg.openalexKey) : ''),
            { source: 'OpenAlex', retries: 1 }).then(function (j2) {
              return { ok: true, note: 'Çalışıyor · alan listesi güncellenmiş, tam kayıt biçimi kullanılacak' };
            });
        }
        throw e;
      });
    },
    search: function (plan, cfg, onBatch) {
      var self = this, cursor = '*', got = 0, total = null, usePage = false, page = 1, noSelect = false;
      var cf = buildOpenAlex(plan).clientFilters;
      function step() {
        if (U.State.aborted) return Promise.resolve({ count: got, total: total });
        if (got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        if (usePage && got >= 10000) { Log.warn('OpenAlex', 'Sayfa tabanlı sayfalama 10.000 kayıtta sınırlıdır'); return Promise.resolve({ count: got, total: total }); }
        var url = self.buildUrl(plan, cfg, cursor, usePage ? page : null, noSelect);
        return self.limiter.run(function () { return U.httpJson(url, { source: 'OpenAlex' }); }).then(function (j) {
          if (total === null && j.meta) { total = j.meta.count; Log.info('OpenAlex', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var results = j.results || [];
          if (!results.length) return { count: got, total: total };
          var recs = results.map(function (w) { return self.map(w); }).filter(function (r) { return passClientFilters(r, cf); });
          got += results.length;
          onBatch(recs, got, total);
          if (usePage) { page++; return step(); }
          cursor = j.meta && j.meta.next_cursor;
          if (!cursor) return { count: got, total: total };
          return step();
        }).catch(function (e) {
          // Alan adi degistiyse (ornegin kaldirilmis bir select alani) select'siz yeniden dene
          if (!noSelect && /Invalid query parameters|invalid.*select|400/i.test(String(e.message))) {
            noSelect = true;
            Log.warn('OpenAlex', 'Sunucu alan listesini reddetti, tam kayıt biçiminde yeniden deneniyor', String(e.message).slice(0, 200));
            return step();
          }
          // imlec desteklenmiyorsa sayfa tabanli sayfalamaya gec
          if (!usePage && got === 0 && /400|403|cursor/i.test(String(e.message))) {
            Log.warn('OpenAlex', 'İmleçli sayfalama başarısız, sayfa tabanlı sayfalamaya geçiliyor', e.message);
            usePage = true; page = 1;
            return step();
          }
          if (/401|403/.test(String(e.message))) {
            Log.error('OpenAlex', 'Yetkilendirme hatası. Şubat 2026\'dan bu yana API anahtarı zorunludur; Ayarlar sekmesinden anahtarınızı girin.', e.message);
          } else if (/400/.test(String(e.message))) {
            Log.error('OpenAlex', 'Sorgu reddedildi. Alan seçimlerinizi sadeleştirip yeniden deneyin (Dergi alanı OpenAlex tarafında istemci süzgeciyle uygulanır).', e.message);
          }
          throw e;
        });
      }
      return step();
    }
  };

  /* ---------- Crossref ---------- */
  var crossref = {
    id: 'crossref', label: 'Crossref', needsKey: false,
    limiter: new U.Limiter(400),
    base: 'https://api.crossref.org/works',
    buildUrl: function (plan, cfg, cursor) {
      var g = groupRows(plan.rows), p = [], filters = [];
      var bib = [], title = [], author = [], container = [];
      g.AND.concat(g.OR).forEach(function (t) {
        if (t.field === 'title') title.push(t.text);
        else if (t.field === 'author') author.push(t.text);
        else if (t.field === 'source') container.push(t.text);
        else bib.push(t.text);
      });
      if (bib.length) p.push('query.bibliographic=' + encodeURIComponent(bib.join(' ')));
      if (title.length) p.push('query.title=' + encodeURIComponent(title.join(' ')));
      if (author.length) p.push('query.author=' + encodeURIComponent(author.join(' ')));
      if (container.length) p.push('query.container-title=' + encodeURIComponent(container.join(' ')));
      if (plan.yearFrom) filters.push('from-pub-date:' + plan.yearFrom + '-01-01');
      if (plan.yearTo) filters.push('until-pub-date:' + plan.yearTo + '-12-31');
      if (plan.crossrefTypes && plan.crossrefTypes.length) plan.crossrefTypes.forEach(function (t) { filters.push('type:' + t); });
      if (filters.length) p.push('filter=' + encodeURIComponent(filters.join(',')));
      p.push('rows=' + Math.min(100, plan.pageSize || 100));
      p.push('cursor=' + encodeURIComponent(cursor || '*'));
      /* Crossref select parametresi dar bir alan listesini kabul eder ve listede
         bulunmayan tek bir ad butun istegi reddettirir. Tam kayit istemek daha guvenlidir. */
      if (cfg.mail) p.push('mailto=' + encodeURIComponent(cfg.mail));
      return this.base + '?' + p.join('&');
    },
    map: function (w) {
      var r = N.blank();
      r.source = 'Crossref';
      r.doi = w.DOI || '';
      r.title = (w.title && w.title[0]) || '';
      r.abstract = String(w.abstract || '').replace(/<[^>]+>/g, ' ');
      var iss = (w.issued && w.issued['date-parts'] && w.issued['date-parts'][0]) || [];
      r.year = iss[0] || null;
      r.date = iss.join('-');
      r.typeRaw = w.type || ''; r.type = N.mapType(w.type);
      r.language = w.language || '';
      r.journal = (w['container-title'] && w['container-title'][0]) || '';
      r.issn = (w.ISSN && w.ISSN[0]) || '';
      r.publisher = w.publisher || '';
      r.volume = w.volume || ''; r.issue = w.issue || ''; r.pages = w.page || '';
      r.citedBy = w['is-referenced-by-count'] || 0;
      r.refCount = w['references-count'] || 0;
      r.categories = w.subject || [];
      r.url = w.URL || '';
      r.funders = (w.funder || []).map(function (f) { return f.name; }).filter(Boolean);
      /* Crossref kaynakca listesi: hem referans kimligi hem yayin yili tasir,
         bu sayede RPYS icin ek istek gerekmez. */
      var refs = w.reference || [];
      if (refs.length) {
        r.references = refs.map(function (x) {
          return U.cleanDoi(x.DOI) || ('cr:' + (x.key || x['article-title'] || x.unstructured || '').slice(0, 80));
        }).filter(Boolean);
        r.refYears = refs.map(function (x) { return Number(x.year) || null; }).filter(function (y) { return y > 1400; });
        r.refCount = r.refCount || refs.length;
      }
      (w.author || []).forEach(function (a, i) {
        var ham = (a.affiliation || []).map(function (x) { return x.name; }).filter(Boolean);
        var aKurum = [], aUlke = [];
        ham.forEach(function (x) { adresCozumle(x, aKurum, aUlke); });
        r.authors.push({
          name: [a.given, a.family].filter(Boolean).join(' ') || a.name || '',
          orcid: a.ORCID ? String(a.ORCID).split('/').pop() : '', id: '',
          affil: aKurum, countries: aUlke, position: i + 1, corresponding: false
        });
        r.institutions = r.institutions.concat(aKurum);
        r.countries = r.countries.concat(aUlke);
      });
      return N.finalize(r);
    },
    test: function () {
      return U.httpJson(this.base + '?rows=1', { source: 'Crossref', retries: 2 })
        .then(function (j) { return { ok: true, note: 'Crossref yanıt veriyor (' + (j.message ? j.message['total-results'] : '?') + ' kayıt)' }; });
    },
    search: function (plan, cfg, onBatch) {
      var self = this, cursor = '*', got = 0, total = null;
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        var url = self.buildUrl(plan, cfg, cursor);
        return self.limiter.run(function () { return U.httpJson(url, { source: 'Crossref' }); }).then(function (j) {
          var m = j.message || {};
          if (total === null) { total = m['total-results']; Log.info('Crossref', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var items = m.items || [];
          if (!items.length) return { count: got, total: total };
          got += items.length;
          onBatch(items.map(function (w) { return self.map(w); }), got, total);
          cursor = m['next-cursor'];
          if (!cursor) return { count: got, total: total };
          return step();
        });
      }
      return step();
    }
  };

  /* ---------- Semantic Scholar ---------- */
  var s2 = {
    id: 's2', label: 'Semantic Scholar', needsKey: false, keyLabel: 'S2 API anahtarı (isteğe bağlı)',
    limiter: new U.Limiter(1200),
    base: 'https://api.semanticscholar.org/graph/v1/paper/search/bulk',
    fields: 'title,abstract,year,publicationDate,venue,publicationVenue,externalIds,authors.name,authors.authorId,citationCount,referenceCount,fieldsOfStudy,publicationTypes,openAccessPdf,journal',
    buildUrl: function (plan, cfg, token) {
      var g = groupRows(plan.rows), parts = [];
      g.AND.forEach(function (t) { parts.push(q(t)); });
      if (g.OR.length) parts.push('(' + g.OR.map(q).join(' | ') + ')');
      g.NOT.forEach(function (t) { parts.push('-' + q(t)); });
      var p = ['query=' + encodeURIComponent(parts.join(' + ') || '*'), 'fields=' + encodeURIComponent(this.fields)];
      if (plan.yearFrom || plan.yearTo) p.push('year=' + (plan.yearFrom || 1900) + '-' + (plan.yearTo || new Date().getFullYear()));
      if (plan.minCites) p.push('minCitationCount=' + plan.minCites);
      if (plan.oaOnly) p.push('openAccessPdf');
      if (token) p.push('token=' + encodeURIComponent(token));
      return this.base + '?' + p.join('&');
    },
    map: function (w) {
      var r = N.blank();
      r.source = 'Semantic Scholar';
      r.doi = (w.externalIds && w.externalIds.DOI) || '';
      r.pmid = (w.externalIds && w.externalIds.PubMed) || '';
      r.title = w.title || '';
      r.abstract = w.abstract || '';
      r.year = w.year || null; r.date = w.publicationDate || '';
      r.typeRaw = (w.publicationTypes || [])[0] || '';
      r.type = N.mapType(r.typeRaw);
      r.journal = (w.publicationVenue && w.publicationVenue.name) || w.venue || (w.journal && w.journal.name) || '';
      r.issn = (w.publicationVenue && w.publicationVenue.issn) || '';
      r.volume = (w.journal && w.journal.volume) || '';
      r.pages = (w.journal && w.journal.pages) || '';
      r.citedBy = w.citationCount || 0;
      r.refCount = w.referenceCount || 0;
      r.categories = w.fieldsOfStudy || [];
      r.isOA = !!w.openAccessPdf;
      r.url = (w.openAccessPdf && w.openAccessPdf.url) || (r.doi ? 'https://doi.org/' + r.doi : '');
      (w.authors || []).forEach(function (a, i) {
        r.authors.push({ name: a.name || '', orcid: '', id: a.authorId || '', affil: [], countries: [], position: i + 1, corresponding: false });
      });
      return N.finalize(r);
    },
    tune: function (cfg) {
      // Anahtarsiz kullanimda butun anonim kullanicilar tek havuzu paylasir;
      // bu yuzden istekler arasi araligi belirgin bicimde acmak gerekir.
      this.limiter.min = cfg.s2Key ? 1100 : 5000;
    },
    test: function (cfg) {
      this.tune(cfg);
      var h = cfg.s2Key ? { 'x-api-key': cfg.s2Key } : {};
      return U.httpJson('https://api.semanticscholar.org/graph/v1/paper/search?query=test&limit=1', { source: 'S2', headers: h, retries: 3 })
        .then(function () { return { ok: true, note: cfg.s2Key ? 'Anahtarlı erişim çalışıyor' : 'Anahtarsız havuz üzerinden yanıt alındı' }; })
        .catch(function (e) {
          if (e.status === 429) {
            var w = new Error('Anahtarsız ortak havuz şu an dolu (429). Bu bir yapılandırma hatası değildir. ' +
              'Tarama yine de denenebilir fakat yavaş ve kesintili olur. Kalıcı çözüm: semanticscholar.org/product/api adresinden ücretsiz anahtar alın.');
            w.rateLimited = true;
            throw w;
          }
          throw e;
        });
    },
    search: function (plan, cfg, onBatch) {
      var self = this, token = null, got = 0, total = null, first = true;
      self.tune(cfg);
      if (!cfg.s2Key) Log.warn('S2', 'Anahtar girilmediği için ortak havuz kullanılıyor. İstekler beş saniye arayla gönderilecek ve 429 hatası sık görülebilir.');
      var h = cfg.s2Key ? { 'x-api-key': cfg.s2Key } : {};
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        if (!first && !token) return Promise.resolve({ count: got, total: total });
        first = false;
        var url = self.buildUrl(plan, cfg, token);
        return self.limiter.run(function () { return U.httpJson(url, { source: 'S2', headers: h }); }).then(function (j) {
          if (total === null) { total = j.total || 0; Log.info('S2', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var data = j.data || [];
          if (!data.length) return { count: got, total: total };
          got += data.length;
          onBatch(data.map(function (w) { return self.map(w); }), got, total);
          token = j.token || null;
          return step();
        });
      }
      return step();
    }
  };

  /* ---------- Europe PMC ---------- */
  var epmc = {
    id: 'epmc', label: 'Europe PMC', needsKey: false,
    limiter: new U.Limiter(300),
    base: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
    buildUrl: function (plan, cfg, cursor) {
      var query = buildFielded(plan, EPMC_FIELD, 'epmc');
      var p = ['query=' + encodeURIComponent(query), 'format=json', 'resultType=core',
      'pageSize=' + Math.min(100, plan.pageSize || 100), 'cursorMark=' + encodeURIComponent(cursor || '*')];
      return this.base + '?' + p.join('&');
    },
    map: function (w) {
      var r = N.blank();
      r.source = 'Europe PMC';
      r.doi = w.doi || '';
      r.pmid = w.pmid || '';
      r.title = w.title || '';
      r.abstract = w.abstractText || '';
      r.year = w.pubYear ? Number(w.pubYear) : null;
      r.date = w.firstPublicationDate || '';
      var pts = [].concat((w.pubTypeList && w.pubTypeList.pubType) || []);
      var chosen = '';
      for (var pi = 0; pi < pts.length; pi++) {
        if (N.mapType(pts[pi]) !== 'Diğer') { chosen = pts[pi]; break; }
      }
      r.typeRaw = chosen || pts[0] || '';
      r.type = N.mapType(r.typeRaw);
      r.language = w.language || '';
      var ji = (w.journalInfo && w.journalInfo.journal) || {};
      r.journal = ji.title || w.journalTitle || '';
      r.issn = ji.issn || '';
      r.volume = (w.journalInfo && w.journalInfo.volume) || '';
      r.issue = (w.journalInfo && w.journalInfo.issue) || '';
      r.pages = w.pageInfo || '';
      r.citedBy = w.citedByCount || 0;
      r.isOA = w.isOpenAccess === 'Y';
      r.url = r.doi ? 'https://doi.org/' + r.doi : '';
      var kws = (w.keywordList && w.keywordList.keyword) || [];
      r.keywords = [].concat(kws);
      var auths = (w.authorList && w.authorList.author) || [];
      [].concat(auths).forEach(function (a, i) {
        var aff = a.authorAffiliationDetailsList && a.authorAffiliationDetailsList.authorAffiliation
          ? [].concat(a.authorAffiliationDetailsList.authorAffiliation).map(function (x) { return x.affiliation; })
          : (a.affiliation ? [a.affiliation] : []);
        var aKurum = [], aUlke = [];
        aff.forEach(function (x) { adresCozumle(x, aKurum, aUlke); });
        r.authors.push({
          name: a.fullName || [a.firstName, a.lastName].filter(Boolean).join(' '),
          orcid: (a.authorId && a.authorId.type === 'ORCID') ? a.authorId.value : '', id: '',
          affil: aKurum, countries: aUlke, position: i + 1, corresponding: false
        });
        r.institutions = r.institutions.concat(aKurum);
        r.countries = r.countries.concat(aUlke);
      });
      var grants = (w.grantsList && w.grantsList.grant) || [];
      r.funders = [].concat(grants).map(function (g2) { return g2.agency; }).filter(Boolean);
      return N.finalize(r);
    },
    test: function () {
      return U.httpJson(this.base + '?query=test&format=json&pageSize=1', { source: 'EuropePMC', retries: 1 })
        .then(function (j) { return { ok: true, note: 'Europe PMC yanıt veriyor (' + (j.hitCount || 0) + ' kayıt)' }; });
    },
    search: function (plan, cfg, onBatch) {
      var self = this, cursor = '*', got = 0, total = null, prev = null;
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        var url = self.buildUrl(plan, cfg, cursor);
        return self.limiter.run(function () { return U.httpJson(url, { source: 'EuropePMC' }); }).then(function (j) {
          if (total === null) { total = j.hitCount || 0; Log.info('EuropePMC', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var items = (j.resultList && j.resultList.result) || [];
          if (!items.length) return { count: got, total: total };
          got += items.length;
          onBatch(items.map(function (w) { return self.map(w); }), got, total);
          prev = cursor; cursor = j.nextCursorMark;
          if (!cursor || cursor === prev) return { count: got, total: total };
          return step();
        });
      }
      return step();
    }
  };

  /* ---------- Web of Science (Starter + Expanded) ---------- */
  var wos = {
    id: 'wos', label: 'Web of Science (API)', needsKey: true, keyLabel: 'Clarivate WoS API anahtarı',
    limiter: new U.Limiter(1100),
    starterBase: 'https://api.clarivate.com/apis/wos-starter/v1/documents',
    expandedBase: 'https://wos-api.clarivate.com/api/wos',
    buildQuery: function (plan) { return buildFielded(plan, WOS_FIELD, 'wos'); },

    mapStarter: function (h) {
      var r = N.blank();
      r.source = 'Web of Science';
      r.uid = h.uid || '';
      var ids = h.identifiers || {};
      r.doi = ids.doi || '';
      r.pmid = ids.pmid || '';
      r.issn = ids.issn || ids.eissn || '';
      r.title = h.title || '';
      r.typeRaw = [].concat(h.types || [])[0] || '';
      r.type = N.mapType(r.typeRaw);
      var s = h.source || {};
      r.journal = s.sourceTitle || '';
      r.year = s.publishYear || null;
      r.date = [s.publishYear, s.publishMonth].filter(Boolean).join('-');
      r.volume = s.volume || ''; r.issue = s.issue || '';
      r.pages = (s.pages && s.pages.range) || '';
      var names = h.names || {};
      [].concat(names.authors || []).forEach(function (a, i) {
        r.authors.push({ name: a.displayName || a.wosStandard || '', orcid: a.orcid || '', id: a.researcherId || '', affil: [].concat(a.affiliations || []).map(function (x) { return x.organization || x; }).filter(Boolean), countries: [], position: i + 1, corresponding: false });
      });
      r.authors.forEach(function (a) { r.institutions = r.institutions.concat(a.affil); });
      var kw = h.keywords || {};
      r.keywords = [].concat(kw.authorKeywords || []);
      r.dbKeywords = [].concat(kw.keywordsPlus || []);
      r.categories = [].concat((h.citationTopics && h.citationTopics.macro) || []).map(function (t) { return t.display || t; });
      var cits = [].concat(h.citations || []);
      cits.forEach(function (c) { if (c.db === 'WOS' || !r.citedBy) r.citedBy = c.count || 0; });
      r.url = (h.links && (h.links.record || h.links.references)) || '';
      return N.finalize(r);
    },

    mapExpanded: function (rec) {
      var r = N.blank();
      r.source = 'Web of Science';
      r.uid = rec.UID || '';
      var stat = (rec.static_data || {}), summ = stat.summary || {}, fullrec = stat.fullrecord_metadata || {};
      var dyn = (rec.dynamic_data || {}), cr = (dyn.citation_related || {}), tc = (cr.tc_list && cr.tc_list.silo_tc) || {};
      r.citedBy = Number([].concat(tc)[0] && [].concat(tc)[0].local_count) || 0;
      var titles = [].concat((summ.titles && summ.titles.title) || []);
      titles.forEach(function (t) {
        if (t.type === 'item') r.title = t.content || t;
        if (t.type === 'source') r.journal = t.content || t;
      });
      var pub = summ.pub_info || {};
      r.year = Number(pub.pubyear) || null;
      r.date = pub.sortdate || '';
      r.volume = pub.vol || ''; r.issue = pub.issue || '';
      r.pages = (pub.page && (pub.page.content || [pub.page.begin, pub.page.end].filter(Boolean).join('-'))) || '';
      var dt = [].concat((summ.doctypes && summ.doctypes.doctype) || []);
      r.typeRaw = dt[0] || ''; r.type = N.mapType(r.typeRaw);
      r.language = [].concat((fullrec.languages && fullrec.languages.language) || []).map(function (l) { return l.content || l; })[0] || '';
      r.refCount = Number(fullrec.refs && fullrec.refs.count) || 0;
      var ids = [].concat((dyn.cluster_related && dyn.cluster_related.identifiers && dyn.cluster_related.identifiers.identifier) || []);
      ids.forEach(function (idn) {
        if (idn.type === 'doi' || idn.type === 'xref_doi') r.doi = r.doi || idn.value;
        if (idn.type === 'issn') r.issn = r.issn || idn.value;
        if (idn.type === 'pmid') r.pmid = r.pmid || String(idn.value).replace('MEDLINE:', '');
      });
      var names = [].concat((summ.names && summ.names.name) || []);
      names.forEach(function (n, i) {
        if (n.role && n.role !== 'author') return;
        r.authors.push({ name: n.display_name || n.full_name || n.wos_standard || '', orcid: n.orcid_id || '', id: n.r_id || '', affil: [], countries: [], position: i + 1, corresponding: n.reprint === 'Y' });
      });
      var addrs = [].concat((fullrec.addresses && fullrec.addresses.address_name) || []);
      addrs.forEach(function (a) {
        var sp = a.address_spec || {};
        var org = [].concat((sp.organizations && sp.organizations.organization) || []).map(function (o) { return o.content || o; });
        if (org.length) r.institutions = r.institutions.concat(org);
        if (sp.country) r.countries.push(String(sp.country));
      });
      var kwl = [].concat((fullrec.keywords && fullrec.keywords.keyword) || []);
      r.keywords = kwl.map(function (k) { return k.content || k; });
      var kwp = [].concat((stat.item && stat.item.keywords_plus && stat.item.keywords_plus.keyword) || []);
      r.dbKeywords = kwp.map(function (k) { return k.content || k; });
      var cats = [].concat((fullrec.category_info && fullrec.category_info.subjects && fullrec.category_info.subjects.subject) || []);
      r.categories = cats.map(function (c) { return c.content || c; });
      var abs = [].concat((fullrec.abstracts && fullrec.abstracts.abstract) || []);
      if (abs.length) {
        var p = abs[0].abstract_text && abs[0].abstract_text.p;
        r.abstract = [].concat(p || []).map(function (x) { return x.content || x; }).join(' ');
      }
      return N.finalize(r);
    },

    test: function (cfg) {
      if (!cfg.wosKey) return Promise.reject(new Error('WoS API anahtarı girilmedi'));
      var url = this.starterBase + '?q=' + encodeURIComponent('TS=(bibliometric)') + '&db=WOS&limit=1&page=1';
      return U.httpJson(url, { source: 'WoS', headers: { 'X-ApiKey': cfg.wosKey }, retries: 1 })
        .then(function (j) { return { ok: true, note: 'Starter API çalışıyor (' + ((j.metadata && j.metadata.total) || 0) + ' kayıt)' }; });
    },

    search: function (plan, cfg, onBatch) {
      var self = this;
      var query = this.buildQuery(plan);
      Log.info('WoS', 'Sorgu: ' + query);
      if (!cfg.wosKey) return Promise.reject(new Error('WoS API anahtarı girilmedi'));
      if (cfg.wosMode === 'expanded') return this.searchExpanded(plan, cfg, onBatch, query);
      var page = 1, got = 0, total = null, limit = 50;
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        var url = self.starterBase + '?q=' + encodeURIComponent(query) + '&db=' + (cfg.wosDb || 'WOS') +
          '&limit=' + limit + '&page=' + page + (plan.sort === 'citations' ? '&sortField=TC+D' : (plan.sort === 'date' ? '&sortField=PY+D' : ''));
        return self.limiter.run(function () { return U.httpJson(url, { source: 'WoS', headers: { 'X-ApiKey': cfg.wosKey } }); }).then(function (j) {
          if (total === null) { total = (j.metadata && j.metadata.total) || 0; Log.info('WoS', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var hits = j.hits || [];
          if (!hits.length) return { count: got, total: total };
          got += hits.length;
          onBatch(hits.map(function (h) { return self.mapStarter(h); }), got, total);
          page++;
          if (got >= total) return { count: got, total: total };
          return step();
        });
      }
      return step();
    },

    searchExpanded: function (plan, cfg, onBatch, query) {
      var self = this, first = 1, got = 0, total = null, count = 100, qid = null;
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        var url = self.expandedBase + '?databaseId=' + (cfg.wosDb || 'WOS') + '&usrQuery=' + encodeURIComponent(query) +
          '&count=' + count + '&firstRecord=' + first;
        return self.limiter.run(function () { return U.httpJson(url, { source: 'WoS-Expanded', headers: { 'X-ApiKey': cfg.wosKey } }); }).then(function (j) {
          var d = j.Data || j.data || {};
          var recsWrap = d.Records || d.records || {};
          var recs = (recsWrap.records && recsWrap.records.REC) || (recsWrap.REC) || [];
          recs = [].concat(recs);
          if (total === null) { total = (j.QueryResult && j.QueryResult.RecordsFound) || recs.length; Log.info('WoS-Expanded', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          if (!recs.length) return { count: got, total: total };
          got += recs.length;
          onBatch(recs.map(function (rr) { return self.mapExpanded(rr); }), got, total);
          first += count;
          if (got >= total) return { count: got, total: total };
          return step();
        });
      }
      return step();
    }
  };

  /* ---------- Scopus ---------- */
  var scopus = {
    id: 'scopus', label: 'Scopus (API)', needsKey: true, keyLabel: 'Elsevier Scopus API anahtarı',
    limiter: new U.Limiter(600),
    base: 'https://api.elsevier.com/content/search/scopus',
    buildQuery: function (plan) { return buildFielded(plan, SCO_FIELD, 'scopus'); },
    map: function (e) {
      var r = N.blank();
      r.source = 'Scopus';
      r.eid = e.eid || '';
      r.doi = e['prism:doi'] || '';
      r.pmid = e.pubmed_id || '';
      r.title = e['dc:title'] || '';
      r.abstract = e['dc:description'] || '';
      var cd = e['prism:coverDate'] || '';
      r.date = cd; r.year = cd ? Number(cd.slice(0, 4)) : null;
      r.typeRaw = e.subtypeDescription || e.subtype || '';
      r.type = N.mapType(r.typeRaw);
      r.journal = e['prism:publicationName'] || '';
      r.issn = e['prism:issn'] || e['prism:eIssn'] || '';
      r.volume = e['prism:volume'] || ''; r.issue = e['prism:issueIdentifier'] || '';
      r.pages = e['prism:pageRange'] || '';
      r.citedBy = Number(e['citedby-count']) || 0;
      r.isOA = String(e.openaccess) === '1' || e.openaccessFlag === true;
      r.url = r.doi ? 'https://doi.org/' + r.doi : ((e.link || []).filter(function (l) { return l['@ref'] === 'scopus'; })[0] || {})['@href'] || '';
      if (e.authkeywords) r.keywords = String(e.authkeywords).split('|').map(function (s) { return s.trim(); }).filter(Boolean);
      var auth = [].concat(e.author || []);
      if (auth.length) {
        auth.forEach(function (a, i) {
          r.authors.push({ name: a.authname || [a.given_name, a.surname].filter(Boolean).join(' '), orcid: a.orcid || '', id: a.authid || '', affil: [], countries: [], position: i + 1, corresponding: false });
        });
      } else if (e['dc:creator']) {
        r.authors.push({ name: e['dc:creator'], orcid: '', id: '', affil: [], countries: [], position: 1, corresponding: false });
      }
      [].concat(e.affiliation || []).forEach(function (af) {
        if (af.affilname) r.institutions.push(af.affilname);
        if (af['affiliation-country']) r.countries.push(af['affiliation-country']);
      });
      return N.finalize(r);
    },
    headers: function (cfg) {
      var h = { 'X-ELS-APIKey': cfg.scopusKey, 'Accept': 'application/json' };
      if (cfg.scopusToken) h['X-ELS-Insttoken'] = cfg.scopusToken;
      return h;
    },
    test: function (cfg) {
      if (!cfg.scopusKey) return Promise.reject(new Error('Scopus API anahtarı girilmedi'));
      var url = this.base + '?query=' + encodeURIComponent('TITLE-ABS-KEY(bibliometric)') + '&count=1';
      return U.httpJson(url, { source: 'Scopus', headers: this.headers(cfg), retries: 1 }).then(function (j) {
        var sr = j['search-results'] || {};
        return { ok: true, note: 'Scopus çalışıyor (' + (sr['opensearch:totalResults'] || 0) + ' kayıt)' };
      });
    },
    search: function (plan, cfg, onBatch) {
      var self = this;
      if (!cfg.scopusKey) return Promise.reject(new Error('Scopus API anahtarı girilmedi'));
      var view = cfg.scopusView || 'STANDARD';
      var count = view === 'COMPLETE' ? 25 : 200;
      var start = 0, got = 0, total = null;
      var query = this.buildQuery(plan);
      Log.info('Scopus', 'Sorgu: ' + query);
      function step() {
        if (U.State.aborted || got >= plan.maxRecords) return Promise.resolve({ count: got, total: total });
        if (start >= (view === 'COMPLETE' ? 2000 : 5000)) { Log.warn('Scopus', 'Scopus sayfalama sınırına ulaşıldı (' + start + ')'); return Promise.resolve({ count: got, total: total }); }
        var url = self.base + '?query=' + encodeURIComponent(query) + '&count=' + count + '&start=' + start + '&view=' + view +
          (plan.sort === 'citations' ? '&sort=-citedby-count' : (plan.sort === 'date' ? '&sort=-coverDate' : ''));
        return self.limiter.run(function () { return U.httpJson(url, { source: 'Scopus', headers: self.headers(cfg) }); }).then(function (j) {
          var sr = j['search-results'] || {};
          if (total === null) { total = Number(sr['opensearch:totalResults']) || 0; Log.info('Scopus', 'Sorgu ' + total + ' kayıt döndürüyor'); }
          var entries = [].concat(sr.entry || []).filter(function (e) { return !e.error; });
          if (!entries.length) return { count: got, total: total };
          got += entries.length;
          onBatch(entries.map(function (e) { return self.map(e); }), got, total);
          start += count;
          if (got >= total) return { count: got, total: total };
          return step();
        });
      }
      return step();
    }
  };

  /* ---------- Referans yillarini cozumleme (RPYS icin) ---------- */
  function resolveReferenceYears(records, cfg, onProgress) {
    /* Referanslar iki bicimde gelir: OpenAlex calisma kimligi (W123...) ve
       Crossref kaynakcasindan gelen DOI. Ikisi de cozumlenir, aksi hâlde
       en cok anilan kaynaklar tablosu "üstverisi çözümlenemedi" ile dolar. */
    var ids = Object.create(null), dois = Object.create(null);
    records.forEach(function (r) {
      (r.references || []).forEach(function (x) {
        if (/^W\d+$/.test(x)) ids[x] = (ids[x] || 0) + 1;
        else if (/^10\.\d{4,9}\//.test(x)) dois[x] = (dois[x] || 0) + 1;
      });
    });
    var list = Object.keys(ids);
    if (!list.length) return Promise.resolve({ map: {}, resolved: 0 });
    /* Ust sinira takilinirsa rastgele degil, derlem icinde en cok anilan
       referanslar once cozulur: RPYS tepe yillarini belirleyen bunlardir. */
    var cap = cfg.refYearCap || 25000;
    if (list.length > cap) {
      list.sort(function (a, b) { return ids[b] - ids[a]; });
      Log.warn('RPYS', 'Referans sayısı ' + list.length + '; en çok anılan ' + cap + ' tanesi çözülecek');
      list = list.slice(0, cap);
    }
    var doiList = Object.keys(dois);
    if (doiList.length > cap) {
      doiList.sort(function (a, b) { return dois[b] - dois[a]; });
      doiList = doiList.slice(0, cap);
    }
    var map = {}, done = 0;
    var toplamHedef = list.length + doiList.length;
    var isler = U.chunk(list, 90).map(function (b) { return { tur: 'id', b: b }; })
      .concat(U.chunk(doiList, 45).map(function (b) { return { tur: 'doi', b: b }; }));

    return isler.reduce(function (p, is) {
      return p.then(function () {
        if (U.State.aborted) return;
        var filtre = is.tur === 'id' ? ('ids.openalex:' + is.b.join('|')) : ('doi:' + is.b.join('|'));
        var url = 'https://api.openalex.org/works?filter=' + encodeURIComponent(filtre) +
          '&per_page=100&select=id,publication_year,display_name,doi' + (cfg.openalexKey ? '&api_key=' + encodeURIComponent(cfg.openalexKey) : '');
        return openalex.limiter.run(function () { return U.httpJson(url, { source: 'RPYS', retries: 2 }); }).then(function (j) {
          (j.results || []).forEach(function (w) {
            var kayit = { year: w.publication_year, title: w.display_name, doi: U.cleanDoi(w.doi) };
            map[String(w.id).split('/').pop()] = kayit;
            if (kayit.doi) map[kayit.doi] = kayit;
          });
          done += is.b.length;
          if (onProgress) onProgress(done, toplamHedef);
        }).catch(function (e) { Log.warn('RPYS', 'Referans yılı çözümlenemedi', e.message); });
      });
    }, Promise.resolve()).then(function () {
      records.forEach(function (r) {
        var yeni = (r.references || []).map(function (x) { return map[x] && map[x].year; }).filter(Boolean);
        /* Crossref kaynakcasindan gelen yillar zaten varsa korunur */
        if (yeni.length > (r.refYears || []).length) r.refYears = yeni;
      });
      return { map: map, resolved: Object.keys(map).length };
    });
  }

  /* ================= ZENGINLESTIRME =================
     Crossref, Semantic Scholar ve Europe PMC kayitlarinda adres, ulke,
     anahtar sozcuk ve kaynakca alanlari cogunlukla bostur. OpenAlex ayni
     kayitlari DOI uzerinden tam ustveriyle dondurur. Bu asama derlemdeki
     her kaydi DOI ile toplu olarak OpenAlex'e sorar ve eksik alanlari
     doldurur. Var olan degerler ezilmez, yalnizca bosluklar kapatilir. */
  function enrichFromOpenAlex(records, cfg, onProgress) {
    var hedef = (records || []).filter(function (r) {
      if (!r.doi) return false;
      if (r.enriched) return false;
      var eksik = !(r.countries || []).length || !(r.institutions || []).length ||
        !(r.dbKeywords || []).length || !(r.references || []).length ||
        !(r.abstract || '').length || !(r.authors || []).length ||
        (r.authors || []).some(function (a) { return !(a.affil || []).length; });
      return eksik;
    });
    if (!hedef.length) return Promise.resolve({ istenen: 0, doldurulan: 0, alanlar: {} });

    var byDoi = Object.create(null);
    hedef.forEach(function (r) { (byDoi[r.doi] = byDoi[r.doi] || []).push(r); });
    var doiList = Object.keys(byDoi);
    var batches = U.chunk(doiList, 50);
    var doldurulan = 0, done = 0;
    var alanlar = { ulke: 0, kurum: 0, anahtarSozcuk: 0, referans: 0, oz: 0, yazar: 0, orcid: 0 };

    Log.info('zenginleştirme', doiList.length + ' kayıt OpenAlex üzerinden tamamlanacak (' + batches.length + ' toplu istek)');

    return batches.reduce(function (chain, b) {
      return chain.then(function () {
        if (U.State.aborted) return;
        var url = openalex.base + '?filter=' + encodeURIComponent('doi:' + b.join('|')) +
          '&per_page=50&select=' + encodeURIComponent(openalex.selectFields) +
          (cfg.openalexKey ? '&api_key=' + encodeURIComponent(cfg.openalexKey) : '') +
          (cfg.mail ? '&mailto=' + encodeURIComponent(cfg.mail) : '');
        return openalex.limiter.run(function () { return U.httpJson(url, { source: 'zenginleştirme', retries: 3 }); })
          .then(function (j) {
            (j.results || []).forEach(function (w) {
              var oa = openalex.map(w);
              var hedefler = byDoi[oa.doi] || [];
              hedefler.forEach(function (r) {
                var oncesi = {
                  u: (r.countries || []).length, k: (r.institutions || []).length,
                  a: (r.dbKeywords || []).length, rf: (r.references || []).length,
                  o: (r.abstract || '').length, y: (r.authors || []).length,
                  orc: (r.authors || []).filter(function (x) { return x.orcid; }).length
                };
                /* Yazar listesi degistirme olcutleri:
                   1) mevcut liste bos,
                   2) OpenAlex daha cok yazar tasiyor,
                   3) mevcut listede adresler yok fakat OpenAlex'te var,
                   4) mevcut adlar agirlikli olarak bas harfli, OpenAlex'te tam ad var.
                   Dorduncu olcut Europe PMC gibi "Wang Y" bicimini kullanan kaynaklar
                   icin zorunludur; adres bilgisi tasidiklari icin aksi hâlde korunur
                   ve yazar cozunurlugu bozulur. Adresler ise mevcut listeden tasinir. */
                function basHarfliPay(list) {
                  if (!list || !list.length) return 1;
                  var bh = list.filter(function (x) { return U.isInitialKey(U.authorKey(x.name)); }).length;
                  return bh / list.length;
                }
                var mevcutAdresli = (r.authors || []).some(function (x) { return (x.affil || []).length; });
                var oaAdresli = (oa.authors || []).some(function (x) { return (x.affil || []).length; });
                var adKazanci = basHarfliPay(r.authors) - basHarfliPay(oa.authors);
                if (oa.authors.length && (!r.authors.length || oa.authors.length > r.authors.length ||
                  (oaAdresli && !mevcutAdresli) || adKazanci > 0.3)) {
                  var eskiAdresler = r.authors || [];
                  var yeni = oa.authors;
                  if (!oaAdresli && mevcutAdresli && yeni.length === eskiAdresler.length) {
                    yeni.forEach(function (x, xi) {
                      if (!(x.affil || []).length) { x.affil = eskiAdresler[xi].affil || []; x.countries = eskiAdresler[xi].countries || []; }
                    });
                  }
                  r.authors = yeni;
                }
                if (!r.countries.length) r.countries = oa.countries;
                if (!r.institutions.length) r.institutions = oa.institutions;
                if (!r.dbKeywords.length) r.dbKeywords = oa.dbKeywords;
                if (!r.topics.length) r.topics = oa.topics;
                if (!r.references.length) r.references = oa.references;
                if (!r.refCount) r.refCount = oa.refCount;
                /* Kisa ya da kirpilmis oz, daha zengin olanla degistirilir */
                if ((oa.abstract || '').length > (r.abstract || '').length + 40) r.abstract = oa.abstract;
                if (!r.journal) r.journal = oa.journal;
                if (!r.issn) r.issn = oa.issn;
                if (!r.publisher) r.publisher = oa.publisher;
                if (!r.language) r.language = oa.language;
                if (!r.year) r.year = oa.year;
                if (!r.oaStatus) { r.oaStatus = oa.oaStatus; r.isOA = r.isOA || oa.isOA; }
                if (!r.funders.length) r.funders = oa.funders;
                if (!r.openalexId) r.openalexId = oa.openalexId;
                if ((r.type === 'Belirsiz' || r.type === 'Diğer') && oa.type) { r.type = oa.type; r.typeRaw = oa.typeRaw; }
                if (r.sources.indexOf('OpenAlex') < 0) r.sources.push('OpenAlex (zenginleştirme)');
                r.enriched = true;
                doldurulan++;
                if (!oncesi.u && r.countries.length) alanlar.ulke++;
                if (!oncesi.k && r.institutions.length) alanlar.kurum++;
                if (!oncesi.a && r.dbKeywords.length) alanlar.anahtarSozcuk++;
                if (!oncesi.rf && r.references.length) alanlar.referans++;
                if ((r.abstract || '').length > oncesi.o) alanlar.oz++;
                if (r.authors.length > oncesi.y) alanlar.yazar++;
                if (r.authors.filter(function (x) { return x.orcid; }).length > oncesi.orc) alanlar.orcid++;
                N.finalize(r);
              });
            });
            done += b.length;
            if (onProgress) onProgress(done, doiList.length);
          }).catch(function (e) {
            Log.warn('zenginleştirme', 'Bir toplu istek tamamlanamadı', e.message);
            done += b.length;
            if (onProgress) onProgress(done, doiList.length);
          });
      });
    }, Promise.resolve()).then(function () {
      Log.ok('zenginleştirme', doldurulan + ' kayıt tamamlandı · ülke +' + alanlar.ulke + ', kurum +' + alanlar.kurum +
        ', anahtar sözcük +' + alanlar.anahtarSozcuk + ', kaynakça +' + alanlar.referans + ', öz +' + alanlar.oz +
        ', yazar listesi +' + alanlar.yazar + ', ORCID +' + alanlar.orcid);
      return { istenen: doiList.length, doldurulan: doldurulan, alanlar: alanlar };
    });
  }

  BT.sources = {
    enrichFromOpenAlex: enrichFromOpenAlex,
    adresCozumle: adresCozumle, kurumAdiCikar: kurumAdiCikar, ulkeKoduCikar: ulkeKoduCikar,
    list: [openalex, crossref, s2, epmc, wos, scopus],
    byId: function (id) { return BT.sources.list.filter(function (s) { return s.id === id; })[0]; },
    groupRows: groupRows,
    buildOpenAlex: buildOpenAlex,
    buildFielded: buildFielded,
    WOS_FIELD: WOS_FIELD, SCO_FIELD: SCO_FIELD, EPMC_FIELD: EPMC_FIELD,
    invertedToText: invertedToText,
    passClientFilters: passClientFilters,
    resolveReferenceYears: resolveReferenceYears,
    previewQueries: function (plan) {
      return {
        openalex: 'https://api.openalex.org/works?filter=' + buildOpenAlex(plan).filter,
        wos: buildFielded(plan, WOS_FIELD, 'wos'),
        scopus: buildFielded(plan, SCO_FIELD, 'scopus'),
        epmc: buildFielded(plan, EPMC_FIELD, 'epmc')
      };
    }
  };
})(typeof self !== 'undefined' ? self : globalThis);
