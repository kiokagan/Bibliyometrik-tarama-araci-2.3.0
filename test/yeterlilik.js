/* Veri yeterliligi testi: zenginlestirmenin bibliyometrik yeterlilik puanina
   etkisini, gercek kosumda olculen OpenAlex kapsam oranlarini kullanarak sinar. */
global.self = global;
const path = require('path'), fs = require('fs');
['zip', 'util', 'normalize', 'sources', 'parse-import', 'analysis', 'readiness', 'interpret', 'charts', 'export']
  .forEach(m => require(path.join(__dirname, '..', 'src', m + '.js')));
const BT = global.BT, N = BT.normalize;
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

/* ---- Gerçek koşumdan ölçülen OpenAlex alan kapsamları ---- */
const OA_KAPSAM = { ulke: 0.87, kurum: 0.87, terim: 1.00, oz: 0.97, referans: 0.85, tamAd: 0.96, orcid: 0.45 };

/* ---- Zayıf üstverili derlem üret (Crossref ve S2 profili) ---- */
/* Terimler tematik öbekler halinde kurulur: gerçek alanyazında olduğu gibi
   her çalışma bir tema öbeğinden terim çeker, öbekler arası geçiş seyrektir. */
const TEMALAR = [
  ['critical thinking', 'metacognition', 'reflective practice', 'argumentation', 'reasoning skills', 'epistemic cognition'],
  ['online learning', 'flipped classroom', 'blended learning', 'digital literacy', 'educational technology', 'mooc'],
  ['nursing education', 'clinical reasoning', 'simulation training', 'patient safety', 'clinical judgement', 'bedside teaching'],
  ['engineering ethics', 'employability', 'project based learning', 'design thinking', 'capstone', 'industry collaboration'],
  ['assessment', 'rubric', 'formative assessment', 'curriculum design', 'learning outcomes', 'quality assurance'],
  ['teacher education', 'professional development', 'pedagogical content knowledge', 'mentoring', 'classroom practice', 'reflection']
];
const KW = [].concat.apply([], TEMALAR);
const SUR = ['Wang', 'Zhang', 'Li', 'Liu', 'Chen', 'Yilmaz', 'Smith', 'Garcia', 'Nguyen', 'Kumar'];
const GIV = ['Yingchuan', 'Youliang', 'Wei', 'Ming', 'Ayse', 'John', 'Maria', 'Thi', 'Rahul', 'Xiaoqian'];
const JR = ['Thinking Skills and Creativity', 'BMC Medical Education', 'Frontiers in Psychology', 'Education Sciences',
  'Higher Education Research', 'Nurse Education Today', 'Sustainability', 'PLOS ONE'];

function rnd(seed) { return ((seed * 9301 + 49297) % 233280) / 233280; }

