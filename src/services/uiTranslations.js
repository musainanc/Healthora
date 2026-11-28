// Labels for the redesigned app shell, overview, goal view and onboarding steps.
// Each entry pairs the English and Turkish text so both languages stay in step.
const shell = {
  accountMenu: { en: "Account menu", tr: "Hesap menüsü" },
  openAccountMenu: { en: "Open the account menu for {{name}}", tr: "{{name}} için hesap menüsünü aç" },
  editProfile: { en: "Edit profile", tr: "Profili düzenle" },
  languageTurkish: { en: "Türkçe", tr: "Türkçe" },
  languageEnglish: { en: "English", tr: "English" },
  loadingTitle: { en: "Getting things ready", tr: "Her şey hazırlanıyor" },
  loadingStuck: { en: "Taking too long?", tr: "Takıldı mı?" },
};

const brand = {
  tagline: { en: "Healthy habits, every day.", tr: "Sağlıklı alışkanlıklar, her gün." },
  featurePlan: { en: "A personal nutrition plan that keeps repeating", tr: "Sana özel, döngüsel beslenme programı" },
  featureAssistant: { en: "An AI assistant that adjusts your plan in chat", tr: "Programını sohbetle değiştiren AI asistan" },
  featurePdf: { en: "Nutrition tips from your blood test PDF", tr: "Kan tahlili PDF'inden beslenme önerileri" },
  disclaimer: {
    en: "For information only; Healthora does not diagnose or treat conditions.",
    tr: "Bilgilendirme amaçlıdır; tıbbi teşhis veya tedavi sunmaz.",
  },
};

const steps = {
  label: { en: "Sign-up steps", tr: "Kayıt adımları" },
  counter: { en: "Step {{current}} of {{total}}", tr: "Adım {{current}} / {{total}}" },
  account: { en: "Account", tr: "Hesap" },
  accountDetail: { en: "Name, email, password", tr: "Ad, e-posta, şifre" },
  body: { en: "About you", tr: "Vücut bilgileri" },
  bodyDetail: { en: "Birth date, height, weight, activity", tr: "Doğum tarihi, boy, kilo, aktivite" },
  goal: { en: "Goal", tr: "Hedef" },
  goalDetail: { en: "Lose, maintain or gain weight", tr: "Kilo ver, koru ya da al" },
  completed: { en: "completed", tr: "tamamlandı" },
  intro: {
    en: "We use these details to estimate your daily energy needs and tailor your plan. You can change them any time from the account menu.",
    tr: "Bu bilgilerle günlük enerji ihtiyacını hesaplıyor ve programını sana göre hazırlıyoruz. İstediğin zaman hesap menüsünden değiştirebilirsin.",
  },
};

const onboardingSteps = {
  weight: { en: "Weight (kg)", tr: "Kilo (kg)" },
  sex: { en: "Sex", tr: "Cinsiyet" },
  sexRequired: { en: "Choose the sex to use for calorie calculations.", tr: "Kalori hesabında kullanılacak cinsiyeti seç." },
  birthDateError: { en: "Enter your date of birth.", tr: "Doğum tarihini gir." },
  activityRequired: { en: "Choose your activity level.", tr: "Aktivite düzeyini seç." },
  goalTitle: { en: "What is your goal?", tr: "Hedefin ne?" },
  goalDescription: { en: "Your daily calorie target is based on this goal.", tr: "Günlük kalori hedefin bu hedefe göre belirlenir." },
  targetWeightHint: { en: "Needed only to lose or gain weight.", tr: "Yalnızca kilo vermek ya da almak için gerekir." },
  targetRequired: { en: "Enter your target weight.", tr: "Hedef kilonu gir." },
  continue: { en: "Continue", tr: "Devam et" },
  back: { en: "Back", tr: "Geri" },
  finish: { en: "Get started", tr: "Başlayalım" },
};

const activityHints = {
  sedentary: { en: "Desk work, little exercise", tr: "Masa başı, çok az egzersiz" },
  lightly_active: { en: "Light exercise 1–3 days a week", tr: "Haftada 1–3 gün hafif egzersiz" },
  moderately_active: { en: "Exercise 3–5 days a week", tr: "Haftada 3–5 gün egzersiz" },
  very_active: { en: "Hard exercise 6–7 days a week", tr: "Haftada 6–7 gün yoğun egzersiz" },
  extremely_active: { en: "Physical job or twice-daily training", tr: "Fiziksel iş ya da günde iki antrenman" },
};

