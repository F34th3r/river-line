// Original teams and drivers. Colours are sRGB hex.
export const TEAMS = [
  { id: 'KES', name: 'Kestrel', c: ['#0c4a5a', '#ece0c6', '#c06a34'], style: 0, sp: [1, 4, 6], pace: 1.000 },
  { id: 'NOR', name: 'Nordhavn', c: ['#dfe3e4', '#14233f', '#6fb0cc'], style: 1, sp: [5, 7, 3], pace: 1.006 },
  { id: 'KUR', name: 'Kurogane', c: ['#1b1d20', '#d63c17', '#c9ccce'], style: 2, sp: [6, 0, 10], pace: 1.010 },
  { id: 'SOL', name: 'Solvane', c: ['#e39a14', '#17181a', '#f3ead6'], style: 3, sp: [1, 8, 2], pace: .994 },
  { id: 'ARC', name: 'Arclight', c: ['#402a74', '#c8c2dc', '#e0a63a'], style: 4, sp: [9, 3, 7], pace: .990 },
  { id: 'MON', name: 'Montrose', c: ['#64121f', '#d8c08a', '#efe6d4'], style: 0, sp: [4, 11, 0], pace: .998 },
  { id: 'PAM', name: 'Pampero', c: ['#5aa3cd', '#f1f3f2', '#17304f'], style: 1, sp: [3, 9, 5], pace: .985 },
  { id: 'SAB', name: 'Sable', c: ['#2a201c', '#cfa977', '#efe3cf'], style: 2, sp: [2, 10, 11], pace: .982 },
  { id: 'IRO', name: 'Ironwood', c: ['#55691f', '#ece3c4', '#35231a'], style: 3, sp: [8, 6, 1], pace: .979 },
  { id: 'HAL', name: 'Halden', c: ['#eceae4', '#d9591a', '#26282b'], style: 4, sp: [7, 5, 9], pace: .988 },
];
export const DRIVERS = [ // team, name, code, number, skill offset
  [0, 'You', 'YOU', 27, 0], [0, 'Ilse Varga', 'VAR', 72, .002], [1, 'Mats Eklund', 'EKL', 8, .006], [1, 'Jonas Riis', 'RII', 45, -.001], [2, 'Haru Kanda', 'KAN', 91, .007], [2, 'Femi Adeyemi', 'ADE', 13, .001],
  [3, 'Luca Santoro', 'SAN', 38, .003], [3, 'Dario Belli', 'BEL', 60, -.004], [4, 'Noor Haddad', 'HAD', 19, .004], [4, 'Callum Reyes', 'REY', 52, -.003], [5, 'Elise Fontaine', 'FON', 9, .005], [5, 'Theo Marchetti', 'MAR', 66, -.002],
  [6, 'Mateo Quiroga', 'QUI', 34, .002], [6, 'Bruno Salas', 'SAL', 57, -.006], [7, 'Nikolai Orlov', 'ORL', 41, .001], [7, 'Owen Thackeray', 'THA', 85, -.007], [8, 'Priya Nair', 'NAI', 26, .003], [8, 'Karel Novotny', 'NOV', 78, -.005], [9, 'Sven Aalto', 'AAL', 15, .002], [9, 'Rosa Imperi', 'IMP', 49, -.002],
].map(([t, name, code, num, sk], i) => ({ i, team: t, name, code, num, sk }));
