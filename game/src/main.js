// Cinderthrone Duels — a complete original card battler against an AI rival.
// Spend ember (energy) to play creatures and spells, attack with ready
// creatures, respect Guard, and bring the Hollow King from 30 health to 0
// before he does the same to you. Mouse or keyboard (1-7, E, Esc, M).
import { POOL, byId, buildDeck, HEROES } from './cards.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Deterministic RNG for screenshot scenes; live games seed from the clock.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let rng = mulberry(SHOT ? 20261218 : (Date.now() % 2147483647));

const MAX_BOARD = 6, MAX_HAND = 8, HERO_HP = 30;
let uid = 0;

function freshSide(deck) {
  return { hp: HERO_HP, maxHp: HERO_HP, energy: 0, maxEnergy: 0, deck, hand: [], board: [], fatigue: 0 };
}

const S = {
  screen: 'title',        // title | play | end
  difficulty: 'knight',   // squire | knight | warlord
  turn: 0, active: 'player', busy: false,
  player: null, foe: null,
  selectedHand: -1, selectedAttacker: null, pendingSpell: -1,
  log: [], banner: '', winner: null, stats: null, lastHit: null,
};

function log(msg) { S.log.unshift(msg); S.log = S.log.slice(0, 7); }
function side(who) { return who === 'player' ? S.player : S.foe; }
function other(who) { return who === 'player' ? 'foe' : 'player'; }
function heroName(who) { return who === 'player' ? 'Asha' : 'Morvain'; }

function newGame() {
  rng = mulberry(SHOT ? 20261218 : (Date.now() % 2147483647));
  S.player = freshSide(buildDeck(rng));
  S.foe = freshSide(buildDeck(rng));
  if (S.difficulty === 'squire') S.foe.hp = S.foe.maxHp = 26;
  if (S.difficulty === 'warlord') S.foe.hp = S.foe.maxHp = 34;
  S.turn = 0; S.winner = null; S.log = []; S.selectedHand = -1;
  S.selectedAttacker = null; S.pendingSpell = -1; S.busy = false;
  S.stats = { played: 0, damage: 0, turns: 0 };
  for (let i = 0; i < 4; i++) draw('player', true);
  for (let i = 0; i < 4; i++) draw('foe', true);
  S.screen = 'play';
  log('The duel begins. Bring Morvain to 0 health.');
  startTurn('player');
}

function draw(who, silent = false) {
  const s = side(who);
  if (!s.deck.length) {
    s.fatigue += 1;
    damageHero(who, s.fatigue, 'fatigue');
    log(`${heroName(who)} is out of cards — fatigue ${s.fatigue}!`);
    return;
  }
  const card = s.deck.pop();
  if (s.hand.length >= MAX_HAND) { log(`${heroName(who)}'s hand is full — ${card.name} burns away.`); return; }
  s.hand.push(card);
  if (!silent && who === 'player') sfx.draw();
}

function startTurn(who) {
  S.active = who;
  const s = side(who);
  if (who === 'player') { S.turn += 1; S.stats.turns = S.turn; }
  s.maxEnergy = Math.min(10, s.maxEnergy + 1);
  s.energy = s.maxEnergy;
  for (const c of s.board) c.ready = true;
  draw(who);
  S.selectedHand = -1; S.selectedAttacker = null; S.pendingSpell = -1;
  if (who === 'player') { if (!SHOT) banner(`Your turn ${S.turn}`); sfx.turn(); }
  render();
}

