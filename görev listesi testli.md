# **HEALTHORA — FULL-STACK PROJE TAMAMLAMA GÖREV LİSTESİ**

**Başlangıç noktası:** H1 (Database şeması ve migration'lar) ve U1 (Backend altyapısı) tamamlanmış kabul ediliyor.

**Amaç:** Healthora'nın mevcut kodlarını koruyarak frontend, backend, database, AI entegrasyonu ve Railway dağıtımını tamamlamak.

**Görev sıralaması:** Görevler öncelik ve teknik bağımlılıkları dikkate alınarak sıralanmıştır. Bir görevin bağımlılıkları tamamlandığında, önceki bütün görevler bitmemiş olsa bile o göreve başlanabilir. Böylece altı kişi paralel çalışabilir.

Her görev için yapılacak işler, bağımlılıklar ve tamamlanma koşulları belirtilmiştir. Görevler herhangi bir kişiye atanmamıştır.



> **Bu dosyanın düzenlenme ilkesi:** Aşağıdaki **G01–G36 görevlerinin orijinal açıklamaları, bütün “Yapılacaklar” maddeleri ve tamamlanma koşulları korunmuştur.** Testler için mevcut görevlere ek kabul maddeleri eklenmiştir. Yeni kalite görevleri **T01–T10** kodlarıyla, doğru teknik bağımlılık noktalarına yerleştirilmiştir. G kodları değiştirilmediği için mevcut H/U backend yol haritasıyla eşleştirmeler korunur. Hiçbir görev bir kişiye atanmaz.

**Kalite hedefi:** CI ilk günden itibaren her `push` ve pull request'te otomatik başlar. Başlangıçta mevcut test/lint/build ve mevcut backend health testi çalışır; T05 tamamlanınca gerçek SQL entegrasyon testleri, T06 tamamlanınca Playwright kritik tarayıcı akışları da her push/PR'a eklenir. SonarQube yeni kodu inceler; kapsamlı yük testleri ve aktif güvenlik taramaları staging ortamında ayrı zamanlanır. **Sadece `/health` yanıtının 200 olması, sistemin bütünü çalışıyor anlamına gelmez.**

**Sorumluluk ayrımı:** Bu belge, mevcut ZIP'e uygulanacak **görev ve uygulama talimatıdır**. Aşağıda örneklenen workflow ve kod parçaları henüz repository'ye kurulmuş sayılmaz; ilgili görevlerde AI geliştirici bunları gerçek dosyalara yazıp çalıştırmalı, PR'da sonuç göstermelidir. `tests/functional.test.js` mevcut durumda eski kapsamı içeren, root `npm test` tarafından çalıştırılmayan örnek spesifikasyondur; geçiyor kabul edilmemelidir.

**Her G görevi için ortak kalite kuralı:** İşlev koduyla birlikte uygun unit/integration/E2E testi aynı PR'da gelmeli. Test başarısızsa PR hazır değildir. Gerçek AI yanıtı, gerçek kişisel sağlık verisi veya production veritabanı normal CI için kullanılmaz. Hata gizlemek için `continue-on-error`, koşulsuz `skip`, boş assertion ya da SonarQube kapsam dışı bırakma kullanılmaz.

## **AŞAMA 1 — Ortak altyapı ve bağlantılar**

### **G01 — Mevcut proje altyapısını doğrula**

**Bağımlılık:** Yok. H1 ve U1'in tamamlandığı varsayılıyor.

**Yapılacaklar:**

- ZIP'teki gerçek frontend, backend ve database kodlarını kontrol et.
- Dokuz tabloluk PostgreSQL şemasının ve migration dosyalarının mevcut olduğunu doğrula.
- Express uygulamasının başlatılabildiğini, health ve readiness endpoint'lerinin çalıştığını kontrol et.
- Firebase giriş ekranlarının ve mevcut dashboard bileşenlerinin durumunu belirle.
- Canlı Supabase şemasını kontrol et; migration'ları tekrar çalıştırarak mevcut verileri bozma.
- Eksik modülleri ve mevcut modüllerin birbirlerine nasıl bağlanacağını netleştir.

**Tamamlanma kontrolü:** Projenin gerçek başlangıç durumu belli; mevcut çalışan kodlar korunmuş ve gereksiz yeniden geliştirme yapılmamış.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Mevcut `package.json` scriptlerini ve backend `node --test` testlerini rapora al; health/readiness davranışını doğrula.
- Test veya migration için production Supabase bağlantısı kullanma; görülen boşlukları T01 ve T05 listelerine aktar.


### **T01 — Mevcut testleri çalıştır, eski test kapsamını ayıkla ve test planını oluştur (Yeni: Automated Testing)**

**Bağımlılık:** G01. G02, G06, G07 ve mevcut backend geliştirmeleri bu görevin sonucunu beklemeden paralel ilerleyebilir.

**Amaç:** Zaten bulunan testleri korumak; eksik ve kapsam dışı testleri görünür kılmak. Sadece yeşil test çıktısı üretmek değil, neyin gerçekten test edildiğini bilmek.

**Repoda yapılacaklar:**

1. Root `package.json` ile `backend/package.json` scriptlerini karşılaştır. Mevcut root komutları `npm test`, `npm run lint`, `npm run build`; backend komutu `npm test --prefix backend` (Node `node --test`).
2. Terminalde sırasıyla aşağıdaki komutları dene. Bağımlılıklar için iki farklı lockfile kullanılıyor; bunları birleştirme:

   ```bash
   node --version
   npm ci
   npm test
   npm run lint
   npm run build
   npm ci --prefix backend
   npm test --prefix backend
   ```

3. Başarılı ve başarısız her komutu, gerçek çıktısı ve sürümüyle kaydet. Paket sürümü/Node uyumluluğu sorunu varsa kök nedenini çöz; testi sessizce atlama.
4. `backend/test/server.test.js` mevcut liveness ve başarısız readiness davranışını koru. Health 200'ün veritabanı erişimini kanıtlamadığını belirt.
5. `tests/functional.test.js` dosyasının **eski Jest tarzı spesifikasyon** içerdiğini ve mevcut root `npm test` komutu tarafından çalıştırılmadığını tespit et. Kapsam dışı meal logging, calorie remaining, biomarker sınıflandırma ve ağırlık girişine bağlı streak iddialarını yetkili sözleşmelere göre revize et. Testleri tamamen kaldırma; yeni sistem için çalışan testlerle değiştir.
6. `docs/testing/TEST_PLAN.md` oluştur: test türü → hangi komut → hangi klasör → hangi görevler → CI tetikleyicisi tablosu olsun.
7. Test fixture'larında gerçek kişi, gerçek kan tahlili, gerçek Firebase ID token veya production `DATABASE_URL` olmadığını doğrula.

**AI'ya verilecek prompt:**

> ZIP'teki mevcut Healthora kodunu ve kökteki beş yetkili sözleşme dosyasını incele. Root ve backend `package.json` içindeki test/lint/build komutlarını gerçekten çalıştır. `tests/functional.test.js` dosyasındaki eski/kapsam dışı iddiaları belirle; onları geçiyor gibi gösterme. İşleyen testleri koru, gereksiz tekrar yazma. `docs/testing/TEST_PLAN.md` oluştur. Her komut için çalıştırıldı/çalıştırılamadı, başarı/başarısızlık ve nedenini raporla.

**Tamamlanma kontrolü:** Mevcut testlerin gerçek durumu, hangi testin neyi kapsadığı ve sonraki otomatik test işlerinin tabanı belgelenmiştir.

### **T02 — Her push ve pull request'te otomatik çalışan GitHub Actions CI kur (Yeni: CI)**

**Bağımlılık:** T01. G02–G10 gelişimiyle paralel ilerleyebilir.

**Amaç:** Geliştirici branch'ine gelen her `push` ile en az frontend test/lint/build ve backend mevcut testleri otomatik çalıştırmak. T05 ve T06 hazır olduğunda gerçek SQL ve E2E testlerini aynı zorunlu kontrole eklemek.

**Repoda yapılacaklar:**

1. `.github/workflows/ci.yml` oluştur. Başlangıçta `.github/ISSUE_TEMPLATE/` dışında CI workflow'u yok.
2. `on: push` ve `on: pull_request` tanımla; yalnızca `main` branch'ine daraltma. Her branch push'u test edilsin.
3. `actions/checkout` ve `actions/setup-node` resmî, doğrulanmış sürümlerini kullan; mevcut backend'in gerektirdiği **Node 22** ile çalış.
4. Frontend için root `npm ci → npm run lint → npm test → npm run build` çalıştır.
5. Backend için `npm ci --prefix backend → npm test --prefix backend` çalıştır. Mevcut health/readiness smoke testleri burada çalışır; backend'i gerçek DB'ye bağlıymış gibi raporlama.
6. `frontend-checks` ve `backend-checks` gibi **sabit job isimleri** belirle; T03 bu adları GitHub required checks olarak kullanacak.
7. Hataları yutan `|| true` ve `continue-on-error` kullanma. Bir test başarısızsa kontrol kırmızı olsun.
8. Workflow YAML'ının sözdizimini doğrula (`actionlint` kullanılabilir) ve ilk PR/push sonucunu Actions ekranında incele.
9. T05 geldiğinde ayrı `backend-integration` job'u, T06 geldiğinde `e2e` job'u ekle; bu testleri **her push/PR** çalıştır. Gerekirse test ortamına bağlı işler için hızlandırıcı cache kullan ama koşulsuz skip yapma.

**Asgari çalışan CI örneği** (`.github/workflows/ci.yml`; sürümleri implementasyon tarihinde doğrula):

```yaml
name: Healthora CI
on:
  push:
  pull_request:
permissions:
  contents: read
jobs:
  frontend-checks:
    name: frontend-checks
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: npm
          cache-dependency-path: package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
  backend-checks:
    name: backend-checks
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: npm
          cache-dependency-path: backend/package-lock.json
      - run: npm ci --prefix backend
      - run: npm test --prefix backend
```

**AI'ya verilecek prompt:**

> Healthora'da `.github/workflows/ci.yml` oluştur. Mevcut root/backend `package.json` scriptlerini aynen çalıştır; iki ayrı npm lockfile'ını doğru kullan. Node 22 ile her push ve pull request için sabit isimli frontend/backend job'ları hazırla. Hataları gizleme; eski Jest testlerini CI'da çalışıyor diye iddia etme. YAML ve test komutlarının gerçek çıktısını kontrol et, PR'da sonucu göster.

**Tamamlanma kontrolü:** Testi bozan bir commit gönderildiğinde GitHub Actions kırmızı oluyor; sağlıklı commit'te frontend/backend test, lint ve build sonuçları görülebiliyor.

### **G02 — Ortak API ve entegrasyon kurallarını netleştir**

**Bağımlılık:** G01

**Yapılacaklar:**

- `SCOPE.md`, `DECISIONS.md`, `DATA_MODEL.md`, `API_CONTRACT.md` ve `AI_CONTRACT.md` kurallarını esas al.
- `/api/v1` adres yapısını ve ortak hata formatını koru.
- Firebase Bearer token, string ID ve `Europe/Istanbul` tarih kurallarını bütün modüller için ortaklaştır.
- Frontend ve backend arasında kullanılacak JSON alan adlarını belirle.
- Her modülün request/response formatını, ilgili modül geliştirilmeden hemen önce sözleşmeye ekle.
- Aynı dosyayı değiştirmesi gereken modüller için tek entegrasyon noktası belirle.

**Tamamlanma kontrolü:** Frontend ve backend aynı API kurallarını kullanabilecek durumda.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- API hata zarfı, camelCase JSON, string BIGINT ve Istanbul tarihleri için paylaşılabilir sözleşme testleri/fixture oluştur.
- Değişen endpoint sözleşmesini aynı PR içinde ilgili test verisiyle güncelle.


### **T03 — Pull request kalite kapısını zorunlu kıl ve branch koruması kur (Yeni: CI Enforcement)**

**Bağımlılık:** T02. SonarQube taraması T04'te hazır olunca ikinci kalite kapısı eklenecek.

**Amaç:** CI kırmızı olsa da kodun `main` branch'ine alınabildiği bir düzen bırakmamak.

**GitHub üzerinden basit adımlar:**

1. GitHub repository'sinde `Settings → Rules → Rulesets` veya mevcut hesap/kuruma uygun branch protection ekranını aç.
2. Hedef olarak `main` branch'ini seç; değişiklikler pull request ile birleştirilsin, doğrudan `main` push'u sınırlandırılsın.
3. **Require status checks to pass** seçeneğini etkinleştir. T02'deki `frontend-checks` ve `backend-checks` sonuçlarını ekle. Job adlarının benzersiz olduğunu doğrula.
4. Bozuk test içeren örnek bir PR ile birleştirmenin engellendiğini, düzeltilince izin verildiğini kontrol et.
5. T04'teki SonarQube Quality Gate ve T05/T06'daki integration/E2E sonuçları kararlı hâle geldiğinde bunları da required checks listesine ekle.
6. Workflow path/branch filtrelerinin required check'i sürekli “pending” bırakmadığını kontrol et. Secrets gerektiren fork PR'larına dair kuralları T04'le birlikte tasarla.
7. GitHub ayarlarını değiştirmek için izin yetkisi yoksa yapılacak işlemleri bir yöneticiye **ekran adları ve required job isimleriyle** teslim et.

**AI'ya verilecek prompt:**

> Healthora GitHub Actions job isimlerini incele. `main` için Ruleset/branch protection adımlarını, eklenecek exact required check isimlerini ve bozuk PR ile doğrulama senaryosunu yaz. Her push'ta çalışacak workflow ile required check uyumunu doğrula. GitHub üzerinde ayar değiştirme yetkin yoksa bunu açıkça bildir; ayarın etkin olduğunu iddia etme.

**Tamamlanma kontrolü:** Başarısız zorunlu CI kontrolü bulunan bir PR, `main` branch'ine birleştirilemiyor.

### **T04 — SonarQube Cloud ile statik kod analizi, güvenlik ve Quality Gate kur (Yeni: Security/Code Quality)**

**Bağımlılık:** T02. T03 kuralına SonarQube kontrolü daha sonra eklenir.

**Amaç:** Kod kalitesi ve statik güvenlik kusurlarını geliştirme sırasında görmek. **SonarQube tek başına penetration test, yetki kontrolü veya bağımlılık açığı taraması değildir**; T09 ile tamamlanır.

**Repoda ve SonarQube'de yapılacaklar:**

1. İlk kurulum için SonarQube Cloud seç; alternatif olarak yönetilebilen SonarQube Server da kullanılabilir. GitHub hesabını/projeyi SonarQube'ye bağla.
2. SonarQube'den gerçek **organization key**, **project key** ve token al. Root'a `sonar-project.properties` ekle. **Kendi anahtarlarını gir**, örnek değerleri commit etme.
3. Uygulama kaynaklarını `src/` ve `backend/src/` olarak tanımla. Gerçek testleri Sonar'da test saydır; kaynaklar ve `node_modules/`, `dist/`, `coverage/` gibi üretilmiş çıktılar için doğru kapsam ayarını kullan.
4. GitHub'da `Settings → Secrets and variables → Actions → New repository secret` ile `SONAR_TOKEN` ekle. Token hiçbir `.env`, `.md`, log veya commit içinde görünmesin.
5. `.github/workflows/sonarqube.yml` oluştur; `push` ve güvenli `pull_request` olaylarını dinlesin. `checkout` adımında `fetch-depth: 0` kullan. Resmî `SonarSource/sonarqube-scan-action` action'ını kullan; **eski `sonarcloud-github-action` deprecated**.
6. SonarQube'de **new code** için Quality Gate seç; yeni critical/blocker güvenlik, reliability ve belirlenen coverage şartları karşılanmazsa PR başarısız olsun. İlk taramada mevcut kusurların baseline'ını ayrı raporla.
7. Generate frontend and backend coverage from the executable test suites. Publish both reports as CI artifacts, record the tested SHA, coverage metrics and gaps, and import both LCOV files into SonarQube. Keep exclusions scoped to files outside application source.
8. SonarQube Cloud, güvenilmeyen fork PR'larında secret'a erişemeyebilir. Böyle PR'lara secret vermeyin; entegrasyonu ve required status check'i bu kısıtı dikkate alarak yapılandırın. Üzerinden tarama yapılamayan PR için “tarandı” raporu üretmeyin.

**Örnek `sonar-project.properties`:**

```properties
sonar.projectKey=GERCEK_PROJE_ANAHTARI
sonar.organization=GERCEK_ORGANIZASYON_ANAHTARI
sonar.host.url=https://sonarcloud.io
sonar.sources=src,backend/src
sonar.exclusions=**/node_modules/**,**/dist/**,**/coverage/**
# LCOV üretilince: sonar.javascript.lcov.reportPaths=coverage/lcov.info,backend/coverage/lcov.info
```

**Örnek workflow parçası** (`.github/workflows/sonarqube.yml`; repo içi branch PR akışı içindir):

```yaml
name: SonarQube
on:
  push:
  pull_request:
permissions:
  contents: read
jobs:
  sonarqube:
    if: github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
      - uses: SonarSource/sonarqube-scan-action@v8.3.0
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

**AI'ya verilecek prompt:**

> Mevcut React/Vite ve Express Healthora repository'sine SonarQube Cloud analizi kur. `sonar-project.properties` ve `.github/workflows/sonarqube.yml` oluştur; resmî güncel `SonarSource/sonarqube-scan-action` kullan. `SONAR_TOKEN` sadece GitHub secret'tan gelsin. Gerçek source/test ayrımını ve yeni kod Quality Gate'ini kur. Fork PR sırlarına erişim sorununu güvenli yönet; testleri veya kodu taramadan kaçırarak yeşil sonuç üretme. Sonar dashboard ve PR check durumunu raporla.

**Tamamlanma kontrolü:** SonarQube yeni kod analizi gerçekten çalışıyor; Quality Gate sonucu PR'da görülebiliyor ve T03'te korumaya eklenmeye hazır.

### **T05 — Gerçek SQL ile izole backend entegrasyon testleri oluştur (Yeni: Database Integration Testing)**

**Bağımlılık:** G01, T02. G03 ve sonraki backend modülleri geldikçe test kapsamı genişleyecek; H2/U2 beklemek zorunda değil.

**Amaç:** Mock DB'de yeşil olup gerçek veritabanında bozulan işlemleri her push/PR sırasında yakalamak.

**Repoda basit uygulama adımları:**

1. `backend/test/integration/`, `backend/test/helpers/`, `docs/testing/TEST_DATABASE.md` klasör/dosyalarını oluştur.
2. **İzole bir test veritabanı** kullan; production Supabase URL'si CI'a asla girmesin. Tercih: Docker ile yerel Supabase uyumlu servis; alternatif: geçici PostgreSQL ve yalnızca test ortamında gerekli `auth.jwt`, `authenticated`/`service_role` bağımlılıklarını sağlayan izole bootstrap.
3. Önemli mevcut gerçek: `database/migrations/001_v2_nine_table_schema.sql` içinde `auth.jwt()` ve Supabase rolleri vardır; sıradan boş PostgreSQL'e körlemesine çalıştırmak başarısız olabilir. Migrasyonun kaynak dosyasını test uğruna değiştirme.
4. Test başlangıcında schema migration'ı **yalnızca test DB'de** çalıştır; `backend/src/db/migrate.js` runner'ını ve checksum kontrolünü koru. `--baseline` seçeneğini boş DB için kullanma; mevcut kurulu şemayı doğrulama amacı dışında körlemesine kullanma.
5. İki sentetik kullanıcı için örnek `app_users`, profil, kilo, 21 günlük plan, check-in, sohbet fixture'ları geliştir. Her testin kendi verisini oluşturup temizlemesini veya tamamen ayrı database kullanmasını sağla.
6. Firebase Admin doğrulamasını ve AI upstream'ini test adapter'larıyla taklit et; veritabanı kısmını **gerçek SQL** üzerinde çalıştır. Yetki ve RLS davranışını da uygun rollerle ayrıca kontrol et.
7. İlk testleri migration, row ownership, FK, unique index, transaction rollback ve `/health` → 200, DB sağlıklıyken `/ready` → 200, DB yokken `/ready` → 503 için yaz.
8. `.github/workflows/integration.yml` veya mevcut `ci.yml` içinde `backend-integration` adlı zorunlu job ekle. **Her push ve PR'da** çalışsın. Docker/Supabase hazırlığı gereksinimlerini dokümante et.
9. H2–H6 ve U2–U6 görevleri tamamlandıkça endpoint integration testleri aynı suite'e girsin. Testlere “gerçek SQL” ve “mock DB” etiketlerini karıştırma.
10. Testlerin başarısızlığını `continue-on-error` ile gizleme; DB kurulamıyorsa job kırmızı olmalı.

**AI'ya verilecek prompt:**

> `database/migrations/001_v2_nine_table_schema.sql` ve `backend/src/db/migrate.js` kaynak kodlarını dikkatle incele. Supabase'e özgü `auth.jwt()` ve rollerin farkında olarak production bağlantısı gerektirmeyen izole bir CI test database kur. Migration'ı gerçek SQL üzerinde uygula; test-only uyumluluk ayarını kaynak migration'a karıştırma. Backend route'larının sahiplik, duplicate, FK ve transaction rollback testlerini geliştir. Her push/PR'da `backend-integration` çalışsın. Setup/cleanup komutlarını ve DB izolasyonunu `TEST_DATABASE.md` içine yaz.

**Tamamlanma kontrolü:** Her push/PR gerçek şema üzerinde en az temel DB entegrasyon testlerini koşuyor; hiçbir test production verisini okumuyor veya değiştirmiyor.

### **G03 — Firebase kullanıcı doğrulamasını backend'e ekle (H2)**

**Bağımlılık:** G02

**Yapılacaklar:**

- Firebase Admin SDK ile ID token doğrulamasını uygula.
- Ortak authentication middleware oluştur.
- `POST /api/v1/auth/bootstrap` endpoint'ini geliştir.
- `GET /api/v1/users/me` endpoint'ini geliştir.
- Firebase UID üzerinden `app_users` kaydını oluştur veya mevcut kullanıcıyı getir.
- Kimliği body/query içindeki `userId` alanından değil, doğrulanmış token'dan belirle.
- Geçersiz token ve başka kullanıcıya erişim senaryolarını kontrol et.

**Tamamlanma kontrolü:** Firebase kullanıcısı backend tarafından tanınıyor; geçersiz token reddediliyor ve tekrar bootstrap işlemi ikinci kullanıcı oluşturmuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Geçerli/geçersiz/süresi dolmuş Firebase token, UID spoofing, bootstrap tekrar gönderimi ve başka kullanıcının kaydına erişim testleri ekle.
- Unit testte Firebase Admin doğrulayıcısını mock et; integration testte gerçek SQL sahiplik kurallarını kullan.


### **G04 — Frontend için ortak API istemcisini oluştur**

**Bağımlılık:** G02

**Yapılacaklar:**

- `src/services/apiClient.js` oluştur.
- Firebase ID token'ını API isteklerine otomatik ekle.
- Backend adresini `VITE_API_BASE_URL` üzerinden yönet.
- 401, 404, 409, 422 ve sunucu hatalarını merkezi olarak ele al.
- Yükleniyor, başarısız istek ve yeniden deneme durumlarını yönet.
- Diğer frontend bileşenlerinin aynı istemciyi kullanmasını sağla.

**Tamamlanma kontrolü:** Frontend bileşenleri backend'e ortak bir yöntemle bağlanabiliyor ve token manuel taşınmıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- API client için auth header, token yenileme/eksik oturum, 401/404/409/422, ağ hatası ve yeniden deneme testleri oluştur.
- Token değerlerinin konsol/log/hata mesajlarında sızmadığını test et.


### **G05 — Hesaplama ve AI servisi sözleşmelerindeki açık kararları tamamla**

**Bağımlılık:** G02

**Yapılacaklar:**

- Kullanılacak BMR formülünü ve desteklenen girdileri netleştir.
- Aktivite katsayılarını ve hedef türlerine göre hesaplama kurallarını belirle.
- AI ekibiyle normal chat request/response formatını kesinleştir.
- AI'ın üreteceği 21 günlük plan JSON formatını belirle.
- PDF dosya boyutu, sayfa sınırı, desteklenen PDF türleri ve işlem süresi kararlarını netleştir.
- AI servis adresi, authentication yöntemi, timeout ve kaynak referansı formatını belirle.
- Kesinleşen kararları ilgili sözleşme dosyalarına işle.

**Tamamlanma kontrolü:** Hesaplama modülleri ve AI entegrasyonu için gerekli teknik kurallar belgelenmiş.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- BMR ve hedef kurallarını örnek giriş/çıkış tabloları olarak dokümante et; eksik veri için de sözleşme örnekleri oluştur.
- AI plan JSON ve PDF limitleri kararlaştırılınca fixture ve schema doğrulama testlerini tanımla.


**Paralellik notu:** Bu görev tek seferde tamamen bitmek zorunda değil. Örneğin plan JSON formatı kesinleşince G09 başlatılabilir; PDF sınırları daha sonra netleşebilir.

### **G06 — İlk Railway önizleme ortamını hazırla**

**Bağımlılık:** G01

**Yapılacaklar:**

- GitHub repository'sini Railway projesine bağla.
- Frontend ve backend için ayrı service oluştur.
- Backend build/start komutlarını hazırla.
- Repository kökündeki `database/migrations/` dosyalarına erişimin korunduğunu doğrula.
- Express'in Railway tarafından verilen `PORT` değerini dinlemesini sağla.
- Ortam değişkenleri ve secret yönetimini hazırla.
- Health/readiness endpoint'lerini önizleme ortamından kontrol et.

**Tamamlanma kontrolü:** Backend'in temel sürümü Railway önizleme ortamında çalıştırılabiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Railway önizlemede `/api/v1/health` 200 ve veritabanına bağlı `/api/v1/ready` 200 senaryolarını ayrı kontrol et.
- Gerçek trafik ve production secret kullanmadan staging smoke test koşullarını hazırla.


### **G07 — Dashboard'un örnek verilere bağımlılığını kaldır**

**Bağımlılık:** G01

**Yapılacaklar:**

- Mevcut dashboard tasarımını koru.
- Gerçek kullanıcıya gösterilen mock kilo, kalori ve streak verilerini kaldır.
- Kapsam dışındaki su takibi ve tüketilen/kalan kalori kartlarını kaldır veya uygun kapsam içi alanlarla değiştir.
- Profil eksik, kilo yok, aktif plan yok ve yükleniyor durumlarını hazırla.
- Dashboard bileşenlerini gerçek API cevaplarını alabilecek şekilde düzenle.

**Tamamlanma kontrolü:** Yeni bir kullanıcıya sahte sağlık bilgileri gösterilmiyor; dashboard gerçek verilere bağlanmaya hazır.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Yeni kullanıcı için mock kilo, mock streak, tüketilen/kalan kalori gibi kapsam dışı/sahte verinin görünmediğini React testleriyle doğrula.
- Loading, boş ekran, API hatası ve planı olmayan kullanıcı testlerini ekle.


## **AŞAMA 2 — Kullanıcı, plan ve sohbet backend sistemleri**

### **G08 — Profil ve kilo geçmişi API'larını geliştir (H3)**

**Bağımlılık:** G03

**Yapılacaklar:**

- `GET /api/v1/profile` ve `PUT /api/v1/profile` oluştur.
- Kilo ekleme, listeleme, düzeltme ve silme endpoint'lerini geliştir.
- Profil bilgilerini `user_profiles` tablosunda sakla.
- Kilo ölçümlerini `weight_measurements` tablosuna tarihleriyle kaydet.
- Aynı gün birden fazla ölçüme izin ver.
- Geçmiş tarihli ölçümlerin doğru sıralanmasını sağla.
- Güncel kiloyu en yeni ölçümden hesapla.
- Kullanıcıların yalnızca kendi kayıtlarına erişmesini sağla.

**Tamamlanma kontrolü:** Profil ve kilo geçmişi kalıcı olarak saklanıyor; ölçümler doğru sıralanıyor ve düzeltilebiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Aynı gün çoklu kilo kaydı, geçmişteki ölçüm, son ölçümün belirlenmesi, düzeltme/silme ve sahiplik testlerini ekle.
- Gelecek tarihli ölçüm ve negatif ağırlık gibi şema/validasyon sınırlarını gerçek SQL üzerinde test et.


### **G09 — 21 günlük planı kaydetme ve etkinleştirme sistemini geliştir (U2)**

**Bağımlılık:** G03 ve G05'in plan JSON formatıyla ilgili kısmı.

**Yapılacaklar:**

- Tam 21 gün içeren plan formatını doğrula.
- Her günün en az bir planlanan öğün içermesini zorunlu tut.
- Planı, günlerini ve öğünlerini tek database transaction'ında sakla.
- Kaydedilmiş (`saved`) plan ile aktif (`active`) plan ayrımını uygula.
- Plan etkinleştirme endpoint'ini geliştir.
- Yeni plan etkinleştirilince eski aktif planı arşivle.
- Aynı kullanıcının iki aktif planı olmasını engelle.
- `clientRequestId` ile tekrar kaydetme işlemlerini güvenli hâle getir.
- Bugün check-in varsa aynı gün plan değişimini 409 ile reddet.

**Tamamlanma kontrolü:** 21 günlük plan eksiksiz kaydediliyor, etkinleştiriliyor ve eski plan geçmişi korunuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- 20/21/22 günlük plan, eksik öğün, transaction rollback, aynı anda iki aktivasyon ve duplicate `clientRequestId` testlerini yaz.
- Bugün check-in varsa plan değişiminde 409 ve eski planın tarihsel korunması senaryolarını gerçek DB’de doğrula.


### **G10 — AI sohbet ve mesaj geçmişi backend'ini geliştir (U4)**

**Bağımlılık:** G03

**Yapılacaklar:**

- Sohbet oluşturma, listeleme ve silme endpoint'lerini geliştir.
- Mesajları `ai_messages` tablosunda sakla.
- Mesajların sıra numaralarını güvenli şekilde yönet.
- `pending`, `completed` ve `failed` durumlarını uygula.
- `requestId` ile tekrar gönderilen mesajların çoğalmasını engelle.
- Mesaj geçmişinin sayfalı olarak alınmasını sağla.
- Başka kullanıcıların sohbetlerine erişimi engelle.
- Silinen sohbetin gecikmiş AI yanıtıyla yeniden oluşmasını önle.

**Tamamlanma kontrolü:** Sohbetler ve mesajlar saklanıyor, sıralı okunuyor ve kullanıcılar arasında veri sızıntısı olmuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Mesaj sıra numarası, sayfalama, requestId idempotency, pending/completed/failed, silinen sohbet ve kullanıcı izolasyonu testlerini ekle.
- Paralel istekler sıra numarası veya veri sahipliği ihlali oluşturmamalı.


### **G11 — Firebase girişini ve profil tamamlama ekranını backend'e bağla**

**Bağımlılık:** G03, G04, G08

**Yapılacaklar:**

- Firebase girişinden sonra bootstrap isteği gönder.
- Kullanıcının profil durumunu `/users/me` üzerinden kontrol et.
- Eksik profil varsa onboarding ekranına yönlendir.
- Doğum tarihi, boy, aktivite ve diğer gerekli bilgileri topla.
- Profil kaydını gerçek backend'e gönder.
- Kayıt başarılı olmadan tamamlandı gösterme.
- Yeniden girişte kullanıcıyı doğru ekrana yönlendir.

**Tamamlanma kontrolü:** Yeni kullanıcı profilini tamamlayabiliyor; mevcut kullanıcı kendi kayıtlı bilgileriyle uygulamaya giriyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Playwright ile kayıt/giriş sonrası bootstrap, eksik profil onboarding ve tekrar giriş akışlarını doğrula.
- Gerçek production Firebase’e bağlanma; emulator veya izole test adapter’ı kullan.


### **T06 — Playwright ile gerçek tarayıcıdan otomatik E2E testi kur (Yeni: End-to-End Testing)**

**Bağımlılık:** G11, T02. İlk kullanıcı akışı kurulunca başla; G14/G17/G19/G20/G21/G24/G25/G27 geldikçe senaryoları genişlet.

**Amaç:** Build geçen bir frontend'in gerçek tarayıcıda bozuk navigation, form veya auth nedeniyle kullanılmaz kalmasını önlemek.

**Repoda yapılacaklar:**

1. Root'ta `npm init playwright@latest` ile Playwright ekle veya kontrollü biçimde `@playwright/test` bağımlılığı kur. Güncellenen `package-lock.json`'ı commit et.
2. `playwright.config.js` (repo `type: module` olduğu için ESM) ve `tests/e2e/` dizini oluştur. Testleri eski `tests/functional.test.js` dosyasına sıkıştırma.
3. İlk senaryolar: uygulama açılıyor, login ekranı görünüyor, eksik oturumda protected ekran açılmıyor, Firebase bootstrap sonrası onboarding doğru yönleniyor, profil kaydı yeniden yüklenince korunuyor.
4. E2E ortamı için **Firebase emulator/test auth** ve **ayrı test database** hazırla; dış AI servisini deterministik mock/stub ile çalıştır. Kullanıcı başına test verisi temizle. OAuth/Firebase test adapter'ını sadece test konfigürasyonunda kullan.
5. `playwright.config.js` içinde dev/preview web server'ı otomatik başlat; `baseURL` kullan. Servisin gerçekten hazır olmasını bekle; salt `sleep` ekleme.
6. CI runner'a browser kur: `npx playwright install --with-deps chromium`. `npx playwright test` çalıştır; başarısızlıkta trace/screenshot raporlarını GitHub Actions artifact'e koy.
7. `.github/workflows/e2e.yml` veya `ci.yml` içine `e2e` job ekle; **her push/PR** çalışsın. Test ortamı henüz gerçekten kurulmadıysa testleri varmış gibi “geçti” gösterme.
8. Sonraki frontend görevlerinde login → onboarding → profil → plan → takvim → check-in → streak → PDF akışı adım adım aynı suite'e eklenmeli.
9. Artifact raporlarını yalnızca sentetik veriyle üret; token, gerçek PDF ve kişisel sağlık bilgilerini trace/screenshot'a alma.

**Yerel komutlar:**

```bash
npm init playwright@latest
npx playwright install --with-deps chromium
npx playwright test
```

**AI'ya verilecek prompt:**

> Mevcut Healthora Vite/React + Firebase uygulamasına Playwright ekle. Playwright config, test helper ve `tests/e2e/` içinde gerçek tarayıcı senaryolarını oluştur. İlk test login/onboarding üzerinden olsun. Auth ve DB için sadece test ortamı kullan; paid AI servis çağrısı olmasın. Her push/PR'da çalışan bir `e2e` GitHub Actions job'u ve hata trace artifact'i ekle. Test kodunu gerçekten çalıştır, auth giriş engeli varsa bunu çözmeden yeşil raporlama.

**Tamamlanma kontrolü:** GitHub Actions her push/PR'da temel UI yolculuğunu tarayıcıda test ediyor, hata olursa tekrar üretilebilir rapor veriyor.

### **G12 — Güncel hedef ve sağlık metrikleri backend'ini geliştir (H4)**

**Bağımlılık:** G08 ve G05'in hesaplama kurallarıyla ilgili kısmı.

**Yapılacaklar:**

- Kilo hedefini `user_profiles` içinde sakla.
- `PUT /api/v1/profile/goal` oluştur.
- `GET /api/v1/metrics` oluştur.
- BMI ve BMR hesaplarını tek servis üzerinden gerçekleştir.
- Aktivite düzeyine göre enerji ihtiyacını hesapla.
- Onaylanmış kurallar doğrultusunda hedefe uygun kalori önerisini hesapla.
- Eksik girdilerde uydurma sonuç üretme.
- Kilo/hedef değiştiğinde güncel metrikleri yenile.
- Kayıtlı 21 günlük planların içeriğini otomatik değiştirme.

**Tamamlanma kontrolü:** Metrikler gerçek kullanıcı verilerinden hesaplanıyor; hedef kalıcı olarak saklanıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Onaylanan BMI/BMR örneklerini, eksik veri, güncel/hedef kilo değişimini ve eski planın otomatik değişmediğini test et.
- Zaman, yaş veya sayı hassasiyetiyle ilgili sınır durumlarını deterministik fixture ile sınırla.


### **G13 — 21 günlük döngü ve takvim API'sini geliştir (U3)**

**Bağımlılık:** G09

**Yapılacaklar:**

- Belirli tarihte geçerli olan planı bulan ortak servis oluştur.
- Program gününü `(başlangıçtan itibaren geçen takvim günü % 21) + 1` formülüyle hesapla.
- `GET /api/v1/calendar?from=...&to=...` oluştur.
- Seçilen günün öğünlerini ve planlı besin değerlerini döndür.
- Cevap kaydı varsa günlük uyum durumunu da ekle.
- Plan olmayan tarihlerde uygun boş durum döndür.
- Yeni plan etkinleştiğinde geçmiş tarihlerdeki eski planı koru.

**Tamamlanma kontrolü:** Programın 1, 21, 22, 42 ve 43. günleri doğru hesaplanıyor; 22. günde AI yeniden çağrılmıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- 21/22/42/43. gün, Istanbul takvim günü değişimi, plan değişiminden önce/sonra geçmiş tarih ve plan olmayan günü test et.
- Aynı plan için döngüde yeni AI çağrısı veya kopya DB gün satırı oluşmadığını doğrula.


### **G14 — Profil, kilo, hedef ve beslenme tercihleri ekranlarını backend'e bağla**

**Bağımlılık:** G04, G08, G12

**Yapılacaklar:**

- Mevcut profil ve hedef bileşenlerini gerçek API'lara bağla.
- Kilo ekleme, geçmişi görüntüleme, düzeltme ve silme ekranlarını tamamla.
- Hedef kilo ve hedef türü düzenlemelerini bağla.
- Beslenme tercihlerini mevcut profil modelinde saklanacak şekilde düzenlenebilir yap.
- Başarılı/başarısız kayıt durumlarını göster.
- Yeniden yüklemede gerçek kayıtları getir.

**Tamamlanma kontrolü:** Kullanıcının profil, kilo ve hedef değişiklikleri veritabanında saklanıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- API’den veri alma/kaydetme/düzeltme/silme, hatalı form, reload sonrası veri kalıcılığı için UI testleri ekle.
- API isteği reddedilince UI sahte başarı durumu göstermemeli.


### **G15 — Gerçek AI sohbet servisini backend'e bağla (U5 — Chat)**

**Bağımlılık:** G10 ve G05'in chat sözleşmesiyle ilgili kısmı. Kullanıcı profili bağlamı için G08.

**Yapılacaklar:**

- AI/RAG servisinin gerçek bağlantısını oluştur.
- Sohbet mesajlarını backend üzerinden AI'a gönder.
- Gerekli kullanıcı profili ve sohbet geçmişi bağlamını sınırlı olarak ekle.
- AI cevabını mesaj geçmişine kaydet.
- Gerçek kaynak referanslarını destekle.
- Servis hatası ve timeout durumlarını yönet.
- AI beklenirken database transaction'ı açık tutma.

**Tamamlanma kontrolü:** Kullanıcı mesajı gerçek AI'a ulaşıyor, AI cevabı dönüyor ve sohbet geçmişine kaydediliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- CI için ücretli AI çağrısı yerine deterministik mock upstream kullan; doğru cevap/kaynak, 502, 504 ve bozuk JSON’u test et.
- Kullanıcı bağlamı ve loglarda gereksiz gizli/veri alanı bulunmadığını doğrula.


### **G16 — Günlük Evet/Hayır uyum sistemini geliştir (H5)**

**Bağımlılık:** G03, G09, G13

**Yapılacaklar:**

- `PUT /api/v1/check-ins/today` oluştur.
- Günlük cevap geçmişi endpoint'ini geliştir.
- Kullanıcıdan yalnızca gerçek boolean cevap al.
- Tarihi, planı ve plan gününü backend'de belirle.
- Aynı gün cevabın değiştirilmesine izin ver.
- Cevapsız ile Hayır durumunu ayrı tut.
- Geçmiş ve gelecek günlere cevap yazmayı engelle.
- Check-in ile plan etkinleştirme işlemlerinin çakışmasını önle.

**Tamamlanma kontrolü:** Kullanıcı günlük Evet/Hayır cevabını kaydedebiliyor; günde tek kayıt oluşuyor ve cevap değiştirilebiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Evet/Hayır/Cevapsız, aynı gün upsert, eski/gelecek gün reddi, geçiş sırasında yarış ve 409 testlerini gerçek DB’de çalıştır.
- İşlem aynı Istanbul yerel tarihini kullanmalı; aynı güne iki kayıt açılmamalı.


## **AŞAMA 3 — Ana frontend özellikleri ve AI plan üretimi**

### **G17 — Büyük ve dinamik takvim arayüzünü tamamla**

**Bağımlılık:** G07, G13

**Yapılacaklar:**

- Mevcut takvim bileşenini geliştir.
- Büyük aylık görünüm oluştur.
- Gün seçme ve aylar arasında gezinme özelliklerini tamamla.
- Her günün program gününü ve öğünlerini göster.
- Planlı kalori ve protein bilgilerini mevcutsa görüntüle.
- Plan olmayan günler için ayrı görünüm oluştur.
- Masaüstü ve mobil tasarımları hazırla.

**Tamamlanma kontrolü:** Takvim gerçek backend verisiyle çalışıyor; seçilen günün planlanan öğünlerini doğru gösteriyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Takvim ay geçişi, gün seçimi, 22. gün, plan olmayan gün ve mobil görünüm için UI/E2E testleri ekle.
- Eksik planlı besin değerleri sıfır diye yanlış etiketlenmemeli.


### **G18 — AI'ın 21 günlük beslenme programı önermesini sağla (U5 — Plan)**

**Bağımlılık:** G09, G12 ve G05'in plan üretimi sözleşmesiyle ilgili kısmı. Ortak AI bağlantısı için G15'te geliştirilen adapter kullanılabilir.

**Yapılacaklar:**

- `POST /api/v1/ai/plan-proposals` oluştur.
- Profil, hedef, kilo ve beslenme tercihlerini AI'a gönder.
- AI'dan tam 21 günlük yapılandırılmış beslenme programı al.
- Planı backend'de doğrula.
- Hatalı/eksik JSON cevaplarını reddet.
- Kullanıcıya kaydetmeden önce önizleme döndür.
- Beslenme tercihine göre yeni program istenmesini destekle.
- Kullanıcı onayı olmadan kalıcı plan oluşturma.

**Tamamlanma kontrolü:** Gerçek AI geçerli 21 günlük plan öneriyor; öneri kullanıcı onaylamadan kaydedilmiyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- AI mock ile tam/eksik 21 günlük JSON, eksik öğün, nullable makrolar, kaynak doğruluğu ve model timeout testlerini ekle.
- Kullanıcı onayı olmadan veritabanına `nutrition_plans` kaydı düşmediğini gerçek DB’de test et.


### **G19 — AI sohbet frontend'ini tamamla**

**Bağımlılık:** G04, G10, G15

**Yapılacaklar:**

- Sohbet arayüzü oluştur.
- Kullanıcı mesajı gönderme özelliğini bağla.
- AI yanıtlarını göster.
- Eski sohbetleri listele.
- Sohbet oluşturma ve silme işlemlerini ekle.
- Mesaj yüklenme, başarısızlık ve yeniden deneme durumlarını göster.
- Mesaj geçmişini backend'den getir.

**Tamamlanma kontrolü:** Chat gerçek AI ile çalışıyor; geçmiş mesajlar sayfa yenilendikten sonra korunuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Mesaj gönderme, geçmiş, silme, pending/failed, yeniden deneme ve sayfa yenilemesi senaryolarını Playwright’a ekle.
- Mock upstream kullan; flaky dış servis çağrısı olmamalı.


### **G20 — Beslenme programı önizleme, kaydetme ve etkinleştirme ekranını oluştur**

**Bağımlılık:** G04, G09, G18

**Yapılacaklar:**

- AI'ın önerdiği planı üç haftaya ayırarak göster.
- Her günün öğünlerini, porsiyonlarını ve mevcut besin değerlerini görüntüle.
- Planı inceleme ve AI'dan değişiklik isteme akışını oluştur.
- **Programı Kaydet** butonunu backend'e bağla.
- **Programı Etkinleştir** işlemini ayrıca bağla.
- Önceden kaydedilmiş planları listele.
- Arşivlenmiş programları görüntüle.
- Aynı gün plan değişimi engellendiğinde uygun mesaj göster.

**Tamamlanma kontrolü:** Kullanıcı AI önerisini inceleyebiliyor, kaydedebiliyor ve ayrıca etkinleştirebiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Önizleme → kaydet → aktive et akışını, çift tıklamayı, onaysız kaydı ve aynı gün plan değişimi 409’unu test et.
- Kaydetme/aktivasyon ayrı aşamalar olarak davranmalı.


### **G21 — Takvimin günlük Evet/Hayır işlemini backend'e bağla**

**Bağımlılık:** G04, G16, G17

**Yapılacaklar:**

- Günlük uyum butonlarını API'ya bağla.
- Evet/Hayır/Cevapsız durumlarını görsel olarak ayır.
- Kaydedilen cevap sonrasında ilgili takvim gününü güncelle.
- Kullanıcının aynı gün cevabını değiştirmesini sağla.
- API başarısızsa kaydı başarılı göstermeme kuralını uygula.
- Geçmiş günlerdeki cevapların okunmasını sağla.

**Tamamlanma kontrolü:** Günlük cevaplar takvimde gösteriliyor ve yenilemeden sonra korunuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Evet/Hayır/Cevapsız, cevap değiştirme, ağ hatası ve reload sonrası tutarlılık için E2E testleri yaz.
- Yanıt DB’ye kaydolmadan UI kesin başarı göstermemeli.


## **AŞAMA 4 — İlerleme takibi, dashboard ve PDF**

### **G22 — Streak ve kilo ilerlemesi backend'ini geliştir (H6)**

**Bağımlılık:** G12, G16

**Yapılacaklar:**

- `GET /api/v1/progress` oluştur.
- Streak'i günlük uyum kayıtlarından hesapla.
- Bugün Evet ise bugünden geriye doğru say.
- Bugün cevapsızsa dünden geriye doğru say.
- Bugün Hayır ise streak'i sıfır döndür.
- Kilo geçmişinden güncel ilerlemeyi hesapla.
- Hedefe kalan mesafeyi ve hedefe ulaşma durumunu döndür.
- Ayrı streak sayacı tablosu oluşturma.

**Tamamlanma kontrolü:** Streak ve kilo ilerlemesi doğru hesaplanıyor; kilo girişi streak'i değiştirmiyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Bugün Evet/Hayır/Cevapsız, önceki gün eksik, plan sınırı, kilo ekleme ve streak etkisizliği testlerini ekle.
- Güncel kilo ile hedef ilerlemesi gerçek ölçümler dışında veri türetmemeli.


### **G23 — Tek dashboard API'sini oluştur (U6)**

**Bağımlılık:** G12, G13, G16, G22

**Yapılacaklar:**

- `GET /api/v1/dashboard` oluştur.
- Profil ve güncel kilo bilgilerini döndür.
- BMI/BMR ve uygun metrikleri ekle.
- Güncel hedefi ekle.
- Aktif beslenme planını ve bugünkü öğünleri ekle.
- Günlük uyum cevabını ve streak bilgisini ekle.
- Eksik veri durumlarını açıkça belirt.
- Mevcut servisleri kullan; hesaplama mantığını yeniden yazma.

**Tamamlanma kontrolü:** Dashboard'un ihtiyaç duyduğu temel özet bilgiler tek API çağrısıyla alınabiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Tek endpoint’te boş profil/kilo/plan, güncel öğün, aynı kullanıcıya ait veri ve hatalı DB durumunu test et.
- Dashboard için k6 başlangıç p95 ve hata oranı ölçümlerini T07’ye ekle.


### **T07 — k6 ile backend performans testlerini ekle (Yeni: Performance Testing)**

**Bağımlılık:** G23, G06, T05. Dashboard API hazır olduğu anda temel performans testi anlamlıdır.

**Amaç:** API yanıt süresi, hata oranı ve eşzamanlı istek altında darboğazların ölçülebilir olması; production'ı yanlışlıkla yük altında bırakmamak.

**Repoda yapılacaklar:**

1. Grafana k6 seç ve `tests/performance/` dizini aç.
2. Önce anonim health endpoint'ini, sonra sentetik token ile `/dashboard`, `/calendar`, `/progress` endpoint'lerini ölç. Bu üç protected endpoint için kimlik doğrulamayı atlayan production kodu yazma.
3. Sentetik kullanıcı, en az bir aktif 21 günlük plan, çoklu check-in ve kilo ölçümleri olan **staging/test** fixture'ı hazırla.
4. Hafif başlangıç profili belirle: örneğin 5 sanal kullanıcı × 30 saniye. Ölçümler istikrarlı gelince p95 yanıt süresi, hata oranı ve istek kapasitesi için gerçek ortam kapasitesine göre eşik kararlaştır.
5. k6 `thresholds` ile eşik aşımında nonzero exit code üret. Health için kullanılan örnek p95 eşiğini korumalı dashboard endpoint'lerine körlemesine kopyalama.
6. `.github/workflows/performance.yml` oluştur; ilk etapta `workflow_dispatch` ve isteğe bağlı `schedule` ile çalıştır. Yük testi **her push'ta zorunlu olmasın**; yeni commit için kısa performans smoke testi isteğe bağlı, release öncesi gerçek staging run zorunlu olsun.
7. GitHub Secrets/Variables üzerinden `PERF_BASE_URL` ve test auth gerekliliklerini ayarla; **yalnızca onaylı staging hostname** kabul edecek guard ekle. Production domain'e yük testi gönderen komutu reddet.
8. Sonuçları `docs/testing/PERFORMANCE_BASELINE.md` içine kaydet; CSV/JSON raporlarını artifact olarak sakla. Gerileme eğilimleri ve k6 eşiği ayrı değerlendirilsin.

**Başlangıç k6 dosyası** (`tests/performance/health-smoke.js`):

```javascript
import http from 'k6/http';
import { check } from 'k6';
export const options = {
  vus: 5,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<700'], // Yalnızca health smoke için örnek eşik
  },
};
export default function () {
  const res = http.get(`${__ENV.BASE_URL}/api/v1/health`);
  check(res, { 'health 200': r => r.status === 200 });
}
```

**AI'ya verilecek prompt:**

> Healthora Express API için k6 performans testleri yaz. `tests/performance/health-smoke.js` ile başla, sonra dashboard/calendar/progress için sadece sentetik kullanıcıyla ölçüm yap. Threshold, p95, hata oranı ve sonuç raporu oluştur. Staging dışı hedefte testi çalıştırmayı engelle. `.github/workflows/performance.yml` manuel/gece tetiklemeli olsun. Bu aşamada uzun yük testini her push'a bağlama; yayın öncesi performans kabulünü T10'a bağla.

**Tamamlanma kontrolü:** Staging'de tekrar üretilebilir performans ölçümü ve kayıtlı başlangıç eşiği var; eşik aşılırsa job başarısız oluyor.

### **G24 — Dashboard kartlarını gerçek backend verisine bağla**

**Bağımlılık:** G04, G07, G23

**Yapılacaklar:**

- Kullanıcı profili ve metrik kartlarını bağla.
- Güncel kilo ve hedef bilgilerini göster.
- Aktif beslenme programı özetini göster.
- Bugünkü öğünleri ve planlı besin değerlerini göster.
- Günlük uyum ve streak kartlarını bağla.
- Eksik veri durumlarını doğru ele al.
- Dashboard'da gerçek kullanıcı verisi için mock fallback kullanma.

**Tamamlanma kontrolü:** Dashboard tamamen backend verileriyle çalışıyor ve sayfa yenilendiğinde doğru bilgileri gösteriyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Gerçek API yanıtı, boş durum, 401/503 ve re-render senaryolarını React/Playwright testlerine ekle.
- Lighthouse ölçümü T08’e temel olsun; mock fallback üretime sızmasın.


### **T08 — Lighthouse CI ile frontend performansı ve erişilebilirliği ölç (Yeni: Frontend Performance Testing)**

**Bağımlılık:** G24, T02. G30/G33 geldikçe sayfa kapsamı ve eşikler güncellenir.

**Repoda yapılacaklar:**

1. Lighthouse CI CLI'yi root geliştirme bağımlılığı olarak kontrollü sürümle ekle: `npm install -D @lhci/cli`. `package-lock.json` güncellemesini commit et.
2. Proje `type: module` olduğundan yapılandırmayı **`lighthouserc.cjs`** olarak oluştur (CommonJS `module.exports` ile) veya ESM için doğru biçimi kullan.
3. Root'ta `npm run build` ile Vite üretim build'ini oluştur. Lighthouse'un yalnızca build edilmiş uygulamayı ölçmesini sağla.
4. Giriş/karşılama gibi erişilebilir sayfaları ölç. Korumalı dashboard ölçümü için auth emülatörü/staging test oturumu kullanılmalı; private PDF/health data içeren raporları herkese açık geçici depolamaya yükleme.
5. Performance, Accessibility ve Best Practices sonuçlarını topla. İlk sonuçları baseline kabul et; keyfî “mutlaka 100” eşiği konmasın.
6. `.github/workflows/lighthouse.yml` veya `ci.yml` altında Lighthouse job'u ekle; ilk aşamada rapor üret, eşikler kararlı hâle geldiğinde PR'da gerekli kontrol yap.
7. Rapora erişim için GitHub Actions artifact kullan; herkese açık `temporary-public-storage` yolunu hassas raporlar için seçme.
8. G25/G30/G33 tamamlandıkça takvim, chart, mobil ve dashboard yüklenme sorunlarını ölçümlerle doğrula.

**Başlangıç `lighthouserc.cjs` örneği** (HTML üretim build'ini analiz eder):

```javascript
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      numberOfRuns: 3,
    },
    assert: {
      assertions: {
        'categories:performance': ['warn', { minScore: 0.7 }],
        'categories:accessibility': ['warn', { minScore: 0.8 }],
      },
    },
    upload: { target: 'filesystem', outputDir: './lhci-reports' },
  },
};
```

**Not:** Bunlar önce uyarı üreten **örnek başlangıç eşikleridir**, kabul edilmiş Healthora hedefleri değildir. `staticDistDir` ile ölçülen SPA yüklemesi bütün korumalı ekranları test etmez; gerçek ekranlar için ayrı auth'lu senaryolar gerekir.

**AI'ya verilecek prompt:**

> Healthora Vite/React uygulamasına Lighthouse CI ekle. ESM repository nedeniyle uygun `lighthouserc.cjs` dosyasını oluştur, Vite build sonrası Lighthouse çalıştır, raporları özel GitHub Actions artifact'ine kaydet. Public ekranlarda ilk baseline'ı ölç; auth gerektiren dashboard için güvenli ayrı test setup planı yaz. Ölçmediğin ekranı ölçülmüş gibi gösterme, rastgele sert eşiklerle workflow'u kırma.

**Tamamlanma kontrolü:** Frontend için tekrarlanabilir Lighthouse raporu var; performans/erişilebilirlik gerilemesi takip edilebiliyor.

### **G25 — Görsel progress tracker ve kilo grafiğini geliştir**

**Bağımlılık:** G17, G21, G22, G24

**Yapılacaklar:**

- Günlük uyum durumlarını gösteren görsel progress tracker oluştur.
- Son 7 günlük uyum geçmişini göster.
- 21 günlük plan döngüsündeki uyum durumlarını görselleştir.
- Mevcut streak'i belirgin bir kartta göster.
- Kilo geçmişini tarihli grafik olarak çiz.
- Güncel kilo, hedef kilo ve başlangıç kilosunu anlamlı şekilde göster.
- Ölçüm olmayan günler için sahte kilo üretme.
- Mobil uyumlu grafik ve kartlar oluştur.

**Tamamlanma kontrolü:** Kullanıcının günlük uyum ve kilo ilerlemesi doğru, anlaşılır ve dinamik şekilde görselleştiriliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Ölçüm olmayan günler, aynı gün çoklu ağırlık, 7/21 günlük uyum, streak ve mobil görünüm için test ekle.
- Lighthouse ve Playwright mobil sonuçlarında regresyon oluşturmamalı.


### **G26 — Kan tahlili PDF açıklama backend'ini geliştir (U5 — PDF)**

**Bağımlılık:** G10, G15 ve G05'in PDF sözleşmesiyle ilgili kısmı.

**Yapılacaklar:**

- `POST /api/v1/conversations/:id/pdf-insights` oluştur.
- Dosyanın gerçek PDF formatında olduğunu doğrula.
- Dosya boyutu ve sayfa sayısı sınırlarını uygula.
- PDF'yi geçici olarak gerçek AI servisine gönder.
- AI'dan açıklama al.
- Açıklamayı ilgili sohbette assistant mesajı olarak sakla.
- Başarı, hata ve timeout durumlarında geçici dosyaları temizle.
- Kalıcı PDF veya kan sonucu tablosu oluşturma.
- Hatalı ve okunamayan PDF'lere uygun hata döndür.

**Tamamlanma kontrolü:** PDF gerçek AI servisiyle açıklanıyor; açıklama saklanırken orijinal dosya kalıcı olarak tutulmuyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Yanlış MIME / magic bytes, bozuk PDF, limit aşımı, 502/504, silinmiş sohbet, yetkisiz istek ve temp dosya cleanup testleri ekle.
- Sentetik PDF kullan; orijinal dosya veritabanında veya logda kalmamalı.


### **G27 — Add PDF upload to the chat screen and make PDF analysis production-ready (updated)**

**Dependencies:** G19, G26

**Note:** This task also covers the G26 backend gaps found in live use. Coordinate backend changes with the G26 owner (@tahaufkun). The existing `task/issue-57-g27` branch is behind `main` and will conflict in `AssistantChat.jsx`. Rebase it onto `main` or move the needed parts to a new branch first.

**Tasks:**

**A. Configuration and resilience (backend)**
- Make PDF analysis work without having to set `G26_PDF_INSIGHTS_ENABLED=true` separately. Preferred: enable it by default when `GEMINI_API_KEY` is set. Alternative: if the flag stays off, log a clear startup warning and show "PDF analysis is disabled on this server" in the frontend.
- Move the PDF Gemini adapter to the shared generator (`createGeminiStructuredGenerator`) so it gets the fallback model chain, the 429 cooldown, minimal thinking and the `AI_RATE_LIMITED` mapping. Keep the 30-second total deadline.
- Align the route path with the contract. Chat lives under `/api/v1/ai/conversations/...` but PDF uses `/api/v1/conversations/:id/pdf-insights`. Move the PDF route under `/ai/` or keep the old path as an alias, and record the chosen path in `API_CONTRACT.md`.

**B. Layout-independent test reader (backend worker)**
- **Rebuild rows:** read pdf.js `getTextContent` items with their positions. Group items into rows by page and y coordinate (with a tolerance based on font height), then sort by x. Keep the existing EOL-based lines as a second view.
- **Normalize:** apply NFKC. Use Turkish-aware case folding (İ→i, I→ı). Strip accents for matching. Unify µ/μ/u and ³/^3. Accept decimal commas.
- **Find labels anywhere:** a label does not need to start the row; it may follow a row number or carry an abbreviation in parentheses (for example `1  HEMOGLOBİN (HGB)`). Use word boundaries and match the longest label first ("Hemoglobin A1c" before "Hemoglobin").
- **Require result evidence:** a numeric result must follow the label in the same row. Accept `<`, `>`, `≤` and H/L/High/Low flags. If the label and value fall on separate lines, also check the next row.
- **Exclude dates and identifiers:** numbers shaped like dates or long identifiers do not count as results. Header and description rows without a value do not count either. Keep the existing "no numeric result, no match" tests.
- **Expand the catalog:** add common Turkish lab names, for example Açlık kan şekeri/AKŞ, Hemogram, Total kolesterol, HDL/LDL kolesterol, Serbest T4/sT4, 25-OH Vitamin D, ALT (SGPT), AST (SGOT), GGT, BUN and Sedimantasyon. Write English and Turkish catalog text for any new analyte.
- **Output:** the worker still returns only distinct catalog IDs. Values, units, ranges and PDF text never leave the worker.
- **Optional AI row matching:** `PDF_AI_ROW_MATCHING_ENABLED`, off by default. When enabled, rows that the local reader did not recognise and that contain a number are sent to AI under these rules:
  - Rows with personal data (name, national ID, birth date, protocol, patient, doctor, phone, address) are dropped.
  - Every digit is masked as `#`.
  - Gemini output is limited to catalog IDs with an enum schema.
  - Before enabling it, update "Transient PDF v1" in `AI_CONTRACT.md` and record the team's approval.
