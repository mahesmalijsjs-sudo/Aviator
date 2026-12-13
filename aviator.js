const AUDIO_FILENAMES = {
  backgroundMusic: 'background-music.mp3',
  takeoffSound: 'plane-takeoff.mp3',
  crashSound: 'crash-sound.mp3'
};

let soundEnabled = true;
let musicEnabled = true;

let bgMusicAudioEl = null;
let takeoffAudioEl = null;
let customCrashAudioEl = null;
let pendingBgRetryAttached = false;

function createAudioTrack(src, shouldLoop, vol) {
  const el = new Audio(src);
  el.loop = shouldLoop;
  el.volume = vol;
  el.preload = 'auto';
  el.addEventListener('canplaythrough', () => {
    if (src === AUDIO_FILENAMES.backgroundMusic && musicEnabled && el.paused && isMainGameViewportVisible()) {
      el.play().catch(() => {});
    }
  }, { once: true });
  return el;
}

function initAudioElements() {
  try {
    if (!bgMusicAudioEl) {
      bgMusicAudioEl = createAudioTrack(AUDIO_FILENAMES.backgroundMusic, true, 0.5);
    }
    if (!takeoffAudioEl) {
      takeoffAudioEl = createAudioTrack(AUDIO_FILENAMES.takeoffSound, false, 1.0);
    }
    if (!customCrashAudioEl) {
      customCrashAudioEl = createAudioTrack(AUDIO_FILENAMES.crashSound, false, 1.0);
    }
  } catch {}
}

function attachAutoplayUnlockListeners() {
  if (pendingBgRetryAttached) return;
  pendingBgRetryAttached = true;

  const isGameShellActive = () => {
    const shell = document.getElementById('main-game-shell');
    return !!(shell && !shell.classList.contains('hidden'));
  };

  const unlockAndPlay = () => {
    if (!isGameShellActive()) return;
    initAudioElements();
    if (musicEnabled && bgMusicAudioEl && bgMusicAudioEl.paused) {
      bgMusicAudioEl.play().catch(() => {});
    }
  };

  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evtName => {
    window.addEventListener(evtName, unlockAndPlay, { passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAllGameAudio();
    } else if (musicEnabled && isGameShellActive()) {
      syncBackgroundMusicPlayback();
    }
  });
}

function playUploadedAudioFile(audioEl, shouldLoop = false) {
  initAudioElements();
  if (!audioEl) return;
  try {
    audioEl.loop = shouldLoop;
    if (!shouldLoop) audioEl.currentTime = 0;
    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  } catch {}
}

function stopUploadedAudioFile(audioEl) {
  if (!audioEl) return;
  try {
    audioEl.pause();
    audioEl.currentTime = 0;
  } catch {}
}

function isMainGameViewportVisible() {
  const shell = document.getElementById('main-game-shell');
  return !!(shell && !shell.classList.contains('hidden'));
}

window.stopAllGameAudio = () => {
  stopUploadedAudioFile(bgMusicAudioEl);
  stopUploadedAudioFile(takeoffAudioEl);
  stopUploadedAudioFile(customCrashAudioEl);
};

function syncBackgroundMusicPlayback() {
  initAudioElements();
  attachAutoplayUnlockListeners();
  if (!musicEnabled || !isMainGameViewportVisible()) {
    stopUploadedAudioFile(bgMusicAudioEl);
    return;
  }
  playUploadedAudioFile(bgMusicAudioEl, true);
}

function playPlaneTakeoffSound() {
  if (!soundEnabled || !isMainGameViewportVisible()) return;
  playUploadedAudioFile(takeoffAudioEl, false);
}

let activeCrashAudioObj = null;

function playClassicAviatorCrashSound() {
  if (!soundEnabled || !isMainGameViewportVisible()) return;

  stopUploadedAudioFile(takeoffAudioEl);

  try {
    if (bgMusicAudioEl && !bgMusicAudioEl.paused && musicEnabled) {
      bgMusicAudioEl.volume = 0.15;
    }

    const crashEl = new Audio(AUDIO_FILENAMES.crashSound);
    crashEl.preload = 'auto';
    crashEl.muted = false;
    crashEl.volume = 1.0;
    crashEl.currentTime = 0;

    crashEl.addEventListener('ended', () => {
      if (bgMusicAudioEl && musicEnabled) {
        bgMusicAudioEl.volume = 0.5;
      }
    }, { once: true });

    const p = crashEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;
          if (!window._apexCrashAudioCtx) window._apexCrashAudioCtx = new AudioCtx();
          const ctxAudio = window._apexCrashAudioCtx;
          if (ctxAudio.state === 'suspended') ctxAudio.resume().catch(() => {});
          fetch(AUDIO_FILENAMES.crashSound)
            .then(r => r.arrayBuffer())
            .then(buf => ctxAudio.decodeAudioData(buf))
            .then(decoded => {
              const src = ctxAudio.createBufferSource();
              src.buffer = decoded;
              src.connect(ctxAudio.destination);
              src.start(0);
            })
            .catch(() => {});
        } catch {}
      });
    }
  } catch {}
}

window.openGameSettingsModal = () => {
  const modal = document.getElementById('game-settings-modal');
  const sChk = document.getElementById('setting-sound-toggle');
  const mChk = document.getElementById('setting-music-toggle');
  if (sChk) sChk.checked = !!soundEnabled;
  if (mChk) mChk.checked = !!musicEnabled;
  if (modal) modal.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
};

window.closeGameSettingsModal = () => {
  const modal = document.getElementById('game-settings-modal');
  if (modal) modal.classList.add('hidden');
};

window.toggleSoundSetting = (checked) => {
  soundEnabled = !!checked;
  if (!soundEnabled) {
    stopUploadedAudioFile(takeoffAudioEl);
    stopUploadedAudioFile(customCrashAudioEl);
  }
};

window.toggleMusicSetting = (checked) => {
  musicEnabled = !!checked;
  syncBackgroundMusicPlayback();
};

function unlockBrowserAudioWithPlayButton() {
  initAudioElements();
  if (musicEnabled && bgMusicAudioEl) {
    bgMusicAudioEl.loop = true;
    bgMusicAudioEl.currentTime = 0;
    const p = bgMusicAudioEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }
  if (soundEnabled) {
    if (!activeCrashAudioObj) {
      activeCrashAudioObj = new Audio(AUDIO_FILENAMES.crashSound);
      activeCrashAudioObj.preload = 'auto';
    }
    [takeoffAudioEl, customCrashAudioEl, activeCrashAudioObj].forEach(el => {
      if (!el) return;
      try {
        el.muted = true;
        const tp = el.play();
        if (tp && typeof tp.then === 'function') {
          tp.then(() => {
            el.pause();
            el.currentTime = 0;
            el.muted = false;
          }).catch(() => {
            el.muted = false;
          });
        } else {
          el.pause();
          el.currentTime = 0;
          el.muted = false;
        }
      } catch {
        el.muted = false;
      }
    });
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!window._apexCrashAudioCtx) window._apexCrashAudioCtx = new AudioCtx();
        if (window._apexCrashAudioCtx.state === 'suspended') {
          window._apexCrashAudioCtx.resume().catch(() => {});
        }
      }
    } catch {}
  }
}

window.handleSplashPlayClick = () => {
  hasPressedSplashPlay = true;
  unlockBrowserAudioWithPlayButton();
  const bar = document.getElementById('splash-bar');
  if (bar) bar.style.width = '100%';
  const splashEl = document.getElementById('app-splash-screen');
  if (splashEl) splashEl.classList.add('hidden');
  if (currentUser && currentUser.mobile) {
    enterMainGame(currentUser);
  } else {
    const authEl = document.getElementById('auth-screen');
    if (authEl) authEl.classList.remove('hidden');
    switchAuthTab('register');
  }
};

initAudioElements();
attachAutoplayUnlockListeners();

// =========================================================================
// AVIATOR OFFICIAL ENGINE - PERSISTENT LIVE ROUND STATE (FIREBASE + TIMESTAMP SYNC)
// =========================================================================

let currentUser = JSON.parse(localStorage.getItem('aviator_current_user') || 'null');

let gameState = {
  phase: 'WAITING', // 'WAITING' | 'FLYING' | 'CRASHED'
  balance: 0.00,
  remainingWager: 0.00,
  multiplier: 1.00,
  crashPoint: 7.23,
  adminForcedCrash: null,
  roundId: 0,
  waitStartTime: 0,
  flightStartTime: 0,
  crashTime: 0,
  recordedRoundIds: JSON.parse(localStorage.getItem('aviator_recorded_rounds') || '[]'),
  recentHistory: JSON.parse(localStorage.getItem('aviator_history') || 'null') || [
    7.53, 32.40, 6.18, 2.00, 8.13, 34.06, 5.63, 6.60, 7.72, 5.26, 31.37, 6.11
  ],
  myBetsHistory: [],
  leaderboardTab: 'all',
  upiId: 'Q405136300@ybl',
  totalRoundBets: 1657,
  remainingActiveBettors: 1657
};

// Timings defined in Global Period Engine below

const panels = {
  1: { amount: 10.00, state: 'IDLE', betPlaced: 0, autoCashout: false, autoMult: 2.00 },
  2: { amount: 10.00, state: 'IDLE', betPlaced: 0, autoCashout: false, autoMult: 2.00 }
};

// =========================================================================
// 1. APP OPENING SPLASH SCREEN & AUTH FLOW
// =========================================================================
let hasPressedSplashPlay = false;
let splashStutterTimer = null;

