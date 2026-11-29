import { normalizeNutritionText } from './nutrition-retrieval.service.js';

// Server-owned food options for a low vitamin or mineral result. Ordinary whole foods only, richest
// everyday sources first, chosen from the NIH Office of Dietary Supplements fact sheets. No
// supplements, doses or fortified products. Tags let a diet, allergy or excluded food remove items.
const food = (en, tr, tags = [], aliases = []) => ({ en, tr, tags, aliases });

const redMeat = food('red meat', 'kırmızı et', ['meat'], ['beef', 'dana', 'dana eti']);
const chicken = food('chicken', 'tavuk', ['poultry']);
const fish = food('fish', 'balık', ['fish']);
const salmon = food('salmon', 'somon', ['fish']);
const sardines = food('sardines', 'sardalya', ['fish'], ['sardine']);
const tuna = food('tuna', 'ton balığı', ['fish']);
const eggs = food('eggs', 'yumurta', ['egg'], ['egg']);
const milk = food('milk', 'süt', ['dairy']);
const yogurt = food('yogurt', 'yoğurt', ['dairy'], ['yoghurt']);
const whiteCheese = food('white cheese', 'beyaz peynir', ['dairy'], ['cheese', 'peynir']);
const lentils = food('lentils', 'mercimek', [], ['lentil']);
const chickpeas = food('chickpeas', 'nohut', [], ['chickpea']);
const dryBeans = food('dry beans', 'kuru fasulye', [], ['beans', 'bean', 'fasulye']);
const spinach = food('spinach', 'ıspanak');
const broccoli = food('broccoli', 'brokoli');
const pumpkinSeeds = food('pumpkin seeds', 'kabak çekirdeği', ['seeds']);
const sunflowerSeeds = food('sunflower seeds', 'ay çekirdeği', ['seeds']);
const almonds = food('almonds', 'badem', ['nuts'], ['almond']);
const potatoes = food('potatoes', 'patates', [], ['potato']);
const bananas = food('bananas', 'muz', [], ['banana']);
const oats = food('oats', 'yulaf', ['gluten'], ['oat']);

const ironTip = { en: 'with lemon or peppers', tr: 'limon veya biberle' };
const iron = { foods: [redMeat, lentils, chickpeas, spinach, dryBeans, pumpkinSeeds,
  food('dried apricots', 'kuru kayısı', [], ['apricot', 'apricots', 'kayısı'])], tip: ironTip };

const options = new Map(Object.entries({
  'vitamin-c': { foods: [food('red peppers', 'kırmızı kapya biber', [], ['pepper', 'peppers', 'biber']),
    food('kiwi', 'kivi'), food('oranges', 'portakal', [], ['orange']),
    food('strawberries', 'çilek', [], ['strawberry']), broccoli] },
  'vitamin-d': { foods: [salmon, sardines, food('mackerel', 'uskumru', ['fish']),
    food('anchovies', 'hamsi', ['fish'], ['anchovy']), food('egg yolks', 'yumurta sarısı', ['egg'], ['egg', 'eggs', 'yumurta'])] },
  'vitamin-b12': { foods: [fish, redMeat, eggs, yogurt, whiteCheese, milk] },
  folate: { foods: [lentils, chickpeas, spinach, dryBeans, broccoli] },
  iron,
  ferritin: iron,
  magnesium: { foods: [pumpkinSeeds, almonds, spinach, dryBeans, food('bulgur', 'bulgur', ['gluten'])] },
  calcium: { foods: [yogurt, milk, whiteCheese, sardines, food('tahini', 'tahin', ['sesame'], ['sesame', 'susam']), almonds, broccoli] },
  zinc: { foods: [redMeat, pumpkinSeeds, chickpeas, lentils, food('cashews', 'kaju', ['nuts'], ['cashew']), yogurt, oats] },
  potassium: { foods: [dryBeans, lentils, potatoes, spinach, bananas,
    food('dried apricots', 'kuru kayısı', [], ['apricot', 'apricots', 'kayısı']), yogurt] },
  phosphorus: { foods: [yogurt, milk, fish, chicken, lentils, eggs, pumpkinSeeds] },
  'vitamin-a': { foods: [food('carrots', 'havuç', [], ['carrot']), food('pumpkin', 'balkabağı'),
    food('sweet potatoes', 'tatlı patates', [], ['sweet potato']), spinach, eggs, milk] },
  'vitamin-e': { foods: [sunflowerSeeds, food('hazelnuts', 'fındık', ['nuts'], ['hazelnut']), almonds, spinach,
    food('avocado', 'avokado')] },
  'vitamin-b1': { foods: [sunflowerSeeds, food('trout', 'alabalık', ['fish']), dryBeans,
    food('green peas', 'bezelye', [], ['peas']), oats, food('whole-wheat bread', 'tam buğday ekmeği', ['gluten'])] },
  'vitamin-b6': { foods: [chickpeas, chicken, tuna, salmon, potatoes, bananas,
    food('pistachios', 'Antep fıstığı', ['nuts'], ['pistachio'])] },
  selenium: { foods: [tuna, sardines, redMeat, chicken, eggs, sunflowerSeeds] },
}));

