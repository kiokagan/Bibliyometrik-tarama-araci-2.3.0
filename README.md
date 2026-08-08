# Bibliyometrik Tarama Aracı 2.3.0

Chrome eklentisi olarak çalışan, açık erişimli veri tabanları ile kurum ağı üzerinden Web of Science ve Scopus taraması yapabilen, topladığı veriyi bibliyometrik olarak çözümleyen ve Word, Excel ile yapay zekâ uyumlu biçimlerde dışa aktaran bir araçtır.

---

## 1. Kurulum

1. Klasörü bilgisayarınızda kalıcı bir yere çıkarın (örneğin `Belgeler\bibliyometrik-tarama-araci`). Klasörü sonradan silerseniz eklenti çalışmaz.
2. Chrome adres çubuğuna `chrome://extensions` yazın.
3. Sağ üstteki **Geliştirici modu** anahtarını açın.
4. **Paketlenmemiş öğe yükle** düğmesine basın ve çıkardığınız klasörü seçin (içinde `manifest.json` bulunan klasör).
5. Araç çubuğunda beliren mavi simgeye tıklayın. Araç yeni bir sekmede açılır.

Edge ve Brave gibi Chromium tabanlı tarayıcılarda da aynı adımlarla çalışır.

---

## 2. Anahtarlar

Ayarlar sekmesine girilen anahtarlar yalnızca tarayıcınızın yerel deposunda tutulur ve hiçbir üçüncü tarafa gönderilmez. İstekler doğrudan ilgili veri tabanının sunucusuna gider.

| Kaynak | Anahtar | Nereden alınır | Durum |
|---|---|---|---|
| OpenAlex | API anahtarı | openalex.org/settings/api | Zorunlu (ücretsiz) |
| Crossref | yok | - | Anahtarsız çalışır |
| Europe PMC | yok | - | Anahtarsız çalışır |
| Semantic Scholar | önerilir | semanticscholar.org/product/api#api-key-form | Anahtarsız kullanımda ortak havuz paylaşılır ve 429 hatası sıktır |
| Web of Science | Clarivate anahtarı | developer.clarivate.com | Kurum aboneliği gerekir |
| Scopus | Elsevier anahtarı | dev.elsevier.com | Kurum ağından alınmalıdır |

OpenAlex Şubat 2026'dan bu yana anahtar istemektedir. Anahtar birkaç dakikada ücretsiz alınır ve günlük ücretsiz kotayla gelir.

İletişim e-postası alanını doldurmanız önerilir. OpenAlex ve Crossref bu bilgiyi gören istekleri öncelikli havuzda işler, böylece tarama hızlanır.

---

## 3. Kurum ağında Web of Science ve Scopus

Üç ayrı yol vardır. Hangisinin kullanılacağı aboneliğinize bağlıdır.

**Birinci yol: API anahtarı.** En temiz yoldur. Ayarlar sekmesine anahtarı girin, Tarama sekmesinde ilgili kaynağı işaretleyin. WoS için Starter sürümü temel üstveri, Expanded sürümü ise adres ve kaynakça bilgisiyle birlikte tam kayıt döndürür. Scopus'ta COMPLETE görünümü yazar ve kurum ayrıntısı verir fakat sayfa başına 25 kayıtla sınırlıdır.

**İkinci yol: sayfa üzerinden veri çıkarımı.** Kurum ağından Web of Science ya da Scopus arayüzüne girip sonuç listesini açın. Aracın Tarama sekmesindeki **Açık WoS/Scopus sayfasından veri çıkar** düğmesine basın. Araç açık sekmedeki sonuç kayıtlarını okur. Bu işlem sistematik derleme yönteminde "veri çıkarımı" (data extraction) olarak adlandırılır ve PRISMA akış şemasında kayıt tanımlama aşamasının parçasıdır. Bu yol anahtar gerektirmez fakat sitenin arayüzü değiştiğinde seçicilerin güncellenmesi gerekebilir ve yalnızca ekranda görünen sayfayı alır.

**Üçüncü yol: dışa aktarım dosyası.** En dayanıklı yoldur. Web of Science'ta sonuçları **Export → Plain text** ya da **Excel** biçiminde, Scopus'ta **Export → CSV** ya da **RIS** biçiminde indirin. Aracın **Dosya içe aktar** düğmesiyle dosyayı yükleyin. Araç biçimi kendisi tanır. WoS düz metin biçimi kaynakça listesini de taşıdığı için ortak atıf ve RPYS çözümlemelerini mümkün kılar.

Desteklenen içe aktarma biçimleri: WoS düz metin (FN/VR ... ER/EF), RIS, BibTeX, WoS ve Scopus CSV dosyaları.

---

## 4. Kullanım akışı

### 4.1 Terimler

