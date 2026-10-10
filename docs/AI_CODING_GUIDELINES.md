# Healthora - Team AI Coding & Prompt Guidelines

Bu doküman, Healthora (CMPE 331) ekibinin yapay zeka araçlarıyla (Claude, ChatGPT, GitHub Copilot) kod üretirken mimari tutarlılığı, kod kalitesini ve veri güvenliğini sağlamak için hazırlanmış ortak standart ve prompt şablonlarını içerir.

---

## 1. Genel Kurallar ve Mimari Sözleşme
Her yapay zeka aracına verilen istemlerde (prompt) aşağıdaki ortak kurallar varsayılan olarak geçerlidir:
1. **Frontend Standardı:** React (Vite tabanlı), Functional Components ve Hooks (`useState`, `useEffect`). Modüler ve responsive CSS.
2. **Backend Standardı:** Node.js, Express.js (REST API, ESM `import` sözleşmesi). Tüm endpoint'ler `/api/v1/` ön ekiyle başlamalıdır.
3. **Veritabanı Standardı:** PostgreSQL (ilişkisel tablolar) ve RAG için `pgvector` eklentisi.
4. **İsimlendirme & Birimler:** Değişkenlerde açık fiziksel birimler kullanılmalıdır (`weightKg`, `targetCaloriesKcal`, `vitaminCMg`).
5. **Güvenlik & Sorumluluk:** Hassas kullanıcı sağlık verileri asla açık loglanamaz (`console.log`). Yapay zeka çıktılarında "tıbbi teşhis değildir" sorumluluk reddi zorunludur.

---

## 2. Master System Context (Tüm Ekip İçin)
*Yeni bir kod istemi yazarken mesajınızın en başına bu bloğu yapıştırın:*

```text
[HEALTHORA SYSTEM CONTEXT]
Proje: Healthora - Kişiselleştirilmiş Sağlık ve Beslenme Web Uygulaması.
Teknoloji: React (Vite), Node.js/Express, PostgreSQL, Firebase Authentication.
Gereksinim: Kodları temiz, modüler, açık birimli değişkenlerle (örn: heightCm, weightKg) ve SOLID prensiplerine uygun yaz. Sadece ilgili dosyanın kodunu ve dosya yolunu ver.

3. Görev Bazlı Özel Prompt Şablonları
A. Saltuğ (Ana Sayfa & UI Taslağı)
Prompt:

"[HEALTHORA SYSTEM CONTEXT]

Healthora uygulaması için modern, ferah (yeşil ve nötr tonlar) ve responsive bir ana sayfa (Dashboard/Home) taslağı oluştur. Sayfada kullanıcıyı karşılayan bir karşılama kartı, günlük su/kalori özeti widget'ları ve henüz çalışmayan özellikler için estetik placeholder kartlar bulunsun. React bileşen kodunu ve CSS stillerini ayrı olarak ver."

B. Hasan & Ufkun (Veritabanı Şeması & Express API)
Prompt:

"[HEALTHORA SYSTEM CONTEXT]

PostgreSQL üzerinde kullanıcı profili, günlük besin tüketimi ve mineral/vitamin hedeflerini tutacak normalize edilmiş SQL şemasını oluştur. İleride AI/RAG embedding'leri için pgvector alanını (embedding vector(1536)) destekleyecek şekilde tasarla. Express.js için temel CRUD endpoint örneklerini ekle."

C. İlayda (Beslenme Kuralları, Vitamin/Mineral Tablosu)
Prompt:

"[HEALTHORA SYSTEM CONTEXT]

Healthora kural motoru için mikro besin (vitamin/mineral) eksikliklerinde önerilecek besin alternatiflerini ve vejetaryen/vegan/keto kısıtlamalarını içeren yapılandırılmış bir JSON veri modeli oluştur. Örneğin C vitamini eksikliğinde sadece narenciye değil, biber ve brokoli gibi zengin kaynakları da makro/mikro değerleriyle (mg/100g) listele."

D. Musa (LLM Gateway & RAG Altyapısı)
Prompt:

"[HEALTHORA SYSTEM CONTEXT]

Qwen 2.5 / Gemma modellerine OpenAI uyumlu REST API (Ollama veya bulut servisi) üzerinden güvenli istek atacak bir LLM Gateway servisi tasarla. Sistem promptunda prompt injection koruması ve katı 'tıbbi teşhis koymama' sistem talimatı bulunsun. Girdi ve çıktıları JSON formatında doğrula."

E. Ege (Kimlik Doğrulama & Oturum Yönetimi)
Prompt:

"[HEALTHORA SYSTEM CONTEXT]

Firebase Authentication (Email/Password) kullanarak kullanıcı kaydı, girişi ve oturum kontrolü sağlayan güvenli bir auth servisi ve state yönetimi kurgula. US-01 gereksinimine uygun olarak güçlü şifre (en az 8 karakter, büyük-küçük harf, rakam) doğrulama kurallarını dahil et."