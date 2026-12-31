// Alle Zahlen und Farben des Spiels an einem Ort.

export const COLOR = {
  ink: '#0e1519', paper: '#f4f1e8', shield: '#8cccf6', life: '#7fce6a', fire: '#ff6a2b', gold: '#ffcf4a', bad: '#e5392e',
};

/* Leben: zuerst wird der Schild verbraucht, dann das Leben */
export const LIFE = 100, SHIELD = 100, FULL = LIFE + SHIELD;
export const KIT = { amount: 60, count: 2, secs: 3 };            // Verband: heilt nur das Leben, nicht den Schild
export const COUNTDOWN = 3;

/* Mündungsgeschwindigkeit v in m/s und Luftwiderstand k in 1/m sind echte Werte der jeweiligen Patronenart.
   dmg: Schaden am Rumpf je Kugel, rate: Schüsse je Sekunde, cone: Streuung aus der Hüfte (halber Winkel in Grad),
   aim: Streuung beim Zielen, bloom: Aufweitung je Schuss, kick: Rückstoß der Waffe, view: Stoß fürs Kamerabild, zoom: Vergrößerung beim Zielen */
export const GUNS = [
  { id: 'falke', name: 'Falke', kind: 'Sturmgewehr', auto: true, dmg: 19, rate: 7.2, mag: 30, reload: 2.1, v: 880, k: .0011, cone: 1.05, aim: .28, bloom: .2, maxBloom: 1.5, pellets: 1, kick: 1, view: .55, zoom: 1.45, head: 1.7, limb: .75, far: [18, 45, .6] },
  { id: 'rums', name: 'Rums', kind: 'Schrotflinte', auto: false, dmg: 12.5, rate: 1.2, mag: 6, reload: .5, single: true, v: 400, k: .004, cone: 2.6, aim: 2.1, bloom: 0, maxBloom: 0, pellets: 9, kick: 2.5, view: 1.5, zoom: 1.2, head: 1.35, limb: .8, far: [6, 18, .3] },
  { id: 'fernblick', name: 'Fernblick', kind: 'Scharfschütze', auto: false, dmg: 100, rate: .75, mag: 5, reload: 2.7, v: 820, k: .0006, cone: 3.2, aim: .03, bloom: 0, maxBloom: 0, pellets: 1, kick: 3, view: 1.7, zoom: 3.6, head: 2, limb: .7, far: [80, 200, .8], scope: true },
  { id: 'spatz', name: 'Spatz', kind: 'Pistole', auto: false, dmg: 25, rate: 5.4, mag: 14, reload: 1.35, v: 360, k: .0014, cone: .9, aim: .35, bloom: .32, maxBloom: 1.5, pellets: 1, kick: 1.25, view: .5, zoom: 1.3, head: 1.75, limb: .75, far: [12, 35, .55] },
];
export const gun = id => GUNS.find(g => g.id === id) ?? GUNS[0];

export const ZONES = { kopf: 'Kopf', rumpf: 'Rumpf', arm: 'Arm', bein: 'Bein', ding: 'Treffer' };

/* Blickwinkel der langen Bildseite einer normalen Handykamera in Grad, in den Einstellungen nachstellbar */
export const FOV = 66;

/* Hilfe beim Treffen in Metern: so weit darf eine Kugel neben dem Körper liegen (Kamera und Erkennung sind nie ganz genau) */
export const ASSIST = { aus: 0, normal: .03, viel: .08 };