export const labFoodNutrients = [...options.keys()];

// Foods per group after filtering. Longer lists are hard to act on.
const groupSize = 5;

// Diets that remove food groups. Plan proposals verify the same two diets.
const dietExclusions = {
  vegetarian: ['meat', 'poultry', 'fish'],
  vegan: ['meat', 'poultry', 'fish', 'egg', 'dairy'],
};

// Allergy and exclusion words that stand for a whole food group, after normalisation.
const tagWords = new Map(Object.entries({
  meat: ['meat', 'red meat', 'et', 'kirmizi et'],
  poultry: ['meat', 'et', 'poultry'],
  fish: ['fish', 'seafood', 'shellfish', 'balik', 'deniz urunleri', 'deniz urunu', 'kabuklu deniz urunleri'],
  egg: ['egg', 'eggs', 'yumurta'],
  dairy: ['dairy', 'milk', 'lactose', 'sut', 'sut urunleri', 'laktoz'],
  nuts: ['nut', 'nuts', 'tree nut', 'tree nuts', 'peanut', 'peanuts', 'kuruyemis', 'fistik', 'yer fistigi', 'sert kabuklu yemisler'],
  seeds: ['seed', 'seeds', 'cekirdek', 'tohum'],
  sesame: ['sesame', 'susam'],
  gluten: ['gluten', 'wheat', 'bugday', 'celiac', 'coeliac', 'colyak'],
}));

// An allergy to one tree nut or fish removes the whole group because of cross-reactivity and
// cross-contact. A disliked food only removes that food.
const allergyTagWords = new Map(Object.entries({
  nuts: ['almond', 'almonds', 'badem', 'hazelnut', 'hazelnuts', 'findik', 'walnut', 'walnuts', 'ceviz',
    'cashew', 'cashews', 'kaju', 'pistachio', 'pistachios', 'antep fistigi'],
  fish: ['salmon', 'somon', 'tuna', 'ton baligi', 'sardine', 'sardines', 'sardalya', 'anchovy', 'anchovies',
    'hamsi', 'mackerel', 'uskumru', 'trout', 'alabalik'],
}));

const normalize = (value) => normalizeNutritionText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const strings = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []);
// Turkish suffixes follow the word, as in "veganım" or "vejetaryenim".
const veganText = /\bvegan\w*/;
const vegetarianText = /\b(?:vegetarian|vejetaryen|vejeteryan|vejetaryan|etsiz)\w*/;

function dietIn(text) {
  if (veganText.test(text)) return 'vegan';
  if (vegetarianText.test(text)) return 'vegetarian';
  return null;
}

// Reads the stored profile preferences (object or legacy exclusion list) and any plan-only
// preference in the user's message or the plan instruction.
export function readLabDiet(dietaryPreferences, ...texts) {
  const stored = Array.isArray(dietaryPreferences) ? { exclusions: dietaryPreferences } : dietaryPreferences ?? {};
  const object = typeof stored === 'object' ? stored : {};
  const allergies = strings(object.allergies).map(normalize).filter(Boolean);
  const avoid = [...allergies, ...strings(object.exclusions), ...strings(object.excludedFoods)]
    .map(normalize).filter(Boolean);
  const diets = [...strings(object.preferences), ...strings(object.restrictions), ...avoid, ...strings(texts)]
    .map((value) => dietIn(normalize(value)));
  const diet = diets.includes('vegan') ? 'vegan' : diets.includes('vegetarian') ? 'vegetarian' : null;
  const excludedTags = new Set(dietExclusions[diet] ?? []);
  for (const [words, terms] of [[tagWords, avoid], [allergyTagWords, allergies]]) {
    for (const [tag, list] of words) if (terms.some((term) => list.includes(term))) excludedTags.add(tag);
  }
  return { diet, avoid, excludedTags: [...excludedTags] };
}

function allowed(item, { avoid = [], excludedTags = [] }) {
  if (item.tags.some((tag) => excludedTags.includes(tag))) return false;
  const names = [item.en, item.tr, ...item.aliases].map(normalize);
  return !avoid.some((term) => names.some((name) => ` ${name} `.includes(` ${term} `)));
}

// One readable list per low vitamin or mineral, in the reply language, with no test names.
export function labFoodGroups(labResults, language, diet = readLabDiet()) {
  const list = new Intl.ListFormat(language, { type: 'disjunction' });
  const groups = new Set();
  for (const { id, status } of labResults) {
    const group = status === 'low' ? options.get(id) : undefined;
    if (!group) continue;
    const foods = group.foods.filter((item) => allowed(item, diet)).slice(0, groupSize).map((item) => item[language]);
    if (foods.length) groups.add(list.format(foods) + (group.tip ? ` (${group.tip[language]})` : ''));
  }
  return [...groups];
}
