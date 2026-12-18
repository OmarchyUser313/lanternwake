// LANTERNWAKE — rival evaluation, hints and play ranking.
// Uses the engine's true effective-power rules on cloned states.

import { CARD_BY_ID } from './cards.js';
import { cloneState, computeLane, legalMoves, playCard } from './engine.js';

const OTHER = { player: 'rival', rival: 'player' };

// Score a position from one side's point of view. Higher is better.
export function evaluate(state, side) {
  const foe = OTHER[side];
  const me = state[side];
  const them = state[foe];
  let score = 0;
  for (const lane of state.lanes) {
    const res = computeLane(lane.player, lane.rival);
    const margin = res.totals[side] - res.totals[foe];
    score += margin * 0.6;
    if (res.winner === side) {
      score += 6 + res.damage * 3;
      if (res.damage >= them.resolve) score += 30; // lethal lane
    } else if (res.winner === foe) {
      score -= 6 + res.damage * 3;
      if (res.damage >= me.resolve) score -= 40; // must block or lose
    }
  }
  return score;
}

// Every legal play, scored, strongest first.
export function rankPlays(state, side) {
  const before = evaluate(state, side);
  const moves = legalMoves(state, side);
  const ranked = [];
  for (const mv of moves) {
    const sim = cloneState(state);
    const res = playCard(sim, side, mv.uid, mv.laneIndex, { ignorePhase: true, noUndo: true });
    if (!res.ok) continue;
    const def = CARD_BY_ID[res.card.defId];
    const after = evaluate(sim, side);
    ranked.push({
      uid: mv.uid,
      laneIndex: mv.laneIndex,
      score: after,
      gain: after - before,
      cardName: def.name,
      suit: def.suit,
      cost: def.cost,
    });
  }
  ranked.sort((a, b) => b.score - a.score || a.laneIndex - b.laneIndex || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  return ranked;
}

export function chooseBestPlay(state, side) {
  const ranked = rankPlays(state, side);
  return ranked.length > 0 ? ranked[0] : null;
}

// Greedy strongest legal sequence for the rival over a cloned state.
// policy 'basic' is only used as a deterministic fallback for demo setups.
export function planRivalTurn(state, opts = {}) {
  const work = cloneState(state);
  work.phase = 'rival';
  work.undos = [];
  const plan = [];
  let guard = 0;
  while (guard++ < 14) {
    const ranked = rankPlays(work, 'rival');
    if (ranked.length === 0) break;
    let choice = ranked[0];
    if (opts.policy === 'basic') {
      const byCost = ranked.slice().sort((a, b) => a.cost - b.cost || a.laneIndex - b.laneIndex);
      choice = byCost[0];
    }
    const res = playCard(work, 'rival', choice.uid, choice.laneIndex, { ignorePhase: true, noUndo: true });
    if (!res.ok) break;
    plan.push({ uid: choice.uid, laneIndex: choice.laneIndex });
  }
  return plan;
}

export function suggestPlay(state, side = 'player') {
  return chooseBestPlay(state, side);
}
