/* analysis.js - bibliyometrik analiz motoru
   Performans analizi + bilim haritalama + yasalar + ag kumeleme + RPYS */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util;

  /* ---------- yardimcilar ---------- */
  function tally(arr) {
    var m = Object.create(null);
    (arr || []).forEach(function (x) { if (x === undefined || x === null || x === '') return; m[x] = (m[x] || 0) + 1; });
    return m;
  }
  function sortedEntries(obj, n) {
    var e = Object.keys(obj).map(function (k) { return { key: k, n: obj[k] }; });
    e.sort(function (a, b) { return b.n - a.n || (a.key < b.key ? -1 : 1); });
    return n ? e.slice(0, n) : e;
  }
  function hIndex(cites) {
    var c = (cites || []).slice().sort(function (a, b) { return b - a; });
    var h = 0;
    for (var i = 0; i < c.length; i++) { if (c[i] >= i + 1) h = i + 1; else break; }
    return h;
  }
  function gIndex(cites) {
    var c = (cites || []).slice().sort(function (a, b) { return b - a; });
    var sum = 0, g = 0;
    for (var i = 0; i < c.length; i++) { sum += c[i]; if (sum >= (i + 1) * (i + 1)) g = i + 1; else break; }
    return g;
  }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
  function sum2(a) { return (a || []).reduce(function (x, y) { return x + y; }, 0); }
  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  /* ---------- birlikte gecme agi ---------- */
  function buildNetwork(docItems, opts) {
    opts = opts || {};
    var minFreq = opts.minFreq || 2;
    var maxNodes = opts.maxNodes || 120;

    var freq = Object.create(null);
    docItems.forEach(function (items) {
      U.uniq(items).forEach(function (it) { freq[it] = (freq[it] || 0) + 1; });
    });
    var keep = sortedEntries(freq).filter(function (e) { return e.n >= minFreq; }).slice(0, maxNodes);
    var keepSet = Object.create(null);
    keep.forEach(function (e) { keepSet[e.key] = 1; });

    var edges = Object.create(null);
    docItems.forEach(function (items) {
      var list = U.uniq(items).filter(function (i) { return keepSet[i]; }).sort();
      for (var i = 0; i < list.length; i++) {
        for (var j = i + 1; j < list.length; j++) {
          var k = list[i] + '\u0001' + list[j];
          edges[k] = (edges[k] || 0) + 1;
        }
      }
    });

    /* Ham birlikte gecme sayisi sik terimleri kayirdigi icin bag agirliklari
       birliktelik gucu (association strength) ile normallestirilir:
       s(i,j) = 2m * c(ij) / (c(i) * c(j)). VOSviewer'in kullandigi olcu budur.
       Kumeleme ve bag ayiklama normallestirilmis deger uzerinden yapilir,
       gorunen agirlik ise ham sayidir. */
    var toplamBelge = docItems.length || 1;
    var edgeList = Object.keys(edges).map(function (k) {
      var p = k.split('\u0001');
      var fa = freq[p[0]] || 1, fb = freq[p[1]] || 1;
      var c = edges[k];
      return { a: p[0], b: p[1], w: c, s: (2 * toplamBelge * c) / (fa * fb) };
    }).filter(function (e) { return e.w >= (opts.minEdge || 1); });
    edgeList.sort(function (x, y) { return y.s - x.s; });
    /* Omurga ag: her dugumun en guclu k bagi korunur. Yogun aglarda butun
       terimler birbirine baglandigi icin kumeleme tek kumeye coker; omurga
       cikarimi bu cokusu onler ve yapiyi gorunur kilar. */
    var kNN = opts.knn || 8;
    if (edgeList.length > (opts.maxEdges || 3000) || kNN) {
      var sayac = Object.create(null), omurga = [], secili = Object.create(null);
      edgeList.forEach(function (e) {
        var ka = sayac[e.a] || 0, kb = sayac[e.b] || 0;
        if (ka < kNN || kb < kNN) {
          var id = e.a + '\u0001' + e.b;
          if (secili[id]) return;
          secili[id] = 1;
          omurga.push(e);
          sayac[e.a] = ka + 1; sayac[e.b] = kb + 1;
        }
      });
      edgeList = omurga;
    }
    if (opts.maxEdges && edgeList.length > opts.maxEdges) edgeList = edgeList.slice(0, opts.maxEdges);

    var deg = Object.create(null), wdeg = Object.create(null);
    edgeList.forEach(function (e) {
      deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1;
      wdeg[e.a] = (wdeg[e.a] || 0) + e.w; wdeg[e.b] = (wdeg[e.b] || 0) + e.w;
    });

    var nodes = keep.map(function (e) {
      return { id: e.key, label: e.key, freq: e.n, degree: deg[e.key] || 0, strength: wdeg[e.key] || 0, cluster: 0 };
    });

    /* Etiket yayilimi (label propagation) ile kumeleme */
    var idx = Object.create(null);
    nodes.forEach(function (n, i) { n.cluster = i + 1; idx[n.id] = n; });
    var adj = Object.create(null);
    edgeList.forEach(function (e) {
      (adj[e.a] = adj[e.a] || []).push({ o: e.b, w: e.s });
      (adj[e.b] = adj[e.b] || []).push({ o: e.a, w: e.s });
    });
    var order = nodes.map(function (n) { return n.id; });
    for (var iter = 0; iter < 30; iter++) {
      var changed = 0;
      order.forEach(function (id) {
        var nb = adj[id] || [];
        if (!nb.length) return;
        var score = Object.create(null);
        nb.forEach(function (x) {
          var c = idx[x.o].cluster;
          score[c] = (score[c] || 0) + x.w;
        });
        var best = null, bv = -1;
        Object.keys(score).forEach(function (c) {
          if (score[c] > bv || (score[c] === bv && Number(c) < Number(best))) { bv = score[c]; best = c; }
        });
        if (best !== null && Number(best) !== idx[id].cluster) { idx[id].cluster = Number(best); changed++; }
      });
      if (!changed) break;
    }
    /* kume numaralarini 1..k olarak sıkıştır */
    var remap = Object.create(null), next = 1;
    nodes.sort(function (a, b) { return b.freq - a.freq; });
    nodes.forEach(function (n) {
      if (!remap[n.cluster]) remap[n.cluster] = next++;
      n.cluster = remap[n.cluster];
    });

    /* Callon merkezilik ve yogunluk */
    var clusters = Object.create(null);
    nodes.forEach(function (n) {
      var c = clusters[n.cluster] = clusters[n.cluster] || { id: n.cluster, nodes: [], intW: 0, intN: 0, extW: 0, freq: 0 };
      c.nodes.push(n.label); c.freq += n.freq;
    });
    edgeList.forEach(function (e) {
      var ca = idx[e.a].cluster, cb = idx[e.b].cluster;
      if (ca === cb) { clusters[ca].intW += e.s; clusters[ca].intN++; }
      else { clusters[ca].extW += e.s; clusters[cb].extW += e.s; }
    });
    var clusterList = Object.keys(clusters).map(function (k) {
      var c = clusters[k];
      return {
        id: c.id,
        label: c.nodes.slice(0, 3).join(' · '),
        size: c.nodes.length,
        freq: c.freq,
        terms: c.nodes.slice(0, 25),
        centrality: Math.round(c.extW * 10 * 100) / 100,
        density: Math.round((c.intN ? (c.intW / c.intN) : 0) * 100 * 100) / 100
      };
    }).sort(function (a, b) { return b.freq - a.freq; });

    /* Ceyrek atamasi yalnizca anlamli buyuklukteki kumeler uzerinden yapilir;
       iki terimlik obekler medyani asagi cekip haritayi yaniltir. */
    var anlamli = clusterList.filter(function (c) { return c.size >= 3; });
    var temel = anlamli.length >= 3 ? anlamli : clusterList;
    var medC = median(temel.map(function (c) { return c.centrality; }));
    var medD = median(temel.map(function (c) { return c.density; }));
    /* Beraberlik durumunda medyan karsilastirmasi butun kumeleri ayni ceyrege
       toplar. Bu yuzden ust yari, siralama uzerinden belirlenir. */
    var sirC = temel.slice().sort(function (a, b) { return b.centrality - a.centrality || b.freq - a.freq; });
    var sirD = temel.slice().sort(function (a, b) { return b.density - a.density || b.freq - a.freq; });
    var ustC = Object.create(null), ustD = Object.create(null);
    sirC.slice(0, Math.ceil(sirC.length / 2)).forEach(function (c) { ustC[c.id] = 1; });
    sirD.slice(0, Math.ceil(sirD.length / 2)).forEach(function (c) { ustD[c.id] = 1; });
    clusterList.forEach(function (c) {
      if (c.size < 3 && anlamli.length >= 3) { c.quadrant = 'Dağınık terim öbeği'; return; }
      var yuksekC = temel.length >= 4 ? !!ustC[c.id] : c.centrality >= medC;
      var yuksekD = temel.length >= 4 ? !!ustD[c.id] : c.density >= medD;
      c.quadrant = yuksekC
        ? (yuksekD ? 'Motor tema' : 'Temel ve enine tema')
        : (yuksekD ? 'Niş tema' : 'Yeni doğan veya kaybolan tema');
    });

    var warn = '';
    if (nodes.length > 20 && clusterList.length === 1) {
      warn = 'Ağ tek kümeye indi. Terimler birbirine fazla bağlı, bu genellikle disiplin düzeyi etiketlerin anahtar sözcük sayılmasından kaynaklanır. En az sıklık eşiğini yükseltin ya da veri tabanı türetimli terimleri kapatın.';
    } else if (nodes.length && anlamli.length < 3 && clusterList.length > nodes.length * 0.5) {
      warn = 'Ağ çok parçalı. Eşik değerlerini düşürüp yeniden hesaplamayı deneyin.';
    }
    return { nodes: nodes, edges: edgeList, clusters: clusterList, medianCentrality: medC, medianDensity: medD, warning: warn };
  }

  /* ---------- Lotka ---------- */
  function lotka(records, opts) {
    var per = Object.create(null);
    records.forEach(function (r) {
      var seen = Object.create(null);
      (r.authors || []).forEach(function (a) {
        if (!a || a.isOrg) return;
        var k = (opts && opts.resolveKey) ? opts.resolveKey(a) : U.authorKey(a.name);
        if (!k || seen[k]) return;
        seen[k] = 1;
        per[k] = (per[k] || 0) + 1;
      });
    });
    var dist = tally(Object.keys(per).map(function (k) { return per[k]; }));
    var rows = Object.keys(dist).map(function (k) { return { docs: Number(k), authors: dist[k] }; })
      .sort(function (a, b) { return a.docs - b.docs; });
    var totalAuthors = rows.reduce(function (s, r) { return s + r.authors; }, 0);
    rows.forEach(function (r) { r.share = U.pct(r.authors, totalAuthors); });

    /* log-log en kucuk kareler: log(y) = log(C) - n*log(x) */
    var pts = rows.filter(function (r) { return r.docs > 0 && r.authors > 0; });
    var n = pts.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
    pts.forEach(function (p) {
      var x = Math.log(p.docs), y = Math.log(p.authors);
      sx += x; sy += y; sxx += x * x; sxy += x * y;
    });
    var slope = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
    var intercept = n > 1 ? (sy - slope * sx) / n : 0;
    var ssTot = 0, ssRes = 0, my = n ? sy / n : 0;
    pts.forEach(function (p) {
      var x = Math.log(p.docs), y = Math.log(p.authors);
      var pred = intercept + slope * x;
      ssTot += Math.pow(y - my, 2); ssRes += Math.pow(y - pred, 2);
    });
    var single = (dist[1] || 0);
    rows.forEach(function (r) {
      r.theoretical = Math.round((single / Math.pow(r.docs, 2)) * 100) / 100; // ters kare beklentisi
    });
    return {
      rows: rows, totalAuthors: totalAuthors,
      exponent: Math.round(-slope * 1000) / 1000,
      constant: Math.round(Math.exp(intercept) * 100) / 100,
      r2: ssTot ? Math.round((1 - ssRes / ssTot) * 1000) / 1000 : 0,
      singleAuthorShare: U.pct(single, totalAuthors)
    };
  }

  /* ---------- Bradford ---------- */
  function bradford(records) {
    var j = tally(records.map(function (r) { return r.journal; }).filter(Boolean));
    var list = sortedEntries(j);
    var total = list.reduce(function (s, e) { return s + e.n; }, 0);
    var third = total / 3, cum = 0, zone = 1, rows = [], zoneCounts = [0, 0, 0], zoneJournals = [0, 0, 0];
    list.forEach(function (e, i) {
      cum += e.n;
      rows.push({ rank: i + 1, journal: e.key, articles: e.n, cumulative: cum, zone: zone });
      zoneCounts[zone - 1] += e.n; zoneJournals[zone - 1]++;
      if (cum >= third * zone && zone < 3) zone++;
    });
    return {
      rows: rows, totalArticles: total, totalJournals: list.length,
      zones: [1, 2, 3].map(function (z) {
        return { zone: z, journals: zoneJournals[z - 1], articles: zoneCounts[z - 1], share: U.pct(zoneCounts[z - 1], total) };
      }),
      coreJournals: rows.filter(function (r) { return r.zone === 1; }).map(function (r) { return r.journal; })
    };
  }

  /* ---------- ana calisma ---------- */
  function run(records, opts) {
    opts = opts || {};
    var TOP = opts.top || 25;
    var A = {};
    var years = records.map(function (r) { return r.year; }).filter(Boolean);
    var cites = records.map(function (r) { return r.citedBy || 0; });
    var now = new Date().getFullYear();

    /* --- ozet --- */
    /* Bazi veri tabanlarinda dergi ya da bolum adi yazar alanina duser
       ("Jurnal Penelitian Pendidikan IPA" -> "Pendidikan Ipa"). Derlemdeki
       dergi adlariyla karsilastirarak bu girdileri ayikliyoruz. */
    var journalKeys = Object.create(null);
    records.forEach(function (r) {
      if (!r.journal) return;
      var jk = U.normKey(r.journal);
      if (jk.split(' ').length >= 3) journalKeys[jk] = 1;
    });
    var journalList = Object.keys(journalKeys);
    var nameCache = Object.create(null);
    function looksLikeJournalPart(name) {
      var k = U.normKey(name);
      if (nameCache[k] !== undefined) return nameCache[k];
      var res = false;
      if (k.split(' ').length >= 2 && k.length >= 8) {
        for (var i = 0; i < journalList.length; i++) {
          if (journalList[i].indexOf(k) >= 0) { res = true; break; }
        }
      }
      nameCache[k] = res;
      return res;
    }
    var journalAuthorCount = 0;
    records.forEach(function (r) {
      (r.authors || []).forEach(function (a) {
        if (a && !a.isOrg && looksLikeJournalPart(a.name)) { a.isOrg = true; a.journalName = true; journalAuthorCount++; }
      });
    });

    function realAuthors(r) {
      return (r.authors || []).filter(function (a) { return a && a.name && !a.isOrg && U.authorKey(a.name); });
    }
    /* Ad anahtarlari derlem genelinde uzlastirilir: ORCID onceligi ve
       bas harfli yazimlarin tek adayla birlestirilmesi burada yapilir. */
    var resolveKey = U.buildKeyResolver(records);
    var authorAll = [];
    records.forEach(function (r) { realAuthors(r).forEach(function (a) { authorAll.push(a); }); });
    var uniqAuthors = Object.create(null);
    authorAll.forEach(function (a) { var k = resolveKey(a); if (k) uniqAuthors[k] = 1; });
    var orgAuthorCount = 0;
    records.forEach(function (r) { (r.authors || []).forEach(function (a) { if (a && a.isOrg) orgAuthorCount++; }); });

    A.summary = {
      kayitSayisi: records.length,
      yilAraligi: years.length ? Math.min.apply(null, years) + '-' + Math.max.apply(null, years) : '-',
      toplamAtif: cites.reduce(function (a, b) { return a + b; }, 0),
      yayinBasinaAtif: Math.round(mean(cites) * 100) / 100,
      ortancaAtif: median(cites),
      hIndeksi: hIndex(cites),
      gIndeksi: gIndex(cites),
      atifsizYayinOrani: U.pct(cites.filter(function (c) { return c === 0; }).length, records.length),
      farkliYazar: Object.keys(uniqAuthors).length,
      yayinBasinaYazar: Math.round((authorAll.length / Math.max(1, records.length)) * 100) / 100,
      kurumsalAdOlarakAyiklanan: orgAuthorCount,
      farkliDergi: Object.keys(tally(records.map(function (r) { return r.journal; }).filter(Boolean))).length,
      farkliKurum: 0, /* kurum normallestirmesinden sonra doldurulur */
      farkliKurumHamYazim: Object.keys(tally([].concat.apply([], records.map(function (r) { return r.institutions || []; })))).length,
      farkliUlke: Object.keys(tally([].concat.apply([], records.map(function (r) { return r.countries || []; })))).length,
      acikErisimOrani: U.pct(records.filter(function (r) { return r.isOA; }).length, records.length),
      ozetiOlanKayit: records.filter(function (r) { return (r.abstract || '').length > 40; }).length,
      anahtarSozcuguOlanKayit: records.filter(function (r) { return (r.keywords || []).length || (r.dbKeywords || []).length; }).length,
      referansListesiOlanKayit: records.filter(function (r) { return (r.references || []).length; }).length,
      doiOrani: U.pct(records.filter(function (r) { return r.doi; }).length, records.length)
    };

    /* --- yillik uretim --- */
    var byYear = tally(years);
    var yrs = Object.keys(byYear).map(Number).sort(function (a, b) { return a - b; });
    var cum = 0;
    A.annual = yrs.map(function (y) {
      var rs = records.filter(function (r) { return r.year === y; });
      var tc = rs.reduce(function (s, r) { return s + (r.citedBy || 0); }, 0);
      cum += byYear[y];
      return {
        yil: y, yayin: byYear[y], birikimli: cum, atif: tc,
        yayinBasinaAtif: Math.round((tc / byYear[y]) * 100) / 100,
        yillikOrtalamaAtif: Math.round((tc / byYear[y] / Math.max(1, now - y + 1)) * 100) / 100,
        pay: U.pct(byYear[y], records.length)
      };
    });
    /* Buyume orani yalnizca tamamlanmis yillar uzerinden hesaplanir: icinde
       bulunulan yil ve sonrasi eksik veri tasidigi icin orani carpitir. */
    var tamYillar = yrs.filter(function (y) { return y < now; });
    if (tamYillar.length > 1) {
      var f = byYear[tamYillar[0]], l = byYear[tamYillar[tamYillar.length - 1]], span = tamYillar.length - 1;
      A.summary.yillikBuyumeOrani = Math.round((Math.pow(l / Math.max(1, f), 1 / span) - 1) * 1000) / 10;
      A.summary.buyumeHesabiAraligi = tamYillar[0] + '-' + tamYillar[tamYillar.length - 1];
    } else { A.summary.yillikBuyumeOrani = 0; A.summary.buyumeHesabiAraligi = '-'; }

    /* --- yazarlar --- */
    var aMap = Object.create(null);
    records.forEach(function (r) {
      var seen = Object.create(null);
      realAuthors(r).forEach(function (au) {
        var k = resolveKey(au);
        if (!k || seen[k]) return;
        seen[k] = 1;
        var nm = au.name;
        var a = aMap[k] = aMap[k] || { ad: nm, np: 0, tc: 0, cites: [], yil: [], kurum: [], ulke: [], orcid: '', tekYazar: 0 };
        if (nm.length > a.ad.length) a.ad = nm;
        a.np++; a.tc += r.citedBy || 0; a.cites.push(r.citedBy || 0);
        if (r.year) a.yil.push(r.year);
        if (realAuthors(r).length === 1) a.tekYazar++;
        /* Kurum bilgisi once yazarin kendi bagliligindan alinir; yoksa
           kaydin kurum listesine dusulur ve bu durum belirsizlik tasir. */
        /* Kurum yalnizca yazarin kendi bagliligindan alinir. Kayit duzeyi kurum
           listesi ancak tek kurum varsa kullanilir; aksi hâlde hangi yazarin
           hangi kuruma bagli oldugu bilinmedigi icin bos birakilir. */
        if (au.affil && au.affil.length) a.kurum = a.kurum.concat(au.affil);
        else if ((r.institutions || []).length === 1) a.kurum = a.kurum.concat(r.institutions);
        if (au.countries && au.countries.length) a.ulke = a.ulke.concat(au.countries);
        else if ((r.countries || []).length === 1) a.ulke = a.ulke.concat(r.countries);
        if (au.orcid) a.orcid = au.orcid;
      });
    });
    var tumYazarUretim = Object.keys(aMap).map(function (k) { return aMap[k].np; }).sort(function (x, y) { return y - x; });
    A.authors = Object.keys(aMap).map(function (k) {
      var a = aMap[k];
      return {
        yazar: a.ad, adBelirsiz: U.isInitialKey(k) ? 'evet' : '', yayin: a.np, atif: a.tc,
        yayinBasinaAtif: Math.round((a.tc / a.np) * 100) / 100,
        hIndeksi: hIndex(a.cites), gIndeksi: gIndex(a.cites),
        ilkYil: a.yil.length ? Math.min.apply(null, a.yil) : '',
        sonYil: a.yil.length ? Math.max.apply(null, a.yil) : '',
        tekYazarliYayin: a.tekYazar,
        kurum: sortedEntries(tally(a.kurum), 2).map(function (e) { return e.key; }).join('; '),
        ulke: sortedEntries(tally(a.ulke), 2).map(function (e) { return e.key; }).join('; '),
        orcid: a.orcid
      };
    }).sort(function (x, y) { return y.yayin - x.yayin || y.atif - x.atif; }).slice(0, TOP * 4);

    /* --- dergiler --- */
    var jMap = Object.create(null);
    records.forEach(function (r) {
      if (!r.journal) return;
      var j = jMap[r.journal] = jMap[r.journal] || { np: 0, tc: 0, cites: [], yil: [], yayinevi: [] };
      j.np++; j.tc += r.citedBy || 0; j.cites.push(r.citedBy || 0);
      if (r.year) j.yil.push(r.year);
      if (r.publisher) j.yayinevi.push(r.publisher);
    });
    A.sources = Object.keys(jMap).map(function (k) {
      var j = jMap[k];
      return {
        dergi: k, yayin: j.np, atif: j.tc,
        yayinBasinaAtif: Math.round((j.tc / j.np) * 100) / 100,
        hIndeksi: hIndex(j.cites),
        ilkYil: j.yil.length ? Math.min.apply(null, j.yil) : '',
        yayinevi: sortedEntries(tally(j.yayinevi), 1).map(function (e) { return e.key; })[0] || ''
      };
    }).sort(function (x, y) { return y.yayin - x.yayin || y.atif - x.atif; }).slice(0, TOP * 3);

    /* --- kurumlar ---
       Kurum adlari veri tabanlarinda cok farkli yazimlarla gecer. Ad
       normallestirilerek gruplanir, gorunen etiket olarak en sik kullanilan
       yazim secilir. Bu adim olmadan kurum siralamasi parcalanir. */
    var KISALTMA = [
      [/\buniv\b\.?/gi, 'university'], [/\buniversitas\b/gi, 'university'], [/\buniversite(si)?\b/gi, 'university'],
      [/\buniversidad\b/gi, 'university'], [/\buniversidade\b/gi, 'university'], [/\buniversita\b/gi, 'university'],
      [/\buniversiti\b/gi, 'university'], [/\bunivers(i|e)t(a|e)t\b/gi, 'university'],
      [/\binst\b\.?/gi, 'institute'], [/\bcoll\b\.?/gi, 'college'], [/\bdept\b\.?/gi, 'department'],
      [/\bnatl\b\.?/gi, 'national'], [/\bctr\b\.?/gi, 'center'], [/\bcentre\b/gi, 'center'],
      [/\bhosp\b\.?/gi, 'hospital'], [/\bacad\b\.?/gi, 'academy'], [/\btech\b\.?/gi, 'technology'],
      [/\bsci\b\.?/gi, 'science'], [/\bres\b\.?/gi, 'research'], [/\bmed\b\.?/gi, 'medical'],
      [/\bthe\b/gi, ' '], [/\bof\b/gi, ' '], [/\bfor\b/gi, ' '], [/\band\b/gi, ' ']
    ];
    var ONEK = /^\s*(department|faculty|school|institute|center|laboratory|division|unit|college)\s+[a-zçğıöşü ]{0,24}?(university|institute|academy|college)/i;

    function kurumAnahtari(nm) {
      var t = String(nm || '');
      KISALTMA.forEach(function (p2) { t = t.replace(p2[0], p2[1]); });
      t = U.normKey(t);
      return t.replace(/\s+/g, ' ').trim();
    }
    /* Guvenlik agi: eski oturumlardan ya da ice aktarmadan gelen ham adres
       dizeleri analiz asamasinda da kuruma indirgenir. */
    function kurumSadelestir(nm) {
      var t = String(nm || '');
      if (t.length > 60 || (t.match(/,/g) || []).length >= 2) {
        var k2 = (BT.sources && BT.sources.kurumAdiCikar) ? BT.sources.kurumAdiCikar(t) : '';
        if (k2) return k2;
      }
      return t;
    }
    var iMap = Object.create(null);
    records.forEach(function (r) {
      var gorulen = Object.create(null);
      U.uniq((r.institutions || []).map(kurumSadelestir)).forEach(function (nm) {
        var k = kurumAnahtari(nm);
        if (!k || k.length < 4 || gorulen[k]) return;
        gorulen[k] = 1;
        var i = iMap[k] = iMap[k] || { np: 0, tc: 0, cites: [], etiket: Object.create(null) };
        i.np++; i.tc += r.citedBy || 0; i.cites.push(r.citedBy || 0);
        i.etiket[nm] = (i.etiket[nm] || 0) + 1;
      });
    });
    A.summary.farkliKurum = Object.keys(iMap).length;
    A.institutions = Object.keys(iMap).map(function (k) {
      var i = iMap[k];
      var etiketler = Object.keys(i.etiket).sort(function (a, b) { return i.etiket[b] - i.etiket[a] || a.length - b.length; });
      return {
        kurum: etiketler[0], yayin: i.np, atif: i.tc, hIndeksi: hIndex(i.cites),
        yazimSayisi: etiketler.length
      };
    }).sort(function (x, y) { return y.yayin - x.yayin; }).slice(0, TOP * 3);

    /* --- ulkeler + SCP/MCP --- */
    var cMap = Object.create(null);
    records.forEach(function (r) {
      var cs = U.uniq(r.countries || []);
      cs.forEach(function (c) {
        var o = cMap[c] = cMap[c] || { np: 0, tc: 0, scp: 0, mcp: 0, cites: [] };
        o.np++; o.tc += r.citedBy || 0; o.cites.push(r.citedBy || 0);
        if (cs.length === 1) o.scp++; else o.mcp++;
      });
    });
    A.countries = Object.keys(cMap).map(function (k) {
      var o = cMap[k];
      return {
        ulke: k, yayin: o.np, atif: o.tc, hIndeksi: hIndex(o.cites),
        SCP: o.scp, MCP: o.mcp, MCPorani: U.pct(o.mcp, o.np),
        yayinBasinaAtif: Math.round((o.tc / o.np) * 100) / 100
      };
    }).sort(function (x, y) { return y.yayin - x.yayin; }).slice(0, TOP * 3);

    /* --- belge turu, dil, acik erisim, yayinevi --- */
    A.docTypes = sortedEntries(tally(records.map(function (r) { return r.type; }))).map(function (e) { return { tur: e.key, sayi: e.n, pay: U.pct(e.n, records.length) }; });
    A.languages = sortedEntries(tally(records.map(function (r) { return (r.language || 'bilinmiyor').slice(0, 2); }))).map(function (e) { return { dil: e.key, sayi: e.n, pay: U.pct(e.n, records.length) }; });
    A.oa = sortedEntries(tally(records.map(function (r) { return r.oaStatus || (r.isOA ? 'açık' : 'kapalı/bilinmiyor'); }))).map(function (e) { return { durum: e.key, sayi: e.n, pay: U.pct(e.n, records.length) }; });
    A.publishers = sortedEntries(tally(records.map(function (r) { return r.publisher; }).filter(Boolean)), TOP).map(function (e) { return { yayinevi: e.key, sayi: e.n }; });
    A.funders = sortedEntries(tally([].concat.apply([], records.map(function (r) { return r.funders || []; }))), TOP).map(function (e) { return { fon: e.key, sayi: e.n }; });
    A.dataSources = sortedEntries(tally([].concat.apply([], records.map(function (r) { return r.sources || [r.source]; })))).map(function (e) { return { kaynak: e.key, sayi: e.n }; });

    /* --- en cok atif alan yayinlar --- */
    A.topDocs = records.slice().sort(function (a, b) { return (b.citedBy || 0) - (a.citedBy || 0); }).slice(0, TOP * 2).map(function (r) {
      return {
        baslik: r.title, yazarlar: (r.authors || []).map(function (a) { return a.name; }).join('; '),
        yil: r.year, dergi: r.journal, atif: r.citedBy,
        yillikAtif: r.year ? Math.round((r.citedBy / Math.max(1, now - r.year + 1)) * 100) / 100 : '',
        doi: r.doi, tur: r.type, ulke: (r.countries || []).join(', ')
      };
    });

    /* --- isbirligi --- */
    var multi = records.filter(function (r) { return realAuthors(r).length > 1; });
    var withCty = records.filter(function (r) { return (r.countries || []).length; });
    A.collaboration = {
      tekYazarliYayin: records.length - multi.length,
      cokYazarliYayin: multi.length,
      isbirligiIndeksi: multi.length ? Math.round((multi.reduce(function (s, r) { return s + realAuthors(r).length; }, 0) / multi.length) * 100) / 100 : 0,
      isbirligiOrani: U.pct(multi.length, records.length),
      uluslararasiIsbirligiOrani: U.pct(withCty.filter(function (r) { return r.countries.length > 1; }).length, Math.max(1, withCty.length)),
      enBuyukYazarSayisi: records.reduce(function (m, r) { return Math.max(m, realAuthors(r).length); }, 0)
    };

    /* --- yasalar --- */
    A.lotka = lotka(records, { resolveKey: resolveKey });
    A.bradford = bradford(records);

    /* --- anahtar sozcukler --- */
    /* Anahtar sozcuk kaynagi: yazar anahtar sozcukleri ile veri tabani turetimli
       terimler ayri tutulur. Veri tabani terimleri (OpenAlex anahtar ifadeleri,
       Keywords Plus) disiplin etiketi agirlikli oldugu icin ortak kelime haritasini
       tema degil alan haritasina cevirebilir. */
    var useDb = opts.includeDbKeywords !== false;
    /* Disiplin ve alan etiketleri: bunlar tema degil sinif adidir. Ortak kelime
       agina girdiklerinde hemen her kayitta gectikleri icin ag tamamen bagli
       hale gelir ve kumelenme ayirt edici gucunu yitirir. */
    var DISIPLIN = {};
    ('psychology|sociology|medicine|computer science|political science|engineering|mathematics|mathematics education|' +
      'pedagogy|philosophy|biology|chemistry|physics|economics|business|management|law|history|geography|linguistics|' +
      'social psychology|applied psychology|developmental psychology|cognitive psychology|educational psychology|' +
      'medical education|nursing|public relations|marketing|artificial intelligence|machine learning|data science|' +
      'knowledge management|higher education|education|teaching method|mathematics instruction|humanities|' +
      'political economy|epistemology|social science|natural science|health care|library science|' +
      'test (biology)|class (philosophy)|process (engineering)|order (biology)|value (mathematics)|' +
      'field (mathematics)|construct (philosophy)|scale (social sciences)|space (punctuation)|' +
      'set (psychology)|work (physics)|element (criminal law)|context (archaeology)|character (mathematics)')
      .split('|').forEach(function (x) { DISIPLIN[x.trim()] = 1; });
    var ayiklaDisiplin = opts.dropDisciplineLabels !== false;
    var ayiklananTerim = 0;
    function kwOf(r) {
      var base = (r.keywords || []).slice();
      if (useDb) base = base.concat(r.dbKeywords || []);
      if (opts.includeTopicsAsKeywords) base = base.concat(r.topics || []);
      return base.map(function (k) { return String(k).toLowerCase().trim(); })
        .filter(function (k) {
          if (k.length <= 1) return false;
          if (!ayiklaDisiplin) return true;
          if (DISIPLIN[k]) { ayiklananTerim++; return false; }
          /* OpenAlex kavram etiketleri belirsizlik gidericiyle biter:
             "process (computing)", "order (exchange)", "inclusion (mineral)".
             Bunlar tema degil siniflandirma adidir. */
          if (/\s\([a-zçğıöşü ]{3,24}\)$/.test(k)) { ayiklananTerim++; return false; }
          return true;
        });
    }
    var kwDocs = records.map(kwOf);
    A.keywords = sortedEntries(tally([].concat.apply([], kwDocs.map(U.uniq))), TOP * 4)
      .map(function (e) { return { anahtarSozcuk: e.key, sikllik: e.n, pay: U.pct(e.n, records.length) }; });

    /* anahtar sozcuk donemsel egilimi */
    if (yrs.length > 1) {
      /* Donemler esit yil sayisina gore degil esit yayin hacmine gore bolunur.
         Esit yil bolmesi, uretimin son yillarda yogunlastigi alanlarda
         karsilastirilamaz donemler uretir (ilk donem 53, son donem 22717 yayin gibi). */
      var hedefP = Math.max(2, opts.periods || 3);
      var hedefHacim = records.length / hedefP;
      var periods = [], birikim = 0, basla = yrs[0];
      yrs.forEach(function (y, yi) {
        birikim += byYear[y];
        var sonuncu = yi === yrs.length - 1;
        if ((birikim >= hedefHacim && periods.length < hedefP - 1) || sonuncu) {
          periods.push({ from: basla, to: y });
          basla = yrs[yi + 1];
          birikim = 0;
        }
      });
      A.keywordTrend = periods.map(function (p) {
        var rs = records.filter(function (r) { return r.year >= p.from && r.year <= p.to; });
        var kws = [].concat.apply([], rs.map(function (r) { return U.uniq(kwOf(r)); }));
        return {
          donem: p.from + '-' + p.to, yayin: rs.length,
          terimler: sortedEntries(tally(kws), 12).map(function (e) { return e.key + ' (' + e.n + ')'; }).join('; ')
        };
      });
    } else A.keywordTrend = [];

    /* --- aglar --- */
    A.networks = {};
    if (opts.netCoword !== false) {
      A.networks.coword = buildNetwork(kwDocs, { minFreq: opts.kwMinFreq || 2, maxNodes: opts.kwMaxNodes || 120, maxEdges: 3000 });
    }
    if (opts.netCoauthor !== false) {
      A.networks.coauthor = buildNetwork(records.map(function (r) {
        var gorulen = Object.create(null), out2 = [];
        realAuthors(r).forEach(function (a) {
          var k = resolveKey(a);
          if (!k || gorulen[k]) return;
          gorulen[k] = 1;
          out2.push(a.name);
        });
        return out2;
      }), { minFreq: opts.auMinFreq || 2, maxNodes: opts.auMaxNodes || 120, maxEdges: 3000 });
    }
    if (opts.netCountry !== false) {
      A.networks.country = buildNetwork(records.map(function (r) { return U.uniq(r.countries || []); }), { minFreq: 1, maxNodes: 80, maxEdges: 2000 });
    }
    if (opts.netInstitution) {
      A.networks.institution = buildNetwork(records.map(function (r) { return U.uniq(r.institutions || []); }), { minFreq: 2, maxNodes: 100, maxEdges: 2000 });
    }

    /* --- kaynakca eslesmesi (bibliographic coupling) --- */
    var withRefs = records.filter(function (r) { return (r.references || []).length; });
    A.coupling = [];
    A.coCitation = [];
    A.topReferences = [];
    if (withRefs.length > 1) {
      var refIndex = Object.create(null);
      withRefs.forEach(function (r, i) {
        r.references.forEach(function (ref) { (refIndex[ref] = refIndex[ref] || []).push(i); });
      });
      /* ortak atif: ayni belgede birlikte gecen referans ciftleri */
      var refFreq = Object.create(null);
      Object.keys(refIndex).forEach(function (k) { refFreq[k] = refIndex[k].length; });
      var topRefs = sortedEntries(refFreq, opts.maxRefNodes || 150);
      A.topReferences = topRefs.slice(0, TOP * 4).map(function (e) {
        var info = (opts.refMeta && opts.refMeta[e.key]) || {};
        return { referans: e.key, baslik: info.title || '(üstverisi çözümlenemedi)', yil: info.year || '', doi: info.doi || '', derlemIciAtif: e.n };
      });
      var topSet = Object.create(null);
      topRefs.forEach(function (e) { topSet[e.key] = 1; });
      var ccEdges = Object.create(null);
      withRefs.forEach(function (r) {
        var list = U.uniq(r.references).filter(function (x) { return topSet[x]; }).sort();
        for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
          var k = list[i] + '\u0001' + list[j];
          ccEdges[k] = (ccEdges[k] || 0) + 1;
        }
      });
      A.coCitation = Object.keys(ccEdges).map(function (k) {
        var p = k.split('\u0001');
        var m1 = (opts.refMeta && opts.refMeta[p[0]]) || {}, m2 = (opts.refMeta && opts.refMeta[p[1]]) || {};
        return { referans1: m1.title || p[0], referans2: m2.title || p[1], birlikteAtif: ccEdges[k] };
      }).sort(function (a, b) { return b.birlikteAtif - a.birlikteAtif; }).slice(0, 400);

      /* kaynakca eslesmesi: ortak referans sayisi */
      var pairs = Object.create(null);
      Object.keys(refIndex).forEach(function (ref) {
        var docs = refIndex[ref];
        if (docs.length < 2 || docs.length > 60) return;
        for (var i = 0; i < docs.length; i++) for (var j = i + 1; j < docs.length; j++) {
          var k = docs[i] + '\u0001' + docs[j];
          pairs[k] = (pairs[k] || 0) + 1;
        }
      });
      A.coupling = Object.keys(pairs).map(function (k) {
        var p = k.split('\u0001').map(Number);
        var d1 = withRefs[p[0]], d2 = withRefs[p[1]];
        var denom = Math.sqrt(d1.references.length * d2.references.length) || 1;
        return {
          belge1: (d1.title || '').slice(0, 120), yil1: d1.year,
          belge2: (d2.title || '').slice(0, 120), yil2: d2.year,
          ortakReferans: pairs[k], salton: Math.round((pairs[k] / denom) * 1000) / 1000
        };
      }).sort(function (a, b) { return b.ortakReferans - a.ortakReferans; }).slice(0, 400);
    }

    /* --- RPYS --- */
    var allRefYears = [].concat.apply([], records.map(function (r) { return r.refYears || []; })).filter(function (y) { return y > 1400 && y <= now; });
    if (allRefYears.length > 20) {
      var ry = tally(allRefYears);
      var yl = Object.keys(ry).map(Number).sort(function (a, b) { return a - b; });
      var counts = {};
      yl.forEach(function (y) { counts[y] = ry[y]; });
      A.rpys = yl.map(function (y) {
        var win = [];
        for (var d = -2; d <= 2; d++) win.push(counts[y + d] || 0);
        var med = median(win);
        return { yil: y, referansSayisi: counts[y], medyan5Yil: med, sapma: counts[y] - med };
      });
      A.rpysPeaks = A.rpys.slice().sort(function (a, b) { return b.sapma - a.sapma; }).slice(0, 20);
    } else { A.rpys = []; A.rpysPeaks = []; }

    /* ================= KURAMSAL TAMAMLAYICILAR ================= */

    /* --- Price yasası: seçkin yazar kadrosu (karekök yasası) --- */
    var yazarUretim = tumYazarUretim;
    var toplamYazarUretim = sum2(yazarUretim);
    var seckinSayi = Math.max(1, Math.round(Math.sqrt(A.summary.farkliYazar || 1)));
    var seckinUretim = sum2(yazarUretim.slice(0, seckinSayi));
    A.price = {
      seckinYazarSayisi: seckinSayi,
      seckinYazarPayi: U.pct(seckinUretim, Math.max(1, toplamYazarUretim)),
      beklenen: 50,
      yorum: ''
    };

    /* --- Pareto ve yoğunlaşma (Gini) --- */
    function gini(vals) {
      var v = vals.slice().sort(function (a, b) { return a - b; });
      var n2 = v.length; if (!n2) return 0;
      var toplam = sum2(v); if (!toplam) return 0;
      var kum = 0;
      for (var i = 0; i < n2; i++) kum += (i + 1) * v[i];
      return Math.round(((2 * kum) / (n2 * toplam) - (n2 + 1) / n2) * 1000) / 1000;
    }
    function ilkYuzde(vals, p) {
      var v = vals.slice().sort(function (a, b) { return b - a; });
      var k = Math.max(1, Math.round(v.length * p / 100));
      return U.pct(sum2(v.slice(0, k)), Math.max(1, sum2(v)));
    }
    var dergiUretim = A.sources.map(function (x) { return x.yayin; });
    A.concentration = {
      yazarGini: gini(yazarUretim), dergiGini: gini(dergiUretim), atifGini: gini(cites),
      ilkYuzde20YazarPayi: ilkYuzde(yazarUretim, 20),
      ilkYuzde20DergiPayi: ilkYuzde(dergiUretim, 20),
      ilkYuzde10AtifPayi: ilkYuzde(cites, 10),
      ilkYuzde1AtifPayi: ilkYuzde(cites, 1)
    };

    /* --- Zipf: terim sıra-sıklık üssü --- */
    (function () {
      var f = A.keywords.map(function (k) { return k.sikllik; }).filter(function (x) { return x > 0; });
      if (f.length < 5) { A.zipf = null; return; }
      var sx = 0, sy = 0, sxx = 0, sxy = 0, m2 = Math.min(f.length, 200);
      for (var i = 0; i < m2; i++) {
        var x = Math.log(i + 1), y = Math.log(f[i]);
        sx += x; sy += y; sxx += x * x; sxy += x * y;
      }
      var egim = (m2 * sxy - sx * sy) / (m2 * sxx - sx * sx);
      var kesme = (sy - egim * sx) / m2;
      var ssTot = 0, ssRes = 0, my2 = sy / m2;
      for (var j = 0; j < m2; j++) {
        var xx = Math.log(j + 1), yy = Math.log(f[j]);
        ssTot += Math.pow(yy - my2, 2); ssRes += Math.pow(yy - (kesme + egim * xx), 2);
      }
      A.zipf = { us: Math.round(-egim * 1000) / 1000, r2: ssTot ? Math.round((1 - ssRes / ssTot) * 1000) / 1000 : 0, terimSayisi: m2 };
    })();

    /* --- Yerel atıf sayısı (LCS) ve seçkin yayınlar --- */
    (function () {
      var doiIndex = Object.create(null), oaIndex = Object.create(null);
      records.forEach(function (r, i) {
        if (r.doi) doiIndex[r.doi] = i;
        if (r.openalexId) oaIndex[r.openalexId] = i;
      });
      var lcs = new Array(records.length).fill(0);
      var bulunan = 0;
      records.forEach(function (r) {
        (r.references || []).forEach(function (ref) {
          var t = doiIndex[U.cleanDoi(ref)];
          if (t === undefined) t = oaIndex[ref];
          if (t !== undefined) { lcs[t]++; bulunan++; }
        });
      });
      records.forEach(function (r, i) { r.lcs = lcs[i]; });
      A.localCitations = records.map(function (r, i) {
        return { baslik: r.title, yil: r.year, dergi: r.journal, yerelAtif: lcs[i], genelAtif: r.citedBy, doi: r.doi };
      }).filter(function (x) { return x.yerelAtif > 0; })
        .sort(function (a, b) { return b.yerelAtif - a.yerelAtif; }).slice(0, TOP * 2);
      A.summary.yerelAtifBaglantisi = bulunan;
    })();

    /* --- İlk %1 ve %10, m indeksi --- */
    (function () {
      var sirali = cites.slice().sort(function (a, b) { return b - a; });
      var e1 = sirali[Math.max(0, Math.floor(sirali.length * 0.01) - 1)] || 0;
      var e10 = sirali[Math.max(0, Math.floor(sirali.length * 0.10) - 1)] || 0;
      A.summary.ilkYuzde1Esigi = e1;
      A.summary.ilkYuzde10Esigi = e10;
      var ilkYil2 = years.length ? Math.min.apply(null, years) : now;
      var akademikYil = Math.max(1, now - ilkYil2 + 1);
      A.summary.hIndeksininYillikArtisi = Math.round((A.summary.hIndeksi / akademikYil) * 100) / 100;
    })();

    /* --- Kesirli sayım (fractional counting): ülke ve kurum --- */
    (function () {
      var ulkeKesir = Object.create(null), kurumKesir = Object.create(null);
      records.forEach(function (r) {
        var cs = U.uniq(r.countries || []);
        cs.forEach(function (c) { ulkeKesir[c] = (ulkeKesir[c] || 0) + 1 / cs.length; });
        var ks = U.uniq(r.institutions || []);
        ks.forEach(function (k) { kurumKesir[k] = (kurumKesir[k] || 0) + 1 / ks.length; });
      });
      A.countries.forEach(function (c) { c.kesirliYayin = Math.round((ulkeKesir[c.ulke] || 0) * 100) / 100; });
      A.institutions.forEach(function (k) { k.kesirliYayin = Math.round((kurumKesir[k.kurum] || 0) * 100) / 100; });
    })();

    /* --- Tematik geçiş matrisi (dönemler arası terim devamlılığı) --- */
    if (A.keywordTrend && A.keywordTrend.length > 1) {
      var donemTerimleri = A.keywordTrend.map(function (t) {
        return t.terimler.split(';').map(function (x) { return x.replace(/\s*\(\d+\)\s*$/, '').trim(); }).filter(Boolean);
      });
      A.thematicFlow = [];
      for (var di = 0; di < donemTerimleri.length - 1; di++) {
        var a1 = donemTerimleri[di], b1 = donemTerimleri[di + 1];
        var ortak = a1.filter(function (x) { return b1.indexOf(x) >= 0; });
        A.thematicFlow.push({
          gecis: A.keywordTrend[di].donem + ' → ' + A.keywordTrend[di + 1].donem,
          sureklilik: U.pct(ortak.length, Math.max(1, a1.length)),
          korunanTerimler: ortak.slice(0, 10).join('; '),
          kaybolanTerimler: a1.filter(function (x) { return b1.indexOf(x) < 0; }).slice(0, 8).join('; '),
          yeniTerimler: b1.filter(function (x) { return a1.indexOf(x) < 0; }).slice(0, 8).join('; ')
        });
      }
    } else A.thematicFlow = [];

    /* --- veri kalitesi --- */
    A.quality = {
      ozetKapsami: U.pct(A.summary.ozetiOlanKayit, records.length),
      anahtarSozcukKapsami: U.pct(A.summary.anahtarSozcuguOlanKayit, records.length),
      yazarAnahtarSozcuguKapsami: U.pct(records.filter(function (r) { return (r.keywords || []).length; }).length, records.length),
      temaTerimiKapsami: U.pct(records.filter(function (r) { return kwOf(r).length; }).length, records.length),
      kurumsalAdOlarakAyiklananYazar: orgAuthorCount,
      referansKapsami: U.pct(A.summary.referansListesiOlanKayit, records.length),
      doiKapsami: A.summary.doiOrani,
      kurumKapsami: U.pct(records.filter(function (r) { return (r.institutions || []).length; }).length, records.length),
      ulkeKapsami: U.pct(records.filter(function (r) { return (r.countries || []).length; }).length, records.length),
      yilKapsami: U.pct(records.filter(function (r) { return r.year; }).length, records.length)
    };

    /* ---------- derlem sagligi uyarilari ---------- */
    A.health = [];
    function warn(level, text) { A.health.push({ duzey: level, uyari: text }); }
    var n = records.length;
    if (n) {
      var yl2 = years.length ? [Math.min.apply(null, years), Math.max.apply(null, years)] : null;
      if (opts.planYearFrom && yl2 && yl2[0] < opts.planYearFrom) {
        warn('Kritik', 'Derlemde yıl süzgecinin dışında kayıt var: süzgeç ' + opts.planYearFrom + '-' + (opts.planYearTo || '') +
          ', derlemde gözlenen aralık ' + yl2[0] + '-' + yl2[1] + '. Önceki taramadan kalan kayıtlar olabilir; derlemi temizleyip yeniden tarayın.');
      }
      /* Tek kanal yigilmasi: hem oransal hem mutlak esik. Buyuk derlemlerde
         tek bir kitabin yuz bolumu oran olarak kucuk kalir fakat siralamayi bozar. */
      var topJ = A.sources[0];
      if (topJ && (topJ.yayin / n > 0.05 || topJ.yayin >= 60)) {
        var jr = records.filter(function (r) { return r.journal === topJ.dergi; });
        var bolumPay = U.pct(jr.filter(function (r) { return r.type === 'Kitap Bölümü'; }).length, jr.length);
        warn('Uyarı', 'Tek bir kanal (' + topJ.dergi + ') derleme ' + topJ.yayin + ' kayıt veriyor (yüzde ' +
          U.pct(topJ.yayin, n) + '). ' +
          (bolumPay > 50
            ? 'Kayıtların yüzde ' + bolumPay + '\'i kitap bölümü olduğu için bu kanal büyük olasılıkla süreli yayın değil bir kitaptır; ' +
              'belge türü süzgeciyle kitap bölümlerini analiz dışında bırakmayı değerlendirin.'
            : 'Kayıtların çoğu makale olduğu için kanal gerçek bir süreli yayın görünüyor; bu yoğunlaşma alanın çekirdek dergisine ' +
              'işaret ediyor olabilir. Yine de tek kanalın bu ağırlığı dergi sıralamasını belirlediği için bulguda belirtilmelidir.'));
      }
      /* Depo ve toplayici adlari dergi sanilmamalidir. */
      var DEPO = /(psycextra|doaj|ssrn|arxiv|zenodo|figshare|researchgate|preprints\.org|biorxiv|medrxiv|osf|repec|dataset)/i;
      var depolar = (A.sources || []).slice(0, 25).filter(function (x) { return DEPO.test(x.dergi); });
      if (depolar.length) {
        warn('Uyarı', 'Dergi sıralamasında depo ya da toplayıcı adı bulunuyor: ' +
          depolar.map(function (x) { return x.dergi + ' (' + x.yayin + ')'; }).join(', ') +
          '. Bunlar süreli yayın değildir; Bradford çözümlemesi ve hedef dergi seçiminde dikkate alınmamalıdır.');
      }
      var belirsiz = (A.docTypes || []).filter(function (t) { return t.tur === 'Belirsiz'; })[0];
      if (belirsiz && belirsiz.pay > 5) {
        warn('Uyarı', 'Kayıtların yüzde ' + belirsiz.pay + '\'inde belge türü bildirilmemiş. Tür süzgeci kullanıldığında ' +
          'bu kayıtlar elenir ve derlem beklenenden küçülür; tür bazlı karşılaştırmalar bu eksikliği dikkate almalıdır.');
      }
      /* Yalnizca supheli oruntuler bildirilir: derlemin yuzde birinden fazlasini
         imzalayan ad ya da yirmi ustu yayini olup hic atif almamis ad.
         Gercekten uretken bir arastirmaci icin yanlis alarm uretilmez. */
      var supheliYazar = (A.authors || []).slice(0, 12).filter(function (au) {
        return (au.yayin / n > 0.01) || (au.yayin >= 20 && au.atif === 0);
      });
      if (supheliYazar.length) {
        var atifsiz = supheliYazar.filter(function (au) { return au.atif === 0; });
        warn('Uyarı', 'Yazar sıralamasının üst sırasında ' + supheliYazar.length + ' şüpheli girdi var: ' +
          supheliYazar.slice(0, 4).map(function (au) { return au.yazar + ' (' + au.yayin + ')'; }).join(', ') +
          (supheliYazar.length > 4 ? ' ve diğerleri' : '') + '. ' +
          (atifsiz.length
            ? 'Bunların ' + atifsiz.length + ' tanesi hiç atıf almamış; bu, tek bir kitabın bölümlerinin ayrı kayıt sayılmasının tipik göstergesidir. '
            : '') +
          'Ad birleşmesi olasılığını ORCID üzerinden doğrulayın.');
      }
      var kitapBolumu = (A.docTypes || []).filter(function (t) { return t.tur === 'Kitap Bölümü'; })[0];
      if (kitapBolumu && kitapBolumu.pay > 8) {
        warn('Uyarı', 'Kitap bölümlerinin payı yüzde ' + kitapBolumu.pay + '. Kitap bölümleri tek tek kayıt olarak ' +
          'geldiği için hem yazar hem kanal sıralamasını şişirir ve atıf davranışları makalelerden farklıdır. ' +
          'Etki karşılaştırmalarını tür bazında ayrıştırın.');
      }
      if (A.quality.yazarAnahtarSozcuguKapsami < 20) {
        warn('Uyarı', 'Yazar anahtar sözcüğü kapsamı yüzde ' + A.quality.yazarAnahtarSozcuguKapsami +
          '. Kavramsal yapı analizi neredeyse tümüyle veri tabanı türetimli terimlere dayanıyor; bu terimler disiplin etiketi ağırlıklıdır. Yazar anahtar sözcüğü taşıyan bir kaynak (WoS ya da Scopus dışa aktarımı) eklemeden tema yorumu kurmayın.');
      }
      if (A.quality.referansKapsami < 40 && (A.coupling.length || A.rpys.length)) {
        warn('Uyarı', 'Referans kapsamı yüzde ' + A.quality.referansKapsami +
          '. Kaynakça eşleşmesi, ortak atıf ve RPYS sonuçları derlemin tamamını değil bu alt kümeyi temsil eder.');
      }
      if (A.quality.ulkeKapsami < 50) {
        warn('Uyarı', 'Ülke bilgisi kayıtların yalnızca yüzde ' + A.quality.ulkeKapsami + '\'inde var. Ülke sıralaması bu alt kümeye dayanır.');
      }
      if (journalAuthorCount) {
        warn('Bilgi', journalAuthorCount + ' yazar girdisi dergi ya da bölüm adıyla eşleştiği için ayıklandı.');
      }
      if (orgAuthorCount) {
        warn('Bilgi', orgAuthorCount + ' yazar girdisi kurumsal ad olduğu için ayıklandı.');
      }
      /* Sorgu terimleri kayitlarin metninde geciyor mu? Tum alanlarda arama
         yapildiginda seri adi ya da yayinevi ustverisinden gelen ilgisiz
         kayitlar derleme girer ve en cok atif alanlar listesini bozar. */
      if (opts.queryTerms && opts.queryTerms.length) {
        var terimler = opts.queryTerms.map(function (t) { return U.normKey(t); }).filter(function (t) { return t.length > 2; });
        if (terimler.length) {
          var eslesen = records.filter(function (r) {
            var hay = U.normKey([r.title, r.abstract, (r.keywords || []).join(' '), (r.dbKeywords || []).join(' ')].join(' '));
            for (var ti = 0; ti < terimler.length; ti++) if (hay.indexOf(terimler[ti]) >= 0) return true;
            return false;
          }).length;
          var oran = U.pct(eslesen, n);
          A.quality.sorguTerimiKapsami = oran;
          if (oran < 70) {
            warn(oran < 50 ? 'Kritik' : 'Uyarı', 'Sorgu terimleri kayıtların yalnızca yüzde ' + oran +
              '\'inin başlık, öz ve anahtar sözcüklerinde geçiyor. Kalan kayıtlar eşleşmeyi dizi adı, yayınevi ya da ' +
              'kaynakça üstverisi üzerinden yapmış olabilir. Tüm alanlarda arama yerine başlık ve anahtar sözcük alanını ' +
              'kullanarak sorguyu daraltın, aksi hâlde en çok atıf alan yayınlar listesi konu dışı eserlerle dolar.');
          }
        }
      }
      /* Kaynagin yalnizca bas harf verdigi yazar girdileri: bunlar farkli kisileri
         ayni satirda toplar ve yazar siralamasini yorumlanamaz kilar. */
      var toplamGirdi = 0, basHarfliGirdi = 0;
      records.forEach(function (r) {
        realAuthors(r).forEach(function (a) {
          toplamGirdi++;
          if (U.isInitialKey(resolveKey(a))) basHarfliGirdi++;
        });
      });
      var bhOran = U.pct(basHarfliGirdi, toplamGirdi);
      var ilk10Belirsiz = (A.authors || []).slice(0, 10).filter(function (a) { return a.adBelirsiz === 'evet'; }).length;
      if (bhOran > 15 || ilk10Belirsiz >= 3) {
        warn(ilk10Belirsiz >= 5 ? 'Kritik' : 'Uyarı',
          'Yazar girdilerinin yüzde ' + bhOran + '\'inde kaynak yalnızca baş harf vermiştir ve en üretken ilk on ' +
          'yazarın ' + ilk10Belirsiz + ' tanesi bu türdendir. Baş harfli yazımlar aynı soyadı paylaşan farklı kişileri ' +
          'tek satırda toplar; bu derlemde yazar sıralaması kişi düzeyinde yorumlanamaz. Yazar analizi yapılacaksa ' +
          'ORCID ya da tam ad taşıyan bir kaynak (Web of Science veya Scopus dışa aktarımı) eklenmelidir.');
      }
      A.quality.basHarfliYazarOrani = bhOran;

      /* Ad birlesme riski: ayni soyad ve bas harfi paylasan cok sayida farkli tam ad */
      var belirsiz = resolveKey.belirsizKovalar().slice(0, 5);
      if (belirsiz.length) {
        warn('Uyarı', 'Yazar adlarında yüksek çakışma riski var: ' +
          belirsiz.map(function (b) { return b.kova + ' (' + b.adSayisi + ' farklı tam ad)'; }).join(', ') +
          '. Bu soyad ve baş harf birleşimlerini paylaşan farklı kişiler bulunmaktadır. Araç tam adları ayrı tuttuğu ' +
          'için bunlar birleştirilmemiştir, buna karşılık kaynağın yalnızca baş harf verdiği kayıtlarda hangi kişiye ' +
          'ait olduğu belirlenemez. Yazar düzeyi iddialar ORCID üzerinden doğrulanmalıdır.');
      }
      /* Kurum adlari normallestirilmemis olabilir */
      if (A.summary.farkliKurum > records.length * 0.7 && A.summary.farkliKurum > 500) {
        warn('Uyarı', 'Derlemde ' + A.summary.farkliKurum + ' farklı kurum adı görünüyor, bu kayıt sayısına göre ' +
          'olağandışı yüksektir. Adres dizeleri normalleştirilmemiş demektir: aynı üniversitenin farklı birim ve ' +
          'yazımları ayrı kurum sayılmaktadır. Kurum sıralaması bu hâliyle üretkenlik ölçüsü olarak kullanılmamalıdır.');
      }
      /* Gelecek tarihli kayitlar */
      var gelecek = records.filter(function (r) { return r.year && r.year > now; }).length;
      if (gelecek) {
        warn('Bilgi', gelecek + ' kayıt içinde bulunulan yıldan sonraya tarihlenmiş. Bunlar çevrimiçi erken ' +
          'yayımlanmış çalışmalardır; yıllık üretim eğrisinin son noktasını yapay biçimde düşürürler.');
      }
      if (ayiklananTerim) warn('Bilgi', ayiklananTerim + ' terim geçişi disiplin ya da alan etiketi olduğu için ' +
        'kavramsal yapı analizinden çıkarıldı (psychology, medicine, computer science gibi). Bu ayıklama kapatılabilir.');
      if (A.networks.coword && A.networks.coword.warning) warn('Uyarı', A.networks.coword.warning);
      if (yrs.length < 3) {
        warn('Bilgi', 'Yıl aralığı üç yıldan kısa olduğu için yıllık büyüme oranı yorumlanmamalıdır.');
      }
    }

    return A;
  }

  BT.analysis = {
    run: run, buildNetwork: buildNetwork, lotka: lotka, bradford: bradford,
    hIndex: hIndex, gIndex: gIndex, tally: tally, sortedEntries: sortedEntries, median: median, mean: mean
  };
})(typeof self !== 'undefined' ? self : globalThis);
