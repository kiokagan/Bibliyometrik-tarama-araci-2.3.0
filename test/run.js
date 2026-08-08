/* Node test kosucusu - tarayici disi mantik sinamasi */
global.self = global;
global.fetch = global.fetch || function () { return Promise.reject(new Error('fetch yok')); };
const fs = require('fs');
const path = require('path');

['zip', 'util', 'normalize', 'sources', 'parse-import', 'analysis', 'interpret', 'export'].forEach(m => {
  require(path.join(__dirname, '..', 'src', m + '.js'));
});
const BT = global.BT;
let fail = 0;
function ok(cond, msg) { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fail++; }

/* ---------- 1. Sahte derlem uret ---------- */
const AUTHORS = [];
for (let i = 0; i < 500; i++) AUTHORS.push('Yazar' + i + ' Soyad' + (i % 97));
// Lotka benzeri secim: kucuk indisli yazarlar cok daha sik secilir
function pickAuthor(seed) {
  const r = ((seed * 9301 + 49297) % 233280) / 233280;
  return AUTHORS[Math.floor(Math.pow(r, 3) * AUTHORS.length)];
}
const JOURNALS = ['Scientometrics', 'Journal of Informetrics', 'Coğrafi Bilimler Dergisi', 'Applied Geography', 'Social Sciences'];
const KW = ['toponymy', 'cultural geography', 'gis', 'place names', 'bibliometrics', 'urban', 'rural', 'identity', 'landscape', 'turkey'];
const CTY = ['TR', 'US', 'GB', 'CN', 'DE'];

function mock(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = BT.normalize.blank();
    r.source = i % 3 === 0 ? 'OpenAlex' : (i % 3 === 1 ? 'Crossref' : 'Web of Science');
    r.doi = '10.1234/test.' + i;
    r.title = 'Örnek çalışma ' + i + ': toponymy and cultural geography in region ' + (i % 7);
    r.abstract = 'Bu çalışma yer adları üzerine bir inceleme sunar. Örnek metin ' + i;
    r.year = 2005 + (i % 20);
    r.type = i % 9 === 0 ? 'Derleme' : 'Makale';
    r.typeRaw = 'Article';
    r.language = i % 5 === 0 ? 'tr' : 'en';
    r.citedBy = Math.max(0, (100 - i * 3) % 97);
    const na = 1 + (i % 4);
    for (let a = 0; a < na; a++) {
      const nm = pickAuthor(i * 31 + a * 7 + 1);
      r.authors.push({ name: nm, orcid: a === 0 ? '0000-0001-0000-000' + (i % 10) : '', id: '', affil: ['Üniversite ' + ((i + a) % 5)], countries: [CTY[(i + a) % CTY.length]], position: a + 1, corresponding: a === 0 });
      r.institutions.push('Üniversite ' + ((i + a) % 5));
      r.countries.push(CTY[(i + a) % CTY.length]);
    }
    r.journal = JOURNALS[i % JOURNALS.length];
    r.issn = '1234-567' + (i % 10);
    r.publisher = i % 2 ? 'Springer' : 'Elsevier';
    r.volume = String(10 + (i % 5)); r.issue = String(1 + (i % 4)); r.pages = (i * 10) + '-' + (i * 10 + 12);
    for (let k = 0; k < 4; k++) r.keywords.push(KW[(i + k) % KW.length]);
    r.topics = ['Human Geography'];
    r.isOA = i % 3 === 0; r.oaStatus = r.isOA ? 'gold' : 'closed';
    r.references = [];
    for (let q = 0; q < 12; q++) r.references.push('W' + (1000 + ((i * 7 + q * 3) % 60)));
    r.refYears = r.references.map((_, q) => 1960 + ((i + q * 5) % 60));
    out.push(BT.normalize.finalize(r));
  }
  return out;
}

console.log('\n== 1. Kayıt üretimi ve tekilleştirme ==');
let recs = mock(300);
recs = recs.concat(mock(20));               // kasıtlı mükerrer
const ded = BT.normalize.dedupe(recs);
ok(ded.records.length === 300, 'Tekilleştirme 300 benzersiz kayıt döndürdü (' + ded.records.length + ', ' + ded.duplicates + ' mükerrer)');
recs = ded.records;

