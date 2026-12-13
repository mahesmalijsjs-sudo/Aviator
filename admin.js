// =========================================================================
// AVIATOR - MASTER ADMIN PANEL CONTROLLER (VERIFIED FIREBASE REALTIME CONTROL)
// =========================================================================

let currentLiveSession = null;
let adminServerOffset = 0;
let adminOverridesMap = JSON.parse(localStorage.getItem('aviator_session_overrides') || '{}');
let adminBetsMap = JSON.parse(localStorage.getItem('aviator_session_bets_flag') || '{}');
let adminInstantSignal = JSON.parse(localStorage.getItem('aviator_instant_crash') || 'null');

const FAST_WAIT_MS = 4200;
const FAST_BANNER_MS = 2200;
const GLOBAL_EPOCH_MS = 1797120000000;

function getAdminNow() {
  return Date.now() + adminServerOffset;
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
  if (roll < 0.10) return parseFloat((1.80 + sub * 0.40).toFixed(2));
  if (roll < 0.40) return parseFloat((30.00 + sub * 10.00).toFixed(2));
  return parseFloat((5.00 + sub * 3.50).toFixed(2));
}

function getBetActiveDeterministicCrash(roundIndex) {
  const sub = seededRandom(roundIndex * 6151 + 9001);
  return parseFloat((1.05 + sub * 0.25).toFixed(2));
}

function computeAdminCurrentRound(nowMs) {
  const BLOCK_MS = 15 * 60 * 1000;
  const blockIndex = Math.floor((nowMs - GLOBAL_EPOCH_MS) / BLOCK_MS);
  const blockStartMs = GLOBAL_EPOCH_MS + blockIndex * BLOCK_MS;

  let cursorMs = blockStartMs;
  let step = 0;

  while (step < 500) {
    const roundIndex = blockIndex * 1000 + step;
    const sessionId = 'AVS_' + roundIndex;

    let crashMult = getBaseDeterministicCrash(roundIndex);
    let isAdminCustom = false;

    const inst = (adminInstantSignal && adminInstantSignal.sessionId === sessionId) ? adminInstantSignal : null;
    const ovr = adminOverridesMap[sessionId] || null;

    if (inst && inst.crashPoint >= 1.00) {
      crashMult = parseFloat(inst.crashPoint);
      isAdminCustom = true;
    } else if (ovr && ovr.crashPoint >= 1.01) {
      crashMult = parseFloat(ovr.crashPoint);
      isAdminCustom = true;
    } else if (adminBetsMap[sessionId]) {
      crashMult = getBetActiveDeterministicCrash(roundIndex);
    }

    const flightMs = getFlightDurationMs(crashMult);
    const waitStart = cursorMs;
    const flightStart = waitStart + FAST_WAIT_MS;
    const crashTime = (inst && inst.forcedAt)
      ? Math.max(flightStart + 100, Math.min(flightStart + flightMs, inst.forcedAt))
      : (flightStart + flightMs);
    const roundEnd = crashTime + FAST_BANNER_MS;

    if (nowMs < roundEnd) {
      return {
        sessionId,
        roundId: roundIndex,
        waitStartTime: Math.floor(waitStart),
        flightStartTime: Math.floor(flightStart),
        crashTime: Math.floor(crashTime),
        crashPoint: crashMult,
        adminCustomized: isAdminCustom
      };
    }

    cursorMs = roundEnd;
    step++;
  }
  return null;
}

function loginAdmin() {
  const u = document.getElementById('adm-user').value.trim();
  const p = document.getElementById('adm-pin').value.trim();
  if (u === ADMIN_CREDENTIALS.username && p === ADMIN_CREDENTIALS.pin) {
    sessionStorage.setItem('aviator_admin_ok', 'true');
    initAdminDashboard();
  } else {
    (window.apexShowAlert || alert)('Invalid Username or PIN');
  }
}

function logoutAdmin() {
  sessionStorage.removeItem('aviator_admin_ok');
  location.reload();
}

