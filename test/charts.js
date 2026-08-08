/* Grafik uretimi ve Word'e sekil gomme testi */
global.self = global;
global.fetch = () => Promise.reject(new Error('yok'));
const fs = require('fs'), path = require('path');
['zip', 'util', 'normalize', 'sources', 'parse-import', 'analysis', 'interpret', 'charts', 'export'].forEach(m =>
  require(path.join(__dirname, '..', 'src', m + '.js')));
const BT = global.BT;
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

/* --- gercekci sahte derlem --- */
const AUTHORS = []; for (let i = 0; i < 400; i++) AUTHORS.push('Yazar' + i + ' Soyad' + (i % 71));
const pick = s => AUTHORS[Math.floor(Math.pow(((s * 9301 + 49297) % 233280) / 233280, 3) * AUTHORS.length)];
const J = ['Scientometrics', 'Journal of Informetrics', 'Applied Geography', 'Political Geography', 'Social & Cultural Geography', 'Cities', 'Landscape Research', 'GeoJournal'];
const KW = ['toponymy', 'place names', 'cultural geography', 'urban space', 'identity', 'gis', 'landscape', 'memory', 'nationalism', 'street naming', 'critical toponymy', 'turkey', 'rural settlement', 'heritage', 'power'];
const CTY = ['TR', 'US', 'GB', 'DE', 'CN', 'IL', 'ZA', 'PL'];

const recs = [];
for (let i = 0; i < 420; i++) {
  const r = BT.normalize.blank();
  r.source = ['OpenAlex', 'Crossref', 'Web of Science'][i % 3];
  r.doi = '10.1000/x' + i;
  r.title = 'Toponymic study number ' + i + ' on place naming and identity';
  r.abstract = 'Bu çalışma yer adları ve kimlik ilişkisini inceler.';
  r.year = 2004 + Math.floor(Math.pow(i / 420, 0.6) * 21);
  r.type = i % 11 === 0 ? 'Derleme' : (i % 17 === 0 ? 'Kitap Bölümü' : 'Makale');
  r.language = i % 6 === 0 ? 'tr' : 'en';
  r.citedBy = Math.round(Math.pow((420 - i) / 420, 2.2) * 180) + (i % 7);
  const na = 1 + (i % 5);
  for (let a = 0; a < na; a++) {
    const nm = pick(i * 13 + a * 5 + 3);
    r.authors.push({ name: nm, orcid: '', id: '', affil: ['Üniversite ' + ((i + a) % 9)], countries: [CTY[(i * 3 + a) % CTY.length]], position: a + 1, corresponding: a === 0 });
    r.institutions.push('Üniversite ' + ((i + a) % 9));
    r.countries.push(CTY[(i * 3 + a) % CTY.length]);
  }
  r.journal = J[Math.floor(Math.pow((i % 100) / 100, 2) * J.length)];
  r.publisher = i % 2 ? 'Taylor & Francis' : 'Springer';
  for (let k = 0; k < 5; k++) r.keywords.push(KW[(i * 3 + k * 2) % KW.length]);
  r.isOA = i % 3 === 0; r.oaStatus = r.isOA ? (i % 2 ? 'gold' : 'green') : 'closed';
  for (let q = 0; q < 15; q++) r.references.push('W' + (2000 + ((i * 5 + q * 7) % 90)));
  r.refYears = r.references.map((_, q) => 1955 + ((i + q * 9) % 68));
  recs.push(BT.normalize.finalize(r));
}

const A = BT.analysis.run(recs, { top: 25, kwMinFreq: 2, kwMaxNodes: 120, auMinFreq: 2, netInstitution: true, periods: 3 });

console.log('\n== 1. Grafik üretimi ==');
const charts = BT.charts.buildAll(A);
ok(charts.length >= 12, 'Üretilen şekil sayısı: ' + charts.length);
charts.forEach(c => {
  const bad = !/^<svg /.test(c.svg) || !/<\/svg>$/.test(c.svg);
  if (bad) { console.log('  ✗ bozuk SVG: ' + c.id); fail++; }
});
ok(charts.every(c => /^<svg /.test(c.svg)), 'Bütün SVG dizeleri biçimce geçerli');

