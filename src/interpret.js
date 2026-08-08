/* interpret.js - tablo ve sekil alti yorum ureticisi.
   Butun paragraflar analiz nesnesindeki gercek degerlerden turetilir:
   sabit metin yoktur, esik degerlerine gore farkli yorum kurulur. */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});
  var U = BT.util;

  function n2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function pct(a, b) { return b ? Math.round((a / b) * 1000) / 10 : 0; }
  function sum(arr, f) { return (arr || []).reduce(function (s, x) { return s + (f ? f(x) : x); }, 0); }
  function safe(x, d) { return (x === undefined || x === null || x === '') ? (d === undefined ? '-' : d) : x; }
  function pl(n, tek, cok) { return n === 1 ? tek : (cok || tek); }

  /* ===================== ÖZET GÖSTERGELER ===================== */
  function ozet(A, records) {
    var S = A.summary, out = [];
    var cites = (records || []).map(function (r) { return r.citedBy || 0; });
    var top10 = cites.slice().sort(function (a, b) { return b - a; }).slice(0, 10);
    var payTop10 = pct(sum(top10), S.toplamAtif);
    var ortalamaMedyanOrani = S.ortancaAtif ? n2(S.yayinBasinaAtif / S.ortancaAtif) : null;

    var p1 = 'Derlem ' + S.kayitSayisi + ' kayıttan oluşmakta ve ' + S.yilAraligi + ' aralığını kapsamaktadır. ' +
      'Toplam ' + S.toplamAtif + ' atıf, yayın başına ' + S.yayinBasinaAtif + ' atıf ortalaması vermektedir. ' +
      'Ortanca atıf ise ' + S.ortancaAtif + ' düzeyindedir. ';
    if (ortalamaMedyanOrani && ortalamaMedyanOrani > 2) {
      p1 += 'Ortalamanın ortancanın ' + ortalamaMedyanOrani + ' katı olması dağılımın güçlü biçimde sağa çarpık olduğunu gösterir; ' +
        'en çok atıf alan on çalışma tek başına bütün atıfların yüzde ' + payTop10 + '\'ini toplamaktadır. ' +
        'Bu yapıda ortalama atıf değeri alanın tipik çalışmasını temsil etmez, birkaç çekirdek eserin gölgesini taşır. ' +
        'Bu nedenle etki karşılaştırmalarında ortanca ile h indeksinin birlikte okunması gerekir.';
    } else {
      p1 += 'Ortalama ile ortanca arasındaki fark sınırlıdır, dolayısıyla atıf dağılımı görece dengelidir ' +
        've ortalama değer alanın tipik çalışması hakkında bilgi taşımaktadır.';
    }
    out.push(p1);

    var p2 = 'Derlemin h indeksi ' + S.hIndeksi + ', g indeksi ' + S.gIndeksi + ' olarak hesaplanmıştır. ' +
      'g indeksinin h indeksinden ' + n2(S.gIndeksi / Math.max(1, S.hIndeksi)) + ' kat büyük olması, ' +
      (S.gIndeksi / Math.max(1, S.hIndeksi) > 1.6
        ? 'üst sıradaki çalışmaların çok yüksek atıf topladığına, yani alanın belirli eserler çevresinde kutuplaştığına işaret eder. '
        : 'üst sıradaki çalışmaların atıf dağılımının görece yayvan olduğunu gösterir. ');
    p2 += 'Kayıtların yüzde ' + S.atifsizYayinOrani + '\'i hiç atıf almamıştır. ';
    if (S.atifsizYayinOrani > 40) {
      p2 += 'Bu oranın yüksekliği iki nedenden kaynaklanabilir: derlemin yakın tarihli yayınlar yönünde ağırlıklı olması ' +
        'ya da alanın atıf birikim hızının düşük olması. Yıllık üretim tablosuyla birlikte okunduğunda hangi açıklamanın geçerli olduğu görülebilir.';
    } else {
      p2 += 'Bu oran alanyazın için olağan sınırlar içindedir ve derlemin atıf birikiminin oturmuş olduğunu düşündürür.';
    }
    out.push(p2);

    var p3 = 'Derlemde ' + S.farkliYazar + ' farklı yazar, ' + S.farkliDergi + ' farklı dergi, ' +
      S.farkliKurum + ' farklı kurum ve ' + S.farkliUlke + ' ülke temsil edilmektedir. ' +
      'Yayın başına ortalama yazar sayısı ' + S.yayinBasinaYazar + '\'dir. ';
    if (S.kurumsalAdOlarakAyiklanan) {
      p3 += S.kurumsalAdOlarakAyiklanan + ' yazar girdisi yayınevi, üniversite ya da dergi adı olduğu için ayıklanmıştır; ' +
        'bu tür girdiler ayıklanmadığında en üretken yazar sıralaması gerçek kişileri değil kurumları gösterir. ';
    }
    p3 += 'Açık erişim oranı yüzde ' + S.acikErisimOrani + ' düzeyindedir' +
      (S.acikErisimOrani > 50
        ? ' ve derlemin yarıdan fazlası doğrudan erişilebilir durumdadır, bu da tam metin üzerinden ikincil çözümleme yapılmasına imkân verir.'
        : ', dolayısıyla tam metne dayalı bir izlek çözümlemesi planlanıyorsa erişim engeli baştan hesaba katılmalıdır.');
    out.push(p3);
    return out;
  }

  /* ===================== YILLIK ÜRETİM ===================== */
  function yillik(A) {
    var d = A.annual || [], out = [];
    if (!d.length) return out;
    var toplam = sum(d, function (x) { return x.yayin; });
    var zirve = d.slice().sort(function (a, b) { return b.yayin - a.yayin; })[0];
    var son3 = d.slice(-3), son3Pay = pct(sum(son3, function (x) { return x.yayin; }), toplam);
    var ilkYil = d[0].yil, sonYil = d[d.length - 1].yil, yilSayisi = d.length;
    var buyume = A.summary.yillikBuyumeOrani;
    var ikiyeKatlama = (buyume > 0) ? n2(Math.log(2) / Math.log(1 + buyume / 100)) : null;

    var p1 = 'Üretim ' + ilkYil + ' ile ' + sonYil + ' arasında ' + yilSayisi + ' yıla yayılmıştır. ' +
      'En yüksek üretim ' + zirve.yil + ' yılında ' + zirve.yayin + ' yayınla gerçekleşmiştir. ' +
      'Son üç yıl bütün üretimin yüzde ' + son3Pay + '\'ini oluşturmaktadır. ';
    if (son3Pay > 50) {
      p1 += 'Üretimin yarıdan fazlasının son üç yılda toplanması, alanın hızlı bir genişleme evresinde olduğunu ya da ' +
        'derlemin yakın tarihli yayınlar yönünde yanlı olduğunu gösterir. İki açıklamayı ayırt etmek için sorgu penceresi ' +
        've veri tabanının geriye dönük kapsamı birlikte değerlendirilmelidir.';
    } else if (son3Pay < 20) {
      p1 += 'Son üç yılın payının düşüklüğü alanın olgunlaşma ya da doygunluk evresine geçtiğini düşündürür.';
    } else {
      p1 += 'Bu pay alanın istikrarlı bir üretim temposu izlediğine işaret eder.';
    }
    out.push(p1);

    var p2 = 'Yıllık bileşik büyüme oranı yüzde ' + buyume + ' olarak hesaplanmıştır';
    if (ikiyeKatlama && ikiyeKatlama < 40 && ikiyeKatlama > 0) {
      p2 += ' ve bu tempoda üretim yaklaşık ' + ikiyeKatlama + ' yılda ikiye katlanmaktadır';
    }
    p2 += '. ';
    if (yilSayisi < 4) {
      p2 += 'Ancak yıl aralığı üç yıldan kısa olduğu için bu oran istatistiksel olarak anlamlı değildir ve ' +
        'makalede büyüme iddiası kurmak için kullanılmamalıdır. ';
    } else if (buyume > 40) {
      p2 += 'Bu düzeyde bir büyüme, alanın kendi iç dinamiğinden çok dışsal bir tetikleyiciye işaret edebilir; ' +
        'anahtar sözcük eğilimi tablosundaki dönemsel kaymalar bu tetikleyicinin ne olduğunu gösterir. ';
    }
    var sonYilAtif = d[d.length - 1].atif, oncekiAtif = d.length > 1 ? d[d.length - 2].atif : 0;
    p2 += 'Son yılın topladığı atıf ' + sonYilAtif + ' düzeyindedir. Atıf birikimi yayından sonra iki ile üç yıl içinde ' +
      'olgunlaştığı için son iki yılın atıf değerleri yapısal olarak eksiktir; etki sıralamalarında bu yıllar ayrı ' +
      'değerlendirilmeli ya da analiz dışında bırakılmalıdır.';
    out.push(p2);
    return out;
  }

  /* ===================== YAZARLAR ===================== */
  function yazar(A) {
    var a = A.authors || [], out = [];
    if (!a.length) return out;
    var n = A.summary.kayitSayisi;
    var ilk = a[0], onuncu = a[9] || a[a.length - 1];
    var top10Yayin = sum(a.slice(0, 10), function (x) { return x.yayin; });
    var top10Pay = pct(top10Yayin, n);
    var etkiliOlan = a.slice(0, 20).slice().sort(function (x, y) { return y.yayinBasinaAtif - x.yayinBasinaAtif; })[0];

    var p1 = 'En üretken yazar ' + ilk.yazar + ' olup ' + ilk.yayin + ' yayın ve ' + ilk.atif + ' atıfla listenin başındadır; ' +
      'yerel h indeksi ' + ilk.hIndeksi + '\'dir. İlk on yazar derlemin yüzde ' + top10Pay + '\'ini imzalamıştır. ';
    if (top10Pay > 25) {
      p1 += 'Bu yoğunlaşma düzeyi alanın sınırlı sayıda araştırma grubu çevresinde örgütlendiğini gösterir ve ' +
        'ortak yazarlık ağında birkaç büyük bileşen beklenmelidir. ';
    } else if (top10Pay < 8) {
      p1 += 'Bu düşük yoğunlaşma, alanın çok sayıda bağımsız araştırmacıya dağıldığını ve baskın bir okul oluşmadığını gösterir. ';
    } else {
      p1 += 'Bu düzey, çekirdek bir yazar kadrosunun varlığına işaret etmekle birlikte alanın tek merkezli olmadığını gösterir. ';
    }
    p1 += 'İlk sıradaki yazarın yayın sayısı onuncu sıradakinin ' + n2(ilk.yayin / Math.max(1, onuncu.yayin)) +
      ' katıdır, bu da sıralamanın üst ucundaki eğimi verir.';
    out.push(p1);

    var belirsizSayi = a.slice(0, 20).filter(function (x) { return x.adBelirsiz === 'evet'; }).length;
    if (belirsizSayi >= 3) {
      out.push('Bu tablonun kişi düzeyinde okunması mümkün değildir. İlk yirmi satırın ' + belirsizSayi +
        ' tanesinde kaynak yazarın yalnızca soyadını ve baş harfini vermiştir; bu yazımlar aynı soyadı ve baş harfi ' +
        'paylaşan farklı araştırmacıları tek satırda toplar. Özellikle Doğu Asya kökenli adlarda tek bir soyad ve ' +
        'baş harf birleşimi onlarca kişiye karşılık gelebilir. Tablo bu hâliyle üretkenlik sıralaması değil, ' +
        'ad yazımının veri tabanındaki eksikliğinin bir görüntüsüdür ve makalede yazar sıralaması olarak ' +
        'raporlanmamalıdır. Yazar analizi zorunluysa ORCID ya da tam ad taşıyan bir kaynak eklenmelidir.');
    }
    var p2 = 'Üretkenlik ile etki her zaman örtüşmemektedir. İlk yirmi yazar içinde yayın başına en yüksek atıfı ' +
      etkiliOlan.yazar + ' almaktadır (' + etkiliOlan.yayin + ' yayın, yayın başına ' + etkiliOlan.yayinBasinaAtif + ' atıf). ' +
      'Yayın sayısına göre üst sıradaki bir yazarın yayın başına atıfı düşükse üretkenlik etkiye dönüşmemiş demektir; ' +
      'tersi durumda az sayıda fakat alanı yönlendiren çalışma söz konusudur. Bu ayrım, alanın kimler tarafından ' +
      'üretildiği ile kimler tarafından yönlendirildiği sorularını birbirinden ayırır. ' +
      'Yazar adları soyad ve ilk ad baş harfi üzerinden tekilleştirilmiştir; aynı soyadı ve baş harfi paylaşan farklı ' +
      'yazarların birleşme olasılığı sıfır değildir, bu nedenle yazar düzeyinde kurulacak iddialar ORCID üzerinden ' +
      'elle doğrulanmalıdır.';
    out.push(p2);
    return out;
  }

  /* ===================== DERGİLER ===================== */
  function dergi(A) {
    var s = A.sources || [], out = [];
    if (!s.length) return out;
    var n = A.summary.kayitSayisi;
    var ilk = s[0];
    var top10 = sum(s.slice(0, 10), function (x) { return x.yayin; });
    var cek = A.bradford && A.bradford.zones && A.bradford.zones[0];
    var etkili = s.slice(0, 20).slice().sort(function (x, y) { return y.yayinBasinaAtif - x.yayinBasinaAtif; })[0];

    var p1 = 'En çok yayın taşıyan kanal ' + ilk.dergi + ' olup ' + ilk.yayin + ' kayıtla derlemin yüzde ' +
      pct(ilk.yayin, n) + '\'ini oluşturmaktadır. İlk on kanal ise yüzde ' + pct(top10, n) + '\'ini taşımaktadır. ';
    if (pct(ilk.yayin, n) > 5) {
      p1 += 'Tek bir kanalın bu ölçüde baskın olması, çoğunlukla bir kitabın bölümlerinin ayrı kayıt olarak gelmesinden ' +
        'ya da tek bir derginin özel sayısından kaynaklanır. Dergi sıralamasını yorumlamadan önce bu kanalın ' +
        'gerçekten süreli yayın olup olmadığı denetlenmelidir. ';
    }
    if (cek) {
      p1 += 'Bradford çekirdek bölgesi ' + cek.journals + ' kanaldan oluşmakta ve makalelerin yüzde ' + cek.share +
        '\'ini taşımaktadır. Çekirdek listesi, çalışmanın hangi kanallarda görünür olacağını belirlediği için ' +
        'hedef dergi seçiminde doğrudan kullanılabilir.';
    }
    out.push(p1);

    var p2 = 'Yayın sayısı ile etki arasındaki fark dergi düzeyinde de belirgindir. İlk yirmi kanal içinde yayın başına ' +
      'en yüksek atıfı ' + etkili.dergi + ' almaktadır (yayın başına ' + etkili.yayinBasinaAtif + ' atıf, h = ' + etkili.hIndeksi + '). ' +
      'Çok sayıda yayın taşıyan bir kanalın yayın başına atıfının düşük olması, o kanalın alanın hacmini üretmekle birlikte ' +
      'gündemini belirlemediğini gösterir. Dergi düzeyi göstergelerin tek tek makalelerin niteliğini temsil etmediği, ' +
      'Leiden Manifestosu\'nda da vurgulanan bir sınırlılıktır; bu tablo üretkenlik haritası olarak okunmalı, ' +
      'nitelik sıralaması olarak okunmamalıdır.';
    out.push(p2);
    return out;
  }

  /* ===================== ÜLKELER ===================== */
  function ulke(A) {
    var c = A.countries || [], out = [];
    if (!c.length) return out;
    var n = A.summary.kayitSayisi;
    var ilk = c[0];
    var top5 = sum(c.slice(0, 5), function (x) { return x.yayin; });
    var yuksekMCP = c.slice(0, 15).slice().sort(function (x, y) { return y.MCPorani - x.MCPorani; })[0];
    var dusukMCP = c.slice(0, 15).slice().sort(function (x, y) { return x.MCPorani - y.MCPorani; })[0];
    var tr = c.filter(function (x) { return x.ulke === 'TR' || /turk/i.test(x.ulke); })[0];

    var p1 = 'Ülke sıralamasının başında ' + ilk.ulke + ' bulunmakta, ' + ilk.yayin + ' yayınla ülke bilgisi bulunan ' +
      'kayıtların önemli bölümünü tek başına taşımaktadır. İlk beş ülke toplam üretimin yüzde ' + pct(top5, n) + '\'ine karşılık gelir. ' +
      'Ülke bilgisi kayıtların yüzde ' + (A.quality ? A.quality.ulkeKapsami : '?') + '\'inde bulunduğu için bu sıralama ' +
      'derlemin tamamını değil, adres verisi taşıyan alt kümesini betimler. ' +
      'Adres verisi veri tabanına göre çok farklı oranlarda bulunduğundan, ülke sıralaması kaynak seçiminden doğrudan etkilenir.';
    out.push(p1);

    var p2 = 'SCP ve MCP ayrımı ülkelerin işbirliği davranışını görünür kılar. ' +
      yuksekMCP.ulke + ' yüzde ' + yuksekMCP.MCPorani + ' ile en yüksek çok ülkeli yayın oranına sahiptir; ' +
      dusukMCP.ulke + ' ise yüzde ' + dusukMCP.MCPorani + ' ile en düşük orandadır. ' +
      'Yüksek MCP oranı uluslararası ağlara eklemlenmiş bir üretimi, düşük oran ise ya güçlü ve kendine yeten bir ulusal ' +
      'araştırma ekosistemini ya da uluslararası ağlara sınırlı katılımı gösterir. Bu iki olasılık yalnızca sayıdan ' +
      'ayırt edilemez, ülkenin toplam üretim hacmiyle birlikte okunmalıdır: yüksek üretim ile düşük MCP birleşiyorsa ' +
      'birinci, düşük üretim ile düşük MCP birleşiyorsa ikinci açıklama daha olasıdır. ';
    if (tr) {
      p2 += 'Türkiye ' + tr.yayin + ' yayınla listede yer almakta, çok ülkeli yayın oranı yüzde ' + tr.MCPorani +
        ' düzeyinde bulunmaktadır ve yayın başına ' + tr.yayinBasinaAtif + ' atıf almaktadır.';
    }
    out.push(p2);
    return out;
  }

  /* ===================== KURUMLAR ===================== */
  function kurum(A) {
    var k = A.institutions || [], out = [];
    if (!k.length) return out;
    var ilk = k[0];
    out.push('Kurum sıralamasının başında ' + ilk.kurum + ' bulunmakta, ' + ilk.yayin + ' yayın ve ' + ilk.atif +
      ' atıfla öne çıkmaktadır. Kurum adları veri tabanlarında birbirinden farklı yazımlarla kayıtlıdır; ' +
      'aynı üniversitenin farklı fakülte ya da enstitüleri ayrı satırlarda görünüyorsa sıralama parçalanmış demektir ' +
      've elle birleştirme gerekir. Ayrıca yazar ile kurum eşleşmesi ancak veri tabanı yazar düzeyinde adres verdiğinde ' +
      'güvenilirdir; tek kurumlu kayıtlar dışında kurum atfı yapılmamış, böylece çok kurumlu çalışmalarda yanlış ' +
      'eşleştirme yapılmasının önüne geçilmiştir. Bu tercih kurum kapsamını düşürür fakat doğruluğu korur.');
    return out;
  }

  /* ===================== ANAHTAR SÖZCÜKLER ===================== */
  function anahtar(A, meta) {
    var k = A.keywords || [], out = [];
    if (!k.length) return out;
    var n = A.summary.kayitSayisi;
    var ilk = k[0];
    var top5Pay = pct(sum(k.slice(0, 5), function (x) { return x.sikllik; }), sum(k, function (x) { return x.sikllik; }));
    var kuyruk = k.filter(function (x) { return x.sikllik <= 2; }).length;

    var p1 = 'En sık geçen terim "' + ilk.anahtarSozcuk + '" olup kayıtların yüzde ' + ilk.pay + '\'inde bulunmaktadır. ' +
      'İlk beş terim bütün terim geçişlerinin yüzde ' + top5Pay + '\'ini oluşturmakta, buna karşılık ' + kuyruk +
      ' terim yalnızca bir ya da iki kez geçmektedir. Bu uzun kuyruk yapısı kavramsal alanın çekirdek bir terim öbeği ' +
      'çevresinde toplandığını, çeperinde ise henüz kurumsallaşmamış çok sayıda özel terimin dolaştığını gösterir. ' +
      'Sorgu terimlerinin listenin başında yer alması beklenen bir yapaylıktır ve bulgu değeri taşımaz; ' +
      'yorum, sorgu terimlerinin altında kalan örüntü üzerinden kurulmalıdır.';
    out.push(p1);

    var yak = A.quality ? A.quality.yazarAnahtarSozcuguKapsami : null;
    var p2 = 'Anahtar sözcük verisi iki farklı kaynaktan gelir: yazarın kendi verdiği terimler ile veri tabanının ' +
      'otomatik türettiği terimler. ';
    if (yak !== null && yak < 20) {
      p2 += 'Bu derlemde yazar anahtar sözcüğü kapsamı yüzde ' + yak + ' düzeyindedir, yani listenin neredeyse tamamı ' +
        'veri tabanı türetimidir. Türetilmiş terimler disiplin etiketi ağırlıklı olduğu için (örneğin psychology, medicine, ' +
        'computer science gibi) ortaya çıkan harita tema haritası değil alan haritasıdır. Kavramsal yapı üzerine ' +
        'iddia kurulacaksa yazar anahtar sözcüğü taşıyan bir kaynağın derleme eklenmesi gerekir.';
    } else if (yak !== null) {
      p2 += 'Bu derlemde yazar anahtar sözcüğü kapsamı yüzde ' + yak + ' düzeyindedir, dolayısıyla terim listesi ' +
        'büyük ölçüde yazarların kendi kavramsal tercihlerini yansıtmaktadır ve tema yorumu için elverişlidir.';
    }
    out.push(p2);
    return out;
  }

  /* ===================== TEMATİK EĞİLİM ===================== */
  function egilim(A) {
    var t = A.keywordTrend || [];
    if (t.length < 2) return [];
    var ilk = t[0], son = t[t.length - 1];
    return ['Dönemler arasındaki terim değişimi kavramsal kaymayı görünür kılar. ' + ilk.donem + ' döneminde ' +
      ilk.yayin + ' yayın bulunurken ' + son.donem + ' döneminde bu sayı ' + son.yayin + '\'e ulaşmıştır. ' +
      'İlk dönemde öne çıkan terimlerin son dönemde de listede kalması kavramsal sürekliliği, ' +
      'yalnızca son dönemde beliren terimler ise alana yeni giren gündemleri gösterir. ' +
      'Bir terimin listeden düşmesi ilginin azalması anlamına gelebileceği gibi, o terimin artık ayrıca ' +
      'belirtilmeye gerek duyulmayacak kadar yerleşik hâle gelmesi anlamına da gelebilir. İki durumu ayırt etmek için ' +
      'terimin mutlak sıklığındaki değişim ile derlemin toplam büyümesi karşılaştırılmalıdır.'];
  }

  /* ===================== KÜMELER VE STRATEJİK DİYAGRAM ===================== */
  function kume(A) {
    var net = A.networks && A.networks.coword;
    if (!net || !net.clusters || !net.clusters.length) return [];
    var cl = net.clusters, out = [];
    var motor = cl.filter(function (c) { return c.quadrant === 'Motor tema'; });
    var nis = cl.filter(function (c) { return c.quadrant === 'Niş tema'; });
    var temel = cl.filter(function (c) { return c.quadrant === 'Temel ve enine tema'; });
    var yeni = cl.filter(function (c) { return c.quadrant === 'Yeni doğan veya kaybolan tema'; });

    if (cl.length === 1) {
      out.push('Ağ tek bir kümeye inmiştir, dolayısıyla stratejik diyagram yorumlanabilir değildir. ' +
        'Bunun tipik nedeni disiplin düzeyi terimlerin anahtar sözcük sayılmasıdır: bu terimler hemen her kayıtta ' +
        'geçtiği için ağ tümüyle bağlı hâle gelir ve kümelenme ayırt edici gücünü yitirir. ' +
        'Veri tabanı türetimli terimleri devre dışı bırakmak, en az sıklık eşiğini yükseltmek ya da yazar anahtar ' +
        'sözcüğü taşıyan bir kaynak eklemek bu sorunu çözer. Bu hâliyle küme tablosu bulgu olarak raporlanmamalıdır.');
      return out;
    }

    var p1 = 'Ortak kelime ağı ' + net.nodes.length + ' düğüm ve ' + net.edges.length + ' bağ üzerinden ' + cl.length +
      ' kümeye ayrılmıştır. Kümeler Callon merkezilik ve yoğunluk ölçüleriyle dört çeyreğe yerleştirilmiştir. ';
    if (motor.length) {
      p1 += 'Motor tema çeyreğinde ' + motor.length + ' küme bulunmaktadır ve bunların başında "' + motor[0].label +
        '" gelmektedir (merkezilik ' + motor[0].centrality + ', yoğunluk ' + motor[0].density + '). ' +
        'Motor temalar hem kendi içinde gelişmiş hem alanın geri kalanıyla güçlü bağ kuran, yani alanı yapılandıran çekirdeği oluşturur. ';
    }
    if (temel.length) {
      p1 += 'Temel ve enine tema çeyreğindeki ' + temel.length + ' küme (' + temel[0].label + ' başta olmak üzere) ' +
        'alan için vazgeçilmez olmakla birlikte kavramsal gelişimini tamamlamamış bölgelerdir; ' +
        'bu kümeler çoğunlukla yöntem ve genel çerçeve terimlerini barındırır. ';
    }
    out.push(p1);

    var p2 = '';
    if (nis.length) {
      p2 += 'Niş tema çeyreğinde ' + nis.length + ' küme yer almaktadır ("' + nis[0].label + '" gibi). ' +
        'Bu kümeler kendi içinde yoğun fakat alanın bütünüyle zayıf bağ kuran, yalıtık uzmanlaşma adalarıdır. ' +
        'Bir araştırma boşluğu aranıyorsa niş kümeler ile motor kümeler arasındaki bağın zayıf kaldığı yerler ' +
        'öncelikli adaydır, çünkü buralarda gelişmiş bir birikim henüz alanın merkezine bağlanmamıştır. ';
    }
    if (yeni.length) {
      p2 += 'Yeni doğan ya da kaybolan tema çeyreğindeki ' + yeni.length + ' küme ("' + yeni[0].label + '") ' +
        'hem düşük merkezilik hem düşük yoğunluk taşır. Bu konumdaki bir kümenin yükselmekte mi yoksa ' +
        'sönmekte mi olduğu diyagramdan okunamaz; ayrım ancak tematik eğilim tablosundaki dönemsel sıklıklara ' +
        'bakılarak yapılabilir. ';
    }
    p2 += 'Çeyrek sınırlarının medyan bölmesine dayandığı, dolayısıyla mutlak değil göreli olduğu unutulmamalıdır: ' +
      'aynı derlem farklı eşik ve kümeleme parametreleriyle işlendiğinde kümelerin çeyrekleri değişebilir. ' +
      'Bu nedenle kullanılan eşik değerleri yöntem bölümünde bildirilmelidir.';
    out.push(p2);
    return out;
  }

  /* ===================== LOTKA ===================== */
  function lotka(A) {
    var L = A.lotka;
    if (!L || !L.rows || !L.rows.length) return [];
    var out = [];
    var us = L.exponent, r2 = L.r2;
    var p1 = 'Yazar başına düşen yayın dağılımı için hesaplanan üs değeri ' + us + ', belirlilik katsayısı ' + r2 +
      ' bulunmuştur. Tek yayınlı yazarların payı yüzde ' + L.singleAuthorShare + ' düzeyindedir ve toplam yazar sayısı ' +
      L.totalAuthors + '\'dir. Klasik Lotka beklentisi üs değerinin 2 dolayında olması, tek yayınlı yazar payının ise ' +
      'yaklaşık yüzde 60 çıkmasıdır. ';
    if (us > 2.4) {
      p1 += 'Buradaki üs değerinin belirgin biçimde 2\'nin üzerinde olması, üretimin klasik beklentiden daha dağınık ' +
        'olduğunu, yani alana çok sayıda yazarın tek yayınla girip ayrıldığını gösterir. Bu örüntü, alanın disiplinlerarası ' +
        'olduğu ya da eğitim uygulamalarına dönük yerel çalışmaların çok sayıda yazar tarafından bir kez üretildiği ' +
        'durumlarda beklenir.';
    } else if (us < 1.7) {
      p1 += 'Üs değerinin 2\'nin altında kalması üretimin klasik beklentiden daha yoğunlaşmış olduğunu, yani ' +
        'çekirdek bir yazar kadrosunun alana baskın biçimde katkı verdiğini gösterir.';
    } else {
      p1 += 'Elde edilen değer klasik beklentiye yakındır, dolayısıyla alanın üretim dağılımı bibliyometrik yasanın ' +
        'öngördüğü biçimde davranmaktadır.';
    }
    out.push(p1);

    var p2 = 'Belirlilik katsayısı ' + r2 + ' olduğuna göre model gözlenen dağılımın yüzde ' + Math.round(r2 * 100) +
      '\'ini açıklamaktadır. ';
    if (r2 < 0.8) {
      p2 += 'Bu düzey, üs değerinin nokta tahmin olarak raporlanmasını sakıncalı kılar; değer dağılımın biçimine ilişkin ' +
        'bir gösterge olarak sunulmalı, kesin bir yasa uyumu iddiası kurulmamalıdır. ';
    } else {
      p2 += 'Bu düzey, güç yasası biçimindeki dağılımın veriye iyi uyduğunu göstermektedir. ';
    }
    p2 += 'Ayrıca hesaplamanın yazar adı tekilleştirmesine duyarlı olduğu vurgulanmalıdır: adların yanlış birleşmesi ' +
      'üsü küçültür, gereksiz ayrışması ise büyütür. Bu nedenle Lotka sonucu, kullanılan tekilleştirme yöntemiyle ' +
      'birlikte bildirilmelidir.';
    out.push(p2);
    return out;
  }

  /* ===================== BRADFORD ===================== */
  function bradford(A) {
    var B = A.bradford;
    if (!B || !B.zones) return [];
    var z = B.zones, out = [];
    var oran1 = z[1] && z[0] && z[0].journals ? n2(z[1].journals / z[0].journals) : null;
    var oran2 = z[2] && z[1] && z[1].journals ? n2(z[2].journals / z[1].journals) : null;

    var p1 = 'Toplam ' + B.totalJournals + ' kanal ve ' + B.totalArticles + ' makale üç bölgeye ayrılmıştır. ' +
      'Birinci bölge ' + z[0].journals + ', ikinci bölge ' + z[1].journals + ', üçüncü bölge ' + z[2].journals +
      ' kanaldan oluşmaktadır ve her bölge makalelerin yaklaşık üçte birini taşımaktadır. ' +
      'Bradford yasası bölgelerdeki dergi sayılarının 1 : n : n² biçiminde artmasını öngörür. ';
    if (oran1 && oran2) {
      p1 += 'Burada bölgeler arası çoğaltıcı sırasıyla ' + oran1 + ' ve ' + oran2 + ' olarak gerçekleşmiştir. ';
      if (Math.abs(oran1 - oran2) / Math.max(oran1, oran2) < 0.35) {
        p1 += 'İki çoğaltıcının birbirine yakın olması dağılımın klasik Bradford örüntüsüne uyduğunu gösterir.';
      } else {
        p1 += 'İki çoğaltıcı arasındaki fark, saçılmanın klasik örüntüden saptığını, yani çeperdeki dağılımın ' +
          'beklenenden daha geniş olduğunu gösterir. Bu durum çok disiplinli alanlarda ve tarama penceresinin ' +
          'geniş tutulduğu derlemlerde sıkça görülür.';
      }
    }
    out.push(p1);

    var p2 = 'Çekirdek bölgedeki ' + z[0].journals + ' kanal, toplam kanal sayısının yalnızca yüzde ' +
      pct(z[0].journals, B.totalJournals) + '\'ini oluşturmasına karşın makalelerin yüzde ' + z[0].share + '\'ini taşımaktadır. ' +
      'Bu yoğunlaşma iki pratik sonuç doğurur. Birincisi, alanı izlemek için çekirdek listeyi takip etmek yeterlidir ' +
      've bu liste bir alanyazın taramasının kapsam sınırını meşrulaştırmakta kullanılabilir. İkincisi, hedef dergi ' +
      'seçiminde çekirdek kanallar hem görünürlük hem uygunluk bakımından önceliklidir. Buna karşılık çekirdek listede ' +
      'kitap ya da bildiri kitabı görünüyorsa, o kayıtların bölüm bazında ayrıştığı ve dergi analizini şişirdiği ' +
      'akılda tutulmalıdır.';
    out.push(p2);
    return out;
  }

  /* ===================== YOĞUNLAŞMA YASALARI ===================== */
  function yogunlasma(A) {
    var out = [];
    if (A.price) {
      var p = A.price;
      out.push('Price yasası, bir alandaki toplam üretimin yarısının yazar sayısının karekökü kadar seçkin bir ' +
        'kadro tarafından üretileceğini öngörür. Bu derlemde ' + A.summary.farkliYazar + ' yazarın karekökü ' +
        p.seckinYazarSayisi + ' kişidir ve bu kadro üretimin yüzde ' + p.seckinYazarPayi + '\'ini imzalamaktadır. ' +
        (p.seckinYazarPayi >= 40
          ? 'Bu değer klasik beklentiye yakındır: alan, sınırlı bir çekirdek kadro çevresinde örgütlenmiştir ve ' +
            'bu kadro alanın gündemini belirleyecek konumdadır.'
          : 'Bu değer klasik beklentinin belirgin biçimde altındadır. Üretim geniş bir yazar tabanına yayılmıştır, ' +
            'yani alanın belirgin bir seçkin kadrosu oluşmamıştır. Böyle bir yapı disiplinlerarası alanlarda ve ' +
            'yerel uygulama çalışmalarının yoğun olduğu araştırma alanlarında beklenir.'));
    }
    if (A.concentration) {
      var c = A.concentration;
      out.push('Yoğunlaşma ölçüleri üç düzeyde hesaplanmıştır. Yazar üretiminde Gini katsayısı ' + c.yazarGini +
        ', dergi üretiminde ' + c.dergiGini + ', atıf dağılımında ' + c.atifGini + ' bulunmuştur. ' +
        'Sıfıra yakın değer tam eşitliği, bire yakın değer aşırı yoğunlaşmayı gösterir. ' +
        'İlk yüzde yirmilik yazar kesimi üretimin yüzde ' + c.ilkYuzde20YazarPayi + '\'ini, ilk yüzde yirmilik ' +
        'dergi kesimi yüzde ' + c.ilkYuzde20DergiPayi + '\'ini taşımaktadır. Atıf tarafında ise ilk yüzde onluk ' +
        'kesim bütün atıfların yüzde ' + c.ilkYuzde10AtifPayi + '\'ini, ilk yüzde birlik kesim yüzde ' +
        c.ilkYuzde1AtifPayi + '\'ini toplamaktadır. ' +
        (c.atifGini > c.yazarGini + 0.2
          ? 'Atıf yoğunlaşmasının üretim yoğunlaşmasından belirgin biçimde yüksek olması, alanın üretimde ' +
            'demokratik fakat etkide kutuplaşmış olduğunu gösterir: çok sayıda araştırmacı üretmekte, buna karşılık ' +
            'görünürlük az sayıda çalışmada toplanmaktadır. Bu, Pareto örüntüsünün bibliyometrideki tipik görünümüdür.'
          : 'Üretim ve etki yoğunlaşmaları birbirine yakındır, dolayısıyla alanda görünürlük üretim hacmiyle ' +
            'orantılı biçimde dağılmaktadır.'));
    }
    if (A.zipf) {
      out.push('Terim sıklıklarının sıra ile ilişkisi Zipf yasası biçiminde incelenmiştir: hesaplanan üs ' +
        A.zipf.us + ', belirlilik katsayısı ' + A.zipf.r2 + ' düzeyindedir (' + A.zipf.terimSayisi + ' terim). ' +
        (A.zipf.r2 > 0.9
          ? 'Yüksek uyum, kavramsal alanın kendiliğinden örgütlenmiş bir dil yapısı taşıdığını gösterir; ' +
            'üs değerinin bire yakın olması terim dağılımının klasik Zipf biçimine, birin altında olması ise ' +
            'terimlerin daha eşit dağıldığına işaret eder.'
          : 'Düşük uyum, terim listesinin farklı üstveri kaynaklarının karışımından oluştuğuna ve tek bir ' +
            'dilsel örüntü izlemediğine işaret eder.'));
    }
    return out;
  }

  /* ===================== YEREL ATIF ===================== */
  function yerelAtif(A) {
    if (!A.localCitations || !A.localCitations.length) return [];
    var ilk = A.localCitations[0];
    return ['Yerel atıf sayısı, bir çalışmanın derlemin kendi içinden aldığı atıfı gösterir ve genel atıf ' +
      'sayısından farklı bir bilgi taşır. Genel atıf çalışmanın bütün bilim dünyasındaki görünürlüğünü, yerel atıf ' +
      'ise incelenen alan içindeki merkeziliğini ölçer. Bu derlemde en yüksek yerel atıfı "' +
      String(ilk.baslik).slice(0, 90) + '" almıştır (' + ilk.yerelAtif + ' yerel, ' + ilk.genelAtif + ' genel atıf). ' +
      'Genel atıfı yüksek fakat yerel atıfı düşük çalışmalar alanın dışından ödünç alınmış kuramsal kaynaklardır; ' +
      'tersi durumda alanın kendi içinde kurucu sayılan fakat dışarıda az bilinen çalışmalar söz konusudur. ' +
      'Alanyazın taraması yazarken ikinci grup, alanın iç tartışmasını kurmak bakımından birinci gruptan daha ' +
      'önemlidir. Yerel atıf yalnızca kaynakça verisi çözümlenebilen kayıtlar üzerinden hesaplandığı için ' +
      'kapsam sınırlıdır ve mutlak sayı değil sıralama olarak okunmalıdır.'];
  }

  /* ===================== TEMATİK GEÇİŞ ===================== */
  function gecis(A) {
    if (!A.thematicFlow || !A.thematicFlow.length) return [];
    var out = [];
    A.thematicFlow.forEach(function (f) {
      out.push(f.gecis + ' geçişinde terim sürekliliği yüzde ' + f.sureklilik + ' düzeyindedir. ' +
        (f.korunanTerimler ? 'Korunan terimler: ' + f.korunanTerimler + '. ' : '') +
        (f.kaybolanTerimler ? 'Listeden düşen terimler: ' + f.kaybolanTerimler + '. ' : '') +
        (f.yeniTerimler ? 'Yeni beliren terimler: ' + f.yeniTerimler + '. ' : '') +
        (f.sureklilik > 70
          ? 'Yüksek süreklilik, alanın kavramsal çekirdeğinin yerleştiğini ve dönemler arasında kırılma yaşanmadığını gösterir.'
          : 'Düşük süreklilik, dönemler arasında kavramsal bir kayma yaşandığına işaret eder; bu kayma çoğunlukla ' +
            'dışsal bir tetikleyiciyle (teknolojik değişim, salgın, politika değişikliği) birlikte görülür.'));
    });
    return out;
  }

  /* ===================== RPYS ===================== */
  function rpys(A) {
    var p = A.rpysPeaks || [];
    if (!p.length) return [];
    var ilk3 = p.slice(0, 3).map(function (x) { return x.yil; });
    return ['Kaynak yayın yılı spektroskopisi, kaynakçada beklenenin üzerinde yoğunlaşan yılları saptar. ' +
      'En yüksek sapmayı gösteren yıllar sırasıyla ' + ilk3.join(', ') + ' olmuştur; ilk sıradaki ' + p[0].yil +
      ' yılında ' + p[0].referansSayisi + ' referans bulunmakta, beş yıllık medyandan sapma ' + p[0].sapma + ' düzeyindedir. ' +
      'Bu yıllar alanın kurucu eserlerinin yayımlandığı dönemleri işaret eder ve kuramsal çerçeve kurarken ' +
      'başlangıç noktası olarak kullanılabilir. Yönteme ilişkin iki uyarı gereklidir. Birincisi, yakın yıllardaki ' +
      'yüksek değerler kurucu etki değil, güncel alanyazına yapılan olağan yoğun atıftan kaynaklanır; ' +
      'bu nedenle tepe yorumları geriye dönük yıllar için daha güvenilirdir. İkincisi, spektroskopi yalnızca ' +
      'referans listesi çözümlenebilen kayıtlar üzerinden hesaplanır, dolayısıyla sonuç derlemin tamamını değil ' +
      'referans verisi bulunan alt kümesini temsil eder.'];
  }

  /* ===================== KAYNAKÇA EŞLEŞMESİ VE ORTAK ATIF ===================== */
  function eslesme(A) {
    var out = [];
    if (A.coupling && A.coupling.length) {
      var en = A.coupling[0];
      out.push('Kaynakça eşleşmesi, iki çalışmanın aynı kaynaklara atıf vermesi üzerinden güncel araştırma cephesini ' +
        'haritalar. En güçlü çift ' + en.ortakReferans + ' ortak referans paylaşmaktadır (Salton ölçüsü ' + en.salton + '). ' +
        'Ham ortak referans sayısı uzun kaynakçalı çalışmaları kayırdığı için Salton ölçüsü ile birlikte okunmalıdır: ' +
        'yüksek ham sayı fakat düşük Salton değeri, benzerliğin gerçek bir kuramsal yakınlıktan çok kaynakça ' +
        'uzunluğundan doğduğunu gösterir. Kaynakça eşleşmesi zaman içinde sabit kalır, çünkü bir çalışmanın kaynakçası ' +
        'yayımlandıktan sonra değişmez; bu yönüyle ortak atıftan farklıdır.');
    }
    if (A.coCitation && A.coCitation.length) {
      out.push('Ortak atıf ise iki kaynağın aynı çalışmalarca birlikte anılması üzerinden alanın geçmişteki kuramsal ' +
        'temelini gösterir ve zamanla değişir, çünkü yeni çalışmalar geldikçe birlikte anılma örüntüsü yenilenir. ' +
        'İki tekniğin birbirinin yerine geçmediği, birinin araştırma cephesini diğerinin entelektüel temeli ' +
        'betimlediği vurgulanmalıdır. Aynı çalışmada gerekçe göstermeden ikisini birden kullanmak, hakem raporlarında ' +
        'yöntem tutarsızlığı olarak değerlendirilen yaygın bir hatadır.');
    }
    if (A.topReferences && A.topReferences.length) {
      var r0 = A.topReferences[0];
      out.push('Derlem içinde en çok anılan kaynak ' + (r0.baslik && r0.baslik.indexOf('çözümlenemedi') < 0
        ? '"' + r0.baslik + '"' + (r0.yil ? ' (' + r0.yil + ')' : '') : 'üstverisi çözümlenemeyen bir kayıt') +
        ' olup ' + r0.derlemIciAtif + ' çalışma tarafından anılmıştır. Bu liste, alanın ortak referans zeminini verir ' +
        've kuramsal çerçeve yazımında hangi eserlerin atlanmaması gerektiğini doğrudan gösterir. ' +
        'Üstverisi çözümlenemeyen kayıtlar, referans kimliğinin veri tabanında eşleşmemesinden kaynaklanır ve ' +
        'sayıyı değil yalnızca etiketi etkiler.');
    }
    return out;
  }

  /* ===================== BELGE TÜRÜ, DİL, ERİŞİM ===================== */
  function turDil(A) {
    var out = [];
    var t = A.docTypes || [], l = A.languages || [], oa = A.oa || [];
    if (t.length) {
      var makale = t.filter(function (x) { return x.tur === 'Makale'; })[0];
      var derleme = t.filter(function (x) { return x.tur === 'Derleme'; })[0];
      var p = 'Derlemin tür bileşiminde ' + t[0].tur + ' yüzde ' + t[0].pay + ' ile başı çekmektedir. ';
      if (derleme && derleme.pay > 0) {
        p += 'Derleme makalelerinin payı yüzde ' + derleme.pay + '\'dir. Derleme makaleleri yapısal olarak ' +
          'araştırma makalelerinden daha çok atıf aldığı için bu pay, derlemin ortalama atıf değerini doğrudan ' +
          'yukarı çeker; tür bileşimi bildirilmeden atıf ortalaması karşılaştırmalarına girilmemelidir. ';
      }
      if (makale && makale.pay < 60) {
        p += 'Makale payının yüzde ' + makale.pay + ' düzeyinde kalması, derlemde kitap bölümü ve bildiri gibi ' +
          'türlerin ağırlıklı olduğunu gösterir. Bu türlerde atıf davranışı farklı işlediği için etki ' +
          'karşılaştırmaları tür bazında ayrıştırılmalıdır. ';
      }
      out.push(p);
    }
    if (l.length || oa.length) {
      var p2 = '';
      if (l.length) {
        p2 += 'Dil dağılımında ' + l[0].dil + ' yüzde ' + l[0].pay + ' ile baskındır. ' +
          'Kullanılan veri tabanlarının İngilizce dışı yayınları eksik kapsadığı bilindiğinden, bu dağılım alanın ' +
          'gerçek dil bileşimini değil veri tabanının dil yanlılığını da yansıtır. ';
      }
      if (oa.length) {
        p2 += 'Erişim durumunda ' + oa[0].durum + ' yüzde ' + oa[0].pay + ' ile ilk sıradadır. ' +
          'Açık erişimli çalışmaların görünürlük avantajı nedeniyle daha çok atıf alma eğilimi taşıdığı, ' +
          'dolayısıyla erişim bileşiminin atıf göstergelerini etkilediği hesaba katılmalıdır.';
      }
      out.push(p2);
    }
    return out;
  }

  /* ===================== İŞBİRLİĞİ ===================== */
  function isbirligi(A) {
    var c = A.collaboration;
    if (!c) return [];
    var p = 'Derlemde ' + c.tekYazarliYayin + ' tek yazarlı, ' + c.cokYazarliYayin + ' çok yazarlı çalışma bulunmaktadır; ' +
      'işbirliği oranı yüzde ' + c.isbirligiOrani + ', işbirliği indeksi ' + c.isbirligiIndeksi + '\'dir. ' +
      'Uluslararası işbirliği oranı ise yüzde ' + c.uluslararasiIsbirligiOrani + ' düzeyindedir. ';
    if (c.uluslararasiIsbirligiOrani < 20) {
      p += 'Uluslararası işbirliğinin bu düzeyde düşük kalması, alanın büyük ölçüde ulusal bağlamlarda üretildiğini ' +
        'gösterir. Eğitim ve uygulama odaklı alanlarda bu beklenen bir örüntüdür, çünkü araştırma soruları yerel ' +
        'müfredat ve kurum yapılarına bağlıdır. ';
    } else {
      p += 'Bu düzeydeki uluslararası işbirliği, alanın sınır aşan bir araştırma gündemi ürettiğini göstermektedir. ';
    }
    p += 'En yüksek yazar sayısı ' + c.enBuyukYazarSayisi + ' olarak kaydedilmiştir; olağandışı yüksek değerler ' +
      'çoğunlukla çok merkezli çalışmalardan ya da yazar alanına düşmüş kurum ve kurul adlarından kaynaklanır ' +
      've işbirliği indeksini yukarı çeker.';
    return [p];
  }

  /* ===================== VERİ KALİTESİ ===================== */
  function kalite(A) {
    var q = A.quality;
    if (!q) return [];
    var out = [];
    var guvenli = [], sinirli = [];
    function degerlendir(ad, deger, esik) { (deger >= esik ? guvenli : sinirli).push(ad + ' (yüzde ' + deger + ')'); }
    degerlendir('yıl temelli çözümlemeler', q.yilKapsami, 90);
    degerlendir('kavramsal yapı', q.anahtarSozcukKapsami, 60);
    degerlendir('atıf yapısı çözümlemeleri', q.referansKapsami, 40);
    degerlendir('ülke ve kurum çözümlemeleri', q.ulkeKapsami, 50);
    if (q.sorguTerimiKapsami !== undefined) degerlendir('sorgu isabeti', q.sorguTerimiKapsami, 70);

    out.push('Kapsam oranları hangi çözümlemenin güvenle yürütülebileceğini belirler. ' +
      (guvenli.length ? 'Yeterli kapsama sahip olanlar: ' + guvenli.join(', ') + '. ' : '') +
      (sinirli.length ? 'Sınırlı kapsama sahip olanlar: ' + sinirli.join(', ') + '. ' : '') +
      'Kapsamı düşük alanlarda üretilen tablolar yanlış değil fakat eksiktir: derlemin tamamını değil, ' +
      'ilgili alanı taşıyan alt kümesini betimlerler. Bu ayrımın bulgu bölümünde açıkça belirtilmesi, ' +
      'hakem sürecinde en sık sorulan soruya önceden yanıt üretir.');

    if (q.sorguTerimiKapsami !== undefined) {
      out.push('Sorgu isabeti ayrıca ölçülmüştür: kayıtların yüzde ' + q.sorguTerimiKapsami + '\'inde sorgu terimleri ' +
        'başlık, öz ya da anahtar sözcük alanında geçmektedir. ' +
        (q.sorguTerimiKapsami < 70
          ? 'Bu oranın düşüklüğü, kalan kayıtların eşleşmeyi dizi adı, yayınevi ya da kaynakça üstverisi üzerinden yapmış ' +
            'olabileceğini gösterir. Böyle kayıtlar konu bakımından derleme ait değildir fakat atıf sayıları yüksek ' +
            'olabildiği için en çok atıf alanlar listesini ve dolayısıyla alan yorumunu bozarlar. Sorgunun alan seçimi ' +
            'daraltılmadan bu derlem üzerinden içerik iddiası kurulmamalıdır.'
          : 'Bu düzey, derlemin konu bakımından tutarlı olduğunu ve sorgunun hedefini isabetle bulduğunu gösterir.'));
    }
    if (q.yazarAnahtarSozcuguKapsami !== undefined) {
      out.push('Anahtar sözcük verisinin kaynağı ayrıca izlenmiştir: yazar anahtar sözcüğü kapsamı yüzde ' +
        q.yazarAnahtarSozcuguKapsami + ', toplam anahtar sözcük kapsamı ise yüzde ' + q.anahtarSozcukKapsami + '\'dir. ' +
        'Aradaki fark veri tabanının otomatik türettiği terimlerden gelir. Bu terimler kapsamı yükseltir ' +
        'fakat yazarın kavramsal tercihini değil, veri tabanının sınıflandırma şemasını yansıtır. ' +
        'Kavramsal yapı bulgusu bu ikisi ayrıştırılmadan raporlanmamalıdır.');
    }
    return out;
  }

  /* ===================== DERLEM SAĞLIĞI ===================== */
  function saglik(A) {
    var h = A.health || [];
    if (!h.length) return [];
    var kritik = h.filter(function (x) { return x.duzey === 'Kritik'; });
    var uyari = h.filter(function (x) { return x.duzey === 'Uyarı'; });
    var out = [];
    out.push('Derlem sağlığı denetimi ' + h.length + ' ' + pl(h.length, 'madde', 'madde') + ' üretmiştir: ' +
      kritik.length + ' kritik, ' + uyari.length + ' uyarı düzeyinde. ' +
      (kritik.length
        ? 'Kritik maddeler giderilmeden derlem yayımlanabilir nitelikte değildir, çünkü yöntem künyesinde bildirilen ' +
        'sınırlamalar ile derlemin gerçek içeriği örtüşmemektedir. '
        : 'Kritik düzeyde sorun saptanmamıştır. ') +
      'Uyarı düzeyindeki maddeler derlemi geçersiz kılmaz fakat yorumun sınırlarını belirler ve ' +
      'sınırlılıklar bölümünde açıkça bildirilmelidir.');
    return out;
  }

  BT.interpret = {
    ozet: ozet, yillik: yillik, yazar: yazar, dergi: dergi, ulke: ulke, kurum: kurum,
    anahtar: anahtar, egilim: egilim, kume: kume, lotka: lotka, bradford: bradford,
    rpys: rpys, eslesme: eslesme, turDil: turDil, isbirligi: isbirligi, kalite: kalite, saglik: saglik,
    yogunlasma: yogunlasma, yerelAtif: yerelAtif, gecis: gecis
  };
})(typeof self !== 'undefined' ? self : globalThis);