function derlem(n, zayif) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = N.blank();
    r.source = zayif ? (i % 2 ? 'Crossref' : 'Semantic Scholar') : 'OpenAlex';
    r.sources = [r.source];
    r.doi = '10.1000/t' + i;
    r.title = 'Study ' + i + ' on critical thinking in higher education context ' + (i % 30);
    r.year = 2020 + (i % 6);
    r.typeRaw = 'journal-article';
    r.journal = JR[i % JR.length];
    r.language = 'en';
    r.citedBy = Math.max(0, Math.round(40 * Math.pow(rnd(i * 7), 3)));
    const na = 1 + (i % 5);
    for (let a = 0; a < na; a++) {
      /* zayif profilde kaynak yalnizca bas harf verir */
      const sur = SUR[(i + a) % SUR.length], giv = GIV[(i * 3 + a) % GIV.length];
      const nm = zayif && (i + a) % 3 !== 0 ? sur + ' ' + giv.charAt(0) : giv + ' ' + sur;
      r.authors.push({ name: nm, orcid: '', id: '', affil: [], countries: [], position: a + 1 });
    }
    if (!zayif) {
      r.countries = ['TR', 'US', 'GB', 'CN', 'ES'].slice(0, 1 + (i % 3));
      r.institutions = ['Üniversite ' + (i % 40)];
      r.authors.forEach(a => { a.affil = r.institutions.slice(); a.countries = r.countries.slice(); });
      r.abstract = 'Bu çalışma eleştirel düşünmeyi ele alır. ' + i;
      const tg = TEMALAR[i % TEMALAR.length];
      for (let k = 0; k < 4; k++) r.dbKeywords.push(tg[(i + k) % tg.length]);
      r.dbKeywords.push(TEMALAR[(i + 1) % TEMALAR.length][i % 6]);
      r.references = Array.from({ length: 20 }, (_, q) => 'W' + (500 + ((i * 7 + q * 3) % 400)));
      r.refYears = r.references.map((_, q) => 1985 + ((i + q * 5) % 38));
    } else {
      if (i % 5 === 0) r.abstract = 'Kısa öz ' + i;
      if (i % 12 === 0) { const tg2 = TEMALAR[i % TEMALAR.length]; for (let k = 0; k < 4; k++) r.keywords.push(tg2[(i + k) % tg2.length]); }
      if (i % 4 === 0) { r.institutions = ['Üniversite ' + (i % 40)]; }
      if (i % 9 === 0) r.countries = ['US'];
      if (i % 3 === 0) { r.references = Array.from({ length: 15 }, (_, q) => 'W' + (500 + ((i * 5 + q) % 400))); }
    }
    out.push(N.finalize(r));
  }
  return out;
}

const meta = { openalexSuzgeci: 'x', calistirmaTarihi: new Date().toISOString(), tekillestirme: 'DOI ve normalize başlık' };
const plan = { yearFrom: 2020, yearTo: 2026, maxRecords: 10000 };
const opts = {
  top: 25, includeDbKeywords: true, dropDisciplineLabels: true, kwMinFreq: 3, kwMaxNodes: 150,
  knn: 8, auMinFreq: 2, periods: 3, planYearFrom: 2020, planYearTo: 2026,
  queryTerms: ['critical thinking', 'higher education']
};

console.log('\n== 1. Zayıf üstverili derlem (zenginleştirme öncesi) ==');
const zayif = derlem(1200, true);
const A1 = BT.analysis.run(zayif, opts);
const R1 = BT.readiness.score(A1, zayif, meta, plan);
console.log('  yeterlilik puanı: ' + R1.toplamPuan + ' (' + R1.seviye + ')');
R1.boyutlar.forEach(b => console.log('    %s %s'.replace('%s', b.boyut.padEnd(42)).replace('%s', String(b.puan).padStart(3))));
ok(R1.toplamPuan < 70, 'Zayıf üstveri düşük puan üretiyor: ' + R1.toplamPuan);
ok(R1.analizIzinleri.some(x => x.durum === 'Yapılmamalı'), 'Yetersiz boyutlar için analiz engellenmiş');

