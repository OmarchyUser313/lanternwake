// LANTERNWAKE — application flow: input, turn pacing, resolution, demos.
// Normal play is driven entirely by real UI controls; window.__lanternwake
// exposes a small read/action surface for local captures.

import { CARD_BY_ID, RULES } from './cards.js';
import * as Engine from './engine.js';
import { planRivalTurn, rankPlays, suggestPlay } from './ai.js';
import { createAudio } from './audio.js';
import { render, resetAnimationMemory } from './render.js';

const audio = createAudio();
const params = new URLSearchParams(window.location.search);
let seedParam = params.get('seed');

let state = null;
let timers = [];
let demoMode = null;
let seedConsumed = false;

const ui = {
  screen: 'title',
  seedLabel: 'random',
  selectedUid: null,
  activeLane: null,
  hint: null,
  status: '',
  busy: false,
  muted: false,
  demo: null,
};

// ---------------------------------------------------------------- timers

function later(fn, ms) {
  const id = setTimeout(() => {
    timers = timers.filter((t) => t !== id);
    fn();
  }, ms);
  timers.push(id);
  return id;
}

function clearTimers() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

function update() {
  render(state, ui);
}

// ---------------------------------------------------------------- game flow

function randomSeed() {
  return String(Math.floor(Math.random() * 900000) + 100000);
}

function startGame(seed) {
  clearTimers();
  let chosen;
  if (seed !== undefined && seed !== null && seed !== '') chosen = String(seed);
  else if (seedParam !== null && seedParam !== '' && !seedConsumed) {
    chosen = String(seedParam);
    seedConsumed = true;
  } else chosen = randomSeed();
  state = Engine.createGame(chosen);
  state.aiPlan = planRivalTurn(state);
  ui.screen = 'game';
  ui.seedLabel = `#${state.seed}`;
  ui.selectedUid = null;
  ui.activeLane = null;
  ui.hint = null;
  ui.busy = false;
  ui.demo = null;
  ui.status = 'Round 1 — the tide wakes. Play cards into the lanes, then end your turn.';
  resetAnimationMemory();
  update();
  audio.sfx('round');
}

function goTitle() {
  clearTimers();
  closeRules();
  seedConsumed = false;
  ui.screen = 'title';
  ui.selectedUid = null;
  ui.activeLane = null;
  ui.hint = null;
  ui.busy = false;
  ui.status = '';
  ui.demo = null;
  update();
}

function tryPlay(uid, laneIndex) {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return false;
  const res = Engine.playCard(state, 'player', uid, laneIndex);
  if (!res.ok) {
    ui.status = res.reason;
    ui.activeLane = null;
    ui.selectedUid = state.player.hand.some((c) => c.uid === uid) ? uid : null;
    ui.hint = null;
    audio.sfx('click');
    update();
    return false;
  }
  ui.selectedUid = null;
  ui.activeLane = null;
  ui.hint = null;
  const left = state.player.energy;
  ui.status =
    `${res.def.name} joins ${state.lanes[laneIndex].name}. ` +
    (left > 0 ? `Energy left: ${left}.` : 'Energy spent — end the turn or undo (Z).');
  audio.sfx('play');
  update();
  return true;
}

function pickHandCard(uid) {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return;
  audio.unlock();
  const card = state.player.hand.find((c) => c.uid === uid);
  if (!card) return;
  if (ui.activeLane !== null) {
    tryPlay(uid, ui.activeLane);
    return;
  }
  if (ui.selectedUid === uid) {
    ui.selectedUid = null;
    ui.hint = null;
    ui.status = 'Selection cleared.';
    audio.sfx('click');
    update();
    return;
  }
  ui.selectedUid = uid;
  ui.hint = null;
  ui.status = 'Card chosen — pick a lane (click, or press Q / W / E).';
  audio.sfx('select');
  update();
}

function focusLane(laneIndex) {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return;
  audio.unlock();
  if (!Number.isInteger(laneIndex) || laneIndex < 0 || laneIndex >= state.lanes.length) return;
  if (ui.selectedUid) {
    tryPlay(ui.selectedUid, laneIndex);
    return;
  }
  if (ui.activeLane === laneIndex) {
    ui.activeLane = null;
    ui.status = 'Lane focus cleared.';
    audio.sfx('click');
  } else {
    ui.activeLane = laneIndex;
    ui.hint = null;
    ui.status = `${state.lanes[laneIndex].name} focused — now choose a card (click or press 1–7).`;
    audio.sfx('select');
  }
  update();
}

