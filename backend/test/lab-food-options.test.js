import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labFoodGroups, labFoodNutrients, readLabDiet } from '../src/services/lab-food-options.js';
import { renderLabChatOutput } from '../src/services/lab-chat-output.js';
import { matchPdfAnalyteLabels, pdfAnalyteCatalog } from '../src/services/pdf-analytes.js';
import { readLabResults } from '../src/services/pdf-insights.service.js';
import { normalizeText } from '../src/services/pdf-reader.js';
import { syntheticPdf, tableItems } from './helpers/pdf-fixture.js';

const low = (...ids) => ids.map((id) => ({ id, status: 'low' }));

test('every recognised vitamin or mineral has food options and every option belongs to one', () => {
  const nutrients = [...pdfAnalyteCatalog].filter(([, { nutrient }]) => nutrient).map(([id]) => id).sort();
  assert.deepEqual(nutrients, [...labFoodNutrients].sort());
  assert.deepEqual(nutrients, [
    'calcium', 'ferritin', 'folate', 'iron', 'magnesium', 'phosphorus', 'potassium', 'selenium',
    'vitamin-a', 'vitamin-b1', 'vitamin-b12', 'vitamin-b6', 'vitamin-c', 'vitamin-d', 'vitamin-e', 'zinc',
  ]);
  // Low sodium or chloride is not a food question; salt advice could do harm.
  assert.equal(pdfAnalyteCatalog.get('sodium').nutrient, false);
  assert.equal(pdfAnalyteCatalog.get('chloride').nutrient, false);
  for (const id of nutrients) {
    for (const language of ['en', 'tr']) assert.equal(labFoodGroups(low(id), language).length, 1, `${id} ${language}`);
  }
});

test('the richest everyday sources come first in both languages', () => {
  assert.deepEqual(labFoodGroups(low('vitamin-c'), 'en'), ['red peppers, kiwi, oranges, strawberries, or broccoli']);
  assert.deepEqual(labFoodGroups(low('vitamin-c'), 'tr'), ['kırmızı kapya biber, kivi, portakal, çilek veya brokoli']);
  assert.deepEqual(labFoodGroups(low('iron', 'ferritin'), 'en'),
    ['red meat, lentils, chickpeas, spinach, or dry beans (with lemon or peppers)']);
  // Only low results select foods.
  assert.deepEqual(labFoodGroups([{ id: 'vitamin-c', status: 'in_range' }, { id: 'a1c', status: 'low' }], 'en'), []);
});

test('the new vitamin and mineral tests are read from a report without matching vitamin B12', async () => {
  const ids = (row) => matchPdfAnalyteLabels(normalizeText(row)).map(({ id }) => id);
  assert.deepEqual(ids('Vitamin B12 350 pg/mL'), ['vitamin-b12']);
  assert.deepEqual(ids('Vitamin B1 (Tiamin) 40 nmol/L'), ['vitamin-b1']);
  // Synthetic report: invented values and ranges.
  const pdf = syntheticPdf({ pageItems: [tableItems([
    ['Test Adı', 'Sonuç', 'Birim', 'Referans'],
    ['Vitamin B12', '350', 'pg/mL', '200 - 900'],
    ['Vitamin B1 (Tiamin)', '40', 'nmol/L', '70 - 180'],
    ['B6 Vitamini', '20', 'ug/L', '5 - 50'],
    ['A Vitamini', '0,1', 'mg/L', '0,3 - 0,8'],
    ['E vitamini', '10', 'mg/L', '5 - 20'],
    ['Selenyum', '40', 'ug/L', '70 - 150'],
    ['Potasyum', '3,1', 'mmol/L', '3,5 - 5,1'],
  ])] });
  const results = await readLabResults(pdf, 'tr');
  assert.deepEqual(results.map(({ id, status, nutrient }) => ({ id, status, nutrient })), [
    { id: 'vitamin-b12', status: 'in_range', nutrient: true },
    { id: 'vitamin-b1', status: 'low', nutrient: true },
    { id: 'vitamin-b6', status: 'in_range', nutrient: true },
    { id: 'vitamin-a', status: 'low', nutrient: true },
    { id: 'vitamin-e', status: 'in_range', nutrient: true },
    { id: 'selenium', status: 'low', nutrient: true },
    { id: 'potassium', status: 'low', nutrient: true },
  ]);
  assert.equal(labFoodGroups(results, 'tr').length, 4);
});

