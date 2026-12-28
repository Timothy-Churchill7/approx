// Calendar arithmetic on local dates. UTC is only used to count whole days,
// so daylight-saving changes cannot shift the puzzle number.
const DAY = 86400000;

function launchDay(launch) {
  const [y, m, d] = launch.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function puzzleNumber(now, launch) {
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - launchDay(launch)) / DAY) + 1;
}

export function dateLabel(number, launch) {
  return new Date(launchDay(launch) + (number - 1) * DAY)
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function msToMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
}

export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}
