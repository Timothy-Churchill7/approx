import { CONFIG } from './config.js';
import { clock, dateLabel, msToMidnight, puzzleNumber } from './days.js';
import { buildField } from './field.js';
import { formatAnswer, formatGuess, howFar, preview, shareText, splitPrompt } from './format.js';
import { parseGuess } from './parse.js';
import { EMPTY_STATS, gameToShow, next, openStore, recordGame, startGame, submit, totalOf } from './state.js';

const { name, launchDate, secondsPerQuestion } = CONFIG;
const DEV = new URLSearchParams(location.search).get('dev') === '1';
const LABELS = {
  roots: 'Roots', multiplication: 'Arithmetic', growth: 'Compound growth', huge: 'Huge numbers', probability: 'Probability',
  logs: 'Logs', trig: 'Trig', sums: 'Sums', geometry: 'Geometry',
};
const ICONS = {
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  home: '<ellipse cx="12" cy="12" rx="9.5" ry="5.5"/><circle cx="12" cy="12" r="2.2"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M5 12.5v7h14v-7"/>',
};

const main = document.getElementById('main');
const live = document.getElementById('live');
const fieldBox = document.getElementById('field');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function storageOrNone() {
  try { return window.localStorage; } catch { return undefined; }
}
const store = openStore(name.toLowerCase() + (DEV ? '-dev' : ''), storageOrNone());

let puzzles = [];
let game = null;
let field = null;
let ticker = 0;
let shownAt = 0; // when the current screen appeared, to ignore a doubled Enter

// ---- helpers

const $ = (selector) => main.querySelector(selector);
const today = () => (DEV ? store.get('number') ?? 1 : puzzleNumber(new Date(), launchDate));
const puzzleFor = (number) => puzzles.find((p) => p.number === number);
const questionsOf = (g) => puzzleFor(g.number).questions;
const pad2 = (n) => String(n).padStart(2, '0');

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function mathHtml(text) {
  return text.split('$').map((part, i) => (i % 2 ? window.katex.renderToString(part, { throwOnError: false }) : escapeHtml(part))).join('');
}
const isAllMath = (text) => /^\$[^$]*\$$/.test(text);

function button({ id, label, icon, primary = false, href }) {
  const tag = href ? 'a' : 'button';
  const attrs = href ? `href="${href}"` : `type="${id === 'submit' ? 'submit' : 'button'}"`;
  return `<${tag} id="${id}" class="glass${primary ? ' glass--more' : ''}" ${attrs}>
    <svg class="glass__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[icon]}</svg>
    <span class="glass__label">${label}</span><span class="glass__arr" aria-hidden="true">→</span></${tag}>`;
}

const smallLinks = () => `<p class="home__meta"><a class="footlink" href="${CONFIG.homeUrl}">tim churchill<span aria-hidden="true"> →</span></a><button class="themebtn" type="button"></button></p>`;

function save(g) {
  game = { ...g, savedAt: Date.now() };
  store.set('game', game);
}

// Swap the screen. `playing` screens lock scrolling; the others get the typing background.
function show(html, { playing = false, reserve = null } = {}) {
  clearInterval(ticker);
  field?.destroy();
  field = null;
  document.documentElement.classList.toggle('playing', playing);
  main.innerHTML = html;
  window.scrollTo(0, 0);
  shownAt = Date.now();
  labelTheme();
  if (reserve) {
    // as tall as the page, so the background scrolls with the text it was laid out around
    fieldBox.style.height = '0';
    fieldBox.style.height = `${Math.max(window.innerHeight, document.documentElement.scrollHeight)}px`;
    field = buildField(fieldBox, 0.85, (box) => [...main.querySelectorAll(reserve)].map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    }));
  }
}

