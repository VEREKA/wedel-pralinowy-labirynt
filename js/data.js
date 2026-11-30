// Dane gry: praliny, poziomy (miasta), bohaterowie, przeciwnicy.
window.PRALINES = {
  wisnia: 'Trufla wiśnia',
  ekstra_gorzka: 'Trufla ekstra gorzka',
  likier: 'Trufla likier czekoladowy',
  orzech_laskowy: 'Trufla orzech laskowy',
  malina: 'Trufla malina',
  marakuja: 'Trufla marakuja',
  porzeczka_karmel: 'Trufla porzeczka w karmelu',
  malina_wanilia: 'Pralina malina i wanilia',
  pistacja: 'Trufla pistacja',
  orzech_wloski: 'Pralina orzech włoski',
  nugat: 'Pralina nugat',
  marcepan_pistacja: 'Pralina marcepan i pistacja',
  kokos: 'Pralina kokos',
  pieczone_jablko: 'Trufla pieczone jabłko',
  francuska_karmelowa: 'Trufla francuska karmelowa',
  mocna_kawa: 'Pralina mocna kawa',
  dubajska: 'Pralina w stylu dubajskim',
  usta: 'Pralina usta truskawkowe',
  rozana: 'Pralina różana',
  chili: 'Pralina chili',
  mleczna_migdaly: 'Pralina mleczna z migdałami'
};

// Ikony miast: proste złote rysunki liniowe (SVG, viewBox 0 0 200 200)
window.CITY_ICONS = {
  warszawa: '<path d="M30 188H170M48 188V128H66V108H80V78H88V50H95L100 12L105 50H112V78H120V108H134V128H152V188"/><path d="M88 78H112M80 108H120M66 128H134"/><path d="M92 95V100M100 95V100M108 95V100M78 150V160M92 150V160M108 150V160M122 150V160M100 140V188"/>',
  krakow: '<path d="M26 188H174"/><path d="M48 188V64H82V188"/><path d="M48 64L65 20L82 64"/><path d="M57 46l4-7 4 7 4-7 4 7"/><path d="M65 20V8"/><path d="M118 188V86H148V188"/><path d="M118 86Q133 54 148 86"/><path d="M133 64V44"/><path d="M82 128L100 106L118 128"/><path d="M82 128H118"/><path d="M58 96q7-12 14 0v18H58zM58 136q7-12 14 0v18H58zM126 112q7-10 14 0v16h-14zM126 146q7-10 14 0v16h-14zM92 188v-26q8-12 16 0v26"/>',
  poznan: '<path d="M24 188H176"/><path d="M36 188V104H164V188"/><path d="M36 104l8-14 8 14M60 104l8-14 8 14M124 104l8-14 8 14M148 104l8-14 8 14"/><path d="M86 104V44H114V104"/><path d="M86 44Q100 16 114 44"/><path d="M100 22V6"/><circle cx="100" cy="64" r="9"/><path d="M100 58v6l4 3"/><path d="M90 84q4-8 8-2M110 84q-4-8-8-2"/><path d="M48 188v-28q10-16 20 0v28M90 188v-28q10-16 20 0v28M132 188v-28q10-16 20 0v28"/><path d="M48 136h104M48 120h14M80 120h40M138 120h14"/>',
  wroclaw: '<path d="M100 14Q118 40 132 86H68Q80 46 100 14Z"/><path d="M100 14q22-4 28 16"/><path d="M62 86H138"/><circle cx="100" cy="100" r="16"/><circle cx="94" cy="98" r="2.5" fill="currentColor"/><circle cx="106" cy="98" r="2.5" fill="currentColor"/><path d="M76 108q4 40 24 44q20-4 24-44"/><path d="M84 112q4 6 8 0q4 6 8 0q4 6 8 0q4 6 8 0"/><path d="M70 118q-20 30-6 60M130 118q20 30 6 60"/><path d="M64 178h30v8H60zM106 178h30l4 8h-34z"/><path d="M78 150v28M122 150v28"/>',
  trojmiasto: '<path d="M30 92Q70 46 124 72Q140 80 150 92Q140 104 124 112Q70 138 30 92Z"/><path d="M150 92L184 66V118Z"/><circle cx="56" cy="86" r="4" fill="currentColor"/><path d="M76 80q8 12 0 24M96 76q10 16 0 32M116 78q8 14 0 28"/><path d="M48 98q8 6 16 2"/><path d="M14 156q16-12 32 0t32 0 32 0 32 0 32 0 32 0M14 178q16-12 32 0t32 0 32 0 32 0 32 0 32 0"/><circle cx="160" cy="40" r="5"/><circle cx="176" cy="26" r="3"/>'
};

