/* Arayuz duman testi - app.html'i jsdom icinde calistirir */
const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs');

let fail = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; }

const downloads = [];

JSDOM.fromFile(path.join(__dirname, '..', 'app.html'), {
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true
}).then(dom => new Promise(res => setTimeout(() => res(dom), 1500))).then(dom => {
  const w = dom.window, d = w.document;

  // --- ortam yamalari ---
  w.URL.createObjectURL = (b) => { downloads.push(b); return 'blob:mock/' + downloads.length; };
  w.URL.revokeObjectURL = () => { };
  w.alert = (m) => console.log('     [alert] ' + String(m).slice(0, 120));
  w.confirm = () => true;
  const origClick = w.HTMLAnchorElement.prototype.click;
  w.HTMLAnchorElement.prototype.click = function () { if (this.download) downloads.push({ name: this.download }); };

  console.log('\n== A. Yükleme ==');
  ok(!!w.BT && !!w.BT.analysis && !!w.BT.exporters, 'Bütün modüller yüklendi');
  ok(d.querySelectorAll('#termRows .term').length === 2, 'Başlangıçta 2 terim satırı var');
  ok(d.querySelectorAll('#sourceList .src').length === 6, 'Altı veri kaynağı listelendi');
  ok(d.querySelectorAll('#docTypes .chip').length === 8, 'Belge türü seçenekleri oluşturuldu');
  ok(d.querySelectorAll('#langs .chip').length === 9, 'Dil seçenekleri oluşturuldu');

  console.log('\n== B. Terim satırı yönetimi ==');
  const addBtn = d.querySelector('#addRow');
  for (let i = 0; i < 12; i++) addBtn.click();
  ok(d.querySelectorAll('#termRows .term').length === 10, 'Satır sayısı 10 ile sınırlandı (' + d.querySelectorAll('#termRows .term').length + ')');
  d.querySelectorAll('#termRows .term').forEach((r, i) => { if (i > 1) r.querySelector('.btn').click(); });
  ok(d.querySelectorAll('#termRows .term').length === 2, 'Satır silme çalışıyor');

  console.log('\n== C. Sorgu önizleme ==');
  const rows = d.querySelectorAll('#termRows .term');
  rows[0].querySelector('input[type=text]').value = 'toponymy';
  rows[1].querySelector('input[type=text]').value = 'cultural geography';
  rows[1].querySelectorAll('select')[0].value = 'title';
  rows[1].querySelector('input[type=checkbox]').checked = true;
  d.querySelector('#yearFrom').value = '2010';
  d.querySelector('#yearTo').value = '2025';
  d.querySelectorAll('#docTypes .chip')[0].click();  // Makale
  d.querySelectorAll('#langs .chip')[1].click();     // İngilizce
  d.querySelector('#preview').click();
  const pv = d.querySelector('#previewOut').textContent;
  ok(!d.querySelector('#previewBox').classList.contains('hidden'), 'Önizleme kutusu açıldı');
  ok(pv.indexOf('TI=("cultural geography")') >= 0, 'WoS sorgusunda tam ifade tırnaklandı');
  ok(pv.indexOf('DT=(Article)') >= 0, 'Belge türü WoS koduna çevrildi');
  ok(pv.indexOf('OpenAlex') >= 0 && pv.indexOf('Scopus') >= 0, 'Bütün sorgu biçimleri gösterildi');
  ok(pv.indexOf('API anahtarı') >= 0 || pv.indexOf('UYARILAR') >= 0, 'Anahtar eksikliği uyarısı verildi');

  console.log('\n== D. Dosya içe aktarma (WoS düz metin) ==');
  const wosTxt = ['FN Test', 'VR 1.0',
    'PT J', 'AU Yilmaz, A', '   Demir, M', 'AF Yilmaz, Ayse', '   Demir, Mehmet',
    'TI Yer adlarinin kulturel cografyasi', 'SO SCIENTOMETRICS', 'LA English', 'DT Article',
    'DE toponymy; place names; cultural geography', 'AB Bu calisma yer adlarini inceler.',
    'C1 [Yilmaz, Ayse] Agri Ibrahim Cecen Univ, Cografya Bolumu, Agri, Turkey',
    'CR SMITH J, 1990, J GEOGR, V1, P1', '   JONES B, 2005, GEOFORUM, V2, P10',
    'NR 2', 'TC 15', 'PY 2019', 'VL 12', 'IS 3', 'BP 100', 'EP 120', 'DI 10.1234/abc', 'UT WOS:000123', 'ER', '',
    'PT J', 'AU Kayserili, A', 'TI Toponimi ve mekan', 'SO COGRAFI BILIMLER', 'LA Turkish', 'DT Article',
    'DE toponymy; identity', 'C1 [Kayserili, A] Agri Ibrahim Cecen Univ, Agri, Turkey',
    'CR SMITH J, 1990, J GEOGR, V1, P1', 'NR 1', 'TC 4', 'PY 2021', 'DI 10.1234/def', 'UT WOS:000124', 'ER', '', 'EF'].join('\r\n');

  const parsed = w.BT.importer.parseAny(wosTxt, 'kayit.txt');
  ok(parsed.type === 'WoS düz metin' && parsed.records.length === 2, 'WoS düz metin çözümlendi: ' + parsed.records.length + ' kayıt');
  ok(parsed.records[0].institutions.length > 0, 'Kurum çıkarıldı: ' + parsed.records[0].institutions[0]);
  ok(parsed.records[0].countries.indexOf('TR') >= 0, 'Ülke ISO2 koduna indirgendi: ' + parsed.records[0].countries.join(','));
  ok(parsed.records[0].refYears.length === 2, 'Referans yılları çıkarıldı: ' + parsed.records[0].refYears.join(','));

  // dogrudan uygulama durumuna yukle (FileReader jsdom'da dosya nesnesi gerektirir)
  const file = new w.File([wosTxt], 'kayit.txt', { type: 'text/plain' });
  const inp = d.querySelector('#importFile');
  Object.defineProperty(inp, 'files', { value: [file], configurable: true });
  inp.dispatchEvent(new w.Event('change'));

  return new Promise(r => setTimeout(() => r({ dom, w, d }), 900));
}).then(async ({ w, d }) => {
  console.log('\n== E. İçe aktarma sonrası arayüz ==');
  const cnt = d.querySelector('#corpusCount').textContent;
  ok(cnt.indexOf('2 kayıt') === 0, 'Derlem sayacı güncellendi: ' + cnt);
  ok(d.querySelectorAll('#recTable tbody tr').length === 2, 'Kayıt tablosu doldu');
  ok(d.querySelector('#analysisOut').innerHTML.indexOf('Özet göstergeler') > 0, 'Analiz görünümü üretildi');
  ok(d.querySelector('#recStats').children.length === 8, 'Özet kartları oluştu');

  console.log('\n== E2. Şekiller ==');
  ok(w.BT.charts && typeof w.BT.charts.buildAll === 'function', 'Grafik modülü yüklendi');
  const figs = d.querySelectorAll('#analysisOut .figure');
  ok(figs.length > 0, 'Analiz sekmesinde ' + figs.length + ' şekil kutusu var');
  ok(d.querySelectorAll('#analysisOut .figure svg').length === figs.length, 'Her kutuda SVG çizimi var');
  ok(d.querySelectorAll('[data-svg]').length > 0 && d.querySelectorAll('[data-png]').length > 0, 'Şekil indirme düğmeleri bağlandı');
  const beforeSvg = downloads.length;
  d.querySelector('[data-svg]').click();
  ok(downloads.length > beforeSvg, 'Tek şekil SVG indirmesi çalıştı');
  const beforeZip = downloads.length;
  d.querySelector('[data-export="svgzip"]').click();
  ok(downloads.length > beforeZip, 'SVG paketi indirmesi çalıştı');

  console.log('\n== F. Arama ve sıralama ==');
  d.querySelector('#recSearch').value = 'toponimi';
  d.querySelector('#recSearch').dispatchEvent(new w.Event('input'));
  ok(d.querySelectorAll('#recTable tbody tr').length === 1, 'Arama süzgeci çalışıyor');
  d.querySelector('#recSearch').value = '';
  d.querySelector('#recSearch').dispatchEvent(new w.Event('input'));
  d.querySelector('#recSort').value = 'cites';
  d.querySelector('#recSort').dispatchEvent(new w.Event('change'));
  const firstCites = d.querySelectorAll('#recTable tbody tr')[0].children[6].textContent;
  ok(firstCites === '15', 'Atıfa göre sıralama çalışıyor (ilk satır: ' + firstCites + ')');

  console.log('\n== G. Çıktı üretimi ==');
  const before = downloads.length;
  ['docx', 'xlsx', 'aijson', 'jsonl', 'aimd', 'csv', 'ris', 'bib', 'wos', 'session'].forEach(k => {
    const b = d.querySelector('[data-export="' + k + '"]');
    ok(!!b, 'Düğme bulundu: ' + k);
    if (b) b.click();
  });
  ok(downloads.length - before >= 10, 'Bütün çıktı biçimleri üretildi (' + (downloads.length - before) + ' indirme)');

  console.log('\n== H. Ayarlar kalıcılığı ==');
  d.querySelector('#cfgOpenalex').value = 'test-anahtar-123';
  d.querySelector('#cfgMail').value = 'alperenkayserili@gmail.com';
  d.querySelector('#saveCfg').click();
  await new Promise(r => setTimeout(r, 60));
  ok((w.__btStore.debug().bt_cfg || {}).openalexKey === 'test-anahtar-123', 'Ayarlar depoya yazıldı');
  ok(d.querySelector('#cfgMsg').textContent.indexOf('Kaydedildi') === 0, 'Kaydetme geri bildirimi gösterildi');

  console.log('\n== I. Doğrulama ve hata denetimi ==');
  d.querySelector('#run').click();  // anahtar var, kaynak secili, terim var -> baslamali ama fetch yok
  const logs = w.BT.util.Log.entries.map(e => e.level + ':' + e.message).join('\n');
  ok(logs.indexOf('Tarama başladı') >= 0, 'Tarama akışı başlatıldı');
  d.querySelector('#stop').click();
  ok(w.BT.util.State.aborted === true, 'Durdurma bayrağı kuruldu');

  const logRows = d.querySelectorAll('#logTable tbody tr').length;
  ok(logRows > 3, 'Günlük tablosu doluyor (' + logRows + ' satır)');

  console.log('\n== J. Boş durum denetimi ==');
  w.BT.util.State.aborted = false;
  d.querySelector('#clear').click();
  ok(d.querySelector('#corpusCount').textContent === '0 kayıt', 'Derlem temizlendi');
  ok(d.querySelector('#analysisOut').textContent.indexOf('Henüz analiz yok') >= 0, 'Boş durum mesajı gösterildi');

  console.log('\n' + (fail === 0 ? '✅ ARAYÜZ TESTLERİ GEÇTİ' : '❌ ' + fail + ' ARAYÜZ TESTİ BAŞARISIZ'));
  process.exit(fail ? 1 : 0);
}).catch(e => {
  console.error('TEST ÇÖKTÜ:', e);
  process.exit(1);
});
