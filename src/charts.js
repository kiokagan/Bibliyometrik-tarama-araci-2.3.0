/* charts.js - bagimliliksiz SVG grafik ureticileri
   Butun grafikler saf SVG dizesi olarak doner; tarayicida dogrudan gosterilir,
   PNG'ye donusturulup Word raporuna gomulebilir. */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util;
  var esc = U.escXml;

  var C = {
    ink: '#1a2230', mut: '#5d6b7f', line: '#dde3ec', grid: '#eef1f6',
    acc: '#1f3864', acc2: '#2e5496', bar: '#5b8ede', warm: '#c47f1a', ok: '#1a7f4b', err: '#b32424'
  };
  var PALETTE = ['#2e5496', '#c47f1a', '#1a7f4b', '#b32424', '#6b4c9a', '#0e7c86', '#a3572b', '#4a6572', '#8a2e63', '#5d7d1f'];

  function fmt(n) {
    if (n === undefined || n === null || isNaN(n)) return '';
    if (Math.abs(n) >= 10000) return Math.round(n / 1000) + 'b';
    return (Math.round(n * 100) / 100).toString();
  }
  function nice(max) {
    if (max <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log(max) / Math.LN10));
    var f = max / p;
    var m = f <= 1 ? 1 : (f <= 2 ? 2 : (f <= 5 ? 5 : 10));
    return m * p;
  }
  function head(w, h, title, sub) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" font-family="Calibri,Segoe UI,sans-serif">' +
      '<rect width="' + w + '" height="' + h + '" fill="#ffffff"/>' +
      '<text x="16" y="26" font-size="15" font-weight="700" fill="' + C.acc + '">' + esc(title) + '</text>' +
      (sub ? '<text x="16" y="44" font-size="11" fill="' + C.mut + '">' + esc(sub) + '</text>' : '');
  }
  function axes(x0, y0, x1, y1) {
    return '<line x1="' + x0 + '" y1="' + y1 + '" x2="' + x1 + '" y2="' + y1 + '" stroke="' + C.line + '"/>' +
      '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + y1 + '" stroke="' + C.line + '"/>';
  }
  function yGrid(x0, x1, y0, y1, max, steps) {
    var s = [];
    for (var i = 0; i <= steps; i++) {
      var v = max * i / steps, y = y1 - (y1 - y0) * (i / steps);
      s.push('<line x1="' + x0 + '" y1="' + y.toFixed(1) + '" x2="' + x1 + '" y2="' + y.toFixed(1) + '" stroke="' + C.grid + '"/>');
      s.push('<text x="' + (x0 - 6) + '" y="' + (y + 3.5).toFixed(1) + '" font-size="10" text-anchor="end" fill="' + C.mut + '">' + fmt(v) + '</text>');
    }
    return s.join('');
  }

  /* ---------- 1. Yillik uretim ---------- */
  function annual(A, w, h) {
    w = w || 720; h = h || 340;
    var d = A.annual || [];
    if (d.length < 2) return null;
    var x0 = 52, x1 = w - 52, y0 = 62, y1 = h - 42;
    var maxP = nice(Math.max.apply(null, d.map(function (a) { return a.yayin; })));
    var maxC = nice(Math.max.apply(null, d.map(function (a) { return a.atif; })) || 1);
    var n = d.length;
    var X = function (i) { return x0 + (x1 - x0) * (n === 1 ? 0.5 : i / (n - 1)); };
    var Yp = function (v) { return y1 - (y1 - y0) * (v / maxP); };
    var Yc = function (v) { return y1 - (y1 - y0) * (v / maxC); };
    var s = [head(w, h, 'Yıllık bilimsel üretim ve atıf birikimi', d[0].yil + '-' + d[n - 1].yil + ' · yıllık büyüme yüzde ' + A.summary.yillikBuyumeOrani)];
    s.push(yGrid(x0, x1, y0, y1, maxP, 4));
    s.push(axes(x0, y0, x1, y1));
    // atif alani (ikincil eksen)
    var area = d.map(function (a, i) { return X(i).toFixed(1) + ',' + Yc(a.atif).toFixed(1); }).join(' ');
    s.push('<polygon points="' + x0 + ',' + y1 + ' ' + area + ' ' + x1 + ',' + y1 + '" fill="' + C.warm + '" opacity="0.14"/>');
    s.push('<polyline points="' + area + '" fill="none" stroke="' + C.warm + '" stroke-width="1.4" stroke-dasharray="4 3"/>');
    // yayin cizgisi
    var line = d.map(function (a, i) { return X(i).toFixed(1) + ',' + Yp(a.yayin).toFixed(1); }).join(' ');
    s.push('<polyline points="' + line + '" fill="none" stroke="' + C.acc2 + '" stroke-width="2.4"/>');
    d.forEach(function (a, i) {
      s.push('<circle cx="' + X(i).toFixed(1) + '" cy="' + Yp(a.yayin).toFixed(1) + '" r="3" fill="' + C.acc2 + '"/>');
      var step = Math.ceil(n / 14);
      if (i % step === 0 || i === n - 1) s.push('<text x="' + X(i).toFixed(1) + '" y="' + (y1 + 16) + '" font-size="10" text-anchor="middle" fill="' + C.mut + '">' + a.yil + '</text>');
    });
    s.push('<text x="' + (x1 - 4) + '" y="' + (y0 - 8) + '" font-size="10" text-anchor="end" fill="' + C.warm + '">— — atıf (ikincil ölçek, en çok ' + fmt(maxC) + ')</text>');
    s.push('<text x="16" y="' + (h - 10) + '" font-size="10" fill="' + C.mut + '">Kesintisiz çizgi yayın sayısını, kesikli çizgi ilgili yılın topladığı atıfı gösterir.</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 2. Yatay cubuk ---------- */
  function bars(title, sub, items, w, opts) {
    opts = opts || {};
    items = (items || []).filter(function (i) { return i.value > 0 || opts.keepZero; });
    if (!items.length) return null;
    w = w || 720;
    var rowH = 20, top = sub ? 62 : 46;
    var h = top + items.length * rowH + 34;
    var labW = opts.labelWidth || 230, x0 = labW + 16, x1 = w - 60;
    var max = Math.max.apply(null, items.map(function (i) { return i.value; })) || 1;
    var s = [head(w, h, title, sub)];
    items.forEach(function (it, i) {
      var y = top + i * rowH;
      var bw = (x1 - x0) * (it.value / max);
      var lab = String(it.label);
      if (lab.length > 44) lab = lab.slice(0, 42) + '…';
      s.push('<text x="' + labW + '" y="' + (y + 12) + '" font-size="11" text-anchor="end" fill="' + C.ink + '">' + esc(lab) + '</text>');
      s.push('<rect x="' + x0 + '" y="' + (y + 3) + '" width="' + Math.max(1, bw).toFixed(1) + '" height="' + (rowH - 8) + '" rx="2" fill="' + (opts.color || C.bar) + '"/>');
      s.push('<text x="' + (x0 + bw + 6).toFixed(1) + '" y="' + (y + 12) + '" font-size="10.5" fill="' + C.mut + '">' + fmt(it.value) + (it.extra ? ' · ' + esc(it.extra) : '') + '</text>');
    });
    if (opts.note) s.push('<text x="16" y="' + (h - 10) + '" font-size="10" fill="' + C.mut + '">' + esc(opts.note) + '</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 3. Lotka log-log ---------- */
  function lotka(A, w, h) {
    w = w || 560; h = h || 380;
    var rows = (A.lotka && A.lotka.rows) || [];
    if (rows.length < 3) return null;
    var x0 = 54, x1 = w - 24, y0 = 66, y1 = h - 78;
    var lx = rows.map(function (r) { return Math.log10(r.docs); });
    var ly = rows.map(function (r) { return Math.log10(r.authors); });
    var mx = Math.max.apply(null, lx) || 1, my = Math.max.apply(null, ly) || 1;
    var X = function (v) { return x0 + (x1 - x0) * (v / (mx || 1)); };
    var Y = function (v) { return y1 - (y1 - y0) * (v / (my || 1)); };
    var s = [head(w, h, 'Lotka yasası uyumu (log-log)', 'üs = ' + A.lotka.exponent + ' · R² = ' + A.lotka.r2 + ' · tek yayınlı yazar payı yüzde ' + A.lotka.singleAuthorShare)];
    /* onluk kuvvet etiketleri */
    for (var kx = 0; kx <= Math.ceil(mx); kx++) {
      var px = X(kx);
      if (px > x1) break;
      s.push('<line x1="' + px.toFixed(1) + '" y1="' + y0 + '" x2="' + px.toFixed(1) + '" y2="' + y1 + '" stroke="' + C.grid + '"/>');
      s.push('<text x="' + px.toFixed(1) + '" y="' + (y1 + 14) + '" font-size="9.5" text-anchor="middle" fill="' + C.mut + '">' + Math.pow(10, kx) + '</text>');
    }
    for (var ky = 0; ky <= Math.ceil(my); ky++) {
      var py = Y(ky);
      if (py < y0) break;
      s.push('<line x1="' + x0 + '" y1="' + py.toFixed(1) + '" x2="' + x1 + '" y2="' + py.toFixed(1) + '" stroke="' + C.grid + '"/>');
      s.push('<text x="' + (x0 - 6) + '" y="' + (py + 3.5).toFixed(1) + '" font-size="9.5" text-anchor="end" fill="' + C.mut + '">' + Math.pow(10, ky) + '</text>');
    }
    s.push(axes(x0, y0, x1, y1));
    // gozlenen noktalar
    rows.forEach(function (r, i) {
      s.push('<circle cx="' + X(lx[i]).toFixed(1) + '" cy="' + Y(ly[i]).toFixed(1) + '" r="3.4" fill="' + C.acc2 + '" opacity="0.85"/>');
    });
    // uyum dogrusu
    var c = Math.log10(A.lotka.constant || rows[0].authors);
    var n2 = A.lotka.exponent;
    var p1 = [X(0), Y(c)], p2 = [X(mx), Y(Math.max(0, c - n2 * mx))];
    s.push('<line x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '" stroke="' + C.err + '" stroke-width="1.6"/>');
    // ters kare beklentisi
    var q2 = [X(mx), Y(Math.max(0, c - 2 * mx))];
    s.push('<line x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + q2[0].toFixed(1) + '" y2="' + q2[1].toFixed(1) + '" stroke="' + C.mut + '" stroke-width="1.2" stroke-dasharray="5 4"/>');
    s.push('<text x="' + (x1) + '" y="' + (y1 + 30) + '" font-size="10" text-anchor="end" fill="' + C.mut + '">yayın sayısı (logaritmik)</text>');
    s.push('<text x="' + (x0 - 40) + '" y="' + (y0 - 6) + '" font-size="10" fill="' + C.mut + '">yazar sayısı (logaritmik)</text>');
    s.push('<text x="16" y="' + (h - 24) + '" font-size="10" fill="' + C.err + '">— gözlenen uyum doğrusu</text>');
    s.push('<text x="180" y="' + (h - 24) + '" font-size="10" fill="' + C.mut + '">- - klasik ters kare beklentisi (n = 2)</text>');
    s.push('<text x="16" y="' + (h - 9) + '" font-size="10" fill="' + C.mut + '">Her nokta belirli sayıda yayın üretmiş yazar grubunu gösterir.</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 4. Bradford birikimli egri ---------- */
  function bradford(A, w, h) {
    w = w || 560; h = h || 340;
    var rows = (A.bradford && A.bradford.rows) || [];
    if (rows.length < 4) return null;
    var x0 = 54, x1 = w - 24, y0 = 66, y1 = h - 44;
    var total = A.bradford.totalArticles || 1, n = rows.length;
    var X = function (i) { return x0 + (x1 - x0) * (i / (n - 1)); };
    var Y = function (v) { return y1 - (y1 - y0) * (v / total); };
    var s = [head(w, h, 'Bradford dağılımı (birikimli)', A.bradford.totalJournals + ' dergi · çekirdek bölge ' + A.bradford.zones[0].journals + ' dergi, makalelerin yüzde ' + A.bradford.zones[0].share + '\'i')];
    s.push(yGrid(x0, x1, y0, y1, total, 4));
    s.push(axes(x0, y0, x1, y1));
    var zoneColors = ['#2e5496', '#7ba0d8', '#c9d8f2'];
    [1, 2, 3].forEach(function (z) {
      var idx = rows.filter(function (r) { return r.zone <= z; }).length - 1;
      if (idx > 0) s.push('<line x1="' + X(idx).toFixed(1) + '" y1="' + y0 + '" x2="' + X(idx).toFixed(1) + '" y2="' + y1 + '" stroke="' + zoneColors[z - 1] + '" stroke-dasharray="3 3" stroke-width="1"/>');
    });
    var pts = rows.map(function (r, i) { return X(i).toFixed(1) + ',' + Y(r.cumulative).toFixed(1); }).join(' ');
    s.push('<polyline points="' + pts + '" fill="none" stroke="' + C.acc + '" stroke-width="2.2"/>');
    s.push('<text x="' + x1 + '" y="' + (y1 + 18) + '" font-size="10" text-anchor="end" fill="' + C.mut + '">dergi sırası (' + n + ')</text>');
    s.push('<text x="' + (x0 - 44) + '" y="' + (y0 - 6) + '" font-size="10" fill="' + C.mut + '">birikimli makale</text>');
    s.push('<text x="16" y="' + (h - 10) + '" font-size="10" fill="' + C.mut + '">Kesikli çizgiler üç Bradford bölgesinin sınırlarını gösterir.</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 5. Stratejik diyagram ---------- */
  function strategic(A, w, h) {
    w = w || 640; h = h || 460;
    var net = A.networks && A.networks.coword;
    if (!net || !net.clusters.length) return null;
    var cl = net.clusters;
    var x0 = 64, x1 = w - 28, y0 = 68, y1 = h - 52;
    var cs = cl.map(function (c) { return c.centrality; }), ds = cl.map(function (c) { return c.density; });
    var maxC = Math.max.apply(null, cs), minC = Math.min.apply(null, cs);
    var maxD = Math.max.apply(null, ds), minD = Math.min.apply(null, ds);
    var padC = (maxC - minC) * 0.28 || (maxC * 0.35) || 1;
    var padD = (maxD - minD) * 0.28 || (maxD * 0.35) || 1;
    var loC = minC - padC, hiC = maxC + padC, loD = minD - padD, hiD = maxD + padD;
    var maxF = Math.max.apply(null, cl.map(function (c) { return c.freq; })) || 1;
    var X = function (v) { return x0 + (x1 - x0) * ((v - loC) / ((hiC - loC) || 1)); };
    var Y = function (v) { return y1 - (y1 - y0) * ((v - loD) / ((hiD - loD) || 1)); };
    var s = [head(w, h, 'Stratejik diyagram (Callon merkezilik ve yoğunluk)', cl.length + ' küme · daire boyutu terim sıklığını gösterir')];
    var mx = X(net.medianCentrality), my = Y(net.medianDensity);
    s.push('<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" fill="#fbfcfe" stroke="' + C.line + '"/>');
    s.push('<line x1="' + mx.toFixed(1) + '" y1="' + y0 + '" x2="' + mx.toFixed(1) + '" y2="' + y1 + '" stroke="' + C.mut + '" stroke-dasharray="4 4"/>');
    s.push('<line x1="' + x0 + '" y1="' + my.toFixed(1) + '" x2="' + x1 + '" y2="' + my.toFixed(1) + '" stroke="' + C.mut + '" stroke-dasharray="4 4"/>');
    s.push('<text x="' + (x0 + 8) + '" y="' + (y0 + 16) + '" font-size="10.5" fill="' + C.mut + '">Niş temalar</text>');
    s.push('<text x="' + (x1 - 8) + '" y="' + (y0 + 16) + '" font-size="10.5" text-anchor="end" fill="' + C.mut + '">Motor temalar</text>');
    s.push('<text x="' + (x0 + 8) + '" y="' + (y1 - 8) + '" font-size="10.5" fill="' + C.mut + '">Yeni doğan veya kaybolan</text>');
    s.push('<text x="' + (x1 - 8) + '" y="' + (y1 - 8) + '" font-size="10.5" text-anchor="end" fill="' + C.mut + '">Temel ve enine temalar</text>');
    cl.slice(0, 14).forEach(function (c, i) {
      var r = 7 + 20 * Math.sqrt(c.freq / maxF);
      var cx = X(c.centrality), cy = Y(c.density);
      var col = PALETTE[i % PALETTE.length];
      s.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + col + '" opacity="0.32" stroke="' + col + '"/>');
      var lab = c.terms[0] || ('küme ' + c.id);
      if (lab.length > 22) lab = lab.slice(0, 20) + '…';
      s.push('<text x="' + cx.toFixed(1) + '" y="' + (cy + r + 11).toFixed(1) + '" font-size="10" text-anchor="middle" fill="' + C.ink + '">' + esc(lab) + '</text>');
    });
    s.push('<text x="' + x1 + '" y="' + (y1 + 20) + '" font-size="10" text-anchor="end" fill="' + C.mut + '">merkezilik →</text>');
    s.push('<text x="' + (x0 - 52) + '" y="' + (y0 - 6) + '" font-size="10" fill="' + C.mut + '">↑ yoğunluk</text>');
    s.push('<text x="16" y="' + (h - 10) + '" font-size="10" fill="' + (cl.length < 3 ? C.err : C.mut) + '">' +
      (cl.length < 3
        ? 'Uyarı: küme sayısı üçten az olduğu için çeyrek yorumu güvenilir değildir. Ağ eşiklerini düşürüp yeniden hesaplayın.'
        : 'Çeyrek sınırları medyan bölmesine dayanır ve eşik değerleri değiştiğinde yer değiştirebilir.') + '</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 6. RPYS ---------- */
  function rpys(A, w, h) {
    w = w || 720; h = h || 320;
    var d = (A.rpys || []).filter(function (r) { return r.yil >= 1850; });
    if (d.length < 5) return null;
    var x0 = 54, x1 = w - 24, y0 = 62, y1 = h - 44;
    var maxAbs = Math.max.apply(null, d.map(function (r) { return Math.abs(r.sapma); })) || 1;
    var mid = (y0 + y1) / 2;
    var bw = Math.max(1.2, (x1 - x0) / d.length - 1);
    var s = [head(w, h, 'Kaynak yayın yılı spektroskopisi (RPYS)', 'beş yıllık medyandan sapma · ' + d[0].yil + '-' + d[d.length - 1].yil)];
    s.push('<line x1="' + x0 + '" y1="' + mid + '" x2="' + x1 + '" y2="' + mid + '" stroke="' + C.line + '"/>');
    d.forEach(function (r, i) {
      var x = x0 + (x1 - x0) * (i / d.length);
      var hgt = (mid - y0) * (Math.abs(r.sapma) / maxAbs);
      var up = r.sapma >= 0;
      s.push('<rect x="' + x.toFixed(1) + '" y="' + (up ? mid - hgt : mid).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.6, hgt).toFixed(1) + '" fill="' + (up ? C.acc2 : '#c3ccda') + '"/>');
    });
    var placed = [];
    (A.rpysPeaks || []).slice(0, 8).forEach(function (p) {
      var i = d.map(function (r) { return r.yil; }).indexOf(p.yil);
      if (i < 0) return;
      var x = x0 + (x1 - x0) * (i / d.length);
      for (var k = 0; k < placed.length; k++) if (Math.abs(placed[k] - x) < 30) return; // cakisma
      if (placed.length >= 5) return;
      placed.push(x);
      var hgt = (mid - y0) * (Math.abs(p.sapma) / maxAbs);
      s.push('<text x="' + x.toFixed(1) + '" y="' + (mid - hgt - 5).toFixed(1) + '" font-size="9.5" text-anchor="middle" fill="' + C.err + '">' + p.yil + '</text>');
    });
    var step = Math.ceil(d.length / 12);
    d.forEach(function (r, i) {
      if (i % step) return;
      var x = x0 + (x1 - x0) * (i / d.length);
      s.push('<text x="' + x.toFixed(1) + '" y="' + (y1 + 14) + '" font-size="9.5" text-anchor="middle" fill="' + C.mut + '">' + r.yil + '</text>');
    });
    s.push('<text x="16" y="' + (h - 8) + '" font-size="10" fill="' + C.mut + '">Yukarı yönlü çubuklar beklenenin üzerinde atıf alan yılları, yani alanın kurucu eserlerinin yoğunlaştığı dönemleri gösterir.</text>');
    return s.join('') + '</svg>';
  }

  /* ---------- 7. Ag haritasi (kuvvet yerlesimi) ---------- */
  function network(net, title, w, h, opts) {
    opts = opts || {};
    if (!net || !net.nodes || net.nodes.length < 3) return null;
    w = w || 760; h = h || 560;
    var maxN = opts.maxNodes || 70;
    var nodes = net.nodes.slice().sort(function (a, b) { return b.freq - a.freq; }).slice(0, maxN);
    var keep = Object.create(null);
    nodes.forEach(function (n, i) { keep[n.id] = i; });
    var edges = net.edges.filter(function (e) { return keep[e.a] !== undefined && keep[e.b] !== undefined; })
      .sort(function (a, b) { return b.w - a.w; }).slice(0, opts.maxEdges || 400);

    /* deterministik baslangic yerlesimi */
    var P = nodes.map(function (n, i) {
      var a = (i * 2.399963);         // altin aci
      var r = 0.42 * Math.sqrt((i + 1) / nodes.length);
      return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a), vx: 0, vy: 0 };
    });
    var maxW = Math.max.apply(null, edges.map(function (e) { return e.w; })) || 1;
    var iterations = opts.iterations || 320;
    for (var it = 0; it < iterations; it++) {
      var k = 0.9 * (1 - it / iterations) + 0.06;
      /* itme */
      for (var i = 0; i < P.length; i++) {
        for (var j = i + 1; j < P.length; j++) {
          var dx = P[i].x - P[j].x, dy = P[i].y - P[j].y;
          var d2 = dx * dx + dy * dy + 0.0004;
          var f = 0.0016 / d2;
          var fx = dx * f, fy = dy * f;
          P[i].vx += fx; P[i].vy += fy; P[j].vx -= fx; P[j].vy -= fy;
        }
      }
      /* cekme */
      edges.forEach(function (e) {
        var a = P[keep[e.a]], b = P[keep[e.b]];
        var dx = b.x - a.x, dy = b.y - a.y;
        var f = 0.055 * (e.w / maxW);
        a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      });
      /* merkez cekimi ve sonumleme */
      P.forEach(function (p) {
        p.vx += (0.5 - p.x) * 0.012; p.vy += (0.5 - p.y) * 0.012;
        p.x += p.vx * k; p.y += p.vy * k;
        p.vx *= 0.82; p.vy *= 0.82;
        p.x = Math.min(0.99, Math.max(0.01, p.x));
        p.y = Math.min(0.99, Math.max(0.01, p.y));
      });
    }
    /* olcekle */
    var xs = P.map(function (p) { return p.x; }), ys = P.map(function (p) { return p.y; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var pad = 60, top = 66;
    var X = function (v) { return pad + (w - 2 * pad) * ((v - minX) / ((maxX - minX) || 1)); };
    var Y = function (v) { return top + (h - top - 30) * ((v - minY) / ((maxY - minY) || 1)); };
    var maxF = Math.max.apply(null, nodes.map(function (n) { return n.freq; })) || 1;

    var s = [head(w, h, title, nodes.length + ' düğüm · ' + edges.length + ' bağ · ' + (net.clusters ? net.clusters.length : 1) + ' küme')];
    edges.forEach(function (e) {
      var a = P[keep[e.a]], b = P[keep[e.b]];
      s.push('<line x1="' + X(a.x).toFixed(1) + '" y1="' + Y(a.y).toFixed(1) + '" x2="' + X(b.x).toFixed(1) + '" y2="' + Y(b.y).toFixed(1) +
        '" stroke="#b9c4d4" stroke-width="' + (0.4 + 2.2 * (e.w / maxW)).toFixed(2) + '" opacity="' + (0.2 + 0.5 * (e.w / maxW)).toFixed(2) + '"/>');
    });
    nodes.forEach(function (n, i) {
      var r = 4 + 16 * Math.sqrt(n.freq / maxF);
      var col = PALETTE[((n.cluster || 1) - 1) % PALETTE.length];
      var cx = X(P[i].x), cy = Y(P[i].y);
      s.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + col + '" opacity="0.72" stroke="#fff" stroke-width="1"/>');
      var lab = String(n.label);
      if (lab.length > 24) lab = lab.slice(0, 22) + '…';
      var fs = 9 + 3 * (n.freq / maxF);
      s.push('<text x="' + cx.toFixed(1) + '" y="' + (cy + r + fs + 3).toFixed(1) + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle" fill="' + C.ink + '">' + esc(lab) + '</text>');
    });
    return s.join('') + '</svg>';
  }

  /* ---------- 8. Halka (donut) ---------- */
  function donut(title, items, w, h) {
    items = (items || []).filter(function (i) { return i.value > 0; }).slice(0, 8);
    if (!items.length) return null;
    w = w || 420; h = h || 300;
    var total = items.reduce(function (a, b) { return a + b.value; }, 0) || 1;
    var cx = 130, cy = 172, R = 76, r = 42;
    var s = [head(w, h, title, 'toplam ' + total)];
    var ang = -Math.PI / 2;
    items.forEach(function (it, i) {
      var a2 = ang + 2 * Math.PI * (it.value / total);
      var large = (a2 - ang) > Math.PI ? 1 : 0;
      var p = [cx + R * Math.cos(ang), cy + R * Math.sin(ang), cx + R * Math.cos(a2), cy + R * Math.sin(a2),
      cx + r * Math.cos(a2), cy + r * Math.sin(a2), cx + r * Math.cos(ang), cy + r * Math.sin(ang)].map(function (v) { return v.toFixed(1); });
      s.push('<path d="M' + p[0] + ',' + p[1] + ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' + p[2] + ',' + p[3] +
        ' L' + p[4] + ',' + p[5] + ' A' + r + ',' + r + ' 0 ' + large + ' 0 ' + p[6] + ',' + p[7] + ' Z" fill="' + PALETTE[i % PALETTE.length] + '" opacity="0.86"/>');
      var ly = 74 + i * 20;
      s.push('<rect x="252" y="' + (ly - 9) + '" width="11" height="11" rx="2" fill="' + PALETTE[i % PALETTE.length] + '"/>');
      var lab = String(it.label); if (lab.length > 18) lab = lab.slice(0, 16) + '…';
      s.push('<text x="270" y="' + ly + '" font-size="11" fill="' + C.ink + '">' + esc(lab) + ' · ' + U.pct(it.value, total) + '%</text>');
      ang = a2;
    });
    return s.join('') + '</svg>';
  }

  /* ---------- Butun sekilleri uret ---------- */
  function buildAll(A, opts) {
    opts = opts || {};
    var out = [];
    function add(id, title, svg) { if (svg) out.push({ id: id, title: title, svg: svg }); }

    add('yillik', 'Şekil 1. Yıllık bilimsel üretim ve atıf birikimi', annual(A));
    add('yazar', 'Şekil 2. En üretken yazarlar', bars('En üretken yazarlar', 'yayın sayısı · yanında toplam atıf', (A.authors || []).slice(0, 15).map(function (a) {
      return { label: a.yazar, value: a.yayin, extra: a.atif + ' atıf, h=' + a.hIndeksi };
    }), 720, { note: 'Yazar adları soyad ve ilk ad baş harfi üzerinden tekilleştirilmiştir.' }));
    add('dergi', 'Şekil 3. En üretken dergiler', bars('En üretken dergiler', 'yayın sayısı', (A.sources || []).slice(0, 15).map(function (s2) {
      return { label: s2.dergi, value: s2.yayin, extra: s2.atif + ' atıf' };
    }), 720, { color: C.acc2, labelWidth: 290 }));
    add('ulke', 'Şekil 4. Ülkelere göre üretim', bars('Ülkelere göre üretim', 'yayın sayısı · MCP çok ülkeli yayın oranıdır', (A.countries || []).slice(0, 15).map(function (c) {
      return { label: c.ulke, value: c.yayin, extra: 'MCP %' + c.MCPorani };
    }), 720, { color: C.ok, labelWidth: 120 }));
    add('kurum', 'Şekil 5. En üretken kurumlar', bars('En üretken kurumlar', 'yayın sayısı', (A.institutions || []).slice(0, 15).map(function (c) {
      return { label: c.kurum, value: c.yayin, extra: c.atif + ' atıf' };
    }), 720, { color: '#6b4c9a', labelWidth: 300 }));
    add('anahtar', 'Şekil 6. En sık anahtar sözcükler', bars('En sık anahtar sözcükler', 'sıklık', (A.keywords || []).slice(0, 20).map(function (k) {
      return { label: k.anahtarSozcuk, value: k.sikllik };
    }), 720, { color: C.warm, labelWidth: 250, note: 'Sorgu terimlerinin listenin başında yer alması beklenen bir yapaylıktır.' }));
    add('lotka', 'Şekil 7. Lotka yasası uyumu', lotka(A));
    add('bradford', 'Şekil 8. Bradford dağılımı', bradford(A));
    add('stratejik', 'Şekil 9. Stratejik diyagram', strategic(A));
    if (A.networks && A.networks.coword) add('agkelime', 'Şekil 10. Ortak kelime ağı', network(A.networks.coword, 'Ortak kelime ağı (kavramsal yapı)', 760, 560, opts.net));
    if (A.networks && A.networks.coauthor) add('agyazar', 'Şekil 11. Ortak yazarlık ağı', network(A.networks.coauthor, 'Ortak yazarlık ağı (sosyal yapı)', 760, 520, opts.net));
    if (A.networks && A.networks.country) add('agulke', 'Şekil 12. Ülke işbirliği ağı', network(A.networks.country, 'Ülke işbirliği ağı', 700, 480, opts.net));
    add('rpys', 'Şekil 13. Kaynak yayın yılı spektroskopisi', rpys(A));
    add('tur', 'Şekil 14. Belge türü dağılımı', donut('Belge türü dağılımı', (A.docTypes || []).map(function (d) { return { label: d.tur, value: d.sayi }; })));
    add('erisim', 'Şekil 15. Açık erişim durumu', donut('Açık erişim durumu', (A.oa || []).map(function (d) { return { label: d.durum, value: d.sayi }; })));
    return out;
  }

  BT.charts = {
    buildAll: buildAll, annual: annual, bars: bars, lotka: lotka, bradford: bradford,
    strategic: strategic, rpys: rpys, network: network, donut: donut, PALETTE: PALETTE
  };
})(typeof self !== 'undefined' ? self : globalThis);
