// Shared by the game and the generator. `precision` is { kind: 'dp' | 'sf', n }.

export function roundTo(value, { kind, n }) {
  return Number(kind === 'dp' ? value.toFixed(n) : value.toPrecision(n));
}

// Relative questions store h as a fraction (0.03 = 3%); absolute ones in the answer's unit.
export function errorOf(guess, { answer, errorType }) {
  return errorType === 'relative'
    ? Math.abs(Math.log(guess / answer))
    : Math.abs(guess - answer);
}

export function score(guess, question) {
  if (typeof guess !== 'number' || !Number.isFinite(guess)) return 0;
  const { answer, precision, errorType, h } = question;
  if (errorType === 'relative' && guess <= 0) return 0;
  if (roundTo(guess, precision) === roundTo(answer, precision)) return 100;
  const half = errorType === 'relative' ? Math.log(1 + h) : h;
  return Math.min(99, Math.round(100 * 2 ** (-errorOf(guess, question) / half)));
}