const overview = {
  greetingDay: { en: "You are on day {{day}} of your plan.", tr: "Programının {{day}}. günündesin." },
  greetingNoPlan: { en: "Activate a nutrition plan to see your daily meals here.", tr: "Günlük öğünlerini burada görmek için bir beslenme programı etkinleştir." },
  checkInLabel: { en: "Today's check-in", tr: "Bugünkü check-in" },
  checkInAction: { en: "Answer in My Goal", tr: "Hedefim'de işaretle" },
  checkInOpen: { en: "Open My Goal", tr: "Hedefim'i aç" },
  metricsLabel: { en: "Health metrics", tr: "Sağlık göstergeleri" },
  weightChange: { en: "{{value}} kg since your goal started", tr: "Hedef başlangıcından bu yana {{value}} kg" },
  bmrHint: { en: "Energy used at rest", tr: "Dinlenirken harcanan enerji" },
  calorieHint: { en: "Based on your saved goal", tr: "Kayıtlı hedefine göre" },
  calorieMissing: { en: "Set a goal to see your target", tr: "Hedefini görmek için bir hedef belirle" },
  todayMeals: { en: "Today's meals", tr: "Bugünün öğünleri" },
  planDay: { en: "{{title}} · Cycle day {{day}}", tr: "{{title}} · Döngünün {{day}}. günü" },
  viewCalendar: { en: "View in calendar", tr: "Takvimde gör" },
  openPlans: { en: "Go to nutrition plans", tr: "Beslenme programlarına git" },
};

const nutrition = {
  calories: { en: "Calories", tr: "Kalori" },
  protein: { en: "Protein", tr: "Protein" },
  carbs: { en: "Carbs", tr: "Karbonhidrat" },
  carbsShort: { en: "Carbs", tr: "Karb." },
  fat: { en: "Fat", tr: "Yağ" },
  proteinLetter: { en: "P", tr: "P" },
  carbsLetter: { en: "C", tr: "K" },
  fatLetter: { en: "F", tr: "Y" },
  macroSummary: {
    en: "Protein {{protein}} g, carbs {{carbs}} g, fat {{fat}} g",
    tr: "Protein {{protein}} g, karbonhidrat {{carbs}} g, yağ {{fat}} g",
  },
};

const goalView = {
  title: { en: "My Goal", tr: "Hedefim" },
  subtitle: { en: "Update your weight, check in for today and follow your progress.", tr: "Kilonu güncelle, günü işaretle, ilerlemeni takip et." },
  goalBadge: { en: "Goal: {{goal}}", tr: "Hedef: {{goal}}" },
  noGoal: { en: "No goal set", tr: "Hedef belirlenmedi" },
  setGoal: { en: "Set a goal", tr: "Hedef belirle" },
  lastMeasured: { en: "Last measurement: {{date}}", tr: "Son ölçüm: {{date}}" },
  remaining: { en: "{{value}} kg to go", tr: "{{value}} kg kaldı" },
  reached: { en: "Goal reached", tr: "Hedefe ulaşıldı" },
  progress: { en: "{{percent}}% complete", tr: "%{{percent}} tamamlandı" },
  progressLabel: { en: "Progress towards your target weight: {{percent}}%", tr: "Hedef kilona ilerleme: %{{percent}}" },
  start: { en: "Start {{value}} kg", tr: "Başlangıç {{value}} kg" },
  target: { en: "Target {{value}} kg", tr: "Hedef {{value}} kg" },
  addMeasurement: { en: "Add a measurement", tr: "Yeni ölçüm ekle" },
  editMeasurement: { en: "Edit measurement", tr: "Ölçümü düzenle" },
  measurementHint: {
    en: "The weight you save becomes your current weight and is added to your history. The time defaults to now.",
    tr: "Kaydettiğin kilo mevcut kilon olur ve geçmişe eklenir. Zaman varsayılan olarak şimdidir.",
  },
  now: { en: "Now", tr: "Şimdi" },
  changeTime: { en: "Change the measurement time", tr: "Ölçüm zamanını değiştir" },
  save: { en: "Save", tr: "Kaydet" },
  energy: { en: "Daily energy", tr: "Günlük enerji" },
  targetKcal: { en: "kcal target", tr: "kcal hedef" },
  maintenance: { en: "Maintenance", tr: "Koruma" },
  difference: { en: "Daily difference", tr: "Günlük fark" },
  energyNote: { en: "Estimates only, not personal medical advice.", tr: "Tahmini değerlerdir, kişisel tıbbi tavsiye değildir." },
  measurements: { en: "Measurements", tr: "Ölçümler" },
  showAll: { en: "Show all measurements", tr: "Tüm ölçümleri göster" },
  showFewer: { en: "Show fewer", tr: "Daha az göster" },
  editWeight: { en: "Edit the measurement from {{date}}", tr: "{{date}} tarihli ölçümü düzenle" },
  deleteWeight: { en: "Delete the measurement from {{date}}", tr: "{{date}} tarihli ölçümü sil" },
};

