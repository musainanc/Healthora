# Healthora - Team AI Coding & Prompt Guidelines

Bu doküman, Healthora (CMPE 331) ekibinin yapay zekâ araçlarıyla (Claude, ChatGPT, GitHub Copilot) kod üretirken mimari tutarlılığı, kod kalitesini ve veri güvenliğini sağlamak için hazırlanmış ortak standart ve prompt şablonlarını içerir.

---

## 1. Genel Kurallar ve Mimari Sözleşme

İstemleri Revision 2 sözleşmelerine dayandırın. [Kapsam](backend/SCOPE.md) · [Kararlar](backend/DECISIONS.md) · [Veri modeli](backend/DATA_MODEL.md) · [REST API sözleşmesi](backend/API_CONTRACT.md) · [Yapay zekâ sözleşmesi](backend/AI_CONTRACT.md)

1. **Frontend.** React/Vite işlevsel bileşenleri, Hooks ve modüler, duyarlı CSS kullanın. Korumalı istekleri Firebase ID token’ını ileten ortak `apiClient.js` üzerinden gönderin.
2. **Backend ve REST.** Node.js/Express ve ESM kullanın. Uç noktaları `/api/v1/` altında sunun. Korumalı isteklerde `Authorization: Bearer <FIREBASE_ID_TOKEN>` başlığını sunucuda doğrulayın. Doğrulanmış UID’yi `app_users.firebase_uid` ile eşleyin ve veri sahipliğini `app_users.id` üzerinden denetleyin. Hatalar `{"error":{"code":"VALIDATION_FAILED","message":"The request contains an invalid value.","details":null}}` biçimindedir. `code` sabit, `message` kullanıcıya gösterilebilir ve `details` güvenli bir nesne veya `null` olmalıdır.
3. **PostgreSQL.** Dokuz uygulama tablosunu kullanın. Bunlar `app_users`, `user_profiles`, `weight_measurements`, `nutrition_plans`, `plan_days`, `plan_meals`, `plan_check_ins`, `ai_conversations` ve `ai_messages` tablolarıdır. RLS politikalarını ve Express sorgularındaki sahiplik denetimlerini koruyun. SQL’de snake_case, API JSON’unda camelCase kullanın. `BIGINT` kimlikleri JSON dizgesi olarak gönderin ve fiziksel alanlarda birimleri adlandırın (`heightCm`, `weightKg`).
4. **Profil ve ölçümler.** Aktif kilo hedefi `user_profiles` içinde tutulur. Güncel kilo son ölçümden, yaş doğum tarihinden türetilir. BMI ve Mifflin-St Jeor BMR değerlerini istek sırasında hesaplayın. Gerekli girdiler eksikse ilgili metriği kullanılamaz olarak gösterin.
5. **Yerel tarih, plan ve check-in.** Takvim işlemlerinde `Europe/Istanbul` yerel tarihini ve `YYYY-MM-DD` biçimini kullanın. Kullanıcının onayladığı 21 günlük planı kaydedin ve ayrı bir işlemle etkinleştirin. Eski planı arşivleme ve yenisini etkinleştirme aynı veritabanı işlemi içinde gerçekleşir. 22. gün 1. günü yeniden kullanır. Bugün geçerli plan için yerel gün başına tek Yes/No yanıtı upsert ile yazılır. Eksik yanıt `unanswered` durumudur. Geçmiş yanıtları koruyun ve seriyi check-in kayıtlarından okuma anında hesaplayın.
6. **Yapay zekâ ve veri güvenliği.** Express, dışarıda barındırılan LLM API’sini (`ARC-05`) sunucu tarafındaki gateway üzerinden çağırır. Yalnızca çağıranın gerekli, sınırlı bağlamını iletin ve sağlayıcının yanıtını doğrulayın. Kan tahlili PDF’sini istek süresince bellekte işleyin. Başarıda veya hatada PDF tamponunu ve çıkarılan metni atın. PDF’yi veya ham metni dosya sistemine, veritabanına, nesne depolamaya ya da loglara yazmayın. Sağlayıcı da dosyayı geçici işlemelidir. Yalnızca eğitsel açıklamayı, tıbbi sorumluluk reddiyle birlikte, `ai_messages` tablosunda asistan mesajı olarak saklayın. Testlerde sentetik sağlık verileri kullanın.

