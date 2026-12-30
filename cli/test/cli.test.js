import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { offerLogin, chunk, chunkByDay, isNewer, pushWithNewer, settledVersion, latestVersion, push, pushDue, logout, scheduleCommand, writeConfig, readConfig } from '../src/cli.js';

function fakeHomeWithConfigAndCodexLog() {
  const home = mkdtempSync(join(tmpdir(), 'tg-'));
  writeConfig(home, { api_key: 'k', login: 'me', machine_id: 'mach-0001', host: 'https://h' });
  mkdirSync(join(home, '.codex/sessions/2026/10/30'), { recursive: true });
  writeFileSync(join(home, '.codex/sessions/2026/10/30/r.jsonl'), [
    JSON.stringify({ timestamp: '2026-10-30T07:24:09Z', type: 'turn_context', payload: { model: 'gpt-6-astra' } }),
    JSON.stringify({ timestamp: '2026-10-30T07:24:11Z', type: 'event_msg', payload: { type: 'token_count', info: {
      total_token_usage: { input_tokens: 1 }, last_token_usage: { input_tokens: 10, output_tokens: 2 } } } }),
  ].join('\n'));
  return home;
}

test('chunk splits into ≤500', () => assert.deepEqual(chunk(Array(1201).fill(0)).map((c) => c.length), [500, 500, 201]));

test('config is written with mode 600', () => {
  const home = fakeHomeWithConfigAndCodexLog();
  assert.equal(statSync(join(home, '.tokengazer/config.json')).mode & 0o777, 0o600);
  assert.equal(readConfig(home).login, 'me');
});

test('push sends chunks with bearer key', async () => {
  const home = fakeHomeWithConfigAndCodexLog(); const calls = [];
  const n = await push({ home, host: 'https://h', fetchImpl: async (u, o) => (calls.push([u, o]), new Response('{"stored":1}')) });
  assert.equal(calls[0][0], 'https://h/api/push');
  assert.equal(calls[0][1].headers.authorization, 'Bearer k');
  assert.equal(JSON.parse(calls[0][1].body).rows[0].tool, 'codex');
  assert.equal(n, 1);
});

test('push rejects on network error and leaves config unchanged', async () => {
  const home = fakeHomeWithConfigAndCodexLog(); const before = readFileSync(join(home, '.tokengazer/config.json'), 'utf8');
  await assert.rejects(push({ home, host: 'https://h', fetchImpl: async () => { throw new TypeError('fetch failed'); } }));
  assert.equal(readFileSync(join(home, '.tokengazer/config.json'), 'utf8'), before);
});

test('push rejects on non-200', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  await assert.rejects(push({ home, host: 'https://h', fetchImpl: async () => new Response('{"error":"bad day"}', { status: 400 }) }), /400/);
});

test('push without login rejects', async () => {
  const home = mkdtempSync(join(tmpdir(), 'tg-'));
  await assert.rejects(push({ home, host: 'https://h', fetchImpl: async () => new Response('{}') }), /login/);
});

test('schedule: launchd hourly, pinned version, npx next to the current node (works under nvm)', () => {
  const s = scheduleCommand('darwin', '/Users/me/.nvm/versions/node/v24/bin/node', '/Users/me', '0.1.0');
  assert.equal(s.file, '/Users/me/Library/LaunchAgents/dev.tokengazer.push.plist');
  assert.match(s.content, /<key>StartInterval<\/key>\s*<integer>3600<\/integer>/);
  assert.match(s.content, /<string>\/Users\/me\/.nvm\/versions\/node\/v24\/bin\/npx<\/string>\s*<string>-y<\/string>\s*<string>tokengazer@0\.1\.0<\/string>\s*<string>push<\/string>/);
  assert.match(s.content, /<key>PATH<\/key><string>\/Users\/me\/.nvm\/versions\/node\/v24\/bin:\/usr\/bin:\/bin<\/string>/);
  assert.ok(!s.content.includes('@latest'));
});
test('schedule: linux crontab line, pinned and logged', () =>
  assert.equal(scheduleCommand('linux', '/opt/node/bin/node', '/home/me', '0.1.0').content,
    "0 * * * * PATH=/opt/node/bin:/usr/bin:/bin /opt/node/bin/npx -y tokengazer@0.1.0 push >>/home/me/.tokengazer/push.log 2>&1"));

