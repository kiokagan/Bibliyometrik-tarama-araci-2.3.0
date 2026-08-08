/* app.js - arayuz denetleyicisi */
(function () {
  'use strict';
  var U = BT.util, N = BT.normalize, S = BT.sources, X = BT.exporters, AN = BT.analysis, IM = BT.importer, CH = BT.charts, IN = BT.interpret, RD = BT.readiness;
  var Log = U.Log;

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }

  var STATE = {
    records: [], analysis: null, running: false, refMeta: {}, charts: [],
    cfg: {
      mail: '', openalexKey: '', s2Key: '', wosKey: '', wosMode: 'starter', wosDb: 'WOS',
      scopusKey: '', scopusToken: '', scopusView: 'STANDARD', refYearCap: 25000
    },
    selectedSources: { openalex: true, crossref: true, s2: false, epmc: false, wos: false, scopus: false },
    docTypes: [], langs: []
  };

  var DOC_TYPES = ['Makale', 'Derleme', 'Kitap Bölümü', 'Bildiri', 'Kitap', 'Ön Baskı', 'Tez', 'Editöryal'];
  var WOS_DT = { 'Makale': 'Article', 'Derleme': 'Review', 'Bildiri': 'Proceedings Paper', 'Kitap': 'Book', 'Kitap Bölümü': 'Book Chapter', 'Editöryal': 'Editorial Material' };
  var SCO_DT = { 'Makale': 'ar', 'Derleme': 're', 'Bildiri': 'cp', 'Kitap': 'bk', 'Kitap Bölümü': 'ch', 'Editöryal': 'ed' };
  var CR_DT = { 'Makale': 'journal-article', 'Kitap Bölümü': 'book-chapter', 'Bildiri': 'proceedings-article', 'Kitap': 'book' };
  var LANGS = [['tr', 'Türkçe'], ['en', 'İngilizce'], ['de', 'Almanca'], ['fr', 'Fransızca'], ['es', 'İspanyolca'], ['ru', 'Rusça'], ['ar', 'Arapça'], ['it', 'İtalyanca'], ['zh', 'Çince']];
  var FIELDS = [['keyword', 'Başlık, öz ve anahtar sözcük'], ['title', 'Yalnızca başlık'], ['abstract', 'Yalnızca öz'],
  ['authorkeyword', 'Yalnızca yazar anahtar sözcüğü'], ['all', 'Tüm alanlar (geniş, gürültülü)'],
  ['author', 'Yazar'], ['source', 'Dergi / kaynak'], ['institution', 'Kurum'], ['country', 'Ülke (ISO2)'], ['doi', 'DOI']];

  /* ================= depolama ================= */
  var MEM = {};
  function hasChromeStore() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }
  var store = {
    get: function (keys) {
      return new Promise(function (res) {
        if (hasChromeStore()) { chrome.storage.local.get(keys, res); return; }
        var o = {};
        (Array.isArray(keys) ? keys : [keys]).forEach(function (k) {
          try { o[k] = JSON.parse(localStorage.getItem(k)); } catch (e) { o[k] = MEM[k]; }
          if (o[k] === undefined || o[k] === null) o[k] = MEM[k];
        });
        res(o);
      });
    },
    set: function (obj) {
      return new Promise(function (res) {
        if (hasChromeStore()) { chrome.storage.local.set(obj, res); return; }
        Object.keys(obj).forEach(function (k) {
          MEM[k] = obj[k];
          try { localStorage.setItem(k, JSON.stringify(obj[k])); } catch (e) { /* dosya kokeni ya da kota */ }
        });
        res();
      });
    },
    debug: function () { return MEM; }
  };
  window.__btStore = store;

  /* ================= sekmeler ================= */
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.tab').forEach(function (x) { x.classList.remove('active'); });
      $$('.panel').forEach(function (x) { x.classList.remove('active'); });
      t.classList.add('active');
      $('#tab-' + t.dataset.tab).classList.add('active');
    });
  });

  /* ================= terim satirlari ================= */
  function addTermRow(val) {
    var rows = $$('#termRows .term');
    if (rows.length >= 10) return;
    var i = rows.length + 1;
    var d = el('div', 'term');
    var idx = el('span', 'idx', String(i));
    var inp = el('input'); inp.type = 'text'; inp.placeholder = 'terim ' + i + ' (örn. toponymy)';
    if (val && val.text) inp.value = val.text;
    var fs = el('select');
    FIELDS.forEach(function (f) { var o = el('option', null, f[1]); o.value = f[0]; fs.appendChild(o); });
    if (val && val.field) fs.value = val.field;
    var os = el('select');
    ['AND', 'OR', 'NOT'].forEach(function (o2) { var o = el('option', null, o2); o.value = o2; os.appendChild(o); });
    if (val && val.op) os.value = val.op;
    var lab = el('label', 'check');
    var cb = el('input'); cb.type = 'checkbox'; if (val && val.exact) cb.checked = true;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(' Tam ifade'));
    lab.style.fontSize = '11.5px'; lab.style.display = 'flex'; lab.style.gap = '5px'; lab.style.alignItems = 'center';
    var rm = el('button', 'btn small ghost', '×');
    rm.title = 'satırı sil';
    rm.addEventListener('click', function () { d.remove(); renumber(); });
    d.appendChild(idx); d.appendChild(inp); d.appendChild(fs); d.appendChild(os); d.appendChild(lab); d.appendChild(rm);
    $('#termRows').appendChild(d);
  }
  function renumber() { $$('#termRows .term').forEach(function (d, i) { d.querySelector('.idx').textContent = String(i + 1); }); }
  $('#addRow').addEventListener('click', function () { addTermRow(); });

  function readTermRows() {
    return $$('#termRows .term').map(function (d) {
      return {
        text: d.querySelector('input[type=text]').value.trim(),
        field: d.querySelectorAll('select')[0].value,
        op: d.querySelectorAll('select')[1].value,
        exact: d.querySelector('input[type=checkbox]').checked
      };
    }).filter(function (r) { return r.text; });
  }

  /* ================= kaynak listesi ================= */
  function renderSources() {
    var box = $('#sourceList'); box.innerHTML = '';
    S.list.forEach(function (src) {
      var d = el('div', 'src');
      var cb = el('input'); cb.type = 'checkbox'; cb.id = 'src_' + src.id;
      cb.checked = !!STATE.selectedSources[src.id];
      cb.addEventListener('change', function () { STATE.selectedSources[src.id] = cb.checked; });
      var dot = el('span', 'dot'); dot.id = 'dot_' + src.id;
      var nm = el('span', 'nm', src.label);
      var st = el('span', 'st', src.needsKey ? 'anahtar gerekir' : 'anahtarsız');
      st.id = 'st_' + src.id;
      var tb = el('button', 'btn small ghost', 'test');
      tb.addEventListener('click', function () { testSource(src); });
      d.appendChild(cb); d.appendChild(dot); d.appendChild(nm); d.appendChild(st); d.appendChild(tb);
      box.appendChild(d);
    });
  }

  function testSource(src) {
    var dot = $('#dot_' + src.id), st = $('#st_' + src.id);
    dot.className = 'dot wait'; st.textContent = 'sınanıyor…';
    Promise.resolve().then(function () { return src.test(STATE.cfg); }).then(function (r) {
      dot.className = 'dot ok'; st.textContent = r.note || 'çalışıyor';
      Log.ok(src.label, 'Bağlantı testi başarılı', r.note);
    }).catch(function (e) {
      var rl = e.rateLimited || e.status === 429 || /429/.test(String(e.message));
      dot.className = 'dot ' + (rl ? 'wait' : 'err');
      st.textContent = rl ? 'hız sınırı (429), kaynak çalışıyor fakat meşgul' : (e.message || 'hata').slice(0, 90);
      st.title = e.message || '';
      if (rl) Log.warn(src.label, 'Hız sınırı (429). Kaynak erişilebilir fakat şu an istek kabul etmiyor.', e.message);
      else Log.error(src.label, 'Bağlantı testi başarısız', e.message);
    });
  }
  $('#testAll').addEventListener('click', function () {
    S.list.forEach(function (s) { if (STATE.selectedSources[s.id]) testSource(s); });
  });

  /* ================= chip gruplari ================= */
  function renderChips(box, items, store2) {
    box.innerHTML = '';
    items.forEach(function (it) {
      var val = Array.isArray(it) ? it[0] : it, lab = Array.isArray(it) ? it[1] : it;
      var c = el('span', 'chip', lab);
      c.dataset.v = val;
      if (store2.indexOf(val) >= 0) c.classList.add('on');
      c.addEventListener('click', function () {
        var i = store2.indexOf(val);
        if (i >= 0) { store2.splice(i, 1); c.classList.remove('on'); }
        else { store2.push(val); c.classList.add('on'); }
      });
      box.appendChild(c);
    });
  }

  /* ================= plan ================= */
  function buildPlan() {
    var p = {
      rows: readTermRows(),
      yearFrom: Number($('#yearFrom').value) || null,
      yearTo: Number($('#yearTo').value) || null,
      maxRecords: Math.max(10, Number($('#maxRecords').value) || 1000),
      pageSize: Math.min(200, Math.max(10, Number($('#pageSize').value) || 100)),
      sort: $('#sort').value,
      minCites: Number($('#minCites').value) || 0,
      oaOnly: $('#oaOnly').checked,
      countryFilter: $('#countryFilter').value.trim().toUpperCase() || '',
      docTypes: STATE.docTypes.slice(),
      languages: STATE.langs.slice(),
      strict: $('#optStrict').checked,
      dropFrontMatter: $('#optFrontMatter') ? $('#optFrontMatter').checked : true
    };
    p.wosDocTypes = p.docTypes.map(function (d) { return WOS_DT[d]; }).filter(Boolean);
    p.scopusDocTypes = p.docTypes.map(function (d) { return SCO_DT[d]; }).filter(Boolean);
    p.crossrefTypes = p.docTypes.map(function (d) { return CR_DT[d]; }).filter(Boolean);
    return p;
  }

  function analysisOpts() {
    return {
      top: 25,
      includeTopicsAsKeywords: $('#optTopics').checked,
      includeDbKeywords: $('#optDbKw') ? $('#optDbKw').checked : true,
      dropDisciplineLabels: $('#optDropDisc') ? $('#optDropDisc').checked : true,
      knn: Number(($('#knn') || {}).value) || 8,
      kwMinFreq: Number($('#kwMinFreq').value) || 3,
      kwMaxNodes: Number($('#kwMaxNodes').value) || 150,
      auMinFreq: Number($('#auMinFreq').value) || 2,
      auMaxNodes: 150,
      periods: Number($('#periods').value) || 3,
      netInstitution: $('#optInstNet').checked,
      queryTerms: readTermRows().filter(function (r) { return r.op !== 'NOT'; }).map(function (r) { return r.text; }),
      planYearFrom: Number($('#yearFrom').value) || null,
      planYearTo: Number($('#yearTo').value) || null,
      refMeta: STATE.refMeta
    };
  }

  /* ================= dogrulama ================= */
  function validatePlan(plan) {
    var errs = [];
    if (!plan.rows.length) errs.push('En az bir anahtar terim girilmelidir.');
    if (plan.rows.length > 10) errs.push('En fazla 10 terim satırı kullanılabilir.');
    if (plan.yearFrom && plan.yearTo && plan.yearFrom > plan.yearTo) errs.push('Başlangıç yılı bitiş yılından büyük olamaz.');
    var sel = Object.keys(STATE.selectedSources).filter(function (k) { return STATE.selectedSources[k]; });
    if (!sel.length) errs.push('En az bir veri kaynağı seçilmelidir.');
    if (STATE.selectedSources.openalex && !STATE.cfg.openalexKey) errs.push('OpenAlex Şubat 2026\'dan bu yana API anahtarı istiyor. Ayarlar sekmesinden ücretsiz anahtarınızı girin.');
    if (STATE.selectedSources.wos && !STATE.cfg.wosKey) errs.push('Web of Science seçildi fakat API anahtarı girilmedi.');
    if (STATE.selectedSources.scopus && !STATE.cfg.scopusKey) errs.push('Scopus seçildi fakat API anahtarı girilmedi.');
    if (plan.rows.filter(function (r) { return r.op !== 'NOT'; }).length === 0) errs.push('Yalnızca NOT satırı ile tarama yapılamaz.');
    return errs;
  }

  /* Engellemeyen fakat sonucu bozan durumlar için uyarı üretir. */
  function planUyarilari(plan) {
    var w = [];
    var and = plan.rows.filter(function (r) { return r.op === 'AND'; });
    and.forEach(function (a, i) {
      and.forEach(function (b, j) {
        if (i === j) return;
        var ka = U.normKey(a.text), kb = U.normKey(b.text);
        if (ka && kb && ka !== kb && kb.indexOf(ka) >= 0) {
          w.push('"' + b.text + '" terimi "' + a.text + '" terimini zaten içeriyor. İki terimi AND ile bağlamak ' +
            'sonucu daraltmaz, yalnızca dar olanı arar. İkinci terimi kaldırın ya da ayırt edici bir terimle değiştirin.');
        }
      });
    });
    if (plan.rows.some(function (r) { return r.field === 'all' && r.op !== 'NOT'; })) {
      w.push('Bir ya da daha fazla terim tüm alanlarda aranıyor. Bu seçim dizi adı, yayınevi ve kaynakça üstverisi ' +
        'üzerinden eşleşen konu dışı kayıtları derleme sokar. Konu taraması için "Başlık, öz ve anahtar sözcük" alanı önerilir.');
    }
    if (!plan.yearFrom && !plan.yearTo) {
      w.push('Yıl aralığı verilmedi. Tanımlı ve yeniden üretilebilir bir derlem için başlangıç ve bitiş yılı bildirilmelidir.');
    }
    return w;
  }

  /* ================= tarama ================= */
  function setState(kind, text) {
    var b = $('#stateBadge');
    b.className = 'pill ' + kind;
    b.textContent = text;
  }

  $('#preview').addEventListener('click', function () {
    var plan = buildPlan();
    var errs = validatePlan(plan);
    var q = S.previewQueries(plan);
    var uy = planUyarilari(plan);
    var out = [];
    if (errs.length) out.push('ENGELLER:\n- ' + errs.join('\n- ') + '\n');
    if (uy.length) out.push('UYARILAR:\n- ' + uy.join('\n- ') + '\n');
    out.push('OpenAlex süzgeci:\n' + q.openalex);
    out.push('\nWeb of Science sorgusu:\n' + q.wos);
    out.push('\nScopus sorgusu:\n' + q.scopus);
    out.push('\nEurope PMC sorgusu:\n' + q.epmc);
    var cf = S.buildOpenAlex(plan).clientFilters;
    if (cf.length) out.push('\nİstemci tarafında uygulanacak süzgeçler (OpenAlex için):\n' +
      cf.map(function (c) { return '- ' + (c.mode === 'exclude' ? 'DIŞLA' : 'İÇER') + ' ' + c.field + ': ' + c.text; }).join('\n'));
    $('#previewOut').textContent = out.join('\n');
    $('#previewBox').classList.remove('hidden');
  });

  $('#run').addEventListener('click', function () {
    var plan = buildPlan();
    var errs = validatePlan(plan);
    if (errs.length) {
      errs.forEach(function (e) { Log.error('doğrulama', e); });
      alert('Tarama başlatılamadı:\n\n- ' + errs.join('\n- ') + '\n\nAyrıntı için Günlük sekmesine bakın.');
      return;
    }
    planUyarilari(plan).forEach(function (u) { Log.warn('sorgu', u); });
    runScan(plan);
  });

  $('#stop').addEventListener('click', function () {
    U.State.aborted = true;
    Log.warn('sistem', 'Kullanıcı taramayı durdurdu');
    setState('err', 'durduruluyor');
  });

  $('#clear').addEventListener('click', function () {
    if (!confirm('Toplanan bütün kayıtlar silinecek. Sürdürmek istiyor musunuz?')) return;
    STATE.records = []; STATE.analysis = null; STATE.refMeta = {};
    renderRecords(); renderAnalysis(); updateCounts();
    Log.info('sistem', 'Derlem temizlendi');
  });

  function runScan(plan) {
    STATE.running = true;
    U.State.aborted = false;
    $('#run').disabled = true; $('#stop').disabled = false;
    $('#progressBox').classList.remove('hidden');
    setState('run', 'taranıyor');
    var collected = [], perSource = {};
    var selected = S.list.filter(function (s) { return STATE.selectedSources[s.id]; });
    var progBox = $('#sourceProgress'); progBox.innerHTML = '';
    selected.forEach(function (s) {
      var d = el('div');
      d.innerHTML = '<span>' + s.label + '</span><span id="sp_' + s.id + '">bekliyor</span>';
      progBox.appendChild(d);
      perSource[s.id] = { got: 0, total: null, err: null };
    });

    function updateBar() {
      var got = collected.length;
      var target = selected.length * plan.maxRecords;
      var pct = Math.min(100, Math.round((got / Math.max(1, target)) * 100));
      $('#bar').style.width = pct + '%';
      $('#progressPct').textContent = pct + '% · ' + got + ' ham kayıt';
    }

    var t0 = Date.now();
    Log.info('sistem', 'Tarama başladı: ' + selected.map(function (s) { return s.label; }).join(', '));

    selected.reduce(function (chain, src) {
      return chain.then(function () {
        if (U.State.aborted) return;
        $('#sp_' + src.id).textContent = 'taranıyor…';
        return src.search(plan, STATE.cfg, function (recs, got, total) {
          collected = collected.concat(recs);
          perSource[src.id].got = got; perSource[src.id].total = total;
          $('#sp_' + src.id).textContent = got + (total ? ' / ' + total : '') + ' kayıt';
          updateBar();
        }).then(function (r) {
          $('#sp_' + src.id).textContent = '✓ ' + (r.count || 0) + ' kayıt' + (r.total ? ' (kaynakta ' + r.total + ')' : '');
          Log.ok(src.label, 'Tarama tamamlandı: ' + (r.count || 0) + ' kayıt');
        }).catch(function (e) {
          perSource[src.id].err = e.message;
          $('#sp_' + src.id).textContent = '✗ ' + String(e.message).slice(0, 70);
          Log.error(src.label, 'Tarama başarısız', e.message);
        });
      });
    }, Promise.resolve()).then(function () {
      return finishScan(collected, plan, t0);
    }).catch(function (e) {
      Log.error('sistem', 'Beklenmeyen hata', e.message);
      setState('err', 'hata');
    }).then(function () {
      STATE.running = false;
      $('#run').disabled = false; $('#stop').disabled = true;
    });
  }

  function finishScan(collected, plan, t0) {
    Log.info('sistem', 'Ham kayıt: ' + collected.length + '. Süzgeç ve tekilleştirme uygulanıyor.');
    var filtered = N.applyFilters(collected, plan);
    Object.keys(filtered.dropped).forEach(function (k) {
      if (filtered.dropped[k]) Log.info('süzgeç', 'Elenen kayıt (' + k + '): ' + filtered.dropped[k]);
    });
    /* Onceki taramadan kalan kayitlar da gecerli suzgeclerden gecirilir, aksi
       hâlde yontem kunyesi ile derlemin kendisi birbirini tutmaz. */
    /* PRISMA akis sayilari: raporlama standartlarinin istedigi kayit muhasebesi */
    STATE.prisma = {
      tanimlanan: collected.length, kaynakBazinda: {},
      elenenYil: filtered.dropped.yil, elenenTur: filtered.dropped.tur, elenenDil: filtered.dropped.dil,
      elenenAtif: filtered.dropped.atif, elenenOA: filtered.dropped.oa, elenenUlke: filtered.dropped.ulke,
      elenenGecersiz: filtered.dropped.gecersiz, elenenOnArkaMadde: filtered.dropped.onArkaMadde,
      suzgecSonrasi: filtered.records.length, mukerrer: 0, dahilEdilen: 0
    };
    collected.forEach(function (r) {
      var kk = (r.sources || [r.source])[0] || '?';
      STATE.prisma.kaynakBazinda[kk] = (STATE.prisma.kaynakBazinda[kk] || 0) + 1;
    });
    var kept = STATE.records;
    if ($('#optFilterAll') && $('#optFilterAll').checked && STATE.records.length) {
      var old = N.applyFilters(STATE.records, plan);
      var removed = STATE.records.length - old.records.length;
      if (removed) Log.warn('süzgeç', 'Önceki taramadan kalan ' + removed + ' kayıt geçerli süzgeçlerin dışında kaldığı için çıkarıldı');
      kept = old.records;
    } else if (STATE.records.length) {
      var probe = N.applyFilters(STATE.records, plan);
      var out = STATE.records.length - probe.records.length;
      if (out) Log.warn('derlem', 'Derlemde önceki taramadan kalan ve geçerli süzgeçlere uymayan ' + out +
        ' kayıt var. Yöntem künyesi ile derlem birbirini tutmuyor; "Süzgeçleri bütün derleme uygula" seçeneğini açın ya da derlemi temizleyin.');
    }
    var merged = kept.concat(filtered.records);
    var ded;
    if ($('#optDedupe').checked) {
      ded = N.dedupe(merged);
      Log.info('tekilleştirme', ded.duplicates + ' mükerrer kayıt birleştirildi');
    } else ded = { records: merged, duplicates: 0 };
    STATE.records = ded.records;
    STATE.prisma.mukerrer = ded.duplicates;

    var after = Promise.resolve();
    if ($('#optEnrich') && $('#optEnrich').checked) {
      Log.info('zenginleştirme', 'Eksik alanlar OpenAlex üzerinden tamamlanıyor…');
      after = after.then(function () {
        return S.enrichFromOpenAlex(STATE.records, STATE.cfg, function (d, t) {
          $('#progressPct').textContent = 'tamamlama ' + d + ' / ' + t;
        }).then(function (res) {
          STATE.enrich = res;
        }).catch(function (e) { Log.warn('zenginleştirme', 'Tamamlanamadı', e.message); });
      });
    }
    if ($('#optRefYears').checked) {
      Log.info('RPYS', 'Referans yılları çözümleniyor…');
      after = after.then(function () { return S.resolveReferenceYears(STATE.records, STATE.cfg, function (d, t) {
        $('#progressPct').textContent = 'referans yılı ' + d + ' / ' + t;
      }).then(function (r) {
        STATE.refMeta = r.map;
        Log.ok('RPYS', r.resolved + ' referansın yılı çözümlendi');
      }).catch(function (e) { Log.warn('RPYS', 'Çözümleme tamamlanamadı', e.message); }); });
    }

    return after.then(function () {
      recompute();
      if (STATE.prisma) STATE.prisma.dahilEdilen = STATE.records.length;
      var sec = Math.round((Date.now() - t0) / 100) / 10;
      Log.ok('sistem', 'Tarama tamamlandı: ' + STATE.records.length + ' benzersiz kayıt, ' + sec + ' saniye');
      setState(U.State.aborted ? 'err' : 'done', U.State.aborted ? 'durduruldu' : 'tamamlandı');
      $('#bar').style.width = '100%';
    });
  }

  function recompute() {
    if (!STATE.records.length) { STATE.analysis = null; renderRecords(); renderAnalysis(); updateCounts(); return; }
    try {
      STATE.analysis = AN.run(STATE.records, analysisOpts());
    } catch (e) {
      Log.error('analiz', 'Analiz sırasında hata', e.message + ' ' + (e.stack || '').slice(0, 300));
    }
    try {
      STATE.charts = STATE.analysis ? CH.buildAll(STATE.analysis) : [];
      Log.info('şekil', STATE.charts.length + ' şekil üretildi');
    } catch (e2) {
      STATE.charts = [];
      Log.error('şekil', 'Şekil üretiminde hata', e2.message);
    }
    try {
      STATE.readiness = STATE.analysis ? RD.score(STATE.analysis, STATE.records, buildMeta().methodObj, buildPlan()) : null;
      if (STATE.readiness) Log.info('yeterlilik', 'Bibliyometrik yeterlilik puanı: ' + STATE.readiness.toplamPuan + '/100 (' + STATE.readiness.seviye + ')');
    } catch (e3) { STATE.readiness = null; Log.error('yeterlilik', 'Puan hesaplanamadı', e3.message); }
    renderRecords(); renderAnalysis(); updateCounts();
  }
  $('#reanalyze').addEventListener('click', recompute);

  function updateCounts() {
    $('#corpusCount').textContent = STATE.records.length + ' kayıt';
    $('#logBadge').textContent = String(Log.entries.length);
  }

  /* ================= ice aktarma ================= */
  $('#importFile').addEventListener('change', function (ev) {
    var files = Array.prototype.slice.call(ev.target.files || []);
    if (!files.length) return;
    var all = [];
    files.reduce(function (chain, f) {
      return chain.then(function () {
        return new Promise(function (res) {
          var fr = new FileReader();
          fr.onload = function () {
            var text = String(fr.result || '');
            try {
              if (/^\s*\{/.test(text.slice(0, 200)) && text.indexOf('"__bibtool_session"') > 0) {
                var sess = JSON.parse(text);
                STATE.records = sess.records || [];
                Log.ok('içe aktarma', 'Oturum yedeği yüklendi: ' + STATE.records.length + ' kayıt');
                res(); return;
              }
              var r = IM.parseAny(text, f.name);
              Log.ok('içe aktarma', f.name + ' → ' + r.type + ', ' + r.records.length + ' kayıt');
              if (!r.records.length) Log.warn('içe aktarma', f.name + ' dosyasından kayıt çıkarılamadı. Biçim desteklenmiyor olabilir.');
              all = all.concat(r.records);
            } catch (e) {
              Log.error('içe aktarma', f.name + ' çözümlenemedi', e.message);
            }
            res();
          };
          fr.onerror = function () { Log.error('içe aktarma', f.name + ' okunamadı'); res(); };
          fr.readAsText(f, 'utf-8');
        });
      });
    }, Promise.resolve()).then(function () {
      if (all.length) {
        var merged = STATE.records.concat(all);
        var ded = $('#optDedupe').checked ? N.dedupe(merged) : { records: merged, duplicates: 0 };
        STATE.records = ded.records;
        Log.info('içe aktarma', 'Toplam ' + all.length + ' kayıt eklendi, ' + ded.duplicates + ' mükerrer birleşti');
      }
      recompute();
      ev.target.value = '';
    });
  });

  /* ================= sayfa hasadi ================= */
  $('#harvest').addEventListener('click', function () {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      Log.error('veri çıkarımı', 'Bu özellik yalnızca eklenti olarak yüklendiğinde çalışır');
      return;
    }
    Log.info('veri çıkarımı', 'Açık WoS/Scopus sekmeleri taranıyor…');
    chrome.runtime.sendMessage({ type: 'HARVEST_REQUEST' }, function (resp) {
      if (!resp || !resp.ok) {
        Log.error('veri çıkarımı', (resp && resp.error) || 'Yanıt alınamadı');
        alert((resp && resp.error) || 'Veri çıkarımı başarısız oldu. Günlüğe bakın.');
        return;
      }
      var added = [];
      resp.results.forEach(function (r) {
        if (r.error) { Log.error('veri çıkarımı', r.url + ' → ' + r.error); return; }
        Log.ok('veri çıkarımı', (r.site || '') + ' · ' + r.records.length + ' kayıt · ' + r.url + (r.note ? ' · ' + r.note : ''));
        r.records.forEach(function (raw) {
          var rec = N.blank();
          rec.source = r.site === 'wos' ? 'Web of Science (sayfa çıkarımı)' : (r.site === 'scopus' ? 'Scopus (sayfa çıkarımı)' : 'Sayfa çıkarımı');
          rec.title = raw.title; rec.journal = raw.journal || ''; rec.year = raw.year || null;
          rec.citedBy = raw.citedBy || 0; rec.doi = raw.doi || ''; rec.uid = raw.uid || ''; rec.eid = raw.eid || '';
          rec.url = raw.url || ''; rec.type = 'Makale';
          (raw.authorsRaw || '').split(';').forEach(function (nm, i) {
            nm = nm.trim(); if (!nm) return;
            rec.authors.push({ name: nm, orcid: '', id: '', affil: [], countries: [], position: i + 1, corresponding: false });
          });
          added.push(N.finalize(rec));
        });
      });
      if (added.length) {
        var merged = STATE.records.concat(added);
        var ded = $('#optDedupe').checked ? N.dedupe(merged) : { records: merged, duplicates: 0 };
        STATE.records = ded.records;
        Log.info('veri çıkarımı', added.length + ' kayıt eklendi, ' + ded.duplicates + ' mükerrer birleşti');
        recompute();
      } else {
        Log.warn('veri çıkarımı', 'Hiç kayıt çıkarılamadı. Sonuç sayfasında olduğunuzdan emin olun ya da dışa aktarım dosyası içe aktarın.');
      }
    });
  });

  /* ================= kayit tablosu ================= */
  function renderRecords() {
    var stats = $('#recStats'); stats.innerHTML = '';
    var A = STATE.analysis;
    if (A) {
      [['Kayıt', A.summary.kayitSayisi], ['Yıl aralığı', A.summary.yilAraligi], ['Toplam atıf', A.summary.toplamAtif],
      ['h indeksi', A.summary.hIndeksi], ['Farklı yazar', A.summary.farkliYazar], ['Farklı dergi', A.summary.farkliDergi],
      ['Farklı ülke', A.summary.farkliUlke], ['Açık erişim %', A.summary.acikErisimOrani]].forEach(function (p) {
        var d = el('div', 'stat');
        d.appendChild(el('b', null, String(p[1])));
        d.appendChild(el('span', null, p[0]));
        stats.appendChild(d);
      });
    }
    var q = U.normKey($('#recSearch').value || '');
    var sortBy = $('#recSort').value;
    var list = STATE.records.filter(function (r) {
      if (!q) return true;
      return U.normKey([r.title, (r.authors || []).map(function (a) { return a.name; }).join(' '), r.journal].join(' ')).indexOf(q) >= 0;
    });
    list = list.slice().sort(function (a, b) {
      if (sortBy === 'cites') return (b.citedBy || 0) - (a.citedBy || 0);
      if (sortBy === 'title') return String(a.title).localeCompare(String(b.title), 'tr');
      return (b.year || 0) - (a.year || 0);
    }).slice(0, 300);

    var head = ['#', 'Yıl', 'Başlık', 'Yazarlar', 'Dergi', 'Tür', 'Atıf', 'Ülke', 'DOI', 'Kaynak'];
    var thead = $('#recTable thead'), tbody = $('#recTable tbody');
    thead.innerHTML = '<tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>';
    tbody.innerHTML = list.map(function (r, i) {
      var au = (r.authors || []).map(function (a) { return a.name; }).slice(0, 3).join('; ') + ((r.authors || []).length > 3 ? ' vd.' : '');
      return '<tr><td class="num">' + (i + 1) + '</td><td class="num">' + (r.year || '') + '</td>' +
        '<td>' + escapeHtml(String(r.title).slice(0, 190)) + '</td>' +
        '<td>' + escapeHtml(au) + '</td>' +
        '<td>' + escapeHtml(String(r.journal || '').slice(0, 60)) + '</td>' +
        '<td>' + escapeHtml(r.type || '') + '</td>' +
        '<td class="num">' + (r.citedBy || 0) + '</td>' +
        '<td>' + escapeHtml((r.countries || []).slice(0, 3).join(', ')) + '</td>' +
        '<td>' + (r.doi ? '<a href="https://doi.org/' + escapeHtml(r.doi) + '" target="_blank" rel="noopener">' + escapeHtml(r.doi) + '</a>' : '') + '</td>' +
        '<td>' + escapeHtml((r.sources || []).join(', ')) + '</td></tr>';
    }).join('');
  }
  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  $('#recSearch').addEventListener('input', renderRecords);
  $('#recSort').addEventListener('change', renderRecords);

  /* ================= analiz gorunumu ================= */
  function tableHtml(head, rows) {
    return '<div class="tablewrap"><table><thead><tr>' + head.map(function (h) { return '<th>' + escapeHtml(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + escapeHtml(c) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function notes(list) {
    return (list || []).map(function (x) { return '<p class="note">' + escapeHtml(x) + '</p>'; }).join('');
  }

  function renderAnalysis() {
    var box = $('#analysisOut');
    var A = STATE.analysis;
    if (!A) { box.innerHTML = '<p class="hint">Henüz analiz yok. Tarama yapın ya da dosya içe aktarın.</p>'; return; }
    var h = [];

    var R = STATE.readiness;
    if (R) {
      var renk = R.toplamPuan >= 95 ? '#1a7f4b' : (R.toplamPuan >= 80 ? '#2e5496' : (R.toplamPuan >= 60 ? '#b06f00' : '#b32424'));
      h.push('<div class="anblock"><h3>Bibliyometrik yeterlilik puanı</h3>' +
        '<div class="statgrid"><div class="stat" style="grid-column:span 2"><b style="color:' + renk + '">' +
        R.toplamPuan + ' / 100</b><span>' + escapeHtml(R.seviye) + '</span></div></div>' +
        tableHtml(['Boyut', 'Puan', 'Ağırlık', 'Ölçülen', 'Ölçüt'],
          R.boyutlar.map(function (b) { return [b.boyut, b.puan, b.agirlik, b.olculen, b.olcut]; })) +
        '<h3 style="margin-top:14px">Hangi analiz yapılabilir</h3>' +
        tableHtml(['Analiz', 'Durum'], R.analizIzinleri.map(function (x) { return [x.analiz, x.durum]; })) +
        (R.recete.length ? '<h3 style="margin-top:14px">Eksikleri kapatma reçetesi</h3>' +
          tableHtml(['Kazanç', 'Boyut', 'Yapılacak'], R.recete.map(function (x) { return [x.kazanc, x.boyut, x.yapilacak]; })) : '') +
        '</div>');
    }
    if (A.health && A.health.length) {
      h.push('<div class="anblock"><h3>Derlem sağlığı denetimi</h3>' +
        tableHtml(['Düzey', 'Bulgu'], A.health.map(function (x) { return [x.duzey, x.uyari]; })) +
        notes(IN.saglik(A)) + '</div>');
    }

    if (A.health && A.health.length) {
      h.push('<div class="anblock"><h3>Derlem sağlığı</h3>' +
        A.health.map(function (w) {
          var col = w.duzey === 'Kritik' ? '#b32424' : (w.duzey === 'Uyarı' ? '#b06f00' : '#5d6b7f');
          return '<p class="note" style="color:' + col + '"><b>' + escapeHtml(w.duzey) + ':</b> ' + escapeHtml(w.uyari) + '</p>';
        }).join('') + '</div>');
    }
    h.push('<div class="anblock"><h3>Özet göstergeler</h3><div class="statgrid">' +
      [['Kayıt', A.summary.kayitSayisi], ['Yıl aralığı', A.summary.yilAraligi], ['Toplam atıf', A.summary.toplamAtif],
      ['Yayın başına atıf', A.summary.yayinBasinaAtif], ['h indeksi', A.summary.hIndeksi], ['g indeksi', A.summary.gIndeksi],
      ['Yıllık büyüme %', A.summary.yillikBuyumeOrani], ['Atıfsız yayın %', A.summary.atifsizYayinOrani],
      ['Farklı yazar', A.summary.farkliYazar], ['Yayın başına yazar', A.summary.yayinBasinaYazar],
      ['İşbirliği indeksi', A.collaboration.isbirligiIndeksi], ['Uluslararası işbirliği %', A.collaboration.uluslararasiIsbirligiOrani]]
        .map(function (p) { return '<div class="stat"><b>' + p[1] + '</b><span>' + p[0] + '</span></div>'; }).join('') + '</div>' + notes(IN.ozet(A, STATE.records)) + '</div>');

    h.push('<div class="anblock"><h3>Yıllık üretim</h3>' + svgBox('yillik') +
      tableHtml(['Yıl', 'Yayın', 'Birikimli', 'Atıf', 'Yayın başına atıf', 'Pay %'],
        A.annual.map(function (a) { return [a.yil, a.yayin, a.birikimli, a.atif, a.yayinBasinaAtif, a.pay]; })) + notes(IN.yillik(A)) + '</div>');

    h.push('<div class="anblock"><h3>En üretken yazarlar</h3>' + svgBox('yazar') +
      tableHtml(['Yazar', 'Yayın', 'Atıf', 'Yayın başına atıf', 'h', 'İlk yıl', 'Son yıl', 'Kurum'],
        A.authors.slice(0, 25).map(function (a) { return [a.yazar, a.yayin, a.atif, a.yayinBasinaAtif, a.hIndeksi, a.ilkYil, a.sonYil, a.kurum]; })) + notes(IN.yazar(A)) + '</div>');

    h.push('<div class="anblock"><h3>En üretken dergiler</h3>' + svgBox('dergi') + svgBox('bradford') +
      tableHtml(['Dergi', 'Yayın', 'Atıf', 'h', 'Yayınevi'],
        A.sources.slice(0, 20).map(function (s) { return [s.dergi, s.yayin, s.atif, s.hIndeksi, s.yayinevi]; })) + notes(IN.dergi(A)) + '</div>');

    h.push('<div class="anblock"><h3>Ülkeler ve işbirliği</h3>' + svgBox('ulke') + svgBox('agulke') +
      tableHtml(['Ülke', 'Yayın', 'Atıf', 'h', 'SCP', 'MCP', 'MCP %'],
        A.countries.slice(0, 20).map(function (c) { return [c.ulke, c.yayin, c.atif, c.hIndeksi, c.SCP, c.MCP, c.MCPorani]; })) + notes(IN.ulke(A).concat(IN.isbirligi(A))) + '</div>');

    h.push('<div class="anblock"><h3>Kurumlar</h3>' + svgBox('kurum') +
      tableHtml(['Kurum', 'Yayın', 'Atıf', 'h'],
        A.institutions.slice(0, 20).map(function (c) { return [c.kurum, c.yayin, c.atif, c.hIndeksi]; })) + notes(IN.kurum(A)) + '</div>');

    h.push('<div class="anblock"><h3>Anahtar sözcükler</h3>' + svgBox('anahtar') + svgBox('agkelime') +
      tableHtml(['Terim', 'Sıklık', 'Pay %'],
        A.keywords.slice(0, 30).map(function (k) { return [k.anahtarSozcuk, k.sikllik, k.pay]; })) + notes(IN.anahtar(A)) + '</div>');

    if (A.networks && A.networks.coword && A.networks.coword.warning) {
      h.push('<div class="anblock"><h3>Ağ uyarısı</h3><p class="note" style="color:#b32424">' +
        escapeHtml(A.networks.coword.warning) + '</p></div>');
    }
    if (A.networks && A.networks.coword && A.networks.coword.clusters.length) {
      h.push('<div class="anblock"><h3>Ortak kelime kümeleri ve stratejik diyagram</h3>' + svgBox('stratejik') +
        tableHtml(['Küme', 'Terim sayısı', 'Sıklık', 'Merkezilik', 'Yoğunluk', 'Çeyrek', 'Terimler'],
          A.networks.coword.clusters.map(function (c) { return [c.id, c.size, c.freq, c.centrality, c.density, c.quadrant, c.terms.slice(0, 12).join(', ')]; })) + notes(IN.kume(A)) + '</div>');
    }

    if (A.keywordTrend && A.keywordTrend.length) {
      h.push('<div class="anblock"><h3>Tematik eğilim</h3>' +
        tableHtml(['Dönem', 'Yayın', 'Öne çıkan terimler'],
          A.keywordTrend.map(function (t) { return [t.donem, t.yayin, t.terimler]; })) + notes(IN.egilim(A)) + '</div>');
    }

    h.push('<div class="anblock"><h3>Lotka yasası</h3>' + svgBox('lotka') +
      tableHtml(['Yayın sayısı', 'Yazar sayısı', 'Pay %', 'Ters kare beklentisi'],
        A.lotka.rows.slice(0, 12).map(function (r) { return [r.docs, r.authors, r.share, r.theoretical]; })) + notes(IN.lotka(A).concat(IN.bradford(A))) + '</div>');

    if (A.rpysPeaks && A.rpysPeaks.length) {
      h.push('<div class="anblock"><h3>RPYS tepe yılları</h3>' + svgBox('rpys') +
        tableHtml(['Yıl', 'Referans sayısı', '5 yıl medyanı', 'Sapma'],
          A.rpysPeaks.slice(0, 15).map(function (r) { return [r.yil, r.referansSayisi, r.medyan5Yil, r.sapma]; })) + notes(IN.rpys(A)) + '</div>');
    }
    if (A.topReferences && A.topReferences.length) {
      h.push('<div class="anblock"><h3>En çok atıf alan referanslar</h3>' +
        tableHtml(['Başlık veya kimlik', 'Yıl', 'Derlem içi atıf'],
          A.topReferences.slice(0, 25).map(function (r) { return [r.baslik || r.referans, r.yil, r.derlemIciAtif]; })) + '</div>');
    }
    if (A.coupling && A.coupling.length) {
      h.push('<div class="anblock"><h3>Kaynakça eşleşmesi (en güçlü çiftler)</h3>' +
        tableHtml(['Belge 1', 'Belge 2', 'Ortak referans', 'Salton'],
          A.coupling.slice(0, 20).map(function (c) { return [c.belge1, c.belge2, c.ortakReferans, c.salton]; })) + notes(IN.eslesme(A)) + '</div>');
    }

    h.push('<div class="anblock"><h3>En çok atıf alan yayınlar</h3>' +
      tableHtml(['Başlık', 'Yıl', 'Dergi', 'Atıf', 'Yıllık atıf'],
        A.topDocs.slice(0, 25).map(function (d) { return [d.baslik, d.yil, d.dergi, d.atif, d.yillikAtif]; })) + '</div>');

    if (chartById('agyazar')) h.push('<div class="anblock"><h3>Ortak yazarlık ağı</h3>' + svgBox('agyazar') +
      '<p class="note">Kopuk bileşenler birbirinden bağımsız çalışan araştırma öbeklerini gösterir.</p></div>');
    if (chartById('tur') || chartById('erisim')) h.push('<div class="anblock"><h3>Belge türü ve erişim</h3>' + svgBox('tur') + svgBox('erisim') + '</div>');
    h.push('<div class="anblock"><h3>Veri kalitesi</h3>' +
      tableHtml(['Alan', 'Kapsam %'], [
        ['Öz', A.quality.ozetKapsami], ['Anahtar sözcük', A.quality.anahtarSozcukKapsami],
        ['Referans listesi', A.quality.referansKapsami], ['DOI', A.quality.doiKapsami],
        ['Kurum', A.quality.kurumKapsami], ['Ülke', A.quality.ulkeKapsami], ['Yıl', A.quality.yilKapsami]]) + notes(IN.kalite(A)) + '</div>');

    box.innerHTML = h.join('');
    bindFigureButtons(box);
  }

  function bindFigureButtons(box) {
    Array.prototype.slice.call(box.querySelectorAll('[data-svg]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = chartById(b.dataset.svg);
        if (c) download(c.id + '.svg', c.svg, 'image/svg+xml');
      });
    });
    Array.prototype.slice.call(box.querySelectorAll('[data-png]')).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = chartById(b.dataset.png);
        if (!c) return;
        var sc = Number(($('#pngScale') || {}).value) || 3;
        svgToPng(c.svg, sc).then(function (r) { download(c.id + '.png', r.png, 'image/png'); })
          .catch(function (e) { Log.error('şekil', 'PNG üretilemedi', e.message); alert('PNG üretilemedi: ' + e.message); });
      });
    });
  }

  /* ================= sekil yardimcilari ================= */
  function chartById(id) {
    for (var i = 0; i < STATE.charts.length; i++) if (STATE.charts[i].id === id) return STATE.charts[i];
    return null;
  }

  function svgBox(id) {
    var c = chartById(id);
    if (!c) return '';
    return '<div class="figure" data-fig="' + id + '">' + c.svg +
      '<div class="figbar"><span>' + escapeHtml(c.title) + '</span>' +
      '<button class="btn small ghost" data-svg="' + id + '">SVG</button>' +
      '<button class="btn small ghost" data-png="' + id + '">PNG</button></div></div>';
  }

  /* SVG dizesini PNG'ye cevirir. Tarayici tuvalini kullanir; basarisiz olursa reddeder. */
  function svgToPng(svg, scale) {
    scale = scale || 3;
    return new Promise(function (res, rej) {
      var m = svg.match(/width="(\d+)" height="(\d+)"/);
      var w = m ? Number(m[1]) : 720, h = m ? Number(m[2]) : 360;
      var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      var to = setTimeout(function () { URL.revokeObjectURL(url); rej(new Error('SVG çizimi zaman aşımına uğradı')); }, 12000);
      img.onload = function () {
        clearTimeout(to);
        try {
          var cv = document.createElement('canvas');
          cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) {
            if (!b) { rej(new Error('Tuval boş döndü')); return; }
            b.arrayBuffer().then(function (ab) { res({ png: new Uint8Array(ab), w: w, h: h }); }, rej);
          }, 'image/png');
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      img.onerror = function () { clearTimeout(to); URL.revokeObjectURL(url); rej(new Error('SVG görsele çevrilemedi')); };
      img.src = url;
    });
  }

  /* Butun sekilleri PNG'ye cevirir. Tek tek basarisizliklar atlanir. */
  function rasterizeAll(scale, onProgress) {
    var out = {}, list = STATE.charts.slice();
    return list.reduce(function (chain, c, i) {
      return chain.then(function () {
        return svgToPng(c.svg, scale).then(function (r) {
          out[c.id] = r;
          if (onProgress) onProgress(i + 1, list.length);
        }).catch(function (e) {
          Log.warn('şekil', c.id + ' PNG\'ye çevrilemedi, rapora tablo olarak girecek', e.message);
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  /* ================= cikti ================= */
  function download(name, data, mime) {
    var blob = data instanceof Uint8Array ? new Blob([data], { type: mime }) : new Blob([data], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    Log.ok('çıktı', name + ' indirildi');
  }

  function stamp() {
    var d = new Date();
    function z(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes());
  }

  function buildMeta() {
    var plan = buildPlan();
    var q = S.previewQueries(plan);
    var srcNames = S.list.filter(function (s) { return STATE.selectedSources[s.id]; }).map(function (s) { return s.label; }).join('; ');
    var methodObj = {
      kaynaklar: srcNames || 'içe aktarma',
      terimler: plan.rows.map(function (r) { return r.op + ' ' + r.field + ':' + r.text + (r.exact ? ' [tam ifade]' : ''); }).join(' | '),
      openalexSuzgeci: q.openalex,
      wosSorgusu: q.wos,
      scopusSorgusu: q.scopus,
      europePmcSorgusu: q.epmc,
      yilAraligi: (plan.yearFrom || '-') + ' - ' + (plan.yearTo || '-'),
      belgeTurleri: plan.docTypes.join(', ') || 'sınırlama yok',
      diller: plan.languages.join(', ') || 'sınırlama yok',
      enAzAtif: plan.minCites,
      yalnizcaAcikErisim: plan.oaOnly ? 'evet' : 'hayır',
      ulkeSuzgeci: plan.countryFilter || 'yok',
      kaynakBasinaUstSinir: plan.maxRecords,
      siralama: plan.sort,
      tekillestirme: $('#optDedupe').checked ? 'DOI ve normalize başlık' : 'kapalı',
      sikiDogrulama: $('#optStrict').checked ? 'açık' : 'kapalı',
      referansYiliCozumleme: $('#optRefYears').checked ? 'açık' : 'kapalı',
      onArkaMaddeElemesi: ($('#optFrontMatter') && $('#optFrontMatter').checked) ? 'açık' : 'kapalı',
      openalexIleTamamlama: ($('#optEnrich') && $('#optEnrich').checked)
        ? ('açık' + (STATE.enrich ? ' (' + STATE.enrich.doldurulan + ' kayıt tamamlandı)' : '')) : 'kapalı',
      disiplinEtiketiAyiklamasi: ($('#optDropDisc') && $('#optDropDisc').checked) ? 'açık' : 'kapalı',
      anahtarSozcukKaynagi: ($('#optDbKw') && $('#optDbKw').checked)
        ? 'yazar anahtar sözcükleri ve veri tabanı türetimli terimler'
        : 'yalnızca yazar anahtar sözcükleri',
      agEsikleri: 'ortak kelime en az ' + $('#kwMinFreq').value + ', en çok ' + $('#kwMaxNodes').value + ' düğüm; ortak yazarlık en az ' + $('#auMinFreq').value,
      kumelemeAlgoritmasi: 'etiket yayılımı (label propagation)',
      aracSurumu: 'Bibliyometrik Tarama Aracı 2.3.0',
      calistirmaTarihi: new Date().toISOString(),
      toplamKayit: STATE.records.length,
      prismaAkisi: STATE.prisma ? ('tanımlanan ' + STATE.prisma.tanimlanan + '; mükerrer ' + (STATE.prisma.mukerrer || 0) +
        '; ölçütlerle elenen ' + (STATE.prisma.tanimlanan - STATE.prisma.suzgecSonrasi) +
        '; dahil edilen ' + (STATE.prisma.dahilEdilen || STATE.records.length)) : '-',
      derlemdeGozlenenYilAraligi: (STATE.analysis && STATE.analysis.summary) ? STATE.analysis.summary.yilAraligi : '-'
    };
    var methodRows = [['Parametre', 'Değer']].concat(Object.keys(methodObj).map(function (k) { return [k, String(methodObj[k])]; }));
    var logRows = Log.entries.slice(-800).map(function (e) { return [e.ts, e.level, e.source, e.message, e.detail]; });
    return {
      tarih: new Date().toISOString().slice(0, 19).replace('T', ' '),
      methodObj: methodObj, methodRows: methodRows, logRows: logRows,
      readiness: STATE.readiness || null,
      prisma: STATE.prisma || null
    };
  }

  $$('[data-export]').forEach(function (b) {
    b.addEventListener('click', function () {
      var kind = b.dataset.export;
      if (!STATE.records.length && kind !== 'session') { alert('Önce kayıt toplayın ya da dosya içe aktarın.'); return; }
      var A = STATE.analysis || AN.run(STATE.records, analysisOpts());
      var meta = buildMeta();
      var s = stamp();
      var scale = Number(($('#pngScale') || {}).value) || 3;
      try {
        if (kind === 'xlsx') download('bibliyometrik-analiz-' + s + '.xlsx', X.buildXlsx(X.buildSheets(STATE.records, A, meta)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        else if (kind === 'docx') {
          var withFig = $('#optFigures') && $('#optFigures').checked && STATE.charts.length;
          if (!withFig) {
            download('bibliyometrik-rapor-' + s + '.docx', X.buildDocx(X.buildReportBlocks(STATE.records, A, meta, {})), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
          } else {
            b.disabled = true;
            var lbl = b.textContent;
            b.textContent = 'şekiller hazırlanıyor…';
            rasterizeAll(scale, function (i, n) { b.textContent = 'şekil ' + i + ' / ' + n; }).then(function (figs) {
              download('bibliyometrik-rapor-' + s + '.docx', X.buildDocx(X.buildReportBlocks(STATE.records, A, meta, figs)), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
              Log.ok('çıktı', Object.keys(figs).length + ' şekil rapora gömüldü');
            }).catch(function (e) {
              Log.error('çıktı', 'Şekilli rapor üretilemedi, şekilsiz sürüm indiriliyor', e.message);
              download('bibliyometrik-rapor-' + s + '.docx', X.buildDocx(X.buildReportBlocks(STATE.records, A, meta, {})), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
            }).then(function () { b.disabled = false; b.textContent = lbl; });
          }
        }
        else if (kind === 'svgzip') {
          if (!STATE.charts.length) { alert('Önce analiz üretin.'); return; }
          download('bibliyometrik-sekiller-' + s + '.zip', X.buildSvgZip(STATE.charts), 'application/zip');
        }
        else if (kind === 'pngzip') {
          if (!STATE.charts.length) { alert('Önce analiz üretin.'); return; }
          var lbl2 = b.textContent; b.disabled = true;
          rasterizeAll(scale, function (i, n) { b.textContent = 'şekil ' + i + ' / ' + n; }).then(function (figs) {
            var files = STATE.charts.filter(function (c) { return figs[c.id]; }).map(function (c, i) {
              var nn = (i + 1) < 10 ? '0' + (i + 1) : String(i + 1);
              return { name: nn + '-' + c.id + '.png', data: figs[c.id].png };
            });
            if (!files.length) { alert('Hiçbir şekil PNG\'ye çevrilemedi.'); return; }
            download('bibliyometrik-sekiller-png-' + s + '.zip', BT.zip.makeZip(files), 'application/zip');
          }).catch(function (e) {
            Log.error('çıktı', 'PNG paketi üretilemedi', e.message);
          }).then(function () { b.disabled = false; b.textContent = lbl2; });
        }
        else if (kind === 'aijson') download('bibliyometrik-yz-' + s + '.json', X.toAiJson(STATE.records, A, meta), 'application/json');
        else if (kind === 'jsonl') download('bibliyometrik-kayitlar-' + s + '.jsonl', X.toJsonl(STATE.records), 'application/jsonl');
        else if (kind === 'aimd') download('bibliyometrik-ozet-' + s + '.md', X.toAiMarkdown(STATE.records, A, meta), 'text/markdown');
        else if (kind === 'csv') download('bibliyometrik-kayitlar-' + s + '.csv', X.toCsv(X.recordRows(STATE.records)), 'text/csv');
        else if (kind === 'ris') download('bibliyometrik-' + s + '.ris', X.toRis(STATE.records), 'application/x-research-info-systems');
        else if (kind === 'bib') download('bibliyometrik-' + s + '.bib', X.toBibtex(STATE.records), 'application/x-bibtex');
        else if (kind === 'wos') download('bibliyometrik-wos-' + s + '.txt', X.toWosPlain(STATE.records), 'text/plain');
        else if (kind === 'vosmap' || kind === 'vosnet') {
          var net = A.networks && A.networks[$('#vosNet').value];
          if (!net || !net.nodes.length) { alert('Seçilen ağ boş. Eşik değerlerini düşürüp yeniden hesaplayın.'); return; }
          var v = X.toVosviewer(net);
          if (kind === 'vosmap') download('vos-' + $('#vosNet').value + '-map-' + s + '.txt', v.map, 'text/plain');
          else download('vos-' + $('#vosNet').value + '-network-' + s + '.txt', v.network, 'text/plain');
        }
        else if (kind === 'session') {
          download('bibtool-oturum-' + s + '.json', JSON.stringify({ __bibtool_session: 1, tarih: meta.tarih, meta: meta.methodObj, records: STATE.records }), 'application/json');
        }
      } catch (e) {
        Log.error('çıktı', kind + ' üretilemedi', e.message + ' ' + (e.stack || '').slice(0, 200));
        alert('Çıktı üretilemedi: ' + e.message);
      }
    });
  });

  $('#saveSession').addEventListener('click', function () {
    store.set({ bt_records: STATE.records, bt_ui: collectUi() }).then(function () {
      Log.ok('oturum', STATE.records.length + ' kayıt tarayıcıya kaydedildi');
      alert('Oturum kaydedildi.');
    });
  });
  $('#loadSession').addEventListener('click', function () {
    store.get(['bt_records', 'bt_ui']).then(function (o) {
      if (o.bt_records && o.bt_records.length) {
        STATE.records = o.bt_records;
        if (o.bt_ui) applyUi(o.bt_ui);
        recompute();
        Log.ok('oturum', STATE.records.length + ' kayıt geri yüklendi');
      } else Log.warn('oturum', 'Kayıtlı oturum bulunamadı');
    });
  });

  /* ================= ayarlar ================= */
  function readCfg() {
    STATE.cfg = {
      mail: $('#cfgMail').value.trim(),
      openalexKey: $('#cfgOpenalex').value.trim(),
      s2Key: $('#cfgS2').value.trim(),
      wosKey: $('#cfgWos').value.trim(),
      wosMode: $('#cfgWosMode').value,
      wosDb: $('#cfgWosDb').value,
      scopusKey: $('#cfgScopus').value.trim(),
      scopusToken: $('#cfgScopusToken').value.trim(),
      scopusView: $('#cfgScopusView').value,
      refYearCap: Number($('#cfgRefCap').value) || 25000
    };
  }
  function writeCfg() {
    $('#cfgMail').value = STATE.cfg.mail || '';
    $('#cfgOpenalex').value = STATE.cfg.openalexKey || '';
    $('#cfgS2').value = STATE.cfg.s2Key || '';
    $('#cfgWos').value = STATE.cfg.wosKey || '';
    $('#cfgWosMode').value = STATE.cfg.wosMode || 'starter';
    $('#cfgWosDb').value = STATE.cfg.wosDb || 'WOS';
    $('#cfgScopus').value = STATE.cfg.scopusKey || '';
    $('#cfgScopusToken').value = STATE.cfg.scopusToken || '';
    $('#cfgScopusView').value = STATE.cfg.scopusView || 'STANDARD';
    $('#cfgRefCap').value = STATE.cfg.refYearCap || 25000;
  }
  $('#saveCfg').addEventListener('click', function () {
    readCfg();
    store.set({ bt_cfg: STATE.cfg }).then(function () {
      $('#cfgMsg').textContent = 'Kaydedildi · ' + new Date().toLocaleTimeString('tr-TR');
      Log.ok('ayarlar', 'Ayarlar kaydedildi');
    });
  });
  $('#resetCfg').addEventListener('click', function () {
    if (!confirm('Bütün anahtarlar silinsin mi?')) return;
    STATE.cfg = { mail: '', openalexKey: '', s2Key: '', wosKey: '', wosMode: 'starter', wosDb: 'WOS', scopusKey: '', scopusToken: '', scopusView: 'STANDARD', refYearCap: 25000 };
    writeCfg(); store.set({ bt_cfg: STATE.cfg });
    $('#cfgMsg').textContent = 'Sıfırlandı';
  });

  /* ================= arayuz durumu ================= */
  function collectUi() {
    return {
      rows: readTermRows(),
      yearFrom: $('#yearFrom').value, yearTo: $('#yearTo').value,
      maxRecords: $('#maxRecords').value, pageSize: $('#pageSize').value, sort: $('#sort').value,
      minCites: $('#minCites').value, countryFilter: $('#countryFilter').value, oaOnly: $('#oaOnly').checked,
      docTypes: STATE.docTypes, langs: STATE.langs, sources: STATE.selectedSources,
      optDedupe: $('#optDedupe').checked, optStrict: $('#optStrict').checked,
      optEnrich: $('#optEnrich') ? $('#optEnrich').checked : true,
      optDropDisc: $('#optDropDisc') ? $('#optDropDisc').checked : true,
      knn: ($('#knn') || {}).value,
      optRefYears: $('#optRefYears').checked, optTopics: $('#optTopics').checked, optInstNet: $('#optInstNet').checked,
      optFrontMatter: $('#optFrontMatter') ? $('#optFrontMatter').checked : true,
      optFilterAll: $('#optFilterAll') ? $('#optFilterAll').checked : true,
      optDbKw: $('#optDbKw') ? $('#optDbKw').checked : true,
      kwMinFreq: $('#kwMinFreq').value, kwMaxNodes: $('#kwMaxNodes').value, auMinFreq: $('#auMinFreq').value, periods: $('#periods').value
    };
  }
  function applyUi(u) {
    if (!u) return;
    $('#termRows').innerHTML = '';
    (u.rows && u.rows.length ? u.rows : [{}]).forEach(function (r) { addTermRow(r); });
    ['yearFrom', 'yearTo', 'maxRecords', 'pageSize', 'sort', 'minCites', 'countryFilter',
      'kwMinFreq', 'kwMaxNodes', 'auMinFreq', 'periods', 'knn'].forEach(function (k) {
        if (u[k] !== undefined && $('#' + k)) $('#' + k).value = u[k];
      });
    ['oaOnly', 'optDedupe', 'optStrict', 'optRefYears', 'optTopics', 'optInstNet', 'optFrontMatter', 'optDbKw', 'optFilterAll'].forEach(function (k) {
      if (u[k] !== undefined && $('#' + k)) $('#' + k).checked = !!u[k];
    });
    STATE.docTypes = u.docTypes || []; STATE.langs = u.langs || [];
    if (u.sources) STATE.selectedSources = u.sources;
    renderChips($('#docTypes'), DOC_TYPES, STATE.docTypes);
    renderChips($('#langs'), LANGS, STATE.langs);
    renderSources();
  }

  /* ================= gunluk ================= */
  function renderLog() {
    var lvl = $('#logLevel').value;
    var rows = Log.entries.slice(-600).filter(function (e) {
      if (!lvl) return true;
      if (lvl === 'HATA') return e.level === 'HATA';
      return e.level === 'HATA' || e.level === 'UYARI';
    }).reverse();
    $('#logTable tbody').innerHTML = rows.map(function (e) {
      return '<tr><td>' + e.ts.slice(11, 19) + '</td><td class="lvl-' + e.level + '">' + e.level + '</td><td>' +
        escapeHtml(e.source) + '</td><td>' + escapeHtml(e.message) + '</td><td>' + escapeHtml(String(e.detail).slice(0, 300)) + '</td></tr>';
    }).join('');
    $('#logBadge').textContent = String(Log.entries.length);
  }
  Log.onEntry(function () { renderLog(); });
  $('#logLevel').addEventListener('change', renderLog);
  $('#clearLog').addEventListener('click', function () { Log.clear(); renderLog(); });
  $('#copyLog').addEventListener('click', function () {
    var t = Log.entries.map(function (e) { return [e.ts, e.level, e.source, e.message, e.detail].join('\t'); }).join('\n');
    navigator.clipboard.writeText(t).then(function () { alert('Günlük panoya kopyalandı (' + Log.entries.length + ' satır).'); });
  });

  /* ================= baslangic ================= */
  function init() {
    renderChips($('#docTypes'), DOC_TYPES, STATE.docTypes);
    renderChips($('#langs'), LANGS, STATE.langs);
    renderSources();
    addTermRow(); addTermRow();
    var y = new Date().getFullYear();
    $('#yearTo').placeholder = String(y);
    store.get(['bt_cfg', 'bt_ui']).then(function (o) {
      if (o.bt_cfg) { STATE.cfg = Object.assign(STATE.cfg, o.bt_cfg); writeCfg(); }
      if (o.bt_ui) applyUi(o.bt_ui);
      if (!STATE.cfg.openalexKey) {
        Log.warn('ayarlar', 'OpenAlex API anahtarı girilmedi. Şubat 2026\'dan bu yana anahtar zorunludur; openalex.org/settings/api adresinden ücretsiz alınabilir.');
      }
      Log.info('sistem', 'Araç hazır. Sürüm 2.3.0');
      renderLog();
    });
    window.addEventListener('beforeunload', function () { store.set({ bt_ui: collectUi() }); });
    updateCounts();
  }
  init();

  /* hata ag denetimi */
  window.addEventListener('error', function (e) { Log.error('js', e.message, (e.filename || '') + ':' + (e.lineno || '')); });
  window.addEventListener('unhandledrejection', function (e) { Log.error('js', 'İşlenmemiş hata', String((e.reason && e.reason.message) || e.reason)); });
})();
