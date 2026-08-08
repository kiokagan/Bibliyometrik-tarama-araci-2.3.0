/* export.js - cikti ureticileri (bagimliliksiz) */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util, Z = BT.zip;
  var esc = U.escXml;

  /* =========================================================
     XLSX
     ========================================================= */
  function colName(i) {
    var s = '';
    i = i + 1;
    while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }

  function colWidths(rows) {
    var w = [];
    rows.slice(0, 400).forEach(function (r) {
      r.forEach(function (c, i) {
        var len = String(c === undefined || c === null ? '' : c).length;
        w[i] = Math.max(w[i] || 8, Math.min(64, len + 2));
      });
    });
    return w;
  }

  function sheetXml(rows) {
    var w = colWidths(rows);
    var cols = w.length ? '<cols>' + w.map(function (x, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + x + '" customWidth="1"/>';
    }).join('') + '</cols>' : '';
    var out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' + cols + '<sheetData>'];
    rows.forEach(function (row, ri) {
      out.push('<row r="' + (ri + 1) + '">');
      row.forEach(function (cell, ci) {
        var ref = colName(ci) + (ri + 1);
        var style = ri === 0 ? ' s="1"' : '';
        if (typeof cell === 'number' && isFinite(cell)) {
          out.push('<c r="' + ref + '"' + style + '><v>' + cell + '</v></c>');
        } else {
          var v = cell === undefined || cell === null ? '' : String(cell);
          if (v.length > 32000) v = v.slice(0, 32000);
          out.push('<c r="' + ref + '" t="inlineStr"' + style + '><is><t xml:space="preserve">' + esc(v) + '</t></is></c>');
        }
      });
      out.push('</row>');
    });
    out.push('</sheetData><autoFilter ref="A1:' + colName(Math.max(0, (rows[0] || ['']).length - 1)) + Math.max(1, rows.length) + '"/></worksheet>');
    return out.join('');
  }

  function safeSheetName(n, used) {
    var s = String(n).replace(/[\[\]\*\?\/\\:]/g, ' ').slice(0, 28).trim() || 'Sayfa';
    var base = s, i = 2;
    while (used[s]) { s = base.slice(0, 26) + ' ' + i; i++; }
    used[s] = 1;
    return s;
  }

  /* sheets: [{name, rows:[[...]]}] */
  function buildXlsx(sheets) {
    var used = {}, files = [];
    var names = sheets.map(function (s) { return safeSheetName(s.name, used); });

    files.push({
      name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
        '</Types>'
    });
    files.push({
      name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    });
    files.push({
      name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        names.map(function (n, i) { return '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') +
        '</sheets></workbook>'
    });
    files.push({
      name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        names.map(function (n, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (names.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>'
    });
    files.push({
      name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
        '</styleSheet>'
    });
    sheets.forEach(function (s, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s.rows) });
    });
    return Z.makeZip(files);
  }

  /* =========================================================
     DOCX
     ========================================================= */
  function p(text, opts) {
    opts = opts || {};
    var rPr = '<w:rPr>' + (opts.bold ? '<w:b/>' : '') + (opts.italic ? '<w:i/>' : '') +
      '<w:sz w:val="' + (opts.size || 22) + '"/><w:szCs w:val="' + (opts.size || 22) + '"/>' +
      (opts.color ? '<w:color w:val="' + opts.color + '"/>' : '') + '</w:rPr>';
    var pPr = '<w:pPr>' + (opts.style ? '<w:pStyle w:val="' + opts.style + '"/>' : '') +
      '<w:spacing w:before="' + (opts.before || 60) + '" w:after="' + (opts.after || 120) + '" w:line="280" w:lineRule="auto"/>' +
      '<w:jc w:val="' + (opts.align || 'both') + '"/></w:pPr>';
    return '<w:p>' + pPr + '<w:r>' + rPr + '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p>';
  }

  function docTable(header, rows, widths) {
    var total = widths.reduce(function (a, b) { return a + b; }, 0);
    function cell(t, w, bold, fill) {
      return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' +
        (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>' : '') + '</w:tcPr>' +
        '<w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr><w:r><w:rPr>' + (bold ? '<w:b/>' : '') +
        '<w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">' + esc(t) + '</w:t></w:r></w:p></w:tc>';
    }
    var out = ['<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) {
        return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="9AA6B2"/>';
      }).join('') + '</w:tblBorders></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>'];
    out.push('<w:tr><w:trPr><w:tblHeader/></w:trPr>' + header.map(function (h, i) { return cell(h, widths[i], true, true); }).join('') + '</w:tr>');
    rows.forEach(function (r) {
      out.push('<w:tr>' + r.map(function (c, i) { return cell(c === undefined || c === null ? '' : String(c), widths[i], false, false); }).join('') + '</w:tr>');
    });
    out.push('</w:tbl>');
    return out.join('');
  }

  function imageXml(rid, cx, cy, name) {
    var W = Math.round(cx * 9525), H = Math.round(cy * 9525); // px -> EMU
    return '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="60"/></w:pPr><w:r><w:drawing>' +
      '<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
      '<wp:extent cx="' + W + '" cy="' + H + '"/><wp:docPr id="' + rid + '" name="' + esc(name) + '"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="' + rid + '" name="' + esc(name) + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + W + '" cy="' + H + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>' +
      '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }

  /* blocks: [{t:'h1'|'h2'|'p'|'table'|'caption'|'bullet'|'image'}] */
  function buildDocx(blocks) {
    var media = [], ridNext = 2;   // rId1 = styles
    var body = blocks.map(function (b) {
      if (b.t === 'h1') return p(b.x, { style: 'Heading1', bold: true, size: 30, color: '1F3864', align: 'left', before: 260 });
      if (b.t === 'h2') return p(b.x, { style: 'Heading2', bold: true, size: 25, color: '2E5496', align: 'left', before: 200 });
      if (b.t === 'caption') return p(b.x, { bold: true, size: 18, align: 'left', after: 60 });
      if (b.t === 'bullet') return p('• ' + b.x, { align: 'left', after: 60 });
      if (b.t === 'table') return docTable(b.head, b.rows, b.widths);
      if (b.t === 'image' && b.png && b.png.length) {
        var rid = ridNext++;
        var name = 'image' + (media.length + 1) + '.png';
        media.push({ rid: rid, name: name, data: b.png });
        var maxW = 620;
        var scale = Math.min(1, maxW / (b.w || 720));
        return imageXml(rid, Math.round((b.w || 720) * scale), Math.round((b.h || 360) * scale), b.alt || name);
      }
      if (b.t === 'image') return '';
      return p(b.x, {});
    }).join('');

    var docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>';

    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="25"/></w:rPr></w:style>' +
      '</w:styles>';

    var files = [
      {
        name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Default Extension="png" ContentType="image/png"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
          '</Types>'
      },
      {
        name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
      },
      {
        name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          media.map(function (m) {
            return '<Relationship Id="rId' + m.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + m.name + '"/>';
          }).join('') +
          '</Relationships>'
      },
      { name: 'word/document.xml', data: docXml },
      { name: 'word/styles.xml', data: stylesXml }
    ];
    media.forEach(function (m) { files.push({ name: 'word/media/' + m.name, data: m.data }); });
    return Z.makeZip(files);
  }

  /* =========================================================
     TABLO SETI (xlsx + docx ortak)
     ========================================================= */
  var LABEL = {
    kayitSayisi: 'Kayıt sayısı', yilAraligi: 'Yıl aralığı', toplamAtif: 'Toplam atıf',
    yayinBasinaAtif: 'Yayın başına atıf', ortancaAtif: 'Ortanca atıf', hIndeksi: 'h indeksi',
    gIndeksi: 'g indeksi', atifsizYayinOrani: 'Atıfsız yayın oranı (%)', farkliYazar: 'Farklı yazar sayısı',
    yayinBasinaYazar: 'Yayın başına yazar', farkliDergi: 'Farklı dergi sayısı', farkliKurum: 'Farklı kurum sayısı',
    farkliUlke: 'Farklı ülke sayısı', farkliKurumHamYazim: 'Farklı kurum yazımı (normalleştirme öncesi)', acikErisimOrani: 'Açık erişim oranı (%)',
    ozetiOlanKayit: 'Özeti olan kayıt', anahtarSozcuguOlanKayit: 'Anahtar sözcüğü olan kayıt',
    referansListesiOlanKayit: 'Referans listesi olan kayıt', doiOrani: 'DOI oranı (%)',
    yillikBuyumeOrani: 'Yıllık büyüme oranı (%)',
    ilkYuzde1Esigi: 'İlk %1 atıf eşiği', ilkYuzde10Esigi: 'İlk %10 atıf eşiği',
    hIndeksininYillikArtisi: 'h indeksinin yıla oranı', yerelAtifBaglantisi: 'Derlem içi atıf bağlantısı', buyumeHesabiAraligi: 'Büyüme hesabının kapsadığı yıllar',
    tekYazarliYayin: 'Tek yazarlı yayın', cokYazarliYayin: 'Çok yazarlı yayın',
    isbirligiIndeksi: 'İşbirliği indeksi', isbirligiOrani: 'İşbirliği oranı (%)',
    uluslararasiIsbirligiOrani: 'Uluslararası işbirliği oranı (%)', enBuyukYazarSayisi: 'En yüksek yazar sayısı',
    ozetKapsami: 'Öz kapsamı', anahtarSozcukKapsami: 'Anahtar sözcük kapsamı (tüm kaynaklar)',
    yazarAnahtarSozcuguKapsami: 'Yazar anahtar sözcüğü kapsamı', kurumsalAdOlarakAyiklananYazar: 'Kurumsal ad olarak ayıklanan yazar girdisi',
    kurumsalAdOlarakAyiklanan: 'Kurumsal ad olarak ayıklanan yazar girdisi', referansKapsami: 'Referans kapsamı',
    doiKapsami: 'DOI kapsamı', kurumKapsami: 'Kurum kapsamı', ulkeKapsami: 'Ülke kapsamı', yilKapsami: 'Yıl kapsamı',
    sorguTerimiKapsami: 'Sorgu terimi kapsamı (başlık, öz, anahtar sözcük)',
    basHarfliYazarOrani: 'Yalnızca baş harfle verilen yazar girdisi (%)'
  };
  function labeled(obj) {
    return Object.keys(obj).map(function (k) { return [LABEL[k] || k, obj[k]]; });
  }

  function objRows(arr, cols) {
    return (arr || []).map(function (o) { return cols.map(function (c) { return o[c]; }); });
  }

  function recordRows(records) {
    var head = ['Sıra', 'DOI', 'Başlık', 'Yazarlar', 'Yıl', 'Dergi', 'ISSN', 'Yayınevi', 'Cilt', 'Sayı', 'Sayfa',
      'Belge Türü', 'Dil', 'Atıf', 'Referans Sayısı', 'Yazar Anahtar Sözcükleri', 'Veri Tabanı Terimleri', 'Konular', 'Alan Kategorileri',
      'Kurumlar', 'Ülkeler', 'Açık Erişim', 'OA Durumu', 'Fon', 'Kaynak', 'URL', 'Öz'];
    var rows = records.map(function (r, i) {
      return [i + 1, r.doi, r.title, (r.authors || []).map(function (a) { return a.name; }).join('; '), r.year,
      r.journal, r.issn, r.publisher, r.volume, r.issue, r.pages, r.type, r.language, r.citedBy, r.refCount,
      (r.keywords || []).join('; '), (r.dbKeywords || []).join('; '), (r.topics || []).join('; '), (r.categories || []).join('; '),
      (r.institutions || []).join('; '), (r.countries || []).join('; '), r.isOA ? 'Evet' : 'Hayır', r.oaStatus,
      (r.funders || []).join('; '), (r.sources || []).join('; '), r.url, (r.abstract || '').slice(0, 4000)];
    });
    return [head].concat(rows);
  }

  function buildSheets(records, A, meta) {
    var S = [];
    S.push({ name: 'Yöntem Künyesi', rows: meta.methodRows });
    if (meta.prisma) {
      var P = meta.prisma;
      S.push({
        name: 'PRISMA Akışı', rows: [['Aşama', 'Kayıt'], ['Tanımlanan (ham kayıt)', P.tanimlanan]]
          .concat(Object.keys(P.kaynakBazinda || {}).map(function (k) { return ['   ' + k, P.kaynakBazinda[k]]; }))
          .concat([['Mükerrer olarak birleştirilen', P.mukerrer || 0],
          ['Yıl ölçütüyle elenen', P.elenenYil], ['Belge türü ölçütüyle elenen', P.elenenTur],
          ['Dil ölçütüyle elenen', P.elenenDil], ['Atıf eşiğiyle elenen', P.elenenAtif],
          ['Açık erişim ölçütüyle elenen', P.elenenOA], ['Ülke ölçütüyle elenen', P.elenenUlke],
          ['Geçersiz künye nedeniyle elenen', P.elenenGecersiz], ['Ön ve arka madde olarak elenen', P.elenenOnArkaMadde],
          ['Dahil edilen', P.dahilEdilen || 0]])
      });
    }
    if (meta.readiness) {
      var R = meta.readiness;
      S.push({
        name: 'Yeterlilik Puanı', rows: [['Toplam Puan', R.toplamPuan], ['Seviye', R.seviye], [],
        ['Boyut', 'Puan', 'Ağırlık', 'Ölçülen', 'Ölçüt', 'Öneri', 'Beslediği Analizler']]
          .concat(R.boyutlar.map(function (b) { return [b.boyut, b.puan, b.agirlik, b.olculen, b.olcut, b.oneri, b.analizler]; }))
          .concat([[], ['Analiz', 'Durum']])
          .concat(R.analizIzinleri.map(function (x) { return [x.analiz, x.durum]; }))
          .concat([[], ['Kazanç', 'Boyut', 'Yapılacak']])
          .concat(R.recete.map(function (x) { return [x.kazanc, x.boyut, x.yapilacak]; }))
      });
    }
    if (A.health && A.health.length) S.push({ name: 'Derlem Sağlığı', rows: [['Düzey', 'Uyarı']].concat(A.health.map(function (w) { return [w.duzey, w.uyari]; })) });
    S.push({ name: 'Özet Göstergeler', rows: [['Gösterge', 'Değer']].concat(labeled(A.summary)) });
    S.push({ name: 'Kayıtlar', rows: recordRows(records) });
    S.push({ name: 'Yıllık Üretim', rows: [['Yıl', 'Yayın', 'Birikimli', 'Atıf', 'Yayın Başına Atıf', 'Yıllık Ort. Atıf', 'Pay %']].concat(objRows(A.annual, ['yil', 'yayin', 'birikimli', 'atif', 'yayinBasinaAtif', 'yillikOrtalamaAtif', 'pay'])) });
    S.push({ name: 'Yazarlar', rows: [['Yazar', 'Adı Belirsiz', 'Yayın', 'Atıf', 'Yayın Başına Atıf', 'h', 'g', 'İlk Yıl', 'Son Yıl', 'Tek Yazarlı', 'Kurum', 'Ülke', 'ORCID']].concat(objRows(A.authors, ['yazar', 'adBelirsiz', 'yayin', 'atif', 'yayinBasinaAtif', 'hIndeksi', 'gIndeksi', 'ilkYil', 'sonYil', 'tekYazarliYayin', 'kurum', 'ulke', 'orcid'])) });
    S.push({ name: 'Dergiler', rows: [['Dergi', 'Yayın', 'Atıf', 'Yayın Başına Atıf', 'h', 'İlk Yıl', 'Yayınevi']].concat(objRows(A.sources, ['dergi', 'yayin', 'atif', 'yayinBasinaAtif', 'hIndeksi', 'ilkYil', 'yayinevi'])) });
    S.push({ name: 'Kurumlar', rows: [['Kurum', 'Yayın', 'Kesirli Yayın', 'Atıf', 'h', 'Farklı Yazım']].concat(objRows(A.institutions, ['kurum', 'yayin', 'kesirliYayin', 'atif', 'hIndeksi', 'yazimSayisi'])) });
    S.push({ name: 'Ülkeler', rows: [['Ülke', 'Yayın', 'Kesirli Yayın', 'Atıf', 'h', 'SCP', 'MCP', 'MCP %', 'Yayın Başına Atıf']].concat(objRows(A.countries, ['ulke', 'yayin', 'kesirliYayin', 'atif', 'hIndeksi', 'SCP', 'MCP', 'MCPorani', 'yayinBasinaAtif'])) });
    S.push({ name: 'En Çok Atıf Alanlar', rows: [['Başlık', 'Yazarlar', 'Yıl', 'Dergi', 'Atıf', 'Yıllık Atıf', 'DOI', 'Tür', 'Ülke']].concat(objRows(A.topDocs, ['baslik', 'yazarlar', 'yil', 'dergi', 'atif', 'yillikAtif', 'doi', 'tur', 'ulke'])) });
    S.push({ name: 'Anahtar Sözcükler', rows: [['Anahtar Sözcük', 'Sıklık', 'Pay %']].concat(objRows(A.keywords, ['anahtarSozcuk', 'sikllik', 'pay'])) });
    if (A.keywordTrend && A.keywordTrend.length) S.push({ name: 'Tematik Eğilim', rows: [['Dönem', 'Yayın', 'Öne Çıkan Terimler']].concat(objRows(A.keywordTrend, ['donem', 'yayin', 'terimler'])) });
    S.push({ name: 'Belge Türü', rows: [['Tür', 'Sayı', 'Pay %']].concat(objRows(A.docTypes, ['tur', 'sayi', 'pay'])) });
    S.push({ name: 'Dil ve Erişim', rows: [['Dil', 'Sayı', 'Pay %']].concat(objRows(A.languages, ['dil', 'sayi', 'pay'])).concat([[], ['OA Durumu', 'Sayı', 'Pay %']]).concat(objRows(A.oa, ['durum', 'sayi', 'pay'])) });
    if (A.price) S.push({
      name: 'Price ve Yoğunlaşma', rows: [['Gösterge', 'Değer'],
      ['Seçkin yazar sayısı (√N)', A.price.seckinYazarSayisi],
      ['Seçkin yazarların üretim payı %', A.price.seckinYazarPayi],
      ['Price beklentisi %', A.price.beklenen], [],
      ['Yazar Gini', A.concentration.yazarGini], ['Dergi Gini', A.concentration.dergiGini],
      ['Atıf Gini', A.concentration.atifGini],
      ['İlk %20 yazarın üretim payı %', A.concentration.ilkYuzde20YazarPayi],
      ['İlk %20 derginin üretim payı %', A.concentration.ilkYuzde20DergiPayi],
      ['İlk %10 yayının atıf payı %', A.concentration.ilkYuzde10AtifPayi],
      ['İlk %1 yayının atıf payı %', A.concentration.ilkYuzde1AtifPayi]]
        .concat(A.zipf ? [[], ['Zipf üssü', A.zipf.us], ['Zipf R²', A.zipf.r2], ['Değerlendirilen terim', A.zipf.terimSayisi]] : [])
    });
    if (A.localCitations && A.localCitations.length) S.push({
      name: 'Yerel Atıf (LCS)', rows: [['Başlık', 'Yıl', 'Dergi', 'Yerel Atıf', 'Genel Atıf', 'DOI']]
        .concat(objRows(A.localCitations, ['baslik', 'yil', 'dergi', 'yerelAtif', 'genelAtif', 'doi']))
    });
    if (A.thematicFlow && A.thematicFlow.length) S.push({
      name: 'Tematik Geçiş', rows: [['Geçiş', 'Süreklilik %', 'Korunan Terimler', 'Kaybolan Terimler', 'Yeni Terimler']]
        .concat(objRows(A.thematicFlow, ['gecis', 'sureklilik', 'korunanTerimler', 'kaybolanTerimler', 'yeniTerimler']))
    });
    S.push({ name: 'Lotka Yasası', rows: [['Yayın Sayısı', 'Yazar Sayısı', 'Pay %', 'Ters Kare Beklentisi']].concat(objRows(A.lotka.rows, ['docs', 'authors', 'share', 'theoretical'])).concat([[], ['Üs (n)', A.lotka.exponent], ['C sabiti', A.lotka.constant], ['R²', A.lotka.r2], ['Tek yayınlı yazar payı %', A.lotka.singleAuthorShare], ['Toplam yazar', A.lotka.totalAuthors]]) });
    S.push({ name: 'Bradford Yasası', rows: [['Bölge', 'Dergi Sayısı', 'Makale Sayısı', 'Pay %']].concat(objRows(A.bradford.zones, ['zone', 'journals', 'articles', 'share'])).concat([[], ['Sıra', 'Dergi', 'Makale', 'Birikimli', 'Bölge']]).concat(objRows(A.bradford.rows.slice(0, 300), ['rank', 'journal', 'articles', 'cumulative', 'zone'])) });
    S.push({ name: 'İşbirliği', rows: [['Gösterge', 'Değer']].concat(labeled(A.collaboration)) });

    ['coword', 'coauthor', 'country', 'institution'].forEach(function (net) {
      var n = A.networks && A.networks[net];
      if (!n) return;
      var label = { coword: 'Ortak Kelime', coauthor: 'Ortak Yazarlık', country: 'Ülke İşbirliği', institution: 'Kurum Ağı' }[net];
      S.push({ name: label + ' Düğüm', rows: [['Düğüm', 'Sıklık', 'Derece', 'Bağ Gücü', 'Küme']].concat(n.nodes.map(function (x) { return [x.label, x.freq, x.degree, x.strength, x.cluster]; })) });
      S.push({ name: label + ' Kenar', rows: [['Düğüm 1', 'Düğüm 2', 'Ağırlık']].concat(n.edges.slice(0, 5000).map(function (e) { return [e.a, e.b, e.w]; })) });
      S.push({ name: label + ' Küme', rows: [['Küme', 'Etiket', 'Terim Sayısı', 'Toplam Sıklık', 'Merkezilik', 'Yoğunluk', 'Çeyrek', 'Terimler']].concat(n.clusters.map(function (c) { return [c.id, c.label, c.size, c.freq, c.centrality, c.density, c.quadrant, c.terms.join('; ')]; })) });
    });

    if (A.coupling && A.coupling.length) S.push({ name: 'Kaynakça Eşleşmesi', rows: [['Belge 1', 'Yıl 1', 'Belge 2', 'Yıl 2', 'Ortak Referans', 'Salton']].concat(objRows(A.coupling, ['belge1', 'yil1', 'belge2', 'yil2', 'ortakReferans', 'salton'])) });
    if (A.coCitation && A.coCitation.length) S.push({ name: 'Ortak Atıf', rows: [['Referans 1', 'Referans 2', 'Birlikte Atıf']].concat(objRows(A.coCitation, ['referans1', 'referans2', 'birlikteAtif'])) });
    if (A.topReferences && A.topReferences.length) S.push({ name: 'En Çok Atıf Alan Referans', rows: [['Referans', 'Başlık', 'Yıl', 'DOI', 'Derlem İçi Atıf']].concat(objRows(A.topReferences, ['referans', 'baslik', 'yil', 'doi', 'derlemIciAtif'])) });
    if (A.rpys && A.rpys.length) S.push({ name: 'RPYS', rows: [['Yıl', 'Referans Sayısı', '5 Yıl Medyan', 'Sapma']].concat(objRows(A.rpys, ['yil', 'referansSayisi', 'medyan5Yil', 'sapma'])) });
    S.push({ name: 'Veri Kalitesi', rows: [['Gösterge', 'Değer %']].concat(labeled(A.quality)) });
    S.push({ name: 'Kaynak Dağılımı', rows: [['Veri Kaynağı', 'Kayıt']].concat(objRows(A.dataSources, ['kaynak', 'sayi'])) });
    S.push({ name: 'Hata Günlüğü', rows: [['Zaman', 'Düzey', 'Kaynak', 'Mesaj', 'Ayrıntı']].concat(meta.logRows) });
    return S;
  }

  function buildReportBlocks(records, A, meta, figures) {
    var B = [];
    figures = figures || {};
    var figNo = 0, tabNo = 0;
    var I = BT.interpret;

    function para(list) {
      (list || []).forEach(function (x) { if (x && String(x).trim()) B.push({ t: 'p', x: x }); });
    }
    function fig(id, caption) {
      var f = figures[id];
      if (!f || !f.png) return false;
      figNo++;
      B.push({ t: 'caption', x: 'Şekil ' + figNo + '. ' + caption });
      B.push({ t: 'image', png: f.png, w: f.w, h: f.h, alt: caption });
      return true;
    }
    function tablo(caption, head, rows, widths) {
      if (!rows || !rows.length) return false;
      tabNo++;
      B.push({ t: 'caption', x: 'Tablo ' + tabNo + '. ' + caption });
      B.push({ t: 'table', head: head, rows: rows, widths: widths });
      return true;
    }
    var top = function (arr, cols, n) { return objRows((arr || []).slice(0, n || 15), cols); };

    B.push({ t: 'h1', x: 'Bibliyometrik Analiz Raporu' });
    B.push({ t: 'p', x: 'Bu rapor Bibliyometrik Tarama Aracı ile ' + meta.tarih + ' tarihinde üretilmiştir. ' +
      'Bütün tablo ve şekillerin altındaki yorumlar analiz çıktısındaki gerçek değerlerden türetilmiştir. ' +
      'Yeniden üretilebilirlik için yöntem künyesi bölümündeki parametrelerin makalede aynen bildirilmesi önerilir.' });

    /* ---- 1. Yöntem künyesi ---- */
    B.push({ t: 'h1', x: '1. Yöntem Künyesi' });
    tablo('Tarama ve çözümleme parametreleri', ['Parametre', 'Değer'], meta.methodRows.slice(1), [3200, 6000]);
    B.push({ t: 'p', x: 'Yöntem künyesi çalışmanın hangi kaynaktan, hangi sorguyla, hangi tarihte ve hangi ' +
      'sınırlamalarla üretildiğini tek tabloda toplar. Bibliyometrik çalışmalarda sorgu metni ile çalıştırma tarihi ' +
      'bildirilmediğinde araştırma yeniden üretilemez, çünkü veri tabanları sürekli güncellenir ve aynı sorgu ' +
      'birkaç gün sonra farklı sonuç verir. Tablodaki tekilleştirme yöntemi, ağ eşikleri ve kümeleme algoritması ' +
      'satırları da bulguların hangi teknik tercihlere bağlı olduğunu gösterdiği için yöntem bölümüne taşınmalıdır.' });

    /* ---- 1a. PRISMA akışı ---- */
    if (meta.prisma) {
      var P2 = meta.prisma;
      tablo('Kayıt seçim akışı (PRISMA 2020 uyumlu)', ['Aşama', 'Kayıt'], [
        ['Tanımlanan (ham kayıt)', String(P2.tanimlanan)],
        ['Mükerrer olarak birleştirilen', String(P2.mukerrer || 0)],
        ['Ölçütlerle elenen', String(P2.tanimlanan - P2.suzgecSonrasi)],
        ['Dahil edilen', String(P2.dahilEdilen || 0)]
      ], [6000, 3000]);
      B.push({ t: 'p', x: 'PRISMA 2020 akış şeması, kayıtların hangi aşamada ve hangi gerekçeyle elendiğinin ' +
        'sayısal olarak bildirilmesini ister. Bibliyometrik çalışmalarda bu muhasebe çoğunlukla atlanır, oysa ' +
        'derlemin nasıl oluştuğunu görünür kılan tek belgedir. Tanımlanan kayıt sayısı ham toplamı, mükerrer satırı ' +
        'kaynaklar arası örtüşmeyi, elenen satırı ise uygulanan ölçütlerin toplam etkisini gösterir. Excel ' +
        'çıktısındaki ayrıntılı tabloda eleme gerekçeleri tek tek verilmiştir ve yöntem bölümüne doğrudan aktarılabilir.' });
    }

    /* ---- 1b. Yeterlilik puanı ---- */
    if (meta.readiness) {
      var RD = meta.readiness;
      B.push({ t: 'h1', x: '2. Bibliyometrik Yeterlilik Puanı' });
      tablo('Boyut bazında yeterlilik', ['Boyut', 'Puan', 'Ağırlık', 'Ölçülen'],
        RD.boyutlar.map(function (b) { return [b.boyut, b.puan, b.agirlik, b.olculen]; }), [3600, 900, 1000, 3700]);
      B.push({ t: 'p', x: 'Derlemin bibliyometrik yeterlilik puanı ' + RD.toplamPuan + ' / 100 olarak hesaplanmıştır ' +
        've bu değer "' + RD.seviye + '" seviyesine karşılık gelir. Puan, bibliyometrik yöntem alanyazınının ' +
        'gerektirdiği veri koşullarının ne ölçüde karşılandığını ölçer; bulguların doğruluğunu değil, hangi ' +
        'bulgunun kurulabileceğini gösterir. Ağırlıklar, ilgili boyutun kaç analizi beslediğine göre belirlenmiştir: ' +
        'kavramsal yapı verisi ile yazar verisi en yüksek ağırlığı taşır, çünkü bilim haritalama teknikleri bu ' +
        'iki alana bağlıdır. Doksan beş ve üzeri puan, derlemin bütün standart analizler için yeterli olduğunu gösterir.' });
      tablo('Analiz bazında yapılabilirlik', ['Analiz', 'Durum'],
        RD.analizIzinleri.map(function (x) { return [x.analiz, x.durum]; }), [5600, 3400]);
      B.push({ t: 'p', x: '"Yapılmamalı" olarak işaretlenen analizler, gerekli alan kapsamı sağlanmadığı için ' +
        'yanıltıcı sonuç üretir. Bu analizlerin yapılması teknik olarak mümkündür fakat elde edilen tablo, ' +
        'alanın yapısını değil veri tabanının üstveri eksikliğini betimler. "Sınırlı, bildirilerek" durumundaki ' +
        'analizler ise yapılabilir, ancak hangi alt küme üzerinde hesaplandığı bulgu bölümünde açıkça yazılmalıdır.' });
      if (RD.recete.length) {
        tablo('Eksikleri kapatma reçetesi', ['Kazanç', 'Boyut', 'Yapılacak'],
          RD.recete.map(function (x) { return [x.kazanc, x.boyut, x.yapilacak]; }), [1100, 2600, 5300]);
        B.push({ t: 'p', x: 'Reçete, her adımın toplam puana katkısına göre sıralanmıştır. En üstteki adım ' +
          'en yüksek kazancı sağlar. Adımların çoğu ek tarama gerektirmez: eksik alanların OpenAlex üzerinden ' +
          'tamamlanması ve yazar anahtar sözcüğü taşıyan bir kaynağın derleme eklenmesi, puanın büyük bölümünü kapatır.' });
      }
    }

    /* ---- 2. Derlem sağlığı ---- */
    if (A.health && A.health.length) {
      B.push({ t: 'h1', x: '2. Derlem Sağlığı Denetimi' });
      tablo('Otomatik denetim bulguları', ['Düzey', 'Bulgu'], A.health.map(function (h) { return [h.duzey, h.uyari]; }), [1400, 7800]);
      para(I.saglik(A));
    }

    /* ---- 3. Özet göstergeler ---- */
    B.push({ t: 'h1', x: (A.health && A.health.length ? '3' : '2') + '. Özet Göstergeler' });
    tablo('Derlemin temel bibliyometrik göstergeleri', ['Gösterge', 'Değer'],
      labeled(A.summary).map(function (r) { return [r[0], String(r[1])]; }), [5200, 4000]);
    para(I.ozet(A, records));

    /* ---- 4. Yıllık üretim ---- */
    B.push({ t: 'h1', x: '4. Zaman İçindeki Gelişim' });
    tablo('Yıllık yayın ve atıf dağılımı', ['Yıl', 'Yayın', 'Birikimli', 'Atıf', 'Yayın Başına Atıf', 'Pay %'],
      top(A.annual, ['yil', 'yayin', 'birikimli', 'atif', 'yayinBasinaAtif', 'pay'], 45), [1200, 1200, 1500, 1500, 2200, 1600]);
    para(I.yillik(A));
    fig('yillik', 'Yıllık bilimsel üretim ve atıf birikimi');
    B.push({ t: 'p', x: 'Şekilde kesintisiz çizgi yayın sayısını, kesikli çizgi ise ilgili yılın topladığı atıfı gösterir. ' +
      'İki eğrinin ayrıştığı yıllar üretimin arttığı fakat etkinin henüz oluşmadığı dönemleri işaret eder. ' +
      'Bu ayrışmanın son yıllarda görülmesi olağandır ve atıf gecikmesinden kaynaklanır; erken yıllarda görülmesi ise ' +
      'o dönem üretiminin alanda karşılık bulmadığı anlamına gelir.' });

    /* ---- 5. Performans ---- */
    B.push({ t: 'h1', x: '5. Performans Analizi' });
    tablo('En üretken yazarlar', ['Yazar', 'Yayın', 'Atıf', 'Yayın Başına Atıf', 'h', 'İlk-Son Yıl'],
      (A.authors || []).slice(0, 15).map(function (a) { return [a.yazar, a.yayin, a.atif, a.yayinBasinaAtif, a.hIndeksi, a.ilkYil + '-' + a.sonYil]; }),
      [2900, 1000, 1100, 1700, 800, 1700]);
    para(I.yazar(A));
    fig('yazar', 'En üretken yazarlar');

    tablo('En üretken dergiler ve kanallar', ['Dergi', 'Yayın', 'Atıf', 'Yayın Başına Atıf', 'h'],
      (A.sources || []).slice(0, 15).map(function (s2) { return [s2.dergi, s2.yayin, s2.atif, s2.yayinBasinaAtif, s2.hIndeksi]; }),
      [4200, 1100, 1300, 1700, 900]);
    para(I.dergi(A));
    fig('dergi', 'En üretken dergiler');

    tablo('Ülke performansı ve işbirliği örüntüsü', ['Ülke', 'Yayın', 'Atıf', 'h', 'SCP', 'MCP', 'MCP %'],
      (A.countries || []).slice(0, 15).map(function (c) { return [c.ulke, c.yayin, c.atif, c.hIndeksi, c.SCP, c.MCP, c.MCPorani]; }),
      [1800, 1200, 1300, 900, 1100, 1100, 1300]);
    para(I.ulke(A));
    fig('ulke', 'Ülkelere göre üretim ve çok ülkeli yayın oranı');

    if ((A.institutions || []).length) {
      tablo('En üretken kurumlar', ['Kurum', 'Yayın', 'Atıf', 'h'],
        (A.institutions || []).slice(0, 15).map(function (c) { return [c.kurum, c.yayin, c.atif, c.hIndeksi]; }), [5400, 1200, 1400, 900]);
      para(I.kurum(A));
      fig('kurum', 'En üretken kurumlar');
    }

    tablo('En çok atıf alan yayınlar', ['Başlık', 'Yıl', 'Dergi', 'Atıf', 'Yıllık Atıf'],
      (A.topDocs || []).slice(0, 15).map(function (t2) { return [String(t2.baslik).slice(0, 110), t2.yil, String(t2.dergi).slice(0, 45), t2.atif, t2.yillikAtif]; }),
      [4000, 800, 2400, 900, 1100]);
    B.push({ t: 'p', x: 'Atıf sıralaması ile yıllık atıf sıralaması farklı bilgiler taşır. Toplam atıf birikmiş etkiyi, ' +
      'yıllık atıf ise güncel ilgiyi gösterir. Eski bir çalışmanın toplam atıfı yüksek olmakla birlikte yıllık atıfı ' +
      'düşmüşse o eser klasikleşmiş fakat gündemden çekilmiş demektir; yeni bir çalışmanın yıllık atıfı yüksekse ' +
      'alanın şu anki yönelimini temsil ediyordur. Alanyazın taramasında birinci grup kuramsal çerçevede, ' +
      'ikinci grup ise güncel tartışma bölümünde kullanılmalıdır. Ayrıca listede konu dışı görünen kayıtlar varsa ' +
      'sorgunun tüm alanlarda arama yapmasından kaynaklanan gürültüye işaret ederler.' });

    para(I.isbirligi(A));

    /* ---- 6. Yasalar ---- */
    B.push({ t: 'h1', x: '6. Bibliyometrik Yasalar' });
    tablo('Lotka dağılımı', ['Yayın Sayısı', 'Yazar Sayısı', 'Pay %', 'Ters Kare Beklentisi'],
      top(A.lotka.rows, ['docs', 'authors', 'share', 'theoretical'], 12), [2200, 2200, 2000, 2800]);
    para(I.lotka(A));
    fig('lotka', 'Lotka yasası uyumu (log-log ölçek)');

    tablo('Bradford bölgeleri', ['Bölge', 'Dergi Sayısı', 'Makale Sayısı', 'Pay %'],
      objRows(A.bradford.zones, ['zone', 'journals', 'articles', 'share']), [1800, 2600, 2600, 2000]);
    para(I.bradford(A));
    fig('bradford', 'Bradford birikimli dağılımı');

    /* ---- 6b. Yoğunlaşma yasaları ---- */
    if (A.price) {
      tablo('Price yasası ve yoğunlaşma ölçüleri', ['Gösterge', 'Değer'], [
        ['Seçkin yazar sayısı (yazar sayısının karekökü)', String(A.price.seckinYazarSayisi)],
        ['Seçkin yazarların üretim payı %', String(A.price.seckinYazarPayi)],
        ['Price beklentisi %', String(A.price.beklenen)],
        ['Yazar üretimi Gini', String(A.concentration.yazarGini)],
        ['Dergi üretimi Gini', String(A.concentration.dergiGini)],
        ['Atıf dağılımı Gini', String(A.concentration.atifGini)],
        ['İlk %20 yazarın üretim payı %', String(A.concentration.ilkYuzde20YazarPayi)],
        ['İlk %10 yayının atıf payı %', String(A.concentration.ilkYuzde10AtifPayi)],
        ['İlk %1 yayının atıf payı %', String(A.concentration.ilkYuzde1AtifPayi)]
      ].concat(A.zipf ? [['Zipf üssü', String(A.zipf.us)], ['Zipf R²', String(A.zipf.r2)]] : []), [5600, 3400]);
      para(I.yogunlasma(A));
    }

    /* ---- 7. Kavramsal yapı ---- */
    B.push({ t: 'h1', x: '7. Kavramsal Yapı' });
    tablo('En sık anahtar sözcükler', ['Anahtar Sözcük', 'Sıklık', 'Pay %'],
      top(A.keywords, ['anahtarSozcuk', 'sikllik', 'pay'], 20), [5000, 1900, 1900]);
    para(I.anahtar(A, meta));
    fig('anahtar', 'En sık anahtar sözcükler');

    if (A.keywordTrend && A.keywordTrend.length) {
      tablo('Dönemlere göre öne çıkan terimler', ['Dönem', 'Yayın', 'Öne Çıkan Terimler'],
        objRows(A.keywordTrend, ['donem', 'yayin', 'terimler']), [1800, 1000, 6400]);
      para(I.egilim(A));
      if (A.thematicFlow && A.thematicFlow.length) {
        tablo('Dönemler arası tematik geçiş', ['Geçiş', 'Süreklilik %', 'Korunan', 'Kaybolan', 'Yeni'],
          objRows(A.thematicFlow, ['gecis', 'sureklilik', 'korunanTerimler', 'kaybolanTerimler', 'yeniTerimler']),
          [1800, 1100, 2200, 2000, 2000]);
        para(I.gecis(A));
      }
    }

    if (A.networks && A.networks.coword && A.networks.coword.clusters.length) {
      tablo('Ortak kelime kümeleri ve stratejik diyagram konumları',
        ['Küme', 'Etiket', 'Terim', 'Merkezilik', 'Yoğunluk', 'Çeyrek'],
        A.networks.coword.clusters.slice(0, 12).map(function (c) { return [c.id, c.label, c.size, c.centrality, c.density, c.quadrant]; }),
        [900, 3000, 1100, 1500, 1500, 1800]);
      para(I.kume(A));
      fig('agkelime', 'Ortak kelime ağı (kavramsal yapı)');
      fig('stratejik', 'Stratejik diyagram (Callon merkezilik ve yoğunluk)');
      fig('agyazar', 'Ortak yazarlık ağı (sosyal yapı)');
      fig('agulke', 'Ülke işbirliği ağı');
    }

    /* ---- 8. Atıf yapısı ---- */
    var atifVar = (A.coupling && A.coupling.length) || (A.coCitation && A.coCitation.length) || (A.rpysPeaks && A.rpysPeaks.length);
    if (atifVar) {
      B.push({ t: 'h1', x: '8. Atıf Yapısı ve Tarihsel Kökler' });
      if (A.topReferences && A.topReferences.length) {
        tablo('Derlem içinde en çok anılan kaynaklar', ['Başlık veya Kimlik', 'Yıl', 'Derlem İçi Atıf'],
          A.topReferences.slice(0, 15).map(function (x) { return [String(x.baslik || x.referans).slice(0, 110), x.yil, x.derlemIciAtif]; }),
          [6000, 1200, 2000]);
      }
      if (A.coupling && A.coupling.length) {
        tablo('En güçlü kaynakça eşleşmesi çiftleri', ['Belge 1', 'Belge 2', 'Ortak Referans', 'Salton'],
          A.coupling.slice(0, 12).map(function (c) { return [String(c.belge1).slice(0, 70), String(c.belge2).slice(0, 70), c.ortakReferans, c.salton]; }),
          [3400, 3400, 1400, 1000]);
      }
      para(I.eslesme(A));
      if (A.localCitations && A.localCitations.length) {
        tablo('Derlem içinde en çok atıf alan çalışmalar (yerel atıf)', ['Başlık', 'Yıl', 'Yerel Atıf', 'Genel Atıf'],
          A.localCitations.slice(0, 15).map(function (x) { return [String(x.baslik).slice(0, 100), x.yil, x.yerelAtif, x.genelAtif]; }),
          [5200, 900, 1400, 1400]);
        para(I.yerelAtif(A));
      }
      if (A.rpysPeaks && A.rpysPeaks.length) {
        tablo('Kaynak yayın yılı spektroskopisinde tepe yıllar', ['Yıl', 'Referans Sayısı', '5 Yıl Medyanı', 'Sapma'],
          objRows(A.rpysPeaks.slice(0, 15), ['yil', 'referansSayisi', 'medyan5Yil', 'sapma']), [1800, 2600, 2400, 2200]);
        para(I.rpys(A));
        fig('rpys', 'Kaynak yayın yılı spektroskopisi');
      }
    }

    /* ---- 9. Tür, dil, erişim ---- */
    B.push({ t: 'h1', x: '9. Belge Türü, Dil ve Erişim Bileşimi' });
    tablo('Belge türü dağılımı', ['Tür', 'Sayı', 'Pay %'], objRows(A.docTypes, ['tur', 'sayi', 'pay']), [4000, 1600, 1600]);
    tablo('Dil dağılımı', ['Dil', 'Sayı', 'Pay %'], objRows(A.languages, ['dil', 'sayi', 'pay']), [4000, 1600, 1600]);
    para(I.turDil(A));
    fig('tur', 'Belge türü dağılımı');
    fig('erisim', 'Açık erişim durumu');

    /* ---- 10. Veri kalitesi ve sınırlılıklar ---- */
    B.push({ t: 'h1', x: '10. Veri Kalitesi ve Sınırlılıklar' });
    tablo('Alan kapsam oranları', ['Alan Kapsamı', 'Değer %'],
      labeled(A.quality).map(function (r) { return [r[0], String(r[1])]; }), [5600, 3400]);
    para(I.kalite(A));
    B.push({ t: 'p', x: 'Genel sınırlılıklar üç başlıkta toplanır. Birincisi kapsam yanlılığıdır: kullanılan veri ' +
      'tabanları fen bilimleri, mühendislik ve biyomedikal alan lehine yapısal olarak yanlıdır, İngilizce dışı ' +
      'yayınlar ile kitap ağırlıklı beşeri bilim üretimi eksik temsil edilir. İkincisi üstveri yanlılığıdır: ' +
      'adres, anahtar sözcük ve kaynakça alanları veri tabanına göre çok farklı oranlarda doldurulur, dolayısıyla ' +
      'kaynak seçimi bulguyu doğrudan biçimlendirir. Üçüncüsü yöntemsel belirsizliktir: ad tekilleştirmesi, ağ ' +
      'eşikleri ve kümeleme algoritması seçime bağlıdır ve farklı tercihler farklı haritalar üretir. ' +
      'Bu üç sınırlılık bulguları geçersiz kılmaz fakat iddiaların kapsamını belirler; sonuç bölümündeki ' +
      'genellemeler bu sınırlar içinde kurulmalıdır.' });
    return B;
  }

  /* =========================================================
     METIN TABANLI CIKTILAR
     ========================================================= */
  function toCsv(rows, sep) {
    sep = sep || ';';
    return '\ufeff' + rows.map(function (r) { return r.map(U.csvCell).join(sep); }).join('\r\n');
  }

  function toRis(records) {
    var TY = { 'Makale': 'JOUR', 'Derleme': 'JOUR', 'Kitap': 'BOOK', 'Kitap Bölümü': 'CHAP', 'Bildiri': 'CONF', 'Tez': 'THES', 'Ön Baskı': 'JOUR' };
    return records.map(function (r) {
      var L = ['TY  - ' + (TY[r.type] || 'GEN')];
      (r.authors || []).forEach(function (a) { L.push('AU  - ' + a.name); });
      L.push('TI  - ' + r.title);
      if (r.year) L.push('PY  - ' + r.year);
      if (r.journal) L.push('JO  - ' + r.journal);
      if (r.volume) L.push('VL  - ' + r.volume);
      if (r.issue) L.push('IS  - ' + r.issue);
      if (r.pages) L.push('SP  - ' + r.pages);
      if (r.issn) L.push('SN  - ' + r.issn);
      if (r.publisher) L.push('PB  - ' + r.publisher);
      if (r.doi) L.push('DO  - ' + r.doi);
      if (r.url) L.push('UR  - ' + r.url);
      if (r.abstract) L.push('AB  - ' + r.abstract.replace(/\r?\n/g, ' '));
      (r.keywords || []).forEach(function (k) { L.push('KW  - ' + k); });
      if (r.language) L.push('LA  - ' + r.language);
      L.push('ER  - ');
      return L.join('\r\n');
    }).join('\r\n\r\n');
  }

  function toBibtex(records) {
    return records.map(function (r, i) {
      var first = ((r.authors || [])[0] || {}).name || 'anon';
      var key = U.normKey(first).split(' ').pop() + (r.year || '') + (i + 1);
      var t = r.type === 'Kitap' ? 'book' : (r.type === 'Bildiri' ? 'inproceedings' : (r.type === 'Kitap Bölümü' ? 'incollection' : 'article'));
      var f = [];
      f.push('  title = {' + (r.title || '') + '}');
      f.push('  author = {' + (r.authors || []).map(function (a) { return a.name; }).join(' and ') + '}');
      if (r.year) f.push('  year = {' + r.year + '}');
      if (r.journal) f.push('  journal = {' + r.journal + '}');
      if (r.volume) f.push('  volume = {' + r.volume + '}');
      if (r.issue) f.push('  number = {' + r.issue + '}');
      if (r.pages) f.push('  pages = {' + r.pages + '}');
      if (r.doi) f.push('  doi = {' + r.doi + '}');
      if (r.issn) f.push('  issn = {' + r.issn + '}');
      if (r.publisher) f.push('  publisher = {' + r.publisher + '}');
      if ((r.keywords || []).length) f.push('  keywords = {' + r.keywords.join('; ') + '}');
      if (r.abstract) f.push('  abstract = {' + r.abstract.replace(/[{}]/g, '') + '}');
      return '@' + t + '{' + key + ',\n' + f.join(',\n') + '\n}';
    }).join('\n\n');
  }

  /* bibliometrix ve VOSviewer uyumlu WoS duz metin bicimi */
  function toWosPlain(records) {
    var out = ['FN Bibliyometrik Tarama Araci', 'VR 1.0'];
    records.forEach(function (r) {
      out.push('PT J');
      (r.authors || []).forEach(function (a, i) { out.push((i === 0 ? 'AU ' : '   ') + a.name); });
      (r.authors || []).forEach(function (a, i) { out.push((i === 0 ? 'AF ' : '   ') + a.name); });
      out.push('TI ' + (r.title || ''));
      out.push('SO ' + (r.journal || ''));
      if (r.language) out.push('LA ' + r.language);
      out.push('DT ' + (r.typeRaw || r.type || 'Article'));
      if ((r.keywords || []).length) out.push('DE ' + r.keywords.join('; '));
      if ((r.topics || []).length) out.push('ID ' + r.topics.join('; '));
      if (r.abstract) out.push('AB ' + r.abstract.replace(/\r?\n/g, ' '));
      if ((r.institutions || []).length) out.push('C1 ' + r.institutions.map(function (x) { return '[' + ((r.authors[0] || {}).name || '') + '] ' + x; }).join('; '));
      out.push('NR ' + (r.refCount || 0));
      out.push('TC ' + (r.citedBy || 0));
      out.push('Z9 ' + (r.citedBy || 0));
      if (r.publisher) out.push('PU ' + r.publisher);
      if (r.issn) out.push('SN ' + r.issn);
      if (r.year) out.push('PY ' + r.year);
      if (r.volume) out.push('VL ' + r.volume);
      if (r.issue) out.push('IS ' + r.issue);
      if (r.pages) {
        var pp = String(r.pages).split('-');
        out.push('BP ' + pp[0]);
        if (pp[1]) out.push('EP ' + pp[1]);
      }
      if (r.doi) out.push('DI ' + r.doi);
      out.push('UT ' + (r.uid || r.key));
      out.push('ER');
      out.push('');
    });
    out.push('EF');
    return out.join('\r\n');
  }

  /* VOSviewer harita ve ag dosyalari */
  function toVosviewer(net) {
    var idx = {}, map = ['id\tlabel\tweight<Occurrences>\tweight<Links>\tweight<Total link strength>\tcluster'];
    (net.nodes || []).forEach(function (n, i) {
      idx[n.id] = i + 1;
      map.push([i + 1, n.label, n.freq, n.degree, n.strength, n.cluster].join('\t'));
    });
    var netw = (net.edges || []).map(function (e) { return [idx[e.a], idx[e.b], e.w].join('\t'); });
    return { map: map.join('\n'), network: netw.join('\n') };
  }

  /* Yapay zeka paketi */
  function toAiJson(records, A, meta) {
    return JSON.stringify({
      sema: 'bibliyometrik-tarama-araci/1.0',
      uretimTarihi: meta.tarih,
      yontemKunyesi: meta.methodObj,
      derlemSagligi: A.health || [],
      yeterlilikPuani: meta.readiness || null,
      ozetGostergeler: A.summary,
      veriKalitesi: A.quality,
      derlemSagligi: A.health,
      yillikUretim: A.annual,
      yazarlar: A.authors,
      dergiler: A.sources,
      kurumlar: A.institutions,
      ulkeler: A.countries,
      belgeTurleri: A.docTypes,
      diller: A.languages,
      acikErisim: A.oa,
      isbirligi: A.collaboration,
      lotka: A.lotka, price: A.price, yogunlasma: A.concentration, zipf: A.zipf,
      yerelAtiflar: A.localCitations, tematikGecis: A.thematicFlow,
      bradford: { bolgeler: A.bradford.zones, cekirdekDergiler: A.bradford.coreJournals.slice(0, 40) },
      anahtarSozcukler: A.keywords,
      tematikEgilim: A.keywordTrend,
      aglar: {
        ortakKelime: A.networks && A.networks.coword ? { kumeler: A.networks.coword.clusters, dugumler: A.networks.coword.nodes.slice(0, 200) } : null,
        ortakYazarlik: A.networks && A.networks.coauthor ? { kumeler: A.networks.coauthor.clusters } : null,
        ulkeIsbirligi: A.networks && A.networks.country ? { kenarlar: A.networks.country.edges.slice(0, 200) } : null
      },
      kaynakcaEslesmesi: (A.coupling || []).slice(0, 100),
      ortakAtif: (A.coCitation || []).slice(0, 100),
      enCokAtifAlanReferanslar: A.topReferences,
      rpys: A.rpys,
      enCokAtifAlanYayinlar: A.topDocs,
      kayitlar: records.map(function (r) {
        return {
          doi: r.doi, baslik: r.title, yil: r.year, dergi: r.journal, tur: r.type, dil: r.language,
          yazarlar: (r.authors || []).map(function (a) { return a.name; }),
          kurumlar: r.institutions, ulkeler: r.countries,
          anahtarSozcukler: r.keywords, vtTuretimliTerimler: r.dbKeywords, konular: r.topics,
          atif: r.citedBy, referansSayisi: r.refCount, acikErisim: r.isOA, kaynak: r.sources,
          ozet: (r.abstract || '').slice(0, 1200)
        };
      })
    }, null, 1);
  }

  function toJsonl(records) {
    return records.map(function (r) {
      return JSON.stringify({
        doi: r.doi, title: r.title, year: r.year, journal: r.journal, type: r.type, language: r.language,
        authors: (r.authors || []).map(function (a) { return a.name; }),
        institutions: r.institutions, countries: r.countries,
        author_keywords: r.keywords, db_keywords: r.dbKeywords, topics: r.topics,
        cited_by: r.citedBy, references_count: r.refCount, is_oa: r.isOA,
        abstract: r.abstract, url: r.url, sources: r.sources
      });
    }).join('\n');
  }

  function toAiMarkdown(records, A, meta) {
    function tbl(head, rows) {
      return ['| ' + head.join(' | ') + ' |', '| ' + head.map(function () { return '---'; }).join(' | ') + ' |']
        .concat(rows.map(function (r) { return '| ' + r.map(function (c) { return String(c === undefined ? '' : c).replace(/\|/g, '/'); }).join(' | ') + ' |'; })).join('\n');
    }
    var L = [];
    L.push('---');
    L.push('belge_turu: bibliyometrik_analiz_ozeti');
    L.push('uretim_tarihi: ' + meta.tarih);
    L.push('kayit_sayisi: ' + records.length);
    L.push('kaynaklar: ' + (meta.methodObj.kaynaklar || ''));
    L.push('---');
    L.push('');
    L.push('# Bibliyometrik Analiz Özeti (yapay zeka için yapılandırılmış)');
    L.push('');
    L.push('> Bu dosya bir dil modeline girdi olarak verilmek üzere üretilmiştir. Sayısal değerler analiz motorundan gelir; yorum içermez. Bir metin üretirken bu dosyadaki sayıları değiştirmeden kullanın ve kaynak olarak yöntem künyesini bildirin.');
    L.push('');
    if (meta.readiness) {
      L.push('## Bibliyometrik yeterlilik puanı');
      L.push('**' + meta.readiness.toplamPuan + ' / 100 · ' + meta.readiness.seviye + '**');
      L.push('');
      L.push(tbl(['Boyut', 'Puan', 'Ağırlık', 'Ölçülen'], meta.readiness.boyutlar.map(function (b) { return [b.boyut, b.puan, b.agirlik, b.olculen]; })));
      L.push('');
      L.push(tbl(['Analiz', 'Durum'], meta.readiness.analizIzinleri.map(function (x) { return [x.analiz, x.durum]; })));
      L.push('');
      L.push('> "Yapılmamalı" işaretli analizler için bu derlemde yeterli veri yoktur; bunlara dayanan bir yorum üretmeyin.');
      L.push('');
    }
    L.push('## Yöntem künyesi');
    L.push(tbl(['Parametre', 'Değer'], meta.methodRows.slice(1)));
    L.push('');
    if (A.health && A.health.length) {
      L.push('## Derlem sağlığı uyarıları');
      A.health.forEach(function (w) { L.push('- **' + w.duzey + '**: ' + w.uyari); });
      L.push('');
    }
    L.push('## Özet göstergeler');
    L.push(tbl(['Gösterge', 'Değer'], labeled(A.summary)));
    L.push('');
    L.push('## Yıllık üretim');
    L.push(tbl(['Yıl', 'Yayın', 'Atıf', 'Yayın başına atıf'], A.annual.map(function (a) { return [a.yil, a.yayin, a.atif, a.yayinBasinaAtif]; })));
    L.push('');
    L.push('## En üretken yazarlar');
    L.push(tbl(['Yazar', 'Yayın', 'Atıf', 'h'], A.authors.slice(0, 20).map(function (a) { return [a.yazar, a.yayin, a.atif, a.hIndeksi]; })));
    L.push('');
    L.push('## En üretken dergiler');
    L.push(tbl(['Dergi', 'Yayın', 'Atıf', 'h'], A.sources.slice(0, 20).map(function (s) { return [s.dergi, s.yayin, s.atif, s.hIndeksi]; })));
    L.push('');
    L.push('## Ülkeler');
    L.push(tbl(['Ülke', 'Yayın', 'SCP', 'MCP', 'MCP %'], A.countries.slice(0, 20).map(function (c) { return [c.ulke, c.yayin, c.SCP, c.MCP, c.MCPorani]; })));
    L.push('');
    L.push('## Anahtar sözcükler');
    L.push(tbl(['Terim', 'Sıklık'], A.keywords.slice(0, 40).map(function (k) { return [k.anahtarSozcuk, k.sikllik]; })));
    L.push('');
    if (A.networks && A.networks.coword) {
      L.push('## Ortak kelime kümeleri (stratejik diyagram)');
      L.push(tbl(['Küme', 'Merkezilik', 'Yoğunluk', 'Çeyrek', 'Terimler'], A.networks.coword.clusters.slice(0, 10).map(function (c) { return [c.id, c.centrality, c.density, c.quadrant, c.terms.slice(0, 10).join(', ')]; })));
      L.push('');
    }
    L.push('## Yasalar');
    L.push('- Lotka üs değeri: ' + A.lotka.exponent + ' (R² = ' + A.lotka.r2 + '), tek yayınlı yazar payı: %' + A.lotka.singleAuthorShare);
    L.push('- Bradford çekirdek dergi sayısı: ' + (A.bradford.zones[0] ? A.bradford.zones[0].journals : 0) + ' dergi, makalelerin %' + (A.bradford.zones[0] ? A.bradford.zones[0].share : 0) + '\'i');
    L.push('');
    if (A.rpysPeaks && A.rpysPeaks.length) {
      L.push('## RPYS tepe yılları');
      L.push(tbl(['Yıl', 'Referans', 'Sapma'], A.rpysPeaks.slice(0, 12).map(function (r) { return [r.yil, r.referansSayisi, r.sapma]; })));
      L.push('');
    }
    L.push('## En çok atıf alan yayınlar');
    L.push(tbl(['Başlık', 'Yıl', 'Dergi', 'Atıf'], A.topDocs.slice(0, 20).map(function (d) { return [String(d.baslik).slice(0, 110), d.yil, String(d.dergi).slice(0, 45), d.atif]; })));
    L.push('');
    L.push('## Veri kalitesi ve sınırlılık uyarıları');
    labeled(A.quality).forEach(function (r) { L.push('- ' + r[0] + ': %' + r[1]); });
    L.push('- Kullanılan veri tabanları sosyal ve beşeri bilimler ile İngilizce dışı yayınlar bakımından eksik kapsam taşır.');
    L.push('- Yazar ve kurum tekilleştirmesi otomatiktir; yazar düzeyi iddialar elle doğrulanmalıdır.');
    L.push('- Ağ kümeleri eşik ve algoritma seçimine bağlıdır.');
    return L.join('\n');
  }

  /* Butun sekilleri tek ZIP dosyasinda topla */
  function buildSvgZip(charts) {
    var files = charts.map(function (c, i) {
      var n = (i + 1) < 10 ? '0' + (i + 1) : String(i + 1);
      return { name: n + '-' + c.id + '.svg', data: c.svg };
    });
    files.push({
      name: '00-okubeni.txt',
      data: 'Bibliyometrik Tarama Araci - sekil paketi\r\n' +
        'Butun sekiller SVG bicimindedir ve olcek kaybi olmadan buyutulebilir.\r\n' +
        'Word icine eklemek icin dosyayi Inkscape ya da tarayici ile acip PNG olarak kaydedebilir,\r\n' +
        'ya da Word raporundaki gomulu surumleri kullanabilirsiniz.\r\n\r\n' +
        charts.map(function (c, i) { return (i + 1) + '. ' + c.title; }).join('\r\n')
    });
    return Z.makeZip(files);
  }

  BT.exporters = {
    buildSvgZip: buildSvgZip,
    buildXlsx: buildXlsx, buildDocx: buildDocx, buildSheets: buildSheets, buildReportBlocks: buildReportBlocks,
    recordRows: recordRows, toCsv: toCsv, toRis: toRis, toBibtex: toBibtex, toWosPlain: toWosPlain,
    toVosviewer: toVosviewer, toAiJson: toAiJson, toJsonl: toJsonl, toAiMarkdown: toAiMarkdown
  };
})(typeof self !== 'undefined' ? self : globalThis);
