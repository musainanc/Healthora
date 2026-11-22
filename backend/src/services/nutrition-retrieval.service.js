const topicWords = {
  'balanced-diet': /\b(nutrition|diet|food|foods|healthy|vegetables?|fruits?|sodium|salt|sugar|beslen\w*|diyet|saglikli|sebze|meyve|tuz|seker)\b/,
  protein: /\b(protein\w*|legumes?|et|baklagil\w*|yumurta)\b/,
  carbohydrates: /\b(carbs?|carbohydrate\w*|karbonhidrat\w*|tahil\w*|bread|ekmek)\b/,
  fats: /\b(fats?|unsaturated|saturated|yag\w*|doymus)\b/,
  fiber: /\b(fibre|fiber|lif\w*|whole grains)\b/,
  hydration: /\b(water|hydration|fluids?|su|hidrasyon|sivi)\b/,
  energy: /\b(calor\w*|energy|bmr|metaboli\w*|kalori\w*|enerji|bazal)\b/,
  'body-metrics': /\b(bmi|weight|height|goal|kilo\w*|boy|hedef\w*|vki)\b/,
  'dietary-preferences': /\b(allerg\w*|intoleran\w*|vegetarian\w*|vegan\w*|gluten\w*|lactose\w*|alerj\w*|vejetaryen\w*|laktoz\w*)\b/,
  'meal-planning': /\b(plans?|planning|planim\w*|meals?|breakfast|dinner|lunch|snacks?|menu\w*|ogun\w*|kahvalti\w*|yemek\w*)\b/,
};

export function normalizeNutritionText(message) {
  return message.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
}

export function nutritionTopics(message) {
  const normalized = normalizeNutritionText(message);
  return Object.entries(topicWords).filter(([, words]) => words.test(normalized)).map(([topic]) => topic);
}

export function createNutritionRetriever(entries) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('The nutrition corpus must contain approved excerpts.');
  const catalog = entries.map((entry, index) => {
    const { topics, title, url, text } = entry;
    const parsedUrl = new URL(url);
    if (!Array.isArray(topics) || !topics.length || !topics.every((topic) => Object.hasOwn(topicWords, topic)) ||
        typeof title !== 'string' || !title.trim() || typeof text !== 'string' || !text.trim() ||
        parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
      throw new Error('The nutrition corpus contains an invalid excerpt.');
    }
    return {
      id: `source-${index + 1}`, topics: new Set(topics), title: title.trim(), url: parsedUrl.href,
      text: [...text.trim()].slice(0, 1000).join(''),
    };
  });
  return (topics, signal) => {
    signal?.throwIfAborted();
    return catalog.map((entry) => ({ entry, score: topics.filter((topic) => entry.topics.has(topic)).length }))
      .filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 3)
      .map(({ entry: { id, title, url, text } }) => ({ id, title, url, text }));
  };
}