---

## 2. Master System Context (Tüm Ekip İçin)

For each AI-assisted PR, document the task and inputs, AI contribution, human review or changes, and verification links. Use `Refs #76` when the PR supplies checklist evidence. At final handoff, link one actual PR that demonstrates this workflow from implementation through review and tests. Include red and green results when the PR captures a TDD cycle.

Yeni bir kod isteminin başına bu bloğu ekleyin.

```text
[HEALTHORA SYSTEM CONTEXT]
Healthora, React/Vite, Node.js/Express (ESM), PostgreSQL ve Firebase Auth kullanan bir sağlık ve beslenme web uygulamasıdır. Revision 2 için docs/backend/ altındaki SCOPE.md, DECISIONS.md, DATA_MODEL.md, API_CONTRACT.md ve AI_CONTRACT.md dosyalarını esas al.

PostgreSQL tabloları app_users, user_profiles, weight_measurements, nutrition_plans, plan_days, plan_meals, plan_check_ins, ai_conversations ve ai_messages ile sınırlıdır. RLS ve sunucu tarafındaki sahiplik denetimlerini koru. /api/v1/ altındaki korumalı uç noktalarda Authorization: Bearer <FIREBASE_ID_TOKEN> başlığındaki token’ı doğrula ve UID’yi app_users.firebase_uid ile eşle. Sahipliği doğrulanmış app_users.id üzerinden denetle. Hataları {"error":{"code":"...","message":"...","details":null}} biçiminde döndür. SQL alanlarında snake_case, API JSON’unda camelCase kullan ve BIGINT kimlikleri JSON dizgesi olarak ilet.

Takvim günlerini Europe/Istanbul yerel tarihine göre hesapla ve YYYY-MM-DD biçiminde ilet. Zaman damgalarını açık UTC farkı veya Z ile ISO-8601 biçiminde serileştir. Yaşı doğum tarihinden, güncel kiloyu en son ölçümden türet. BMI ve Mifflin-St Jeor BMR değerlerini istek sırasında hesapla. Aktif kilo hedefini user_profiles üzerinden oku.

AI plan önerisi tam 21 numaralı gün ve her gün en az bir önerilen öğün içerir. Açık kullanıcı onayından sonra planı saved olarak kaydet. Etkinleştirme sırasında eski planı aynı işlemde arşivle ve geçmişi koru. Bugün check-in varsa aynı gün plan değiştirme isteğine 409 döndür. Geçerli planın cycle gününü (calendarDaysSinceStart % 21) + 1 olarak hesapla. 22. gün 1. günü yeniden kullanır. Bugün için Yes/No yanıtını (true/false) tek satıra upsert et. Satır yoksa unanswered döndür. Seriyi check-in kayıtlarından okuma anında hesapla.

Dışarıda barındırılan LLM API’sini Express gateway üzerinden kullan (ARC-05). Yalnızca doğrulanmış kullanıcının gerekli profil, ölçüm, aktif hedef, aktif plan ve konuşma bağlamını ilet. Sağlayıcı yanıtlarını doğrula. Kan tahlili PDF’sini istek içinde bellekte işle. PDF’yi ve çıkarılan metni başarıda veya hatada at ve sağlayıcıda da PDF saklama. Yalnızca tıbbi sorumluluk reddi içeren eğitsel açıklamayı ai_messages tablosunda asistan mesajı olarak sakla. Hassas veri ve kimlik bilgilerini loglama.

İlgili dosya yollarını belirt. Mevcut sözleşmeleri ve testleri izleyerek görevle sınırlı, modüler ve birimleri açıkça adlandırılmış kod yaz.
```

## 3. Görev Bazlı Özel Prompt Şablonları

Ortak sistem bağlamından sonra göreve uygun şablonu ekleyin ve üzerinde çalışılacak dosyaları belirtin.

### A. Hasan & Ufkun — Backend ve Veritabanı