test('chunkByDay never splits a day across chunks', () => {
  const rows = [...Array(400)].map((_, i) => ({ day: `2026-01-${String(1 + (i % 3)).padStart(2, '0')}` }));
  const chunks = chunkByDay(rows, 250);
  for (const c of chunks) assert.ok(c.length <= 250);
  const seen = new Map();
  chunks.forEach((c, i) => c.forEach((r) => { if (seen.has(r.day)) assert.equal(seen.get(r.day), i, r.day); seen.set(r.day, i); }));
  assert.equal(chunks.flat().length, 400);
});

test('logout keeps machine_id so re-login reuses the same server rows', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  await logout({ home, log: () => {}, unschedule: () => {} });
  assert.deepEqual(readConfig(home), { machine_id: 'mach-0001' });
});

test('isNewer compares semver numerically and ignores prerelease tags', () => {
  assert.equal(isNewer('0.1.10', '0.1.9'), true);
  assert.equal(isNewer('0.2.0', '0.10.0'), false);
  assert.equal(isNewer('0.1.1', '0.1.1'), false);
  assert.equal(isNewer('0.0.0-stage', '0.1.0'), false);
});

test('latestVersion returns the newer npm version, or null when current or offline', async () => {
  const npm = (version) => async () => ({ json: async () => ({ version }) });
  assert.equal(await latestVersion({ fetchImpl: npm('0.2.0'), current: '0.1.1' }), '0.2.0');
  assert.equal(await latestVersion({ fetchImpl: npm('0.1.1'), current: '0.1.1' }), null);
  assert.equal(await latestVersion({ fetchImpl: async () => { throw new Error('offline'); }, current: '0.1.1' }), null);
});

const HOUR = 36e5;
const pushAt = async (home, status = 200) => {
  await push({ home, host: 'https://h', fetchImpl: async () => new Response('{"stored":1}', { status }) }).catch(() => {});
  return Date.now();
};

test('pushDue: true before the first upload', () => assert.equal(pushDue(fakeHomeWithConfigAndCodexLog()), true));

test('pushDue: hourly checks upload on the 12th tick, not before', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  const pushed = await pushAt(home);
  assert.equal(pushDue(home, pushed + 11 * HOUR), false);
  assert.equal(pushDue(home, pushed + 12 * HOUR - 60_000), true);
});

test('pushDue: a failed upload is retried on the next check', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  await pushAt(home, 500);
  assert.equal(pushDue(home), true);
});

test('pushDue: a last upload in the future (clock moved back) does not block uploads', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  const pushed = await pushAt(home);
  assert.equal(pushDue(home, pushed - 48 * HOUR), true);
});

test('bin: push from a background job skips when not due; --force uploads', async () => {
  const home = fakeHomeWithConfigAndCodexLog();
  writeConfig(home, { ...readConfig(home), host: 'http://127.0.0.1:1' });
  await pushAt(home);
  const bin = (...args) => spawnSync(process.execPath, [new URL('../bin/tokengazer.js', import.meta.url).pathname, 'push', ...args], { env: { ...process.env, HOME: home }, encoding: 'utf8' });
  const skipped = bin();
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.match(skipped.stdout, /Skipped/);
  assert.equal(bin('--force').status, 1);
});

