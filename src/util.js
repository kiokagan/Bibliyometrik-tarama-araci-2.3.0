/* util.js - ortak yardimcilar: istek, yeniden deneme, hiz sinirlama, gunluk, metin islemleri */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});

  /* ---------- Gunluk ---------- */
  var Log = {
    entries: [],
    listeners: [],
    push: function (level, source, message, detail) {
      var e = {
        ts: new Date().toISOString(),
        level: level, source: source || '-', message: String(message),
        detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 900))
      };
      Log.entries.push(e);
      if (Log.entries.length > 4000) Log.entries.splice(0, 1000);
      Log.listeners.forEach(function (fn) { try { fn(e); } catch (err) { /* yoksay */ } });
      return e;
    },
    info: function (s, m, d) { return Log.push('BILGI', s, m, d); },
    warn: function (s, m, d) { return Log.push('UYARI', s, m, d); },
    error: function (s, m, d) { return Log.push('HATA', s, m, d); },
    ok: function (s, m, d) { return Log.push('TAMAM', s, m, d); },
    onEntry: function (fn) { Log.listeners.push(fn); },
    clear: function () { Log.entries = []; }
  };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------- Hiz sinirlayici (kaynak basina) ---------- */
  function Limiter(minIntervalMs) {
    this.min = minIntervalMs || 0;
    this.last = 0;
    this.chain = Promise.resolve();
  }
  Limiter.prototype.run = function (fn) {
    var self = this;
    var p = this.chain.then(function () {
      var wait = Math.max(0, self.min - (Date.now() - self.last));
      return (wait ? sleep(wait) : Promise.resolve()).then(function () {
        self.last = Date.now();
        return fn();
      });
    });
    this.chain = p.catch(function () { });
    return p;
  };

  /* ---------- Yeniden denemeli istek ---------- */
  var State = { aborted: false };

  function httpJson(url, opts) {
    opts = opts || {};
    var tries = opts.retries === undefined ? 4 : opts.retries;
    var src = opts.source || 'ag';
    var attempt = 0;

    function go() {
      if (State.aborted) return Promise.reject(new Error('Kullanici durdurdu'));
      attempt++;
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var to = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 45000) : null;
      return fetch(url, {
        method: opts.method || 'GET',
        headers: opts.headers || {},
        body: opts.body,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        if (to) clearTimeout(to);
        if (res.status === 429 || res.status >= 500) {
          var e = new Error('HTTP ' + res.status);
          e.retryable = true; e.status = res.status;
          throw e;
        }
        if (!res.ok) {
          return res.text().then(function (txt) {
            var e2 = new Error('HTTP ' + res.status + ' ' + txt.slice(0, 240));
            e2.status = res.status;
            throw e2;
          });
        }
        return opts.raw ? res.text() : res.json();
      }).catch(function (err) {
        if (to) clearTimeout(to);
        var retryable = err.retryable || /NetworkError|Failed to fetch|abort|timeout/i.test(err.message || '');
        if (retryable && attempt <= tries && !State.aborted) {
          // 429 icin daha uzun bekle: hiz siniri kisa surede acilmaz
          var base = err.status === 429 ? 2500 : 800;
          var wait = Math.min(30000, base * Math.pow(2, attempt - 1));
          Log.warn(src, 'İstek başarısız, ' + wait + ' ms sonra yeniden deneniyor (' + attempt + '/' + tries + ')', err.message);
          return sleep(wait).then(go);
        }
        if (err.status === 429) {
          var e429 = new Error('HTTP 429 · hız sınırı. Sunucu şu an istek kabul etmiyor. ' +
            'Bir süre bekleyip yeniden deneyin ya da bu kaynak için API anahtarı girin.');
          e429.status = 429; e429.rateLimited = true;
          throw e429;
        }
        throw err;
      });
    }
    return go();
  }

  /* ---------- Metin islemleri ---------- */
  var TR_MAP = { 'ı': 'i', 'İ': 'i', 'ş': 's', 'Ş': 's', 'ğ': 'g', 'Ğ': 'g', 'ç': 'c', 'Ç': 'c', 'ö': 'o', 'Ö': 'o', 'ü': 'u', 'Ü': 'u' };

  function foldTr(s) {
    return String(s || '').replace(/[ıİşŞğĞçÇöÖüÜ]/g, function (m) { return TR_MAP[m]; });
  }

  function normText(s) {
    return foldTr(String(s || ''))
      .toLowerCase()
      .normalize ? foldTr(String(s || '')).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      : foldTr(String(s || '')).toLowerCase();
  }

  function normKey(s) {
    return normText(s).replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function titleKey(s) {
    var k = normKey(s);
    return k.length > 140 ? k.slice(0, 140) : k;
  }

  function cleanDoi(d) {
    if (!d) return '';
    return String(d).trim().toLowerCase()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
      .replace(/^doi:\s*/, '')
      .replace(/\s+/g, '');
  }

  function titleCaseName(n) {
    return String(n || '').trim().replace(/\s+/g, ' ');
  }

  /* Kurumsal ad mi? (yayinevi, universite, merkez gibi adlar yazar sayilmamali) */
  var ORG_RE = /(universit|univ\.|college|institut|academy|akademi|center\b|centre\b|merkez|press\b|publish|yayin|associat|society|foundation|vakf|council|committee|komisyon|department|bolum|faculty|fakult|ministry|bakanl|school of|laborator|hospital|hastane|company|corporat|\bltd\b|\binc\b|\bllc\b|\bgmbh\b|documentation|organization|organisation|group\b|network\b|consortium|agency|bureau|office of)/i;

  function isOrganizationName(name) {
    var s = String(name || '');
    if (!s.trim()) return true;
    if (ORG_RE.test(s)) return true;
    if (s.indexOf(';') >= 0) return true;              // adres dizesi yazar alanina dusmus
    if (s.split(/\s+/).length > 6) return true;        // altı kelimeden uzun ad, kisi adi degildir
    if (!/[a-zA-ZçÇğĞıİöÖşŞüÜ]/.test(s)) return true;
    return false;
  }

  /* Ad cozumleme: soyad ile ad andaclarini ayirir.
     Sondaki bas harf obekleri (A, AM, A.M.) soyad sanilmaz;
     "van der Hoeven I" gibi parcacikli soyadlar butun olarak korunur. */
  var PARTICLES = {};
  ['van', 'von', 'de', 'del', 'della', 'der', 'den', 'di', 'da', 'das', 'dos', 'du',
    'la', 'le', 'los', 'al', 'el', 'bin', 'ibn', 'ter', 'ten', 'op', 'zu', 'af', 'av'].forEach(function (x) { PARTICLES[x] = 1; });

  function isInitialToken(t) {
    if (!t) return false;
    if (t.length === 1) return true;
    if (t.length <= 3 && t === t.toUpperCase() && /^[A-ZÇĞİÖŞÜ]+$/.test(t)) return true;
    return false;
  }

  function nameParts(name) {
    var raw = String(name || '').replace(/\s+/g, ' ').trim();
    if (!raw) return null;
    var surname = '', given = [];
    if (raw.indexOf(',') > 0) {
      var p = raw.split(',');
      surname = normKey(p[0]);
      given = normKey(p.slice(1).join(' ')).split(' ').filter(Boolean);
    } else {
      var toks = raw.replace(/\./g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      if (!toks.length) return null;
      if (toks.length === 1) return { surname: normKey(toks[0]), given: [] };
      var tail = [];
      while (toks.length > 1 && isInitialToken(toks[toks.length - 1])) tail.unshift(toks.pop());
      if (tail.length) {
        surname = normKey(toks.join(' '));
        given = normKey(tail.join(' ')).split(' ').filter(Boolean);
      } else {
        /* Parcacikli soyadlar: "Inge van der Hoeven" ile "Van Der Hoeven Inge"
           ayni anahtari uretmelidir. */
        var low = toks.map(function (t) { return normKey(t); });
        var pi = -1;
        for (var ii = 0; ii < low.length - 1; ii++) {
          if (PARTICLES[low[ii]]) { pi = ii; break; }
        }
        if (pi === 0 && toks.length > 2) {
          surname = normKey(toks.slice(0, toks.length - 1).join(' '));
          given = normKey(toks[toks.length - 1]).split(' ').filter(Boolean);
        } else if (pi > 0) {
          surname = normKey(toks.slice(pi).join(' '));
          given = normKey(toks.slice(0, pi).join(' ')).split(' ').filter(Boolean);
        } else {
          var last = toks.pop();
          surname = normKey(last);
          given = normKey(toks.join(' ')).split(' ').filter(Boolean);
        }
      }
    }
    if (!surname) return null;
    return { surname: surname, given: given };
  }

  /* Tekillestirme anahtari: SOYAD + ilk adin TAMAMI (varsa).
     Kaynak yalnizca bas harf verdiyse SOYAD + bas harf uretilir; bu iki bicim
     resolver tarafindan, yalnizca tek bir tam ad adayi varsa birlestirilir.
     Tam adi kullanmak, ayni soyadi ve bas harfi paylasan farkli kisilerin
     (Yongli Wang, Yiming Wang, Yanli Wang gibi) tek kisiye indirgenmesini onler. */
  function authorKey(name) {
    var p = nameParts(name);
    if (!p) return '';
    if (!p.given.length) return p.surname;
    return p.surname + ' ' + p.given[0];
  }

  function isInitialKey(key) {
    var parts = String(key || '').split(' ');
    var last = parts[parts.length - 1];
    return parts.length > 1 && last.length === 1;
  }

  /* Derlem genelinde ad anahtarlarini uzlastirir.
     1) ORCID varsa ayni ORCID'e sahip butun yazimlar tek anahtarda toplanir.
     2) Yalnizca bas harfli anahtar, ayni soyad ve bas harfle baslayan
        TEK bir tam ad anahtari varsa ona baglanir; birden cok aday varsa
        belirsizlik korunur ve birlestirme yapilmaz. */
  function buildKeyResolver(records) {
    var freq = Object.create(null), orcidKeys = Object.create(null);
    (records || []).forEach(function (r) {
      (r.authors || []).forEach(function (a) {
        if (!a || a.isOrg) return;
        var k = authorKey(a.name);
        if (!k) return;
        freq[k] = (freq[k] || 0) + 1;
        if (a.orcid) {
          var o = (orcidKeys[a.orcid] = orcidKeys[a.orcid] || Object.create(null));
          o[k] = (o[k] || 0) + 1;
        }
      });
    });

    var fullBySurInit = Object.create(null);
    Object.keys(freq).forEach(function (k) {
      if (isInitialKey(k)) return;
      var parts = k.split(' ');
      if (parts.length < 2) return;   // tek andacli adlar (mononim) kovalanmaz
      var giv = parts.pop();
      var sur = parts.join(' ');
      var idx = sur + ' ' + giv.charAt(0);
      (fullBySurInit[idx] = fullBySurInit[idx] || []).push(k);
    });

    var alias = Object.create(null);
    Object.keys(freq).forEach(function (k) {
      if (!isInitialKey(k)) return;
      var adaylar = fullBySurInit[k];
      if (adaylar && adaylar.length === 1) alias[k] = adaylar[0];
    });

    var orcidCanon = Object.create(null);
    Object.keys(orcidKeys).forEach(function (o) {
      var best = '', bn = -1;
      Object.keys(orcidKeys[o]).forEach(function (k) {
        var kk = alias[k] || k;
        if (orcidKeys[o][k] > bn) { bn = orcidKeys[o][k]; best = kk; }
      });
      if (best) orcidCanon[o] = best;
    });

    function resolve(author) {
      if (!author) return '';
      if (author.orcid && orcidCanon[author.orcid]) return orcidCanon[author.orcid];
      var k = authorKey(author.name);
      return alias[k] || k;
    }
    resolve.alias = alias;
    resolve.belirsizKovalar = function () {
      var out = [];
      Object.keys(fullBySurInit).forEach(function (idx) {
        if (fullBySurInit[idx].length >= 5) out.push({ kova: idx, adSayisi: fullBySurInit[idx].length });
      });
      return out.sort(function (a, b) { return b.adSayisi - a.adSayisi; });
    };
    return resolve;
  }

  var ULKE_ADI = {
    'turkey': 'TR', 'türkiye': 'TR', 'turkiye': 'TR', 'usa': 'US', 'united states': 'US', 'u.s.a': 'US',
    'united kingdom': 'GB', 'uk': 'GB', 'england': 'GB', 'scotland': 'GB', 'wales': 'GB',
    'china': 'CN', 'p.r. china': 'CN', 'germany': 'DE', 'france': 'FR', 'spain': 'ES', 'italy': 'IT',
    'netherlands': 'NL', 'belgium': 'BE', 'australia': 'AU', 'canada': 'CA', 'japan': 'JP',
    'south korea': 'KR', 'korea': 'KR', 'india': 'IN', 'indonesia': 'ID', 'malaysia': 'MY',
    'brazil': 'BR', 'mexico': 'MX', 'russia': 'RU', 'poland': 'PL', 'portugal': 'PT', 'greece': 'GR',
    'sweden': 'SE', 'norway': 'NO', 'denmark': 'DK', 'finland': 'FI', 'switzerland': 'CH',
    'austria': 'AT', 'ireland': 'IE', 'south africa': 'ZA', 'egypt': 'EG', 'saudi arabia': 'SA',
    'iran': 'IR', 'iraq': 'IQ', 'israel': 'IL', 'ukraine': 'UA', 'romania': 'RO', 'czech republic': 'CZ',
    'hungary': 'HU', 'chile': 'CL', 'colombia': 'CO', 'argentina': 'AR', 'peru': 'PE', 'thailand': 'TH',
    'vietnam': 'VN', 'philippines': 'PH', 'pakistan': 'PK', 'bangladesh': 'BD', 'nigeria': 'NG',
    'kenya': 'KE', 'ghana': 'GH', 'morocco': 'MA', 'jordan': 'JO', 'lebanon': 'LB', 'qatar': 'QA',
    'united arab emirates': 'AE', 'uae': 'AE', 'kuwait': 'KW', 'oman': 'OM', 'new zealand': 'NZ',
    'singapore': 'SG', 'hong kong': 'HK', 'taiwan': 'TW', 'croatia': 'HR', 'serbia': 'RS',
    'slovenia': 'SI', 'slovakia': 'SK', 'bulgaria': 'BG', 'lithuania': 'LT', 'latvia': 'LV', 'estonia': 'EE'
  };


  /* Ulke degerini ISO2 koduna indirger. Kaynaklar farkli bicimler dondurur:
     OpenAlex 'TR', Scopus 'Turkey', ice aktarma 'TURKEY'. Tek bicime
     indirgenmezse ayni ulke tabloda birden cok satira boluner. */
  function ulkeKodu(v) {
    var t = String(v || '').trim();
    if (!t) return '';
    if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
    var k = t.toLowerCase().replace(/^the\s+/, '').replace(/[.]+$/, '').replace(/\s+/g, ' ');
    if (ULKE_ADI[k]) return ULKE_ADI[k];
    return t.toUpperCase();
  }

  function escXml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function csvCell(v) {
    var s = v === undefined || v === null ? '' : String(v);
    if (/[",;\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function uniq(arr) {
    var seen = Object.create(null), out = [];
    (arr || []).forEach(function (x) {
      var k = normKey(x);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(x);
    });
    return out;
  }

  function chunk(arr, n) {
    var out = [];
    for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }

  function pct(a, b) { return b ? Math.round((a / b) * 1000) / 10 : 0; }

  BT.util = {
    Log: Log, sleep: sleep, Limiter: Limiter, httpJson: httpJson, State: State,
    foldTr: foldTr, normText: normText, normKey: normKey, titleKey: titleKey,
    cleanDoi: cleanDoi, authorKey: authorKey, ULKE_ADI: ULKE_ADI, ulkeKodu: ulkeKodu, nameParts: nameParts, isInitialKey: isInitialKey,
    buildKeyResolver: buildKeyResolver, isOrganizationName: isOrganizationName, titleCaseName: titleCaseName,
    escXml: escXml, csvCell: csvCell, uniq: uniq, chunk: chunk, pct: pct
  };
})(typeof self !== 'undefined' ? self : globalThis);