function doUndo() {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return;
  if (Engine.undoPlay(state)) {
    ui.selectedUid = null;
    ui.activeLane = null;
    ui.hint = null;
    ui.status = 'Last play undone.';
    audio.sfx('undo');
    update();
  }
}

function doHint() {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return;
  audio.unlock();
  if (state.player.hand.length === 0) {
    ui.status = 'Your hand is empty — end the turn (Space).';
    update();
    return;
  }
  const pick = suggestPlay(state, 'player');
  if (!pick) {
    ui.hint = null;
    ui.status = 'No legal play left — end the turn (Space) or undo (Z).';
    audio.sfx('click');
    update();
    return;
  }
  ui.hint = { uid: pick.uid, laneIndex: pick.laneIndex };
  ui.selectedUid = pick.uid;
  ui.activeLane = null;
  ui.status = `Hint: ${pick.cardName} into ${state.lanes[pick.laneIndex].name}. Click the lane or press ${['Q', 'W', 'E'][pick.laneIndex]}.`;
  audio.sfx('hint');
  update();
}

function doEndTurn() {
  if (!state || ui.screen !== 'game' || ui.busy || state.phase !== 'player') return;
  clearTimers();
  ui.selectedUid = null;
  ui.activeLane = null;
  ui.hint = null;
  const res = Engine.endPlayerTurn(state);
  if (!res.ok) return;
  // The rival committed to its plan at the start of the round. A demo state
  // that begins mid-round arrives without one, so fall back to planning now.
  if (!Array.isArray(state.aiPlan) || state.aiPlan.length === 0) {
    state.aiPlan = planRivalTurn(state);
  }
  ui.status = state.aiPlan.length > 0 ? 'The rival unfolds its plan…' : 'The rival holds steady. The lanes resolve…';
  audio.sfx('click');
  update();
  later(rivalStep, 640);
}

function rivalStep() {
  if (!state || state.phase !== 'rival') return;
  const next = state.aiPlan.shift();
  if (next) {
    const res = Engine.playCard(state, 'rival', next.uid, next.laneIndex);
    if (res.ok) {
      ui.status = `Rival plays ${res.def.name} into ${state.lanes[res.laneIndex].name}.`;
      audio.sfx('rival');
    }
    update();
    later(rivalStep, 560);
    return;
  }
  beginResolve();
}

function beginResolve() {
  if (!state || state.phase !== 'rival') return;
  const res = Engine.resolveRound(state);
  const dealt = res.damageDealt.player;
  const took = res.damageTaken.player;
  const wonLanes = res.lanes.filter((l) => l.winner === 'player').length;
  const lostLanes = res.lanes.filter((l) => l.winner === 'rival').length;
  let text;
  if (dealt > took) {
    text = `The tide favours you: ${wonLanes} lane${wonLanes === 1 ? '' : 's'} won, ${dealt} damage dealt${took ? `, ${took} taken` : ' and none taken'}.`;
  } else if (took > dealt) {
    text = `The rival takes the round: ${lostLanes} lane${lostLanes === 1 ? '' : 's'} lost, ${took} damage taken.`;
  } else if (dealt === 0) {
    text = 'No lane breaks — the tide stays level.';
  } else {
    text = `An even exchange: ${dealt} damage each way.`;
  }
  ui.status = text;
  audio.sfx(dealt > took ? 'laneWin' : took > dealt ? 'laneLose' : 'click');
  update();
  later(finishResolve, 1750);
}

function finishResolve() {
  if (!state || state.phase !== 'resolving') return;
  if (state.outcome) {
    Engine.advanceAfterResolve(state);
    showResult();
    return;
  }
  const wasTiebreakBound = state.round >= RULES.maxRounds;
  Engine.advanceAfterResolve(state);
  state.aiPlan = planRivalTurn(state);
  if (state.tiebreak && wasTiebreakBound) {
    ui.status = `Sudden death — tiebreak round ${state.round}. Level Resolve is settled by lane power.`;
  } else {
    ui.status = `Round ${state.round} — energy ${state.player.energy}. Draw two and play on.`;
  }
  audio.sfx('round');
  update();
}

function showResult() {
  clearTimers();
  ui.screen = 'result';
  ui.selectedUid = null;
  ui.activeLane = null;
  ui.hint = null;
  ui.busy = false;
  ui.status = '';
  audio.sfx(state && state.winner === 'player' ? 'victory' : 'defeat');
  update();
}

// ---------------------------------------------------------------- rules modal

function openRules() {
  const modal = document.getElementById('rules-modal');
  if (modal) modal.classList.remove('hidden');
  const closeBtn = document.getElementById('btn-rules-close');
  if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus();
}