console.log('\n== 2. Sahte OpenAlex ile zenginleştirme ==');
let istek = 0;
global.fetch = function (url) {
  istek++;
  const dec = decodeURIComponent(url);
  const doiler = ((dec.match(/doi:([^&]*)/) || [])[1] || '').split('|').filter(Boolean);
  const results = doiler.map((doi, k) => {
    const i = Number(String(doi).replace('10.1000/t', '')) || k;
    const w = {
      id: 'https://openalex.org/W' + i, doi: 'https://doi.org/' + doi,
      display_name: 'Study ' + i, publication_year: 2020 + (i % 6), type: 'article', language: 'en',
      cited_by_count: 1, authorships: [], primary_location: { source: { display_name: JR[i % JR.length] } },
      biblio: {}, keywords: [], topics: [], open_access: { is_oa: true, oa_status: 'gold' },
      referenced_works: [], referenced_works_count: 0, abstract_inverted_index: null, ids: {}
    };
    const na = 1 + (i % 5);
    for (let a = 0; a < na; a++) {
      const sur = SUR[(i + a) % SUR.length], giv = GIV[(i * 3 + a) % GIV.length];
      const varAdres = rnd(i * 11 + a) < OA_KAPSAM.kurum;
      w.authorships.push({
        author: {
          display_name: rnd(i * 13 + a) < OA_KAPSAM.tamAd ? giv + ' ' + sur : sur + ' ' + giv.charAt(0),
          orcid: rnd(i * 17 + a) < OA_KAPSAM.orcid ? 'https://orcid.org/0000-0001-0000-' + (1000 + i % 9000) : null
        },
        institutions: varAdres ? [{ display_name: 'Üniversite ' + (i % 40), country_code: ['TR', 'US', 'GB', 'CN', 'ES'][i % 5] }] : []
      });
    }
    if (rnd(i * 19) < OA_KAPSAM.terim) {
      const ti = i % TEMALAR.length, tg3 = TEMALAR[ti];
      const adet = 2 + (ti % 4);                       /* temalar farklı yoğunlukta */
      for (let k2 = 0; k2 < adet; k2++) w.keywords.push({ display_name: tg3[(i + k2) % tg3.length] });
      if (ti % 2 === 0) w.keywords.push({ display_name: TEMALAR[(ti + 1) % TEMALAR.length][i % 6] });
      if (ti === 0) w.keywords.push({ display_name: TEMALAR[(ti + 3) % TEMALAR.length][(i + 2) % 6] });
    }
    if (rnd(i * 23) < OA_KAPSAM.oz) {
      w.abstract_inverted_index = {};
      ('This study investigates critical thinking development in higher education settings using a mixed methods design with students and instructors across several institutions')
        .split(' ').forEach(function (word, pos) { (w.abstract_inverted_index[word] = w.abstract_inverted_index[word] || []).push(pos); });
    }
    if (rnd(i * 29) < OA_KAPSAM.referans) {
      w.referenced_works = Array.from({ length: 20 }, (_, q) => 'https://openalex.org/W' + (500 + ((i * 7 + q * 3) % 400)));
      w.referenced_works_count = 20;
    }
    return w;
  });
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ results }), text: () => Promise.resolve('') });
};

