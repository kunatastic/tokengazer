import { fmt } from './stats.js';

const W = 900;
const CELL = 12;
const STEP = 15;
const GRID_X = 64;
const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const STYLE = `<style>
text{font-family:${FONT};fill:#8b8b8b;font-size:11px;letter-spacing:.12em}
.h{fill:#ededed;font-size:14px}.v{fill:#f5f5f5;font-size:24px;letter-spacing:0}.l{font-size:11px;letter-spacing:.04em}
.box{fill:none;stroke:#2a2a2a}.d0{fill:#1f1a17}.d1{fill:#4a2a19}.d2{fill:#7a3a1d}.d3{fill:#b04f22}.d4{fill:#e8692c}
.mark{fill:#e8692c;letter-spacing:.04em}
</style>`;

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const RAMP = { '2,0': '#7a3a1d', '1,1': '#b04f22', '2,2': '#e8692c' };

function logoCells(light = false) {
  let out = '';
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
    out += `<rect x="${4 + x * 32}" y="${4 + y * 32}" width="28" height="28" rx="6" fill="${RAMP[`${x},${y}`] || (light ? '#e8e2dd' : '#2a211c')}"/>`;
  }
  return out;
}

export function logoSvg({ light = false, tile = false } = {}) {
  const bg = tile ? '<rect x="-8" y="-8" width="116" height="116" rx="26" fill="#111"/>' : '';
  const box = tile ? '-8 -8 116 116' : '0 0 100 100';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="${box}">${bg}${logoCells(light)}</svg>`;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

export function heatLevel(v, max) {
  return v ? Math.min(4, Math.ceil((4 * v) / max)) : 0;
}

const iso = (t) => new Date(t).toISOString().slice(0, 10);

function grid(s, today) {
  const end = Date.parse(`${today}T00:00:00Z`);
  const start = end - (new Date(end).getUTCDay() + 52 * 7) * 864e5;
  let max = 0;
  for (let t = start; t <= end; t += 864e5) max = Math.max(max, s.byDay.get(iso(t)) || 0);
  const cells = [];
  const months = [];
  let lastMonth = -1;
  let lastCol = -3;
  for (let t = start, i = 0; t <= end; t += 864e5, i++) {
    const day = iso(t);
    const col = Math.floor(i / 7);
    const row = i % 7;
    const x = GRID_X + col * STEP;
    const m = new Date(t).getUTCMonth();
    if (row === 0 && m !== lastMonth) {
      if (col - lastCol < 3) months.pop();
      if (col < 51) months.push(`<text x="${x}" y="226">${MONTHS[m]}</text>`);
      lastMonth = m;
      lastCol = col;
    }
    const cls = `d${heatLevel(s.byDay.get(day) || 0, max)}`;
    cells.push(`<rect class="${cls}" x="${x}" y="${236 + row * STEP}" width="${CELL}" height="${CELL}" rx="2"><title>${day}: ${fmt(s.byDay.get(day) || 0)}</title></rect>`);
  }
  return months.join('') + cells.join('');
}

function stat(i, label, value) {
  const x = 24 + i * 216;
  return `<rect class="box" x="${x}" y="52" width="204" height="78" rx="6"/><text class="l" x="${x + 16}" y="76">${label}</text><text class="v" x="${x + 16}" y="112">${esc(value)}</text>`;
}

export function renderCard(login, s, today) {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}"`;
  const mark = `<g class="logo" transform="translate(${W - 124},16) scale(.2)">${logoCells()}</g><text class="mark" x="${W - 24}" y="32" text-anchor="end">tokengazer</text>`;
  if (!s || !s.tokens) {
    return `${head} height="96" viewBox="0 0 ${W} 96" role="img" aria-label="@${esc(login)} is not tracking yet">${STYLE}<rect width="100%" height="100%" rx="10" fill="#111"/>${mark}<text class="h" x="24" y="32">@${esc(login)}</text><text x="24" y="70">NOT TRACKING YET · RUN npx tokengazer login</text></svg>`;
  }
  const headline = `${fmt(s.tokens)} TOKENS OVER ${s.activeDays} ACTIVE DAYS`;
  const label = `@${login}: ${headline}`;
  return `${head} height="380" viewBox="0 0 ${W} 380" role="img" aria-label="${esc(label)}">${STYLE}
<rect width="100%" height="100%" rx="10" fill="#111"/>${mark}<text class="h" x="24" y="32">@${esc(login)}</text>
${stat(0, 'Tokens', fmt(s.tokens))}${stat(1, 'Cost', `$${fmt(s.cost)}`)}${stat(2, 'Active days', String(s.activeDays))}${stat(3, 'Streak', `${s.streak}d`)}
<text class="h" x="24" y="170">${esc(headline)}</text>
<text x="24" y="192">${fmt(s.byTool.claude || 0)} Claude · ${fmt(s.byTool.codex || 0)} Codex</text>
<text x="24" y="${236 + STEP + 10}">MON</text><text x="24" y="${236 + 3 * STEP + 10}">WED</text><text x="24" y="${236 + 5 * STEP + 10}">FRI</text>
${grid(s, today)}
<text x="24" y="362">SHADE IS RELATIVE TO THE BUSIEST DAY</text>
<text x="${W - 146}" y="362" text-anchor="end">LESS</text>${[0, 1, 2, 3, 4].map((l) => `<rect class="d${l}" x="${W - 138 + l * 15}" y="352" width="${CELL}" height="${CELL}" rx="2"/>`).join('')}<text x="${W - 24}" y="362" text-anchor="end">MORE</text>
</svg>`;
}