function closeRules() {
  const modal = document.getElementById('rules-modal');
  if (modal) modal.classList.add('hidden');
}

function toggleSound() {
  ui.muted = audio.toggleMuted();
  audio.unlock();
  if (!ui.muted) audio.sfx('click');
  update();
}

// ---------------------------------------------------------------- demos

// Synchronously play a whole duel. opts.player: 'best' | 'pass'; opts.rival: 'best' | 'basic'.
function simulateGame(seed, opts = {}) {
  const game = Engine.createGame(seed);
  const playerPolicy = opts.player || 'best';
  const rivalOpts = opts.rival === 'basic' ? { policy: 'basic' } : {};
  let guard = 0;
  while (game.phase !== 'over' && guard++ < 60) {
    if (game.phase === 'player') {
      // Rival commits to its strongest legal sequence from the round-start board.
      const rivalPlan = planRivalTurn(game, rivalOpts);
      if (playerPolicy !== 'pass') {
        let inner = 0;
        while (inner++ < 14) {
          const pick = suggestPlay(game, 'player');
          if (!pick) break;
          const r = Engine.playCard(game, 'player', pick.uid, pick.laneIndex);
          if (!r.ok) break;
        }
      }
      Engine.endPlayerTurn(game);
      game.aiPlan = rivalPlan;
    }
    if (game.phase === 'rival') {
      const plan = game.aiPlan;
      for (const step of plan) {
        if (game.phase !== 'rival') break;
        Engine.playCard(game, 'rival', step.uid, step.laneIndex);
      }
      Engine.resolveRound(game);
      Engine.advanceAfterResolve(game);
    }
  }
  return game;
}

function buildResultDemo(mode, seedStart) {
  const wantPlayer = mode === 'win';
  const start = Number(seedStart) || 1;
  // First pass: honest best-vs-best (or player passing for the loss demo).
  for (let s = start; s < start + 800; s++) {
    const g = simulateGame(s, { player: mode === 'loss' ? 'pass' : 'best', rival: 'best' });
    if (g.winner === (wantPlayer ? 'player' : 'rival')) return g;
  }
  // Fallback: a real duel where the rival plays a simpler line.
  for (let s = start; s < start + 800; s++) {
    const g = simulateGame(s, { player: mode === 'loss' ? 'pass' : 'best', rival: 'basic' });
    if (g.winner === (wantPlayer ? 'player' : 'rival')) return g;
  }
  return simulateGame(start, { player: mode === 'loss' ? 'pass' : 'best', rival: 'best' });
}

// Places a few real cards on the demo board while keeping at least 1 energy
// and a healthy hand, preferring the requested lanes for visual spread.
function placeDemoCards(game, side, preferredLanes) {
  let placed = 0;
  for (const wanted of preferredLanes) {
    const budget = Math.max(0, game[side].energy - 1);
    const ranked = rankPlays(game, side).filter((p) => p.cost <= budget);
    if (ranked.length === 0) break;
    let pick = ranked.find((p) => p.laneIndex === wanted);
    if (!pick) pick = ranked[0];
    const res = Engine.playCard(game, side, pick.uid, pick.laneIndex, { ignorePhase: true });
    if (res.ok) placed++;
  }
  return placed;
}

function buildPlayDemo(seedStart) {
  const start = Number(seedStart) || 1;
  let best = null;
  let bestScore = -Infinity;
  for (let s = start; s < start + 400; s++) {
    const g = Engine.createGame(s);
    let guard = 0;
    while (g.phase !== 'over' && g.round < 4 && guard++ < 12) {
      const rivalPlan = planRivalTurn(g);
      let inner = 0;
      while (inner++ < 14) {
        const pick = suggestPlay(g, 'player');
        if (!pick) break;
        const r = Engine.playCard(g, 'player', pick.uid, pick.laneIndex);
        if (!r.ok) break;
      }
      Engine.endPlayerTurn(g);
      g.aiPlan = rivalPlan;
      for (const step of g.aiPlan) {
        if (g.phase !== 'rival') break;
        Engine.playCard(g, 'rival', step.uid, step.laneIndex);
      }
      Engine.resolveRound(g);
      Engine.advanceAfterResolve(g);
    }
    if (g.phase === 'over' || g.round < 4) continue;
    const handP = g.player.hand.length;
    const handR = g.rival.hand.length;
    const p1 = placeDemoCards(g, 'player', handP >= 5 ? [0, 1, 0] : [0, 1]);
    const r1 = placeDemoCards(g, 'rival', handR >= 5 ? [2, 1, 2] : [2, 1]);
    const board = g.lanes.reduce((n, l) => n + l.player.length + l.rival.length, 0);
    const allLanes = g.lanes.every((l) => l.player.length + l.rival.length > 0);
    const good =
      p1 >= 2 && r1 >= 2 && allLanes && g.phase === 'player' &&
      g.player.energy >= 1 && g.rival.energy >= 1 &&
      g.player.hand.length >= 2 && g.rival.hand.length >= 2;
    if (good) {
      const score = board * 10 + g.player.hand.length * 3 + g.rival.hand.length;
      if (score > bestScore) {
        bestScore = score;
        best = g;
      }
    }
  }
  return best;
}

