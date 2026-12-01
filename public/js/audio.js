(function (root) {
  let ctx = null;
  let enabled = false;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (enabled) ensureContext();
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.04) {
    if (!enabled) return;
    ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  function playChatPop(isWhisper) {
    if (isWhisper) {
      playTone(660, 0.09, 'triangle', 0.04);
      setTimeout(() => playTone(880, 0.12, 'triangle', 0.035), 70);
    } else {
      playTone(523.25, 0.08, 'sine', 0.035);
    }
  }

  function playShrineBell() {
    playTone(784, 0.4, 'sine', 0.05);
    setTimeout(() => playTone(1174, 0.45, 'sine', 0.035), 90);
  }

  function playVending() {
    playTone(440, 0.07, 'square', 0.025);
    setTimeout(() => playTone(587, 0.12, 'square', 0.025), 80);
  }

  root.GameAudio = {
    setEnabled,
    isEnabled: () => enabled,
    playChatPop,
    playShrineBell,
    playVending
  };
})(window);