Bir ile on arası satır kullanabilirsiniz. Her satırda üç seçim yapılır.

- **Alan**: başlık ile öz ve anahtar sözcük (varsayılan), yalnızca başlık, yalnızca öz, yalnızca yazar anahtar sözcüğü, tüm alanlar, yazar, dergi, kurum, ülke, DOI. Varsayılan alan her veri tabanında aynı kapsama karşılık gelir: OpenAlex'te `title_and_abstract.search`, Web of Science'ta `TS=`, Scopus'ta `TITLE-ABS-KEY()`, Europe PMC'de varsayılan alan. "Yalnızca yazar anahtar sözcüğü" seçeneği ise sırasıyla `AK=`, `KEY()` ve `KW:` alanlarını hedefler ve çok daha dar bir küme döndürür. Konu taramasında varsayılan alan kullanılmalıdır. "Tüm alanlar" seçeneği dizi adı, yayınevi ve kaynakça üstverisi üzerinden de eşleşme yapar; bu, konu dışı fakat yüksek atıflı kayıtların derleme girmesine ve en çok atıf alanlar listesinin bozulmasına yol açar. Araç bu seçenek kullanıldığında uyarı verir.
- **İşleç**: AND satırları zorunlu koşuldur. OR satırları kendi aralarında gruplanıp bütün sorguya AND ile bağlanır. NOT satırları dışlama üretir.
- **Tam ifade**: işaretlenirse terim tırnak içine alınır ve ifade olarak aranır.

Araç sorguyu çalıştırmadan önce üç tasarım hatasını denetler ve uyarır: bir terimin başka bir terimi zaten içermesi (örneğin "eleştirel düşünme" ile "eleştirel düşünme becerisi" terimlerinin AND ile bağlanması sonucu daraltmaz, yalnızca dar olanı arar), tüm alanlarda arama yapılması ve yıl aralığının verilmemesi. Bu uyarılar taramayı engellemez fakat günlüğe yazılır.

**Sorguyu önizle** düğmesi, terimlerinizin her veri tabanının kendi diline nasıl çevrildiğini gösterir. Bu metin yöntem bölümünde aynen bildirilebilir.

### 4.2 Kapsam

Başlangıç ve bitiş yılı, kaynak başına en çok kayıt, sayfa boyutu, sıralama ölçütü, en az atıf eşiği, ülke süzgeci, yalnızca açık erişim seçeneği, belge türü ve dil seçimleri buradadır. Boş bırakılan alan sınırlama uygulanmadığı anlamına gelir.

Belge türü seçimleri her veri tabanının kendi koduna otomatik çevrilir. Makale WoS'ta Article, Scopus'ta ar, Crossref'te journal-article olur.

### 4.2b OpenAlex ile tamamlama (zenginleştirme)

Bu, aracın veri kalitesini belirleyen tek en önemli özelliktir ve varsayılan olarak açıktır.

Crossref, Semantic Scholar ve Europe PMC kayıtlarında adres, ülke, kaynakça ve ORCID alanları çoğunlukla boştur. Gerçek bir koşumda ölçülen kapsam şöyleydi: Crossref kayıtlarının yalnızca yüzde 5'inde ülke bilgisi, yüzde 28'inde kurum bilgisi vardı. Aynı kayıtlar OpenAlex'te yüzde 87 oranında adres ve ülke, yüzde 85 oranında kaynakça taşımaktadır.

Tarama bittikten sonra araç, derlemdeki her kaydı DOI üzerinden elliişerlik gruplar hâlinde OpenAlex'e sorar ve yalnızca boş olan alanları doldurur. Var olan değerler ezilmez. Tek istisna yazar listesidir: kaynak yalnızca baş harf verdiyse ("Wang Y") ve OpenAlex tam ad taşıyorsa liste değiştirilir, adres bilgisi eski listeden taşınır. Bu kural olmadan Europe PMC kayıtları adres taşıdığı için korunur ve yazar çözünürlüğü bozulur. Doldurulan alanlar: yazar tam adları ve ORCID, kurum ve ülke, kaynakça listesi, öz, anahtar ifade, dil, açık erişim durumu, fon bilgisi.

Sentetik fakat gerçek kapsam oranlarıyla kurulmuş bir sınamada zenginleştirme, yeterlilik puanını 53'ten 96'ya çıkarmıştır. Ülke kapsamı yüzde 95, kurum kapsamı yüzde 96, kaynakça kapsamı yüzde 90, baş harfli yazar girdisi yüzde 0 düzeyine inmiştir.

### 4.3 Gelişmiş seçenekler