function runAppOpeningSplash() {
  if (splashStutterTimer) {
    clearTimeout(splashStutterTimer);
    splashStutterTimer = null;
  }

  const bar = document.getElementById('splash-bar');
  const playBtn = document.getElementById('splash-play-btn');
  const splashEl = document.getElementById('app-splash-screen');
  const authEl = document.getElementById('auth-screen');
  const mainEl = document.getElementById('main-game-shell');

  if (splashEl) splashEl.classList.remove('hidden');
  if (authEl) authEl.classList.add('hidden');
  if (mainEl) mainEl.classList.add('hidden');
  if (playBtn) playBtn.classList.add('hidden');
  if (bar) bar.style.width = '0%';

  // Staggered ~4s (4000ms) loading sequence with brief pauses ("atkun atkun")
  const keyframes = [
    { pct: 22, delay: 450 },
    { pct: 24, delay: 420 },  // slight stutter/pause
    { pct: 52, delay: 650 },
    { pct: 54, delay: 450 },  // slight stutter/pause
    { pct: 78, delay: 650 },
    { pct: 80, delay: 420 },  // slight stutter/pause
    { pct: 100, delay: 960 }  // reaches 100% right around 4000ms total
  ];

  let idx = 0;
  function stepKeyframe() {
    if (hasPressedSplashPlay) return;
    if (idx >= keyframes.length) {
      if (playBtn) playBtn.classList.remove('hidden');
      return;
    }
    const kf = keyframes[idx];
    idx++;
    splashStutterTimer = setTimeout(() => {
      if (hasPressedSplashPlay) return;
      if (bar) bar.style.width = kf.pct + '%';
      if (kf.pct >= 100 && playBtn) {
        playBtn.classList.remove('hidden');
        return;
      }
      stepKeyframe();
    }, kf.delay);
  }

  stepKeyframe();
}

window.switchAuthTab = (tab) => {
  const loginTab = document.getElementById('auth-tab-login');
  const regTab = document.getElementById('auth-tab-register');
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const subtitle = document.getElementById('auth-subtitle');

  if (tab === 'login') {
    loginTab.className = 'py-2 rounded-full bg-[#e51937] text-white transition';
    regTab.className = 'py-2 rounded-full text-zinc-400 transition';
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    if (subtitle) subtitle.textContent = 'Sign in to your account to continue';
  } else {
    regTab.className = 'py-2 rounded-full bg-[#e51937] text-white transition';
    loginTab.className = 'py-2 rounded-full text-zinc-400 transition';
    regForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    if (subtitle) subtitle.textContent = 'Create a new account to get started';
  }
};

window.handleRegister = (e) => {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const mobile = document.getElementById('reg-mobile').value.trim();
  const password = document.getElementById('reg-pass').value.trim();

  if (mobile.length !== 10 || isNaN(mobile)) {
    (window.apexShowAlert || alert)('Please enter a valid 10-digit mobile number');
    return;
  }

  const userProfile = {
    uid: 'USR' + mobile.slice(-6),
    name,
    mobile,
    password,
    balance: 0.00,
    remainingWager: 0.00,
    createdAt: Date.now()
  };

  const localUsers = JSON.parse(localStorage.getItem('aviator_registered_users') || '{}');
  if (localUsers[mobile]) {
    (window.apexShowAlert || alert)('Mobile number already registered! Please Login.');
    switchAuthTab('login');
    return;
  }

  localUsers[mobile] = userProfile;
  localStorage.setItem('aviator_registered_users', JSON.stringify(localUsers));

  if (isFirebaseConnected && db) {
    db.ref('aviator_users/' + mobile).set(userProfile);
  }

  localStorage.setItem('aviator_current_user', JSON.stringify(userProfile));
  currentUser = userProfile;
  enterMainGame(userProfile);
};

window.handleLogin = (e) => {
  e.preventDefault();
  const mobile = document.getElementById('login-mobile').value.trim();
  const password = document.getElementById('login-pass').value.trim();

  if (mobile.length !== 10) {
    (window.apexShowAlert || alert)('Enter a valid 10-digit mobile number');
    return;
  }

  if (isFirebaseConnected && db) {
    db.ref('aviator_users/' + mobile).once('value').then(snap => {
      if (snap.exists()) {
        const u = snap.val();
        if (u.password === password) {
          localStorage.setItem('aviator_current_user', JSON.stringify(u));
          currentUser = u;
          enterMainGame(u);
        } else {
          (window.apexShowAlert || alert)('Incorrect password!');
        }
      } else {
        checkLocalLogin(mobile, password);
      }
    }).catch(() => {
      checkLocalLogin(mobile, password);
    });
  } else {
    checkLocalLogin(mobile, password);
  }
};

function checkLocalLogin(mobile, password) {
  const localUsers = JSON.parse(localStorage.getItem('aviator_registered_users') || '{}');
  const u = localUsers[mobile];
  if (!u) {
    const regMob = document.getElementById('reg-mobile');
    if (regMob && mobile) regMob.value = mobile;
    switchAuthTab('register');
    return;
  }
  if (u.password !== password) {
    (window.apexShowAlert || alert)('Incorrect password!');
    return;
  }
  localStorage.setItem('aviator_current_user', JSON.stringify(u));
  currentUser = u;
  enterMainGame(u);
}

window.logoutUser = () => {
  localStorage.removeItem('aviator_current_user');
  location.reload();
};

function enterMainGame(user) {
  if (!hasPressedSplashPlay) {
    runAppOpeningSplash();
    return;
  }
  document.getElementById('app-splash-screen').classList.add('hidden');
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('main-game-shell').classList.remove('hidden');

  document.getElementById('header-player-name').textContent = user.name || user.mobile;
  gameState.balance = parseFloat(user.balance || 0);
  gameState.remainingWager = parseFloat(user.remainingWager || 0);
  gameState.myBetsHistory = JSON.parse(localStorage.getItem('aviator_bets_' + user.mobile) || '[]');

  updateBalanceAndWagerUI();
  resizeCanvas();
  renderMultiplierStrip();
  generateRoundBots();
  requestAnimationFrame(renderScene);

  if (musicEnabled) syncBackgroundMusicPlayback();
  // Boot Persistent Live Round Engine (Resumes ongoing flight or catches up missed rounds!)
  initPersistentLiveEngine();
}

// =========================================================================
// 2. BALANCE & WAGERING REQUIREMENT SYNC
// =========================================================================
function updateBalanceAndWagerUI() {
  document.getElementById('wallet-balance').textContent = gameState.balance.toFixed(2);
  const dashBalEl = document.getElementById('dash-wallet-balance');
  if (dashBalEl) dashBalEl.textContent = gameState.balance.toFixed(2);
  const availEl = document.getElementById('w-avail-bal');
  if (availEl) availEl.textContent = `₹${gameState.balance.toFixed(2)}`;

  const wagerTextEl = document.getElementById('wager-requirement-text');
  const wagerBoxEl = document.getElementById('wager-status-box');
  const rem = Math.max(0, Math.ceil(gameState.remainingWager));

  if (wagerTextEl) {
    if (rem > 0) {
      wagerTextEl.textContent = `you need to play ₹${rem}`;
      wagerBoxEl.className = 'bg-amber-500/15 border border-amber-500/40 rounded-xl px-3 py-2 text-center';
      wagerTextEl.className = 'text-xs font-extrabold text-amber-300';
    } else {
      wagerTextEl.textContent = `you need to play ₹0`;
      wagerBoxEl.className = 'bg-emerald-500/15 border border-emerald-500/30 rounded-xl px-3 py-2 text-center';
      wagerTextEl.className = 'text-xs font-extrabold text-emerald-400';
    }
  }

  if (currentUser) {
    currentUser.balance = gameState.balance;
    currentUser.remainingWager = gameState.remainingWager;
    localStorage.setItem('aviator_current_user', JSON.stringify(currentUser));

    const localUsers = JSON.parse(localStorage.getItem('aviator_registered_users') || '{}');
    if (localUsers[currentUser.mobile]) {
      localUsers[currentUser.mobile].balance = gameState.balance;
      localUsers[currentUser.mobile].remainingWager = gameState.remainingWager;
      localStorage.setItem('aviator_registered_users', JSON.stringify(localUsers));
    }
  }
}

function saveUserStateToDB() {
  updateBalanceAndWagerUI();
  if (isFirebaseConnected && db && currentUser) {
    db.ref('aviator_users/' + currentUser.mobile).update({
      balance: gameState.balance,
      remainingWager: gameState.remainingWager
    });
  }
}

// =========================================================================
// 3. DETERMINISTIC GLOBAL PERIOD ENGINE + INSTANT NEXT ROUND (NO LONG WAIT!)
// =========================================================================
let liveRoundData = null;
let serverTimeOffsetMs = 0;
let firebaseOverridesMap = {}; // { [sessionId]: { crashPoint, adminCustomized, forcedCrashTime } }
let activeBetsExistMap = {};   // { [sessionId]: true }
let instantCrashSignal = null; // { sessionId, crashPoint, forcedAt }

function getServerNow() {
  return Date.now() + serverTimeOffsetMs;
}