- **Error messages:** give users distinct, clear messages for an encrypted PDF, exceeding the 10-page limit, and finding no supported test.

**C. Chat interface (frontend)**
- Add a keyboard-accessible PDF picker and a drag-and-drop area to the chat screen.
- Show upload states: uploading, analysing, done, error.
- Check the file type (`.pdf` extension and `%PDF-` signature) and the 5 MB limit in the client before sending. Uploads must work even when the browser sends no MIME type.
- If no conversation is selected, create one automatically during the upload.
- Show a distinct, clear message for each possible server error code: 413, 415, 422 (layout, pages, encrypted), 429 (`AI_RATE_LIMITED`), 502, 503 (`PDF_INSIGHTS_UNAVAILABLE`) and 504.
- Show the AI explanation as an assistant message, with a temporary client-side note ("PDF uploaded") marking the upload. The note is not stored.
- The explanation must be readable again from the chat history after a page reload.
- Keep the history refresh after an unconfirmed upload (fix `edc8cda` on the existing branch).

**Completion check:** Users can upload text-based lab PDFs in different layouts and see explanations of the recognised tests in the chat. For an unrecognised or invalid file, they get a message that tells them what to do. It works end to end on Railway staging with the Tier 1 key, without any extra hidden flag.

**Additional automated test and CI acceptance:**
- **Positioned synthetic PDF generator:** extend `test/helpers/pdf-fixture.js` to write several text items at x/y positions. The current generator writes one line, so it cannot test tables.
- **Reader tests** (all with synthetic data):
  - Single-line layout; multi-column table; label and value on separate lines.
  - Upper-case Turkish labels ("HEMOGLOBİN", "GLUKOZ"); decimal comma; `<0,5` and H/L flags; a table split across pages.
  - A header or description row without a value must not match. Date-like and national-ID-like numbers must not count as results. "Hemoglobin A1c" and "Hemoglobin" must be recognised separately.
