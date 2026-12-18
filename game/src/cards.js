// LANTERNWAKE — card definitions, suits and shared rules constants.
// Pure data; no DOM and no dependencies.

export const SUITS = {
  shell: {
    key: 'shell',
    name: 'Shell',
    ability: 'Bulwark',
    short: 'Bulwark: +2 power if another ally shares this lane.',
    rule: '+2 power if another friendly card is in that lane.',
    color: '#63dbe8',
  },
  coral: {
    key: 'coral',
    name: 'Coral',
    ability: 'Flare',
    short: 'Flare: +1 dmg on lane win (max +2).',
    rule: '+1 damage when you win that lane, up to +2 per lane.',
    color: '#ff7c68',
  },
  kelp: {
    key: 'kelp',
    name: 'Kelp',
    ability: 'Bloom',
    short: 'Bloom: other allies here get +1 power.',
    rule: 'Each other friendly card in that lane gets +1 power.',
    color: '#6fe08e',
  },
  squall: {
    key: 'squall',
    name: 'Squall',
    ability: 'Gust',
    short: 'Gust: enemies here get -1 power.',
    rule: 'Each enemy card in that lane loses 1 power (never below 0 per card).',
    color: '#b79bff',
  },
};

export const SUIT_ORDER = ['shell', 'coral', 'kelp', 'squall'];

export const LANES = [
  { key: 'reef', name: 'Reef', tagline: 'Shallow water' },
  { key: 'current', name: 'Current', tagline: 'The moving middle' },
  { key: 'abyss', name: 'Abyss', tagline: 'Deep and dark' },
];

export const RULES = {
  startResolve: 10,
  handStart: 4,
  drawPerRound: 2,
  handCap: 7,
  laneCap: 4,
  maxRounds: 8,
  hardCap: 16,
  energyBase: 3,
  energyCap: 5,
  baseDamage: 1,
  marginBonus: 4,
  flareCap: 2,
};

// The 20-card recipe: five cards per suit, costs 0-3, powers 1-4.
// Coral is cheap but light (Flare pays the damage); Shell holds lanes;
// Kelp trades its own power for team buffs; Squall chips enemy totals.
export const CARD_DEFS = [
  // Shell — Bulwark
  { id: 'tidepool-tower', name: 'Tidepool Tower', suit: 'shell', cost: 1, power: 2 },
  { id: 'lantern-bastion', name: 'Lantern Bastion', suit: 'shell', cost: 2, power: 3 },
  { id: 'barnacle-wall', name: 'Barnacle Wall', suit: 'shell', cost: 1, power: 1 },
  { id: 'harbor-aegis', name: 'Harbor Aegis', suit: 'shell', cost: 3, power: 4 },
  { id: 'driftwood-palisade', name: 'Driftwood Palisade', suit: 'shell', cost: 2, power: 2 },
  // Coral — Flare
  { id: 'ember-anemone', name: 'Ember Anemone', suit: 'coral', cost: 1, power: 1 },
  { id: 'cinder-fan', name: 'Cinder Fan', suit: 'coral', cost: 2, power: 2 },
  { id: 'sunset-ledge', name: 'Sunset Ledge', suit: 'coral', cost: 1, power: 2 },
  { id: 'molten-bloom', name: 'Molten Bloom', suit: 'coral', cost: 3, power: 3 },
  { id: 'scarlet-polyp', name: 'Scarlet Polyp', suit: 'coral', cost: 0, power: 1 },
  // Kelp — Bloom
  { id: 'kelp-warden', name: 'Kelp Warden', suit: 'kelp', cost: 1, power: 1 },
  { id: 'tidal-orchard', name: 'Tidal Orchard', suit: 'kelp', cost: 2, power: 1 },
  { id: 'ribbon-weed', name: 'Ribbon Weed', suit: 'kelp', cost: 0, power: 1 },
  { id: 'canopy-drift', name: 'Canopy Drift', suit: 'kelp', cost: 3, power: 3 },
  { id: 'marsh-lanterns', name: 'Marsh Lanterns', suit: 'kelp', cost: 2, power: 2 },
  // Squall — Gust
  { id: 'gale-nettle', name: 'Gale Nettle', suit: 'squall', cost: 1, power: 2 },
  { id: 'storm-petrel', name: 'Storm Petrel', suit: 'squall', cost: 2, power: 2 },
  { id: 'riptide-whip', name: 'Riptide Whip', suit: 'squall', cost: 1, power: 1 },
  { id: 'squall-lantern', name: 'Squall Lantern', suit: 'squall', cost: 3, power: 3 },
  { id: 'static-foam', name: 'Static Foam', suit: 'squall', cost: 0, power: 1 },
];

export const CARD_BY_ID = Object.fromEntries(CARD_DEFS.map((c) => [c.id, c]));

export function cardDef(instance) {
  return CARD_BY_ID[instance.defId];
}