const NOW = Date.parse('2026-12-27T12:00:00Z');
const registry = (hoursOld, { latest = Object.keys(hoursOld).at(-1), deprecated = [] } = {}) => async () => Response.json({
  'dist-tags': { latest },
  versions: Object.fromEntries(Object.keys(hoursOld).map((v) => [v, deprecated.includes(v) ? { deprecated: 'bad' } : {}])),
  time: Object.fromEntries(Object.entries(hoursOld).map(([v, h]) => [v, new Date(NOW - h * HOUR).toISOString()])),
});
const settled = (fetchImpl) => settledVersion({ fetchImpl, current: '0.1.3', now: NOW });

test('settledVersion: a release is ignored until it is 24 hours old', async () => {
  assert.equal(await settled(registry({ '0.1.3': 99, '0.1.4': 23 })), null);
  assert.equal(await settled(registry({ '0.1.3': 99, '0.1.4': 24 })), '0.1.4');
});
test('settledVersion: falls back to the newest release that is old enough', async () =>
  assert.equal(await settled(registry({ '0.1.9': 50, '0.1.10': 30, '0.1.11': 1 })), '0.1.10'));
test('settledVersion: skips deprecated and prerelease versions', async () =>
  assert.equal(await settled(registry({ '0.1.4': 90, '0.1.5': 50, '0.2.0-beta': 50 }, { latest: '0.1.5', deprecated: ['0.1.5'] })), '0.1.4'));
test('settledVersion: moving the latest tag back pulls a release', async () =>
  assert.equal(await settled(registry({ '0.1.3': 99, '0.1.4': 50 }, { latest: '0.1.3' })), null));
test('settledVersion: null when offline or npm answers with an error', async () => {
  assert.equal(await settled(async () => { throw new Error('offline'); }), null);
  assert.equal(await settled(async () => Response.json({ error: 'down' }, { status: 503 })), null);
});

test('pushWithNewer: runs push from the settled version', async () => {
  const calls = [];
  const spawnImpl = (cmd, args) => (calls.push([cmd, args]), { status: 0 });
  assert.equal(await pushWithNewer({ findVersion: async () => '0.1.4', spawnImpl }), true);
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /npx$/);
  assert.deepEqual(calls[0][1], ['-y', 'tokengazer@0.1.4', 'push']);
});
test('pushWithNewer: false when there is no newer version or it fails, so this version uploads', async () => {
  assert.equal(await pushWithNewer({ findVersion: async () => null, spawnImpl: () => assert.fail('must not spawn') }), false);
  assert.equal(await pushWithNewer({ findVersion: async () => '0.1.4', spawnImpl: () => ({ status: 1 }) }), false);
});

test('offerLogin: Enter or yes logs in, anything else does not', async () => {
  for (const [answer, expected] of [['', 1], ['y', 1], ['Yes', 1], ['n', 0], ['no', 0], ['what?', 0], [null, 0]]) {
    let logins = 0;
    const loggedIn = await offerLogin(mkdtempSync(join(tmpdir(), 'tg-')), { ask: async () => answer, loginImpl: async () => { logins++; } });
    assert.equal(loggedIn, expected === 1);
    assert.equal(logins, expected, `answer ${JSON.stringify(answer)}`);
  }
});

test('offerLogin: says what becomes public, and never asks someone already logged in', async () => {
  const home = mkdtempSync(join(tmpdir(), 'tg-'));
  const asked = [];
  const ask = async (q) => { asked.push(q); return 'n'; };
  await offerLogin(home, { ask });
  assert.match(asked[0], /public/);
  writeConfig(home, { api_key: 'k', login: 'me' });
  await offerLogin(home, { ask });
  assert.equal(asked.length, 1);
});

test('bin: without a terminal, prints how to log in instead of asking', () => {
  const home = mkdtempSync(join(tmpdir(), 'tg-'));
  const r = spawnSync(process.execPath, [new URL('../bin/tokengazer.js', import.meta.url).pathname], { env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /npx tokengazer login/);
  assert.doesNotMatch(r.stdout, /\[Y\/n\]/);
});