console.log('\n== 1b. Ad ve tür normalizasyonu ==');
const ak = BT.util.authorKey;
ok(ak('Alperen Kayserili') === ak('Kayserili, Alperen'), 'Ad ve soyad sırası fark etmiyor: ' + ak('Alperen Kayserili'));
ok(ak('Yingchuan Wang') !== ak('Yiming Wang'), 'Aynı soyad ve baş harfli farklı kişiler ayrı tutuluyor');
ok(ak('Inge van der Hoeven') === ak('Van Der Hoeven Inge'), 'Parçacıklı soyad iki yazımda da eşleşiyor: ' + ak('Inge van der Hoeven'));
ok(ak('Aldhowayan AM') === 'aldhowayan am', 'Sondaki baş harf öbeği soyad sanılmıyor: ' + ak('Aldhowayan AM'));
ok(BT.util.isInitialKey('wang y') && !BT.util.isInitialKey('wang yingchuan'), 'Baş harfli anahtar ayırt ediliyor');
const rsv = BT.util.buildKeyResolver([
  BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'a', year: 2020, authors: [{ name: 'Alperen Kayserili' }] })),
  BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'b', year: 2021, authors: [{ name: 'Kayserili A' }] }))
]);
ok(rsv({ name: 'Kayserili A' }) === 'kayserili alperen', 'Tek aday varsa baş harfli yazım tam ada bağlandı');
const rsv2 = BT.util.buildKeyResolver([
  BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'a', year: 2020, authors: [{ name: 'Yingchuan Wang' }, { name: 'Yiming Wang' }, { name: 'Wang Y' }] }))
]);
ok(rsv2({ name: 'Wang Y' }) === 'wang y', 'Birden çok aday varsa belirsizlik korunuyor');
const rsv3 = BT.util.buildKeyResolver([
  BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'a', year: 2020, authors: [{ name: 'A Yilmaz', orcid: '0000-1' }] })),
  BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'b', year: 2021, authors: [{ name: 'Ayse Yilmaz', orcid: '0000-1' }] }))
]);
ok(rsv3({ name: 'A Yilmaz', orcid: '0000-1' }) === rsv3({ name: 'Ayse Yilmaz', orcid: '0000-1' }), 'ORCID iki yazımı birleştiriyor');
ok(BT.util.isOrganizationName('Philosophy Documentation Center') && !BT.util.isOrganizationName('Ayşe Yılmaz'),
  'Kurumsal ad yazardan ayrılıyor');
ok(BT.normalize.mapType('JournalArticle') === 'Makale' && BT.normalize.mapType('conference-paper') === 'Bildiri' &&
  BT.normalize.mapType('Systematic Review') === 'Derleme', 'Ham belge türleri Türkçe etikete eşleniyor');
ok(BT.normalize.mapType('Makale') === 'Makale' && BT.normalize.mapType('Kitap Bölümü') === 'Kitap Bölümü',
  'Eşleme geri döngüde bozulmuyor');
ok(BT.normalize.isFrontMatter('Index') && BT.normalize.isFrontMatter('References') && !BT.normalize.isFrontMatter('Teaching critical thinking'),
  'Ön ve arka madde başlıkları saptanıyor');
const withOrg = mock(5);
withOrg[0].authors.push({ name: 'Philosophy Documentation Center', orcid: '', id: '', affil: [], countries: [], position: 9 });
const fin = BT.normalize.finalize(withOrg[0]);
ok(fin.authors[fin.authors.length - 1].isOrg === true, 'Kurumsal ad kayıtta işaretleniyor');
const Aorg = BT.analysis.run(withOrg, {});
ok(!Aorg.authors.some(a => /Documentation Center/.test(a.yazar)), 'Kurumsal ad yazar tablosuna girmiyor');

console.log('\n== 2. Süzgeçler ==');
const flt = BT.normalize.applyFilters(recs, { yearFrom: 2010, yearTo: 2020, docTypes: ['Makale'], minCites: 0 });
ok(flt.records.every(r => r.year >= 2010 && r.year <= 2020 && r.type === 'Makale'), 'Yıl ve tür süzgeci çalışıyor (' + flt.records.length + ' kayıt kaldı)');
const fmRec = BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'Index', year: 2020, type: 'Makale' }));
const fm = BT.normalize.applyFilters(recs.concat([fmRec]), { dropFrontMatter: true });
ok(fm.dropped.onArkaMadde === 1, 'Ön madde kaydı elendi');