function initAdminDashboard() {
  document.getElementById('login-box').classList.add('hidden');
  document.getElementById('dashboard-box').classList.remove('hidden');

  const curUser = JSON.parse(localStorage.getItem('aviator_current_user') || 'null');
  if (curUser && curUser.mobile) {
    document.getElementById('player-mobile-input').value = curUser.mobile;
  }

  listenLiveSession();
  loadTransactions();
}

function updateFirebaseStatusPill(connected, errorMsg = '') {
  const pill = document.getElementById('fb-pill');
  if (!pill) return;
  if (connected) {
    pill.textContent = 'FIREBASE CONNECTED ✓';
    pill.className = 'text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold';
  } else {
    pill.textContent = errorMsg || 'FIREBASE OFFLINE / RULES BLOCKED';
    pill.className = 'text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-bold';
  }
}

function listenLiveSession() {
  if (isFirebaseConnected && db) {
    db.ref('.info/connected').on('value', snap => {
      const isConn = !!snap.val();
      updateFirebaseStatusPill(isConn, isConn ? '' : 'CONNECTING TO FIREBASE...');
    });

    db.ref('.info/serverTimeOffset').on('value', s => {
      adminServerOffset = s.val() || 0;
    });

    db.ref('aviator_overrides').on('value', snap => {
      adminOverridesMap = snap.exists() ? snap.val() : {};
      localStorage.setItem('aviator_session_overrides', JSON.stringify(adminOverridesMap));
    }, err => {
      updateFirebaseStatusPill(false, 'DB READ BLOCKED: ' + err.code);
    });

    db.ref('aviator_session_bets').on('value', snap => {
      adminBetsMap = snap.exists() ? snap.val() : {};
    });

    db.ref('aviator_instant_crash').on('value', snap => {
      adminInstantSignal = snap.exists() ? snap.val() : null;
      if (adminInstantSignal) {
        localStorage.setItem('aviator_instant_crash', JSON.stringify(adminInstantSignal));
      }
    });
  } else {
    updateFirebaseStatusPill(false, 'LOCAL ONLY (NO FIREBASE)');
  }

  window.addEventListener('storage', (e) => {
    if (e.key === 'aviator_session_overrides' && e.newValue) {
      adminOverridesMap = JSON.parse(e.newValue);
    }
    if (e.key === 'aviator_session_bets_flag' && e.newValue) {
      adminBetsMap = JSON.parse(e.newValue);
    }
    if (e.key === 'aviator_instant_crash') {
      adminInstantSignal = e.newValue ? JSON.parse(e.newValue) : null;
    }
  });

  setInterval(() => {
    currentLiveSession = computeAdminCurrentRound(getAdminNow());
    updateLiveSessionHeader();
  }, 100);
}

function updateLiveSessionHeader() {
  if (!currentLiveSession) return;
  const now = getAdminNow();
  document.getElementById('live-session-id').textContent = currentLiveSession.sessionId;
  document.getElementById('target-session-label').textContent = currentLiveSession.sessionId;
  document.getElementById('live-session-target').textContent = parseFloat(currentLiveSession.crashPoint).toFixed(2) + 'x';

  const phaseEl = document.getElementById('live-session-phase');
  const multEl = document.getElementById('live-session-mult');

  if (now < currentLiveSession.flightStartTime) {
    phaseEl.textContent = 'WAITING (LOADING)';
    phaseEl.className = 'text-xs font-black text-amber-400';
    multEl.textContent = '1.00x';
  } else if (now >= currentLiveSession.flightStartTime && now < currentLiveSession.crashTime) {
    const elapsedSec = (now - currentLiveSession.flightStartTime) / 1000;
    const liveM = Math.min(currentLiveSession.crashPoint, Math.pow(Math.E, 0.145 * elapsedSec));
    phaseEl.textContent = 'FLYING LIVE';
    phaseEl.className = 'text-xs font-black text-emerald-400';
    multEl.textContent = liveM.toFixed(2) + 'x';
  } else {
    phaseEl.textContent = 'FLEW AWAY';
    phaseEl.className = 'text-xs font-black text-rose-500';
    multEl.textContent = parseFloat(currentLiveSession.crashPoint).toFixed(2) + 'x';
  }
}