- **Tekilleştirme**: DOI ve normalize edilmiş başlık üzerinden kaynaklar arası mükerrer kayıtları birleştirir. Birleştirmede daha zengin alan tutulur.
- **Sıkı doğrulama**: başlığı ya da yılı olmayan kayıtları eler.
- **RPYS için referans yıllarını çöz**: kaynakçadaki çalışmaların yayın yıllarını OpenAlex üzerinden toplu istekle çözer. Ek süre ister fakat kaynak yayın yılı spektroskopisini mümkün kılar.
- **Ön ve arka madde kayıtlarını ele**: dizin, içindekiler, künye, kaynakça sayfası gibi kitap ön ve arka maddesi kayıtlarını eler. Bu kayıtlar özellikle Crossref taramalarında çıkar ve dergi, yazar ile anahtar sözcük tablolarını bozar.
- **Disiplin ve alan etiketlerini kavramsal yapıdan çıkar**: iki kural birlikte çalışır. Birincisi bilinen disiplin adlarını (psychology, medicine, computer science) eler. İkincisi belirsizlik gidericiyle biten kavram etiketlerini eler: "process (computing)", "order (exchange)", "inclusion (mineral)". Bunlar tema değil sınıflandırma adıdır ve ortak kelime ağını tema haritası olmaktan çıkarır. Kapatılabilir.
- **Veri tabanı türetimli terimleri anahtar sözcüklere kat**: OpenAlex anahtar ifadeleri ve Keywords Plus gibi otomatik üretilmiş terimleri katar. Kapsamı artırır fakat bu terimler çoğunlukla disiplin etiketidir (psychology, medicine, computer science) ve ortak kelime haritasını tema haritası olmaktan çıkarıp alan haritasına çevirebilir. Kavramsal yapı analizini yazar anahtar sözcükleri üzerinden kurmak istiyorsanız kapatın.
- **Konuları anahtar sözcüklere kat**: yazar anahtar sözcüğü az olan derlemlerde kavramsal yapı analizini güçlendirir.
- **Ağ eşikleri**: ortak kelime ve ortak yazarlık ağlarında en az sıklık ile en çok düğüm sayısını belirler. Eşiği yükseltmek haritayı sadeleştirir.

### 4.4 Tarama

**Taramayı başlat** düğmesi seçili kaynakları sırayla tarar. Her kaynağın ilerlemesi ayrı satırda gösterilir. **Durdur** düğmesi tarama zincirini keser ve o ana kadar toplanan kayıtlar korunur.

Tarama bittiğinde süzgeçler uygulanır, tekilleştirme yapılır ve analiz otomatik hesaplanır.

---

## 4c. Bibliyometrik yeterlilik puanı

Her analizde otomatik hesaplanır. Derlemin, bibliyometrik yöntem alanyazınının gerektirdiği veri koşullarını ne ölçüde karşıladığını dokuz boyutta puanlar ve ağırlıklı toplam üretir.

| Boyut | Ağırlık | Ölçüt |
|---|---|---|
| Derlem tanımı ve yeniden üretilebilirlik | 15 | sorgu metni, tarih, yıl aralığı, tekilleştirme, sorgu isabeti %85 üstü, üst sınıra takılan kaynak yok |
| Yazar verisi ve ad çözünürlüğü | 15 | baş harfli girdi %8 altında, ORCID taşıyan kayıt %40 üstünde |
| Kavramsal yapı verisi | 18 | tema düzeyi terim kapsamı %70 üstünde, ağ en az üç küme üretiyor |
| Kurum ve ülke verisi | 12 | kapsam %75 üstünde, kayıt başına farklı kurum 0,35 altında |
| Atıf yapısı ve tarihsel kökler | 12 | kaynakça kapsamı %60, referans yılı çözülen %50 üstünde |
| Temel künye bütünlüğü | 10 | yıl %98, DOI %90, tür bildirimi %97 |
| Atıf ve etki verisi | 10 | atıf almış kayıt %60 üstünde |
| Derlem sağlığı | 10 | kritik bulgu yok |
| Zaman derinliği | 8 | en az yedi yıllık pencere, beş tamamlanmış yıl |

Puanın yanında iki tablo daha üretilir. Birincisi analiz bazında yapılabilirlik: dokuz standart analizin her biri için "Yapılabilir", "Sınırlı, bildirilerek" ya da "Yapılmamalı" kararı verilir. İkincisi eksikleri kapatma reçetesi: her adımın toplam puana katkısı hesaplanır ve en yüksek kazançtan başlayarak sıralanır.

Doksan beş ve üzeri puan, derlemin bütün standart analizler için yeterli olduğunu gösterir.

## 4d. Adres çözümleme ve ad normalleştirme

Europe PMC ve Crossref kurum bilgisini tam adres dizesi olarak döndürür: "Department of Computer Science, Applied College at Mahayil, King Khalid University, Abha, Saudi Arabia." Bu dize olduğu gibi kurum adı sayılırsa her kayıt ayrı bir kurum üretir; gerçek bir koşumda 23.564 kayıt 29.788 farklı kurum adı vermiştir.

