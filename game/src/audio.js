// LANTERNWAKE — synthesized sound effects (Web Audio, no files).
// Nothing is created until a user gesture arms the audio; all failures are swallowed.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let armed = false;

  function unlock() {
    armed = true;
    ensure();
  }

  function ensure() {
    if (muted || !armed) return null;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.2;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  }

  function tone(freq, start, dur, type, vol, freqEnd) {
    const c = ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + start;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol == null ? 0.6 : vol), t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      // Audio is optional; ignore any failure.
    }
  }

  const SFX = {
    select() {
      tone(560, 0, 0.06, 'triangle', 0.45, 700);
    },
    click() {
      tone(720, 0, 0.045, 'square', 0.18, 620);
    },
    play() {
      tone(330, 0, 0.14, 'sine', 0.6, 520);
      tone(660, 0.05, 0.12, 'triangle', 0.3, 880);
    },
    rival() {
      tone(240, 0, 0.16, 'sawtooth', 0.28, 170);
      tone(150, 0.04, 0.14, 'sine', 0.4, 120);
    },
    hint() {
      tone(880, 0, 0.08, 'sine', 0.35, 990);
      tone(1175, 0.09, 0.1, 'sine', 0.3, 1320);
    },
    undo() {
      tone(480, 0, 0.1, 'triangle', 0.4, 340);
    },
    laneWin() {
      tone(523, 0, 0.12, 'triangle', 0.45);
      tone(659, 0.08, 0.12, 'triangle', 0.45);
      tone(784, 0.16, 0.2, 'triangle', 0.5);
    },
    laneLose() {
      tone(330, 0, 0.16, 'sawtooth', 0.26, 220);
      tone(196, 0.1, 0.22, 'sine', 0.4, 150);
    },
    round() {
      tone(392, 0, 0.1, 'sine', 0.35);
      tone(523, 0.09, 0.14, 'sine', 0.35);
    },
    victory() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, i * 0.11, 0.26, 'triangle', 0.5));
      tone(1568, 0.46, 0.4, 'sine', 0.35);
    },
    defeat() {
      const notes = [392, 330, 262, 196];
      notes.forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.45));
    },
  };

  return {
    unlock,
    sfx(name) {
      if (muted) return;
      if (!armed) return;
      const fn = SFX[name];
      if (fn) fn();
    },
    setMuted(value) {
      muted = !!value;
    },
    toggleMuted() {
      muted = !muted;
      if (!muted) {
        armed = true;
        ensure();
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
