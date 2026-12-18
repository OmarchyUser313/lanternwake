// LANTERNWAKE — DOM rendering and inline SVG art.
// Renders the whole table from state + ui each call; tracks seen card uids
// so newly dealt or newly played cards get their entry animation once.

import { CARD_BY_ID, RULES, SUITS, SUIT_ORDER, LANES } from './cards.js';
import { laneViews } from './engine.js';

const seenHand = new Set();
const seenBoard = new Set();

export function resetAnimationMemory() {
  seenHand.clear();
  seenBoard.clear();
}

const SUIT_CHIP = {
  shell: 'Bulwark · +2 with ally',
  coral: 'Flare · +1 dmg on win',
  kelp: 'Bloom · allies +1',
  squall: 'Gust · foes −1',
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------- inline SVG

export function suitIcon(suit) {
  if (suit === 'shell') {
    return '<svg class="suit-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21C5 18 3 9 12 3c9 6 7 15 0 18Z" fill="currentColor"/><path d="M12 21V5M12 21 7 7M12 21l5-14M12 21 4 11M12 21l8-10" stroke="rgba(4,18,27,.45)" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>';
  }
  if (suit === 'coral') {
    return '<svg class="suit-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 22V10M12 15 7 11M12 13l5-5M7 11V6M7 11 4 8M17 8V4M17 8l3-2M12 10V5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (suit === 'kelp') {
    return '<svg class="suit-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 22c-2.2-4 2.2-6 0-10s2.2-6 0-9" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 18.5c-3.2 0-5.2-1.8-6.4-4 3.2 0 5.2 1.2 6.4 4ZM12 14c3.2 0 5.2-1.8 6.4-4-3.2 0-5.2 1.2-6.4 4ZM12 9.5c-2.8 0-4.4-1.5-5.4-3.6 2.8 0 4.4 1.1 5.4 3.6Z" fill="currentColor"/></svg>';
  }
  return '<svg class="suit-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.5 2 5 13.2h5.2L9.2 22 19 10.4h-5.4L15 2h-1.5Z" fill="currentColor"/></svg>';
}

function laneGlyph(key) {
  if (key === 'reef') {
    return '<svg class="lane-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 14c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>';
  }
  if (key === 'current') {
    return '<svg class="lane-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 8h13a3 3 0 1 0-3-3M3 13h17a3 3 0 1 1-3 3M3 18h8" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>';
  }
  return '<svg class="lane-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.5" fill="none" opacity=".45"/><circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="1.7" fill="none" opacity=".75"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg>';
}

// ---------------------------------------------------------------- pieces

function defTitle(def) {
  const suit = SUITS[def.suit];
  return `${def.name} · cost ${def.cost}, power ${def.power} · ${suit.name} — ${suit.ability}: ${suit.rule}`;
}

function handCardHTML(card, index, state, ui) {
  const def = CARD_BY_ID[card.defId];
  const suit = SUITS[def.suit];
  const isNew = !seenHand.has(card.uid);
  seenHand.add(card.uid);
  const selected = ui.selectedUid === card.uid;
  const hinted = ui.hint && ui.hint.uid === card.uid;
  const playable = state.phase === 'player' && !ui.busy && def.cost <= state.player.energy;
  const cls = ['card', 'hand-card', `suit-${def.suit}`];
  if (isNew) cls.push('deal-in');
  if (selected) cls.push('selected');
  if (hinted) cls.push('hinted');
  if (!playable) cls.push('cant-afford');
  if (state.phase !== 'player') cls.push('locked');
  return (
    `<button type="button" class="${cls.join(' ')}" data-uid="${card.uid}" data-index="${index}" style="--i:${index}" ` +
    `title="${escapeHtml(defTitle(def))}" aria-pressed="${selected}" ` +
    `aria-label="${escapeHtml(`${def.name}, cost ${def.cost}, power ${def.power}, ${suit.name}. ${suit.rule}`)}">` +
    `<span class="card-cost" aria-hidden="true">${def.cost}</span>` +
    `<span class="card-suit" aria-hidden="true">${suitIcon(def.suit)}</span>` +
    `<span class="card-power-big" aria-hidden="true">${def.power}</span>` +
    `<span class="card-name">${escapeHtml(def.name)}</span>` +
    `<span class="card-meta"><span class="card-suitname">${suit.name}</span><span class="card-chip">${escapeHtml(SUIT_CHIP[def.suit])}</span></span>` +
    `<span class="card-key" aria-hidden="true">${index + 1}</span>` +
    `</button>`
  );
}

function boardCardHTML(card, side, view, isNew) {
  const def = CARD_BY_ID[card.defId];
  const suit = SUITS[def.suit];
  const detail = view.powers[side][card.uid];
  const eff = detail ? detail.power : def.power;
  const mod = eff - def.power;
  const cls = ['card', 'board-card', `suit-${def.suit}`, side === 'player' ? 'own-card' : 'enemy-card'];
  if (isNew) cls.push('pop');
  const sub = mod === 0 ? suit.name : `${suit.name} · ${def.power}${mod > 0 ? '+' : ''}${mod}`;
  return (
    `<div class="${cls.join(' ')}" data-uid="${card.uid}" title="${escapeHtml(defTitle(def))}">` +
    `<span class="bc-suit" aria-hidden="true">${suitIcon(def.suit)}</span>` +
    `<span class="bc-power ${mod > 0 ? 'boosted' : mod < 0 ? 'reduced' : ''}">${eff}</span>` +
    `<span class="bc-name">${escapeHtml(def.name)}</span>` +
    `<span class="bc-sub">${escapeHtml(sub)}</span>` +
    `</div>`
  );
}

function laneHTML(view, index, state, ui) {
  const resolving = state.phase === 'resolving' && state.lastResolve;
  const laneRes = resolving ? state.lastResolve.lanes[index] : null;
  const totals = laneRes ? laneRes.totals : view.totals;
  const winner = resolving ? laneRes.winner : view.winner;
  const cls = ['lane', `lane-${view.key}`];
  if (winner === 'player') cls.push('lead-player');
  if (winner === 'rival') cls.push('lead-rival');
  if (resolving) cls.push('resolved');
  if (ui.activeLane === index) cls.push('lane-focused');
  if (ui.hint && ui.hint.laneIndex === index) cls.push('lane-hinted');

  const rivalCards = view.rivalCards
    .map((c) => {
      const isNew = !seenBoard.has(c.uid);
      seenBoard.add(c.uid);
      return boardCardHTML(c, 'rival', view, isNew);
    })
    .join('');
  const playerCards = view.playerCards
    .map((c) => {
      const isNew = !seenBoard.has(c.uid);
      seenBoard.add(c.uid);
      return boardCardHTML(c, 'player', view, isNew);
    })
    .join('');

  let foot;
  let dmgChip = '';
  if (resolving) {
    if (laneRes.winner === 'player') foot = `<span class="foot-win">You take ${view.name} · −${laneRes.damage} Resolve</span>`;
    else if (laneRes.winner === 'rival') foot = `<span class="foot-loss">Rival takes ${view.name} · −${laneRes.damage} Resolve</span>`;
    else foot = `<span class="foot-level">Held level · no damage</span>`;
  } else if (totals.player === totals.rival) {
    foot = '<span class="foot-level">Level tide</span>';
  } else if (totals.player > totals.rival) {
    foot = `<span class="foot-lead">You lead +${totals.player - totals.rival}</span>`;
  } else {
    foot = `<span class="foot-trail">Rival leads +${totals.rival - totals.player}</span>`;
  }
  if (!resolving && view.winner) {
    dmgChip = `<span class="dmg-chip">win = ${view.damage} dmg</span>`;
  } else if (resolving) {
    dmgChip = `<span class="dmg-chip resolved-chip">${laneRes.damage > 0 ? `${laneRes.damage} dmg` : '0 dmg'}</span>`;
  }

  const meta = LANES[index];
  return (
    `<section class="${cls.join(' ')}" data-lane="${index}" aria-label="${view.name} lane">` +
    `<header class="lane-head">` +
    `<span class="lane-title">${laneGlyph(view.key)}<span class="lane-name">${view.name}</span></span>` +
    `<span class="lane-total" aria-label="Your power ${totals.player}, rival power ${totals.rival}">` +
    `<b class="tot-p ${totals.player > totals.rival ? 'ahead' : ''}">${totals.player}</b><span class="tot-sep">:</span><b class="tot-r ${totals.rival > totals.player ? 'ahead' : ''}">${totals.rival}</b>` +
    `</span>` +
    `</header>` +
    `<div class="lane-sub">${escapeHtml(meta.tagline)} · ${dmgChip}</div>` +
    `<div class="lane-row rival-row" data-lane="${index}" data-side="rival">${rivalCards || '<span class="lane-empty">Rival’s water</span>'}</div>` +
    `<div class="lane-row player-row" data-lane="${index}" data-side="player">${playerCards || '<span class="lane-empty">Your cards land here</span>'}</div>` +
    `<footer class="lane-foot">${foot}</footer>` +
    `</section>`
  );
}

function pipsHTML(energy, maxEnergy) {
  let out = '';
  for (let i = 0; i < maxEnergy; i++) {
    out += `<span class="pip ${i < energy ? 'lit' : 'spent'}"></span>`;
  }
  for (let i = maxEnergy; i < RULES.energyCap; i++) {
    out += '<span class="pip locked"></span>';
  }
  return out;
}

function resolveWidth(value) {
  const pct = Math.max(0, Math.min(100, (value / RULES.startResolve) * 100));
  return `${pct}%`;
}

function resultHTML(state) {
  const won = state.winner === 'player';
  const stats = state.stats.player;
  const reason = state.outcome ? state.outcome.reason : '';
  const title = won ? 'Victory' : 'Defeat';
  const kicker = won ? 'The lantern holds the harbor' : 'The tide slips away';
  return (
    `<div class="result-panel ${won ? 'victory' : 'defeat'}" role="dialog" aria-modal="true" aria-label="${title}">` +
    `<p class="result-kicker">${kicker}</p>` +
    `<h1 class="result-title">${title}</h1>` +
    `<p class="result-reason">${escapeHtml(reason)}</p>` +
    `<div class="result-stats">` +
    `<div class="stat"><span class="stat-num">${state.round}</span><span class="stat-label">Rounds</span></div>` +
    `<div class="stat"><span class="stat-num">${stats.lanesWon}</span><span class="stat-label">Lanes won</span></div>` +
    `<div class="stat"><span class="stat-num">${stats.damageDealt}</span><span class="stat-label">Damage dealt</span></div>` +
    `<div class="stat"><span class="stat-num">${stats.cardsPlayed}</span><span class="stat-label">Cards played</span></div>` +
    `<div class="stat"><span class="stat-num">${state.player.resolve}</span><span class="stat-label">Your Resolve</span></div>` +
    `<div class="stat"><span class="stat-num">${state.rival.resolve}</span><span class="stat-label">Rival Resolve</span></div>` +
    `</div>` +
    `<div class="result-actions">` +
    `<button type="button" class="btn-primary" id="btn-again">Play again</button>` +
    `<button type="button" class="btn-ghost" id="btn-result-title">Title</button>` +
    `<button type="button" class="btn-ghost" id="btn-result-rules">Rules</button>` +
    `</div>` +
    `<p class="result-seed">Seed ${escapeHtml(state.seed)}</p>` +
    `</div>`
  );
}

// ---------------------------------------------------------------- main render

export function render(state, ui) {
  const titleEl = document.getElementById('screen-title');
  const gameEl = document.getElementById('screen-game');
  const resultEl = document.getElementById('screen-result');
  if (!titleEl || !gameEl || !resultEl) return;

  titleEl.classList.toggle('hidden', ui.screen !== 'title');
  gameEl.classList.toggle('hidden', ui.screen !== 'game');
  resultEl.classList.toggle('hidden', ui.screen !== 'result');

  const seedLabel = document.getElementById('title-seed');
  if (seedLabel) seedLabel.textContent = ui.seedLabel || 'random';

  if (ui.screen === 'result' && state) {
    resultEl.innerHTML = resultHTML(state);
    return;
  }
  resultEl.innerHTML = '';
  if (!state) return;

  // HUD
  const roundEl = document.getElementById('hud-round');
  if (roundEl) {
    if (state.tiebreak) roundEl.innerHTML = `Tiebreak ${state.round} <small>sudden death</small>`;
    else if (state.round > RULES.maxRounds) roundEl.innerHTML = `Round ${state.round} <small>tiebreak</small>`;
    else roundEl.innerHTML = `Round ${state.round} <small>of ${RULES.maxRounds}</small>`;
  }

  // Rival bar
  const rivalPips = document.getElementById('rival-energy');
  if (rivalPips) rivalPips.innerHTML = pipsHTML(state.rival.energy, state.rival.maxEnergy);
  const rivalEL = document.getElementById('rival-energy-label');
  if (rivalEL) rivalEL.textContent = `Energy ${state.rival.energy}/${state.rival.maxEnergy}`;
  const rivalFill = document.getElementById('rival-resolve-fill');
  if (rivalFill) {
    rivalFill.style.width = resolveWidth(state.rival.resolve);
    rivalFill.classList.toggle('low', state.rival.resolve <= 3);
  }
  const rivalNum = document.getElementById('rival-resolve-num');
  if (rivalNum) rivalNum.textContent = String(state.rival.resolve);
  const rivalHand = document.getElementById('rival-hand');
  if (rivalHand) {
    let backs = '';
    for (let i = 0; i < state.rival.hand.length; i++) backs += '<span class="card-back" aria-hidden="true"></span>';
    rivalHand.innerHTML = backs;
    rivalHand.setAttribute('aria-label', `Rival holds ${state.rival.hand.length} cards`);
  }

  // Player bar
  const playerPips = document.getElementById('player-energy');
  if (playerPips) playerPips.innerHTML = pipsHTML(state.player.energy, state.player.maxEnergy);
  const playerEL = document.getElementById('player-energy-label');
  if (playerEL) playerEL.textContent = `Energy ${state.player.energy}/${state.player.maxEnergy}`;
  const playerFill = document.getElementById('player-resolve-fill');
  if (playerFill) {
    playerFill.style.width = resolveWidth(state.player.resolve);
    playerFill.classList.toggle('low', state.player.resolve <= 3);
  }
  const playerNum = document.getElementById('player-resolve-num');
  if (playerNum) playerNum.textContent = String(state.player.resolve);

  // Lanes
  const lanesEl = document.getElementById('lanes');
  if (lanesEl) {
    const views = laneViews(state);
    lanesEl.innerHTML = views.map((v, i) => laneHTML(v, i, state, ui)).join('');
  }

  // Status
  const statusEl = document.getElementById('status');
  if (statusEl) {
    let text = ui.status || '';
    if (!text) {
      if (state.phase === 'player') text = 'Your turn — play cards or end the turn.';
      else if (state.phase === 'rival') text = 'The rival is weighing a reply…';
      else if (state.phase === 'resolving') text = 'The tide resolves…';
      else text = '';
    }
    statusEl.textContent = text;
  }

  // Hand
  const handEl = document.getElementById('hand');
  if (handEl) {
    handEl.innerHTML = state.player.hand.map((c, i) => handCardHTML(c, i, state, ui)).join('');
  } else {
    // keep seen memory from growing if hand is not mounted
  }

  // Buttons
  const btnEnd = document.getElementById('btn-end');
  if (btnEnd) btnEnd.disabled = !(state.phase === 'player' && !ui.busy);
  const btnUndo = document.getElementById('btn-undo');
  if (btnUndo) btnUndo.disabled = !(state.phase === 'player' && !ui.busy && state.undos.length > 0);
  const btnHint = document.getElementById('btn-hint');
  if (btnHint) btnHint.disabled = !(state.phase === 'player' && !ui.busy);
  const btnSound = document.getElementById('btn-sound');
  if (btnSound) {
    btnSound.textContent = ui.muted ? 'Sound off' : 'Sound on';
    btnSound.setAttribute('aria-pressed', String(!ui.muted));
  }
  const hintLine = document.getElementById('player-bar-hint');
  if (hintLine) {
    if (state.phase === 'player') {
      hintLine.textContent = ui.selectedUid ? 'Now choose a lane — click or press Q / W / E' : 'Click a card, then a lane · Keys 1–7, Q/W/E';
    } else if (state.phase === 'rival') {
      hintLine.textContent = 'Rival’s move';
    } else {
      hintLine.textContent = 'Resolving the lanes';
    }
  }
}