Araç adres dizesini üç katmanlı bir kuralla çözümler. Birinci katman üniversite ve eşdeğerlerini arar, ikinci katman bağımsız enstitü ve hastaneleri, üçüncü katman ise başka aday bulunamadığında alt birimleri kullanır. Böylece yukarıdaki dizeden "Applied College at Mahayil" değil "King Khalid University" seçilir. Aynı dizeden ülke kodu da çıkarılır; ABD eyalet adları ülke olarak tanınır.

Ülke değerleri bütün kaynaklarda ISO2 koduna indirgenir. OpenAlex "TR", Scopus "Turkey", içe aktarma "TURKEY" döndürür; bu üçü tek satırda birleşmezse ülke tablosu bölünür.

Analiz aşamasında ikinci bir güvenlik ağı çalışır: eski oturumlardan ya da içe aktarmadan gelen ham adres dizeleri de kuruma indirgenir, ardından kurum adları normalleştirilerek (Univ. → University, Universitas → University gibi) gruplanır ve en sık kullanılan yazım etiket olarak seçilir. Aynı koşumda bu iki adım kurum sayısını 29.788'den 14.388'e, kayıt başına farklı kurum oranını 1,26'dan 0,61'e indirmiştir.

## 5. Analiz kapsamı

**Performans analizi**: yıllık üretim ve birikimli eğri, yıllık büyüme oranı, toplam ve ortalama atıf, h ve g indeksleri, atıfsız yayın oranı, en üretken yazarlar (yazar düzeyi h ve g ile), dergiler, kurumlar, ülkeler, yayınevleri, fon kaynakları, belge türü ve dil dağılımı, açık erişim durumu, en çok atıf alan yayınlar ve yıllık atıf ortalamaları.

**İşbirliği**: tek ve çok yazarlı yayın sayıları, işbirliği indeksi, uluslararası işbirliği oranı, ülke düzeyinde SCP ve MCP ayrımı.

**Bibliyometrik yasalar**: Lotka dağılımı (log-log en küçük kareler ile üs, C sabiti ve R² değeri, ters kare beklentisiyle karşılaştırma), Bradford üç bölge çözümlemesi ve bölgeler arası çoğaltıcı, Price seçkin kadro yasası (karekök yasası), Zipf terim sıra-sıklık üssü, Pareto yoğunlaşması ve üç düzeyde Gini katsayısı (yazar, dergi, atıf), ilk %1 ve %10 atıf eşikleri.

**Yerel atıf (LCS)**: bir çalışmanın derlemin kendi içinden aldığı atıf. Genel atıf bilim dünyasındaki görünürlüğü, yerel atıf ise alan içindeki merkeziliği ölçer; alanyazın taramasında ikincisi daha belirleyicidir.

**Kesirli sayım**: ülke ve kurum tablolarında tam sayımın yanında kesirli sayım da verilir. Çok ülkeli bir yayın her ülkeye 1 değil 1/k katkı yapar.

**PRISMA 2020 akış muhasebesi**: tanımlanan kayıt, kaynak bazında dağılım, mükerrer olarak birleştirilen, her eleme ölçütünün ayrı ayrı elediği sayı ve dahil edilen kayıt. Yöntem bölümüne doğrudan aktarılabilir.

**Bilim haritalama**: ortak kelime, ortak yazarlık, ülke işbirliği ve isteğe bağlı kurum ağları. Bağ ağırlıkları birliktelik gücü (association strength) ile normalleştirilir, düğüm başına en güçlü k bağ korunarak omurga ağ çıkarılır, ardından etiket yayılımı algoritmasıyla kümelenir. Bu üç adım olmadan yoğun ağlar tek kümeye çöker. Callon merkezilik ve yoğunluk ölçüleri, stratejik diyagram çeyrekleri (motor tema, niş tema, temel ve enine tema, yeni doğan ya da kaybolan tema).

**Kaynak çözümleme**: kaynakça girdileri iki biçimde gelir, OpenAlex çalışma kimliği ve Crossref kaynakçasından gelen DOI. İkisi de çözümlenir; yalnızca biri çözümlenirse en çok anılan kaynaklar tablosu üstverisi eksik satırlarla dolar.

**Zaman boyutu**: eşit yayın hacmine göre bölünmüş dönemlerle tematik eğilim tablosu, dönemler arası tematik geçiş matrisi (süreklilik oranı, korunan, kaybolan ve yeni beliren terimler) (eşit yıl sayısına göre bölme, üretimin son yıllarda yoğunlaştığı alanlarda karşılaştırılamaz dönemler ürettiği için kullanılmaz), kaynak yayın yılı spektroskopisi (RPYS) ve beş yıllık medyan sapmasına göre tepe yılları.

