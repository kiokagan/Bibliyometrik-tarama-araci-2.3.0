/* readiness.js - Bibliyometrik Yeterlilik Puani
   Derlemin, bibliyometrik yontem alanyazininin (Donthu vd. 2021; Zupic ve Cater 2015;
   BIBLIO ve GLOBAL raporlama kontrol listeleri; Leiden Manifestosu) gerektirdigi
   veri kosullarini ne olcude karsiladigini boyut boyut puanlar.
   Her boyut 0-100 arasi puan alir, agirliklandirilir ve toplam yuzde uretilir.
   Puan iddia degil olcumdur: hangi analizin yapilabilecegini, hangisinin
   yapilamayacagini ve eksigin nasil kapatilacagini gosterir. */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util;

  /* Esik tabanli puanlama: deger tam esikte 100, alt esikte 0, arada dogrusal */
  function esik(deger, tamEsik, sifirEsik) {
    var d = Number(deger) || 0;
    if (tamEsik >= sifirEsik) {
      if (d >= tamEsik) return 100;
      if (d <= sifirEsik) return 0;
      return Math.round(((d - sifirEsik) / (tamEsik - sifirEsik)) * 100);
    }
    if (d <= tamEsik) return 100;
    if (d >= sifirEsik) return 0;
    return Math.round(((sifirEsik - d) / (sifirEsik - tamEsik)) * 100);
  }

  function ort(list) {
    var g = list.filter(function (x) { return x !== null && x !== undefined; });
    return g.length ? Math.round(g.reduce(function (a, b) { return a + b; }, 0) / g.length) : 0;
  }

  /* meta: yöntem künyesi nesnesi; plan: tarama planı (isteğe bağlı) */
  function score(A, records, meta, plan) {
    meta = meta || {}; plan = plan || {};
    var q = A.quality || {}, S = A.summary || {};
    var n = records.length || 1;
    var B = [];

    function boyut(ad, agirlik, puan, kapsam, olcut, oneri, analizler) {
      B.push({
        boyut: ad, agirlik: agirlik, puan: Math.max(0, Math.min(100, Math.round(puan))),
        olculen: kapsam, olcut: olcut, oneri: oneri || '', analizler: analizler || ''
      });
    }

    /* --- 1. Derlem tanımı ve yeniden üretilebilirlik (ağırlık 15) --- */
    var d1 = [];
    d1.push(meta.openalexSuzgeci || meta.wosSorgusu ? 100 : 0);
    d1.push(meta.calistirmaTarihi ? 100 : 0);
    d1.push((plan.yearFrom || plan.yearTo) ? 100 : 0);
    d1.push(meta.tekillestirme && meta.tekillestirme !== 'kapalı' ? 100 : 0);
    d1.push(q.sorguTerimiKapsami === undefined ? 60 : esik(q.sorguTerimiKapsami, 85, 45));
    /* Zenginleştirme etiketi bir tarama kaynağı değildir; üst sınır denetiminde sayılmaz. */
    var taramaKaynaklari = (A.dataSources || []).filter(function (x) { return String(x.kaynak).indexOf('zenginleştirme') < 0; });
    var kesme = (plan.maxRecords && taramaKaynaklari.some(function (x) { return x.sayi >= plan.maxRecords; })) ? 0 : 100;
    d1.push(kesme);
    boyut('Derlem tanımı ve yeniden üretilebilirlik', 15, ort(d1),
      'sorgu isabeti %' + (q.sorguTerimiKapsami === undefined ? '?' : q.sorguTerimiKapsami),
      'sorgu metni, çalıştırma tarihi, yıl aralığı ve tekilleştirme bildirilmiş olmalı; sorgu isabeti %85 üstü olmalı; üst sınıra takılan kaynak bulunmamalı',
      kesme === 0 ? 'Bir ya da daha çok kaynak kayıt üst sınırına takıldı, derlem kesilmiş demektir. Sorguyu daraltın ya da üst sınırı yükseltin.' : '',
      'bütün analizlerin ön koşulu');

    /* --- 2. Temel künye bütünlüğü (ağırlık 10) --- */
    var d2 = [esik(q.yilKapsami, 98, 80), esik(q.doiKapsami, 90, 50),
      esik(100 - ((A.docTypes || []).filter(function (t) { return t.tur === 'Belirsiz'; })[0] || { pay: 0 }).pay, 97, 80)];
    boyut('Temel künye bütünlüğü', 10, ort(d2),
      'yıl %' + q.yilKapsami + ', DOI %' + q.doiKapsami,
      'yıl kapsamı %98, DOI kapsamı %90, belge türü bildirimi %97 üstü olmalı', '',
      'yıllık üretim, tür dağılımı, tekilleştirme');

    /* --- 3. Atıf ve etki verisi (ağırlık 10) --- */
    /* Atıf birikimi iki yıl sürer. Ölçüm bu nedenle yalnızca olgunlaşmış
       kayıtlar üzerinden yapılır; aksi hâlde yeni derlemler haksız yere cezalandırılır. */
    var buYil = new Date().getFullYear();
    var olgun = records.filter(function (r) { return r.year && r.year <= buYil - 2; });
    var atifliOran = U.pct(records.filter(function (r) { return (r.citedBy || 0) > 0; }).length, n);
    var olgunAtifli = olgun.length ? U.pct(olgun.filter(function (r) { return (r.citedBy || 0) > 0; }).length, olgun.length) : atifliOran;
    var d3 = [esik(olgunAtifli, 70, 30), S.hIndeksi > 0 ? 100 : 0, esik(olgunAtifli, 70, 30)];
    boyut('Atıf ve etki verisi', 10, ort(d3),
      'olgun kayıtlarda atıf almış oran %' + olgunAtifli + ' (tüm derlemde %' + atifliOran + ')',
      'iki yıldan eski kayıtlarda atıf almış oran %70 üstü olmalı; son iki yılın kayıtları ölçüm dışında tutulur', '',
      'h ve g indeksi, en çok atıf alanlar, dergi ve ülke etkisi');

    /* --- 4. Yazar verisi ve ad çözünürlüğü (ağırlık 15) --- */
    var orcidOran = U.pct(records.filter(function (r) {
      return (r.authors || []).some(function (a) { return a.orcid; });
    }).length, n);
    var basHarf = q.basHarfliYazarOrani === undefined ? 0 : q.basHarfliYazarOrani;
    var d4 = [esik(100 - basHarf, 92, 60), esik(orcidOran, 40, 5),
      esik(U.pct(records.filter(function (r) { return (r.authors || []).length; }).length, n), 97, 80)];
    boyut('Yazar verisi ve ad çözünürlüğü', 15, ort(d4),
      'baş harfli girdi %' + basHarf + ', ORCID taşıyan kayıt %' + orcidOran,
      'baş harfle verilen yazar girdisi %8 altında, ORCID taşıyan kayıt %40 üstünde olmalı',
      basHarf > 15 ? 'Baş harfli yazımlar farklı kişileri tek satırda topluyor. OpenAlex zenginleştirmesini açın ve tam ad ile ORCID taşıyan bir kaynak (WoS ya da Scopus dışa aktarımı) ekleyin.' : '',
      'en üretken yazarlar, yazar h indeksi, ortak yazarlık ağı, Lotka');

    /* --- 5. Kurum ve ülke verisi (ağırlık 12) --- */
    var kurumParcalanma = S.farkliKurum && n ? S.farkliKurum / n : 0;
    var d5 = [esik(q.ulkeKapsami, 75, 25), esik(q.kurumKapsami, 75, 25),
      esik(kurumParcalanma, 0.35, 0.9)];
    boyut('Kurum ve ülke verisi', 12, ort(d5),
      'ülke %' + q.ulkeKapsami + ', kurum %' + q.kurumKapsami + ', kayıt başına farklı kurum ' + (Math.round(kurumParcalanma * 100) / 100),
      'ülke ve kurum kapsamı %75 üstü, kayıt başına farklı kurum adı 0,35 altında olmalı',
      (q.ulkeKapsami < 60 ? 'Ülke ve kurum kapsamı düşük. OpenAlex zenginleştirmesi bu iki alanı yaklaşık %87 düzeyine çıkarır. ' : '') +
      (kurumParcalanma > 0.6 ? 'Adres dizeleri normalleştirilmemiş; kurum sıralaması üretkenlik ölçüsü olarak kullanılmamalıdır.' : ''),
      'ülke ve kurum sıralaması, SCP ve MCP, ülke işbirliği ağı');

    /* --- 6. Kavramsal yapı verisi (ağırlık 18) --- */
    var kumeSayisi = (A.networks && A.networks.coword && A.networks.coword.clusters) ? A.networks.coword.clusters.length : 0;
    /* Asil olcut, tema duzeyi terim tasiyan kayit oranidir: disiplin etiketleri
       ayiklandiktan sonra geriye anlamli terim kalip kalmadigina bakilir.
       Yazar anahtar sozcugu bunun en guvenilir kaynagidir fakat tek kaynagi degildir. */
    var temaKapsami = q.temaTerimiKapsami === undefined ? q.anahtarSozcukKapsami : q.temaTerimiKapsami;
    /* Asil olcut tema terimi kapsami ve kume yapisidir. Yazar anahtar sozcugu
       kapsami bir ust sinir degil, kucuk bir katki olarak degerlendirilir:
       OpenAlex anahtar ifadeleri de gecerli tema terimi uretir. */
    var yak2 = q.yazarAnahtarSozcuguKapsami === undefined ? 0 : q.yazarAnahtarSozcuguKapsami;
    var d6 = [esik(temaKapsami, 70, 20), esik(temaKapsami, 70, 20),
      kumeSayisi >= 3 ? 100 : (kumeSayisi === 2 ? 55 : 0),
      kumeSayisi >= 3 ? 100 : (kumeSayisi === 2 ? 55 : 0),
      esik(q.ozetKapsami, 85, 40),
      Math.max(60, esik(yak2, 50, 5))];
    boyut('Kavramsal yapı verisi', 18, ort(d6),
      'tema terimi %' + (temaKapsami === undefined ? '?' : temaKapsami) +
      ', yazar anahtar sözcüğü %' + (q.yazarAnahtarSozcuguKapsami === undefined ? '?' : q.yazarAnahtarSozcuguKapsami) +
      ', küme sayısı ' + kumeSayisi,
      'disiplin etiketleri ayıklandıktan sonra tema düzeyi terim taşıyan kayıt oranı %70 üstü olmalı ve ortak kelime ağı en az üç küme üretmeli',
      (temaKapsami < 55
        ? 'Yazar anahtar sözcüğü kapsamı düşük. Europe PMC bu alanı yaklaşık %82 oranında taşır, Web of Science ve Scopus dışa aktarımları neredeyse tam taşır. Bu kaynaklardan biri eklenmeden kavramsal yapı bulgusu raporlanmamalıdır.' : '') +
      (kumeSayisi < 3 ? ' Ağ yeterli küme üretmedi: disiplin etiketi ayıklamasını açın ya da en az sıklık eşiğini yükseltin.' : ''),
      'ortak kelime ağı, stratejik diyagram, tematik evrim');

    /* --- 7. Atıf yapısı ve tarihsel kökler (ağırlık 12) --- */
    var refYilCozulen = U.pct(records.filter(function (r) { return (r.refYears || []).length; }).length, n);
    var d7 = [esik(q.referansKapsami, 60, 15), esik(refYilCozulen, 50, 10),
      (A.coupling || []).length ? 100 : 0, (A.rpysPeaks || []).length ? 100 : 0];
    boyut('Atıf yapısı ve tarihsel kökler', 12, ort(d7),
      'kaynakça %' + q.referansKapsami + ', referans yılı çözülen %' + refYilCozulen,
      'kaynakça kapsamı %60 üstü, referans yılı çözülen kayıt %50 üstü olmalı',
      q.referansKapsami < 50 ? 'Kaynakça kapsamı düşük. OpenAlex zenginleştirmesi bu alanı yaklaşık %85 düzeyine çıkarır; Crossref kayıtlarının kaynakça listesi de artık okunmaktadır.' : '',
      'kaynakça eşleşmesi, ortak atıf, RPYS, en çok anılan kaynaklar');

    /* --- 8. Zaman derinliği (ağırlık 8) --- */
    var yilSayisi = (A.annual || []).length;
    var tamYil = (A.annual || []).filter(function (a) { return a.yil < new Date().getFullYear(); }).length;
    var d8 = [esik(yilSayisi, 7, 2), esik(tamYil, 5, 1)];
    boyut('Zaman derinliği', 8, ort(d8),
      yilSayisi + ' yıl (' + tamYil + ' tamamlanmış)',
      'en az yedi yıllık pencere ve beş tamamlanmış yıl önerilir; üçün altı eğilim ve tematik evrim analizini geçersiz kılar',
      yilSayisi < 5 ? 'Pencere dar. Eğilim, büyüme ve tematik evrim yorumları için yıl aralığını genişletin.' : '',
      'yıllık üretim, büyüme oranı, tematik evrim, RPYS');

    /* --- 9. Derlem sağlığı (ağırlık 10) --- */
    var kritik = (A.health || []).filter(function (h) { return h.duzey === 'Kritik'; }).length;
    var uyari = (A.health || []).filter(function (h) { return h.duzey === 'Uyarı'; }).length;
    /* Kritik bulgu agir, uyarilar hafif cezalandirilir: uyari sayisi derlemin
       buyuklugune gore dogal olarak artar ve tek basina yeterliligi bozmaz. */
    var d9 = Math.max(0, 100 - kritik * 35 - Math.max(0, uyari - 3) * 6);
    boyut('Derlem sağlığı', 10, d9,
      kritik + ' kritik, ' + uyari + ' uyarı',
      'kritik bulgu bulunmamalı; üçe kadar uyarı puan düşürmez',
      kritik ? 'Kritik bulgular giderilmeden derlem yayımlanabilir sayılmaz.' : '',
      'bütün analizlerin güvenilirliği');

    var toplamAgirlik = B.reduce(function (a, b) { return a + b.agirlik; }, 0);
    var toplam = Math.round(B.reduce(function (a, b) { return a + b.puan * b.agirlik; }, 0) / toplamAgirlik);

    /* Hangi analiz yapılabilir? */
    var izin = [];
    function izinVer(ad, puan, esikDeger) {
      izin.push({ analiz: ad, durum: puan >= esikDeger ? 'Yapılabilir' : (puan >= esikDeger - 25 ? 'Sınırlı, bildirilerek' : 'Yapılmamalı'), puan: puan });
    }
    var byAd = {};
    B.forEach(function (b) { byAd[b.boyut] = b.puan; });
    izinVer('Yıllık üretim ve büyüme', Math.min(byAd['Temel künye bütünlüğü'], byAd['Zaman derinliği']), 70);
    izinVer('Dergi sıralaması ve Bradford', byAd['Temel künye bütünlüğü'], 70);
    izinVer('Atıf ve etki göstergeleri', byAd['Atıf ve etki verisi'], 70);
    izinVer('Yazar sıralaması ve Lotka', byAd['Yazar verisi ve ad çözünürlüğü'], 70);
    izinVer('Ortak yazarlık ağı', byAd['Yazar verisi ve ad çözünürlüğü'], 70);
    izinVer('Ülke ve kurum çözümlemesi', byAd['Kurum ve ülke verisi'], 70);
    izinVer('Ortak kelime ağı ve stratejik diyagram', byAd['Kavramsal yapı verisi'], 70);
    izinVer('Kaynakça eşleşmesi ve ortak atıf', byAd['Atıf yapısı ve tarihsel kökler'], 70);
    izinVer('RPYS', byAd['Atıf yapısı ve tarihsel kökler'], 70);

    /* Eksikleri kapatmak için sıralı reçete */
    var recete = B.filter(function (b) { return b.puan < 95 && b.oneri; })
      .sort(function (a, b) { return (b.agirlik * (100 - b.puan)) - (a.agirlik * (100 - a.puan)); })
      .map(function (b) {
        return {
          oncelik: Math.round(b.agirlik * (100 - b.puan) / 100),
          boyut: b.boyut, kazanc: '+' + Math.round(b.agirlik * (100 - b.puan) / 100) + ' puan', yapilacak: b.oneri
        };
      });

    return {
      toplamPuan: toplam,
      seviye: toplam >= 95 ? 'Tam yeterli' : (toplam >= 80 ? 'Yeterli, sınırlılıklar bildirilerek' :
        (toplam >= 60 ? 'Kısmen yeterli' : 'Yetersiz')),
      boyutlar: B, analizIzinleri: izin, recete: recete
    };
  }

  BT.readiness = { score: score, esik: esik };
})(typeof self !== 'undefined' ? self : globalThis);