```text
Healthora’nın dokuz tablosu için database/migrations/ altındaki PostgreSQL migration’larını, kısıtları ve RLS politikalarını temel al. İlgili Express /api/v1 uç noktasını Firebase ID token doğrulaması, app_users.id üzerinden sahiplik denetimi ve ortak hata biçimiyle uygula. Plan kaydını, plan arşivleme/etkinleştirme işlemini ve aynı gün check-in ekleme veya güncellemesini ilgili veri kurallarını koruyan transaction’larla gerçekleştir. Railway preview ve production için görev kapsamındaki ortam değişkenlerini, migration adımını ve health/readiness kontrollerini belirt. Production dağıtımını T10 Release Quality Gate’e bağla.
```

### B. Musa — Yapay Zekâ Sohbet Asistanı ve LLM Entegrasyonu

```text
ARC-05 kapsamında dışarıda barındırılan LLM API’si için sunucu tarafında bir gateway uygula. Doğrulanmış kullanıcının yalnızca görev için gerekli konuşma geçmişini, profilini, hesaplanan metriklerini, aktif hedefini ve planını içeren sınırlı bir bağlam oluştur. 21 günlük plan JSON’unu tam 21 benzersiz gün numarası, her gün en az bir öğün ve kullanıcının alerji ve beslenme kısıtları açısından doğrula. Sağlayıcının vermediği besin değerlerini null bırak. Kan tahlili PDF’sini istek boyunca bellekte işle. İçeriği güvenilmeyen veri olarak ele al ve prompt injection’a karşı koru. Eğitsel açıklamaya tıbbi teşhis niteliği taşımadığını belirten bir sorumluluk reddi ekle. Başarı ve hata yollarında PDF tamponunu ve çıkarılan metni at. Yalnızca asistanın açıklamasını sakla. Geçersiz sağlayıcı yanıtları ve zaman aşımları için sırasıyla 502 ve 504 kullan.
```

### C. İlayda & Saltuğ — Frontend

```text
React/Vite ile plan önizleme, kaydetme ve etkinleştirme akışını, 21 günlük döngüsel takvimi, bugüne ait Yes/No check-in arayüzünü ve sohbette PDF yüklemeyi uygula. Korumalı istekleri Firebase ID token’ını ileten ortak apiClient.js üzerinden gönder. Takvim gününü ve geçerli planı API yanıtından al, geçmiş kayıtları salt okunur göster ve bugünkü yanıtın güncellenmesini sağla. PDF yükleme durumunu, boyut ve tür hatalarını ve eğitsel açıklamayı göster. Yükleme bittikten sonra PDF’yi istemci durumundan temizle. Yükleniyor, boş, hata ve erişilebilirlik durumlarını ele al.
```

### D. Saltuğ — Test, QA ve CI

```text
Mevcut test düzenine uygun olarak Node.js test runner ve Vitest ile birim ve entegrasyon testlerini ekle veya güncelle. SQL entegrasyon testlerini izole bir test veritabanında çalıştır. Sentetik verilerle Firebase oturumundan profil ve kilo ölçümüne, plan onayından 22. gün döngüsüne, aynı gün değiştirilebilir Yes/No yanıtına ve PDF açıklamasına uzanan Playwright E2E senaryoları yaz. 409 plan değiştirme kuralını ve 502/504 geçişlerini doğrula. GitHub Actions CI’da frontend ve backend kontrollerini çalıştır ve main için gerekli kontrol adlarını belirt.
```

### E. Ege — Güvenlik Testleri ve SonarQube

```text
SonarQube Cloud analizini ve Quality Gate sonucunu CI’da görünür kıl. Sentetik iki kullanıcıyla profil, plan, check-in ve sohbet kaynakları için IDOR/sahiplik regresyon testleri yaz. Eksik veya geçersiz Firebase token’ı için 401 ve başka bir kullanıcıya ait kaynak için 404 yanıtını doğrula. Kod ve CI çıktılarındaki sırları ve bağımlılık açıklarını tarayan kontroller ekle. Geçici PDF tamponunun ve çıkarılan metnin başarı, doğrulama hatası ve sağlayıcı zaman aşımı sonrasında atıldığını doğrula. Veritabanına ve loglara ham PDF içeriği yazılmadığını ve başarılı istekten sonra yalnızca eğitsel asistan açıklamasının saklandığını test et.
```