// Shrink one-line maths until it fits the column.
function fitPrompt() {
  const el = $('.prompt--math');
  if (!el) return;
  el.style.fontSize = '';
  const inner = el.firstElementChild;
  const wide = inner.getBoundingClientRect().width;
  if (wide > el.clientWidth) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * (el.clientWidth / wide) * 0.98)}px`;
}

// ---- theme (same behaviour and saved key as the main site)

const isDark = () => document.documentElement.dataset.theme === 'dark';

function labelTheme() {
  document.querySelector('meta[name="theme-color"]').content = isDark() ? '#160f30' : '#ffffff';
  const other = isDark() ? 'light' : 'dark';
  for (const b of document.querySelectorAll('.themebtn')) {
    b.textContent = other;
    b.setAttribute('aria-label', `Switch to ${other} mode`);
  }
}

main.addEventListener('click', (e) => {
  if (!e.target.closest('.themebtn')) return;
  document.documentElement.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('tc-theme', document.documentElement.dataset.theme); } catch { /* still switches */ }
  labelTheme();
});

// ---- screens

function render() {
  if (!game) return renderStart();
  if (game.phase === 'question') return renderQuestion();
  if (game.phase === 'result') return renderResult();
  return renderEnd();
}

function renderStart() {
  const number = today();
  const playable = Boolean(puzzleFor(number));
  const devBox = DEV ? `<div class="dev"><label for="dev-number">dev // puzzle</label><input id="dev-number" type="number" min="1" max="${puzzles.length}" value="${number}"></div>` : '';
  const missing = number < 1
    ? `No puzzle today. Puzzle #1 arrives ${dateLabel(1, launchDate)}.`
    : 'There is no puzzle for this date.';
  show(`<div class="home"><div class="home__left">
    <h1 class="hero"><span class="hero__line">${name}</span></h1>
    <p class="home__tag">${playable ? `Puzzle #${number} // ${dateLabel(number, launchDate)}` : 'No puzzle'}</p>
    <p class="rules">${playable ? `Five estimates, ${secondsPerQuestion} seconds each, no calculator. Closer is better.` : missing}</p>
    ${devBox}
    <div class="glass-stack">${playable ? button({ id: 'start', label: 'Start', icon: 'play', primary: true }) : button({ id: 'home', label: 'timchurchill.com', icon: 'home', href: CONFIG.homeUrl })}</div>
    ${smallLinks()}
    ${store.works ? '' : '<p class="note">This browser is blocking storage, so your progress and streak will not be saved.</p>'}
  </div></div>`, { reserve: '.home__tag, .rules, .dev, .glass-stack, .home__meta, .note' });
  $('#start')?.addEventListener('click', begin);
  $('#dev-number')?.addEventListener('change', (e) => {
    store.set('number', Number(e.target.value));
    renderStart();
  });
  if (!DEV) ticker = setInterval(() => { if (today() !== number) renderStart(); }, 1000);
}

function begin() {
  const number = today();
  if (!puzzleFor(number)) { game = null; return renderStart(); }
  // another tab may already have started today's puzzle
  const saved = store.get('game');
  save(!DEV && saved?.number === number ? saved : startGame(number, Date.now(), secondsPerQuestion));
  render();
}

const metaLine = (q, right) => `<div class="meta"><p>${pad2(game.index + 1)} / ${pad2(questionsOf(game).length)} · ${LABELS[q.category]}</p>${right}</div>`;

function promptHtml(q) {
  const { main: text, rounding } = splitPrompt(q.prompt);
  return `<h1 class="prompt${isAllMath(text) ? ' prompt--math' : ''}" id="prompt">${mathHtml(text)}${isAllMath(text) || text.endsWith('.') ? '' : '?'}</h1>
    <p class="rounding" id="rounding">${escapeHtml(rounding)}</p>`;
}

function renderQuestion() {
  const q = questionsOf(game)[game.index];
  show(`<form class="play" novalidate>
    ${metaLine(q, '<p class="meta__secs" id="secs"></p>')}
    <div class="bar" aria-hidden="true"><div class="bar__fill" id="bar"></div></div>
    ${promptHtml(q)}
    <div class="entry"><input id="guess" type="text" inputmode="decimal" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="40" aria-label="Your estimate" aria-describedby="prompt rounding"><span class="entry__unit">${q.unit}</span></div>
    <div class="under"><output id="preview" for="guess"></output>${q.category === 'huge' ? '<button type="button" id="power" aria-label="Insert times ten to the power">×10ⁿ</button>' : ''}</div>
    ${button({ id: 'submit', label: 'Submit', icon: 'check', primary: true })}
  </form>`, { playing: true });
  const input = $('#guess');
  input.value = game.draft;
  const showPreview = () => { $('#preview').textContent = preview(parseGuess(input.value)); };
  showPreview();
  input.addEventListener('input', () => {
    save({ ...game, draft: input.value });
    showPreview();
  });
  // phone number pads have no "e", so offer it as a key; keep the keyboard open
  $('#power')?.addEventListener('pointerdown', (e) => e.preventDefault());
  $('#power')?.addEventListener('click', () => {
    if (!/e/i.test(input.value)) input.setRangeText('e', input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    input.dispatchEvent(new Event('input'));
  });
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (parseGuess(input.value) === null) {
      $('#preview').textContent = 'enter a number, such as 1234 or 1.4e11';
      input.focus();
      return;
    }
    finishQuestion(input.value);
  });
  fitPrompt();
  input.focus({ preventScroll: true });
  tick();
  ticker = setInterval(tick, 100);
}

function tick() {
  if (game?.phase !== 'question') return;
  const left = game.deadline - Date.now();
  if (left <= 0) return finishQuestion($('#guess').value);
  const secs = Math.min(secondsPerQuestion, Math.ceil(left / 1000));
  const ending = secs <= 5;
  const text = ending ? `${secs}s left` : `${secs}s`;
  if ($('#secs').textContent !== text) {
    $('#secs').textContent = text;
    if (secs === 10 || secs === 5) live.textContent = `${secs} seconds left`;
  }
  $('form').classList.toggle('is-ending', ending);
  const share = Math.min(1, reduceMotion.matches ? secs / secondsPerQuestion : left / (secondsPerQuestion * 1000));
  $('#bar').style.transform = `scaleX(${share})`;
}

function finishQuestion(text) {
  const questions = questionsOf(game);
  save(submit(game, questions[game.index], text));
  if (!DEV && game.results.length === questions.length) store.set('stats', recordGame(store.get('stats') ?? EMPTY_STATS, game));
  render();
}

function renderResult() {
  const questions = questionsOf(game);
  const q = questions[game.index];
  const { guess, score } = game.results[game.index];
  const last = game.index + 1 === questions.length;
  const off = howFar(guess, q);
  show(`<section class="play result">
    ${metaLine(q, `<p>Total ${totalOf(game)}</p>`)}
    <div class="bar" aria-hidden="true"></div>
    ${promptHtml(q)}
    <p class="points">${score}<small>/ 100</small></p>
    <dl class="facts"><dt>Answer</dt><dd>${formatAnswer(q)}</dd><dt>Guess</dt><dd>${formatGuess(guess, q.unit)}</dd><dt>Off by</dt><dd>${off}</dd></dl>
    ${button({ id: 'next', label: last ? 'See total' : 'Next', icon: 'play', primary: true })}
  </section>`, { playing: true });
  fitPrompt();
  live.textContent = `${score} points. The answer is ${formatAnswer(q)}. Your guess: ${formatGuess(guess, q.unit)}, ${off}.`;
  $('#next').addEventListener('click', () => {
    if (Date.now() - shownAt < 500) return; // Enter pressed just as time ran out
    save(next(game, questions.length, Date.now(), secondsPerQuestion));
    render();
  });
  $('#next').focus({ preventScroll: true });
}

function renderEnd() {
  const questions = questionsOf(game);
  const stats = store.get('stats') ?? EMPTY_STATS;
  const rows = questions.map((q, i) => {
    const { guess, score } = game.results[i];
    return `<li class="row"><span class="row__n">${pad2(i + 1)}</span><span class="row__q">${mathHtml(splitPrompt(q.prompt).main)}</span><span class="row__pts">${score}</span>
      <span class="row__sub">${formatAnswer(q)} // ${guess === null ? 'no answer' : `guess ${formatGuess(guess, q.unit)}`}</span></li>`;
  }).join('');
  const ready = !DEV && today() > game.number && puzzleFor(today());
  show(`<div class="end">
    <h1 class="hero" tabindex="-1">${totalOf(game)}<small>/ ${questions.length * 100}</small></h1>
    <p class="home__tag">${name} #${game.number} // ${dateLabel(game.number, launchDate)}</p>
    <ol class="rows">${rows}</ol>
    <p class="stats">${DEV ? 'Dev mode // stats untouched' : `Streak <b>${stats.streak}</b> // Average <b>${Math.round(stats.total / Math.max(1, stats.played))}</b> // Played <b>${stats.played}</b>`}</p>
    <div class="glass-stack">
      ${button({ id: 'share', label: 'Share', icon: 'share', primary: !ready })}
      ${ready ? button({ id: 'start', label: `Play #${today()}`, icon: 'play', primary: true }) : ''}
      ${DEV ? button({ id: 'again', label: 'Dev: restart', icon: 'play' }) : ''}
    </div>
    <p class="note" id="countdown"></p>
    ${smallLinks()}
  </div>`, { reserve: '.hero, .home__tag, .rows, .stats, .glass-stack, .note, .home__meta' });
  $('#share').addEventListener('click', share);
  $('#start')?.addEventListener('click', begin);
  $('#again')?.addEventListener('click', () => { game = null; store.set('game', null); renderStart(); });
  $('.hero').focus({ preventScroll: true });
  live.textContent = `Finished. ${totalOf(game)} out of ${questions.length * 100}.`;
  if (DEV || ready) return;
  const count = () => {
    if (today() > game.number && puzzleFor(today())) return renderEnd();
    $('#countdown').textContent = puzzleFor(game.number + 1) ? `next puzzle in ${clock(msToMidnight(new Date()))}` : 'this was the last puzzle';
  };
  count();
  ticker = setInterval(count, 1000);
}

async function share() {
  const text = shareText(name, game.number, game.results);
  const label = $('#share .glass__label');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    label.textContent = live.textContent = 'Copied';
  } catch {
    window.prompt('Copy your result:', text);
  }
  setTimeout(() => { label.textContent = 'Share'; }, 2000);
}

// ---- wiring

// Track the space above an on-screen keyboard, and undo the scroll iOS adds when it opens.
function trackViewport() {
  const view = window.visualViewport;
  if (!view) return;
  const update = () => {
    document.documentElement.style.setProperty('--vvh', `${view.height}px`);
    if (document.documentElement.classList.contains('playing')) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  update();
}

async function boot() {
  document.title = name;
  trackViewport();
  window.addEventListener('resize', fitPrompt);
  document.fonts?.ready.then(fitPrompt);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  // another tab moved the same game on
  window.addEventListener('storage', (e) => {
    if (DEV || e.key !== `${name.toLowerCase()}-game`) return;
    const saved = gameToShow(store.get('game'), today(), Date.now());
    if (!saved || (game && saved.phase === game.phase && saved.index === game.index && saved.number === game.number)) return;
    game = saved;
    render();
  });
  try {
    const response = await fetch('puzzles.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    ({ puzzles } = await response.json());
  } catch (error) {
    console.error(error);
    show(`<div class="home"><div class="home__left"><h1 class="hero">${name}</h1><p class="home__tag">Could not load the puzzles</p>
      <div class="glass-stack">${button({ id: 'retry', label: 'Try again', icon: 'play', primary: true })}</div></div></div>`);
    $('#retry').addEventListener('click', () => location.reload());
    return;
  }
  const saved = gameToShow(store.get('game'), today(), Date.now());
  game = saved && puzzleFor(saved.number) ? saved : null;
  render();
}

boot();