- **Worker privacy test:** in no scenario do values, units or personal data leave the worker. The provider stub request contains only IDs and the locale. With AI matching enabled, only masked rows are sent.
- **Adapter tests:** fallback to another model, `AI_RATE_LIMITED` on 429, and the 30-second deadline.
- **Frontend tests (Vitest):** valid and invalid format, oversized file, failed upload, a specific message for each error code, the AI explanation, and only text history after a reload.
- **E2E tests (Playwright):** upload and reload scenarios with synthetic PDFs generated during the test. Artifacts must contain no real PDF or sensitive health information.
- **Live validation:** make at least one successful upload on Railway staging with a synthetic table-layout PDF and attach the result to the PR.

**Out of scope:** scanned (image) PDFs and OCR. Interpreting whether values are normal or abnormal is also out of scope; the product does not give medical interpretations or generate reference ranges.


### **G28 — AI güvenlik ve içerik kontrollerini tamamla**

**Bağımlılık:** G15, G18, G26

**Yapılacaklar:**

- Kullanıcı mesajlarını ve AI cevaplarını uygun format açısından doğrula.
- Açıkça zararlı veya uygulama kapsamı dışında kalan talepler için AI ekibiyle güvenli yanıt davranışını test et.
- PDF içindeki prompt injection girişimlerinin sistem talimatı olarak uygulanmasını engelleyecek kontrolleri uygula.
- AI'ın tıbbi teşhis veya doğrulanmamış sağlık iddialarını kesin bilgi gibi sunmamasını sağlamak için servis davranışını doğrula.
- Mesaj ve dosya sınırlarını uygula.
- Rate limiting ve timeout kontrollerini tamamla.
- API key, Firebase token ve PDF içeriğinin loglara yazılmadığını doğrula.