**Atıf yapısı**: kaynakça eşleşmesi (ortak referans sayısı ve Salton ölçüsü), ortak atıf çiftleri, derlem içinde en çok atıf alan referanslar.

**Derlem sağlığı denetimi**: her analizde otomatik çalışır ve derlemi bozan örüntüleri kritik, uyarı ya da bilgi düzeyinde raporlar. Denetlenen durumlar: yıl süzgecinin dışında kalan kayıtlar; tek bir kanalın derleme aşırı kayıt vermesi (kanalın tür bileşimine bakılarak kitap mı süreli yayın mı olduğu ayırt edilir); depo ve toplayıcı adlarının (SSRN, Zenodo, PsycEXTRA, DOAJ, arXiv) dergi sıralamasına girmesi; bir adın derlemin yüzde birinden fazlasını imzalaması ya da yirmi üzeri yayınla hiç atıf almamış olması; kitap bölümü payının yüksekliği; belge türü bildirilmemiş kayıt oranı; sorgu terimlerinin kayıt metinlerinde geçme oranı; yazar anahtar sözcüğü kapsamının düşüklüğü; referans ve ülke kapsamının yetersizliği; kurumsal ad ile dergi adının yazar alanına düşmesi; ortak kelime ağının tek kümeye inmesi.

**Sorgu isabeti denetimi**: sorgu terimlerinin kayıtların başlık, öz ve anahtar sözcük alanlarında geçme oranı hesaplanır. Oran yüzde yetmişin altındaysa uyarı, ellinin altındaysa kritik bulgu üretilir. Tüm alanlarda arama yapıldığında dizi adı, yayınevi ya da kaynakça üstverisi üzerinden eşleşen konu dışı kayıtlar derleme girer; bu kayıtların atıf sayıları yüksek olabildiği için en çok atıf alanlar listesini ve alan yorumunu bozarlar. Bu gösterge o gürültüyü sayısal olarak ölçer. Bu tablo raporun ikinci bölümünde yer alır.

**Veri kalitesi**: öz, anahtar sözcük, referans, DOI, kurum, ülke ve yıl alanlarının kapsam oranları. Bu tablo hangi analizin güvenle yorumlanabileceğini gösterir.

---

## 5a. Tablo ve şekil altı yorumlar

Rapordaki yorum paragrafları sabit metin değildir, analiz çıktısındaki gerçek değerlerden türetilir. Örneğin ortalama atıfın ortancaya oranı ikinin üzerindeyse dağılımın çarpıklığı ve bunun etki karşılaştırmalarına etkisi anlatılır, altındaysa dağılımın dengeli olduğu belirtilir. Lotka üs değeri 2,4'ün üzerindeyse üretimin klasik beklentiden daha dağınık olduğu, 1,7'nin altındaysa yoğunlaştığı yorumu kurulur. Bradford bölgelerindeki çoğaltıcılar hesaplanıp klasik 1 : n : n² örüntüsüyle karşılaştırılır. Ortak kelime ağı tek kümeye indiyse küme tablosunun bulgu olarak raporlanmaması gerektiği açıkça yazılır.

Her yorum üç katman taşır: sayısal okuma, bu okumanın yöntemsel anlamı ve yorumu tehdit eden sınırlılık. Ortalama paragraf uzunluğu beş yüz karakter dolayındadır ve paragraflar makale metnine doğrudan uyarlanabilecek biçimde yazılmıştır.

## 5b. Şekiller

Analiz hesaplandığında on beşe kadar şekil kendiliğinden üretilir ve Analiz sekmesinde ilgili tablonun yanında gösterilir.

1. Yıllık bilimsel üretim ve atıf birikimi (iki eksenli çizgi ve alan)
2. En üretken yazarlar (yayın, atıf ve yerel h ile)
3. En üretken dergiler
4. Ülkelere göre üretim ve çok ülkeli yayın oranı
5. En üretken kurumlar
6. En sık anahtar sözcükler
7. Lotka yasası uyumu (log-log ölçek, gözlenen uyum doğrusu ile ters kare beklentisi birlikte)
8. Bradford birikimli dağılımı (üç bölge sınırı işaretli)
9. Stratejik diyagram (Callon merkezilik ve yoğunluk, dört çeyrek)
10. Ortak kelime ağı (kuvvet yerleşimli, kümeler renkli)
11. Ortak yazarlık ağı
12. Ülke işbirliği ağı
13. Kaynak yayın yılı spektroskopisi (tepe yılları etiketli)
14. Belge türü dağılımı
15. Açık erişim durumu