function runDemo(mode, seed) {
  clearTimers();
  const hasSeed = seed !== undefined && seed !== null && seed !== '';
  const numericSeed = hasSeed ? Number(seed) : null;
  const startSeed = hasSeed ? (Number.isFinite(numericSeed) && numericSeed > 0 ? numericSeed : 1) : 1;
  const active = mode || 'title';
  demoMode = active;

  if (active === 'title') {
    state = null;
    ui.screen = 'title';
    ui.seedLabel = hasSeed ? `#${seed}` : seedParam !== null ? `#${seedParam}` : 'random';
    ui.selectedUid = null;
    ui.activeLane = null;
    ui.hint = null;
    ui.status = '';
    ui.busy = false;
    ui.demo = 'title';
    update();
    return true;
  }

  if (active === 'play') {
    const g = buildPlayDemo(startSeed);
    if (!g) {
      runDemo('title', seed);
      return false;
    }
    resetAnimationMemory();
    state = g;
    ui.screen = 'game';
    ui.seedLabel = `#${state.seed}`;
    ui.selectedUid = null;
    ui.activeLane = null;
    ui.hint = null;
    ui.busy = false;
    ui.demo = 'play';
    ui.status = 'Mid-round standoff — both sides hold Reef, Current and Abyss. Play on or end the turn.';
    update();
    return true;
  }

  if (active === 'win' || active === 'loss') {
    const g = buildResultDemo(active, startSeed);
    resetAnimationMemory();
    state = g;
    ui.screen = 'result';
    ui.seedLabel = `#${state.seed}`;
    ui.selectedUid = null;
    ui.activeLane = null;
    ui.hint = null;
    ui.busy = false;
    ui.demo = active;
    ui.status = '';
    update();
    return true;
  }

  return false;
}

// ---------------------------------------------------------------- helper API

function cardView(c) {
  const d = CARD_BY_ID[c.defId];
  return { uid: c.uid, id: d.id, name: d.name, suit: d.suit, cost: d.cost, power: d.power };
}

function snapshot() {
  if (!state) {
    return { screen: ui.screen, demo: ui.demo, seedLabel: ui.seedLabel, status: ui.status, state: null };
  }
  const views = Engine.laneViews(state);
  return {
    screen: ui.screen,
    demo: ui.demo,
    seed: state.seed,
    round: state.round,
    maxRounds: RULES.maxRounds,
    tiebreak: state.tiebreak,
    phase: state.phase,
    winner: state.winner,
    outcome: state.outcome,
    status: ui.status,
    resolve: { player: state.player.resolve, rival: state.rival.resolve },
    energy: { player: state.player.energy, rival: state.rival.energy },
    maxEnergy: { player: state.player.maxEnergy, rival: state.rival.maxEnergy },
    hand: state.player.hand.map(cardView),
    rivalHandCount: state.rival.hand.length,
    lanes: views.map((v) => ({
      name: v.name,
      totals: v.totals,
      winner: v.winner,
      margin: v.margin,
      flare: v.flare,
      damage: v.damage,
      player: v.playerCards.map((c) => ({ ...cardView(c), effective: v.powers.player[c.uid].power })),
      rival: v.rivalCards.map((c) => ({ ...cardView(c), effective: v.powers.rival[c.uid].power })),
    })),
    selection: { card: ui.selectedUid, lane: ui.activeLane, hint: ui.hint },
    stats: state.stats,
    undoDepth: state.undos.length,
    muted: ui.muted,
    rulesOpen: !document.getElementById('rules-modal')?.classList.contains('hidden'),
  };
}

