const messages = {
  adherence: { en: "Plan adherence", tr: "Plana uyum" },
  week: { en: "Last 7 days", tr: "Son 7 gün" },
  cycle: { en: "Current 21-day cycle", tr: "Mevcut 21 günlük döngü" },
  cycleDay: { en: "Day {{day}}", tr: "{{day}}. gün" },
  upcoming: { en: "Upcoming", tr: "Yaklaşan" },
  noPlan: { en: "No plan", tr: "Plan yok" },
  noCycle: { en: "No plan cycle applies today.", tr: "Bugün için geçerli bir plan döngüsü yok." },
  weightTrend: { en: "Weight trend", tr: "Kilo grafiği" },
  startingWeight: { en: "Weight at goal start", tr: "Hedef başlangıç kilosu" },
  dailyWeight: {
    en: "Latest measurement per day in Istanbul time",
    tr: "İstanbul saatine göre her günün son ölçümü",
  },
  chartValues: { en: "Show daily chart values", tr: "Grafikteki günlük ölçümleri göster" },
  noWeights: {
    en: "Record a measurement to see your trend.",
    tr: "Grafiği görmek için bir kilo ölçümü kaydet.",
  },
  loadingWeights: { en: "Loading weight measurements…", tr: "Kilo ölçümleri yükleniyor…" },
};

function forLanguage(language) {
  return Object.fromEntries(Object.entries(messages).map(([key, labels]) => [key, labels[language]]));
}

export const progressTranslations = { en: forLanguage("en"), tr: forLanguage("tr") };