test('a vegetarian or vegan diet removes the foods it excludes', () => {
  const vegan = readLabDiet({ preferences: ['vegan'] });
  const vegetarian = readLabDiet(['Vejetaryen']);
  assert.deepEqual(labFoodGroups(low('vitamin-d'), 'en', vegetarian), ['egg yolks']);
  assert.deepEqual(labFoodGroups(low('vitamin-d', 'vitamin-b12'), 'en', vegan), []);
  assert.deepEqual(labFoodGroups(low('calcium'), 'en', vegan), ['tahini, almonds, or broccoli']);
  assert.deepEqual(labFoodGroups(low('iron'), 'tr', vegetarian),
    ['mercimek, nohut, ıspanak, kuru fasulye veya kabak çekirdeği (limon veya biberle)']);
  assert.deepEqual(labFoodGroups(low('vitamin-b12'), 'en', vegetarian), ['eggs, yogurt, white cheese, or milk']);
});

test('a plan-only preference in the message or plan instruction applies like a profile diet', () => {
  assert.equal(readLabDiet(undefined, 'Make my plan vegan.').diet, 'vegan');
  assert.equal(readLabDiet(null, 'Programımı vejetaryen yap.').diet, 'vegetarian');
  assert.equal(readLabDiet({ restrictions: ['vegetarian'] }, 'Make it vegan.').diet, 'vegan');
  assert.equal(readLabDiet({ preferences: ['vegan'] }, 'vegetarian please').diet, 'vegan');
  assert.equal(readLabDiet(undefined, "Veganım, ne yemeliyim?").diet, 'vegan');
  assert.equal(readLabDiet(undefined, 'Vejetaryenim.').diet, 'vegetarian');
  assert.equal(readLabDiet(undefined, 'Etsiz bir program istiyorum.').diet, 'vegetarian');
  assert.equal(readLabDiet(undefined, 'Make it cheaper.').diet, null);
});

test('allergies and excluded foods remove matching foods and food groups', () => {
  const diet = readLabDiet({ allergies: ['Fındık', 'milk'], exclusions: ['kivi', 42] });
  assert.deepEqual(labFoodGroups(low('vitamin-e'), 'en', diet), ['sunflower seeds, spinach, or avocado']);
  assert.deepEqual(labFoodGroups(low('vitamin-c'), 'en', diet), ['red peppers, oranges, strawberries, or broccoli']);
  assert.deepEqual(labFoodGroups(low('calcium'), 'en', diet), ['sardines, tahini, or broccoli']);
  assert.deepEqual(labFoodGroups(low('magnesium'), 'en', readLabDiet({ allergies: ['gluten'] })),
    ['pumpkin seeds, almonds, spinach, or dry beans']);
  assert.deepEqual(labFoodGroups(low('vitamin-d'), 'en', readLabDiet(['fish'])), ['egg yolks']);
});

test('the plan hand-off and fallback reply only offer foods that fit the diet', () => {
  const labs = [...low('vitamin-d', 'vitamin-c'), { id: 'hemoglobin', status: 'in_range' }];
  const reply = { content: 'Synthetic advice.', sourceReferences: [], planChangeRequest: 'Make my plan vegan.' };
  const handoff = renderLabChatOutput(reply, labs, 'en', { message: 'Make my plan vegan.' }).planChangeRequest;
  assert.equal(handoff, 'Make my plan vegan.\n\nIf compatible with the request, dietary restrictions, and allergies, ' +
    'consider these foods: red peppers, kiwi, oranges, strawberries, or broccoli.');

  const declined = renderLabChatOutput({ ...reply, declined: true }, labs, 'en', { dietaryPreferences: ['vegetarian'] });
  assert.match(declined.content, /^I read your lab report\. Here are some food ideas that can support your eating habits: egg yolks; red peppers, kiwi/);
  assert.doesNotMatch(declined.content, /salmon|sardines|fish|chicken/);
  const vegan = renderLabChatOutput({ ...reply, declined: true }, low('vitamin-b12'), 'tr', { dietaryPreferences: { preferences: ['vegan'] } });
  assert.match(vegan.content, /^Dengeli beslenmek için her öğünü sebze, mercimek, nohut veya fasulye/);
  assert.doesNotMatch(vegan.content, /yumurta|balık|tavuk|yoğurt/);
});

test('the plan hand-off keeps the food groups that fit the request limit', () => {
  const labs = low('vitamin-c', 'iron', 'magnesium', 'zinc', 'potassium', 'vitamin-b6', 'selenium', 'vitamin-b1', 'vitamin-a', 'vitamin-e');
  const request = 'x'.repeat(700);
  const handoff = renderLabChatOutput({ content: 'Synthetic advice.', sourceReferences: [], planChangeRequest: request }, labs, 'en')
    .planChangeRequest;
  assert.ok([...handoff].length <= 1000);
  assert.ok(handoff.startsWith(`${request}\n\nIf compatible`));
  assert.match(handoff, /red peppers, kiwi/);
  assert.ok(handoff.endsWith('.'));
});
