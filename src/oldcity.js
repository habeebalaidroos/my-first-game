// Real-world layout data for the Old City circuit.
//
// Coordinates are pixel positions on the Wikivoyage "Hyderabad Old City" map
// (https://commons.wikimedia.org/wiki/File:OldCity_Hyderabad.png, north is up),
// converted to game units with Charminar at the origin. The route follows real
// streets in their real order, with the curves smoothed and distances compressed.

export const MAP_SCALE = 2.0;                 // game units per map pixel
const ORIGIN = [727, 265];                    // Charminar
export function fromMap([px, py]) {
  return { x: (px - ORIGIN[0]) * MAP_SCALE, z: (py - ORIGIN[1]) * MAP_SCALE };
}

// Driving order: Madina → Patthergatti → Gulzar Houz → through Charminar → past Mecca Masjid
// → Khilwat (Chowmahalla Palace) → Shah Gunj → Mehboob Chowk → Hussaini Alam → Darul Shifa
// → High Court Road → back to Madina.
export const ROUTE = [
  [745, 148], [737, 195], [729, 232], [727, 265], [722, 305], [716, 360], [672, 390],
  [618, 378], [592, 322], [587, 262], [592, 205], [622, 158], [685, 140],
];
export const START = [729, 232];             // start/finish line at Gulzar Houz

// Shop types and the signboards they hang out front.
export const SHOP_TYPES = {
  chai:    { text: 'IRANI CHAI', sub: 'Osmania biscuit · Bun maska', bg: '#1d5c4b', fg: '#ffe8a3', kind: 'chai' },
  chai2:   { text: 'CHAI KHANA', sub: 'Open till 2 am', bg: '#f4f1e6', fg: '#8a1c1c', kind: 'chai' },
  biryani: { text: 'BIRYANI HOUSE', sub: 'Family restaurant · A/C', bg: '#8a1c1c', fg: '#ffd166', kind: 'food' },
  haleem:  { text: 'HALEEM & KEBAB', sub: 'Ramzan special', bg: '#5a2a0c', fg: '#ffcf70', kind: 'food' },
  nihari:  { text: 'PAYA & NIHARI', sub: 'Since 1962', bg: '#2b2b2b', fg: '#ffb703', kind: 'food' },
  bakery:  { text: 'BAKERY', sub: 'Dil kush · Fruit biscuits', bg: '#f7d6e0', fg: '#7a1f4f', kind: 'food' },
  mithai:  { text: 'MITHAI', sub: 'Double ka meetha · Qubani', bg: '#ffb703', fg: '#5a1a00', kind: 'shop' },
  bangles: { text: 'BANGLES', sub: 'Lac · Glass · Stone work', bg: '#9b1d64', fg: '#ffe3f1', kind: 'bangles' },
  pearls:  { text: 'PEARLS', sub: 'Basra · Freshwater · Jewellers', bg: '#f2efe8', fg: '#1d3557', kind: 'shop' },
  bridal:  { text: 'BRIDAL SAREES', sub: 'Khada dupatta · Zardozi', bg: '#6a0d2b', fg: '#f6d365', kind: 'shop' },
  attar:   { text: 'ATTAR', sub: 'Itr & perfumes', bg: '#264653', fg: '#e9c46a', kind: 'shop' },
  dryfruit:{ text: 'DRY FRUITS', sub: 'Dates · Badam · Pista', bg: '#6b4226', fg: '#fde4b2', kind: 'shop' },
  paan:    { text: 'PAAN', sub: 'Meetha · Saada · Banarasi', bg: '#2d6a4f', fg: '#ffffff', kind: 'shop' },
  tailor:  { text: 'TAILORS', sub: 'Sherwani specialist', bg: '#1d3557', fg: '#f1faee', kind: 'shop' },
  mobile:  { text: 'MOBILE REPAIR', sub: 'Recharge · Accessories', bg: '#0077b6', fg: '#ffffff', kind: 'shop' },
};

