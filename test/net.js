/* Sahte ag yanitlariyla kaynak adaptorlerini sinar (sayfalama, esleme, yeniden deneme, durdurma) */
global.self = global;
const path = require('path');
['zip', 'util', 'normalize', 'sources', 'parse-import', 'analysis', 'interpret', 'export'].forEach(m => {
  require(path.join(__dirname, '..', 'src', m + '.js'));
});
const BT = global.BT;
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

const calls = [];
function jsonRes(obj, status = 200) {
  return Promise.resolve({
    ok: status < 400, status,
    json: () => Promise.resolve(obj),
    text: () => Promise.resolve(JSON.stringify(obj))
  });
}

/* --- sahte sunucu --- */
let failuresLeft = 0;
global.fetch = function (url, opts) {
  calls.push({ url, headers: (opts && opts.headers) || {} });
  if (failuresLeft > 0) { failuresLeft--; return jsonRes({ error: 'gecici' }, 503); }

  if (url.indexOf('api.openalex.org/works?filter') >= 0) {
    const cursor = (url.match(/cursor=([^&]*)/) || [])[1];
    const page = (url.match(/[?&]page=(\d+)/) || [])[1];
    const isFirst = cursor === '*' || cursor === '%2A' || page === '1';
    const results = Array.from({ length: isFirst ? 100 : 40 }, (_, i) => ({
      id: 'https://openalex.org/W' + (isFirst ? i : 1000 + i),
      doi: 'https://doi.org/10.1/' + (isFirst ? i : 1000 + i),
      display_name: 'Çalışma ' + i, publication_year: 2015 + (i % 8), type: 'article', language: 'en',
      cited_by_count: i, authorships: [{ author: { display_name: 'A B' }, institutions: [{ display_name: 'X Univ', country_code: 'TR' }] }],
      primary_location: { source: { display_name: 'Dergi', issn_l: '1111-2222' } },
      biblio: { volume: '1' }, keywords: [{ display_name: 'toponymy' }], topics: [], open_access: { is_oa: true, oa_status: 'gold' },
      referenced_works: ['https://openalex.org/W9'], referenced_works_count: 1, abstract_inverted_index: { 'öz': [0] }, ids: {},
      funders: [{ id: 'https://openalex.org/F1', display_name: 'TÜBİTAK' }],
      awards: [{ id: 'https://openalex.org/G1', funder_award_id: '123K456', funder: { display_name: 'TÜBİTAK' } }]
    }));
    return jsonRes({ meta: { count: 140, next_cursor: isFirst ? 'IlsxNjA' : null }, results });
  }
  if (url.indexOf('api.crossref.org') >= 0) {
    const isFirst = url.indexOf('cursor=*') >= 0;
    return jsonRes({
      message: {
        'total-results': 2, 'next-cursor': isFirst ? 'abc' : null,
        items: isFirst ? [{ DOI: '10.2/a', title: ['Crossref kaydı'], issued: { 'date-parts': [[2020, 5]] }, 'container-title': ['Dergi C'], type: 'journal-article', 'is-referenced-by-count': 7, author: [{ given: 'Ali', family: 'Veli', affiliation: [{ name: 'Y Univ' }] }] }] : []
      }
    });
  }
  if (url.indexOf('europepmc') >= 0) {
    const first = url.indexOf('cursorMark=*') >= 0;
    return jsonRes({
      hitCount: 1, nextCursorMark: first ? 'AoE' : 'AoE',
      resultList: { result: first ? [{ title: 'EPMC kaydı', pubYear: '2021', doi: '10.3/b', journalInfo: { journal: { title: 'J EPMC' } }, citedByCount: 3, authorList: { author: [{ fullName: 'Can Demir' }] }, keywordList: { keyword: ['gis'] } }] : [] }
    });
  }
  if (url.indexOf('wos-starter') >= 0) {
    const page = Number((url.match(/page=(\d+)/) || [])[1] || 1);
    return jsonRes({
      metadata: { total: 60, page, limit: 50 },
      hits: page === 1
        ? Array.from({ length: 50 }, (_, i) => ({
          uid: 'WOS:' + i, title: 'WoS kaydı ' + i, types: ['Article'],
          source: { sourceTitle: 'WOS DERGI', publishYear: 2018, volume: '3', pages: { range: '1-10' } },
          names: { authors: [{ displayName: 'Yilmaz, A', wosStandard: 'Yilmaz A' }] },
          keywords: { authorKeywords: ['toponymy'] }, citations: [{ db: 'WOS', count: 5 }],
          identifiers: { doi: '10.4/w' + i, issn: '1234-5678' }
        }))
        : Array.from({ length: 10 }, (_, i) => ({ uid: 'WOS:b' + i, title: 'WoS ikinci sayfa ' + i, types: ['Review'], source: { sourceTitle: 'WOS DERGI', publishYear: 2019 }, names: { authors: [] }, citations: [] }))
    });
  }
  if (url.indexOf('api.elsevier.com') >= 0) {
    const start = Number((url.match(/start=(\d+)/) || [])[1] || 0);
    return jsonRes({
      'search-results': {
        'opensearch:totalResults': '30',
        entry: start === 0
          ? Array.from({ length: 25 }, (_, i) => ({
            eid: '2-s2.0-' + i, 'dc:title': 'Scopus kaydı ' + i, 'prism:doi': '10.5/s' + i,
            'prism:publicationName': 'SCOPUS DERGI', 'prism:coverDate': '2020-03-01',
            subtypeDescription: 'Article', 'citedby-count': String(i), openaccess: '1',
            authkeywords: 'toponymy | gis', 'dc:creator': 'Kaya M',
            affiliation: [{ affilname: 'Z Univ', 'affiliation-country': 'Turkey' }]
          }))
          : Array.from({ length: 5 }, (_, i) => ({ eid: '2-s2.0-b' + i, 'dc:title': 'Scopus ikinci ' + i, 'prism:coverDate': '2021-01-01', 'citedby-count': '1' }))
      }
    });
  }
  if (url.indexOf('semanticscholar') >= 0) {
    const hasToken = url.indexOf('token=') >= 0;
    return jsonRes({
      total: 2, token: hasToken ? null : 'TOK',
      data: hasToken ? [] : [{ title: 'S2 kaydı', year: 2022, externalIds: { DOI: '10.6/s2' }, citationCount: 11, authors: [{ name: 'Deniz Ak' }], venue: 'S2 Venue', fieldsOfStudy: ['Geography'] }]
    });
  }
  return jsonRes({}, 404);
};