function doAction(name, args) {
  const list = Array.isArray(args) ? args : args === undefined ? [] : [args];
  switch (name) {
    case 'start':
      startGame(list[0]);
      return snapshot();
    case 'play': {
      let uid = list[0];
      let lane = list[1];
      if (uid && typeof uid === 'object') {
        lane = uid.laneIndex !== undefined ? uid.laneIndex : uid.lane;
        uid = uid.uid;
      }
      if (uid === undefined) uid = ui.selectedUid;
      if (lane === undefined) lane = ui.activeLane;
      tryPlay(uid, lane);
      return snapshot();
    }
    case 'select':
      pickHandCard(list[0]);
      return snapshot();
    case 'lane':
      focusLane(list[0]);
      return snapshot();
    case 'end':
    case 'endTurn':
      doEndTurn();
      return snapshot();
    case 'undo':
      doUndo();
      return snapshot();
    case 'hint':
      doHint();
      return snapshot();
    case 'title':
      goTitle();
      return snapshot();
    case 'rules':
      openRules();
      return snapshot();
    case 'closeRules':
      closeRules();
      return snapshot();
    case 'sound':
      toggleSound();
      return snapshot();
    default:
      return { error: `unknown action: ${String(name)}` };
  }
}

function exposeHelper() {
  window.__lanternwake = {
    getState: snapshot,
    start: (seed) => {
      startGame(seed);
      return snapshot();
    },
    demo: (mode, seed) => {
      const ok = runDemo(mode, seed);
      return { ok, state: snapshot() };
    },
    action: (name, ...args) => doAction(name, args),
  };
}

// ---------------------------------------------------------------- events

function wireEvents() {
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    audio.unlock();

    const handCard = target.closest('.hand-card');
    if (handCard) {
      pickHandCard(handCard.getAttribute('data-uid'));
      return;
    }

    const laneEl = target.closest('.lane');
    if (laneEl && ui.screen === 'game') {
      focusLane(Number(laneEl.getAttribute('data-lane')));
      return;
    }

    const id = target.closest('button')?.id || target.closest('[data-close]')?.getAttribute('data-close') || '';
    switch (id) {
      case 'btn-enter':
        startGame();
        break;
      case 'btn-again':
        startGame();
        break;
      case 'btn-title-rules':
      case 'btn-rules':
      case 'btn-result-rules':
        openRules();
        break;
      case 'btn-rules-close':
      case 'btn-rules-close-bottom':
      case 'rules':
        closeRules();
        break;
      case 'btn-hint':
        doHint();
        break;
      case 'btn-undo':
        doUndo();
        break;
      case 'btn-sound':
        toggleSound();
        break;
      case 'btn-title':
      case 'btn-result-title':
        goTitle();
        break;
      case 'btn-end':
        doEndTurn();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;
    const modal = document.getElementById('rules-modal');
    const rulesOpen = modal && !modal.classList.contains('hidden');

    if (key === 'Escape') {
      if (rulesOpen) closeRules();
      else if (ui.selectedUid || ui.activeLane !== null) {
        ui.selectedUid = null;
        ui.activeLane = null;
        ui.hint = null;
        ui.status = '';
        update();
      }
      return;
    }

    if (key === 'm' || key === 'M') {
      event.preventDefault();
      toggleSound();
      return;
    }

    if (rulesOpen) return;

    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';

    if (ui.screen === 'title') {
      if ((key === 'Enter' || key === ' ') && !onButton) {
        event.preventDefault();
        startGame();
      }
      return;
    }

    if (ui.screen === 'result') {
      if ((key === 'Enter' || key === ' ') && !onButton) {
        event.preventDefault();
        startGame();
      }
      return;
    }

    if (ui.screen !== 'game') return;
    audio.unlock();

    if (key >= '1' && key <= '7') {
      event.preventDefault();
      const index = Number(key) - 1;
      const card = state && state.player.hand[index];
      if (card) pickHandCard(card.uid);
      return;
    }

    const laneKey = key.toLowerCase();
    if (laneKey === 'q' || laneKey === 'w' || laneKey === 'e') {
      event.preventDefault();
      const laneIndex = laneKey === 'q' ? 0 : laneKey === 'w' ? 1 : 2;
      focusLane(laneIndex);
      return;
    }

    if (laneKey === 'z') {
      event.preventDefault();
      doUndo();
      return;
    }
    if (laneKey === 'h') {
      event.preventDefault();
      doHint();
      return;
    }
    if (key === ' ' || key === 'Enter') {
      if (onButton) return; // let the focused button take the click
      event.preventDefault();
      doEndTurn();
    }
  });
}

// ---------------------------------------------------------------- boot

function boot() {
  wireEvents();
  exposeHelper();
  const demo = params.get('demo');
  if (demo) {
    runDemo(demo, seedParam);
  } else {
    ui.seedLabel = seedParam !== null ? `#${seedParam}` : 'random';
    ui.screen = 'title';
    update();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