BT.util.State.aborted = false;
BT.sources.enrichFromOpenAlex(zayif, { openalexKey: 'K' }, null).then(res => {
  console.log('  tamamlanan kayıt: ' + res.doldurulan + ' · istek: ' + istek);
  ok(res.doldurulan > 1000, 'Kayıtların büyük bölümü tamamlandı: ' + res.doldurulan);

  /* referans yılları */
  zayif.forEach(r => { if (!r.refYears.length && r.references.length) r.refYears = r.references.map((_, q) => 1985 + (q % 38)); });

  const A2 = BT.analysis.run(zayif, opts);
  const R2 = BT.readiness.score(A2, zayif, meta, plan);
  console.log('\n== 3. Zenginleştirme sonrası ==');
  console.log('  yeterlilik puanı: ' + R2.toplamPuan + ' (' + R2.seviye + ')');
  R2.boyutlar.forEach(b => {
    const onceki = R1.boyutlar.filter(x => x.boyut === b.boyut)[0];
    const fark = b.puan - (onceki ? onceki.puan : 0);
    console.log('    ' + b.boyut.padEnd(42) + String(b.puan).padStart(3) + '  (' + (fark >= 0 ? '+' : '') + fark + ')  ' + b.olculen);
  });
  ok(R2.toplamPuan >= 95, 'Zenginleştirme sonrası puan 95 ve üzeri: ' + R2.toplamPuan);
  ok(R2.toplamPuan - R1.toplamPuan >= 30, 'Puan artışı: +' + (R2.toplamPuan - R1.toplamPuan));

  console.log('\n== 4. Analiz yapılabilirliği ==');
  R2.analizIzinleri.forEach(x => console.log('    ' + x.analiz.padEnd(42) + x.durum));
  const yapilabilir = R2.analizIzinleri.filter(x => x.durum === 'Yapılabilir').length;
  ok(yapilabilir === R2.analizIzinleri.length, 'Bütün standart analizler yapılabilir durumda (' + yapilabilir + '/' + R2.analizIzinleri.length + ')');

  console.log('\n== 5. Veri doğruluğu denetimleri ==');
  const q = A2.quality;
  ok(q.ulkeKapsami >= 75, 'Ülke kapsamı: %' + q.ulkeKapsami);
  ok(q.kurumKapsami >= 75, 'Kurum kapsamı: %' + q.kurumKapsami);
  ok(q.referansKapsami >= 60, 'Kaynakça kapsamı: %' + q.referansKapsami);
  ok(q.ozetKapsami >= 85, 'Öz kapsamı: %' + q.ozetKapsami);
  ok(q.temaTerimiKapsami >= 70, 'Tema terimi kapsamı: %' + q.temaTerimiKapsami);
  ok(q.basHarfliYazarOrani <= 12, 'Baş harfli yazar girdisi: %' + q.basHarfliYazarOrani);
  ok(A2.networks.coword.clusters.filter(c => c.size >= 3).length >= 3,
    'Ortak kelime ağı anlamlı küme üretti: ' + A2.networks.coword.clusters.filter(c => c.size >= 3).length);
  const ceyrekler = {};
  A2.networks.coword.clusters.forEach(c => ceyrekler[c.quadrant] = 1);
  ok(Object.keys(ceyrekler).length >= 3, 'Stratejik diyagram en az üç çeyreğe yayıldı: ' + Object.keys(ceyrekler).join(', '));
  ok(A2.networks.coword.clusters.every(c => c.quadrant), 'Bütün kümelere çeyrek atandı');
  ok(A2.rpys.length > 0, 'RPYS hesaplanabildi: ' + A2.rpys.length + ' yıl');
  ok(A2.coupling.length > 0, 'Kaynakça eşleşmesi üretildi: ' + A2.coupling.length + ' çift');

  console.log('\n== 6. Ad çözünürlüğü ==');
  const orcidli = zayif.filter(r => (r.authors || []).some(a => a.orcid)).length;
  ok(orcidli > 500, 'ORCID taşıyan kayıt: ' + orcidli);
  const ilk10 = A2.authors.slice(0, 10).filter(a => a.adBelirsiz === 'evet').length;
  ok(ilk10 <= 2, 'İlk on yazarın en çok ikisi belirsiz ad: ' + ilk10);

  console.log('\n== 6b. Kuramsal bileşen kapsaması ==');
  const bilesenler = [
    ['Lotka yasası', !!(A2.lotka && A2.lotka.exponent)],
    ['Bradford yasası', !!(A2.bradford && A2.bradford.zones.length === 3)],
    ['Price yasası (seçkin kadro)', !!(A2.price && A2.price.seckinYazarSayisi)],
    ['Zipf yasası (terim sıra-sıklık)', !!(A2.zipf && A2.zipf.us)],
    ['Pareto ve Gini yoğunlaşması', !!(A2.concentration && A2.concentration.atifGini !== undefined)],
    ['h ve g indeksi', A2.summary.hIndeksi > 0 && A2.summary.gIndeksi > 0],
    ['İlk %1 ve %10 eşikleri', A2.summary.ilkYuzde1Esigi !== undefined],
    ['SCP ve MCP ayrımı', A2.countries.length > 0 && A2.countries[0].SCP !== undefined],
    ['Kesirli sayım', A2.countries.length > 0 && A2.countries[0].kesirliYayin !== undefined],
    ['İşbirliği indeksi', A2.collaboration.isbirligiIndeksi > 0],
    ['Yerel atıf (LCS)', Array.isArray(A2.localCitations)],
    ['Ortak kelime ağı', A2.networks.coword.nodes.length > 0],
    ['Ortak yazarlık ağı', !!A2.networks.coauthor],
    ['Ülke işbirliği ağı', !!A2.networks.country],
    ['Birliktelik gücü normalleştirmesi', A2.networks.coword.edges.length > 0 && A2.networks.coword.edges[0].s !== undefined],
    ['Callon merkezilik ve yoğunluk', A2.networks.coword.clusters.every(c => c.centrality !== undefined)],
    ['Stratejik diyagram çeyrekleri', A2.networks.coword.clusters.every(c => !!c.quadrant)],
    ['Kaynakça eşleşmesi (Salton)', A2.coupling.length > 0 && A2.coupling[0].salton !== undefined],
    ['Ortak atıf', Array.isArray(A2.coCitation)],
    ['RPYS', A2.rpys.length > 0],
    ['Tematik eğilim', A2.keywordTrend.length > 0],
    ['Tematik geçiş matrisi', A2.thematicFlow.length > 0],
    ['Veri kalitesi kapsam tablosu', !!A2.quality],
    ['Derlem sağlığı denetimi', Array.isArray(A2.health)],
    ['Yeterlilik puanı', R2.toplamPuan > 0]
  ];
  bilesenler.forEach(([ad, v]) => ok(v, 'Kuramsal bileşen: ' + ad));
  const kapsanan = bilesenler.filter(b => b[1]).length;
  console.log('  → kuramsal bileşen kapsaması: ' + kapsanan + '/' + bilesenler.length +
    ' (%' + Math.round(100 * kapsanan / bilesenler.length) + ')');
  ok(kapsanan / bilesenler.length >= 0.95, 'Kuramsal kapsama %95 ve üzeri');

  console.log('\n== 7. Çıktı bütünlüğü ==');
  const meta2 = {
    tarih: '2026-08-07 20:00', methodObj: meta,
    methodRows: [['Parametre', 'Değer']].concat(Object.keys(meta).map(k => [k, String(meta[k])])),
    logRows: [['t', 'BILGI', 'x', 'y', '']], readiness: R2,
    prisma: { tanimlanan: 1500, kaynakBazinda: { Crossref: 800, 'Semantic Scholar': 700 }, mukerrer: 300,
      elenenYil: 0, elenenTur: 0, elenenDil: 0, elenenAtif: 0, elenenOA: 0, elenenUlke: 0,
      elenenGecersiz: 0, elenenOnArkaMadde: 0, suzgecSonrasi: 1500, dahilEdilen: 1200 }
  };
  const sheets = BT.exporters.buildSheets(zayif, A2, meta2);
  ok(sheets.some(s => s.name.indexOf('Yeterlilik') === 0), 'Excel çıktısında yeterlilik sayfası var');
  ok(sheets.some(s => s.name.indexOf('PRISMA') === 0), 'Excel çıktısında PRISMA akış sayfası var');
  ok(sheets.some(s => s.name.indexOf('Price') === 0), 'Excel çıktısında Price ve yoğunlaşma sayfası var');

  const blocks = BT.exporters.buildReportBlocks(zayif, A2, meta2, {});
  ok(blocks.some(b => b.t === 'h1' && b.x.indexOf('Yeterlilik') > 0), 'Word raporunda yeterlilik bölümü var');
  ok(blocks.some(b => b.t === 'caption' && b.x.indexOf('PRISMA') > 0), 'Word raporunda PRISMA akış tablosu var');
  ok(blocks.some(b => b.t === 'caption' && b.x.indexOf('Price') > 0), 'Word raporunda Price ve yoğunlaşma tablosu var');
  const paraSay = blocks.filter(b => b.t === 'p').length, tabSay = blocks.filter(b => b.t === 'table').length;
  ok(paraSay >= tabSay, 'Her tablo için yorum paragrafı var (' + tabSay + ' tablo, ' + paraSay + ' paragraf)');
  const md = BT.exporters.toAiMarkdown(zayif, A2, meta2);
  ok(md.indexOf('yeterlilik puanı') > 0, 'Markdown çıktısında yeterlilik puanı var');
  const aj = JSON.parse(BT.exporters.toAiJson(zayif, A2, meta2));
  ok(aj.yeterlilikPuani && aj.yeterlilikPuani.toplamPuan === R2.toplamPuan, 'YZ JSON çıktısında yeterlilik puanı var');

  console.log('\n' + (fail === 0 ? '✅ VERİ YETERLİLİĞİ TESTLERİ GEÇTİ' : '❌ ' + fail + ' TEST BAŞARISIZ'));
  process.exit(fail ? 1 : 0);
}).catch(e => { console.error('ÇÖKTÜ', e); process.exit(1); });