console.log('\n== 3. Sorgu kurucu ==');
const alanTesti = BT.sources.previewQueries({ rows: [{ text: 'x y', field: 'keyword', op: 'AND' }], maxRecords: 10 });
ok(alanTesti.wos.indexOf('TS=') >= 0 && alanTesti.scopus.indexOf('TITLE-ABS-KEY') >= 0,
  'Başlık, öz ve anahtar sözcük alanı her veri tabanında aynı kapsama eşleniyor');
const akTesti = BT.sources.previewQueries({ rows: [{ text: 'x y', field: 'authorkeyword', op: 'AND' }], maxRecords: 10 });
ok(akTesti.wos.indexOf('AK=') >= 0 && akTesti.scopus.indexOf('KEY(') >= 0 && akTesti.epmc.indexOf('KW:') >= 0,
  'Yalnızca yazar anahtar sözcüğü alanı ayrı eşleniyor');
const plan = {
  rows: [
    { text: 'toponymy', field: 'all', op: 'AND' },
    { text: 'cultural geography', field: 'title', op: 'AND', exact: true },
    { text: 'place names', field: 'authorkeyword', op: 'OR' },
    { text: 'toponymie', field: 'authorkeyword', op: 'OR' },
    { text: 'medicine', field: 'all', op: 'NOT' }
  ],
  yearFrom: 2010, yearTo: 2025, maxRecords: 500, pageSize: 100, sort: 'relevance',
  wosDocTypes: ['Article', 'Review'], scopusDocTypes: ['ar', 're']
};
const qs = BT.sources.previewQueries(plan);
console.log('   OpenAlex : ' + qs.openalex.slice(0, 190));
console.log('   WoS      : ' + qs.wos);
console.log('   Scopus   : ' + qs.scopus);
console.log('   EuropePMC: ' + qs.epmc);
ok(qs.wos.indexOf('ALL=(toponymy)') >= 0 && qs.wos.indexOf('NOT') >= 0 && qs.wos.indexOf('PY=2010-2025') >= 0, 'WoS sorgusu doğru kuruldu');
ok(qs.wos.indexOf('AK=("place names")') >= 0, 'Yalnızca anahtar sözcük alanı AK= olarak eşlendi');
ok(qs.scopus.indexOf('ALL(toponymy)') >= 0 && qs.scopus.indexOf('PUBYEAR >') >= 0, 'Scopus sorgusu doğru kuruldu');
ok(qs.openalex.indexOf('publication_year:2010-2025') >= 0, 'OpenAlex süzgeci yıl aralığı içeriyor');
const cfList = BT.sources.buildOpenAlex(plan).clientFilters;
ok(cfList.some(c => c.mode === 'exclude'), 'NOT satırı istemci dışlama süzgecine düştü');
ok(cfList.some(c => c.mode === 'includeAny'), 'OR grubu istemci kesişim süzgecine düştü');
ok(!/(^|,)([a-z_.]+):[^,]*,\2:/.test(BT.sources.buildOpenAlex(plan).filter), 'Süzgeçte yinelenen anahtar yok');

console.log('\n== 4. OpenAlex eşleme ==');
const oaSample = {
  id: 'https://openalex.org/W2741809807', doi: 'https://doi.org/10.7717/peerj.4375',
  display_name: 'The state of OA', publication_year: 2018, publication_date: '2018-02-13',
  type: 'article', language: 'en', cited_by_count: 900,
  authorships: [{ author: { id: 'https://openalex.org/A123', display_name: 'Heather Piwowar', orcid: 'https://orcid.org/0000-0003-1613-5981' }, institutions: [{ display_name: 'Impactstory', country_code: 'US' }], is_corresponding: true }],
  primary_location: { source: { display_name: 'PeerJ', issn_l: '2167-8359', host_organization_name: 'PeerJ' }, landing_page_url: 'https://peerj.com/x' },
  biblio: { volume: '6', issue: null, first_page: 'e4375', last_page: '' },
  keywords: [{ display_name: 'Open access' }], topics: [{ display_name: 'Scholarly Communication', field: { display_name: 'Social Sciences' } }],
  open_access: { is_oa: true, oa_status: 'gold' },
  referenced_works: ['https://openalex.org/W1', 'https://openalex.org/W2'], referenced_works_count: 2,
  abstract_inverted_index: { 'Open': [0], 'access': [1], 'is': [2], 'growing': [3] }, ids: {}
};
const mapped = BT.sources.byId('openalex').map(oaSample);
ok(mapped.doi === '10.7717/peerj.4375', 'DOI temizlendi: ' + mapped.doi);
ok(mapped.abstract === 'Open access is growing', 'Ters dizinli öz çözüldü: "' + mapped.abstract + '"');
ok(mapped.authors[0].orcid === '0000-0003-1613-5981', 'ORCID ayrıştırıldı');
ok(mapped.countries[0] === 'US' && mapped.journal === 'PeerJ', 'Ülke ve dergi eşlendi');
ok(mapped.references.length === 2 && mapped.references[0] === 'W1', 'Referans kimlikleri kısaltıldı');