function banner(text) {
  S.banner = text;
  const el = $('banner');
  el.textContent = text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

function makeCreature(card) {
  return { uid: ++uid, card, atk: card.atk, hp: card.hp, maxHp: card.hp, ready: card.kw === 'rush', justPlayed: true };
}

function damageHero(who, amount, why = '') {
  const s = side(who);
  s.hp -= amount;
  S.lastHit = { target: who + '-hero', amount, at: Date.now() };
  if (who === 'foe') S.stats.damage += amount;
  if (s.hp <= 0 && !S.winner) endGame(other(who));
  return amount;
}

function healHero(who, amount) {
  const s = side(who);
  const healed = Math.min(amount, s.maxHp - s.hp);
  s.hp += healed;
  if (healed > 0) sfx.heal();
  return healed;
}

function endGame(winner) {
  S.winner = winner; S.screen = 'end'; S.busy = false;
  if (winner === 'player') sfx.win(); else sfx.lose();
  render();
}

// ---- playing cards -------------------------------------------------------
function canPlay(who, card) {
  const s = side(who);
  if (card.cost > s.energy) return false;
  if (card.kind === 'creature' && s.board.length >= MAX_BOARD) return false;
  return true;
}

function playCreature(who, handIdx) {
  const s = side(who), card = s.hand[handIdx];
  s.hand.splice(handIdx, 1);
  s.energy -= card.cost;
  const creature = makeCreature(card);
  s.board.push(creature);
  if (who === 'player') S.stats.played += 1;
  log(`${heroName(who)} plays ${card.name} (${card.atk}/${card.hp}${card.kw ? ', ' + card.kw : ''}).`);
  sfx.play();
  if (card.kw === 'spark') {
    damageHero(other(who), 1, 'spark');
    log(`Spark scorches ${heroName(other(who))} for 1.`);
  }
  render();
  return creature;
}

const TARGETED = new Set(['burn3', 'burn6', 'buff']);

function castSpell(who, handIdx, target) {
  const s = side(who), foeSide = side(other(who)), card = s.hand[handIdx];
  s.hand.splice(handIdx, 1);
  s.energy -= card.cost;
  if (who === 'player') S.stats.played += 1;
  sfx.spell();
  const dmg = { burn3: 3, burn6: 6 }[card.spell];
  if (dmg) {
    if (target.hero) { damageHero(target.hero, dmg); log(`${card.name} blasts ${heroName(target.hero)} for ${dmg}.`); }
    else { hurtCreature(other(who), target.creature, dmg); log(`${card.name} blasts ${target.creature.card.name} for ${dmg}.`); }
  } else if (card.spell === 'heal6') {
    log(`${card.name} restores ${healHero(who, 6)} health to ${heroName(who)}.`);
  } else if (card.spell === 'draw2') {
    draw(who); draw(who); log(`${heroName(who)} studies deeply and draws 2.`);
  } else if (card.spell === 'wave2') {
    log(`Shatter Wave cracks every enemy creature for 2.`);
    for (const c of [...foeSide.board]) hurtCreature(other(who), c, 2);
  } else if (card.spell === 'buff' && target.creature) {
    target.creature.atk += 3; target.creature.hp += 3; target.creature.maxHp += 3;
    log(`Iron Pact empowers ${target.creature.card.name} (+3/+3).`);
  }
  sweepDead();
  render();
}

function hurtCreature(owner, creature, amount, source = null) {
  creature.hp -= amount;
  S.lastHit = { target: 'c' + creature.uid, amount, at: Date.now() };
  if (source && source.card.kw === 'venom' && amount > 0) creature.hp = Math.min(creature.hp, 0);
}

function sweepDead() {
  for (const who of ['player', 'foe']) {
    const s = side(who);
    const dead = s.board.filter((c) => c.hp <= 0);
    for (const c of dead) { log(`${c.card.name} falls.`); sfx.death(); }
    s.board = s.board.filter((c) => c.hp > 0);
  }
}

// ---- combat --------------------------------------------------------------
function legalTargets(attackerOwner) {
  const foeSide = side(other(attackerOwner));
  const guards = foeSide.board.filter((c) => c.card.kw === 'guard');
  return { creatures: guards.length ? guards : foeSide.board, hero: guards.length === 0 };
}

function attack(who, attacker, target) {
  attacker.ready = false;
  sfx.hit();
  if (target.hero) {
    damageHero(target.hero, attacker.atk);
    log(`${attacker.card.name} strikes ${heroName(target.hero)} for ${attacker.atk}.`);
    if (attacker.card.kw === 'drain') healHero(who, attacker.atk);
  } else {
    const defender = target.creature;
    hurtCreature(other(who), defender, attacker.atk, attacker);
    hurtCreature(who, attacker, defender.atk, defender);
    log(`${attacker.card.name} (${attacker.atk}) trades with ${defender.card.name} (${defender.atk}).`);
    if (attacker.card.kw === 'drain') healHero(who, attacker.atk);
  }
  sweepDead();
  render();
}

// ---- player input --------------------------------------------------------
function onHandClick(i) {
  if (S.screen !== 'play' || S.active !== 'player' || S.busy) return;
  const card = S.player.hand[i];
  if (!canPlay('player', card)) { sfx.error(); log(card.cost > S.player.energy ? `Not enough ember for ${card.name} (cost ${card.cost}).` : 'Your board is full.'); render(); return; }
  if (card.kind === 'creature') { S.selectedHand = -1; playCreature('player', i); return; }
  if (TARGETED.has(card.spell)) {
    S.pendingSpell = i; S.selectedHand = i; S.selectedAttacker = null;
    log(card.spell === 'buff' ? 'Choose a friendly creature to empower.' : `Choose a target for ${card.name}.`);
    sfx.select(); render(); return;
  }
  castSpell('player', i, {});
}

function onBoardClick(who, creature) {
  if (S.screen !== 'play' || S.active !== 'player' || S.busy) return;
  if (S.pendingSpell >= 0) {
    const card = S.player.hand[S.pendingSpell];
    if (card.spell === 'buff' && who !== 'player') { sfx.error(); return; }
    const idx = S.pendingSpell; S.pendingSpell = -1; S.selectedHand = -1;
    castSpell('player', idx, { creature });
    return;
  }
  if (who === 'player') {
    if (!creature.ready) { sfx.error(); log(`${creature.card.name} is exhausted this turn.`); render(); return; }
    S.selectedAttacker = S.selectedAttacker === creature ? null : creature;
    sfx.select(); render(); return;
  }
  if (S.selectedAttacker) {
    const legal = legalTargets('player');
    if (!legal.creatures.includes(creature)) { sfx.error(); log('A Guard creature must be attacked first!'); render(); return; }
    const attacker = S.selectedAttacker; S.selectedAttacker = null;
    attack('player', attacker, { creature });
  }
}

function onHeroClick(who) {
  if (S.screen !== 'play' || S.active !== 'player' || S.busy) return;
  if (S.pendingSpell >= 0) {
    const card = S.player.hand[S.pendingSpell];
    if (card.spell === 'buff') { sfx.error(); return; }
    const idx = S.pendingSpell; S.pendingSpell = -1; S.selectedHand = -1;
    castSpell('player', idx, { hero: who });
    return;
  }
  if (who === 'foe' && S.selectedAttacker) {
    if (!legalTargets('player').hero) { sfx.error(); log('A Guard creature must be attacked first!'); render(); return; }
    const attacker = S.selectedAttacker; S.selectedAttacker = null;
    attack('player', attacker, { hero: 'foe' });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function endTurn() {
  if (S.screen !== 'play' || S.active !== 'player' || S.busy || S.winner) return;
  S.busy = true; S.selectedAttacker = null; S.pendingSpell = -1; S.selectedHand = -1;
  for (const c of S.player.board) c.justPlayed = false;
  banner('Morvain’s turn');
  startTurn('foe');
  await sleep(SHOT ? 0 : 750);
  await aiTurn();
  if (S.winner) return;
  for (const c of S.foe.board) c.justPlayed = false;
  S.busy = false;
  startTurn('player');
}

// ---- AI ------------------------------------------------------------------
// Scores trades, values Guard/Drain, holds burn for big threats on higher
// difficulties, and goes face when it has lethal or the board is clear.
function aiScorePlay(card) {
  if (card.kind === 'creature') return card.atk * 2 + card.hp + (card.kw === 'guard' ? 3 : card.kw === 'rush' ? 2 : 1) - card.cost;
  return { draw2: 6, wave2: S.player.board.length * 3, heal6: S.foe.hp < 18 ? 7 : 1, buff: S.foe.board.length ? 6 : -5, burn3: 4, burn6: 6 }[card.spell] ?? 0;
}

async function aiTurn() {
  const foe = S.foe;
  let guard = 0;
  while (!S.winner && guard++ < 14) {
    const options = foe.hand.map((card, i) => ({ card, i, score: aiScorePlay(card) }))
      .filter((o) => canPlay('foe', o.card) && o.score > 0)
      .sort((a, b) => b.score - a.score);
    if (!options.length) break;
    const { card, i } = options[0];
    if (card.kind === 'creature') playCreature('foe', i);
    else if (card.spell === 'buff') {
      const best = [...foe.board].sort((a, b) => b.atk - a.atk)[0];
      if (!best) break;
      castSpell('foe', i, { creature: best });
    } else if (TARGETED.has(card.spell)) {
      const dmg = card.spell === 'burn6' ? 6 : 3;
      const threat = [...S.player.board].filter((c) => c.hp <= dmg).sort((a, b) => b.atk - a.atk)[0];
      const lethal = S.player.hp <= dmg;
      if (S.difficulty !== 'squire' && !threat && !lethal && card.spell === 'burn6') break;
      castSpell('foe', i, threat && !lethal ? { creature: threat } : { hero: 'player' });
    } else castSpell('foe', i, {});
    await sleep(SHOT ? 0 : 620);
  }
  for (const attacker of [...foe.board]) {
    if (S.winner || !attacker.ready || attacker.hp <= 0) continue;
    const legal = legalTargets('foe');
    const faceDamage = foe.board.filter((c) => c.ready).reduce((n, c) => n + c.atk, 0);
    let target = null;
    if (legal.hero && (faceDamage >= S.player.hp || S.difficulty === 'squire' || !legal.creatures.length)) {
      target = { hero: 'player' };
    } else {
      const goodTrade = legal.creatures
        .filter((c) => c.hp <= attacker.atk && (c.atk >= 3 || attacker.hp > c.atk))
        .sort((a, b) => b.atk - a.atk)[0];
      if (goodTrade) target = { creature: goodTrade };
      else if (legal.hero && rng() < 0.75) target = { hero: 'player' };
      else if (legal.creatures.length) target = { creature: legal.creatures[0] };
    }
    if (target) { attack('foe', attacker, target); await sleep(SHOT ? 0 : 620); }
  }
}

// ---- rendering -----------------------------------------------------------
function cardArt(card, big = false) {
  return `<div class="art" style="--hue:${card.hue}">
    <span class="glyph">${card.glyph}</span>
    <span class="art-name">${card.kind === 'spell' ? 'SPELL' : (card.kw || 'creature').toUpperCase()}</span>
  </div>`;
}

function handCard(card, i) {
  const playable = S.active === 'player' && !S.busy && canPlay('player', card);
  const selected = S.selectedHand === i;
  return `<button class="card hand-card ${playable ? 'playable' : 'dim'} ${selected ? 'selected' : ''}"
      data-hand="${i}" style="--hue:${card.hue}" aria-label="${card.name}, cost ${card.cost}. ${card.text}">
    <span class="cost">${card.cost}</span>
    <span class="card-title">${card.name}</span>
    ${cardArt(card)}
    <span class="card-text">${card.text}</span>
    ${card.kind === 'creature'
      ? `<span class="stats"><b class="atk">⚔ ${card.atk}</b><b class="hp">♥ ${card.hp}</b></span>`
      : `<span class="stats spell-tag">✦ spell</span>`}
    <span class="key">${i + 1}</span>
  </button>`;
}

function boardCard(who, c) {
  const ready = who === 'player' && c.ready && S.active === 'player' && !S.busy;
  const selected = S.selectedAttacker === c;
  const legal = S.selectedAttacker && who === 'foe' && legalTargets('player').creatures.includes(c);
  const spellTarget = S.pendingSpell >= 0 && (S.player.hand[S.pendingSpell]?.spell === 'buff' ? who === 'player' : true);
  const hurt = c.hp < c.maxHp;
  return `<button class="card board-card ${ready ? 'ready' : ''} ${selected ? 'selected' : ''} ${legal || spellTarget ? 'targetable' : ''} ${c.justPlayed ? 'summoned' : ''}"
      data-board="${who}:${c.uid}" style="--hue:${c.card.hue}" aria-label="${c.card.name} ${c.atk} attack ${c.hp} health ${c.card.kw || ''}">
    <span class="cost small">${c.card.cost}</span>
    <span class="card-title">${c.card.name}</span>
    ${cardArt(c.card)}
    ${c.card.kw ? `<span class="kw">${c.card.kw}</span>` : ''}
    <span class="stats"><b class="atk">⚔ ${c.atk}</b><b class="hp ${hurt ? 'hurt' : ''}">♥ ${c.hp}</b></span>
    ${ready ? '<span class="ready-dot" title="Ready to attack"></span>' : ''}
  </button>`;
}

function heroPanel(who) {
  const s = side(who), hero = HEROES[who];
  const pct = Math.max(0, Math.round((s.hp / s.maxHp) * 100));
  const targetable = (S.selectedAttacker && who === 'foe' && legalTargets('player').hero)
    || (S.pendingSpell >= 0 && S.player.hand[S.pendingSpell]?.spell !== 'buff');
  const pips = Array.from({ length: 10 }, (_, i) =>
    `<span class="pip ${i < s.energy ? 'on' : i < s.maxEnergy ? 'spent' : ''}"></span>`).join('');
  return `<button class="hero ${who} ${targetable ? 'targetable' : ''} ${S.active === who ? 'active-turn' : ''}"
      data-hero="${who}" style="--hue:${hero.hue}" aria-label="${hero.name}, ${s.hp} health, ${s.energy} ember">
    <span class="hero-face">${hero.face}</span>
    <span class="hero-meta">
      <span class="hero-name">${hero.name}</span>
      <span class="hp-bar"><span style="width:${pct}%"></span></span>
      <span class="hero-nums"><b class="hero-hp">♥ ${s.hp} / ${s.maxHp}</b>
        <span class="ember">◆ ${s.energy}/${s.maxEnergy}</span>
        <span class="deck">🂠 ${s.deck.length} in deck · ${s.hand.length} in hand</span></span>
      <span class="pips">${pips}</span>
    </span>
  </button>`;
}

function foeHand() {
  return `<div class="foe-hand" aria-label="Morvain holds ${S.foe.hand.length} cards">${
    S.foe.hand.map((_, i) => `<span class="card-back" style="--tilt:${(i - (S.foe.hand.length - 1) / 2) * 4}deg">♚</span>`).join('')
  }</div>`;
}

function render() {
  $('screen-title').classList.toggle('hidden', S.screen !== 'title');
  $('screen-play').classList.toggle('hidden', S.screen === 'title');
  $('screen-end').classList.toggle('hidden', S.screen !== 'end');
  if (S.screen === 'title') { renderTitle(); return; }
  $('foe-zone').innerHTML = foeHand() + heroPanel('foe');
  $('foe-board').innerHTML = S.foe.board.length
    ? S.foe.board.map((c) => boardCard('foe', c)).join('')
    : '<div class="empty-board">Morvain’s board is empty — strike his hero!</div>';
  $('player-board').innerHTML = S.player.board.length
    ? S.player.board.map((c) => boardCard('player', c)).join('')
    : '<div class="empty-board">Your board is empty — play a creature card below.</div>';
  $('player-zone').innerHTML = heroPanel('player');
  $('hand').innerHTML = S.player.hand.map(handCard).join('') || '<div class="empty-board">No cards in hand.</div>';
  $('log').innerHTML = S.log.map((m) => `<li>${m}</li>`).join('');
  $('turn-label').textContent = S.winner ? 'Duel over'
    : S.active === 'player' ? `Turn ${S.turn} · your move` : `Turn ${S.turn} · Morvain is thinking…`;
  const hint = S.pendingSpell >= 0 ? 'Pick a glowing target (Esc to cancel).'
    : S.selectedAttacker ? `${S.selectedAttacker.card.name} ready — pick a glowing target.`
    : S.active === 'player' ? 'Play glowing cards, click a ready creature to attack, then End Turn (E).' : '';
  $('hint').textContent = hint;
  $('btn-end').disabled = S.active !== 'player' || S.busy || !!S.winner;
  if (S.screen === 'end') renderEnd();
  $('status').textContent = `${S.turn} turns. You ${S.player.hp} health, Morvain ${S.foe.hp} health. ${hint}`;
}

function renderTitle() {
  $('title-cards').innerHTML = ['ash-dragon', 'storm-herald', 'thorn-viper', 'starfall']
    .map((id, i) => {
      const card = byId[id];
      return `<div class="card showcase" style="--hue:${card.hue};--tilt:${(i - 1.5) * 6}deg">
        <span class="cost">${card.cost}</span><span class="card-title">${card.name}</span>
        ${cardArt(card)}<span class="card-text">${card.text}</span>
        ${card.kind === 'creature' ? `<span class="stats"><b class="atk">⚔ ${card.atk}</b><b class="hp">♥ ${card.hp}</b></span>` : '<span class="stats spell-tag">✦ spell</span>'}
      </div>`;
    }).join('');
}

function renderEnd() {
  const won = S.winner === 'player';
  $('end-title').textContent = won ? 'VICTORY — the Hollow King falls!' : 'DEFEAT — the ember fades…';
  $('end-sub').textContent = won
    ? `Asha’s flame outlasts Morvain in ${S.stats.turns} turns, with ${S.player.hp} health to spare.`
    : `Morvain claims the throne after ${S.stats.turns} turns. Shuffle up and duel again.`;
  $('end-stats').innerHTML = `
    <div><b>${S.stats.turns}</b><span>turns</span></div>
    <div><b>${S.stats.played}</b><span>cards played</span></div>
    <div><b>${S.stats.damage}</b><span>hero damage dealt</span></div>
    <div><b>${Math.max(0, S.player.hp)} ♥</b><span>your health left</span></div>
    <div><b>${Math.max(0, S.foe.hp)} ♥</b><span>Morvain’s health left</span></div>`;
}

// ---- wiring --------------------------------------------------------------
document.addEventListener('click', (ev) => {
  const hand = ev.target.closest('[data-hand]');
  if (hand) { onHandClick(Number(hand.dataset.hand)); return; }
  const board = ev.target.closest('[data-board]');
  if (board) {
    const [who, uidStr] = board.dataset.board.split(':');
    const creature = side(who).board.find((c) => c.uid === Number(uidStr));
    if (creature) onBoardClick(who, creature);
    return;
  }
  const hero = ev.target.closest('[data-hero]');
  if (hero) onHeroClick(hero.dataset.hero);
});

$('btn-start').addEventListener('click', () => { sfx.select(); newGame(); });
$('btn-again').addEventListener('click', () => { sfx.select(); newGame(); });
$('btn-menu').addEventListener('click', () => { S.screen = 'title'; render(); });
$('btn-end').addEventListener('click', endTurn);
$('btn-mute').addEventListener('click', (e) => { e.target.textContent = sfx.toggleMute() ? '🔇 Sound off' : '🔊 Sound on'; });
document.querySelectorAll('[data-diff]').forEach((btn) => btn.addEventListener('click', () => {
  S.difficulty = btn.dataset.diff;
  document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('chosen', b === btn));
  sfx.select();
}));

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'm' || ev.key === 'M') { $('btn-mute').click(); return; }
  if (S.screen === 'title' && (ev.key === 'Enter' || ev.key === ' ')) { newGame(); return; }
  if (S.screen === 'end' && ev.key === 'Enter') { newGame(); return; }
  if (S.screen !== 'play') return;
  if (ev.key >= '1' && ev.key <= '8') onHandClick(Number(ev.key) - 1);
  else if (ev.key === 'e' || ev.key === 'E') endTurn();
  else if (ev.key === 'Escape') { S.pendingSpell = -1; S.selectedHand = -1; S.selectedAttacker = null; render(); }
});