function writeOverrideToFirebase(sessionId, payload, successLabel) {
  if (!isFirebaseConnected || !db) {
    (window.apexShowAlert || alert)('Firebase is not connected! Check internet or firebase-config.js');
    return;
  }

  db.ref('aviator_overrides/' + sessionId).set(payload)
    .then(() => {
      updateFirebaseStatusPill(true);
      const lbl = document.getElementById('live-session-target');
      if (lbl) lbl.textContent = successLabel;
    })
    .catch(err => {
      updateFirebaseStatusPill(false, 'WRITE FAILED: ' + err.code);
      (window.apexShowAlert || alert)(
        'Firebase Write Blocked!\n\n' +
        'Open Firebase Console (investpro-c1db5) -> Build -> Realtime Database -> Rules and set:\n' +
        '{ "rules": { ".read": true, ".write": true } }\n\n' +
        'Error: ' + err.message
      );
    });
}

window.customizeActiveSessionCrash = (newMult) => {
  const now = getAdminNow();
  const active = computeAdminCurrentRound(now);
  if (!active) return;

  let targetSessionId = active.sessionId;
  let currentLiveMult = 1.00;

  if (now >= active.crashTime) {
    targetSessionId = 'AVS_' + (active.roundId + 1);
  } else if (now >= active.flightStartTime) {
    const elapsedSec = (now - active.flightStartTime) / 1000;
    currentLiveMult = Math.pow(Math.E, 0.145 * elapsedSec);
  }

  const safeMult = (targetSessionId === active.sessionId && now >= active.flightStartTime)
    ? Math.max(parseFloat(newMult), parseFloat((currentLiveMult + 0.04).toFixed(2)))
    : parseFloat(parseFloat(newMult).toFixed(2));

  const payload = {
    crashPoint: safeMult,
    adminCustomized: true,
    updatedAt: now
  };

  adminOverridesMap[targetSessionId] = payload;
  localStorage.setItem('aviator_session_overrides', JSON.stringify(adminOverridesMap));

  writeOverrideToFirebase(targetSessionId, payload, `${safeMult.toFixed(2)}x LOCKED`);

  currentLiveSession = computeAdminCurrentRound(getAdminNow());
  updateLiveSessionHeader();
};

window.applyActiveSessionCustom = () => {
  const val = parseFloat(document.getElementById('session-custom-mult').value);
  if (!val || val < 1.01) {
    (window.apexShowAlert || alert)('Enter a valid multiplier >= 1.01');
    return;
  }
  customizeActiveSessionCrash(val);
  document.getElementById('session-custom-mult').value = '';
};