**Tamamlanma kontrolü:** AI ve PDF akışları geçersiz girdilere, servis hatalarına ve kötüye kullanım girişimlerine karşı gerekli kontrollere sahip.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Zararlı/yanlış yönlendirici PDF metni, prompt injection, rate limit, güvenli hata ve kaynak uydurma senaryolarını test et.
- Uygulama seviyesi güvenlik testi T09’a beslensin; SonarQube temizliği bu testlerin yerine geçmez.


## **AŞAMA 5 — Frontend/backend entegrasyonu ve sistem testleri**

### **G29 — Backend modüllerini tek Express uygulamasında birleştir**

**Bağımlılık:** G08, G09, G10, G12, G13, G15, G16, G18, G22, G23, G26

**Yapılacaklar:**

- Bütün backend route'larının tek uygulamada kayıtlı olduğunu doğrula.
- Ortak authentication middleware'in bütün korumalı endpoint'lerde kullanıldığını kontrol et.
- CORS ve hata yönetimini kontrol et.
- Ortak environment yapılandırmasını tamamla.
- API sözleşmeleri ile implementasyonları karşılaştır.
- Gereksiz route, tekrar eden iş mantığı veya çakışan modül bırakma.
- Canlı database'i sıfırlamadan bütün backend modüllerini birlikte çalıştır.

