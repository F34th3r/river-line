// Einstellungen auf diesem Gerät. Fehlt der Speicher (privater Modus), gelten einfach die Startwerte.
const KEY = 'sichtkontakt-1';
export const START = { name: '', look: '', height: 1.75, gun: 'falke', left: false, volume: .9, voice: true, assist: 'normal', strict: 'normal', fov: 66, quality: 'auto', bones: false, stats: false, cam: true, shake: .8, flashes: true, hide: 10, words: ['Lampe', 'Flasche', 'Stuhl'], practice: 'frei', best: {}, learned: [], told: false, wins: 0, code: '', codeAt: 0 };
let S = { ...START }; try { S = { ...START, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* ohne Speicher */ }
export const set = S;
export function save(p = {}) { Object.assign(S, p); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ohne Speicher */ } }
