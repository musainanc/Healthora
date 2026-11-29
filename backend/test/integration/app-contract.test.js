import assert from 'node:assert/strict';
import { test } from 'node:test';
import apiContract from '../../../tests/fixtures/api-contract.json' with { type: 'json' };
import { accountFixture } from '../../integration-tests/account-fixture.js';
import { labDisclaimers } from '../../src/services/gemini-chat.service.js';
import { readLabResults } from '../../src/services/pdf-insights.service.js';
import { syntheticPdf, tableItems } from '../helpers/pdf-fixture.js';

test('one Express app shares persisted user state across backend modules', async (t) => {
  const planPreview = {
    title: 'Synthetic integration plan',
    days: Array.from({ length: 21 }, (_, index) => ({
      dayNumber: index + 1, meals: [{ mealType: 'snack', title: 'Apple' }],
    })),
  };
  const readPdf = t.mock.fn(readLabResults);
  const generateReply = t.mock.fn(async ({ labResults }) =>
    labResults ? 'Synthetic PDF chat reply' : 'Synthetic chat reply');
  const { base, alice, bob } = await accountFixture(t, 'g29', async (admin, users) => {
    await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
      (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [users]);
  }, {
    generateReply,
    planProposals: { generate: async () => ({ plan: planPreview, excerptIds: [] }) },
    readPdf,
  });

  async function request(path, { caller = alice, method = 'GET', body, status = 200 } = {}) {
    const headers = caller ? { Authorization: `Bearer ${caller}` } : {};
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method, headers, body: multipart ? body : JSON.stringify(body), signal: AbortSignal.timeout(5000),
    });
    assert.match(response.headers.get('content-type'), /^application\/json\b/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const result = await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(result)}`);
    return result;
  }

  assert.deepEqual(await request('/health', { caller: null }), apiContract.responses.health.body);
  assert.deepEqual(await request('/ready', { caller: null }), apiContract.responses.ready.body);
  const { userId } = await request('/auth/bootstrap', { method: 'POST' });
  await request('/auth/bootstrap', { caller: bob, method: 'POST' });
  assert.equal((await request('/users/me')).user.id, userId);
  await request('/profile', { method: 'PUT', body: { heightCm: 180 } });
  await request('/weights', { method: 'POST', status: 201, body: { weightKg: 80 } });
  await request('/profile/goal', { method: 'PUT', body: { goalType: 'weight_loss', targetWeightKg: 75 } });
  assert.equal((await request('/metrics')).bmi, 24.69);

  const { plan: proposal } = await request('/ai/plan-proposals', { method: 'POST', body: {} });
  assert.equal(proposal.days.length, 21);
  assert.deepEqual((await request('/plans')).plans, []);
  const { plan: saved } = await request('/plans', {
    method: 'POST', status: 201, body: { clientRequestId: 'g29-save', plan: proposal },
  });
  assert.equal(saved.status, 'saved');
  await request(`/plans/${saved.id}/activate`, { method: 'POST' });
  const { checkIn } = await request('/check-ins/today', { method: 'PUT', body: { followedPlan: true } });
  assert.equal(checkIn.planId, saved.id);
  const range = `?from=${checkIn.checkDate}&to=${checkIn.checkDate}`;
  assert.equal((await request(`/calendar${range}`)).days[0].followedPlan, true);
  assert.deepEqual((await request(`/check-ins${range}`)).checkIns, [checkIn]);
  const progress = await request('/progress');
  assert.equal(progress.streakCount, 1);
  assert.equal(progress.remainingWeightKg, 5);
  const dashboard = await request('/dashboard');
  assert.equal(dashboard.activePlan.id, saved.id);
  assert.equal(dashboard.latestWeight.weightKg, 80);
  assert.equal(dashboard.adherence.streakCount, 1);
  assert.equal(dashboard.adherence.history.length, 21);
  assert.deepEqual(dashboard.adherence.history.find(({ date }) => date === checkIn.checkDate), {
    date: checkIn.checkDate, planId: saved.id, dayNumber: checkIn.planDayNumber, followedPlan: true,
  });

  const { conversation } = await request('/ai/conversations', { method: 'POST', body: {}, status: 201 });
  const messages = `/ai/conversations/${conversation.id}/messages`;
  const turn = await request(messages, {
    method: 'POST', status: 201, body: { content: 'A synthetic nutrition question', requestId: 'g29-chat' },
  });
  assert.equal(turn.assistantMessage.content, 'Synthetic chat reply');
  const pdf = new FormData();
  const report = syntheticPdf({ pageItems: [tableItems([
    ['Test Adı', 'Sonuç', 'Birim', 'Referans'],
    ['HEMOGLOBİN (HGB)', '13,5', 'g/dL', '12,0 - 17,5'],
  ])] });
  pdf.set('file', new Blob([report], { type: 'application/pdf' }), 'synthetic.pdf');
  pdf.set('content', 'A synthetic question about this report');
  pdf.set('requestId', 'g29-pdf-chat');
  pdf.set('locale', 'en');
  assert.deepEqual(await request(messages, { caller: bob, method: 'POST', body: pdf, status: 404 }),
    apiContract.responses.notFound.body);
  assert.equal(readPdf.mock.callCount(), 0);
  assert.equal(generateReply.mock.callCount(), 1);
  const pdfTurn = await request(messages, { method: 'POST', body: pdf, status: 201 });
  assert.equal(readPdf.mock.callCount(), 1);
  assert.equal(generateReply.mock.callCount(), 2);
  assert.deepEqual(generateReply.mock.calls[1].arguments[0].labResults.map(({ id }) => id), ['hemoglobin']);
  assert.equal(pdfTurn.userMessage.content, pdf.get('content'));
  // The stored lab reply is the assistant's own answer with the disclaimer, not a status list.
  assert.equal(pdfTurn.assistantMessage.content, `Synthetic PDF chat reply\n\n${labDisclaimers.en}`);
  assert.ok(pdfTurn.assistantMessage.content.endsWith(labDisclaimers.en));
  assert.deepEqual((await request(messages)).messages, [
    turn.userMessage, turn.assistantMessage, pdfTurn.userMessage, pdfTurn.assistantMessage,
  ]);
  assert.deepEqual(await request(messages, { caller: bob, status: 404 }), apiContract.responses.notFound.body);
  assert.deepEqual(await request(`/plans/${saved.id}`, { caller: bob, status: 404 }), apiContract.responses.notFound.body);
  const otherDashboard = await request(`/dashboard?userId=${userId}`, { caller: bob });
  assert.equal(otherDashboard.activePlan, null);
  assert.equal(otherDashboard.latestWeight, null);
  assert.equal(otherDashboard.adherence.streakCount, 0);
});