**Tamamlanma kontrolü:** Bütün temel backend özellikleri tek Express uygulaması üzerinden çalışıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Her route için auth, API hata formatı, CORS, 404 davranışı ve config testi ekle.
- T05 entegrasyon suite ve T09 güvenlik kontrolleri birlikte koştuğunda başarılı olmalı.


**Not:** Bu görev son toplu doğrulamadır. Hazır modüllerin route entegrasyonunu G29'a kadar bekletmeyin; küçük ve kontrollü PR'larla daha önce birleştirin.

### **T09 — Uygulama güvenliği, bağımlılık, secret ve OWASP kontrollerini ekle (Yeni: Security Testing)**

**Bağımlılık:** G28, G29, T04, T05. H2 ve U2'den itibaren küçük security testleri erken yazılabilir; bu görev kapsamlı kapanış kontrolüdür.

**Amaç:** SonarQube'de uyarı çıkmaması, yetkisiz bir kullanıcının başkasının planını okuyamayacağını **kanıtlamaz**. Uygulamanın davranışını ve bağımlılıklarını ayrıca test et.

**Repoda yapılacaklar:**

1. `tests/security/` veya `backend/test/security/` dizini aç; kritik API sahiplik senaryolarını otomatikleştir.
2. Şunları test et: token eksik/bozuk/süresi dolmuş, sahte `userId`, başka kullanıcının plan/ölçüm/sohbet kaydına erişim (IDOR), 404/401 sınırları, injection payload'ları, XSS yansıtma, request size ve rate limit.
3. PDF upload için gerçek dosya türü, bozuk PDF, çok sayfalı/büyük PDF, geçici dosya kalıntısı ve prompt injection senaryolarını sentetik örneklerle test et.
4. Root ve backend için **ayrı ayrı** `npm audit --audit-level=high` çalıştır. Ağ veya registry hatasını “açık yok” diye raporlama; kritik bulguları sürüm/uyumluluk denetimiyle çöz. `npm audit fix --force` çalıştırma.
5. GitHub secret scanning (uygunsa) ve Gitleaks gibi secret taraması kur. Gerçek secret veya gerçek sağlık verisi test fixture'ına eklenmesin.
6. `.github/workflows/security.yml` oluştur. Hızlı dependency/secret/auth kontrolleri her PR/push'ta; OWASP ZAP Baseline **pasif** taraması manuel/gece ve yalnızca staging'de çalışsın. Aktif saldırı taramasını izinsiz üretim ortamına bağlama.
7. Workflow `permissions` minimum olsun; untrusted PR koduyla production token/AI API secret erişimi karıştırılmasın. Üretilen bulgu raporlarında hassas içerik maskele.
8. Bulunan riskleri `docs/testing/SECURITY_REPORT.md` içinde risk, etkilenen akış, tekrar üretme, düzeltme ve test sonucu olarak raporla. SonarQube ile duplicate bulguları ilişkili kaydet.
9. Önemli kural: **SAST, SCA, secret scanning, API authorization ve DAST birbirinden farklıdır**; birini kurmak diğerini tamamlanmış saydırmaz.
10. Assign a team owner for the course-approved, authorized penetration assessment. Record its scope, outcome, and finding and remediation status in the existing security report. Label passive scan evidence separately.

