// Cinderthrone Duels — the card pool. Every card is original: a creature with
// cost / attack / health and one keyword, or a spell with an instant effect.
// Keywords: rush (attacks the turn it lands), guard (must be attacked first),
// drain (heals its hero for the damage it deals), venom (destroys any creature
// it wounds), spark (deals 1 to the enemy hero when played).

export const POOL = [
  { id: 'cinder-imp',   name: 'Cinder Imp',      cost: 1, atk: 2, hp: 1, kind: 'creature', kw: 'spark',  hue: 18,  glyph: '♠', text: 'Spark: deal 1 to the enemy hero.' },
  { id: 'moss-sprite',  name: 'Moss Sprite',     cost: 1, atk: 1, hp: 3, kind: 'creature', kw: 'drain',  hue: 130, glyph: '♣', text: 'Drain: heal your hero as it wounds.' },
  { id: 'dune-runner',  name: 'Dune Runner',     cost: 2, atk: 3, hp: 2, kind: 'creature', kw: 'rush',   hue: 42,  glyph: '♦', text: 'Rush: can attack at once.' },
  { id: 'stone-warden', name: 'Stone Warden',    cost: 2, atk: 1, hp: 5, kind: 'creature', kw: 'guard',  hue: 210, glyph: '♠', text: 'Guard: enemies must strike it first.' },
  { id: 'thorn-viper',  name: 'Thorn Viper',     cost: 3, atk: 2, hp: 3, kind: 'creature', kw: 'venom',  hue: 95,  glyph: '♣', text: 'Venom: destroys any creature it wounds.' },
  { id: 'gale-duelist', name: 'Gale Duelist',    cost: 3, atk: 4, hp: 3, kind: 'creature', kw: 'rush',   hue: 190, glyph: '♦', text: 'Rush: can attack at once.' },
  { id: 'tide-acolyte', name: 'Tide Acolyte',    cost: 3, atk: 3, hp: 4, kind: 'creature', kw: 'drain',  hue: 205, glyph: '♥', text: 'Drain: heal your hero as it wounds.' },
  { id: 'ember-knight', name: 'Ember Knight',    cost: 4, atk: 5, hp: 4, kind: 'creature', kw: 'spark',  hue: 8,   glyph: '♠', text: 'Spark: deal 1 to the enemy hero.' },
  { id: 'root-giant',   name: 'Root Giant',      cost: 4, atk: 3, hp: 7, kind: 'creature', kw: 'guard',  hue: 115, glyph: '♣', text: 'Guard: enemies must strike it first.' },
  { id: 'storm-herald', name: 'Storm Herald',    cost: 5, atk: 6, hp: 5, kind: 'creature', kw: 'rush',   hue: 255, glyph: '♦', text: 'Rush: can attack at once.' },
  { id: 'void-revenant',name: 'Void Revenant',   cost: 5, atk: 5, hp: 6, kind: 'creature', kw: 'drain',  hue: 280, glyph: '♥', text: 'Drain: heal your hero as it wounds.' },
  { id: 'ash-dragon',   name: 'Ash Dragon',      cost: 7, atk: 8, hp: 8, kind: 'creature', kw: 'spark',  hue: 350, glyph: '♠', text: 'Spark: deal 1 to the enemy hero.' },
  { id: 'flame-lash',   name: 'Flame Lash',      cost: 2, kind: 'spell', spell: 'burn3',  hue: 24,  glyph: '♦', text: 'Deal 3 damage to any creature or hero.' },
  { id: 'second-wind',  name: 'Second Wind',     cost: 2, kind: 'spell', spell: 'heal6',  hue: 150, glyph: '♥', text: 'Restore 6 health to your hero.' },
  { id: 'deep-study',   name: 'Deep Study',      cost: 3, kind: 'spell', spell: 'draw2',  hue: 225, glyph: '♣', text: 'Draw 2 cards.' },
  { id: 'shatter-wave', name: 'Shatter Wave',    cost: 4, kind: 'spell', spell: 'wave2',  hue: 200, glyph: '♦', text: 'Deal 2 damage to every enemy creature.' },
  { id: 'iron-pact',    name: 'Iron Pact',       cost: 3, kind: 'spell', spell: 'buff',   hue: 45,  glyph: '♠', text: 'Give a friendly creature +3/+3.' },
  { id: 'starfall',     name: 'Starfall',        cost: 6, kind: 'spell', spell: 'burn6',  hue: 265, glyph: '♥', text: 'Deal 6 damage to any creature or hero.' },
];

export const byId = Object.fromEntries(POOL.map((c) => [c.id, c]));

// A 24-card deck: two copies of a curve from 1 to 7, a few singletons on top.
export function buildDeck(rng) {
  const recipe = [
    'cinder-imp', 'cinder-imp', 'moss-sprite', 'dune-runner', 'dune-runner',
    'stone-warden', 'flame-lash', 'flame-lash', 'thorn-viper', 'gale-duelist',
    'tide-acolyte', 'second-wind', 'deep-study', 'ember-knight', 'ember-knight',
    'root-giant', 'iron-pact', 'storm-herald', 'void-revenant', 'shatter-wave',
    'ash-dragon', 'starfall', 'gale-duelist', 'tide-acolyte',
  ];
  const deck = recipe.map((id) => byId[id]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const HEROES = {
  player: { name: 'You · Asha, Embercaller', face: '♜', hue: 22 },
  foe: { name: 'Morvain, the Hollow King', face: '♚', hue: 272 },
};