const plan = {
  rows: [{ text: 'toponymy', field: 'all', op: 'AND' }],
  yearFrom: 2010, yearTo: 2025, maxRecords: 10000, pageSize: 100, sort: 'relevance'
};
const cfg = { openalexKey: 'K', wosKey: 'W', scopusKey: 'S', scopusView: 'COMPLETE', wosMode: 'starter', wosDb: 'WOS', mail: 'a@b.c' };

function collect(src) {
  const got = [];
  return src.search(plan, cfg, recs => got.push(...recs)).then(r => ({ r, got }));
}

(async () => {
  console.log('\n== OpenAlex ==');
  let { r, got } = await collect(BT.sources.byId('openalex'));
  ok(got.length === 140, 'İki sayfa toplandı: ' + got.length + ' kayıt');
  ok(got[0].journal === 'Dergi' && got[0].countries[0] === 'TR', 'Alan eşlemesi doğru');
  ok(calls.some(c => c.url.indexOf('api_key=K') >= 0), 'API anahtarı isteğe eklendi');
  ok(calls.some(c => c.url.indexOf('per_page=100') >= 0), 'per_page snake_case kullanıldı');
  ok(calls.every(c => c.url.indexOf('grants') < 0), 'Kaldırılmış grants alanı artık istenmiyor');
  ok(calls.some(c => decodeURIComponent(c.url).indexOf('funders,awards') >= 0), 'Yeni funders ve awards alanları isteniyor');
  ok(got[0].funders[0] === 'TÜBİTAK', 'Fon bilgisi funders alanından eşlendi: ' + got[0].funders[0]);

  console.log('\n== Adres dizesi çözümleme ==');
  const oaHam = BT.sources.byId('openalex').map({
    id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1/x', display_name: 'T', publication_year: 2022,
    type: 'article', cited_by_count: 3, primary_location: { source: { display_name: 'J' } }, biblio: {},
    keywords: [], topics: [], open_access: {}, ids: {},
    authorships: [{
      author: { display_name: 'Ayşe Yılmaz' }, institutions: [],
      raw_affiliation_strings: ['Department of Geography, Ağrı İbrahim Çeçen University, Ağrı, Turkey']
    }, {
      author: { display_name: 'John Smith' }, institutions: [],
      raw_affiliation_strings: ['School of Education, University of Glasgow, Glasgow, United Kingdom']
    }]
  });
  ok(oaHam.institutions.length === 2, 'Eşleşmemiş adres dizesinden kurum çıkarıldı: ' + oaHam.institutions.join(' | '));
  ok(oaHam.countries.indexOf('TR') >= 0 && oaHam.countries.indexOf('GB') >= 0,
    'Adres dizesinden ülke kodu çıkarıldı: ' + oaHam.countries.join(', '));
  ok(oaHam.institutions.every(x => /Universit|Univ\b/i.test(x)),
    'Alt birim değil ana kurum seçildi: ' + oaHam.institutions.join(' | '));

  console.log('\n== Adres dizesi ayrıştırma kalitesi ==');
  const ornekler = [
    ['Department of Computer Science, Applied College at Mahayil, King Khalid University, Abha, Saudi Arabia.', 'King Khalid University', 'SA'],
    ['College of Nursing, King Saud University, Riyadh 11451, Saudi Arabia', 'King Saud University', 'SA'],
    ['Auburn University, Harrison School of Pharmacy, Auburn, Alabama1.', 'Auburn University', 'US'],
    ['Research Institute of Child Development (RICDE), University of Amsterdam, Amsterdam, The Netherlands', 'University of Amsterdam', 'NL'],
    ['Faculty of Education, Ağrı İbrahim Çeçen University, Ağrı, Türkiye', 'Ağrı İbrahim Çeçen University', 'TR'],
    ['Departamento de Ciencias, Universidad del Bío-Bío, Chile', 'Universidad del Bío-Bío', 'CL']
  ];
  let dogruKurum = 0, dogruUlke = 0;
  ornekler.forEach(([ham, bekK, bekU]) => {
    const k = BT.sources.kurumAdiCikar(ham), u = BT.sources.ulkeKoduCikar(ham);
    if (k === bekK) dogruKurum++; else console.log('     kurum sapması: ' + k + ' ≠ ' + bekK);
    if (u === bekU) dogruUlke++; else console.log('     ülke sapması: ' + u + ' ≠ ' + bekU);
  });
  ok(dogruKurum === ornekler.length, 'Ana kurum doğru seçildi: ' + dogruKurum + '/' + ornekler.length);
  ok(dogruUlke === ornekler.length, 'Ülke kodu doğru çıkarıldı: ' + dogruUlke + '/' + ornekler.length);

  const epmcRec = BT.sources.byId('epmc').map({
    title: 'T', pubYear: '2023', doi: '10.1/e', journalInfo: { journal: { title: 'J' } },
    authorList: { author: [{ fullName: 'Ayse Yilmaz', authorAffiliationDetailsList: { authorAffiliation: [{ affiliation: 'Faculty of Education, Ağrı İbrahim Çeçen University, Ağrı, Türkiye' }] } }] }
  });
  ok(epmcRec.institutions[0] === 'Ağrı İbrahim Çeçen University', 'Europe PMC adresi kuruma indirgendi: ' + epmcRec.institutions[0]);
  ok(epmcRec.countries[0] === 'TR', 'Europe PMC adresinden ülke çıkarıldı: ' + epmcRec.countries[0]);

  console.log('\n== Süzgeç anahtarı bütünlüğü ==');
  function anahtarlar(rows) {
    const b = BT.sources.buildOpenAlex({ rows, maxRecords: 10, pageSize: 10 });
    const ks = b.filter.split(',').map(x => x.split(':')[0]);
    return { filter: b.filter, dup: ks.filter((k, i) => ks.indexOf(k) !== i), cf: b.clientFilters };
  }
  let r1 = anahtarlar([{ text: 'critical thinking', field: 'all', op: 'AND' }, { text: 'critical thinking skill', field: 'all', op: 'AND', exact: true }]);
  ok(r1.dup.length === 0, 'Aynı alandaki iki AND terimi tek süzgeçte birleşti');
  ok(r1.filter.indexOf('AND') > 0, 'Süzgeç değeri boolean AND içeriyor');
  ok(r1.cf.some(c => c.mode === 'include'), 'İkinci terim için istemci kesişimi kuruldu');
  let r2 = anahtarlar([{ text: 'a', field: 'keyword', op: 'AND' }, { text: 'b', field: 'keyword', op: 'OR' }, { text: 'c', field: 'keyword', op: 'OR' }]);
  ok(r2.dup.length === 0, 'AND ile OR aynı alanda çakışmıyor');
  ok(r2.cf.some(c => c.mode === 'includeAny' && c.texts.length === 2), 'OR grubu için istemci süzgeci kuruldu');
  const rec = BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'critical thinking in nursing', year: 2020 }));
  ok(BT.sources.passClientFilters(rec, r1.cf) === false, 'Eksik terim taşıyan kayıt istemci süzgecinde eleniyor');
  const rec2 = BT.normalize.finalize(Object.assign(BT.normalize.blank(), { title: 'critical thinking skill development', year: 2020 }));
  ok(BT.sources.passClientFilters(rec2, r1.cf) === true, 'İki terimi de taşıyan kayıt geçiyor');

  console.log('\n== Crossref ==');
  const crCallsBefore = calls.length;
  ({ got } = await collect(BT.sources.byId('crossref')));
  ok(calls.slice(crCallsBefore).every(c => c.url.indexOf('select=') < 0), 'Crossref isteğinde select parametresi gönderilmiyor');
  ok(got.length === 1 && got[0].doi === '10.2/a', 'Crossref kaydı eşlendi');
  ok(got[0].institutions[0] === 'Y Univ', 'Crossref kurum bilgisi alındı');

  console.log('\n== Europe PMC ==');
  ({ got } = await collect(BT.sources.byId('epmc')));
  ok(got.length === 1 && got[0].journal === 'J EPMC', 'Europe PMC kaydı eşlendi');

  console.log('\n== Semantic Scholar ==');
  ({ got } = await collect(BT.sources.byId('s2')));
  ok(got.length === 1 && got[0].citedBy === 11, 'S2 kaydı eşlendi ve belirteç sayfalaması durdu');

  console.log('\n== Web of Science (Starter) ==');
  ({ got } = await collect(BT.sources.byId('wos')));
  ok(got.length === 60, 'WoS iki sayfa: ' + got.length + ' kayıt');
  ok(got[0].uid === 'WOS:0' && got[0].citedBy === 5 && got[0].type === 'Makale', 'WoS alanları eşlendi');
  ok(calls.some(c => c.headers['X-ApiKey'] === 'W'), 'X-ApiKey başlığı gönderildi');

  console.log('\n== Scopus ==');
  ({ got } = await collect(BT.sources.byId('scopus')));
  ok(got.length === 30, 'Scopus iki sayfa: ' + got.length + ' kayıt');
  ok(got[0].keywords.length === 2 && got[0].countries[0] === 'TR',
    'Scopus anahtar sözcük ve ülke eşlendi (ülke ISO2: ' + got[0].countries[0] + ')');
  ok(calls.some(c => c.headers['X-ELS-APIKey'] === 'S'), 'X-ELS-APIKey başlığı gönderildi');
  ok(calls.some(c => c.url.indexOf('count=25') >= 0), 'COMPLETE görünümünde sayfa boyutu 25 yapıldı');

  console.log('\n== Yeniden deneme ve durdurma ==');
  failuresLeft = 2;
  const t0 = Date.now();
  ({ got } = await collect(BT.sources.byId('crossref')));
  ok(got.length === 1, '503 sonrası yeniden deneme başarılı (' + Math.round((Date.now() - t0) / 100) / 10 + ' sn)');

  BT.util.State.aborted = true;
  const res = await collect(BT.sources.byId('openalex'));
  ok(res.got.length === 0, 'Durdurma bayrağı taramayı engelledi');
  BT.util.State.aborted = false;

  console.log('\n== Alan reddi sonrası geri düşüş ==');
  let sawSelect = false, sawNoSelect = false;
  const realFetch = global.fetch;
  global.fetch = function (url, opts) {
    if (url.indexOf('api.openalex.org/works?filter') >= 0) {
      if (url.indexOf('select=') >= 0) {
        sawSelect = true;
        return Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({}), text: () => Promise.resolve('{"error":"Invalid query parameters error.","message":"yeni_alan is not a valid field"}') });
      }
      sawNoSelect = true;
      return jsonRes({ meta: { count: 1, next_cursor: null }, results: [{ id: 'https://openalex.org/W7', display_name: 'Tam kayıt', publication_year: 2023, type: 'article', cited_by_count: 2, authorships: [], primary_location: {}, biblio: {}, keywords: [], topics: [], open_access: {}, ids: {} }] });
    }
    return realFetch(url, opts);
  };
  const fb = await collect(BT.sources.byId('openalex'));
  ok(sawSelect && sawNoSelect, 'Alan listesi reddedilince select\'siz istek denendi');
  ok(fb.got.length === 1 && fb.got[0].title === 'Tam kayıt', 'Geri düşüş sonrası kayıt alındı');
  global.fetch = realFetch;

  console.log('\n== 429 davranışı ==');
  let n429 = 0;
  global.fetch = function (url) {
    n429++;
    return Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}), text: () => Promise.resolve('Too Many Requests') });
  };
  const t429 = Date.now();
  let msg = '';
  try { await BT.sources.byId('s2').test({ }); } catch (e) { msg = e.message; }
  ok(/hız sınırı|havuz/i.test(msg), 'Anlaşılır 429 iletisi üretildi: ' + msg.slice(0, 70) + '…');
  ok(n429 >= 4, 'Vazgeçmeden önce yeniden denendi (' + n429 + ' istek, ' + Math.round((Date.now() - t429) / 1000) + ' sn)');
  ok(BT.sources.byId('s2').limiter.min === 5000, 'Anahtarsız kullanımda istek aralığı 5 saniyeye çıkarıldı');
  BT.sources.byId('s2').tune({ s2Key: 'X' });
  ok(BT.sources.byId('s2').limiter.min === 1100, 'Anahtarlı kullanımda aralık 1.1 saniyeye indi');

  console.log('\n== Referans yılı çözümleme (RPYS) ==');
  global.fetch = (url) => {
    if (url.indexOf('ids.openalex') >= 0) {
      const dec = decodeURIComponent(url);
      const ids = ((dec.match(/ids\.openalex:([^&]*)/) || [])[1] || '').split('|');
      return jsonRes({ results: ids.map((id, i) => ({ id: 'https://openalex.org/' + id, publication_year: 1980 + i, display_name: 'Ref ' + id, doi: null })) });
    }
    return jsonRes({}, 404);
  };
  global.fetch = (url) => {
    const dec = decodeURIComponent(url);
    if (dec.indexOf('ids.openalex:') >= 0) {
      const ids = ((dec.match(/ids\.openalex:([^&]*)/) || [])[1] || '').split('|');
      return jsonRes({ results: ids.map((id, i) => ({ id: 'https://openalex.org/' + id, publication_year: 1980 + i, display_name: 'Ref ' + id, doi: null })) });
    }
    if (dec.indexOf('doi:') >= 0) {
      const ds = ((dec.match(/doi:([^&]*)/) || [])[1] || '').split('|');
      return jsonRes({ results: ds.map((doi, i) => ({ id: 'https://openalex.org/W900' + i, publication_year: 1995 + i, display_name: 'DOI kaynağı ' + doi, doi: 'https://doi.org/' + doi })) });
    }
    return jsonRes({}, 404);
  };
  const recs = [BT.normalize.finalize(Object.assign(BT.normalize.blank(), {
    title: 'T', year: 2020, references: ['W1', 'W2', 'W3', '10.1191/1478088706qp063oa', '10.1000/x']
  }))];
  const rr = await BT.sources.resolveReferenceYears(recs, cfg);
  ok(recs[0].refYears.length === 5, 'Hem kimlik hem DOI biçimli referanslar çözümlendi: ' + recs[0].refYears.length);
  ok(!!rr.map['10.1191/1478088706qp063oa'] && rr.map['10.1191/1478088706qp063oa'].title.indexOf('DOI kaynağı') === 0,
    'DOI biçimli referansın üstverisi haritaya işlendi');

  console.log('\n' + (fail === 0 ? '✅ AĞ ADAPTÖRÜ TESTLERİ GEÇTİ' : '❌ ' + fail + ' TEST BAŞARISIZ'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ÇÖKTÜ', e); process.exit(1); });