Ağ haritaları kendi kuvvet yerleşimi algoritmasıyla çizilir ve aynı veriyle her çalıştırmada aynı görüntüyü verir, yani şekiller yeniden üretilebilirdir.

Her şeklin altındaki düğmelerden tek tek SVG ya da PNG olarak indirilebilir. Çıktı sekmesinden bütün şekiller tek pakette alınabilir. PNG çözünürlük çarpanı iki, üç ya da dört olarak seçilir; dört çarpanı yaklaşık 300 dpi verir ve dergilerin şekil çözünürlüğü ölçütünü karşılar.

Word raporunda "Şekilleri rapora göm" seçeneği işaretliyse bütün şekiller ilgili bölümlerine, şekil numarası, başlık ve yorum paragrafıyla birlikte yerleştirilir. Tarayıcı bir şekli görsele çeviremezse o şekil atlanır, rapor tablo ve yorumlarıyla eksiksiz üretilmeye devam eder.

Küme sayısı üçten azken stratejik diyagram uyarı satırı gösterir. Bu durumda ağ eşiklerini düşürüp yeniden hesaplamak gerekir.

---

## 6. Çıktılar

| Biçim | İçerik | Kullanım |
|---|---|---|
| Word (.docx) | On bölüm: yöntem künyesi, derlem sağlığı, özet göstergeler, zaman içindeki gelişim, performans, yasalar, kavramsal yapı, atıf yapısı, tür ve dil bileşimi, veri kalitesi ile sınırlılıklar. Bütün tablo ve şekiller numaralı, her birinin altında veriden türetilmiş yorum paragrafları bulunur. | Makale taslağına doğrudan aktarılır |
| Excel (.xlsx) | Otuzdan fazla sayfa: ham kayıtlar, bütün analiz tabloları, ağ düğüm ve kenar listeleri, küme tabloları, hata günlüğü | İkincil çözümleme ve denetim |
| JSON | Bütün analiz sonuçları ve kayıtlar tek yapıda | Dil modeline girdi, kendi betiğinizle işleme |
| JSONL | Satır başına bir kayıt | Büyük veri işleme hattı |
| Markdown | Sayısal özet tabloları ve sınırlılık uyarıları | Dil modeline yapıştırmak için |
| WoS düz metin | FN/VR başlıklı standart biçim | bibliometrix ve VOSviewer içine doğrudan yüklenir |
| RIS, BibTeX | Standart kaynak biçimleri | Zotero, Mendeley, EndNote |
| CSV | Yirmi altı sütunlu tam kayıt tablosu | Genel amaçlı |
| VOSviewer harita ve ağ | map ve network dosyaları | VOSviewer içinde "Create a map based on network data" |
| SVG paketi (.zip) | Bütün şekiller vektör biçiminde | Illustrator ya da Inkscape ile düzenleme |
| PNG paketi (.zip) | Bütün şekiller seçilen çözünürlükte | Dergi yükleme sistemleri |
| Oturum yedeği | Kayıtlar ve yöntem künyesi | Sonradan geri yüklemek için |

Yapay zekâ paketindeki Markdown dosyası bir dil modeline verildiğinde sayıları değiştirmeden kullanması için uyarı içerir. Bu dosya, üretilen metinlerde sayı uydurma riskini azaltır.

---

## 7. Yöntem bölümünde bildirilecekler

Word ve Excel çıktılarının ilk tablosu yöntem künyesidir. Şu alanları taşır ve makalenin yöntem bölümüne aynen aktarılabilir: veri kaynakları, terimler ve alan seçimleri, her veri tabanı için kurulan sorgu metni, yıl aralığı, belge türü ve dil sınırlamaları, atıf eşiği, açık erişim ve ülke süzgeçleri, kaynak başına üst sınır, sıralama ölçütü, tekilleştirme yöntemi, ağ eşikleri, kümeleme algoritması, araç sürümü, çalıştırma tarihi ve toplam kayıt sayısı.

Bibliyometrik çalışmalarda sorgu metni ve çalıştırma tarihi bildirilmediğinde araştırma yeniden üretilemez. Veri tabanları sürekli güncellendiği için aynı sorgu bir hafta sonra farklı sonuç verir.

---

## 8. Sınırlılıklar