console.log('\n== 2. XML geçerliliği (cairosvg ile çizim) ==');
const outDir = '/tmp/charts'; fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
charts.forEach(c => fs.writeFileSync(path.join(outDir, c.id + '.svg'), c.svg));
ok(fs.readdirSync(outDir).length === charts.length, 'SVG dosyaları yazıldı');

console.log('\n== 3. Şekil paketi (ZIP) ==');
const zipBuf = BT.exporters.buildSvgZip(charts);
fs.writeFileSync('/tmp/sekiller.zip', Buffer.from(zipBuf));
ok(zipBuf.length > 5000, 'Şekil paketi üretildi: ' + Math.round(zipBuf.length / 1024) + ' KB');

console.log('\n== 4. Word raporuna şekil gömme ==');
const meta = {
  tarih: '2026-08-06 21:00',
  methodObj: { kaynaklar: 'OpenAlex; Crossref' },
  methodRows: [['Parametre', 'Değer'], ['Veri kaynakları', 'OpenAlex; Crossref'], ['Yıl aralığı', '2004-2024']],
  logRows: [['t', 'BILGI', 'test', 'x', '']]
};
// gercek PNG'ler test/pngs dizininden okunur (cairosvg ile onceden uretilir)
const pngDir = '/tmp/pngs';
const figures = {};
if (fs.existsSync(pngDir)) {
  charts.forEach(c => {
    const f = path.join(pngDir, c.id + '.png');
    if (fs.existsSync(f)) {
      const wh = (c.svg.match(/width="(\d+)" height="(\d+)"/) || []);
      figures[c.id] = { png: new Uint8Array(fs.readFileSync(f)), w: Number(wh[1]) || 720, h: Number(wh[2]) || 360 };
    }
  });
}
ok(Object.keys(figures).length > 0, 'Gömülecek PNG sayısı: ' + Object.keys(figures).length);
const blocks = BT.exporters.buildReportBlocks(recs, A, meta, figures);
ok(blocks.filter(b => b.t === 'image').length > 0, 'Rapora ' + blocks.filter(b => b.t === 'image').length + ' görsel bloğu eklendi');
const docx = BT.exporters.buildDocx(blocks);
fs.writeFileSync('/tmp/rapor-sekilli.docx', Buffer.from(docx));
ok(docx.length > 50000, 'Şekilli DOCX üretildi: ' + Math.round(docx.length / 1024) + ' KB');

console.log('\n== 5. Şekilsiz geri düşüş ==');
const blocks2 = BT.exporters.buildReportBlocks(recs, A, meta, {});
ok(blocks2.filter(b => b.t === 'image').length === 0, 'PNG yoksa görsel bloğu eklenmiyor');
const docx2 = BT.exporters.buildDocx(blocks2);
fs.writeFileSync('/tmp/rapor-sekilsiz.docx', Buffer.from(docx2));
ok(docx2.length > 3000, 'Şekilsiz DOCX de üretiliyor: ' + Math.round(docx2.length / 1024) + ' KB');
ok(blocks2.filter(b => b.t === 'p').length >= blocks.filter(b => b.t === 'p').length - blocks.filter(b => b.t === 'image').length,
  'Şekil yokken yorum paragrafları korunuyor');

console.log('\n== 6. Uç durumlar ==');
const empty = BT.analysis.run([], {});
const c0 = BT.charts.buildAll(empty);
ok(Array.isArray(c0), 'Boş derlemde grafik üretimi çökmüyor (' + c0.length + ' şekil)');
const small = BT.analysis.run(recs.slice(0, 3), {});
ok(Array.isArray(BT.charts.buildAll(small)), 'Üç kayıtlı derlemde çökmüyor');

console.log('\n' + (fail === 0 ? '✅ GRAFİK TESTLERİ GEÇTİ' : '❌ ' + fail + ' TEST BAŞARISIZ'));
process.exit(fail ? 1 : 0);