window.crashNowImmediate = () => {
  const now = getAdminNow();
  const active = computeAdminCurrentRound(now);
  if (!active) return;

  let crashMult = 1.01;
  if (now >= active.flightStartTime && now < active.crashTime) {
    const elapsedSec = (now - active.flightStartTime) / 1000;
    crashMult = Math.max(1.01, parseFloat(Math.pow(Math.E, 0.145 * elapsedSec).toFixed(2)));
  }

  const signalObj = {
    sessionId: active.sessionId,
    crashPoint: crashMult,
    forcedAt: now
  };

  adminInstantSignal = signalObj;
  adminOverridesMap[active.sessionId] = { crashPoint: crashMult, adminCustomized: true, updatedAt: now };

  localStorage.setItem('aviator_instant_crash', JSON.stringify(signalObj));
  localStorage.setItem('aviator_session_overrides', JSON.stringify(adminOverridesMap));

  if (isFirebaseConnected && db) {
    db.ref('aviator_instant_crash').set(signalObj)
      .then(() => {
        updateFirebaseStatusPill(true);
      })
      .catch(err => {
        updateFirebaseStatusPill(false, 'WRITE FAILED: ' + err.code);
        (window.apexShowAlert || alert)(
          'Firebase Write Blocked!\n\n' +
          'Open Firebase Console (investpro-c1db5) -> Build -> Realtime Database -> Rules and set:\n' +
          '{ "rules": { ".read": true, ".write": true } }\n\n' +
          'Error: ' + err.message
        );
      });

    db.ref('aviator_overrides/' + active.sessionId).set({
      crashPoint: crashMult,
      adminCustomized: true,
      updatedAt: now
    });
  }

  currentLiveSession = computeAdminCurrentRound(getAdminNow());
  updateLiveSessionHeader();
  const lbl = document.getElementById('live-session-target');
  if (lbl) lbl.textContent = `CRASHED @ ${crashMult.toFixed(2)}x`;
};

window.lockNextRoundMultiplier = () => {
  const val = parseFloat(document.getElementById('next-round-input').value);
  if (!val || val < 1.01) {
    (window.apexShowAlert || alert)('Enter a multiplier >= 1.01');
    return;
  }
  const now = getAdminNow();
  const active = computeAdminCurrentRound(now);
  const nextSessionId = active
    ? (now < active.flightStartTime ? active.sessionId : 'AVS_' + (active.roundId + 1))
    : null;

  document.getElementById('queued-next-label').textContent = `Locked ${nextSessionId || 'Next'}: ${val.toFixed(2)}x`;

  if (nextSessionId) {
    const payload = { crashPoint: parseFloat(val.toFixed(2)), adminCustomized: true, updatedAt: now };
    adminOverridesMap[nextSessionId] = payload;
    localStorage.setItem('aviator_session_overrides', JSON.stringify(adminOverridesMap));
    writeOverrideToFirebase(nextSessionId, payload, `${val.toFixed(2)}x NEXT LOCKED`);
  }
  document.getElementById('next-round-input').value = '';
};

window.resetNextRoundLock = () => {
  document.getElementById('queued-next-label').textContent = 'None (Auto Algorithm)';
  const now = getAdminNow();
  const active = computeAdminCurrentRound(now);
  if (active) {
    const nextId = 'AVS_' + (active.roundId + 1);
    delete adminOverridesMap[active.sessionId];
    delete adminOverridesMap[nextId];
    localStorage.setItem('aviator_session_overrides', JSON.stringify(adminOverridesMap));
    if (isFirebaseConnected && db) {
      db.ref('aviator_overrides/' + active.sessionId).remove();
      db.ref('aviator_overrides/' + nextId).remove();
      db.ref('aviator_instant_crash').remove();
    }
  }
};

window.addPlayerBalance = () => {
  const mobile = document.getElementById('player-mobile-input').value.trim();
  const addAmt = parseFloat(document.getElementById('player-bal-input').value);
  if (!mobile || isNaN(addAmt) || addAmt <= 0) {
    (window.apexShowAlert || alert)('Enter valid 10-digit Mobile and Amount');
    return;
  }

  if (isFirebaseConnected && db) {
    db.ref('aviator_users/' + mobile).transaction(user => {
      if (user) {
        user.balance = (parseFloat(user.balance) || 0) + addAmt;
        user.remainingWager = (parseFloat(user.remainingWager) || 0) + addAmt;
      }
      return user;
    }).catch(err => (window.apexShowAlert || alert)('Firebase Error: ' + err.message));
  }

  const users = JSON.parse(localStorage.getItem('aviator_registered_users') || '{}');
  if (users[mobile]) {
    users[mobile].balance = (parseFloat(users[mobile].balance) || 0) + addAmt;
    users[mobile].remainingWager = (parseFloat(users[mobile].remainingWager) || 0) + addAmt;
    localStorage.setItem('aviator_registered_users', JSON.stringify(users));
  }

  const cur = JSON.parse(localStorage.getItem('aviator_current_user') || 'null');
  if (cur && cur.mobile === mobile) {
    cur.balance = (parseFloat(cur.balance) || 0) + addAmt;
    cur.remainingWager = (parseFloat(cur.remainingWager) || 0) + addAmt;
    localStorage.setItem('aviator_current_user', JSON.stringify(cur));
  }

  (window.apexShowAlert || alert)(`Added ₹${addAmt} to ${mobile} (+₹${addAmt} play requirement)`);
};

