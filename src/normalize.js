/* normalize.js - birlesik kayit semasi, temizleme, tekillestirme */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util;

  /* Belge turu esleme sozlugu. Anahtarlar kucuk harfe indirgenmis ve
     bosluk, tire, alt cizgi kaldirilmis bicimde aranir; boylece
     "JournalArticle", "journal-article" ve "Journal Article" ayni satira duser. */
  var DOC_TYPE_MAP = {
    'article': 'Makale', 'journalarticle': 'Makale', 'researcharticle': 'Makale',
    'articlecommentary': 'Makale', 'briefreport': 'Makale', 'methodsarticle': 'Makale',
    'shortcommunication': 'Makale', 'note': 'Makale', 'originalarticle': 'Makale',
    'clinicaltrial': 'Makale', 'clinicaltrialprotocol': 'Makale', 'comparativestudy': 'Makale',
    'validationstudy': 'Makale', 'evaluationstudy': 'Makale', 'multicenterstudy': 'Makale',
    'review': 'Derleme', 'reviewarticle': 'Derleme', 'systematicreview': 'Derleme',
    'scopingreview': 'Derleme', 'metaanalysis': 'Derleme', 'literaturereview': 'Derleme',
    'book': 'Kitap', 'monograph': 'Kitap', 'editedbook': 'Kitap', 'referencebook': 'Kitap',
    'bookchapter': 'Kitap Bölümü', 'booksection': 'Kitap Bölümü', 'chapter': 'Kitap Bölümü',
    'referenceentry': 'Kitap Bölümü', 'bookpart': 'Kitap Bölümü',
    'proceedingsarticle': 'Bildiri', 'conferencepaper': 'Bildiri', 'proceedingspaper': 'Bildiri',
    'conference': 'Bildiri', 'meetingreport': 'Bildiri', 'proceedings': 'Bildiri',
    'preprint': 'Ön Baskı', 'postedcontent': 'Ön Baskı',
    'dissertation': 'Tez', 'thesis': 'Tez',
    'editorial': 'Editöryal', 'editorialmaterial': 'Editöryal', 'bookreview': 'Editöryal',
    'letter': 'Mektup', 'letterandcomments': 'Mektup', 'lettersandcomments': 'Mektup',
    'erratum': 'Düzeltme', 'correction': 'Düzeltme',
    'dataset': 'Veri Kümesi', 'database': 'Veri Kümesi',
    'report': 'Rapor', 'grant': 'Rapor', 'standard': 'Rapor',
    'abstract': 'Öz', 'other': 'Diğer', 'component': 'Diğer', 'paratext': 'Paratekst',
    'peerreview': 'Hakem Raporu'
  };

  /* MEDLINE yayin turleri belge turu degil, ikincil etikettir. */
  var MEDLINE_SECONDARY = /^research support|^comparative study|^validation study|^english abstract|^historical article/i;

  function typeKey(t) {
    return String(t || '').toLowerCase().replace(/[\s\-_.]+/g, '');
  }

  /* Turkce etiketlerin kendisi de gecerli girdidir: kaydedilmis oturum ya da
     daha once disa aktarilmis dosya yeniden yuklendiginde tur bilgisi bozulmasin. */
  var TR_LABELS = ['Makale', 'Derleme', 'Kitap', 'Kitap Bölümü', 'Bildiri', 'Ön Baskı', 'Tez',
    'Editöryal', 'Mektup', 'Düzeltme', 'Veri Kümesi', 'Rapor', 'Öz', 'Diğer', 'Paratekst',
    'Hakem Raporu', 'Belirsiz'];
  TR_LABELS.forEach(function (l) { DOC_TYPE_MAP[typeKey(U.foldTr(l))] = l; });

  function mapType(t) {
    if (!t) return 'Belirsiz';
    var hit = DOC_TYPE_MAP[typeKey(t)] || DOC_TYPE_MAP[typeKey(U.foldTr(t))];
    if (hit) return hit;
    if (MEDLINE_SECONDARY.test(String(t))) return 'Makale';
    return 'Diğer';
  }

  /* On ve arka madde kayitlari (dizin, icindekiler, kunye) bibliyometrik
     analize girdiginde dergi, yazar ve anahtar sozcuk tablolarini bozar. */
  var FRONT_MATTER_RE = /^\s*(index|indices|contents|table of contents|notes|endnotes|references|bibliography|front ?matter|back ?matter|editorial board|copyright|about the (author|editor|contributor)|preface|foreword|afterword|prologue|epilogue|epigraph|dedication|frontispiece|glossary|appendix|acknowledg|list of (figures|tables|contributors|abbreviations)|abbreviations|contributors|further reading|credits|permissions|subject index|author index|name index|title page|imprint|colophon|half title|series page|chapter \d+\s*$|part (one|two|three|i{1,3}v?|\d+)\s*$|kaynakça|dizin|içindekiler|önsöz|sunuş|ek \d+\s*$)\b/i;

  function isFrontMatter(title) {
    var t = String(title || '').trim();
    if (!t) return true;
    if (FRONT_MATTER_RE.test(t)) return true;
    if (t.length < 5) return true;
    return false;
  }

  function blank() {
    return {
      key: '', source: '', sources: [], doi: '', title: '', abstract: '',
      year: null, date: '', type: '', typeRaw: '', language: '',
      authors: [], institutions: [], countries: [],
      journal: '', issn: '', publisher: '', volume: '', issue: '', pages: '',
      keywords: [], dbKeywords: [], topics: [], categories: [], funders: [],
      citedBy: 0, refCount: 0, references: [], refYears: [],
      oaStatus: '', isOA: false, url: '', pmid: '', eid: '', uid: '', openalexId: ''
    };
  }

  /* Kaydi temizle ve dogrula. Donen: {ok, reasons[]} */
  function validate(r) {
    var reasons = [];
    if (!r.title || r.title.length < 3) reasons.push('başlık yok');
    if (!r.year) reasons.push('yıl yok');
    return { ok: reasons.length === 0, reasons: reasons };
  }

  function finalize(r) {
    r.doi = U.cleanDoi(r.doi);
    r.title = String(r.title || '').replace(/\s+/g, ' ').trim();
    r.title = r.title.replace(/^[\[\(]?(?:untitled)[\]\)]?$/i, '');
    r.abstract = String(r.abstract || '').replace(/\s+/g, ' ').trim();
    r.journal = String(r.journal || '').replace(/\s+/g, ' ').trim();
    r.type = r.type || mapType(r.typeRaw);
    r.language = (r.language || '').toLowerCase().slice(0, 5);
    r.authors = (r.authors || []).filter(function (a) { return a && a.name; }).map(function (a) {
      a.name = U.titleCaseName(a.name);
      a.isOrg = U.isOrganizationName(a.name);
      a.key = a.isOrg ? '' : U.authorKey(a.name);
      a.affil = U.uniq(a.affil || []);
      a.countries = U.uniq((a.countries || []).map(U.ulkeKodu).filter(Boolean));
      return a;
    });
    r.institutions = U.uniq(r.institutions);
    r.countries = U.uniq((r.countries || []).map(U.ulkeKodu).filter(Boolean));
    r.keywords = U.uniq((r.keywords || []).map(function (k) { return String(k || '').trim(); }).filter(Boolean));
    r.dbKeywords = U.uniq((r.dbKeywords || []).map(function (k) { return String(k || '').trim(); }).filter(Boolean));
    r.topics = U.uniq(r.topics);
    r.categories = U.uniq(r.categories);
    r.references = (r.references || []).filter(Boolean);
    r.refCount = r.refCount || r.references.length;
    r.citedBy = Number(r.citedBy) || 0;
    r.year = r.year ? Number(r.year) : null;
    r.key = r.doi ? 'doi:' + r.doi : (r.openalexId ? 'oa:' + r.openalexId : (r.eid ? 'eid:' + r.eid : (r.uid ? 'uid:' + r.uid : 'ti:' + U.titleKey(r.title) + '|' + (r.year || '')))); 
    r.sources = r.sources && r.sources.length ? r.sources : [r.source];
    return r;
  }

  /* ---------- Tekillestirme ---------- */
  function dedupe(records) {
    var byDoi = Object.create(null), byTitle = Object.create(null);
    var out = [], dupCount = 0;

    function merge(a, b) {
      // b'deki eksik alanlari a'ya tasi, daha zengin olani sec
      ['doi', 'abstract', 'journal', 'issn', 'publisher', 'volume', 'issue', 'pages',
        'language', 'oaStatus', 'url', 'pmid', 'eid', 'uid', 'openalexId', 'date'].forEach(function (f) {
          if (!a[f] && b[f]) a[f] = b[f];
        });
      if ((b.title || '').length > (a.title || '').length + 6) a.title = b.title;
      if (!a.year && b.year) a.year = b.year;
      if (b.citedBy > a.citedBy) a.citedBy = b.citedBy;
      if ((b.authors || []).length > (a.authors || []).length) a.authors = b.authors;
      a.institutions = U.uniq((a.institutions || []).concat(b.institutions || []));
      a.countries = U.uniq((a.countries || []).concat(b.countries || []));
      a.keywords = U.uniq((a.keywords || []).concat(b.keywords || []));
      a.dbKeywords = U.uniq((a.dbKeywords || []).concat(b.dbKeywords || []));
      a.topics = U.uniq((a.topics || []).concat(b.topics || []));
      a.categories = U.uniq((a.categories || []).concat(b.categories || []));
      a.funders = U.uniq((a.funders || []).concat(b.funders || []));
      if ((b.references || []).length > (a.references || []).length) a.references = b.references;
      a.refCount = Math.max(a.refCount || 0, b.refCount || 0);
      a.isOA = a.isOA || b.isOA;
      b.sources.forEach(function (s) { if (a.sources.indexOf(s) < 0) a.sources.push(s); });
      return a;
    }

    records.forEach(function (r) {
      var tk = U.titleKey(r.title) + '|' + (r.year || '');
      if (r.doi && byDoi[r.doi]) { merge(byDoi[r.doi], r); dupCount++; return; }
      if (!r.doi && byTitle[tk]) { merge(byTitle[tk], r); dupCount++; return; }
      if (r.doi && byTitle[tk]) { merge(byTitle[tk], r); byDoi[r.doi] = byTitle[tk]; dupCount++; return; }
      out.push(r);
      if (r.doi) byDoi[r.doi] = r;
      if (tk.length > 4) byTitle[tk] = r;
    });

    return { records: out, duplicates: dupCount };
  }

  /* ---------- Filtreler ---------- */
  function applyFilters(records, f) {
    var dropped = { yil: 0, tur: 0, dil: 0, atif: 0, oa: 0, gecersiz: 0, ulke: 0, onArkaMadde: 0 };
    var out = records.filter(function (r) {
      var v = validate(r);
      if (!v.ok && f.strict) { dropped.gecersiz++; return false; }
      if (f.dropFrontMatter && (isFrontMatter(r.title) || r.type === 'Hakem Raporu' || r.type === 'Paratekst')) { dropped.onArkaMadde++; return false; }
      if (f.yearFrom && r.year && r.year < f.yearFrom) { dropped.yil++; return false; }
      if (f.yearTo && r.year && r.year > f.yearTo) { dropped.yil++; return false; }
      if (f.yearFrom && !r.year && f.strict) { dropped.yil++; return false; }
      if (f.docTypes && f.docTypes.length && f.docTypes.indexOf(r.type) < 0) { dropped.tur++; return false; }
      if (f.languages && f.languages.length && f.languages.indexOf((r.language || '').slice(0, 2)) < 0) { dropped.dil++; return false; }
      if (f.minCites && r.citedBy < f.minCites) { dropped.atif++; return false; }
      if (f.oaOnly && !r.isOA) { dropped.oa++; return false; }
      if (f.countryFilter) {
        var cf = String(f.countryFilter).toUpperCase();
        if ((r.countries || []).indexOf(cf) < 0) { dropped.ulke++; return false; }
      }
      return true;
    });
    return { records: out, dropped: dropped };
  }

  BT.normalize = {
    blank: blank, finalize: finalize, validate: validate, dedupe: dedupe,
    applyFilters: applyFilters, mapType: mapType, DOC_TYPE_MAP: DOC_TYPE_MAP,
    isFrontMatter: isFrontMatter, typeKey: typeKey
  };
})(typeof self !== 'undefined' ? self : globalThis);
