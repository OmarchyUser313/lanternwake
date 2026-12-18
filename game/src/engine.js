// LANTERNWAKE — rules engine.
// Pure functions over a plain state object; no DOM, no timers, no dependencies
// beyond card data. Every state change is deterministic.

import { CARD_BY_ID, CARD_DEFS, LANES, RULES } from './cards.js';

// ---------------------------------------------------------------- randomness

export function hashSeed(seed) {
  const text = String(seed ?? 'lanternwake');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  let a = hashSeed(seed);
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

export function energyForRound(round) {
  return Math.min(RULES.energyCap, RULES.energyBase + Math.floor((round - 1) / 2));
}

// ---------------------------------------------------------------- effective power

// Deterministic per-card power for one side of a lane.
// Order of application: base + Bulwark + Bloom + Harmony, then Gust (floor 0 per card).
export function computeSide(cards, enemyCards) {
  const suitCount = { shell: 0, coral: 0, kelp: 0, squall: 0 };
  for (const c of cards) suitCount[cardDef(c).suit]++;
  let enemySqualls = 0;
  for (const c of enemyCards) {
    if (cardDef(c).suit === 'squall') enemySqualls++;
  }
  const detail = cards.map((c) => {
    const def = cardDef(c);
    const parts = { base: def.power, bulwark: 0, bloom: 0, harmony: 0, gust: 0 };
    let p = def.power;
    if (def.suit === 'shell' && cards.length >= 2) {
      parts.bulwark = 2;
      p += 2;
    }
    const kelpOthers = suitCount.kelp - (def.suit === 'kelp' ? 1 : 0);
    if (kelpOthers > 0) {
      parts.bloom = kelpOthers;
      p += kelpOthers;
    }
    if (suitCount[def.suit] >= 2) {
      parts.harmony = 1;
      p += 1;
    }
    if (enemySqualls > 0) {
      const after = Math.max(0, p - enemySqualls);
      parts.gust = after - p;
      p = after;
    }
    return { uid: c.uid, defId: c.defId, suit: def.suit, base: def.power, power: p, parts };
  });
  let total = 0;
  for (const d of detail) total += d.power;
  return { detail, total, suitCount };
}

function cardDef(c) {
  return CARD_BY_ID[c.defId];
}

export function computeLane(playerCards, rivalCards) {
  const player = computeSide(playerCards, rivalCards);
  const rival = computeSide(rivalCards, playerCards);
  let winner = null;
  let margin = 0;
  let damage = 0;
  let flare = 0;
  if (player.total > rival.total) {
    winner = 'player';
    margin = player.total - rival.total;
    flare = Math.min(RULES.flareCap, player.suitCount.coral);
    damage = RULES.baseDamage + (margin >= RULES.marginBonus ? 1 : 0) + flare;
  } else if (rival.total > player.total) {
    winner = 'rival';
    margin = rival.total - player.total;
    flare = Math.min(RULES.flareCap, rival.suitCount.coral);
    damage = RULES.baseDamage + (margin >= RULES.marginBonus ? 1 : 0) + flare;
  }
  const powers = { player: {}, rival: {} };
  for (const d of player.detail) powers.player[d.uid] = d;
  for (const d of rival.detail) powers.rival[d.uid] = d;
  return {
    powers,
    totals: { player: player.total, rival: rival.total },
    suitCount: { player: player.suitCount, rival: rival.suitCount },
    winner,
    margin,
    flare,
    damage,
  };
}

export function laneViews(state) {
  return state.lanes.map((lane, index) => ({
    index,
    key: lane.key,
    name: lane.name,
    ...computeLane(lane.player, lane.rival),
    playerCards: lane.player,
    rivalCards: lane.rival,
  }));
}

// ---------------------------------------------------------------- state setup

function makeDeck(side, rng) {
  const deck = CARD_DEFS.map((def, i) => ({ uid: `${side[0]}${i}`, defId: def.id, owner: side }));
  return shuffle(deck, rng);
}

export function drawCards(state, side, n) {
  const p = state[side];
  for (let i = 0; i < n; i++) {
    if (p.deck.length === 0) {
      if (p.discard.length === 0) break;
      p.deck = shuffle(p.discard.splice(0), state._rng || Math.random);
    }
    if (p.deck.length === 0) break;
    const card = p.deck.pop();
    if (p.hand.length < RULES.handCap) p.hand.push(card);
    else p.discard.push(card);
  }
}

export function createGame(seed = 1) {
  const rng = makeRng(seed);
  const state = {
    seed: String(seed),
    round: 1,
    tiebreak: false,
    phase: 'player',
    winner: null,
    outcome: null,
    lanes: LANES.map((l) => ({ key: l.key, name: l.name, player: [], rival: [] })),
    player: { resolve: RULES.startResolve, energy: 0, maxEnergy: 0, hand: [], deck: [], discard: [] },
    rival: { resolve: RULES.startResolve, energy: 0, maxEnergy: 0, hand: [], deck: [], discard: [] },
    stats: {
      player: { lanesWon: 0, damageDealt: 0, cardsPlayed: 0 },
      rival: { lanesWon: 0, damageDealt: 0, cardsPlayed: 0 },
    },
    undos: [],
    aiPlan: [],
    lastResolve: null,
    log: [],
    _rng: rng,
  };
  for (const side of ['player', 'rival']) {
    state[side].deck = makeDeck(side, rng);
    drawCards(state, side, RULES.handStart);
    state[side].maxEnergy = energyForRound(1);
    state[side].energy = state[side].maxEnergy;
  }
  state.log.push({ round: 1, text: 'The tide wakes. Round 1 begins.' });
  return state;
}

// A JSON-safe deep copy for AI lookahead; drops the _rng function.
export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

// ---------------------------------------------------------------- actions

export function canPlay(state, side, uid, laneIndex, opts = {}) {
  const expected = side === 'player' ? 'player' : 'rival';
  if (!opts.ignorePhase && state.phase !== expected) {
    return { ok: false, reason: state.phase === 'over' ? 'The duel is over.' : 'Wait for your turn.' };
  }
  if (state.phase === 'over') return { ok: false, reason: 'The duel is over.' };
  const p = state[side];
  const card = p.hand.find((c) => c.uid === uid);
  if (!card) return { ok: false, reason: 'That card is not in hand.' };
  const def = CARD_BY_ID[card.defId];
  if (def.cost > p.energy) return { ok: false, reason: 'Not enough energy for that card.' };
  if (!Number.isInteger(laneIndex) || laneIndex < 0 || laneIndex >= state.lanes.length) {
    return { ok: false, reason: 'Pick a lane.' };
  }
  const lane = state.lanes[laneIndex];
  if (lane[side].length >= RULES.laneCap) return { ok: false, reason: `${lane.name} is full (${RULES.laneCap} cards max).` };
  return { ok: true, card, def };
}

function snapshotPlayer(state) {
  return JSON.stringify({
    hand: state.player.hand,
    energy: state.player.energy,
    stats: state.stats.player,
    lanes: state.lanes.map((l) => ({ player: l.player, rival: l.rival })),
  });
}

export function playCard(state, side, uid, laneIndex, opts = {}) {
  const check = canPlay(state, side, uid, laneIndex, opts);
  if (!check.ok) return check;
  const p = state[side];
  const idx = p.hand.findIndex((c) => c.uid === uid);
  const card = p.hand[idx];
  const def = CARD_BY_ID[card.defId];
  if (side === 'player' && !opts.noUndo) state.undos.push(snapshotPlayer(state));
  p.hand.splice(idx, 1);
  p.energy -= def.cost;
  state.lanes[laneIndex][side].push(card);
  state.stats[side].cardsPlayed++;
  state.log.push({
    round: state.round,
    text: `${side === 'player' ? 'You play' : 'Rival plays'} ${def.name} into ${state.lanes[laneIndex].name}.`,
    side,
    uid,
    laneIndex,
  });
  return { ok: true, card, def, laneIndex };
}

export function undoPlay(state) {
  if (state.phase !== 'player') return false;
  if (state.undos.length === 0) return false;
  const snap = JSON.parse(state.undos.pop());
  state.player.hand = snap.hand;
  state.player.energy = snap.energy;
  state.stats.player = snap.stats;
  snap.lanes.forEach((l, i) => {
    state.lanes[i].player = l.player;
    state.lanes[i].rival = l.rival;
  });
  return true;
}

export function legalMoves(state, side) {
  const moves = [];
  const p = state[side];
  for (const card of p.hand) {
    const def = CARD_BY_ID[card.defId];
    if (def.cost > p.energy) continue;
    for (let li = 0; li < state.lanes.length; li++) {
      if (state.lanes[li][side].length >= RULES.laneCap) continue;
      moves.push({ uid: card.uid, laneIndex: li });
    }
  }
  return moves;
}

// Ends the player's turn. The rival's plan (state.aiPlan) was committed at
// the start of the round and is kept intact here; startNextRound clears it.
export function endPlayerTurn(state) {
  if (state.phase !== 'player') return { ok: false, reason: 'Not your turn.' };
  state.phase = 'rival';
  return { ok: true };
}

export function setRivalPlan(state, plan) {
  state.aiPlan = plan;
}

// ---------------------------------------------------------------- round resolution

function decideByKeys(pairs) {
  for (const [a, b] of pairs) {
    if (a > b) return 'player';
    if (b > a) return 'rival';
  }
  return null;
}

function determineOutcome(state, ctx) {
  const p = state.player.resolve;
  const r = state.rival.resolve;
  if (p <= 0 && r > 0) return { winner: 'rival', reason: 'Your Resolve ran out.' };
  if (r <= 0 && p > 0) return { winner: 'player', reason: 'The rival’s Resolve ran out.' };
  if (p <= 0 && r <= 0) {
    const w = decideByKeys([
      [ctx.prevPlayerResolve, ctx.prevRivalResolve],
      [ctx.roundPower.player, ctx.roundPower.rival],
      [ctx.roundLanes.player, ctx.roundLanes.rival],
      [state.stats.player.damageDealt, state.stats.rival.damageDealt],
    ]);
    if (w === 'player') return { winner: 'player', reason: 'Both lanterns guttered — you held the stronger tide.' };
    if (w === 'rival') return { winner: 'rival', reason: 'Both lanterns guttered — the rival held the stronger tide.' };
    return { winner: 'rival', reason: 'Both lanterns guttered on the same tide.' };
  }
  if (state.round >= RULES.maxRounds) {
    if (p > r) {
      return { winner: 'player', reason: state.round > RULES.maxRounds ? 'Tiebreak settled on Resolve.' : 'Round 8 closed with your Resolve higher.' };
    }
    if (r > p) {
      return { winner: 'rival', reason: state.round > RULES.maxRounds ? 'Tiebreak settled on Resolve.' : 'Round 8 closed with the rival’s Resolve higher.' };
    }
    if (state.tiebreak) {
      const w = decideByKeys([
        [ctx.roundPower.player, ctx.roundPower.rival],
        [ctx.roundLanes.player, ctx.roundLanes.rival],
      ]);
      if (w === 'player') return { winner: 'player', reason: 'Sudden death decided on lane power.' };
      if (w === 'rival') return { winner: 'rival', reason: 'Sudden death decided on lane power.' };
    }
    if (state.round >= RULES.hardCap) {
      const w = decideByKeys([[state.stats.player.damageDealt, state.stats.rival.damageDealt]]);
      if (w === 'player') return { winner: 'player', reason: 'The longest tide finally favoured your lantern.' };
      if (w === 'rival') return { winner: 'rival', reason: 'The longest tide finally favoured the rival.' };
      const coin = state._rng ? state._rng() : 0.5;
      return { winner: coin < 0.5 ? 'player' : 'rival', reason: 'An even tide, split by the last lantern flicker.' };
    }
    return null;
  }
  return null;
}

export function resolveRound(state) {
  const views = laneViews(state);
  let playerTook = 0;
  let rivalTook = 0;
  let playerPower = 0;
  let rivalPower = 0;
  let playerLanes = 0;
  let rivalLanes = 0;
  for (const v of views) {
    playerPower += v.totals.player;
    rivalPower += v.totals.rival;
    if (v.winner === 'player') {
      rivalTook += v.damage;
      playerLanes++;
      state.stats.player.lanesWon++;
    } else if (v.winner === 'rival') {
      playerTook += v.damage;
      rivalLanes++;
      state.stats.rival.lanesWon++;
    }
  }
  const prevPlayerResolve = state.player.resolve;
  const prevRivalResolve = state.rival.resolve;
  state.player.resolve = Math.max(0, state.player.resolve - playerTook);
  state.rival.resolve = Math.max(0, state.rival.resolve - rivalTook);
  state.stats.player.damageDealt += rivalTook;
  state.stats.rival.damageDealt += playerTook;

  const roundPower = { player: playerPower, rival: rivalPower };
  const roundLanes = { player: playerLanes, rival: rivalLanes };
  state.lastResolve = {
    round: state.round,
    tiebreak: state.tiebreak,
    lanes: views.map((v) => ({
      lane: v.name,
      totals: v.totals,
      winner: v.winner,
      margin: v.margin,
      flare: v.flare,
      damage: v.damage,
    })),
    damageDealt: { player: rivalTook, rival: playerTook },
    damageTaken: { player: playerTook, rival: rivalTook },
    resolve: { player: state.player.resolve, rival: state.rival.resolve },
  };
  state.phase = 'resolving';
  state.outcome = determineOutcome(state, { prevPlayerResolve, prevRivalResolve, roundPower, roundLanes });
  if (state.outcome) state.winner = state.outcome.winner;
  state.log.push({
    round: state.round,
    text: `Round ${state.round} resolved: you dealt ${rivalTook}, rival dealt ${playerTook}.`,
  });
  return state.lastResolve;
}

export function startNextRound(state) {
  // Resolved lanes empty into each side's discard pile before the new round.
  for (const lane of state.lanes) {
    for (const side of ['player', 'rival']) {
      if (lane[side].length > 0) {
        state[side].discard.push(...lane[side]);
        lane[side] = [];
      }
    }
  }
  state.round += 1;
  if (state.round > RULES.maxRounds) state.tiebreak = true;
  state.lastResolve = null;
  state.undos = [];
  state.aiPlan = [];
  state.outcome = null;
  state.winner = null;
  const maxE = energyForRound(state.round);
  for (const side of ['player', 'rival']) {
    state[side].maxEnergy = maxE;
    state[side].energy = maxE;
    drawCards(state, side, RULES.drawPerRound);
  }
  state.phase = 'player';
  state.log.push({
    round: state.round,
    text: state.tiebreak ? `Sudden death: tiebreak round ${state.round}.` : `Round ${state.round} begins.`,
  });
  return state;
}

export function advanceAfterResolve(state) {
  if (state.phase !== 'resolving') return state;
  if (state.outcome) {
    state.phase = 'over';
    state.winner = state.outcome.winner;
    state.log.push({
      round: state.round,
      text: `Duel over: ${state.winner === 'player' ? 'you win' : 'the rival wins'}. ${state.outcome.reason}`,
    });
    return state;
  }
  startNextRound(state);
  return state;
}