- Kullanılan veri tabanları fen bilimleri, mühendislik ve biyomedikal alan lehine yapısal olarak yanlıdır. İngilizce dışı yayınlar ile kitap ağırlıklı beşeri bilim üretimi eksik temsil edilir. Coğrafya ve tarih gibi alanlarda bu durum yorumda açıkça belirtilmelidir.
- Yazar tekilleştirmesi soyad ile ilk adın tamamı üzerinden yapılır. "Ayşe Yılmaz" ile "Yılmaz, Ayşe" aynı anahtara iner; "Yingchuan Wang" ile "Yiming Wang" ise ayrı tutulur. Kaynağın yalnızca baş harf verdiği yazımlar ("Wang Y") ancak tek bir tam ad adayı varsa ona bağlanır, birden çok aday varsa belirsizlik korunur. ORCID bulunan kayıtlarda ORCID önceliklidir. Parçacıklı soyadlar ("van der Hoeven") ve sondaki baş harf öbekleri ("Aldhowayan AM") doğru çözümlenir.
- Baş harfle verilen yazar girdileri yazar tablosunda "Adı Belirsiz" sütunuyla işaretlenir. Bu girdilerin oranı yüksekse ya da ilk on sıranın çoğu bu türdense araç kritik uyarı verir: böyle bir derlemde yazar sıralaması kişi düzeyinde yorumlanamaz, çünkü tek bir soyad ve baş harf birleşimi onlarca kişiye karşılık gelebilir.
- Yayınevi, üniversite ve merkez gibi kurumsal adlar bazı veri tabanlarında yazar alanına düşer. Araç bunları ayıklar ve sayısını veri kalitesi tablosunda bildirir. Ayıklanan sayı yüksekse kaynak seçiminizi gözden geçirin.
- Anahtar sözcükler iki ayrı sütunda tutulur: yazarın kendi verdiği terimler ile veri tabanının türettiği terimler. İkinci küme disiplin etiketi ağırlıklıdır ve kavramsal yapı yorumunda ayrı değerlendirilmelidir.
- Atıf sayıları onay anlamına gelmez. Eleştiri amaçlı atıflar da sayıya girer.
- Son iki yılın atıf değerleri yapısal olarak eksiktir. Etki sıralamalarında bu yıllar ayrı değerlendirilmelidir.
- Ağ kümeleri kullanılan algoritmaya ve eşik değerlerine bağlıdır. Tek bir doğru harita yoktur, bu yüzden eşikler yöntem bölümünde bildirilmelidir.
- Sayfa üzerinden veri çıkarımı, site arayüzü değiştiğinde bozulabilir. Kritik çalışmalarda dışa aktarım dosyası içe aktarma yolu tercih edilmelidir.

---

## 9. Sorun giderme

**Tarama başlamıyor.** Günlük sekmesine bakın. En sık nedenler: OpenAlex anahtarının girilmemiş olması, hiç kaynak seçilmemesi, yalnızca NOT satırı girilmesi.

**OpenAlex 401 ya da 403 döndürüyor.** Anahtar eksik ya da hatalı. Ayarlar sekmesinden anahtarı yeniden girin ve kaynak satırındaki test düğmesiyle sınayın.

**OpenAlex sonuç sayısı beklenenden çok yüksek.** 1.4.0 öncesinde aynı alana düşen birden çok AND terimi ayrı süzgeç anahtarları olarak gönderiliyordu ve OpenAlex bunlardan yalnızca birini uyguluyordu; ikinci terim sessizce düşüyor, sorgu tek terimlik bir aramaya dönüşüyordu. Artık aynı alandaki terimler tek süzgeç değerinde boolean AND ile birleştirilir ve kesişim ayrıca istemci tarafında da zorlanır. Eski sürümle alınmış derlemlerde iki terimli AND sorgularının sonuç sayısı gerçekte olması gerekenden büyüktür.

**OpenAlex 400 döndürüyor.** İki nedeni olabilir. Birincisi sorgu alanlarından birinin desteklenmemesidir; dergi alanı OpenAlex tarafında istemci süzgeciyle uygulanır, bu normaldir. İkincisi OpenAlex'in kayıt şemasını değiştirmiş olmasıdır. Araç bu ikinci durumu kendisi çözer: alan listesi reddedilirse isteği alan listesi olmadan yeniden gönderir, günlüğe uyarı düşer ve tarama tam kayıt biçiminde sürer. Bu nedenle 400 hatası taramayı durdurmaz.

**Crossref 400 validation-failure döndürüyor.** Crossref'in alan seçim listesi dardır ve listede bulunmayan tek bir ad bütün isteği reddettirir. Araç bu nedenle Crossref'ten tam kayıt ister, alan seçimi göndermez. Bu hatayı yine de görüyorsanız sorgu terimlerinizde Crossref'in kabul etmediği bir karakter olabilir; Sorgu önizleme çıktısını günlükle birlikte kontrol edin.

**WoS ya da Scopus boş dönüyor.** Anahtarın kurum aboneliğini kapsadığını doğrulayın. Scopus'ta COMPLETE görünümü kurum belirteci ister. Sorgu önizlemesindeki metni ilgili sitenin kendi arama kutusunda deneyerek sorgunun doğruluğunu sınayabilirsiniz.

