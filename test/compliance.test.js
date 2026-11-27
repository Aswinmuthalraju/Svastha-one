import test from 'node:test';
import assert from 'node:assert/strict';
import { lint, siteReadiness } from '../src/lib/compliance.js';
import { ARTICLE_TEMPLATES } from '../src/lib/articles.js';
import { TEMPLATES, renderTemplate } from '../src/lib/templates.js';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { normalizePhone } from '../src/lib/phone.js';

const rules = (t) => lint(t).map((v) => v.rule);

test('flags the claims the advertising guidance forbids', () => {
  assert.deepEqual(rules('Read what our patients say about us'), ['testimonial']);
  assert.deepEqual(rules('See our before and after gallery'), ['before-after']);
  assert.ok(rules('The best dentist in town').includes('superlative'));
  assert.ok(rules('No. 1 clinic').includes('superlative'));
  assert.ok(rules('Guaranteed painless treatment').includes('guarantee'));
  assert.ok(rules('Book now. Limited time 20% off').includes('inducement'));
  assert.ok(rules('Refer and earn rewards').includes('referral-reward'));
  assert.ok(rules('A herbal cure for gum disease').includes('drug-claim'));
});

test('plain factual copy passes', () => {
  assert.deepEqual(lint('Our dentists treat adults and children by appointment in Mylapore, Chennai.'), []);
  assert.deepEqual(lint('Root canal treatment: fee range 3,500 to 9,000 rupees.'), []);
});

test('every shipped education template passes the linter', () => {
  for (const a of ARTICLE_TEMPLATES) assert.deepEqual(lint(`${a.title}\n${a.body}`), [], a.key);
});

test('no WhatsApp template carries promotional language', () => {
  for (const [key, langs] of Object.entries(TEMPLATES)) {
    assert.ok(langs.en && langs.hi && langs.ta, `${key} exists in en, hi and ta`);
    assert.deepEqual(lint(langs.en), [], key);
  }
});

test('site readiness requires registration numbers and fee ranges', () => {
  const clinic = { address: '1 Road', phone: '+919840000000' };
  const bad = siteReadiness({ clinic, doctors: [{ name: 'A', qualification: 'BDS' }], services: [{ name: 'RCT', fee_min: NaN, fee_max: NaN }], about: '' });
  assert.equal(bad.ready, false);
  const good = siteReadiness({ clinic, doctors: [{ name: 'A', qualification: 'BDS', council_reg: 'TN-1' }], services: [{ name: 'RCT', fee_min: 3500, fee_max: 9000 }], about: 'A dental clinic.' });
  assert.equal(good.ready, true);
});

test('templates render variables in all languages', () => {
  for (const l of ['en', 'hi', 'ta']) {
    const t = renderTemplate('sitting_reminder', l, { name: 'Meera', clinic: 'Sunrise', when: 'Tue 24 Nov', what: 'root canal', n: 2, total: 3 });
    assert.match(t, /Sunrise/);
    assert.doesNotMatch(t, /\{\{/);
  }
});

test('phone numbers normalise to E.164 and reject junk', () => {
  assert.equal(normalizePhone('98400 12345'), '+919840012345');
  assert.equal(normalizePhone('+91-98400-12345'), '+919840012345');
  assert.equal(normalizePhone('09840012345'), '+919840012345');
  assert.equal(normalizePhone('1234567890'), null);
  assert.equal(normalizePhone('abc'), null);
});

test('csv handles quotes and neutralises formula injection on export', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n'), [['a', 'b'], ['x, y', 'he said "hi"']]);
  assert.match(toCsv([['=cmd()', 'ok']]), /^'=cmd\(\),ok/);
});
