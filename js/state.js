// The game as plain data, so it survives a refresh and can be tested without a browser.
import { parseGuess } from './parse.js';
import { score } from './scoring.js';

export const EMPTY_STATS = { played: 0, total: 0, streak: 0, last: 0 };

export function startGame(number, now, seconds) {
  return { number, index: 0, phase: 'question', deadline: now + seconds * 1000, draft: '', results: [] };
}

export function submit(game, question, text) {
  if (game.phase !== 'question') return game;
  const guess = parseGuess(text);
  return { ...game, phase: 'result', deadline: null, draft: '', results: [...game.results, { guess, score: score(guess, question) }] };
}

export function next(game, count, now, seconds) {
  if (game.phase !== 'result') return game;
  if (game.index + 1 >= count) return { ...game, phase: 'done' };
  return { ...game, index: game.index + 1, phase: 'question', deadline: now + seconds * 1000 };
}

export const totalOf = (game) => game.results.reduce((t, r) => t + r.score, 0);

export function recordGame(stats, game) {
  if (stats.last >= game.number) return stats;
  return {
    played: stats.played + 1,
    total: stats.total + totalOf(game),
    streak: stats.last === game.number - 1 && stats.last > 0 ? stats.streak + 1 : 1,
    last: game.number,
  };
}

// Which saved game to show on load. Yesterday's is resumed only if its current
// question is still running or it was left on a result less than an hour ago.
export function gameToShow(saved, today, now) {
  if (!saved) return null;
  if (saved.number === today) return saved;
  if (saved.number === today - 1 && saved.phase !== 'done' && now - (saved.savedAt ?? 0) < 3600000) return saved;
  return null;
}

// localStorage with an in-memory stand-in when the browser blocks it.
export function openStore(prefix, storage) {
  let works = true;
  const memory = {};
  try {
    storage.setItem(`${prefix}-test`, '1');
    storage.removeItem(`${prefix}-test`);
  } catch {
    works = false;
  }
  return {
    works,
    get(key) {
      if (!works) return memory[key] ?? null;
      try { return JSON.parse(storage.getItem(`${prefix}-${key}`)); } catch { return null; }
    },
    set(key, value) {
      memory[key] = value;
      if (!works) return;
      try { storage.setItem(`${prefix}-${key}`, JSON.stringify(value)); } catch { works = false; this.works = false; }
    },
  };
}