window.LEVELS = [
  { city: 'Warszawa', icon: 'warszawa', group: 'Klasyczne trufle', motif: 'Pałac Kultury i Nauki',
    accent: '#E3C27A', accent2: '#8C6A2E',
    dots: ['pyr_caramel', 'pyr_dark', 'box_dark', 'box_hazelnut'],
    playerSpeed: 4.69, ghostSpeed: 3.77, fright: 7, release: [0, 1.5, 5, 9], bonus: { img: 'bonus_krem', pts: 500 } },
  { city: 'Kraków', icon: 'krakow', group: 'Praliny owocowe', motif: 'Kościół Mariacki',
    accent: '#EE9AB8', accent2: '#8E2F53',
    dots: ['box_raspberry', 'box_pink', 'pyr_yelred', 'pyr_orange'],
    playerSpeed: 4.83, ghostSpeed: 4.14, fright: 6, release: [0, 1.2, 4, 7], bonus: { img: 'bonus_krem', pts: 700 } },
  { city: 'Poznań', icon: 'poznan', group: 'Praliny orzechowe', motif: 'Ratusz z koziołkami',
    accent: '#BFD27A', accent2: '#56702A',
    dots: ['box_nuts', 'box_chopped', 'box_hazelnut', 'pyr_stripes'],
    playerSpeed: 4.97, ghostSpeed: 4.69, fright: 5, release: [0, 1, 3, 6], bonus: { img: 'bonus_krem', pts: 1000 } },
  { city: 'Wrocław', icon: 'wroclaw', group: 'Trufle z polewą', motif: 'Krasnale',
    accent: '#F6E9CC', accent2: '#9C8460',
    dots: ['pyr_purple', 'box_purple', 'box_purple2', 'pyr_stripes'],
    playerSpeed: 5.15, ghostSpeed: 4.97, fright: 4, release: [0, 0.8, 2.5, 5], bonus: { img: 'bonus_krem', pts: 2000 } },
  { city: 'Trójmiasto', icon: 'trojmiasto', group: 'Edycja limitowana', motif: 'Rybki z Bałtyku',
    accent: '#F08A72', accent2: '#9A2E24',
    dots: ['pyr_orange', 'box_pink', 'box_raspberry', 'pyr_caramel', 'box_nuts'],
    playerSpeed: 5.29, ghostSpeed: 5.29, fright: 4, release: [0, 0.6, 2, 4], bonus: { img: 'seal_170', pts: 5000 } }
];

window.HEROES = [
  { id: 'bombonierka', type: 'box', name: 'Bombonierka', desc: 'zgarnia praliny wieczkiem', glow: '#E3C27A', icon: 'seal_170' },
  { id: 'filizanka', type: 'cup', name: 'Filiżanka', desc: 'czekolada z Pijalni', glow: '#F0A24A' },
  { id: 'karmel', type: 'truffle', img: 'hero_karmel', fill: 'filling_karmel', name: 'Karmelka', desc: 'trufla z karmelem', glow: '#F0A24A' }
];

// Przeciwnicy: 4 całe trufle, każda z innym charakterem AI
window.ENEMIES = [
  { id: 'wisnia', img: 'enemy_wisnia', name: 'Wiśniak', ai: 'chase', color: '#E2384D', choc: ['#4A2516', '#2F160B'], desc: 'goni wprost', corner: [13, -3] },
  { id: 'malina', img: 'enemy_malina', name: 'Malinka', ai: 'ambush', color: '#F49AC1', choc: ['#8A4A2A', '#663418'], desc: 'zachodzi od przodu', corner: [1, -3] },
  { id: 'porzeczka', img: 'enemy_porzeczka', name: 'Porzeczka', ai: 'patrol', color: '#C79BE6', choc: ['#B9773F', '#925928'], desc: 'patroluje ulice', corner: [13, 21] },
  { id: 'marakuja', img: 'enemy_marakuja', name: 'Marakuja', ai: 'shy', color: '#F2C230', choc: ['#EAD7AE', '#C9B286'], desc: 'płochliwa', corner: [1, 21] }
];

window.SCORES = { dot: 10, praline: 30, power: 50, ghosts: [200, 400, 800, 1600], extraLifeAt: [10000, 30000] };
