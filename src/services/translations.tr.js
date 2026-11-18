export default {
  "common": {
    "language": "Dil",
    "unavailable": "Bilgi kullanılamıyor",
    "member": "Healthora üyesi",
    "email": "E-posta",
    "password": "Şifre",
    "demo": "Demo",
    "comingSoon": "Yakında",
    "logout": "Çıkış Yap",
    "loggingOut": "Çıkılıyor…",
    "kcalPerDay": "kcal/gün"
  },
  "auth": {
    "loginTitle": "Tekrar Hoş Geldiniz",
    "loginSubtitle": "Kişisel sağlık ve beslenme takip panelinize erişin",
    "registerTitle": "Hesap Oluşturun",
    "registerSubtitle": "Veriye dayalı sağlıklı yaşam yolculuğunuza adım atın",
    "login": "Giriş Yap",
    "loggingIn": "Giriş Yapılıyor...",
    "register": "Kayıt Ol",
    "registering": "Hesap Oluşturuluyor...",
    "registerLink": "Kayıt Olun",
    "loginLink": "Giriş Yapın",
    "noAccount": "Hesabınız yok mu?",
    "haveAccount": "Zaten hesabınız var mı?",
    "emailPlaceholder": "ornek@healthora.com",
    "registerEmailPlaceholder": "adiniz@healthora.com",
    "passwordPlaceholder": "En az 8 karakter",
    "passwordHint": "Büyük harf, küçük harf ve rakam kullanın.",
    "confirmPassword": "Şifre Tekrarı",
    "confirmPlaceholder": "Şifrenizi tekrar girin",
    "showPassword": "Şifreyi göster",
    "hidePassword": "Şifreyi gizle",
    "showPasswords": "Şifreleri göster",
    "hidePasswords": "Şifreleri gizle",
    "forgotPassword": "Şifremi unuttum",
    "sending": "Gönderiliyor...",
    "checkingSession": "Oturum kontrol ediliyor…",
    "resetConfirmation": "Bu e-posta adresiyle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi.",
    "accountCreated": "Hesabınız oluşturuldu.",
    "invalidCredential": "E-posta adresi veya şifre hatalı.",
    "loginFailed": "Giriş yapılamadı. Lütfen tekrar deneyin.",
    "registerFailed": "Hesap oluşturulamadı. Lütfen tekrar deneyin.",
    "resetFailed": "Şifre sıfırlama bağlantısı gönderilemedi. Lütfen tekrar deneyin.",
    "emailInUse": "Bu e-posta adresi zaten kullanımda.",
    "logoutFailed": "Çıkış yapılamadı. Lütfen tekrar deneyin.",
    "tooManyRequests": "Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.",
    "networkFailed": "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
    "unavailable": "Bu işlem şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin."
  },
  "validation": {
    "emailRequired": "E-posta adresi gereklidir.",
    "emailInvalid": "Lütfen geçerli bir e-posta adresi girin.",
    "passwordRequired": "Şifre gereklidir.",
    "passwordLength": "Şifre en az 8 karakter uzunluğunda olmalıdır.",
    "passwordStrength": "Şifre en az bir büyük harf, bir küçük harf ve bir rakam içermelidir.",
    "passwordMismatch": "Şifreler eşleşmiyor.",
    "currentWeight": "Hedef belirlemek için geçerli bir mevcut kilo gereklidir.",
    "goalType": "Lütfen bir kilo hedefi seçin.",
    "targetWeight": "Lütfen sıfırdan büyük, geçerli bir hedef kilo girin.",
    "loseWeight": "Kilo vermek için hedef kilo mevcut kilodan düşük olmalıdır.",
    "gainWeight": "Kilo almak için hedef kilo mevcut kilodan yüksek olmalıdır.",
    "maintainWeight": "Kiloyu koruma hedefinde hedef kilo mevcut kiloyla aynı olmalıdır.",
    "strategy": "Kalori hedefi için geçerli bir strateji seçin."
  },
  "setup": {
    "title": "Firebase yapılandırması gerekli",
    "instructions": "Proje klasöründe <example>.env.example</example> dosyasını <local>.env.local</local> olarak kopyalayın ve Firebase web uygulaması yapılandırmanızı girin.",
    "missing": "Eksik yapılandırma: {{fields}}",
    "invalid": "Firebase başlatılamadı. Yapılandırma bilgilerini kontrol edin.",
    "restart": "Kaydettikten sonra geliştirme sunucusunu yeniden başlatın: <command>npm run dev</command>."
  },
  "dashboard": {
    "home": "Healthora ana sayfa",
    "navigation": "Ana menü",
    "overview": "Genel Bakış",
    "myGoal": "Hedefim",
    "skip": "İçeriğe geç",
    "eyebrow": "KENDİNE İYİ BAKMANIN TAM ZAMANI",
    "greeting": "Merhaba, <user>{{name}}</user>",
    "welcome": "Sağlıklı yaşam yolculuğuna hoş geldin.",
    "subtitle": "Günlük dengeni takip et, hedeflerine küçük adımlarla yaklaş.",
    "artCaption": "Daha dengeli bir sen.",
    "mockTitle": "Örnek verilerle önizleme.",
    "mockDescription": "Sağlık ölçümleri ve günlük kayıtlar sana ait değildir. Hedef değişiklikleri yalnızca bu oturumda uygulanır.",
    "futureTitle": "Yolculuğunun sıradaki adımları",
    "futureSubtitle": "Healthora ile daha fazlası yakında burada.",
    "growing": "Birlikte büyüyoruz",
    "footer": "Healthora · Sağlıklı alışkanlıklar, her gün.",
    "disclaimer": "Bu panel bilgilendirme amaçlıdır; tıbbi teşhis değildir.",
    "features": {
      "meals": {
        "title": "Beslenme & Öğünler",
        "description": "Öğünlerini ve besin değerlerini tek bir yerde takip et."
      },
      "progress": {
        "title": "İlerleme",
        "description": "Zaman içindeki değişimini ve alışkanlıklarını keşfet."
      },
      "blood": {
        "title": "Kan Sonuçları",
        "description": "Tahlil kayıtlarını düzenli ve anlaşılır bir görünümde incele."
      },
      "assistant": {
        "title": "AI Sağlık Asistanı",
        "description": "Sağlıklı yaşam soruların için bilgilendirici destek al."
      }
    }
  },
  "summary": {
    "title": "Bugünün özeti",
    "subtitle": "Küçük adımlar, sürdürülebilir alışkanlıklar",
    "calories": "Günlük kalori",
    "water": "Su tüketimi",
    "dailyTarget": "{{target}} {{unit}} günlük hedef",
    "remaining": "{{value}} {{unit}} hedefe kalan",
    "overTarget": "{{value}} {{unit}} hedefin üzerinde",
    "waterComplete": "Günlük su hedefine ulaşıldı",
    "completed": "tamamlandı",
    "progressLabel": "{{title}} hedefinin tamamlanması",
    "progressValue": "{{percent}} tamamlandı; {{value}} / {{target}} {{unit}}"
  },
  "metrics": {
    "title": "Sağlık göstergeleri",
    "subtitle": "Bir bakışta genel görünüm",
    "bmi": "Vücut kitle indeksi",
    "classification": "BMI sınıflandırması",
    "classificationDetail": "Genel sınıflandırma · tanı değildir",
    "normalRange": "Normal aralık",
    "bmr": "Bazal metabolizma",
    "bmrDetail": "Dinlenme durumundaki enerji",
    "calorieTarget": "Günlük kalori hedefi",
    "calorieDetail": "Bu oturumdaki kilo hedefi"
  },
  "goals": {
    "eyebrow": "SANA AİT BİR YOLCULUK",
    "title": "Kilo hedefini belirle",
    "subtitle": "Hedefini seç, günlük enerji görünümünü birlikte düzenleyelim.",
    "goal": "Hedefin",
    "lose": {
      "label": "Kilo ver",
      "description": "Daha düşük bir hedef"
    },
    "maintain": {
      "label": "Kilomu koru",
      "description": "Mevcut dengeni sürdür"
    },
    "gain": {
      "label": "Kilo al",
      "description": "Daha yüksek bir hedef"
    },
    "currentWeight": "Mevcut kilo",
    "targetWeight": "Hedef kilo",
    "strategy": "Hedef stratejisi",
    "gradual": "Kademeli",
    "steady": "Standart",
    "balance": "Denge",
    "strategyOption": "{{label}} · {{adjustment}} {{unit}}",
    "maintainHint": "Kiloyu korurken enerji farkı uygulanmaz.",
    "strategyHint": "Strateji değerleri yalnızca arayüz önizlemesi içindir.",
    "save": "Hedefi Kaydet",
    "sessionOnly": "Yalnızca bu oturum için",
    "saved": "Hedef bu oturumda uygulandı. Kalıcı olarak kaydedilmedi; sayfa yenilendiğinde sıfırlanır.",
    "preview": "Hedef önizlemesi",
    "mockPreview": "Örnek hedef önizlemesi",
    "previewTitle": "Her gün, hedefine bir adım daha.",
    "maintenance": "Koruma değeri",
    "adjustment": "Strateji farkı",
    "selectedGoal": "Seçilen hedef",
    "selectedStrategy": "Strateji",
    "disclaimer": "Bu önizleme kişisel beslenme önerisi veya tıbbi teşhis değildir."
  }
};