**Yerel ilk kontroller:**

```bash
npm audit --audit-level=high
npm audit --prefix backend --audit-level=high
npm test --prefix backend
```

**AI'ya verilecek prompt:**

> Healthora için `security.yml` ve uygulama güvenlik testleri geliştir. Firebase auth, kullanıcı sahipliği/IDOR, SQLi/XSS, request limit/rate limit ve transient PDF dosya temizliği testlerini API üzerinde uygula. Root+backend `npm audit`, secret scanning ve staging'e kısıtlı pasif OWASP ZAP Baseline kontrolleri ekle. SonarQube'yi tek güvenlik testi gibi sunma. Production'a saldırgan test yapma. Bulgu kanıtlarını ve düzeltme durumunu raporla; başarısız kontrolleri atlama.

**Tamamlanma kontrolü:** Kritik uygulama güvenlik senaryoları, dependency ve secret kontrolleri otomatik çalışıyor; çözülmemiş yüksek riskler yayını engelliyor.

### **G30 — Frontend ekranlarını tek uygulamada birleştir**

**Bağımlılık:** G11, G14, G19, G20, G21, G24, G25, G27

**Yapılacaklar:**

- Giriş ve kayıt ekranlarını uygulama akışına bağla.
- Onboarding ekranını bağla.
- Dashboard, takvim ve progress tracker ekranlarını birleştir.
- Profil, kilo ve hedef ekranlarını navigasyona ekle.
- AI chat, plan önerisi ve PDF ekranlarını bağla.
- Sayfalar arasında gezinme ve oturum durumunu kontrol et.
- Eski demo bypass veya sahte veri davranışlarını kaldır.

