// Daily weather with seasons on a Mediterranean pattern: wet autumns, dry hot summers.
import { clamp, curve } from './util.js';
export const WEATHER_LABEL = { clear: 'Sereno', cloudy: 'Nuvoloso', rain: 'Pioggia', storm: 'Temporale', snow: 'Neve', fog: 'Nebbia', wind: 'Vento forte', heat: 'Afa' };
export const SEASON_LABEL = { winter: 'Inverno', spring: 'Primavera', summer: 'Estate', autumn: 'Autunno' };
const SEASON = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const TEMP = [8, 9, 12, 15, 19, 24, 27, 27, 23, 18, 13, 9];
const ODDS = {
  winter: { clear: 30, cloudy: 28, rain: 20, storm: 3, snow: 4, fog: 8, wind: 10 },
  spring: { clear: 42, cloudy: 24, rain: 18, storm: 4, fog: 4, wind: 8 },
  summer: { clear: 60, cloudy: 11, rain: 4, storm: 5, wind: 7, heat: 13 },
  autumn: { clear: 32, cloudy: 26, rain: 24, storm: 8, fog: 5, wind: 7 },
};
export const seasonOf = m => SEASON[m];
export function weatherDay(sim) {
  const { state, rng, game } = sim, w = state.weather, before = w.type;
  w.season = SEASON[state.month]; w.seasonLabel = SEASON_LABEL[w.season];
  const next = TEMP[(state.month + 1) % 12], warm = curve([[1900, 0], [1980, 0.4], [2050, 1.8], [2150, 2.6]], state.year);
  const mean = TEMP[state.month] + (next - TEMP[state.month]) * (state.day / 30) + warm;
  if (!before || rng.chance(0.42)) {
    const odds = ODDS[w.season]; let sum = 0; for (const k in odds) sum += odds[k];
    let r = rng.next() * sum, type = 'clear'; for (const k in odds) if ((r -= odds[k]) <= 0) { type = k; break; }
    w.type = type;
  }
  if (state.siroccoUntil > state.totalDays) w.type = 'heat';
  const shift = { clear: 1, cloudy: -1, rain: -3, storm: -4, snow: -7, fog: -2, wind: -2, heat: 7 }[w.type];
  w.temp = Math.round(w.temp * 0.4 + (mean + shift + rng.range(-1.5, 1.5)) * 0.6);
  if (w.type === 'snow') w.temp = Math.min(w.temp, 2);
  const gust = { clear: 0.28, cloudy: 0.36, rain: 0.45, storm: 0.85, snow: 0.35, fog: 0.08, wind: 0.95, heat: state.siroccoUntil > state.totalDays ? 0.7 : 0.15 }[w.type];
  if (state.siroccoUntil > state.totalDays) { w.temp += 2; w.wetness = Math.max(0, w.wetness - 0.02); }
  w.wind = clamp(w.wind * 0.5 + (gust + rng.range(-0.12, 0.12)) * 0.5, 0, 1);
  w.rain = { rain: 0.6, storm: 1, snow: 0.4 }[w.type] || 0;
  // rolling rainfall of roughly two months, 0 parched .. 1 soaked
  const dry = w.season === 'summer' ? 0.32 : 0.46;
  w.wetness = clamp(w.wetness + ((w.rain > 0 ? 0.55 + w.rain * 0.6 : dry) - w.wetness) / 45, 0, 1);
  w.label = state.siroccoUntil > state.totalDays ? 'Scirocco' : WEATHER_LABEL[w.type];
  if (w.type !== before) game.emit('weather', w);
  if (state.day === 1 && w.wetness < 0.36 && state.water.demand > 60 && rng.chance(0.5)) sim.report('dryness', {}, 'bad');
}