window.saveUpiSetting = () => {
  const upi = document.getElementById('upi-setting-input').value.trim();
  if (isFirebaseConnected && db) {
    db.ref('aviator_settings/upiId').set(upi)
      .then(() => (window.apexShowAlert || alert)('UPI ID Saved!'))
      .catch(err => (window.apexShowAlert || alert)('Firebase Error: ' + err.message));
  } else {
    (window.apexShowAlert || alert)('UPI ID Saved Locally!');
  }
};

window.processTxn = (id, status, mobile, type, amount) => {
  const remarkInput = document.getElementById('remark-' + id);
  const remarkText = remarkInput ? remarkInput.value.trim() : '';

  if (isFirebaseConnected && db) {
    const patchPayload = { status };
    if (remarkText) patchPayload.remark = remarkText;
    db.ref('aviator_txns/' + id).update(patchPayload);
    if (status === 'Approved' && type === 'deposit') {
      db.ref('aviator_users/' + mobile).transaction(u => {
        if (u) {
          u.balance = (parseFloat(u.balance) || 0) + amount;
          u.remainingWager = (parseFloat(u.remainingWager) || 0) + amount;
        }
        return u;
      });
    } else if (status === 'Rejected' && type === 'withdraw') {
      db.ref('aviator_users/' + mobile + '/balance').transaction(c => (parseFloat(c) || 0) + amount);
    }
  }

  const list = JSON.parse(localStorage.getItem('aviator_txns') || '[]');
  const updated = list.map(t => {
    if (t.id === id) {
      t.status = status;
      if (remarkText) t.remark = remarkText;
    }
    return t;
  });
  localStorage.setItem('aviator_txns', JSON.stringify(updated));

  const users = JSON.parse(localStorage.getItem('aviator_registered_users') || '{}');
  if (users[mobile]) {
    if (status === 'Approved' && type === 'deposit') {
      users[mobile].balance = (parseFloat(users[mobile].balance) || 0) + amount;
      users[mobile].remainingWager = (parseFloat(users[mobile].remainingWager) || 0) + amount;
    } else if (status === 'Rejected' && type === 'withdraw') {
      users[mobile].balance = (parseFloat(users[mobile].balance) || 0) + amount;
    }
    localStorage.setItem('aviator_registered_users', JSON.stringify(users));
  }

  const cur = JSON.parse(localStorage.getItem('aviator_current_user') || 'null');
  if (cur && cur.mobile === mobile) {
    if (status === 'Approved' && type === 'deposit') {
      cur.balance = (parseFloat(cur.balance) || 0) + amount;
      cur.remainingWager = (parseFloat(cur.remainingWager) || 0) + amount;
    } else if (status === 'Rejected' && type === 'withdraw') {
      cur.balance = (parseFloat(cur.balance) || 0) + amount;
    }
    localStorage.setItem('aviator_current_user', JSON.stringify(cur));
  }

  if (!isFirebaseConnected) renderTxnRows(updated);
};

