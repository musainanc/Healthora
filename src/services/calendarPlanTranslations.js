const messages = {
  programDay: { en: "Program day {{count}}", tr: "Program günü {{count}}" },
  shortProgramDay: { en: "Day {{count}}", tr: "Gün {{count}}" },
  meals: { en: "Planned meals", tr: "Planlı öğünler" },
  plannedCalories: { en: "Planned calories", tr: "Planlı kalori" },
  plannedProtein: { en: "Planned protein", tr: "Planlı protein" },
  noPlan: { en: "No meal plan for this day.", tr: "Bu gün için öğün planı yok." },
  loading: { en: "Loading your meal plan…", tr: "Öğün planın yükleniyor…" },
  loadError: { en: "The meal plan could not be loaded.", tr: "Öğün planı yüklenemedi." },
  refreshError: { en: "The meal plan could not be refreshed.", tr: "Öğün planı yenilenemedi." },
  retry: { en: "Try again", tr: "Tekrar dene" },
};

const mealTypes = {
  breakfast: { en: "Breakfast", tr: "Kahvaltı" },
  lunch: { en: "Lunch", tr: "Öğle yemeği" },
  dinner: { en: "Dinner", tr: "Akşam yemeği" },
  snack: { en: "Snack", tr: "Ara öğün" },
};

const checkIn = {
  label: { en: "Daily check-in", tr: "Günlük uyum" },
  yes: { en: "Yes", tr: "Evet" },
  no: { en: "No", tr: "Hayır" },
  unanswered: { en: "Unanswered", tr: "Cevapsız" },
  saving: { en: "Saving check-in…", tr: "Yanıt kaydediliyor…" },
  saveError: { en: "The check-in could not be saved.", tr: "Yanıt kaydedilemedi." },
  contextChanged: {
    en: "The date or meal plan changed. Check the calendar before answering again.",
    tr: "Tarih veya öğün planı değişti. Tekrar yanıtlamadan önce takvimi kontrol et.",
  },
};

function localize(dictionary, language) {
  return Object.fromEntries(Object.entries(dictionary).map(([key, values]) => [key, values[language]]));
}

export function calendarPlanTranslations(language) {
  return {
    ...localize(messages, language),
    mealTypes: localize(mealTypes, language),
    checkIn: localize(checkIn, language),
  };
}