const checkIn = {
  title: { en: "Did you follow your plan today?", tr: "Bugün planına uydun mu?" },
  day: { en: "Day {{day}} · {{date}}", tr: "Gün {{day}} · {{date}}" },
  yes: { en: "Yes, I did", tr: "Evet, uydum" },
  no: { en: "No, I didn't", tr: "Uymadım" },
  hint: { en: "You can change your answer until the end of the day.", tr: "Cevabını gün sonuna kadar değiştirebilirsin." },
  noPlan: { en: "No plan applies today. Activate a nutrition plan to check in.", tr: "Bugün geçerli bir program yok. Check-in yapmak için bir program etkinleştir." },
  answered: { en: "Answer: {{answer}}", tr: "Cevap: {{answer}}" },
};

const adherence = {
  rate: { en: "Followed on {{followed}} of {{answered}} answered days.", tr: "Cevapladığın {{answered}} günden {{followed}} gün planına uydun." },
  noAnswers: { en: "Answer today's check-in to start tracking.", tr: "Takibe başlamak için bugünkü check-in'i cevapla." },
  streak: { en: "Streak", tr: "Seri" },
  remaining: { en: "Next cycle in", tr: "Yeni döngüye" },
  week: { en: "Week {{number}}", tr: "{{number}}. hafta" },
  dayStatus: { en: "Day {{day}}, {{date}}: {{status}}", tr: "{{day}}. gün, {{date}}: {{status}}" },
  followed: { en: "Followed", tr: "Uydum" },
  missed: { en: "Missed", tr: "Uymadım" },
  today: { en: "Today", tr: "Bugün" },
  legend: { en: "Day markers", tr: "Gün işaretleri" },
};

const profileEdit = {
  title: { en: "Edit profile", tr: "Profili düzenle" },
  description: { en: "Your daily calorie target is recalculated when you save.", tr: "Kaydettiğinde günlük kalori hedefin yeniden hesaplanır." },
  body: { en: "About you", tr: "Vücut bilgileri" },
  goal: { en: "Goal", tr: "Hedef" },
  currentWeight: { en: "Current weight (kg)", tr: "Mevcut kilo (kg)" },
  weightNote: { en: "A changed weight is added to your history as a new measurement.", tr: "Değişen kilo, geçmişine yeni bir ölçüm olarak eklenir." },
  close: { en: "Close", tr: "Kapat" },
  cancel: { en: "Cancel", tr: "Vazgeç" },
  save: { en: "Save changes", tr: "Değişiklikleri kaydet" },
  saved: { en: "Your profile has been updated.", tr: "Profilin güncellendi." },
  error: { en: "Your changes could not be saved. Please try again.", tr: "Değişiklikler kaydedilemedi. Lütfen tekrar dene." },
  unavailable: { en: "Your profile is still loading. Try again in a moment.", tr: "Profilin hâlâ yükleniyor. Birazdan tekrar dene." },
};

function localize(dictionary, language) {
  return Object.fromEntries(Object.entries(dictionary).map(([key, values]) => [key, values[language]]));
}

export function uiTranslations(language) {
  return {
    shell: localize(shell, language),
    brand: localize(brand, language),
    steps: localize(steps, language),
    onboardingSteps: localize(onboardingSteps, language),
    activityHints: localize(activityHints, language),
    overview: localize(overview, language),
    nutrition: localize(nutrition, language),
    goalView: localize(goalView, language),
    checkIn: localize(checkIn, language),
    adherence: localize(adherence, language),
    profileEdit: localize(profileEdit, language),
  };
}