// ---- screenshot scenes (deterministic, real game state) ------------------
function shotScene(name) {
  if (name === 'title') { S.screen = 'title'; render(); return; }
  newGame();
  // Build a readable mid-game table from real cards and real rules.
  S.turn = 6; S.stats.turns = 6;
  S.player.hp = 24; S.foe.hp = 19;
  S.player.maxEnergy = 6; S.player.energy = 4;
  S.foe.maxEnergy = 6; S.foe.energy = 0;
  const put = (who, id, ready = true, hpLoss = 0) => {
    const c = makeCreature(byId[id]); c.ready = ready; c.justPlayed = false; c.hp -= hpLoss;
    side(who).board.push(c); return c;
  };
  put('foe', 'root-giant', false, 2); put('foe', 'gale-duelist', false); put('foe', 'cinder-imp', false);
  put('player', 'ember-knight'); put('player', 'tide-acolyte', true, 1); put('player', 'stone-warden');
  S.player.hand = ['storm-herald', 'flame-lash', 'thorn-viper', 'deep-study', 'moss-sprite'].map((id) => byId[id]);
  S.foe.hand = S.foe.hand.slice(0, 4);
  S.log = ['Ember Knight strikes Morvain for 5.', 'Morvain plays Root Giant (3/7, guard).', 'Spark scorches Morvain for 1.'];
  if (name === 'play') { S.selectedAttacker = S.player.board[0]; render(); return; }
  if (name === 'win') {
    S.foe.hp = 0; S.player.hp = 14; S.stats = { played: 17, damage: 31, turns: 9 };
    S.winner = 'player'; S.screen = 'end'; render(); return;
  }
  if (name === 'loss') {
    S.player.hp = 0; S.foe.hp = 11; S.stats = { played: 15, damage: 19, turns: 11 };
    S.winner = 'foe'; S.screen = 'end'; render(); return;
  }
  render();
}

if (SHOT) shotScene(SHOT); else render();
window.__cinderthrone = { S, newGame, onHandClick, onBoardClick, onHeroClick, endTurn, POOL };