// Streets, starting at the map point where each begins (in driving order).
export const STREETS = [
  { from: [745, 150], name: 'Madina Circle', sub: 'Old hotels and the evening rush',
    shops: ['biryani', 'chai', 'nihari', 'dryfruit', 'mobile'], shopChance: 0.9 },
  { from: [741, 172], name: 'Patthergatti Road', sub: 'Pearls, bridal wear and attar',
    shops: ['pearls', 'pearls', 'bridal', 'bridal', 'attar', 'chai', 'biryani', 'mithai'], shopChance: 1 },
  { from: [729, 230], name: 'Gulzar Houz', sub: 'The fountain square and its kamans',
    shops: ['bangles', 'attar', 'chai2', 'mithai'], shopChance: 1 },
  { from: [728, 246], name: 'Charminar', sub: 'Built 1591 · Laad Bazaar through the right-hand arch',
    shops: ['bangles'], shopChance: 1 },
  { from: [724, 283], name: 'Shah Ali Banda Road', sub: 'Mecca Masjid on your right',
    shops: ['haleem', 'biryani', 'chai', 'bakery', 'mithai', 'chai2'], shopChance: 0.85 },
  { from: [714, 368], name: 'Khilwat Road', sub: 'Chowmahalla Palace on your right',
    shops: ['tailor', 'dryfruit', 'chai', 'paan', 'attar'], shopChance: 0.7 },
  { from: [618, 378], name: 'Shah Gunj', sub: 'Bakeries, paan and late-night chai',
    shops: ['chai', 'bakery', 'haleem', 'mobile', 'paan', 'chai2'], shopChance: 0.75 },
  { from: [588, 280], name: 'Mehboob Chowk', sub: 'The clock-tower market',
    shops: ['dryfruit', 'chai', 'mithai', 'paan', 'tailor'], shopChance: 0.85 },
  { from: [589, 240], name: 'Hussaini Alam Road', sub: 'Nihari for breakfast, chai all day',
    shops: ['nihari', 'chai', 'biryani', 'bakery', 'chai2'], shopChance: 0.75 },
  { from: [622, 160], name: 'Darul Shifa', sub: 'Old Qutb Shahi hospital quarter',
    shops: ['chai', 'attar', 'tailor', 'dryfruit'], shopChance: 0.6 },
  { from: [685, 141], name: 'High Court Road', sub: 'The High Court and the Musi River to your left',
    shops: ['biryani', 'mobile', 'bakery', 'chai'], shopChance: 0.6 },
];

// Landmarks. `dist` is how far the landmark's centre sits from the middle of the road.
export const LANDMARKS = [
  { type: 'mecca', name: 'Mecca Masjid', map: [697, 295], dist: 42 },
  { type: 'chowmahalla', name: 'Chowmahalla Palace', map: [680, 345], dist: 62 },
  { type: 'clocktower', name: 'Mehboob Chowk', map: [598, 256], dist: 21 },
  { type: 'ashurkhana', name: 'Badshahi Ashurkhana', map: [732, 152], dist: 22 },
  { type: 'highcourt', name: 'High Court', map: [700, 117], dist: 66 },
  { type: 'masjid', name: 'Masjid', map: [752, 185], dist: 21 },
  { type: 'masjid', name: 'Masjid', map: [575, 345], dist: 21 },
  { type: 'masjid', name: 'Masjid', map: [600, 215], dist: 21 },
  { type: 'masjid', name: 'Masjid', map: [650, 168], dist: 21 },
];

// Side streets you can see down (not drive), from where they leave Charminar.
export const SIDE_STREETS = [
  { name: 'LAAD BAZAAR', from: [718, 264], to: [650, 258], shops: ['bangles', 'bangles', 'bridal', 'attar', 'pearls'], lights: true },
  { name: '', from: [736, 266], to: [800, 270], shops: ['chai', 'mithai', 'bakery', 'dryfruit'], lights: false },
];

// The Musi River, north of the High Court.
export const RIVER = [[430, 150], [520, 125], [600, 108], [700, 95], [800, 62], [880, 30]];
