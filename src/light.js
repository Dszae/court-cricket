// Where the sun is over Kathmandu and what colour the light is. In the model east is +x and south is +z. No screen code here.
export const TIMES = {morning: ['Morning', 7.6], noon: ['Noon', 12.2], afternoon: ['Afternoon', 15.1], golden: ['Golden hour', 17.25], evening: ['Evening', 18.35]};
const rad = Math.PI / 180, LATITUDE = 27.69 * rad, TILT = 8 * rad, NOON = 12.15;       // a clear day in early autumn, in Nepal time
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function sunAt(hour) {
  const h = (hour - NOON) * 15 * rad, up = Math.sin(LATITUDE) * Math.sin(TILT) + Math.cos(LATITUDE) * Math.cos(TILT) * Math.cos(h);
  return [-Math.cos(TILT) * Math.sin(h), up, Math.sin(LATITUDE) * Math.cos(TILT) * Math.cos(h) - Math.cos(LATITUDE) * Math.sin(TILT)];
}
// Linear colours. shadow: the sun's direction, never quite level, so shadows keep a length that can be drawn.
export function lightAt(hour) {
  const sun = sunAt(hour), height = Math.asin(sun[1]) / rad, day = smooth(-6, 26, height), white = smooth(3, 36, height), low = Math.sin(7 * rad), flat = Math.hypot(sun[0], sun[2]) || 1, k = Math.sqrt(1 - low * low) / flat;
  const shadow = sun[1] < low ? [sun[0] * k, low, sun[2] * k] : sun, sunColor = mix([1, .4, .13], [1, .93, .82], white).map(v => v * 2.9 * smooth(-1.5, 14, height));
  const zenith = mix([.055, .085, .2], [.085, .25, .7], day), horizon = mix(mix([.3, .2, .24], [.95, .5, .26], smooth(-5, 5, height)), [.68, .81, .96], smooth(4, 34, height)), sky = mix(mix([.13, .15, .24], [.34, .35, .46], smooth(-6, 8, height)), [.57, .66, .81], smooth(6, 40, height));
  return {hour, height, sun, shadow, sunColor, zenith, horizon, sky, bounce: sunColor.map((v, i) => v * [.13, .115, .09][i] + sky[i] * .22), exposure: .62 + .42 * (1 - smooth(-4, 34, height)) - .08 * smooth(44, 66, height), glow: 1 - smooth(4, 30, height)};
}
// The day moves on during a match: about four minutes a ball, from mid-afternoon to dusk.
export const later = (hour, balls) => Math.min(18.3, hour + balls * 4 / 60);
