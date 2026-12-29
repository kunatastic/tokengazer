import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../src/stats.js';
import { renderCard, renderPage, renderLanding, renderLlms, heatLevel } from '../src/render.js';

const r = { tool: 'claude', model: 'x', output: 0, cache_read: 0, cache_write: 0, reasoning: 0, estimated: false };

test('heatLevel', () => assert.deepEqual([0, 1, 50, 100].map((v) => heatLevel(v, 100)), [0, 1, 2, 4]));

test('card: headline, split, stat labels, 365+ cells, escapes login', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 3e9 }], '2026-11-12');
  const svg = renderCard('a<b', s, '2026-11-12');
  assert.match(svg, /^<svg[^>]+xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /3\.0B TOKENS OVER 1 ACTIVE DAYS/);
  assert.match(svg, /3\.0B Claude · 0 Codex/);
  assert.ok(!svg.includes('ESTIMATED'));
  for (const l of ['Tokens', 'Cost', 'Active days', 'Streak']) assert.ok(svg.includes(l), l);
  assert.ok((svg.match(/<rect class="d/g) || []).length >= 365);
  assert.ok(!svg.includes('a<b') && svg.includes('a&lt;b'));
  assert.ok(!/@import|url\(http/.test(svg));
});

test('card: estimated days render exactly like measured ones', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 2.5e9 }, { ...r, day: '2026-11-01', input: 9.7e9, estimated: true }], '2026-11-12');
  const svg = renderCard('k', s, '2026-11-12');
  assert.match(svg, /12\.2B TOKENS OVER 2 ACTIVE DAYS/);
  assert.ok(!/~|ESTIMATED|DASHED| est"|stroke-dasharray/.test(svg));
});

test('card: busiest day gets top shade', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 100 }, { ...r, day: '2026-11-11', input: 1 }], '2026-11-12');
  const svg = renderCard('k', s, '2026-11-12');
  const cells = (l) => (svg.match(new RegExp(`class="d${l}"[^>]*><title>`, 'g')) || []).length;
  assert.deepEqual([cells(4), cells(1)], [1, 1]);
});

test('card: null summary renders not-tracking card', () => assert.match(renderCard('x', null, '2026-11-12'), /not tracking yet/i));

test('page: contains card, year links, model breakdown and privacy note', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 5, model: 'claude-opus-5-5' }], '2026-11-12');
  const html = renderPage('kunatastic', s, [2026, 2025], 2026, 'https://h');
  assert.match(html, /<svg/);
  assert.match(html, /href="\?year=2025"/);
  assert.match(html, /claude-opus-5-5/);
  assert.match(html, /never leave your machine/i);
  assert.match(html, /https:\/\/h\/kunatastic\.svg/);
});

test('card: legend squares keep clear of the LESS and MORE labels', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 5 }], '2026-11-12');
  const svg = renderCard('k', s, '2026-11-12');
  const xs = [...svg.matchAll(/<rect class="d\d" x="(\d+)" y="352"/g)].map((m) => Number(m[1]));
  const less = Number(svg.match(/<text x="(\d+)" y="362" text-anchor="end">LESS/)[1]);
  const more = Number(svg.match(/<text x="(\d+)" y="362" text-anchor="end">MORE/)[1]);
  const labelWidth = 4 * 11 * 0.72; // 4 monospace glyphs at 11px with .12em letter-spacing
  assert.equal(xs.length, 5);
  assert.ok(less + 6 <= xs[0], `LESS ends at ${less}, first square at ${xs[0]}`);
  assert.ok(xs[4] + 12 + 6 <= more - labelWidth, `last square ends at ${xs[4] + 12}, MORE starts at ${more - labelWidth}`);
});

test('agent setup provides a complete, reviewable prompt on landing and profile pages', () => {
  const s = summarize([], '2026-11-12');
  for (const html of [renderLanding('https://h'), renderPage('alice', s, [], 2026, 'https://h')]) {
    const prompt = html.match(/<textarea[^>]*id="agent-prompt"[^>]*>([\s\S]*?)<\/textarea>/)?.[1];
    assert.ok(prompt, 'setup prompt is available without JavaScript');
    for (const expected of ['Node.js 20', 'macOS or Linux', 'npx --yes tokengazer', 'npx --yes tokengazer login', 'browser', 'public', 'background job', 'Ask before', 'Never print']) {
      assert.ok(prompt.includes(expected), expected);
    }
    assert.match(html, /<dialog[^>]*aria-labelledby="agent-title"/);
  }
});