**Tamamlanma kontrolü:** Kullanıcı bütün ana özelliklere tek uygulamadan, akış bozulmadan ulaşabiliyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Tam ekran navigasyonu ve auth yönlendirmeleri Playwright E2E altında çalışsın.
- Dev mock/bypass üretim bundle’ında bulunmasın.


### **G31 — Backend sınır durumlarını ve veri güvenliğini test et**

**Bağımlılık:** G28, G29

**Yapılacaklar:**

- İki farklı kullanıcıyla veri sahipliği kontrollerini yap.
- Aynı planın tekrar kaydedilmesini test et.
- Aynı gün iki Evet/Hayır isteğini test et.
- Plan değişimi ve check-in çakışmalarını test et.
- 21, 22 ve 43. gün hesaplarını doğrula.
- Arşivlenmiş planların geçmiş tarihlerini kontrol et.
- Yanlış veri, hatalı token ve AI timeout senaryolarını test et.
- Database transaction başarısızlığında yarım kayıt kalmadığını kontrol et.

**Tamamlanma kontrolü:** Kritik backend ve veri güvenliği senaryoları başarılı.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Orijinal sınır durumlarına ek olarak T05’in gerçek SQL entegrasyon testlerinin CI’da geçtiğini kanıtla.
- Önemli authorization/transaction testleri ve T09 güvenlik senaryoları sonuç raporunda işaretli olmalı.


### **G32 — Frontend uçtan uca kullanıcı testlerini yap**

**Bağımlılık:** G29, G30

**Yapılacaklar:**

- Yeni kullanıcı kaydı ve giriş işlemlerini test et.
- Profil ve kilo kaydetmeyi test et.
- Hedef belirleme ve güncellemeyi test et.
- AI sohbeti ve plan önerisi akışını test et.
- Plan kaydetme ve etkinleştirmeyi test et.
- Takvim ve günlük Evet/Hayır akışını test et.
- Streak ve kilo ilerlemesi görünümlerini doğrula.
- PDF yükleme ve AI açıklamasını test et.
- Yeniden girişten sonra verilerin korunduğunu doğrula.
- Eski kapsamla çelişen testleri yeni ürün kapsamına göre güncelle.

**Tamamlanma kontrolü:** Gerçek kullanıcı senaryoları frontend'den backend'e kadar sorunsuz çalışıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Orijinal kullanıcı yolculuğunu T06 Playwright suite içinde otomatikleştir ve her push/PR’da çalıştır.
- Tarayıcı testleri izole auth/database ve mock AI ile deterministik olmalı; gerçek AI smoke testi ayrıca staging’de yapılmalı.


### **G33 — Mobil tasarımı, erişilebilirliği ve son arayüz düzenlemelerini tamamla**

**Bağımlılık:** G30

**Yapılacaklar:**

- Telefon, tablet ve masaüstü görünümlerini test et.
- Takvim ve grafiklerin küçük ekranlarda kullanılabilir olmasını sağla.
- Taşan bileşenleri ve okunamayan metinleri düzelt.
- Form hata mesajlarını ve loading durumlarını iyileştir.
- Klavye erişimi ve form etiketlerini kontrol et.
- Türkçe/İngilizce arayüz tutarlılığını sağla.
- Gerçek kullanıcıya eski mock verilerin gösterilmediğini son kez doğrula.

**Tamamlanma kontrolü:** Bütün temel ekranlar mobil ve masaüstünde kullanılabilir, tutarlı ve anlaşılır.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- En az bir mobil viewport Playwright testi ve T08 Lighthouse erişilebilirlik/performance ölçümleri ekle.
- Odak, klavye ve form etiketlerine ilişkin bulguları çöz.


## **AŞAMA 6 — Railway dağıtımı ve son teslim**

### **T10 — Production öncesi zorunlu test ve kalite kapısını tamamla (Yeni: Release Quality Gate)**

**Bağımlılık:** T03, T04, T05, T06, T07, T08, T09, G31, G32, G33. G34 production yayını bundan sonra yapılır.

**Amaç:** Kodun çalıştığı kadar güvenli, ölçülmüş ve yayınlanabilir olduğu da kontrol edilmeden production'a çıkmamak.

**Repoda ve dağıtım sürecinde yapılacaklar:**

1. `docs/testing/RELEASE_CHECKLIST.md` oluştur; release commit SHA'sı ve zorunlu GitHub Actions sonuçlarını yaz.
2. **Her push/PR için zorunlu:** frontend lint/test/build, backend test, T05 gerçek SQL integration, T06 Playwright kritik E2E, T04 SonarQube Quality Gate, T09 hızlı güvenlik/dependency/secret kontrolleri.
3. **Release öncesi ayrıca:** T07 k6 staging performans testi, T08 Lighthouse ölçüm sonuçları, T09 staging pasif güvenlik taraması ve bulgu değerlendirmesi.
4. Başarısız veya hiç çalışmamış test “başarılı” sayılmasın. “Flaky” testlerin nedenini çöz, `skip`, `continue-on-error`, keyfî kapsam daraltma ile yeşil yapma.
5. Kritik/high güvenlik sorunları ve sözleşmeye aykırı veri sahipliği/transaction hataları giderilmeden yayına izin verme; bilinen düşük riskler açık takip kaydıyla belgelensin.
6. `main` Ruleset üzerinde işleyen exact job/check adlarını doğrula. Fork PR/secret kısıtları ve pending status check sorunları çözümlenmiş olsun.
7. Railway production yayınının yalnızca başarılı, gözden geçirilmiş **aynı commit SHA** üzerinden yapılmasını sağla; Railway GitHub otomatik prod deploy açıksa kalite kapısını atlamaması için onaylı deploy/promote süreci kur.
8. DB yedek/geri dönüş yöntemi, migration inceleme, secret yönetimi, staging-prod ayrımı, kısa production smoke test planı ve olası rollback prosedürünü ekle.
9. Son kanıtları CI/SonarQube/Lighthouse/k6/Security run URL'leriyle checklist içinde göster.
10. Link the deployment run for the reviewed SHA and the post-deployment UI, liveness and readiness results. Keep deployment approval and the quality gate tied to that SHA.

**AI'ya verilecek prompt:**

> Healthora release için `docs/testing/RELEASE_CHECKLIST.md` yaz. Repo'daki gerçek CI job'larını ve çalışma sonuçlarını incele. Her push/PR'da gerekli test, build, database integration, Playwright, SonarQube Quality Gate, dependency/secret security kontrolü ile release öncesi k6/Lighthouse/staging güvenlik sonuçlarını koşul olarak belirle. GitHub Ruleset ve Railway deployment sırasını aynı commit SHA'sını baz alacak şekilde tasarla. Yeşil olmayan veya çalışmamış kontrolleri geçmiş gibi gösterme; production verisine dokunma.

**Tamamlanma kontrolü:** Yayına çıkacak commit'in zorunlu kontrolleri gerçekten geçmiş; başarılı kalite kapısı olmadan Railway production dağıtımı yapılamıyor.

### **G34 — Railway üretim dağıtımını tamamla (U7)**

**Bağımlılık:** G06, G29, G30, G31, G32

**Ek zorunlu yayın bağımlılığı:** T10 — Release Quality Gate.

**Yapılacaklar:**

- Backend ve frontend build/start komutlarını son hâline getir.
- Railway production service yapılandırmalarını tamamla.
- PostgreSQL bağlantısını doğrula.
- Firebase Admin ve frontend Firebase yapılandırmalarını kontrol et.
- AI servis bağlantısını Railway ortamında doğrula.
- CORS, HTTPS, public domain ve environment değişkenlerini düzenle.
- Gerekli migration'ların veri kaybı yaratmadan uygulanmasını sağla.
- Test adapter'larını ve geliştirme amaçlı auth bypass'larını kapat.
- Uygulamanın canlı URL üzerinden açılmasını sağla.

**Tamamlanma kontrolü:** Healthora Railway üzerinde gerçek frontend, backend, database ve AI bağlantılarıyla çalışıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- **Ek yayın bağımlılığı: T10**; orijinal G34 bağımlılıklarına ilavedir.
- Production deploy yalnızca başarılı ve gözden geçirilmiş commit üzerinden yapılmalı; migration rollback ve smoke test planı belgelenmeli.
- Run the approved CI-to-Railway deployment for the exact SHA accepted by T10. Record the deployment and verify the UI, `/api/v1/health` and `/api/v1/ready` afterward.
- Apply the release versioning rule in `.AGENTS/CONTRIBUTING.md` and record the approved tag, SHA and short release notes.


### **G35 — Railway üzerinde gerçek uçtan uca testleri tamamla**

**Bağımlılık:** G33, G34

**Yapılacaklar:**