console.log('\n== 5. Analiz motoru ==');
const A = BT.analysis.run(recs, { top: 20, includeTopicsAsKeywords: false });
ok(A.summary.kayitSayisi === 300, 'Özet kayıt sayısı: ' + A.summary.kayitSayisi);
ok(A.summary.hIndeksi > 0, 'h indeksi hesaplandı: ' + A.summary.hIndeksi);
ok(A.annual.length > 0 && A.annual[0].yil <= A.annual[A.annual.length - 1].yil, 'Yıllık üretim sıralı (' + A.annual.length + ' yıl)');
ok(A.authors.length > 0 && A.authors[0].yayin >= A.authors[1].yayin, 'Yazar tablosu sıralı, en üretken: ' + A.authors[0].yazar + ' (' + A.authors[0].yayin + ')');
ok(A.countries.every(c => c.SCP + c.MCP === c.yayin), 'SCP + MCP = toplam yayın tutarlı');
ok(A.lotka.rows.length > 0 && A.lotka.exponent > 0.5, 'Lotka üs değeri: ' + A.lotka.exponent + ' R²=' + A.lotka.r2);
ok(A.bradford.zones.reduce((s, z) => s + z.articles, 0) === A.bradford.totalArticles, 'Bradford bölge toplamı tutarlı');
ok(A.networks.coword.nodes.length > 0 && A.networks.coword.clusters.length > 0, 'Ortak kelime ağı: ' + A.networks.coword.nodes.length + ' düğüm, ' + A.networks.coword.clusters.length + ' küme');
ok(A.networks.coword.clusters.every(c => !!c.quadrant), 'Stratejik diyagram çeyrekleri atandı');
ok(A.coupling.length > 0, 'Kaynakça eşleşmesi çiftleri: ' + A.coupling.length);
ok(A.coCitation.length > 0, 'Ortak atıf çiftleri: ' + A.coCitation.length);
ok(A.rpys.length > 0, 'RPYS satırı: ' + A.rpys.length + ', en yüksek sapma yılı: ' + (A.rpysPeaks[0] || {}).yil);
ok(A.collaboration.isbirligiIndeksi > 1, 'İşbirliği indeksi: ' + A.collaboration.isbirligiIndeksi);

console.log('\n== 6. İçe aktarma çözümleyicileri ==');
const wosTxt = BT.exporters.toWosPlain(recs.slice(0, 5));
const backWos = BT.importer.parseAny(wosTxt, 'x.txt');
ok(backWos.type === 'WoS düz metin' && backWos.records.length === 5, 'WoS düz metin gidiş-dönüş: ' + backWos.records.length + ' kayıt');
ok(backWos.records[0].title === recs[0].title, 'Başlık korundu');
ok(backWos.records[0].citedBy === recs[0].citedBy, 'Atıf sayısı korundu');

const risTxt = BT.exporters.toRis(recs.slice(0, 5));
const backRis = BT.importer.parseAny(risTxt, 'x.ris');
ok(backRis.type === 'RIS' && backRis.records.length === 5, 'RIS gidiş-dönüş: ' + backRis.records.length + ' kayıt');
ok(backRis.records[0].authors.length === recs[0].authors.length, 'RIS yazar sayısı korundu');

const bibTxt = BT.exporters.toBibtex(recs.slice(0, 5));
const backBib = BT.importer.parseAny(bibTxt, 'x.bib');
ok(backBib.type === 'BibTeX' && backBib.records.length === 5, 'BibTeX gidiş-dönüş: ' + backBib.records.length + ' kayıt');

