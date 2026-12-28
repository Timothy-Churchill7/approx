import { errorOf, roundTo } from './scoring.js';

const NAMES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion'];
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const superscript = (n) => (n < 0 ? '⁻' : '') + [...String(Math.abs(n))].map((d) => UP[d]).join('');

function scientific(value, figures) {
  const [m, e] = value.toExponential(figures - 1).split('e');
  return `${m} × 10${superscript(Number(e))}`;
}

const group = (value, options) => value.toLocaleString('en-US', options);

function withUnit(text, unit) {
  if (!unit) return text;
  return unit === '%' ? `${text}%` : `${text} ${unit}`;
}

// The answer at the precision the question asks for.
export function formatAnswer({ answer, precision, unit }) {
  const value = roundTo(answer, precision);
  if (precision.kind === 'sf') return withUnit(value >= 1e6 ? scientific(value, precision.n) : group(value), unit);
  return withUnit(group(value, { minimumFractionDigits: precision.n, maximumFractionDigits: precision.n }), unit);
}

// A guess, as typed but tidied: at most 6 significant figures past 1e9.
export function formatGuess(value, unit) {
  if (value === null) return 'no answer';
  const size = Math.abs(value);
  if (size >= 1e9 || (size > 0 && size < 1e-4)) {
    const figures = Math.min(6, value.toExponential().split('e')[0].replace(/[-.]/g, '').length);
    return withUnit(scientific(value, figures), unit);
  }
  return withUnit(group(value, { maximumFractionDigits: 6 }), unit);
}

// "140 billion", or '' when no name helps.
export function inWords(value) {
  const step = Math.floor(Math.log10(Math.abs(value)) / 3);
  if (!(step >= 2) || step >= NAMES.length) return '';
  return `${group(Number((value / 1000 ** step).toPrecision(4)))} ${NAMES[step]}`;
}

// Shown under the input while typing. Empty for ordinary small numbers.
export function preview(value) {
  if (value === null || Math.abs(value) < 1000) return '';
  const words = inWords(value);
  const digits = Math.abs(value) < 1e15 ? group(value, { maximumFractionDigits: 6 }) : formatGuess(value, '');
  return words ? `${digits} // ${words}` : digits;
}

export function howFar(guess, question) {
  const { answer, precision, errorType, unit } = question;
  if (guess === null) return 'time ran out';
  if (roundTo(guess, precision) === roundTo(answer, precision)) return 'spot on';
  const side = guess > answer ? 'too high' : 'too low';
  if (errorType === 'absolute') {
    const gap = errorOf(guess, question);
    const shown = Number(gap.toFixed(precision.n)) || Number(gap.toPrecision(1));
    return `${group(shown, { maximumFractionDigits: 6 })}${unit === '%' ? ' points' : ''} ${side}`;
  }
  if (guess <= 0) return side;
  const times = guess > answer ? guess / answer : answer / guess;
  if (times >= 2) return `${times >= 1e6 ? 'over a million' : group(Number(times.toPrecision(2)))} times ${side}`;
  const percent = (100 * Math.abs(guess - answer)) / answer;
  return `${percent < 0.1 ? 'under 0.1' : Number(percent.toPrecision(2))}% ${side}`;
}

// Prompts read "<question>, to 2 decimal places"; the two halves are set differently.
export function splitPrompt(prompt) {
  const [, main, rounding] = prompt.match(/^(.*), ((?:as a percentage )?to .*)$/);
  return { main, rounding };
}

const SQUARES = [[100, '🎯'], [75, '🟩'], [40, '🟨'], [0, '🟥']];

export function shareText(name, number, results) {
  const total = results.reduce((t, r) => t + r.score, 0);
  return `${name} #${number}: ${total}/${results.length * 100}\n${results.map((r) => SQUARES.find(([min]) => r.score >= min)[1]).join('')}`;
}