- Canlı uygulamadan kullanıcı kaydı ve giriş yap.
- Profil, kilo ve hedef kaydet.
- AI ile sohbet et ve 21 günlük plan oluştur.
- Planı kaydet ve etkinleştir.
- Takvimde günleri ve öğünleri kontrol et.
- Günlük Evet/Hayır cevabı ver ve streak sonucunu doğrula.
- PDF yükle ve AI açıklamasını kontrol et.
- Uygulama yeniden başlatıldığında kalıcı verilerin korunduğunu doğrula.
- PDF temizliğini ve güvenli log davranışını doğrula.
- Hatalı servis yanıtlarının kullanıcıya anlaşılır şekilde gösterildiğini kontrol et.

**Tamamlanma kontrolü:** Healthora'nın bütün zorunlu özellikleri canlı Railway ortamında çalışıyor.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- Staging’de kapsamlı E2E ve düşük yük güvenlik testlerini; production’da kısa, sentetik veriyle güvenli smoke testini uygula.
- Restart sonrası veri kalıcılığı, `/ready` ve geçici PDF temizliğini gözlemle.


### **G36 — Son teslim ve yayın kontrolünü tamamla**

**Bağımlılık:** G31, G32, G33, G35

**Yapılacaklar:**

- Tamamlanan özellikleri son kez kontrol et.
- Başarılı testleri ve bilinen eksikleri kaydet.
- Kurulum, çalıştırma ve deploy komutlarını belgeye ekle.
- Kullanılan environment değişkenlerini secret değerleri olmadan listele.
- Yayınlanan Git commit'ini kaydet.
- Database yedekleme ve hatalı yayın sonrası geri dönüş yöntemini belirt.
- Başka bir geliştiricinin projeyi yönergelerle çalıştırabildiğini doğrula.
- Canlı Railway bağlantısını ve projenin tamamlanma durumunu teslim et.

**Tamamlanma kontrolü:** Proje gerçek ortamda çalışıyor, zorunlu özellikler doğrulanmış ve başka bir geliştirici tarafından kurulabilir durumda.

**Ek otomatik test ve CI kabulü (mevcut göreve ek):**

- CI, SonarQube, Playwright, k6, Lighthouse ve security run bağlantılarını/raporlarını teslim notuna ekle.
- Kurulum/rollback, test DB izolasyonu, secret rotasyonu ve tekrar üretilebilir test komutlarını belgeye bağla.
- Link one real PR in the AI coding guidelines as evidence of the development workflow, including the AI contribution, human review and test results. Link it to #76 and include TDD evidence from a behavior PR.


## **Paralel çalışma için görev bağımlılık özeti**

Aşağıdaki tablo, görevlerin aynı anda yürütülmesini kolaylaştırmak için hazırlanmıştır. Her satırdaki görevler, kendi bağımlılıkları tamamlanmışsa paralel başlatılabilir.

| Grup                             | Birlikte yürütülebilecek görevler |
| -------------------------------- | --------------------------------- |
| İlk başlangıç                    | G01                               |
| İlk bağımsız işler               | G02, G06, G07                     |
| Ortak bağlantılar hazırken       | G03, G04, G05                     |
| Temel backend modülleri          | G08, G09, G10                     |
| Kullanıcı ve plan özellikleri    | G11, G12, G13, G15                |
| Ana ürün özellikleri             | G14, G16, G17, G18, G19           |
| Frontend ve ilerleme özellikleri | G20, G21, G22, G26                |
| Dashboard ve AI devam işleri     | G23, G27, G28                     |
| Görsel ilerleme ve dashboard     | G24, ardından G25                 |
| Ortak entegrasyon                | G29, G30                          |
| Sistem kontrolleri               | G31, G32, G33                     |
| Üretim yayını                    | G34                               |
| Canlı doğrulama                  | G35                               |
| Son teslim                       | G36                               |

Bu tablo katı bir zaman çizelgesi değil. Örneğin G10 tamamlandığında G15'in diğer bağımlılıkları da hazırsa, G11 veya G12'nin bitmesi beklenmeden AI sohbet bağlantısı geliştirilebilir.

**En kritik nokta:** Altı kişinin aynı anda çalışabilmesi için görevlerin bağımlılıkları kadar dosya sahipliği de önemlidir. Database migration'ları, `backend/src/app.js`, `src/App.jsx` ve ortak `package.json` dosyaları gibi merkezi dosyalar aynı anda birden fazla kişi tarafından düzenlenmemeli.

**Toplam: 36 orijinal G görevi.** Liste U1 sonrasından başlayıp gerçek AI bağlantısı, tamamlanmış frontend, sistem testleri ve Railway üzerinde çalışan son ürüne kadar uzanıyor.


### **CI, güvenlik ve performans görevlerinin bağımlılık özeti**

Bu tablo orijinal G görevlerinin yerini almaz; test altyapısının **hangi anda eklenmesi gerektiğini** gösterir. Bir satırdaki bağımlılıklar tamamlanır tamamlanmaz ilgili T görevine başlanabilir.

| Ek görev | Ön koşullar | Otomatik çalışma / sonraki görev |
| --- | --- | --- |
| T01 — Test durumunu çıkar | G01 | CI öncesi bir defa; sonraki görevler test planına uyar |
| T02 — GitHub Actions CI | T01 | Her `push` ve PR; önce root/backend test+lint+build |
| T03 — GitHub koruma kuralı | T02 | Başarısız kontroller `main` merge'ini engeller |
| T04 — SonarQube | T02 | Güvenli push/PR akışında analiz; Quality Gate T03'e eklenir |
| T05 — SQL integration | G01, T02 | Her `push` ve PR'da gerçek izole SQL testleri |
| T06 — Playwright E2E | G11, T02 | Her `push` ve PR; her ekran geldikçe genişler |
| T07 — k6 backend performance | G06, G23, T05 | Staging'de manuel/gece; release öncesi zorunlu rapor |
| T08 — Lighthouse CI | G24, T02 | Frontend ölçümleri; kalite eşiği kararlaştırılınca zorunlu |
| T09 — Security testleri | G28, G29, T04, T05 | Hızlı testler push/PR; kapsamlı pasif ZAP staging'de |
| T10 — Release Quality Gate | T03–T09, G31–G33 | G34 production dağıtımından hemen önce |

### **Görevler arasında testlerin büyüme kuralı**

- **H2/U2 başladığı gün:** Backend sorumluları mevcut PDF'den devam edebilir; T01/T02/T03/T04/T05 paralel kurulur. U2 için gerçek AI entegrasyonu beklenmez; 21 günlük sentetik JSON yeterlidir.
- **Yeni backend endpoint'i yazıldığında:** Aynı PR'da request validation, auth, ownership, database ve hata durumları testleri eklenir. Sonra T05 suite'e eklenir.
- **Yeni frontend ekranı bağlandığında:** React unit/component testi; kritik kullanıcı akışına girdiyse T06 Playwright testi eklenir.
- **AI veya PDF akışı geliştirildiğinde:** Normal CI deterministik stub kullanır; gerçek AI'ya staging'de sınırlı smoke testi yapılır. Sentetik PDF hariç kişisel belge kullanılmaz.
- **Performans ölçümü:** Uzun k6 yük testi her push'ta koşmaz; T07 staging'de, Lighthouse T08 frontend build/preview üzerinde ölçülür. Yayın öncesi T10 bu sonuçları kontrol eder.
- **G34'e geçerken:** CI + SonarQube + entegrasyon + E2E + güvenlik kontrolleri başarılı, k6/Lighthouse sonuçları kabul edilmiş olmalıdır. Railway production auto-deploy bu kapıyı atlamamalıdır.

### **Repo dosya haritası — yeni test görevlerinin oluşturacağı dosyalar**

```text
Healthora/
├── .github/
│   └── workflows/
│       ├── ci.yml                  # T02: root+backend her push/PR
│       ├── integration.yml         # T05: gerçek SQL testleri (veya ci.yml içinde job)
│       ├── e2e.yml                 # T06: Playwright (veya ci.yml içinde job)
│       ├── sonarqube.yml           # T04: SonarQube Cloud
│       ├── performance.yml         # T07: k6 staging
│       ├── lighthouse.yml          # T08: frontend performansı
│       └── security.yml            # T09: SCA, secret, pasif staging taraması
├── backend/
│   ├── src/                       # Mevcut Express kodu: gereksiz yeniden yazma yok
│   ├── test/
│   │   ├── server.test.js         # Mevcut liveness/readiness testi
│   │   ├── integration/           # T05
│   │   ├── security/              # T09 (alternatif tests/security/)
│   │   └── helpers/               # T05/T09 sentetik fixture'ları
│   └── package.json               # Mevcut backend node --test
├── src/                           # Mevcut React/Vite kodu
├── tests/
│   ├── functional.test.js         # Eski kapsam: T01'de uyarlanacak
│   ├── e2e/                       # T06 Playwright
│   ├── performance/               # T07 k6
│   └── security/                  # T09 (seçilen tek yol)
├── docs/
│   └── testing/
│       ├── TEST_PLAN.md            # T01
│       ├── TEST_DATABASE.md        # T05
│       ├── PERFORMANCE_BASELINE.md # T07
│       ├── SECURITY_REPORT.md      # T09
│       └── RELEASE_CHECKLIST.md    # T10
├── database/migrations/            # Mevcut H1/U1 migration: aynen korunur
├── playwright.config.js           # T06
├── lighthouserc.cjs               # T08; root type:module olduğu için .cjs
├── sonar-project.properties       # T04
├── package.json                   # Mevcut root test/lint/build komutları
└── package-lock.json              # Güncellenen test bağımlılıkları kilitlenir
```

### **AI geliştiriciye her görevde eklenecek ortak talimat**

Bu prompt'u ilgili G veya T görevinin **orijinal görev metninin altına**, görev devredilirken ekleyin. Her görevin tamamını AI'ya vermeye devam edin; sadece kısa başlık göndermeyin.

> **You are working on exactly one task in the existing Healthora repository.** Before changing anything, inspect the actual files and the authoritative `SCOPE.md`, `DECISIONS.md`, `DATA_MODEL.md`, `API_CONTRACT.md`, `AI_CONTRACT.md`. Preserve all working code and the nine-table schema. Do not treat outdated ZIP-internal reports, ER diagrams, old README or old functional specifications as new requirements. Implement the complete task, including every original “Yapılacaklar” item and the additional test/CI acceptance items. Add or update unit tests for business logic, SQL integration tests for persistence and ownership, and Playwright tests when the UI changes. Use isolated test data and mock paid AI calls in routine CI; do not access production Firebase/Supabase or real PDF health data. Run all relevant commands, report actual results; never disable tests, bypass rules or claim an unrun test passed. Do not edit shared `src/App.jsx`, `backend/src/app.js`, migration files or global package configuration unnecessarily. At the end report changed files, behavior, tests, executed commands, failures, PR readiness and any remaining dependencies. If a required third-party setting needs human access, document the exact UI steps rather than pretending it was enabled.

### **Araçların resmî başlangıç kaynakları**

- GitHub Actions / Node.js: https://github.com/actions/setup-node
- GitHub Actions / checkout: https://github.com/actions/checkout
- Playwright CI: https://playwright.dev/docs/ci-intro
- SonarQube official GitHub Action: https://github.com/SonarSource/sonarqube-scan-action
- Grafana k6 thresholds: https://grafana.com/docs/k6/latest/using-k6/thresholds/
- Lighthouse CI: https://github.com/GoogleChrome/lighthouse-ci

**Toplam kapsam:** **46 görev = eksiksiz korunan 36 orijinal G görevi + 10 yeni T görevi.** Bu dosya görev listesidir; CI/performans/güvenlik sistemleri ancak ilgili T görevleri repository'ye uygulanıp başarılı çalıştırıldığında kurulmuş sayılır.