function renderTxnRows(list) {
  const tbody = document.getElementById('txn-table-body');
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-zinc-500">No requests yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(t => `
    <tr>
      <td class="p-3 font-mono text-zinc-300">${t.mobile} <span class="text-zinc-500">(${t.name || ''})</span></td>
      <td class="p-3 font-bold uppercase ${t.type === 'deposit' ? 'text-emerald-400' : 'text-amber-400'}">${t.type}</td>
      <td class="p-3 font-bold text-white">₹${t.amount.toFixed(2)}</td>
      <td class="p-3 font-mono text-cyan-300">${t.reference}</td>
      <td class="p-3">
        <div>${t.status}</div>
        ${t.remark ? `<div class="text-[10px] text-cyan-300 mt-0.5">Remark: ${t.remark}</div>` : ''}
      </td>
      <td class="p-3 text-right">
        ${t.status === 'Pending'
          ? `<div class="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-1.5">
               <input id="remark-${t.id}" type="text" value="${t.remark || ''}" placeholder="Add remark..." class="h-7 px-2 rounded bg-[#09090b] border border-white/15 text-[11px] text-white w-28" />
               <div class="flex items-center gap-1">
                 <button onclick="processTxn('${t.id}','Approved','${t.mobile}','${t.type}',${t.amount})" class="px-2.5 py-1 rounded bg-emerald-500 text-black font-bold">Approve</button>
                 <button onclick="processTxn('${t.id}','Rejected','${t.mobile}','${t.type}',${t.amount})" class="px-2.5 py-1 rounded bg-rose-600 text-white font-bold">Reject</button>
               </div>
             </div>`
          : `<span class="text-zinc-500 font-semibold">${t.status}</span>`}
      </td>
    </tr>
  `).join('');
}

function loadTransactions() {
  if (isFirebaseConnected && db) {
    db.ref('aviator_txns').on('value', snap => {
      const list = [];
      snap.forEach(c => { list.unshift(c.val()); });
      renderTxnRows(list);
    });
  } else {
    const list = JSON.parse(localStorage.getItem('aviator_txns') || '[]');
    renderTxnRows(list);
  }
}

if (sessionStorage.getItem('aviator_admin_ok') === 'true') {
  initAdminDashboard();
}
lucide.createIcons();


let pendingUploadedQrDataUrl = "";

function compressImageToDataUrl(file, maxSize = 520, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let w = img.width;
        let h = img.height;
        if (w > maxSize || h > maxSize) {
          if (w > h) {
            h = Math.round((h * maxSize) / w);
            w = maxSize;
          } else {
            w = Math.round((w * maxSize) / h);
            h = maxSize;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

window.previewAdminQrFile = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    pendingUploadedQrDataUrl = await compressImageToDataUrl(file, 520, 0.82);
    const imgEl = document.getElementById("admin-qr-preview");
    const phEl = document.getElementById("admin-qr-placeholder");
    if (imgEl && phEl) {
      imgEl.src = pendingUploadedQrDataUrl;
      imgEl.classList.remove("hidden");
      phEl.classList.add("hidden");
    }
  } catch (e) {
    (window.apexShowAlert || alert)("Could not read image: " + e.message);
  }
};

window.saveUploadedQrImage = () => {
  const tier = document.getElementById("qr-tier-select")?.value || "default";
  if (!pendingUploadedQrDataUrl) {
    (window.apexShowAlert || alert)("Please choose a QR image first!");
    return;
  }
  const dbPath = tier === "default" ? "aviator_settings/qrImage" : `aviator_settings/qrByAmount/${tier}`;
  const localMap = JSON.parse(localStorage.getItem("aviator_qr_map") || "{}");
  localMap[tier] = pendingUploadedQrDataUrl;
  localStorage.setItem("aviator_qr_map", JSON.stringify(localMap));

  if (isFirebaseConnected && db) {
    db.ref(dbPath).set(pendingUploadedQrDataUrl)
      .then(() => (window.apexShowAlert || alert)(`QR saved (${tier === "default" ? "Default" : "₹" + tier})!`))
      .catch(err => (window.apexShowAlert || alert)("Firebase Save Error: " + err.message));
  } else {
    (window.apexShowAlert || alert)(`QR saved locally (${tier === "default" ? "Default" : "₹" + tier})!`);
  }
};