const csvTxt = 'Authors;Title;Source Title;Publication Year;DOI;Times Cited, WoS Core;Author Keywords;Document Type;Addresses\n' +
  '"Yılmaz, A.; Demir, M.";"Yer adları üzerine";Scientometrics;2019;10.1/x;42;"toponymy; place names";Article;"[Yılmaz, A.] Ağrı Univ, Turkey"';
const backCsv = BT.importer.parseAny(csvTxt, 'wos.csv');
ok(backCsv.records.length === 1, 'CSV çözümlendi: ' + backCsv.records.length + ' kayıt');
ok(backCsv.records[0].citedBy === 42 && backCsv.records[0].keywords.length === 2, 'CSV alanları eşlendi (atıf=' + backCsv.records[0].citedBy + ')');
ok(backCsv.records[0].institutions.length > 0, 'CSV adres alanından kurum çıkarıldı: ' + backCsv.records[0].institutions[0]);

console.log('\n== 5b. Kavram etiketi ayıklaması ==');
const kavramRec = mock(30).map(r => {
  r.dbKeywords = ['process (computing)', 'order (exchange)', 'critical thinking', 'psychology', 'curriculum'];
  return BT.normalize.finalize(r);
});
const Akav = BT.analysis.run(kavramRec, { dropDisciplineLabels: true, kwMinFreq: 2 });
const terimler = Akav.keywords.map(k => k.anahtarSozcuk);
ok(terimler.indexOf('process (computing)') < 0 && terimler.indexOf('order (exchange)') < 0,
  'Belirsizlik gidericili kavram etiketleri ayıklandı');
ok(terimler.indexOf('psychology') < 0, 'Disiplin etiketi ayıklandı');
ok(terimler.indexOf('critical thinking') >= 0 && terimler.indexOf('curriculum') >= 0,
  'Gerçek tema terimleri korundu: ' + terimler.slice(0, 3).join(', '));
const Akav2 = BT.analysis.run(kavramRec, { dropDisciplineLabels: false, kwMinFreq: 2 });
ok(Akav2.keywords.map(k => k.anahtarSozcuk).indexOf('process (computing)') >= 0,
  'Ayıklama kapatılabiliyor');

console.log('\n== 6b. Yorum üreticisi ==');
const I = BT.interpret;
const gruplar = ['ozet', 'yillik', 'yazar', 'dergi', 'ulke', 'kurum', 'anahtar', 'egilim', 'kume',
  'lotka', 'bradford', 'rpys', 'eslesme', 'turDil', 'isbirligi', 'kalite'];
let toplamPara = 0, bosGrup = [];
gruplar.forEach(g => {
  const out = g === 'ozet' ? I[g](A, recs) : I[g](A);
  if (!Array.isArray(out)) { console.log('  ✗ ' + g + ' dizi döndürmedi'); fail++; return; }
  if (!out.length) bosGrup.push(g);
  out.forEach(p => { toplamPara++; });
});
ok(toplamPara >= 20, 'Üretilen yorum paragrafı sayısı: ' + toplamPara);
ok(bosGrup.length <= 2, 'Boş kalan yorum grubu: ' + (bosGrup.join(', ') || 'yok'));
const hepsi = gruplar.map(g => (g === 'ozet' ? I[g](A, recs) : I[g](A)).join(' ')).join(' ');
ok(hepsi.indexOf('—') < 0, 'Yorumlarda em tire kullanılmamış');
ok(hepsi.indexOf('korpus') < 0, 'Yorumlarda korpus sözcüğü geçmiyor');
ok(/\d/.test(hepsi), 'Yorumlar sayısal değer içeriyor');
const ortUzunluk = Math.round(hepsi.length / toplamPara);
ok(ortUzunluk > 300, 'Ortalama paragraf uzunluğu ' + ortUzunluk + ' karakter (yüzeysel değil)');
const A2 = BT.analysis.run(recs.slice(0, 4), {});
ok(Array.isArray(I.ozet(A2, recs.slice(0, 4))) && Array.isArray(I.kume(A2)), 'Küçük derlemde yorum üreticisi çökmüyor');
ok(Array.isArray(I.ozet(empty0 = BT.analysis.run([], {}), [])), 'Boş derlemde yorum üreticisi çökmüyor');