**429 hatası alıyorum.** Hız sınırına takıldınız. Araç kendiliğinden üstel gecikmeyle yeniden dener; 429 için bekleme süresi diğer hatalardan daha uzun tutulur. Kaynak listesinde nokta kırmızı değil sarı görünüyorsa kaynak erişilebilir durumdadır, yalnızca o an meşguldür.

Semantic Scholar'da bu hata anahtarsız kullanımda olağandır. Anahtarsız istekler bütün anonim kullanıcıların paylaştığı tek havuzdan geçer ve yoğun saatlerde ilk istekte bile 429 dönebilir. Araç bu durumda istekler arasını beş saniyeye çıkarır. Kalıcı çözüm ücretsiz anahtar almaktır; anahtar size saniyede bir istekten oluşan kendinize ait kota verir. Alternatif olarak bu kaynağın işaretini kaldırıp OpenAlex ve Crossref ile devam edebilirsiniz, kapsam kaybı sosyal ve beşeri bilimlerde önemsizdir.

**Sayfadan veri çıkarımı kayıt bulamıyor.** Sonuç listesi sayfasında olduğunuzdan emin olun. Bulamazsa araç genel çözümleyiciye düşer ve günlükte bunu bildirir. Sonuç alınamıyorsa dışa aktarım dosyası yolunu kullanın.

**Şekiller Word raporunda görünmüyor.** Çıktı sekmesindeki "Şekilleri rapora göm" seçeneğinin işaretli olduğundan emin olun. Şekil sayısı çoksa rapor birkaç saniye geç iner, düğme bu sırada ilerlemeyi gösterir. Tarayıcı çevirmeyi başaramazsa Günlük sekmesinde hangi şeklin atlandığı yazar.

**Ortak kelime ağı tek kümeye indi.** Araç bu durumda analiz sekmesinde kırmızı uyarı gösterir. Nedeni genellikle disiplin düzeyi terimlerin anahtar sözcük sayılmasıdır: bu terimler her kayıtta geçtiği için ağ tamamen bağlı hâle gelir ve kümelenme anlamını yitirir. Gelişmiş seçeneklerde "Veri tabanı türetimli terimleri anahtar sözcüklere kat" kutusunu kapatın ya da en az sıklık eşiğini yükseltin.

**Stratejik diyagram boş ya da uyarı veriyor.** Ortak kelime ağı yeterli küme üretmemiştir. Gelişmiş seçeneklerde ortak kelime en az sıklık değerini düşürün, en çok düğüm değerini yükseltin ve Analiz sekmesinden yeniden hesaplayın.

**Excel dosyası çok büyük.** Kayıt sayısı yüksekse öz alanı dosyayı büyütür. Kaynak başına üst sınırı düşürün ya da CSV çıktısını kullanın.

---

## 10. Dosya düzeni

```
manifest.json          eklenti tanımı (MV3)
background.js          hizmet çalışanı, sekme ve mesaj yönetimi
app.html               arayüz
app.css                stil
app.js                 arayüz denetleyicisi ve tarama akışı
src/zip.js             bağımlılıksız ZIP yazıcı (xlsx ve docx tabanı)
src/util.js            istek, yeniden deneme, hız sınırlama, günlük, metin işlemleri
src/normalize.js       kayıt şeması, temizleme, tekilleştirme, süzgeçler
src/sources.js         altı veri kaynağı adaptörü ve sorgu kurucu
src/parse-import.js    WoS düz metin, RIS, BibTeX, CSV çözümleyicileri
src/analysis.js        bibliyometrik analiz motoru ve derlem sağlığı denetimi
src/interpret.js       veriden türetilen tablo ve şekil altı yorum üreticisi
src/readiness.js       bibliyometrik yeterlilik puanı ve analiz yapılabilirlik kararı
src/charts.js          SVG grafik üreticileri ve kuvvet yerleşimli ağ haritası
src/export.js          Word, Excel, JSON, Markdown, RIS, BibTeX, VOSviewer üreticileri
content/harvest.js     WoS ve Scopus sayfasından veri çıkarımı
test/run.js            mantık testleri
test/net.js            sahte ağ yanıtlarıyla adaptör testleri
test/charts.js         grafik üretimi ve Word'e şekil gömme testleri
test/yeterlilik.js     veri yeterliliği, zenginleştirme etkisi ve kuramsal bileşen kapsaması
test/ui.js             jsdom ile arayüz testleri
```

Testleri çalıştırmak için Node kurulu bir ortamda `node test/run.js`, `node test/net.js`, `node test/charts.js`, `node test/yeterlilik.js` ve `node test/ui.js` komutlarını verin. Arayüz testi için önce `npm install jsdom` gerekir.

Araç hiçbir dış kütüphane kullanmaz. Word ve Excel dosyaları da dâhil olmak üzere bütün çıktılar kendi kodu ile üretilir.
