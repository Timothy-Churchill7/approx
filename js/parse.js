// Turns what a player typed into a number, or null if it is not one.
// Accepts 1,234.5   33%   $900   1.4e11   1.4x10^11   35,97 (decimal comma)
export function parseGuess(text) {
  let s = String(text ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(/^\$/, '').replace(/%$/, '');
  s = s.replace(/[x×*]10\^?/, 'e').replace(/−/g, '-');
  const [mantissa, ...rest] = s.split('e');
  if (rest.length > 1) return null;
  let m = mantissa;
  if (m.includes(',')) {
    if (/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(m)) m = m.replaceAll(',', '');
    else if (/^-?\d*,\d+$/.test(m)) m = m.replace(',', '.');
    else return null;
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(m)) return null;
  if (rest.length && !/^[+-]?\d{1,3}$/.test(rest[0])) return null;
  const value = Number(rest.length ? `${m}e${rest[0]}` : m);
  return Number.isFinite(value) ? value : null;
}