const REPO = 'https://github.com/kunatastic/tokengazer';
export const EXAMPLE = 'kunatastic';

const niceDay = (day) => `${MONTHS[Number(day.slice(5, 7)) - 1][0]}${MONTHS[Number(day.slice(5, 7)) - 1].slice(1).toLowerCase()} ${Number(day.slice(8))}`;

// Shades by rank, unlike the card: at this size one huge day would leave every other day looking the same.
function heatDays(s, today) {
  const end = Date.parse(`${today}T00:00:00Z`);
  const endOfWeek = end + (6 - new Date(end).getUTCDay()) * 864e5;
  const active = [...s.byDay].filter(([day]) => day <= today && Date.parse(`${day}T00:00:00Z`) > endOfWeek - 53 * 7 * 864e5).sort();
  const span = active.length ? Math.ceil((endOfWeek - Date.parse(`${active[0][0]}T00:00:00Z`) + 1) / (7 * 864e5)) : 0;
  const weeks = Math.min(53, Math.max(26, span));
  const ranked = active.map(([, v]) => v).sort((a, b) => a - b);
  const days = [];
  for (let t = endOfWeek - (weeks * 7 - 1) * 864e5; t <= end; t += 864e5) {
    const value = s.byDay.get(iso(t)) || 0;
    days.push({ day: iso(t), value, level: value ? Math.ceil((4 * (ranked.indexOf(value) + 1)) / ranked.length) : 0 });
  }
  return { weeks, days, last: active.at(-1) };
}

function yearGraph(login, s, today, caption = '') {
  const { weeks, days, last } = heatDays(s, today);
  const cells = days.map((d, i) => `<i class="c${d.level}" style="--w:${Math.floor(i / 7)}" data-d="${niceDay(d.day)}" data-day="${d.day}" data-v="${fmt(d.value)}"></i>`).join('');
  const months = [];
  let lastCol = -3;
  for (let i = 7; i < days.length; i += 7) {
    const col = i / 7;
    if (days[i].day.slice(0, 7) !== days[i - 7].day.slice(0, 7) && col < weeks - 1 && col - lastCol >= 3) {
      months.push(`<span style="grid-column:${col + 1}">${niceDay(days[i].day).slice(0, 3)}</span>`);
      lastCol = col;
    }
  }
  return `<section class="bleed" style="--weeks:${weeks}" aria-label="Token graph for @${esc(login)}"><div class="year" role="img" aria-label="Daily token activity up to ${today}">${cells}</div><div class="months" aria-hidden="true">${months.join('')}</div>
<div class="readout"><span>${caption}</span><span id="day">${last ? `${niceDay(last[0])} · ${fmt(last[1])} tokens` : 'No activity yet'}</span></div></section>`;
}