console.log('\n== 7. Dışa aktarma ==');
const meta = {
  tarih: new Date().toISOString().slice(0, 19).replace('T', ' '),
  methodObj: { kaynaklar: 'OpenAlex; Crossref', sorgu: qs.openalex, yil: '2010-2025' },
  methodRows: [['Parametre', 'Değer'], ['Veri kaynakları', 'OpenAlex; Crossref'], ['Sorgu', qs.wos], ['Yıl aralığı', '2010-2025'], ['Çalıştırma tarihi', new Date().toISOString()]],
  logRows: [['2026-08-06', 'BILGI', 'OpenAlex', 'Test', '']]
};
const sheets = BT.exporters.buildSheets(recs, A, meta);
ok(sheets.length > 15, 'Excel sayfa sayısı: ' + sheets.length);
const xlsx = BT.exporters.buildXlsx(sheets);
fs.writeFileSync('/tmp/test.xlsx', Buffer.from(xlsx));
ok(xlsx.length > 5000, 'XLSX üretildi: ' + Math.round(xlsx.length / 1024) + ' KB');

const blocks = BT.exporters.buildReportBlocks(recs, A, meta);
const paraSayisi = blocks.filter(b => b.t === 'p').length;
const tabloSayisi = blocks.filter(b => b.t === 'table').length;
ok(paraSayisi >= tabloSayisi, 'Her tablo için en az bir yorum paragrafı var (' + tabloSayisi + ' tablo, ' + paraSayisi + ' paragraf)');
ok(blocks.filter(b => b.t === 'caption' && /^Tablo \d+\./.test(b.x)).length === tabloSayisi, 'Tablolar numaralandırılmış');
const docx = BT.exporters.buildDocx(blocks);
fs.writeFileSync('/tmp/test.docx', Buffer.from(docx));
ok(docx.length > 3000, 'DOCX üretildi: ' + Math.round(docx.length / 1024) + ' KB');

const aiJson = BT.exporters.toAiJson(recs, A, meta);
ok(JSON.parse(aiJson).kayitlar.length === 300, 'YZ JSON geçerli ve 300 kayıt içeriyor');
const jsonl = BT.exporters.toJsonl(recs);
ok(jsonl.split('\n').length === 300 && JSON.parse(jsonl.split('\n')[0]).title, 'JSONL geçerli');
const md = BT.exporters.toAiMarkdown(recs, A, meta);
fs.writeFileSync('/tmp/test-ai.md', md);
ok(md.indexOf('| Yıl | Yayın') >= 0, 'Markdown tabloları üretildi (' + md.length + ' karakter)');
const vos = BT.exporters.toVosviewer(A.networks.coword);
ok(vos.map.split('\n').length > 2 && vos.network.split('\n').length > 2, 'VOSviewer harita ve ağ dosyaları üretildi');
const csvOut = BT.exporters.toCsv(BT.exporters.recordRows(recs));
fs.writeFileSync('/tmp/test.csv', csvOut);
ok(csvOut.split('\r\n').length === 301, 'CSV satır sayısı: ' + csvOut.split('\r\n').length);

console.log('\n== 8. Uç durumlar ==');
const empty = BT.analysis.run([], {});
ok(empty.summary.kayitSayisi === 0, 'Boş derlemde analiz çökmüyor');
const one = BT.analysis.run([recs[0]], {});
ok(one.summary.kayitSayisi === 1, 'Tek kayıtlı derlemde analiz çalışıyor');
const noKw = mock(10).map(r => { r.keywords = []; r.references = []; r.refYears = []; return r; });
const A3 = BT.analysis.run(noKw, {});
ok(A3.networks.coword.nodes.length === 0 && A3.rpys.length === 0, 'Anahtar sözcük ve referans yokken çökmüyor');
const sheetsEmpty = BT.exporters.buildSheets([], empty, meta);
const xlsxEmpty = BT.exporters.buildXlsx(sheetsEmpty);
ok(xlsxEmpty.length > 1000, 'Boş derlemde XLSX üretiliyor');

console.log('\n' + (fail === 0 ? '✅ TÜM TESTLER GEÇTİ' : '❌ ' + fail + ' TEST BAŞARISIZ'));
process.exit(fail ? 1 : 0);
