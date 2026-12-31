// Sun position for the house, from date and local (Dutch) clock time. Accurate to a fraction of a degree.
const LAT = 51.56, LON = 5.09, RAD = Math.PI / 180;   // Tilburg
export const NORTH_OFFSET = 10;                        // the bay-window gable (+z) points 10 degrees east of north (satellite view)

// clock minutes in the Netherlands -> UTC, including summer time
function toUTC(date, minutes) {
  const [y, m, d] = date.split('-').map(Number), guess = Date.UTC(y, m - 1, d, 0, minutes);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(guess - 3600e3).map(x => [x.type, +x.value]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - (guess - 3600e3));
}

export function sunAt(date, minutes) {
  const n = toUTC(date, minutes) / 864e5 - 10957.5;                       // days since 1 Jan 2000, 12:00
  const L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * RAD;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, eps = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const H = ((280.46062 + 360.98564737 * n + LON) * RAD) - ra, la = LAT * RAD;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(H));
  const a = az - NORTH_OFFSET * RAD, c = Math.cos(alt);
  // model axes: +z = the north gable, -x = the street side (east)
  return { altitude: alt / RAD, azimuth: ((az / RAD) % 360 + 360) % 360, dir: [-Math.sin(a) * c, Math.sin(alt), Math.cos(a) * c] };
}

export function sunTimes(date) {                       // sunrise and sunset in clock minutes
  let rise = null, set = null, prev = sunAt(date, 0).altitude;
  for (let m = 2; m <= 1440; m += 2) { const h = sunAt(date, m).altitude; if (prev < -0.83 && h >= -0.83) rise = m; if (prev >= -0.83 && h < -0.83) set = m; prev = h; }
  return { rise, set };
}