function seededRandom(seed) {
  let t = (seed + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function getFlightDurationMs(targetMult) {
  if (targetMult <= 1.00) return 250;
  return (Math.log(targetMult) / 0.145) * 1000;
}

function getBaseDeterministicCrash(roundIndex) {
  const roll = seededRandom(roundIndex * 9973 + 1337);
  const sub = seededRandom(roundIndex * 7919 + 4241);

  // Every 3rd round hits 1.25x - 1.95x; otherwise goes smoothly above 2.3x
  if (roundIndex % 3 === 0) {
    return parseFloat((1.25 + sub * 0.70).toFixed(2));
  }
  if (roll < 0.35) {
    return parseFloat((6.50 + sub * 11.50).toFixed(2));
  }
  return parseFloat((2.35 + sub * 4.15).toFixed(2));
}

function getCurrentUserBetExposure() {
  let maxExp = 0;
  [1, 2].forEach(id => {
    const p = panels[id];
    if (!p) return;
    if (p.state === 'ACTIVE' || p.state === 'QUEUED') {
      maxExp = Math.max(maxExp, parseFloat(p.betPlaced || p.amount || 0) || 0);
    }
  });
  return maxExp;
}

function getBetActiveDeterministicCrash(roundIndex) {
  const roll = seededRandom(roundIndex * 6151 + 9001);
  const sub = seededRandom(roundIndex * 8821 + 3137);

  // Occasional 1..2x round (every 3rd round), otherwise goes nicely higher
  if (roundIndex % 3 === 0) {
    return parseFloat((1.30 + sub * 0.65).toFixed(2));
  }
  if (roll < 0.30) {
    return parseFloat((6.00 + sub * 10.00).toFixed(2));
  }
  return parseFloat((2.40 + sub * 3.60).toFixed(2));
}

const GLOBAL_EPOCH_MS = 1797120000000;
const FAST_WAIT_MS = 4200;    // 4.2s loading screen
const FAST_BANNER_MS = 2200;  // 2.2s "FLEW AWAY!" banner -> next round starts right after!


let scheduledSessionsMap = JSON.parse(localStorage.getItem('aviator_scheduled_sessions') || '{}');

function getScheduledWindowForNow(nowMs) {
  const entries = Object.values(scheduledSessionsMap || {}).filter(s => s && s.flightStartTime && parseFloat(s.crashPoint) >= 1.01);
  for (const s of entries) {
    const fStart = Number(s.flightStartTime);
    const wStart = fStart - FAST_WAIT_MS;
    const crashMult = parseFloat(s.crashPoint);
    const flightMs = getFlightDurationMs(crashMult);
    const cTime = fStart + flightMs;
    const rEnd = cTime + FAST_BANNER_MS;

    if (nowMs >= wStart && nowMs < rEnd) {
      return {
        sessionId: s.sessionId || ('SCH_' + fStart),
        roundId: Math.floor(fStart / 1000),
        waitStartTime: Math.floor(wStart),
        flightStartTime: Math.floor(fStart),
        crashTime: Math.floor(cTime),
        crashPoint: crashMult,
        roundEndTime: Math.floor(rEnd),
        adminCustomized: true,
        totalBets: 1650
      };
    }
  }
  return null;
}

function getNextUpcomingScheduleAfter(nowMs) {
  const entries = Object.values(scheduledSessionsMap || {})
    .filter(s => s && s.flightStartTime && parseFloat(s.crashPoint) >= 1.01)
    .map(s => {
      const fStart = Number(s.flightStartTime);
      const wStart = fStart - FAST_WAIT_MS;
      const crashMult = parseFloat(s.crashPoint);
      const flightMs = getFlightDurationMs(crashMult);
      const cTime = fStart + flightMs;
      const rEnd = cTime + FAST_BANNER_MS;
      return { wStart, fStart, cTime, rEnd, sessionId: s.sessionId || ('SCH_' + fStart), crashPoint: crashMult };
    })
    .filter(item => item.rEnd > nowMs)
    .sort((a, b) => a.wStart - b.wStart);

  return entries.length > 0 ? entries[0] : null;
}

function computeGlobalRoundAtTime(nowMs) {
  const activeSched = getScheduledWindowForNow(nowMs);
  if (activeSched) {
    return {
      currentRound: activeSched,
      historyList: gameState.recentHistory || [7.53, 32.40, 6.18, 2.00]
    };
  }

  const nextSched = getNextUpcomingScheduleAfter(nowMs);
  const BLOCK_MS = 15 * 60 * 1000;
  const blockIndex = Math.floor((nowMs - GLOBAL_EPOCH_MS) / BLOCK_MS);
  const blockStartMs = GLOBAL_EPOCH_MS + blockIndex * BLOCK_MS;

  // If a scheduled session is coming up soon, anchor cursor so the previous round ends cleanly right at `nextSched.wStart`
  let cursorMs = blockStartMs;
  if (nextSched && nextSched.wStart > nowMs && (nextSched.wStart - nowMs) < 120000) {
    // Walk forward from current/anchor point up to nextSched.wStart
    let probe = nowMs;
    let lastEnd = nowMs;
    let guard = 0;
    while (guard < 50) {
      const idx = Math.floor((probe - GLOBAL_EPOCH_MS) / 5000) + guard;
      const mult = getBaseDeterministicCrash(idx);
      const dur = FAST_WAIT_MS + getFlightDurationMs(mult) + FAST_BANNER_MS;
      const candidateStart = nextSched.wStart - dur;
      if (candidateStart <= nowMs) {
        cursorMs = candidateStart;
        break;
      }
      lastEnd = candidateStart;
      cursorMs = lastEnd;
      guard++;
    }
  }

  let step = 0;
  const completedHistory = [];

  while (step < 500) {
    const roundIndex = blockIndex * 1000 + step;
    const sessionId = 'AVS_' + roundIndex;

    let crashMult = getBaseDeterministicCrash(roundIndex);
    let isAdminCustom = false;

    const localInstant = getLocalInstantCrash();
    const activeInstant = (instantCrashSignal && instantCrashSignal.sessionId === sessionId)
      ? instantCrashSignal
      : (localInstant && localInstant.sessionId === sessionId ? localInstant : null);

    const override = firebaseOverridesMap[sessionId] || getLocalSessionOverride(sessionId);

    if (activeInstant && activeInstant.crashPoint >= 1.00) {
      crashMult = parseFloat(activeInstant.crashPoint);
      isAdminCustom = true;
    } else if (override && override.crashPoint >= 1.01) {
      crashMult = parseFloat(override.crashPoint);
      isAdminCustom = true;
    } else if (activeBetsExistMap[sessionId] || hasLocalBetForSession(sessionId)) {
      crashMult = getBetActiveDeterministicCrash(roundIndex);
    }

    const flightMs = getFlightDurationMs(crashMult);
    const waitStart = cursorMs;
    const flightStart = waitStart + FAST_WAIT_MS;
    let crashTime = (activeInstant && activeInstant.forcedAt)
      ? Math.max(flightStart + 100, Math.min(flightStart + flightMs, activeInstant.forcedAt))
      : (flightStart + flightMs);
    let roundEnd = crashTime + FAST_BANNER_MS;

    // If a scheduled session starts before this round would normally end, cap this round cleanly right before `nextSched.wStart`
    if (nextSched && nowMs < nextSched.wStart && roundEnd > nextSched.wStart) {
      roundEnd = nextSched.wStart;
      crashTime = Math.max(flightStart + 100, roundEnd - FAST_BANNER_MS);
    }

    if (nowMs < roundEnd) {
      return {
        currentRound: {
          sessionId,
          roundId: roundIndex,
          waitStartTime: Math.floor(waitStart),
          flightStartTime: Math.floor(flightStart),
          crashTime: Math.floor(crashTime),
          crashPoint: crashMult,
          adminCustomized: isAdminCustom,
          totalBets: 1500 + Math.floor(seededRandom(roundIndex) * 400)
        },
        historyList: completedHistory.slice(0, 20)
      };
    }

    completedHistory.unshift(crashMult);
    cursorMs = roundEnd;
    step++;
  }

  return {
    currentRound: {
      sessionId: 'AVS_' + Math.floor(nowMs / 10000),
      roundId: Math.floor(nowMs / 10000),
      waitStartTime: nowMs,
      flightStartTime: nowMs + FAST_WAIT_MS,
      crashTime: nowMs + FAST_WAIT_MS + 8000,
      crashPoint: 6.50,
      adminCustomized: false,
      totalBets: 1640
    },
    historyList: [7.53, 32.40, 6.18, 2.00, 8.13, 34.06, 5.63, 6.60]
  };
}


const VIP_ADMIN_MOBILE = '7066223055';

function isVipAdminUser() {
  return !!(currentUser && String(currentUser.mobile || '').trim() === VIP_ADMIN_MOBILE);
}

function lockVipAutoCashoutRound(sessionId, targetAutoMult) {
  const cleanMult = Math.max(1.05, parseFloat(targetAutoMult) || 2.00);
  // Guarantee plane flies past `cleanMult` so auto-cashout always executes cleanly
  const guaranteedCrash = parseFloat((cleanMult + 0.50).toFixed(2));
  const payload = {
    crashPoint: guaranteedCrash,
    vipAutoTarget: cleanMult,
    adminCustomized: true,
    vipProtected: true,
    updatedAt: getServerNow()
  };

  if (sessionId) {
    firebaseOverridesMap[sessionId] = payload;
    const map = JSON.parse(localStorage.getItem('aviator_session_overrides') || '{}');
    map[sessionId] = payload;
    localStorage.setItem('aviator_session_overrides', JSON.stringify(map));

    if (isFirebaseConnected && db) {
      db.ref('aviator_overrides/' + sessionId).set(payload).catch(() => {});
    }
  }
  return guaranteedCrash;
}

function getLocalSessionOverride(sessionId) {
  try {
    const map = JSON.parse(localStorage.getItem('aviator_session_overrides') || '{}');
    return map[sessionId] || null;
  } catch {
    return null;
  }
}

function getLocalInstantCrash() {
  try {
    return JSON.parse(localStorage.getItem('aviator_instant_crash') || 'null');
  } catch {
    return null;
  }
}

function hasLocalBetForSession(sessionId) {
  try {
    const map = JSON.parse(localStorage.getItem('aviator_session_bets_flag') || '{}');
    return !!map[sessionId];
  } catch {
    return false;
  }
}

function markSessionHasUserBet(sessionId) {
  if (!sessionId) return;
  activeBetsExistMap[sessionId] = true;
  const map = JSON.parse(localStorage.getItem('aviator_session_bets_flag') || '{}');
  map[sessionId] = true;
  localStorage.setItem('aviator_session_bets_flag', JSON.stringify(map));

  if (isFirebaseConnected && db) {
    db.ref('aviator_session_bets/' + sessionId).set(true);
  }
}

// Publish active session snapshot to Firebase so Admin Panel always sees the live sessionId
let lastPublishedSnapshotKey = '';
function syncRoundSnapshotToFirebase(roundObj) {
  if (!isFirebaseConnected || !db || !roundObj) return;
  const snapKey = `${roundObj.sessionId}_${roundObj.crashPoint}_${roundObj.adminCustomized}`;
  if (snapKey === lastPublishedSnapshotKey) return;
  lastPublishedSnapshotKey = snapKey;

  db.ref('aviator_live_round').set(roundObj);
  db.ref('aviator_sessions/' + roundObj.sessionId).set(roundObj);
}

function initPersistentLiveEngine() {
  if (isFirebaseConnected && db && currentUser) {
    // 1. Sync Firebase Server Clock Offset so every phone has identical millisecond time
    db.ref('.info/serverTimeOffset').on('value', snap => {
      serverTimeOffsetMs = snap.val() || 0;
    });

    // 2. Listen User Balance & Wager
    db.ref('aviator_users/' + currentUser.mobile).on('value', snap => {
      if (snap.exists()) {
        const data = snap.val();
        if (data.balance !== undefined) gameState.balance = parseFloat(data.balance);
        if (data.remainingWager !== undefined) gameState.remainingWager = parseFloat(data.remainingWager);
        updateBalanceAndWagerUI();
      }
    });

    // 3. Listen All Admin Session Overrides in Real Time
    db.ref('aviator_overrides').on('value', snap => {
      firebaseOverridesMap = snap.exists() ? snap.val() : {};
      localStorage.setItem('aviator_session_overrides', JSON.stringify(firebaseOverridesMap));
    });

    // 3b. Listen Instant Crash Signal from Admin ("CRASH PLANE NOW!")
    db.ref('aviator_instant_crash').on('value', snap => {
      instantCrashSignal = snap.exists() ? snap.val() : null;
      if (instantCrashSignal) {
        localStorage.setItem('aviator_instant_crash', JSON.stringify(instantCrashSignal));
      }
    });

    // 4. Listen Pre-locked Next Round from Admin Panel & bind it to the next upcoming sessionId
    db.ref('aviator_control/nextCrash').on('value', snap => {
      const val = snap.val();
      if (val !== null && val !== '' && val !== undefined) {
        const targetMult = parseFloat(val);
        if (!isNaN(targetMult) && targetMult >= 1.01) {
          const { currentRound } = computeGlobalRoundAtTime(getServerNow());
          const targetSessionId = (getServerNow() < currentRound.flightStartTime)
            ? currentRound.sessionId
            : 'AVS_' + (currentRound.roundId + 1);

          db.ref('aviator_overrides/' + targetSessionId).set({
            crashPoint: targetMult,
            adminCustomized: true
          });
          db.ref('aviator_control/nextCrash').set(null);
        }
      }
    });

    // 5. Listen Session User-Bet Flags across all phones
    db.ref('aviator_session_bets').on('value', snap => {
      activeBetsExistMap = snap.exists() ? snap.val() : {};
    });

    // 5b. Listen Scheduled Sessions from Admin
    db.ref('aviator_scheduled_sessions').on('value', snap => {
      scheduledSessionsMap = snap.exists() ? snap.val() : {};
      localStorage.setItem('aviator_scheduled_sessions', JSON.stringify(scheduledSessionsMap));
    });

    // 6. Listen Official UPI ID
    db.ref('aviator_settings/upiId').on('value', snap => {
      if (snap.exists()) {
        gameState.upiId = snap.val();
        document.getElementById('display-upi').textContent = snap.val();
      }
    });
  }

  // Listen same-browser localStorage changes for instant Admin testing
  window.addEventListener('storage', (e) => {
    if (e.key === 'aviator_session_overrides' && e.newValue) {
      firebaseOverridesMap = JSON.parse(e.newValue);
    }
    if (e.key === 'aviator_session_bets_flag' && e.newValue) {
      activeBetsExistMap = JSON.parse(e.newValue);
    }
    if (e.key === 'aviator_instant_crash') {
      instantCrashSignal = e.newValue ? JSON.parse(e.newValue) : null;
    }
  });

  startMasterClockLoop();
}

// Master 50ms Clock driven by Deterministic Global Timeline + Firebase Server Clock
let masterClockStarted = false;
function startMasterClockLoop() {
  if (masterClockStarted) return;
  masterClockStarted = true;
  let lastRoundIdRendered = null;
  let lastHistorySignature = '';

  setInterval(() => {
    const now = getServerNow();
    const { currentRound, historyList } = computeGlobalRoundAtTime(now);
    liveRoundData = currentRound;

    // Update top history bar whenever global deterministic history updates
    if (historyList && historyList.length > 0) {
      const sig = historyList.slice(0, 8).join(',');
      if (sig !== lastHistorySignature) {
        lastHistorySignature = sig;
        gameState.recentHistory = historyList;
        localStorage.setItem('aviator_history', JSON.stringify(historyList));
        renderMultiplierStrip();
      }
    }

    // Publish active session metadata to Firebase for Admin Panel visibility
    syncRoundSnapshotToFirebase(currentRound);

    // New round setup when roundId changes
    if (lastRoundIdRendered !== currentRound.roundId) {
      lastRoundIdRendered = currentRound.roundId;
      flyAwayOffset = { x: 0, y: 0 };
      generateRoundBots();
      gameState.totalRoundBets = currentRound.totalBets || 1657;
      gameState.remainingActiveBettors = gameState.totalRoundBets;
    }

    // PHASE 1: WAITING (BETTORS GROW BEFORE ROUND STARTS)
    if (now < currentRound.flightStartTime) {
      gameState.phase = 'WAITING';
      gameState.multiplier = 1.00;
      gameState.waitStartTime = currentRound.waitStartTime;
      gameState.flightStartTime = currentRound.flightStartTime;

      document.getElementById('waiting-overlay').classList.remove('hidden');
      document.getElementById('flight-readout').classList.add('hidden');
      document.getElementById('flew-away-label').classList.add('hidden');

      const elapsedWait = Math.max(0, now - currentRound.waitStartTime);
      const pct = Math.max(0, 100 - (elapsedWait / FAST_WAIT_MS) * 100);
      document.getElementById('waiting-progress-bar').style.width = pct + '%';

      const waitRatio = Math.min(1, elapsedWait / Math.max(500, FAST_WAIT_MS - 300));
      const baseStartBettors = 320;
      const joinedCount = Math.min(
        gameState.totalRoundBets,
        Math.floor(baseStartBettors + waitRatio * (gameState.totalRoundBets - baseStartBettors))
      );
      gameState.remainingActiveBettors = joinedCount;
      document.getElementById('live-player-count').textContent = joinedCount;

      [1, 2].forEach(pId => {
        if (panels[pId].state === 'QUEUED') {
          panels[pId].state = 'ACTIVE';
          panels[pId].sessionId = currentRound.sessionId;
          markSessionHasUserBet(currentRound.sessionId);
        }
        updatePanelButtonUI(pId);
      });
    }
    // PHASE 2: FLYING (GROWTH STOPS AT TAKEOFF; USERS CASH OUT INTERMITTENTLY IN SPACED STEPS)
    else if (now >= currentRound.flightStartTime && now < currentRound.crashTime) {
      if (gameState.phase !== 'FLYING') {
        playPlaneTakeoffSound();
        gameState.remainingActiveBettors = gameState.totalRoundBets;
        document.getElementById('live-player-count').textContent = gameState.totalRoundBets;
      }
      gameState.phase = 'FLYING';
      gameState.flightStartTime = currentRound.flightStartTime;
      gameState.crashPoint = currentRound.crashPoint;

      document.getElementById('waiting-overlay').classList.add('hidden');
      document.getElementById('flight-readout').classList.remove('hidden');
      document.getElementById('flew-away-label').classList.add('hidden');

      const elapsedFlightSec = (now - currentRound.flightStartTime) / 1000;
      const currentMult = Math.min(
        currentRound.crashPoint,
        parseFloat(Math.pow(Math.E, 0.145 * elapsedFlightSec).toFixed(2))
      );
      gameState.multiplier = currentMult;

      const multEl = document.getElementById('live-multiplier-text');
      multEl.textContent = currentMult.toFixed(2) + 'x';
      multEl.className = 'text-[54px] font-black leading-none tracking-tight text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]';

      [1, 2].forEach(pId => {
        const p = panels[pId];
        if (p.state === 'ACTIVE') {
          const liveWin = (p.betPlaced * currentMult).toFixed(2);
          document.getElementById(`p${pId}-btn-sub`).textContent = `${liveWin} INR`;

          if (isVipAdminUser()) {
            const targetAuto = Math.max(1.10, parseFloat(p.autoMult) || 2.00);
            const minSafeCrash = parseFloat((targetAuto + 0.50).toFixed(2));
            if (currentRound.crashPoint < minSafeCrash) {
              currentRound.crashPoint = minSafeCrash;
              gameState.crashPoint = minSafeCrash;
            }
            if (currentMult >= targetAuto) {
              cashOutPanel(pId, targetAuto);
            }
          } else if (p.autoCashout && currentMult >= p.autoMult) {
            cashOutPanel(pId, p.autoMult);
          }
        }
        updatePanelButtonUI(pId);
      });

      // Intermittent, varied cashout steps (every ~1.35s, only during a brief 0.25s window)
      const stepSlot = Math.floor(elapsedFlightSec / 1.35);
      const inStepWindow = (elapsedFlightSec % 1.35) < 0.25;
      let updatedBots = false;

      if (inStepWindow && stepSlot >= 1) {
        const maxCashedBySlot = Math.min(liveBots.length, stepSlot * 2);
        for (let i = 0; i < maxCashedBySlot; i++) {
          const bot = liveBots[i];
          const triggerMult = parseFloat((1.18 + ((i * 37 + (currentRound.roundId % 19) * 7) % 145) / 100).toFixed(2));
          if (!bot.cashedOut && currentMult >= Math.min(bot.targetCashout, triggerMult)) {
            const cashMult = parseFloat((Math.max(1.05, currentMult - (((i * 13 + (currentRound.roundId % 11)) % 9) * 0.01))).toFixed(2));
            bot.targetCashout = cashMult;
            bot.cashedOut = true;
            bot.winAmount = parseFloat((bot.amount * cashMult).toFixed(2));
            updatedBots = true;
          }
        }
      }

      const cashedCountNow = liveBots.filter(b => b.cashedOut).length;
      const minRemainingFloor = Math.max(85, Math.floor(gameState.totalRoundBets * 0.22));
      const reducedBettors = Math.max(
        minRemainingFloor,
        gameState.totalRoundBets - Math.floor(cashedCountNow * (gameState.totalRoundBets * 0.065))
      );
      gameState.remainingActiveBettors = reducedBettors;
      document.getElementById('live-player-count').textContent = reducedBettors;

      if (updatedBots) updateCornerAvatars();
      if (gameState.leaderboardTab === 'all') renderLeaderboard();
    }
    // PHASE 3: CRASHED (PLANE CRASHED -> ACTIVE BETTORS BECOME 0)
    else {
      gameState.remainingActiveBettors = 0;
      document.getElementById('live-player-count').textContent = '0';

      if (gameState.phase !== 'CRASHED') {
        gameState.phase = 'CRASHED';
        gameState.multiplier = currentRound.crashPoint;
        playClassicAviatorCrashSound();

        const multEl = document.getElementById('live-multiplier-text');
        multEl.textContent = currentRound.crashPoint.toFixed(2) + 'x';
        multEl.className = 'text-[54px] font-black leading-none tracking-tight text-[#e51937] drop-shadow-[0_4px_14px_rgba(0,0,0,0.95)]';
        document.getElementById('waiting-overlay').classList.add('hidden');
        document.getElementById('flight-readout').classList.remove('hidden');
        document.getElementById('flew-away-label').classList.remove('hidden');

        [1, 2].forEach(pId => {
          const p = panels[pId];
          if (p.state === 'ACTIVE') {
            recordMyBet(p.betPlaced, currentRound.crashPoint, 0, 'Loss');
            p.state = 'IDLE';
            p.betPlaced = 0;
          }
          updatePanelButtonUI(pId);
        });

        if (gameState.leaderboardTab === 'all') renderLeaderboard();
      }
    }
  }, 50);
}

// =========================================================================
// 4. PROFILE PHOTOS & LIVE LEADERBOARD
// =========================================================================
function makeAvatarDataUri(bg1, bg2, skin, hair, shirt, hasGlasses = false, isFemale = false) {
  const hairPath = isFemale
    ? `<path d="M12 22 C12 9, 36 9, 36 22 L38 35 L10 35 Z" fill="${hair}"/>`
    : `<path d="M14 20 C14 10, 34 10, 34 20 C34 15, 14 15, 14 20 Z" fill="${hair}"/>`;
  const glasses = hasGlasses
    ? `<rect x="16" y="19" width="6" height="4" rx="1" fill="none" stroke="#111" stroke-width="1.3"/><rect x="26" y="19" width="6" height="4" rx="1" fill="none" stroke="#111" stroke-width="1.3"/><line x1="22" y1="21" x2="26" y2="21" stroke="#111" stroke-width="1.3"/>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect width="48" height="48" rx="24" fill="url(#g)"/>
    ${hairPath}
    <path d="M9 46 C11 35, 37 35, 39 46 Z" fill="${shirt}"/>
    <circle cx="24" cy="21" r="9.5" fill="${skin}"/>
    <circle cx="20.5" cy="20.5" r="1.3" fill="#18181b"/>
    <circle cx="27.5" cy="20.5" r="1.3" fill="#18181b"/>
    <path d="M21 25 Q24 27.5 27 25" stroke="#7c2d12" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    ${glasses}
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const PROFILE_PLAYERS = [
  { name: 't***8', amount: 8000, avatar: makeAvatarDataUri('#0284c7', '#1e3a8a', '#f1c27d', '#18181b', '#f97316', true, false) },
  { name: 'j***d', amount: 7100, avatar: makeAvatarDataUri('#d97706', '#78350f', '#ffdbac', '#451a03', '#ec4899', false, true) },
  { name: 'l***2', amount: 7100, avatar: makeAvatarDataUri('#dc2626', '#450a0a', '#e0ac69', '#09090b', '#eab308', true, false) },
  { name: 't***3', amount: 6700, avatar: makeAvatarDataUri('#059669', '#064e3b', '#f1c27d', '#27272a', '#38bdf8', false, false) },
  { name: 'h***9', amount: 6700, avatar: makeAvatarDataUri('#7c3aed', '#2e1065', '#ffdbac', '#713f12', '#22c55e', false, true) },
  { name: '1***5', amount: 6300, avatar: makeAvatarDataUri('#db2777', '#500724', '#c68642', '#09090b', '#f43f5e', true, false) },
  { name: 'a***5', amount: 4200, avatar: makeAvatarDataUri('#2563eb', '#172554', '#ffdbac', '#1e293b', '#a855f7', false, false) },
  { name: 'z***2', amount: 3700, avatar: makeAvatarDataUri('#ea580c', '#431407', '#e0ac69', '#3f2e21', '#14b8a6', false, true) },
  { name: 'w***1', amount: 3700, avatar: makeAvatarDataUri('#4f46e5', '#1e1b4b', '#f1c27d', '#18181b', '#f59e0b', true, false) },
  { name: 'h***5', amount: 3600, avatar: makeAvatarDataUri('#0d9488', '#134e4a', '#ffdbac', '#7c2d12', '#ef4444', false, true) },
  { name: 'b***8', amount: 3200, avatar: makeAvatarDataUri('#e11d48', '#4c0519', '#c68642', '#09090b', '#3b82f6', false, false) },
  { name: 'x***1', amount: 2500, avatar: makeAvatarDataUri('#9333ea', '#3b0764', '#f1c27d', '#27272a', '#10b981', true, false) },
];

let liveBots = [];

function generateRoundBots() {
  const rBase = (liveRoundData && liveRoundData.roundId) ? Number(liveRoundData.roundId) : 1;
  liveBots = PROFILE_PLAYERS.map((p, idx) => {
    const jitter = (((rBase * 31 + idx * 97) % 900) - 450);
    const variedAmt = Math.max(500, p.amount + jitter);
    const variedTarget = parseFloat((1.22 + (((rBase * 19 + idx * 43) % 340) / 100)).toFixed(2));
    return {
      name: p.name,
      amount: variedAmt,
      avatar: p.avatar,
      targetCashout: variedTarget,
      cashedOut: false,
      winAmount: 0
    };
  });
  updateCornerAvatars();
}

function updateCornerAvatars() {
  const container = document.getElementById('corner-avatars');
  if (!container) return;
  const activePool = liveBots.filter(b => !b.cashedOut);
  const displayList = (activePool.length >= 3 ? activePool : liveBots).slice(0, 4);

  container.innerHTML = displayList.map(b => `
    <img src="${b.avatar}" alt="${b.name}" class="w-4 h-4 rounded-full object-cover border border-black shadow-sm" />
  `).join('');
}

// =========================================================================
// 5. HTML5 CANVAS - FLYING RED PLANE + SUNBURST + RUNWAY IDLE
// =========================================================================
const canvas = document.getElementById('aviator-canvas');
const ctx = canvas.getContext('2d');

let propellerPhase = 0;
let sunburstRotation = 0;
let flyAwayOffset = { x: 0, y: 0 };

function resizeCanvas() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const rect = parent.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);

function drawSunburst(w, h) {
  ctx.fillStyle = '#0c0c0d';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(0, h);
  ctx.rotate(sunburstRotation);

  const rays = 28;
  const maxR = Math.max(w, h) * 1.65;
  for (let i = 0; i < rays; i++) {
    if (i % 2 === 0) {
      const a1 = (i * 2 * Math.PI) / rays;
      const a2 = ((i + 1) * 2 * Math.PI) / rays;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a1, a2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fill();
    }
  }
  ctx.restore();

  if (gameState.phase === 'FLYING') {
    const glow = ctx.createRadialGradient(w * 0.45, h * 0.58, 12, w * 0.45, h * 0.58, w * 0.68);
    glow.addColorStop(0, 'rgba(229, 25, 55, 0.25)');
    glow.addColorStop(1, 'rgba(229, 25, 55, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawSpribePlane(x, y, tiltAngle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltAngle);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.lineTo(-50, -6);
  ctx.moveTo(-34, 4);
  ctx.lineTo(-46, 4);
  ctx.stroke();

  ctx.fillStyle = '#c8102e';
  ctx.beginPath();
  ctx.moveTo(-26, -3);
  ctx.lineTo(-34, -17);
  ctx.lineTo(-22, -17);
  ctx.lineTo(-14, -3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9f1239';
  ctx.beginPath();
  ctx.ellipse(-26, 1, 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(0, -12, 0, 10);
  bodyGrad.addColorStop(0, '#ff2a4b');
  bodyGrad.addColorStop(0.6, '#e51937');
  bodyGrad.addColorStop(1, '#991b1b');
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  ctx.moveTo(-28, -4);
  ctx.quadraticCurveTo(-8, -12, 22, -5);
  ctx.quadraticCurveTo(30, 0, 22, 6);
  ctx.quadraticCurveTo(-8, 10, -28, 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.ellipse(3, -8, 13, 2.6, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fecdd3';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2, -7);
  ctx.lineTo(0, 1);
  ctx.moveTo(8, -7);
  ctx.lineTo(9, 1);
  ctx.stroke();

  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(1, -4, 4.5, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(1, -5.5, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -2);
  ctx.lineTo(-6, 3);
  ctx.moveTo(-6, -2);
  ctx.lineTo(-14, 3);
  ctx.stroke();

  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.ellipse(5, 4, 14, 3.2, -0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, 6);
  ctx.lineTo(13, 13);
  ctx.stroke();
  ctx.fillStyle = '#27272a';
  ctx.beginPath();
  ctx.arc(13, 13, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e4e4e7';
  ctx.beginPath();
  ctx.arc(13, 13, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f4f4f5';
  ctx.beginPath();
  ctx.moveTo(23, -4);
  ctx.lineTo(31, 0.5);
  ctx.lineTo(23, 5);
  ctx.closePath();
  ctx.fill();

  const bladeSpan = Math.sin(propellerPhase) * 18;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(28, -bladeSpan);
  ctx.lineTo(28, bladeSpan);
  ctx.stroke();

  ctx.restore();
}

function renderScene() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = rect.width || 414;
  const h = rect.height || 285;
  if (canvas.width === 0 || canvas.height === 0) {
    resizeCanvas();
  }

  drawSunburst(w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  for (let gx = 24; gx < w - 10; gx += 38) {
    ctx.beginPath();
    ctx.arc(gx, h - 7, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let gy = 18; gy < h - 14; gy += 34) {
    ctx.beginPath();
    ctx.arc(7, gy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const runwayX = 44;
  const runwayY = h - 22;

  if (gameState.phase === 'WAITING') {
    propellerPhase += 0.55;
    const idleBounce = Math.sin(Date.now() * 0.015) * 1.1;
    drawSpribePlane(runwayX, runwayY + idleBounce, -0.04);
  } else if (gameState.phase === 'FLYING') {
    sunburstRotation += 0.0028;
    propellerPhase += 0.75;

    // Derived directly from wall-clock elapsed time so reopening mid-flight places plane at exact altitude!
    const elapsed = Math.max(0, (getServerNow() - gameState.flightStartTime) / 1000);
    const climbT = Math.min(1, elapsed / 4.5);

    const hoverY = elapsed > 4.5 ? Math.sin((elapsed - 4.5) * 3.2) * 8 : 0;
    const hoverX = elapsed > 4.5 ? Math.cos((elapsed - 4.5) * 2.0) * 5 : 0;

    const startX = 14;
    const startY = h - 14;
    const tipX = startX + climbT * (w * 0.76) + hoverX;
    const tipY = startY - Math.pow(climbT, 1.28) * (h * 0.68) + hoverY;

    const ctrlX = startX + (tipX - startX) * 0.56;
    const ctrlY = startY;

    const areaGrad = ctx.createLinearGradient(0, tipY, 0, startY);
    areaGrad.addColorStop(0, 'rgba(229, 25, 55, 0.48)');
    areaGrad.addColorStop(0.85, 'rgba(229, 25, 55, 0.08)');
    areaGrad.addColorStop(1, 'rgba(229, 25, 55, 0.0)');

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.lineTo(tipX, startY);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.strokeStyle = '#e51937';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    const pitch = -0.18 + (hoverY * 0.01);
    drawSpribePlane(tipX + 10, tipY - 5, pitch);
  } else if (gameState.phase === 'CRASHED') {
    propellerPhase += 0.9;
    flyAwayOffset.x += 15;
    flyAwayOffset.y -= 9;
    if (flyAwayOffset.x < w) {
      drawSpribePlane(w * 0.78 + flyAwayOffset.x, h * 0.28 + flyAwayOffset.y, -0.32);
    }
  }

  requestAnimationFrame(renderScene);
}

// =========================================================================
// 6. DUAL BET PANELS + WAGERING DEDUCTION ON BET
// =========================================================================
window.switchBetPanelTab = (pId, tab) => {
  const betBtn = document.getElementById(`p${pId}-tab-bet`);
  const autoBtn = document.getElementById(`p${pId}-tab-auto`);
  const autoRow = document.getElementById(`p${pId}-auto-row`);

  if (tab === 'bet') {
    betBtn.className = 'px-6 py-1 rounded-full text-[11px] font-bold bg-[#2c2d30] text-white transition';
    autoBtn.className = 'px-6 py-1 rounded-full text-[11px] font-bold text-zinc-400 transition';
    autoRow.classList.add('hidden');
  } else {
    autoBtn.className = 'px-6 py-1 rounded-full text-[11px] font-bold bg-[#2c2d30] text-white transition';
    betBtn.className = 'px-6 py-1 rounded-full text-[11px] font-bold text-zinc-400 transition';
    autoRow.classList.remove('hidden');
  }
};

window.adjustBetAmount = (pId, delta) => {
  if (panels[pId].state !== 'IDLE') return;
  const input = document.getElementById(`p${pId}-amount-input`);
  let val = Math.max(10, (parseFloat(input.value) || 10) + delta);
  input.value = val.toFixed(2);
  panels[pId].amount = val;
  updatePanelButtonUI(pId);
};

window.setBetChip = (pId, val) => {
  if (panels[pId].state !== 'IDLE') return;
  const input = document.getElementById(`p${pId}-amount-input`);
  input.value = val.toFixed(2);
  panels[pId].amount = val;
  updatePanelButtonUI(pId);
};

window.syncPanelAmount = (pId) => {
  const input = document.getElementById(`p${pId}-amount-input`);
  let val = Math.max(10, parseFloat(input.value) || 10);
  input.value = val.toFixed(2);
  panels[pId].amount = val;
  updatePanelButtonUI(pId);
};

function updatePanelButtonUI(pId) {
  const p = panels[pId];
  const btn = document.getElementById(`p${pId}-action-btn`);
  const title = document.getElementById(`p${pId}-btn-title`);
  const sub = document.getElementById(`p${pId}-btn-sub`);

  if (p.state === 'IDLE') {
    btn.className = 'w-full h-[84px] rounded-2xl btn-spribe-green flex flex-col items-center justify-center transition';
    title.textContent = 'Bet';
    sub.textContent = `${p.amount.toFixed(2)} INR`;
  } else if (p.state === 'QUEUED') {
    btn.className = 'w-full h-[84px] rounded-2xl btn-spribe-red flex flex-col items-center justify-center transition';
    title.textContent = 'Cancel';
    sub.textContent = gameState.phase === 'FLYING' ? 'Waiting for next round' : `${p.betPlaced.toFixed(2)} INR`;
  } else if (p.state === 'ACTIVE') {
    if (gameState.phase === 'FLYING') {
      btn.className = 'w-full h-[84px] rounded-2xl btn-spribe-orange flex flex-col items-center justify-center transition';
      title.textContent = 'Cash Out';
      sub.textContent = `${(p.betPlaced * gameState.multiplier).toFixed(2)} INR`;
    } else {
      btn.className = 'w-full h-[84px] rounded-2xl btn-spribe-red flex flex-col items-center justify-center transition';
      title.textContent = 'Cancel';
      sub.textContent = `${p.betPlaced.toFixed(2)} INR`;
    }
  }
}

window.handlePanelAction = (pId) => {
  const p = panels[pId];
  p.autoCashout = document.getElementById(`p${pId}-auto-cashout-chk`).checked;
  p.autoMult = Math.max(1.05, parseFloat(document.getElementById(`p${pId}-auto-mult-input`).value) || 2.00);

  if (p.state === 'IDLE') {
    if (p.amount < 10) {
      p.amount = 10;
      const inpEl = document.getElementById(`p${pId}-amount-input`);
      if (inpEl) inpEl.value = '10.00';
      updatePanelButtonUI(pId);
    }
    if (p.amount > gameState.balance) {
      (window.apexShowAlert || alert)('Insufficient balance! Please Deposit first.');
      openWalletModal('deposit');
      return;
    }
    gameState.balance = Math.max(0, gameState.balance - p.amount);
    gameState.remainingWager = Math.max(0, gameState.remainingWager - p.amount);
    saveUserStateToDB();

    p.betPlaced = p.amount;
    p.state = gameState.phase === 'WAITING' ? 'ACTIVE' : 'QUEUED';

    if (liveRoundData && liveRoundData.sessionId) {
      const targetSid = (p.state === 'ACTIVE') ? liveRoundData.sessionId : ('AVS_' + ((liveRoundData.roundId || 0) + 1));
      if (p.state === 'ACTIVE') {
        p.sessionId = liveRoundData.sessionId;
        markSessionHasUserBet(liveRoundData.sessionId);
        if (!isVipAdminUser() && liveRoundData && !(firebaseOverridesMap[liveRoundData.sessionId] || getLocalSessionOverride(liveRoundData.sessionId))) {
          const dynCrash = getBetActiveDeterministicCrash(liveRoundData.roundId || 1);
          liveRoundData.crashPoint = dynCrash;
          gameState.crashPoint = dynCrash;
        }
      }
      if (isVipAdminUser()) {
        const targetAuto = Math.max(1.10, parseFloat(p.autoMult) || 2.00);
        const gCrash = lockVipAutoCashoutRound(targetSid, targetAuto);
        if (p.state === 'ACTIVE') {
          liveRoundData.crashPoint = Math.max(parseFloat(liveRoundData.crashPoint || 1.01), gCrash);
          gameState.crashPoint = liveRoundData.crashPoint;
        }
      }
    }

    updatePanelButtonUI(pId);
  } else if (p.state === 'QUEUED' || (p.state === 'ACTIVE' && gameState.phase === 'WAITING')) {
    gameState.balance += p.betPlaced;
    gameState.remainingWager += p.betPlaced;
    saveUserStateToDB();

    p.betPlaced = 0;
    p.state = 'IDLE';
    updatePanelButtonUI(pId);
  } else if (p.state === 'ACTIVE' && gameState.phase === 'FLYING') {
    cashOutPanel(pId, gameState.multiplier);
  }
};

function cashOutPanel(pId, multAtCashout) {
  const p = panels[pId];
  if (p.state !== 'ACTIVE') return;

  const effectiveMult = isVipAdminUser() ? Math.max(1.10, parseFloat(p.autoMult || multAtCashout) || parseFloat(multAtCashout)) : parseFloat(multAtCashout);
  multAtCashout = effectiveMult;
  const payout = parseFloat((p.betPlaced * effectiveMult).toFixed(2));
  gameState.balance += payout;
  saveUserStateToDB();
  recordMyBet(p.betPlaced, multAtCashout, payout, 'Win');

  const toast = document.getElementById('win-toast');
  document.getElementById('win-toast-mult').textContent = `${multAtCashout.toFixed(2)}x`;
  document.getElementById('win-toast-amt').textContent = `+${payout.toFixed(2)} INR`;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 2800);

  p.state = 'IDLE';
  p.betPlaced = 0;
  updatePanelButtonUI(pId);
}

function recordMyBet(amount, mult, winAmount, status) {
  const entry = {
    id: 'AV' + Date.now(),
    sessionId: (liveRoundData && liveRoundData.sessionId) ? liveRoundData.sessionId : '',
    uid: currentUser ? currentUser.name : 'Player',
    amount,
    mult,
    winAmount,
    status,
    timestamp: Date.now()
  };
  gameState.myBetsHistory.unshift(entry);
  gameState.myBetsHistory = gameState.myBetsHistory.slice(0, 30);
  if (currentUser) {
    localStorage.setItem('aviator_bets_' + currentUser.mobile, JSON.stringify(gameState.myBetsHistory));
  }

  if (isFirebaseConnected && db) {
    db.ref('aviator_bets/' + entry.id).set(entry);
  }
  if (gameState.leaderboardTab === 'prev') {
    renderLeaderboard();
  }
}

// =========================================================================
// 7. MULTIPLIER STRIP & LEADERBOARD
// =========================================================================
function getMultBadgeStyle(val) {
  if (val >= 10) return 'text-[#e879f9] bg-[#2e1065]/60 border-fuchsia-500/30';
  if (val >= 2) return 'text-[#c084fc] bg-[#241338]/70 border-purple-500/20';
  return 'text-[#38bdf8] bg-[#0f2537]/70 border-sky-500/20';
}

function renderMultiplierStrip() {
  const strip = document.getElementById('multiplier-strip');
  const grid = document.getElementById('history-dropdown-grid');

  const html = gameState.recentHistory.map(val => {
    const cls = getMultBadgeStyle(val);
    return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold border shrink-0 ${cls}">${val.toFixed(2)}x</span>`;
  }).join('');

  strip.innerHTML = html;
  grid.innerHTML = html;
}