function totals(s) {
  const [topDay, top] = [...s.byDay].reduce((a, b) => (b[1] > a[1] ? b : a));
  const items = [['Tokens', fmt(s.tokens)], ['At API list price', `$${Math.round(s.cost).toLocaleString('en-US')}`], ['Active days', s.activeDays], [`Busiest day, ${niceDay(topDay)}`, fmt(top)]];
  return `<dl class="totals">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

const SITE_STYLE = `<style>
@font-face{font-family:Geist;src:url('/fonts/geist-latin-wght-normal.woff2') format('woff2');font-style:normal;font-weight:100 900;font-display:swap}
@font-face{font-family:"Geist Mono";src:url('/fonts/geist-mono-latin-wght-normal.woff2') format('woff2');font-style:normal;font-weight:100 900;font-display:swap}
:root{color-scheme:dark;--bg:#0c0c0e;--panel:#141315;--line:#28282c;--fg:#f1f0ef;--soft:#c4c1c6;--dim:#a2a1aa;--hot:#f08450;--ink:#20120c;--sans:Geist,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;--mono:"Geist Mono",${FONT}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--fg);font:400 16px/1.55 var(--sans);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
a{color:inherit;text-decoration:none}button,input,textarea{font:inherit}button{cursor:pointer}button:disabled{cursor:wait}::selection{background:#833e27;color:#fff}:focus-visible{outline:2px solid var(--hot);outline-offset:4px}
.skip{position:absolute;top:-80px;left:16px;z-index:5;background:var(--hot);color:var(--ink);padding:8px 16px}.skip:focus{top:12px}
code,pre{font-family:var(--mono)}code{font-size:.9em}p{margin:0}
h1,h2,h3{margin:0;text-wrap:balance}h1{font-size:clamp(42px,6.1vw,88px);font-weight:580;letter-spacing:-.055em;line-height:.96;overflow-wrap:anywhere}h1 em{font-style:normal;color:var(--hot)}h2{font-size:clamp(32px,4vw,52px);font-weight:560;letter-spacing:-.04em;line-height:1.05}h3{font-size:22px;font-weight:500;letter-spacing:-.02em;margin-bottom:10px}
.wrap{max-width:1296px;margin:auto;padding:0 40px}
.site-header{height:76px;display:flex;align-items:center;justify-content:space-between;gap:24px}.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:19px;letter-spacing:-.65px}.brand svg{width:27px;height:27px}.nav{display:flex;align-items:center;gap:28px;font-size:14px;color:var(--dim)}.nav a:hover,footer a:hover{color:var(--fg)}
.button{display:inline-flex;justify-content:center;align-items:center;gap:10px;min-height:44px;padding:10px 18px;border:1px solid #353539;border-radius:8px;background:#1b1b1e;color:var(--fg);font-size:14px;font-weight:500;white-space:nowrap;transition:background .15s}.button:hover{background:#29292d}.button.primary{background:var(--hot);border-color:var(--hot);color:var(--ink)}.button.primary:hover{background:#ffa372;border-color:#ffa372}
.copy{border:0;background:transparent;color:var(--dim);min-height:40px;padding:0 12px;font:12px var(--mono);border-radius:6px;white-space:nowrap}.copy:hover{background:#ffffff0d;color:var(--fg)}
.textlink{background:none;border:0;padding:14px 0 0;color:var(--soft);font-size:14px}.textlink:hover{color:var(--hot)}
.top{display:grid;grid-template-columns:1fr 330px;gap:48px;align-items:end;padding:44px 0 48px}.pitch p{font-size:17px;line-height:1.5;color:var(--soft);margin-bottom:20px}.pitch>.button{width:100%;min-height:56px;font-size:16px}
.run{display:flex;align-items:center;gap:12px;background:var(--hot);color:var(--ink);border-radius:8px;padding:8px 8px 8px 18px;font-family:var(--mono)}.run code{flex:1;font-size:15px;font-weight:550}.run .copy{color:var(--ink);background:#0000001a}.run .copy:hover{background:#0000002e;color:var(--ink)}
.years{display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:18px;font-size:17px;color:var(--dim)}.years a{padding:4px 0;border-bottom:2px solid transparent}.years a:hover{color:var(--fg)}.years [aria-current]{color:var(--fg);border-color:var(--hot)}
.bleed{--s:max(calc(100vw / var(--weeks)),26px);width:100vw;margin-left:calc(50% - 50vw);overflow:hidden}.year,.months{display:grid;grid-auto-columns:var(--s);justify-content:end}.year{grid-auto-flow:column;grid-template-rows:repeat(7,var(--s))}.months{grid-template-columns:repeat(var(--weeks),var(--s));padding-top:8px;font:12px var(--mono);color:var(--dim)}.months span{grid-row:1;padding-left:calc(var(--s)*.08);white-space:nowrap;width:0}
.year i{margin:calc(var(--s)*.08);border-radius:calc(var(--s)*.14);animation:lit .5s both;animation-delay:calc(var(--w)*18ms)}.year i:hover{outline:2px solid #fff;outline-offset:1px}@keyframes lit{from{background:#141315;transform:scale(.7)}}
.c0{background:#1a1715}.c1{background:#4a2a19}.c2{background:#7a3a1d}.c3{background:#b04f22}.c4{background:#f08450}
.readout{max-width:1296px;margin:auto;padding:16px 40px 0;display:flex;justify-content:space-between;gap:16px;font:13px var(--mono);color:var(--dim)}.readout a{color:var(--fg)}
.totals{display:grid;grid-template-columns:repeat(4,1fr);margin:48px 0 0;gap:24px}.totals dt{color:var(--dim);font-size:14px}.totals dd{margin:2px 0 0;font-size:clamp(28px,3.6vw,46px);font-weight:540;letter-spacing:-.04em;line-height:1.15}
.how,.private,.find,.qa,.models,.embed{padding-top:136px}.how ol{list-style:none;margin:56px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:72px 40px}.how li{display:flex;flex-direction:column;gap:24px;min-width:0}.how li p,.private p,.embed>p{color:var(--dim);max-width:46ch}.how .term{flex:1}.how li.wide{grid-column:1/-1}
.card{margin:0;background:var(--panel);border-radius:12px;padding:clamp(12px,3vw,40px)}.card img{display:block;width:100%;height:auto}.card figcaption{display:flex;gap:12px;align-items:center;margin-top:20px;font-size:14px;color:var(--soft)}.card figcaption code{flex:1;min-width:0;overflow-x:auto;white-space:nowrap}
.term{margin:0;padding:26px 28px;background:var(--panel);border-radius:12px;font-size:14px;line-height:1.7;color:#aaa6ad;overflow-x:auto}.term b{font-weight:500;color:var(--fg)}.term em{font-style:normal;color:var(--hot)}
.handoff{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-top:40px}.handoff p{font-size:18px}
.private{display:grid;grid-template-columns:1fr 1fr;gap:40px}.private h2{margin-bottom:28px}.private p{margin-top:20px}
.find form{display:flex;align-items:center;margin-top:28px;border-bottom:2px solid #4a4448;font-size:clamp(28px,5vw,60px);letter-spacing:-.04em}.find form:focus-within{border-color:var(--hot)}.find form>span{color:var(--hot)}.find input{flex:1;min-width:0;background:none;border:0;outline:0;color:var(--fg);padding:14px 6px;letter-spacing:inherit}.find input::placeholder{color:#6d6870}.find .button{letter-spacing:0}
.qa{display:grid;grid-template-columns:1fr 2fr;gap:40px}.qa details{border-bottom:1px solid var(--line);padding:20px 0}summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:16px;font-size:18px}summary::-webkit-details-marker{display:none}summary:after{content:"+";color:var(--dim)}[open]>summary:after{content:"−"}.qa p{color:var(--dim);margin-top:12px;max-width:62ch}.qa code{overflow-wrap:anywhere}
.models table{width:100%;border-collapse:collapse;margin-top:40px;font-size:17px;table-layout:fixed}.models th{font-size:14px;font-weight:400;color:var(--dim);text-align:left;padding:0 0 10px}.models td{padding:16px 0 14px;vertical-align:bottom}.models tr>:nth-child(1){width:64%}.models tr>:nth-child(n+2){text-align:right;font-variant-numeric:tabular-nums}.models td:nth-child(3){color:var(--dim)}
.name{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;font-size:20px;letter-spacing:-.02em;overflow-wrap:anywhere}.name small{font-size:14px;color:var(--dim);letter-spacing:0}.bar{display:block;height:14px;margin-top:10px;border-radius:3px;background:var(--hot);min-width:3px}.models details{margin-top:24px;border-top:1px solid var(--line);padding-top:20px}.models details table{margin-top:12px}.models details .bar{height:6px}.empty{margin-top:28px;font-size:18px;color:var(--soft)}
.embed>p{margin:16px 0 32px}.embed>.note{margin:32px 0 0;font-size:14px;max-width:78ch}
footer{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;border-top:1px solid var(--line);padding:26px 0 30px;margin-top:136px;font-size:13px;color:var(--dim)}footer .brand{font-size:14px;letter-spacing:-.3px}footer .brand svg{width:20px;height:20px}footer nav{display:flex;gap:22px}
dialog{color:var(--fg);background:#1a181a;border:0;border-radius:14px;width:min(680px,calc(100% - 28px));max-height:calc(100dvh - 40px);padding:0;box-shadow:0 24px 100px #0008}dialog::backdrop{background:#000b;backdrop-filter:blur(6px)}body:has(dialog[open]){overflow:hidden}
.strip{display:grid;grid-template-columns:repeat(34,1fr);gap:3px;padding:3px}.strip i{aspect-ratio:1;border-radius:3px}.sheet{padding:30px 36px 34px}.dialog-head{display:flex;align-items:start;justify-content:space-between;gap:20px}dialog h2{font-size:clamp(30px,5vw,42px)}.intro{color:var(--soft);margin:14px 0 24px}.close{flex:none;width:40px;height:40px;border:0;background:#ffffff0d;border-radius:8px;display:grid;place-items:center;color:var(--dim);font-size:20px;line-height:1}.close:hover{background:#ffffff1a;color:var(--fg)}
.prompt{font-size:15.5px;line-height:1.5;color:#dcd8dd}.prompt ol{list-style:none;counter-reset:n;margin:18px 0;padding:0;display:grid;gap:13px}.prompt li{counter-increment:n;position:relative;padding-left:40px}.prompt li:before{content:counter(n);position:absolute;left:0;top:-1px;width:25px;height:25px;border-radius:5px;display:grid;place-items:center;font:500 13px var(--mono);color:#ffd9c4;background:#7a3a1d}.prompt li:nth-child(2):before{background:#94431f}.prompt li:nth-child(3):before{background:#b04f22;color:#fff}.prompt li:nth-child(4):before{background:#d56a38;color:var(--ink)}.prompt li:nth-child(5):before{background:var(--hot);color:var(--ink)}.prompt code{color:var(--hot);white-space:nowrap}.prompt>p:last-child{color:var(--dim);font-size:14px}
.offscreen{position:absolute;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none}dialog .primary{width:100%;min-height:52px;margin-top:24px;font-size:16px}.copy-status{text-align:center;font:13px/1.6 var(--mono);color:var(--hot);margin-top:12px}.copy-status:empty,.global-status:empty{display:none}.global-status{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#262020;border:1px solid #61412f;border-radius:7px;padding:10px 18px;z-index:5;font-size:13px;width:max-content;max-width:90vw}
@media(max-width:860px){.wrap{padding:0 20px}.nav-link{display:none}.readout{padding:12px 20px 0}.top{grid-template-columns:1fr;gap:28px;padding:28px 0 36px}.totals{grid-template-columns:1fr 1fr}.how ol,.private,.qa{grid-template-columns:1fr}.how ol{gap:52px;margin-top:36px}.how,.private,.find,.qa,.models,.embed{padding-top:88px}.term{font-size:12.5px;padding:20px}.handoff{flex-direction:column;align-items:start}footer{margin-top:88px}.sheet{padding:22px 22px 24px}.strip{grid-template-columns:repeat(17,1fr)}.strip i:nth-child(n+18){display:none}.models table{font-size:15px}.models tr>:nth-child(1){width:54%}.name{font-size:17px;gap:2px 8px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}.year i{animation:none}}
</style>`;

const SITE_SCRIPT = `<script defer src="/_vercel/insights/script.js"></script><script>
const dialog = document.getElementById('agent-dialog');
document.querySelectorAll('[data-agent]').forEach(button => button.addEventListener('click', () => dialog.showModal()));
document.getElementById('close-agent').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
document.querySelectorAll('[data-copy],[data-copy-target]').forEach(button => button.addEventListener('click', async () => {
  const target = document.getElementById(button.dataset.copyTarget);
  const value = target ? (target.value ?? target.textContent) : button.dataset.copy;
  const status = document.getElementById(dialog.open ? 'agent-status' : 'copy-status');
  const label = button.textContent;
  button.disabled = true;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = 'Copied!';
    status.textContent = target?.id === 'agent-prompt' ? 'Ready. Paste it into your coding agent.' : 'Copied to clipboard.';
  } catch {
    if (target) { const selection = getSelection(); const range = document.createRange(); range.selectNodeContents(target); selection.removeAllRanges(); selection.addRange(range); target.focus(); target.select?.(); }
    status.textContent = 'Clipboard unavailable. Select the text and copy it manually.';
  }
  setTimeout(() => { button.textContent = label; button.disabled = false; }, 1800);
  if (!dialog.open) setTimeout(() => { status.textContent = ''; }, 5000);
}));
const lookup = document.getElementById('profile-lookup');
lookup?.addEventListener('submit', event => {
  event.preventDefault();
  const input = lookup.elements.username;
  const username = input.value.trim().replace(/^@/, '');
  input.setCustomValidity(/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(username) ? '' : 'Enter a GitHub username (letters, numbers and hyphens, up to 39 characters).');
  if (input.reportValidity()) location.assign('/' + encodeURIComponent(username));
});
lookup?.elements.username.addEventListener('input', event => event.target.setCustomValidity(''));
document.querySelector('.year')?.addEventListener('mouseover', event => {
  const { d, v } = event.target.dataset;
  if (d) document.getElementById('day').textContent = d + ' · ' + v + ' tokens';
});
</script>`;

const AGENT_INTRO = 'Set up tokengazer, a public graph of my Claude Code and Codex token usage.';
const AGENT_STEPS = [
  { text: "Check that I have Node.js 20+ on macOS or Linux. If not, tell me. Don't install it." },
  { run: 'npx --yes tokengazer', text: 'Show me my stats. Nothing is uploaded yet.' },
  { text: 'Tell me that login makes my daily token totals public and installs a background job that updates itself. Ask before you continue.' },
  { run: 'npx --yes tokengazer login', text: 'Keep this running, and show me the GitHub link and code so I can approve it in my browser.' },
  { text: 'Give me my profile link and the SVG link to my card.' },
];
const AGENT_RULE = 'If a step fails, show me the error and stop. Never print ~/.tokengazer/config.json.';
const AGENT_PROMPT = [AGENT_INTRO, '', ...AGENT_STEPS.map(({ run, text }, i) => `${i + 1}. ${run ? `Run \`${run}\`. ` : ''}${text}`), '', AGENT_RULE].join('\n');

function agentSetup(s, today) {
  const strip = heatDays(s, today).days.slice(-34).map((d) => `<i class="c${d.level}"></i>`).join('');
  return `<dialog id="agent-dialog" aria-labelledby="agent-title" aria-describedby="agent-description"><div class="strip" aria-hidden="true">${strip}</div><div class="sheet">
<div class="dialog-head"><h2 id="agent-title">Hand it to your agent.</h2><button class="close" id="close-agent" type="button" aria-label="Close agent setup">×</button></div>
<p class="intro" id="agent-description">Paste this into Claude Code, Codex or any agent with a terminal.</p>
<div class="prompt"><p>${esc(AGENT_INTRO)}</p><ol>${AGENT_STEPS.map(({ run, text }) => `<li>${run ? `Run <code>${esc(run)}</code>. ` : ''}${esc(text)}</li>`).join('')}</ol><p>${esc(AGENT_RULE)}</p></div>
<textarea id="agent-prompt" class="offscreen" tabindex="-1" aria-hidden="true" readonly>${esc(AGENT_PROMPT)}</textarea>
<button type="button" class="button primary" data-copy-target="agent-prompt">Copy prompt</button>
<p id="agent-status" class="copy-status" role="status"></p></div></dialog><p id="copy-status" class="global-status" role="status"></p>`;
}

function siteHeader() {
  return `<a class="skip" href="#main">Skip to content</a><header class="site-header"><a class="brand" href="/" aria-label="tokengazer home">${logoSvg().replace('<svg ', '<svg aria-hidden="true" ')}tokengazer</a><nav class="nav" aria-label="Main navigation"><a class="nav-link" href="/#how-it-works">How it works</a><a class="nav-link" href="${REPO}">GitHub <span aria-hidden="true">↗</span></a><button class="button" type="button" data-agent>Add your agent</button></nav></header>`;
}

function siteFooter() {
  return `<footer><a class="brand" href="/">${logoSvg().replace('<svg ', '<svg aria-hidden="true" ')}tokengazer</a><span>Built for the way you build.</span><nav aria-label="Footer"><a href="${REPO}">Source ↗</a><a href="/llms.txt">llms.txt</a><span>MIT licensed</span></nav></footer>`;
}

const TOP_MODELS = 5;

function modelTable(models, total) {
  const rows = models.map((m) => `<tr><td><span class="name">${esc(m.model)} <small>${m.tool === 'claude' ? 'Claude Code' : esc(m.tool === 'codex' ? 'Codex' : m.tool)}</small></span><span class="bar" aria-hidden="true" style="width:${((m.tokens / total) * 100).toFixed(2)}%"></span></td><td>${fmt(m.tokens)}</td><td>${m.cost ? `$${fmt(m.cost)}` : 'No price'}</td></tr>`).join('');
  return `<table><thead><tr><th scope="col">Model</th><th scope="col">Tokens</th><th scope="col">List price</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function embedCard(login, link) {
  return `<figure class="card"><a href="/${esc(login)}"><img src="/${esc(login)}.svg" width="900" height="380" loading="lazy" alt="Live token card for @${esc(login)}"></a><figcaption><code id="card-link">${esc(link)}</code><button class="copy" type="button" data-copy-target="card-link">Copy link</button></figcaption></figure>`;
}

export function renderPage(login, s, years, year, host) {
  const today = iso(Date.now());
  const yearEnd = `${year}-12-31`;
  const graphEnd = yearEnd < today ? yearEnd : today;
  const top = s.byModel.slice(0, TOP_MODELS);
  const rest = s.byModel.slice(TOP_MODELS);
  const models = top.length
    ? modelTable(top, s.tokens) + (rest.length ? `<details><summary>${rest.length} more ${rest.length === 1 ? 'model' : 'models'}</summary>${modelTable(rest, s.tokens)}</details>` : '')
    : '<p class="empty">No model usage yet. Run <code>npx tokengazer push</code> after your next coding session.</p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>@${esc(login)} · tokengazer</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="preload" href="/fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>${SITE_STYLE}</head>
<body><div class="wrap">${siteHeader()}<main id="main">
<section class="top"><h1>@${esc(login)}</h1><div class="pitch">${years.length > 1 ? `<nav class="years" aria-label="Activity year">${years.map((y) => `<a href="?year=${y}"${y === year ? ' aria-current="page"' : ''}>${y}</a>`).join('')}</nav>` : ''}<button type="button" class="button primary" data-copy-target="card-link">Copy card link</button></div></section>
${yearGraph(login, s, graphEnd)}
${s.tokens ? totals(s) : ''}
<section class="models"><h2>Models</h2>${models}</section>
<section class="embed"><h2>Take it with you.</h2><p>A live SVG of your card. Use the link anywhere that shows an image.</p>${embedCard(login, `${host}/${login}.svg`)}
<p class="note">Totals and models cover all time. Prices are API list prices, not subscription spend, and leave out models we have no price for. Days before local logs were kept are estimated from prompt history. Prompts, code and file paths never leave your machine.</p></section>
</main>${siteFooter()}</div>${agentSetup(s, today)}${SITE_SCRIPT}</body></html>`;
}

const table = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;

export function renderStats({ users, machines, active, signups, events, topCards }) {
  const missing = '<p><small>Analytics Engine unavailable (needs CF_ACCOUNT_ID and CF_API_TOKEN).</small></p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>tokengazer stats</title><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>body{margin:0;background:#0a0a0a;color:#ddd;font:14px/1.5 ${FONT}}main{max-width:900px;margin:40px auto;padding:0 16px}
table{border-collapse:collapse;margin:8px 0 24px}td,th{text-align:left;padding:4px 12px 4px 0;border-bottom:1px solid #222}th{color:#888;font-weight:normal}small{color:#888}</style></head>
<body><main><h1>tokengazer stats</h1>
<table><tr><th>Users</th><td>${users}</td></tr><tr><th>Machines</th><td>${machines}</td></tr><tr><th>Active uploaders (7d)</th><td>${active}</td></tr></table>
<h2>Signups (30d)</h2>${table(['Day', 'Signups'], signups.map((r) => [r.day, r.n]))}
<h2>Events (30d)</h2>${events ? table(['Day', 'Event', 'Count'], events.map((r) => [r.day, r.event, r.n])) : missing}
<h2>Most viewed cards (7d)</h2>${topCards ? table(['Login', 'Views'], topCards.map((r) => [r.login, r.n])) : missing}
<p><small>Card views are approximate: GitHub's image proxy caches cards for up to an hour.</small></p>
</main></body></html>`;
}

const PUBLISHED_ROW = { day: '2026-12-27', tool: 'claude', model: 'claude-opus-5-6', input: 418, output: 110606, cache_read: 21520041, cache_write: 724533, reasoning: 0, estimated: false };

export function renderLanding(host, s = { tokens: 0, byDay: new Map() }, today = iso(Date.now())) {
  const safeHost = esc(host);
  const title = 'tokengazer · a contribution graph for your AI tokens';
  const desc = 'See the work behind your AI workflow. Track Claude Code and Codex tokens, share your contribution graph, and connect with one agent prompt.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="canonical" href="${safeHost}/"><link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt">
<meta property="og:type" content="website"><meta property="og:url" content="${safeHost}/"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}"><link rel="preload" href="/fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>${SITE_STYLE}</head>
<body><div class="wrap">${siteHeader()}<main id="main">
<section class="top"><h1>Code is cheap.<br><em>Show me the prompt.</em></h1>
<div class="pitch"><p>A contribution graph for the tokens you burn in Claude Code and Codex.</p>
<div class="run"><span aria-hidden="true">$</span><code id="local-command">npx tokengazer</code><button class="copy" type="button" data-copy-target="local-command" aria-label="Copy npx tokengazer">Copy</button></div>
<button class="textlink" type="button" data-agent>Set up with your agent <span aria-hidden="true">→</span></button></div></section>
${s.tokens ? yearGraph(EXAMPLE, s, today, `<a href="/${EXAMPLE}">@${EXAMPLE}</a>`) + totals(s) : ''}
<section class="how" id="how-it-works"><h2>From terminal to timeline.</h2><ol>
<li><div><h3>See your own numbers</h3><p>It reads the session logs Claude Code and Codex already keep on your machine. Nothing is uploaded.</p></div>
<pre class="term"><b>$ npx tokengazer</b>

  11.1B tokens over 242 active days
  10.6B Claude · 532M Codex

  2026-12-17   88.3M
  2026-12-18    5.9M
  2026-12-21   34.0M
  2026-12-22   21.1M
  2026-12-23   34.5M
  2026-12-24   67.9M
  2026-12-27   22.7M</pre></li>
<li><div><h3>Publish your card</h3><p>The same command asks up front if you want to publish. Say yes, sign in with GitHub, and your card goes live at its own link.</p></div>
<pre class="term">  Log in with GitHub to publish your card? [Y/n] <b>y</b>

  Open https://github.com/login/device
  and enter code: <em>WDJB-MJHT</em>

✓ Signed in as @you
✓ Pushed 352 daily rows</pre></li>
<li class="wide"><div><h3>Put it anywhere that shows an image</h3><p>Your README, your portfolio, your résumé.</p></div>
${embedCard(EXAMPLE, `${host}/<you>.svg`)}</li></ol>
<div class="handoff"><p>Rather not type? Your coding agent can do all three.</p><button type="button" class="button" data-agent>Get the setup prompt</button></div></section>
<section class="private" id="privacy"><div><h2>This is everything<br>we publish.</h2><p>One row per day, tool and model, under your GitHub username. Prompts, responses, code, file paths and project names never leave your machine.</p><p>GitHub sign-in asks for no scopes. Your token is used once to identify you, then discarded.</p></div>
<pre class="term">${esc(JSON.stringify(PUBLISHED_ROW, null, 2))}</pre></section>
<section class="find"><h2><label for="username">Find a developer</label></h2><form id="profile-lookup" action="/"><span aria-hidden="true">@</span><input id="username" name="username" placeholder="${EXAMPLE}" autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="40" required><button class="button" type="submit">View profile</button></form></section>
<section class="qa"><h2>Questions</h2><div><details><summary>Where do the numbers come from?</summary><p>Token counts come from Claude Code logs in <code>~/.claude/projects/</code> and Codex logs in <code>~/.codex/sessions/</code>. TokenGazer reads them locally and groups totals by day and model.</p></details><details><summary>Why are some days estimated?</summary><p>Claude Code deletes session logs after 30 days. Older days are estimated from prompt history and your median tokens per prompt. To retain exact history, set <code>"cleanupPeriodDays": 3650</code> in <code>~/.claude/settings.json</code>.</p></details><details><summary>Is the cost what I actually paid?</summary><p>Cost is the API list-price equivalent of your tokens, not your subscription spend or an invoice.</p></details><details><summary>How do I disconnect or delete my data?</summary><p><code>npx tokengazer logout</code> removes the background sync and your local key. Add <code>--delete</code> to also erase your published data from the server.</p></details><details><summary>Can I build my own view?</summary><p>Yes. <code>/${esc('<github-username>')}.json</code> returns daily usage rows with CORS enabled. The project is open source under the MIT license.</p></details></div></section>
</main>${siteFooter()}</div>${agentSetup(s, today)}${SITE_SCRIPT}</body></html>`;
}

export function renderLlms(host) {
  return `# tokengazer

> A GitHub-style contribution graph for the AI tokens a developer uses in Claude Code and OpenAI Codex. A CLI reads local session logs, uploads only daily token totals per tool and model, and the server renders an embeddable SVG card for each GitHub username.

Prompts, code, file paths and project names never leave the user's machine. GitHub sign-in uses device flow with no scopes; the server reads the username once and discards the token.

## Usage

- \`npx tokengazer\`: print local stats. In a terminal, it first asks whether to log in and publish; nothing is uploaded unless the user says yes.
- \`npx tokengazer login\`: GitHub device login, installs a job that uploads twice a day (launchd on macOS, crontab on Linux) and runs newer npm releases automatically once they are 24 hours old, first push.
- \`npx tokengazer push\`: upload now. Without a terminal, skips if the last upload was under 12 hours ago; add \`--force\` to override.
- \`npx tokengazer logout [--delete]\`: remove the background job and local key; \`--delete\` also erases the user's data from the server.

Card image link: ${host}/<github-username>.svg

## Public endpoints

- [${host}/<github-username>.svg](${host}/${EXAMPLE}.svg): embeddable card, cached 1h. Unknown users get a "not tracking yet" card.
- [${host}/<github-username>](${host}/${EXAMPLE}): HTML profile with per-model breakdown; \`?year=YYYY\` selects a year.
- [${host}/<github-username>.json](${host}/${EXAMPLE}.json): \`{ login, rows: [{ day, tool, model, input, output, cache_read, cache_write, reasoning, estimated }] }\`, CORS enabled.

## How tokens are counted

- Claude Code: \`~/.claude/projects/**/*.jsonl\`. Tokens = input + output + cache reads + cache writes.
- Codex: \`~/.codex/sessions/**/*.jsonl\` (and \`.jsonl.zst\` on Node >= 22.15). Tokens = input + output.
- Estimated history: Claude Code deletes session logs after 30 days. Older days are estimated as prompt count (from \`~/.claude/history.jsonl\`) times median tokens per prompt, split by model using \`~/.claude/stats-cache.json\`. Rows carry an \`estimated\` flag. Setting \`"cleanupPeriodDays": 3650\` in \`~/.claude/settings.json\` keeps exact history.
- Cost is the API list-price equivalent, not subscription spend.

## Links

- [Source code and README](${REPO}): MIT licensed.
- [npm package](https://www.npmjs.com/package/tokengazer)
`;
}
