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

  let ambientTimer = null;
  let ambientBuildingId = null;
  let ambientFloor = 0;

  function stopStoreAmbience() {
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (enabled) {
      ensureContext();
      if (ambientBuildingId === 'dept_bldg') startAmbientLoop();
    } else {
      stopStoreAmbience();
    }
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

  function playBasketAdd() {
    playTone(587.33, 0.07, 'triangle', 0.032);
    setTimeout(() => playTone(783.99, 0.1, 'triangle', 0.035), 60);
  }

  function playStoreChime() {
    playTone(523.25, 0.09, 'sine', 0.028);
    setTimeout(() => playTone(659.25, 0.1, 'sine', 0.028), 90);
    setTimeout(() => playTone(783.99, 0.16, 'sine', 0.03), 185);
  }

  function playCashRegister() {
    playTone(1046.5, 0.07, 'triangle', 0.04);
    setTimeout(() => playTone(1318.51, 0.09, 'triangle', 0.042), 75);
    setTimeout(() => playTone(1567.98, 0.22, 'sine', 0.045), 160);
  }

  function startAmbientLoop() {
    stopStoreAmbience();
    const notesRetail = [523.25, 587.33, 659.25, 783.99, 880];
    const notesRoof = [440, 523.25, 587.33, 659.25, 783.99];
    let step = 0;
    ambientTimer = setInterval(() => {
      if (!enabled || ambientBuildingId !== 'dept_bldg') {
        stopStoreAmbience();
        return;
      }
      const scale = ambientFloor === 4 ? notesRoof : notesRetail;
      const baseFreq = scale[(step * 2 + ambientFloor) % scale.length];
      playTone(baseFreq, 0.34, 'sine', 0.009);
      step += 1;
    }, 3400);
  }

  function syncStoreAmbience(buildingId, floorIdx) {
    const nextB = buildingId === 'dept_bldg' ? 'dept_bldg' : null;
    const nextF = Number(floorIdx || 0);
    if (nextB === ambientBuildingId && nextF === ambientFloor) return;
    ambientBuildingId = nextB;
    ambientFloor = nextF;
    if (ambientBuildingId === 'dept_bldg' && enabled) {
      startAmbientLoop();
    } else {
      stopStoreAmbience();
    }
  }

  root.GameAudio = {
    setEnabled,
    isEnabled: () => enabled,
    playChatPop,
    playShrineBell,
    playVending,
    playBasketAdd,
    playStoreChime,
    playCashRegister,
    syncStoreAmbience
  };
})(window);