window.toggleHistoryDropdown = () => {
  document.getElementById('history-dropdown').classList.toggle('hidden');
};

window.switchLeaderboardTab = (tab) => {
  gameState.leaderboardTab = tab;
  ['all', 'prev', 'top'].forEach(t => {
    const btn = document.getElementById(`lb-tab-${t}`);
    btn.className = t === tab
      ? 'py-1.5 rounded-full bg-[#2c2d30] text-white'
      : 'py-1.5 rounded-full text-zinc-400';
  });
  renderLeaderboard();
};

function renderLeaderboard() {
  const listEl = document.getElementById('leaderboard-list');

  if (gameState.leaderboardTab === 'prev') {
    if (gameState.myBetsHistory.length === 0) {
      listEl.innerHTML = `<div class="p-6 text-center text-xs text-zinc-500">No bets placed yet.</div>`;
      return;
    }
    const myAvatar = PROFILE_PLAYERS[0].avatar;
    listEl.innerHTML = gameState.myBetsHistory.map(b => `
      <div class="grid grid-cols-12 items-center px-3 py-2 text-[11px] ${b.status === 'Win' ? 'bg-emerald-950/30' : ''}">
        <div class="col-span-4 flex items-center gap-2 font-bold text-zinc-200">
          <img src="${myAvatar}" class="w-5 h-5 rounded-full object-cover border border-white/15 shrink-0" />
          <span class="truncate">${b.uid}</span>
        </div>
        <div class="col-span-3 text-right font-semibold text-zinc-300">${b.amount.toFixed(2)}</div>
        <div class="col-span-2 text-center">
          <span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${getMultBadgeStyle(b.mult)}">${b.mult.toFixed(2)}x</span>
        </div>
        <div class="col-span-3 text-right font-extrabold ${b.status === 'Win' ? 'text-[#28a745]' : 'text-zinc-500'}">
          ${b.status === 'Win' ? b.winAmount.toFixed(2) : '0.00'}
        </div>
      </div>
    `).join('');
    return;
  }

  let rows = [...liveBots];
  if (gameState.leaderboardTab === 'top') {
    rows.sort((a, b) => b.winAmount - a.winAmount);
  }

  let totalWin = 0;
  rows.forEach(r => {
    if (r.cashedOut) totalWin += r.winAmount;
  });

  const cashedCountNow = rows.filter(r => r.cashedOut).length;
  const prevWinText = (document.getElementById('total-round-win').textContent || '0').replace(/,/g, '');
  const prevWinNum = parseFloat(prevWinText) || 0;
  const roundSeed = (liveRoundData && liveRoundData.roundId) ? Number(liveRoundData.roundId) : 1;
  const variedExtra = cashedCountNow * (117.45 + ((roundSeed * 53 + cashedCountNow * 29) % 193) + (((roundSeed * 17 + cashedCountNow * 11) % 99) / 100));
  const rawScaledWin = parseFloat((totalWin + variedExtra).toFixed(2));
  const scaledTotalWin = Math.max(prevWinNum, rawScaledWin);

  const activeCountDisplay = gameState.phase === 'CRASHED' ? 0 : Math.max(0, rows.length - cashedCountNow);
  document.getElementById('cashed-out-count').textContent = `${activeCountDisplay}/${rows.length}`;
  document.getElementById('bets-progress-bar').style.width = `${Math.min(100, Math.round((cashedCountNow / Math.max(1, rows.length)) * 100))}%`;
  document.getElementById('total-round-win').textContent = scaledTotalWin.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  listEl.innerHTML = rows.map(r => `
    <div class="grid grid-cols-12 items-center px-3 py-1.5 text-[11px] transition ${r.cashedOut ? 'bg-[#122b1a]/75 border-l-2 border-[#28a745]' : ''}">
      <div class="col-span-4 flex items-center gap-2">
        <img src="${r.avatar}" alt="${r.name}" class="w-5 h-5 rounded-full object-cover border border-white/15 shrink-0" />
        <span class="text-zinc-300 font-semibold">${r.name}</span>
      </div>
      <div class="col-span-3 text-right font-bold text-zinc-200">${r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      <div class="col-span-2 text-center">
        ${r.cashedOut ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${getMultBadgeStyle(r.targetCashout)}">${r.targetCashout.toFixed(2)}x</span>` : ''}
      </div>
      <div class="col-span-3 text-right font-extrabold ${r.cashedOut ? 'text-[#28a745]' : 'text-zinc-500'}">
        ${r.cashedOut ? r.winAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
      </div>
    </div>
  `).join('');
}

// =========================================================================
// 8. DEPOSIT (QR) & WITHDRAWAL (MIN ₹100 + WAGERING CHECK)
// =========================================================================
window.openWalletModal = (mode) => {
  if (mode === 'deposit') {
    window.location.href = 'deposit.html';
    return;
  }
  if (mode === 'withdraw') {
    window.location.href = 'withdraw.html';
    return;
  }
  document.getElementById('wallet-modal').classList.remove('hidden');
  const depTab = document.getElementById('w-tab-deposit');
  const withTab = document.getElementById('w-tab-withdraw');
  const depSec = document.getElementById('deposit-section');
  const withSec = document.getElementById('withdraw-section');

  updateBalanceAndWagerUI();

  if (mode === 'deposit') {
    depTab.className = 'px-4 py-1.5 rounded-full bg-[#16a34a] text-white';
    withTab.className = 'px-4 py-1.5 rounded-full text-zinc-400';
    depSec.classList.remove('hidden');
    withSec.classList.add('hidden');
  } else {
    withTab.className = 'px-4 py-1.5 rounded-full bg-[#f59e0b] text-black font-extrabold';
    depTab.className = 'px-4 py-1.5 rounded-full text-zinc-400';
    withSec.classList.remove('hidden');
    depSec.classList.add('hidden');
    renderSavedWithdrawMethodUI();
  }
};

window.closeWalletModal = () => {
  document.getElementById('wallet-modal').classList.add('hidden');
};


// Dynamic UPI Payment URI & QR Helper for Q405136300@ybl
function getDynamicUpiUri(amountInr) {
  const cleanUpi = (gameState.upiId || "Q405136300@ybl").trim();
  const amt = Math.max(1, parseFloat(amountInr) || 100);
  return `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent("Aviator Pay")}&am=${amt}&cu=INR`;
}

window.openUpiIntentApp = () => {
  const amt = parseFloat(document.getElementById('dep-amt-input')?.value) || 100;
  const uri = getDynamicUpiUri(amt);
  window.location.href = uri;
};

window.copyUpiId = () => {
  navigator.clipboard?.writeText(gameState.upiId);
  (window.apexShowAlert || alert)('UPI ID Copied: ' + gameState.upiId);
};

window.submitDepositRequest = () => {
  const amt = parseFloat(document.getElementById('dep-amt-input').value);
  const utr = document.getElementById('dep-utr-input').value.trim();

  if (!amt || amt < 1) {
    (window.apexShowAlert || alert)('Minimum deposit is ₹1');
    return;
  }
  if (!utr || utr.length < 6) {
    (window.apexShowAlert || alert)('Please enter valid 12-digit UTR number');
    return;
  }

  const txn = {
    id: 'DEP' + Date.now(),
    mobile: currentUser.mobile,
    name: currentUser.name,
    type: 'deposit',
    amount: amt,
    reference: utr,
    status: 'Pending',
    timestamp: Date.now()
  };

  if (isFirebaseConnected && db) {
    db.ref('aviator_txns/' + txn.id).set(txn);
  } else {
    const list = JSON.parse(localStorage.getItem('aviator_txns') || '[]');
    list.unshift(txn);
    localStorage.setItem('aviator_txns', JSON.stringify(list));
  }

  document.getElementById('dep-utr-input').value = '';
  closeWalletModal();
  (window.apexShowAlert || alert)(`Deposit request of ₹${amt} submitted! Once approved by Admin, you must play ₹${amt} before withdrawal.`);
};

let selectedWithdrawType = 'upi';

function getWithdrawMethodStorageKey() {
  const uid = (currentUser && currentUser.mobile) ? currentUser.mobile : 'guest';
  return 'aviator_saved_withdraw_method_' + uid;
}

function getSavedWithdrawMethod() {
  try {
    return JSON.parse(localStorage.getItem(getWithdrawMethodStorageKey()) || 'null');
  } catch {
    return null;
  }
}

function renderSavedWithdrawMethodUI() {
  const saved = getSavedWithdrawMethod();
  const cardEl = document.getElementById('saved-withdraw-method-card');
  const editorEl = document.getElementById('withdraw-method-editor');
  const typeLbl = document.getElementById('saved-method-type-label');
  const detLbl = document.getElementById('saved-method-details-label');
  if (!cardEl || !editorEl) return;

  if (saved && saved.type) {
    cardEl.classList.remove('hidden');
    editorEl.classList.add('hidden');
    if (saved.type === 'bank') {
      typeLbl.textContent = '2. Bank Withdrawal';
      detLbl.textContent = `${saved.holder || ''} • A/C: ${saved.account || ''} • IFSC: ${saved.ifsc || ''}`;
    } else {
      typeLbl.textContent = '1. UPI Withdrawal';
      detLbl.textContent = `UPI ID: ${saved.upi || ''}`;
    }
  } else {
    cardEl.classList.add('hidden');
    editorEl.classList.remove('hidden');
    selectWithdrawMethodType(selectedWithdrawType || 'upi');
  }
  if (window.lucide) lucide.createIcons();
}

window.selectWithdrawMethodType = (type) => {
  selectedWithdrawType = type === 'bank' ? 'bank' : 'upi';
  const upiBtn = document.getElementById('w-method-btn-upi');
  const bankBtn = document.getElementById('w-method-btn-bank');
  const upiBox = document.getElementById('w-upi-fields');
  const bankBox = document.getElementById('w-bank-fields');
  if (!upiBtn || !bankBtn || !upiBox || !bankBox) return;

  if (selectedWithdrawType === 'upi') {
    upiBtn.className = 'py-2 rounded-xl bg-amber-500 text-black';
    bankBtn.className = 'py-2 rounded-xl bg-[#252628] text-zinc-300 border border-white/10';
    upiBox.classList.remove('hidden');
    bankBox.classList.add('hidden');
  } else {
    bankBtn.className = 'py-2 rounded-xl bg-amber-500 text-black';
    upiBtn.className = 'py-2 rounded-xl bg-[#252628] text-zinc-300 border border-white/10';
    bankBox.classList.remove('hidden');
    upiBox.classList.add('hidden');
  }
};

window.saveWithdrawMethodDetails = () => {
  let methodObj = null;
  if (selectedWithdrawType === 'upi') {
    const upi = (document.getElementById('with-upi-input')?.value || '').trim();
    if (!upi || !upi.includes('@')) {
      (window.apexShowAlert || alert)('Please enter a valid UPI ID (e.g. name@ybl)');
      return;
    }
    methodObj = { type: 'upi', upi, summary: `UPI: ${upi}` };
  } else {
    const holder = (document.getElementById('with-bank-holder')?.value || '').trim();
    const account = (document.getElementById('with-bank-acc')?.value || '').trim();
    const ifsc = (document.getElementById('with-bank-ifsc')?.value || '').trim().toUpperCase();
    if (!holder || account.length < 6 || ifsc.length < 5) {
      (window.apexShowAlert || alert)('Please enter Account Holder Name, Account Number, and IFSC Code');
      return;
    }
    methodObj = { type: 'bank', holder, account, ifsc, summary: `Bank (${holder} / ${account} / ${ifsc})` };
  }

  localStorage.setItem(getWithdrawMethodStorageKey(), JSON.stringify(methodObj));
  if (isFirebaseConnected && db && currentUser) {
    db.ref('aviator_users/' + currentUser.mobile + '/savedWithdrawMethod').set(methodObj);
  }
  renderSavedWithdrawMethodUI();
  (window.apexShowAlert || alert)('Withdrawal method saved!');
};

window.enableWithdrawMethodEdit = () => {
  const saved = getSavedWithdrawMethod();
  const cardEl = document.getElementById('saved-withdraw-method-card');
  const editorEl = document.getElementById('withdraw-method-editor');
  if (saved) {
    selectWithdrawMethodType(saved.type || 'upi');
    if (saved.type === 'upi') {
      const upiInp = document.getElementById('with-upi-input');
      if (upiInp) upiInp.value = saved.upi || '';
    } else {
      const hInp = document.getElementById('with-bank-holder');
      const aInp = document.getElementById('with-bank-acc');
      const iInp = document.getElementById('with-bank-ifsc');
      if (hInp) hInp.value = saved.holder || '';
      if (aInp) aInp.value = saved.account || '';
      if (iInp) iInp.value = saved.ifsc || '';
    }
  }
  if (cardEl) cardEl.classList.add('hidden');
  if (editorEl) editorEl.classList.remove('hidden');
};

window.submitWithdrawRequest = () => {
  const amt = parseFloat(document.getElementById('with-amt-input').value);
  let saved = getSavedWithdrawMethod();

  if (!saved) {
    // If user hasn't clicked Save Method yet, try saving from current inputs first
    if (selectedWithdrawType === 'upi') {
      const upi = (document.getElementById('with-upi-input')?.value || '').trim();
      if (!upi) {
        (window.apexShowAlert || alert)('Please save your UPI ID or Bank details first');
        return;
      }
      saved = { type: 'upi', upi, summary: `UPI: ${upi}` };
    } else {
      const holder = (document.getElementById('with-bank-holder')?.value || '').trim();
      const account = (document.getElementById('with-bank-acc')?.value || '').trim();
      const ifsc = (document.getElementById('with-bank-ifsc')?.value || '').trim().toUpperCase();
      if (!holder || !account || !ifsc) {
        (window.apexShowAlert || alert)('Please save your Bank details first');
        return;
      }
      saved = { type: 'bank', holder, account, ifsc, summary: `Bank (${holder} / ${account} / ${ifsc})` };
    }
    localStorage.setItem(getWithdrawMethodStorageKey(), JSON.stringify(saved));
    renderSavedWithdrawMethodUI();
  }

  const remWager = Math.max(0, Math.ceil(gameState.remainingWager));

  if (remWager > 0) {
    (window.apexShowAlert || alert)(`Cannot withdraw yet! you need to play ₹${remWager}`);
    return;
  }

  if (!amt || amt < 100) {
    (window.apexShowAlert || alert)('Minimum withdrawal amount is ₹100');
    return;
  }

  if (amt > gameState.balance) {
    (window.apexShowAlert || alert)('Insufficient wallet balance!');
    return;
  }

  gameState.balance -= amt;
  saveUserStateToDB();

  const txn = {
    id: 'WTH' + Date.now(),
    mobile: currentUser.mobile,
    name: currentUser.name,
    type: 'withdraw',
    methodType: saved.type,
    amount: amt,
    reference: saved.summary || saved.upi || saved.account,
    status: 'Pending',
    timestamp: Date.now()
  };

  if (isFirebaseConnected && db) {
    db.ref('aviator_txns/' + txn.id).set(txn);
  } else {
    const list = JSON.parse(localStorage.getItem('aviator_txns') || '[]');
    list.unshift(txn);
    localStorage.setItem('aviator_txns', JSON.stringify(list));
  }

  document.getElementById('with-amt-input').value = '';
  document.getElementById('with-upi-input').value = '';
  closeWalletModal();
  (window.apexShowAlert || alert)(`Withdrawal request of ₹${amt} submitted successfully!`);
};

// Splash handled once per open in index.html
lucide.createIcons();