test('landing escapes the public host in metadata and embed snippets', () => {
  const html = renderLanding('https://h/\"><script>alert(1)</script>');
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /&lt;script&gt;/);
});

test('empty profiles explain how to publish usage and keep the setup option', () => {
  const html = renderPage('alice', summarize([], '2026-11-12'), [], 2026, 'https://h');
  assert.match(html, /No model usage yet/);
  assert.match(html, /Add your agent/);
  assert.match(html, /data-copy-target="card-link"/);
});

test('landing: hero graph and totals come from the example profile', () => {
  const s = summarize([{ ...r, day: '2026-11-12', input: 3e9 }, { ...r, day: '2026-11-11', input: 1e6 }], '2026-11-12');
  const html = renderLanding('https://h', s, '2026-11-12');
  assert.match(html, /class="c4"[^>]*data-day="2026-11-12" data-v="3\.0B"/);
  assert.match(html, /<dt>Busiest day, Nov 12<\/dt><dd>3\.0B<\/dd>/);
});

test('landing: renders without the graph when there is no example data', () => {
  const html = renderLanding('https://h');
  assert.match(html, /<code id="local-command">npx tokengazer<\/code>/);
  assert.doesNotMatch(html, /class="year"|class="totals"|undefined|NaN/);
});

test('landing: the visible agent steps match the copied prompt', () => {
  const html = renderLanding('https://h');
  const text = (h) => h.replace(/<[^>]+>/g, '').replace(/`/g, '');
  const copied = text(html.match(/<textarea[^>]*id="agent-prompt"[^>]*>([\s\S]*?)<\/textarea>/)[1]);
  const steps = [...html.match(/class="prompt">([\s\S]*?)<\/div>/)[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]));
  assert.equal(steps.length, 5);
  steps.forEach((step, i) => assert.ok(copied.includes(`${i + 1}. ${step}`), step));
});

test('card: month labels never overlap', () => {
  for (const today of ['2026-12-27', '2026-11-12', '2027-01-31', '2026-06-01']) {
    const xs = [...renderCard('k', summarize([{ ...r, day: today, input: 1 }], today), today).matchAll(/<text x="(\d+)" y="226">/g)].map((m) => Number(m[1]));
    xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] >= 45, `${today}: ${xs[i]} and ${x}`));
  }
});

test('profile: long model lists collapse and unpriced models do not claim to cost $0', () => {
  const rows = [...Array(7)].map((_, i) => ({ ...r, model: `unknown-${i}`, day: '2026-11-12', input: 1000 * (i + 1) }));
  const html = renderPage('k', summarize(rows, '2026-11-12'), [2026], 2026, 'https://h');
  assert.match(html, /2 more models/);
  assert.match(html, /No price/);
  assert.doesNotMatch(html, /<td>\$0<\/td>/);
});

test('pages and llms.txt offer the card as a plain SVG link', () => {
  const page = renderPage('me', summarize([], '2026-01-01'), [2026], 2026, 'https://h');
  assert.match(page, /<code id="card-link">https:\/\/h\/me\.svg<\/code>/);
  assert.match(renderLanding('https://h'), /<code id="card-link">https:\/\/h\/&lt;you&gt;\.svg<\/code>/);
  assert.match(renderLlms('https://h'), /Card image link: https:\/\/h\/<github-username>\.svg/);
  for (const out of [page, renderLanding('https://h'), renderLlms('https://h')]) assert.doesNotMatch(out, /!\[tokens\]/);
});

test('landing and profile pages load Vercel Web Analytics', () => {
  for (const html of [renderLanding('https://h'), renderPage('me', summarize([], '2026-01-01'), [2026], 2026, 'https://h')])
    assert.match(html, /<script defer src="\/_vercel\/insights\/script\.js"><\/script>/);
});
