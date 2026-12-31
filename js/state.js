// =========================================================================
// 1. UTILITÀ, ICONE SVG, TOAST & AUDIO SINTETIZZATO
// =========================================================================
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function computeRankFromWins(wins) { return Math.max(1, Math.floor((wins || 0) / 3) + 1); }
function lerpAngle(a, b, t) {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function renderStatBlocks(val, activeColor) {
  const filled = clamp(Math.round(val), 1, 5);
  let html = '<div class="flex items-center justify-center gap-1 mt-1.5">';
  for (let i = 1; i <= 5; i++) {
    const bg = i <= filled ? activeColor : '#1e293b';
    html += `<span class="flex-1 h-3.5 rounded-sm border-2 border-[#090d1a]" style="background:${bg};"></span>`;
  }
  html += '</div>';
  return html;
}

function renderCharStatsHtml(ch) {
  return `
    <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-2 text-center">
      <div class="text-[11px] font-black text-emerald-300 tracking-wide">VITA</div>
      ${renderStatBlocks(ch.hpRating, '#22c55e')}
    </div>
    <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-2 text-center">
      <div class="text-[11px] font-black text-sky-300 tracking-wide">VELOCITÀ</div>
      ${renderStatBlocks(ch.speedRating, '#38bdf8')}
    </div>
  `;
}

let toastTimer = null;
function showToast(html) {
  const box = document.getElementById('toastBox');
  if (!box) return;
  box.innerHTML = html;
  box.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.classList.add('hidden'); }, 2800);
}

const MUTE_KEY = 'herobot_muted_v1';
let audioCtx = null;
let masterGain = null;
let isMuted = false;
try { isMuted = localStorage.getItem(MUTE_KEY) === '1'; } catch (_) {}

function updateMuteUI() {
  const btn = document.getElementById('muteBtn');
  if (btn) {
    btn.textContent = isMuted ? '🔇' : '🔊';
    btn.classList.toggle('bg-emerald-500', !isMuted);
    btn.classList.toggle('bg-slate-600', isMuted);
  }
  const pauseBtn = document.getElementById('pauseMuteBtn');
  if (pauseBtn) {
    pauseBtn.textContent = isMuted ? '🔇 AUDIO OFF' : '🔊 AUDIO ON';
    pauseBtn.classList.toggle('bg-emerald-500', !isMuted);
    pauseBtn.classList.toggle('bg-slate-600', isMuted);
  }
}

function initAudio() {
  if (isMuted) return;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(1, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  if (masterGain && audioCtx) masterGain.gain.setValueAtTime(1, audioCtx.currentTime);
}

function toggleMute() {
  isMuted = !isMuted;
  try { localStorage.setItem(MUTE_KEY, isMuted ? '1' : '0'); } catch (_) {}
  if (audioCtx) {
    if (masterGain) masterGain.gain.setValueAtTime(isMuted ? 0 : 1, audioCtx.currentTime);
    if (isMuted && audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
    else if (!isMuted && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  }
  updateMuteUI();
  document.getElementById('muteBtn')?.blur();
  document.getElementById('pauseMuteBtn')?.blur();
}

function playSound(type) {
  if (isMuted) return;
  try {
    initAudio();
    if (!audioCtx || !masterGain || isMuted) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(masterGain);
    if (type === 'click') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(520, now); osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
      gain.gain.setValueAtTime(0.08, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07); osc.start(now); osc.stop(now + 0.07);
    } else if (type === 'shoot') {
      osc.type = 'square'; osc.frequency.setValueAtTime(540, now); osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
      gain.gain.setValueAtTime(0.06, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09); osc.start(now); osc.stop(now + 0.09);
    } else if (type === 'heavy') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(190, now); osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);
      gain.gain.setValueAtTime(0.11, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17); osc.start(now); osc.stop(now + 0.17);
    } else if (type === 'hit') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(260, now); osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
      gain.gain.setValueAtTime(0.09, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09); osc.start(now); osc.stop(now + 0.09);
    } else if (type === 'dash') {
      osc.type = 'sine'; osc.frequency.setValueAtTime(260, now); osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
      gain.gain.setValueAtTime(0.08, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13); osc.start(now); osc.stop(now + 0.13);
    } else if (type === 'super') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(240, now); osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);
      gain.gain.setValueAtTime(0.1, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28); osc.start(now); osc.stop(now + 0.28);
    } else if (type === 'win') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(440, now); osc.frequency.setValueAtTime(554, now + 0.09); osc.frequency.setValueAtTime(659, now + 0.18);
      gain.gain.setValueAtTime(0.1, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34); osc.start(now); osc.stop(now + 0.34);
    } else if (type === 'lose') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(280, now); osc.frequency.exponentialRampToValueAtTime(110, now + 0.25);
      gain.gain.setValueAtTime(0.09, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28); osc.start(now); osc.stop(now + 0.28);
    } else if (type === 'explosion') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(145, now); osc.frequency.exponentialRampToValueAtTime(32, now + 0.42);
      gain.gain.setValueAtTime(0.18, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45); osc.start(now); osc.stop(now + 0.45);
    } else if (type === 'slotTick') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(720, now); osc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
      gain.gain.setValueAtTime(0.045, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036); osc.start(now); osc.stop(now + 0.036);
    }
  } catch (_) {}
}

// =========================================================================
// 3. STATO DI GIOCO
// =========================================================================
let manualControlModeOverride = false;

function createInitialCharProgress() {
  const p = {};
  for (const id of Object.keys(CHARACTERS)) p[id] = { level: 1, xp: 0 };
  return p;
}
function createInitialCharOverrides() {
  const o = {};
  for (const id of Object.keys(CHARACTERS)) o[id] = null;
  return o;
}
const REQUIRED_MOD_SLOTS = ['leftArm', 'rightArm', 'legs', 'core'];
const SLOT_NAMES_IT = {
  leftArm: 'Braccio SX',
  rightArm: 'Braccio DX',
  legs: 'Gambe',
  core: 'Nucleo',
  override: 'Override'
};
const SLOT_ICONS_IT = {
  leftArm: '🔫',
  rightArm: '🔫',
  legs: '👟',
  core: '🛡️',
  override: '⚡'
};
function createEmptyLoadout() {
  return { leftArm: null, rightArm: null, legs: null, core: null };
}
function createInitialCharLoadouts() {
  const out = {};
  for (const id of Object.keys(CHARACTERS)) out[id] = createEmptyLoadout();
  return out;
}
function getCharLoadout(charId) {
  const id = CHARACTERS[charId] ? charId : 'brawler';
  if (!state.charLoadouts) state.charLoadouts = createInitialCharLoadouts();
  if (!state.charLoadouts[id]) state.charLoadouts[id] = createEmptyLoadout();
  return state.charLoadouts[id];
}
function getMissingModSlots(charId) {
  const l = getCharLoadout(charId);
  return REQUIRED_MOD_SLOTS.filter(k => !l[k] || !ITEMS[l[k]]);
}
function isHerobotReadyForBattle(charId) {
  return getMissingModSlots(charId).length === 0;
}
function getItemEquipLocations(itemId) {
  const locs = [];
  for (const charId of Object.keys(CHARACTERS)) {
    const l = getCharLoadout(charId);
    for (const slotKey of REQUIRED_MOD_SLOTS) {
      if (l[slotKey] === itemId) locs.push({ charId, slotKey });
    }
    if (state.charOverrides && state.charOverrides[charId] === itemId) {
      locs.push({ charId, slotKey: 'override' });
    }
  }
  return locs;
}
function getModSellInfo(itemId) {
  const owned = Math.max(0, Math.floor((state.inventory && state.inventory[itemId]) || 0));
  const equipped = getItemEquipLocations(itemId).length;
  const minKeep = Math.max(1, equipped);
  const maxSellable = Math.max(0, owned - minKeep);
  return { owned, equipped, minKeep, maxSellable };
}
function createInitialKillsByChar() {
  const k = {};
  for (const id of Object.keys(CHARACTERS)) k[id] = 0;
  return k;
}
function isChallengeStepClaimed(chId, stepIdx) {
  if (state.claimedChallenges.includes(`${chId}_s${stepIdx}`)) return true;
  if (stepIdx === 0 && state.claimedChallenges.includes(chId)) return true;
  return false;
}
function getChallengeStatus(c) {
  const totalSteps = c.steps.length;
  let stepIdx = 0;
  while (stepIdx < totalSteps && isChallengeStepClaimed(c.id, stepIdx)) stepIdx++;
  const allClaimed = stepIdx >= totalSteps;
  const activeIdx = allClaimed ? totalSteps - 1 : stepIdx;
  const step = c.steps[activeIdx];
  const rawVal = c.getVal(state);
  const val = Math.min(step.target, rawVal);
  const canClaim = !allClaimed && rawVal >= step.target;
  return { stepIdx: activeIdx, totalSteps, step, val, rawVal, allClaimed, canClaim };
}
function getXpForNextLevel(level) { return 60 + (level - 1) * 35; }
function getCharProgress(charId) {
  if (!state.charProgress) state.charProgress = createInitialCharProgress();
  if (!state.charProgress[charId]) state.charProgress[charId] = { level: 1, xp: 0 };
  return state.charProgress[charId];
}
function getEffectiveOverride(charId) {
  const ch = CHARACTERS[charId] || CHARACTERS.brawler;
  const prog = getCharProgress(charId);
  if (prog.level >= MAX_CHAR_LEVEL) {
    const customOv = state.charOverrides ? state.charOverrides[charId] : null;
    if (customOv && ITEMS[customOv]?.slot === 'override' && (state.inventory[customOv] || 0) > 0) return customOv;
  }
  return ch.defaultSuper;
}
function isCustomOverrideActive(charId) {
  const prog = getCharProgress(charId);
  if (prog.level < MAX_CHAR_LEVEL) return false;
  const customOv = state.charOverrides ? state.charOverrides[charId] : null;
  return !!(customOv && ITEMS[customOv]?.slot === 'override' && (state.inventory[customOv] || 0) > 0);
}
function addCharXp(charId, amount) {
  const prog = getCharProgress(charId);
  const startLevel = prog.level;
  if (prog.level >= MAX_CHAR_LEVEL) {
    prog.xp = 0;
    return { gained: 0, startLevel, newLevel: MAX_CHAR_LEVEL, leveledUp: false, unlockedOverride: false };
  }
  prog.xp += amount;
  while (prog.level < MAX_CHAR_LEVEL) {
    const needed = getXpForNextLevel(prog.level);
    if (prog.xp >= needed) { prog.xp -= needed; prog.level += 1; } else break;
  }
  if (prog.level >= MAX_CHAR_LEVEL) { prog.level = MAX_CHAR_LEVEL; prog.xp = 0; }
  return { gained: amount, startLevel, newLevel: prog.level, leveledUp: prog.level > startLevel, unlockedOverride: startLevel < MAX_CHAR_LEVEL && prog.level >= MAX_CHAR_LEVEL };
}
function renderCharLevelHtml(charId, opts = {}) {
  const prog = getCharProgress(charId);
  const isMax = prog.level >= MAX_CHAR_LEVEL;
  const needed = getXpForNextLevel(prog.level);
  const pct = isMax ? 100 : clamp(Math.round((prog.xp / needed) * 100), 0, 100);
  const rightLabel = isMax
    ? (opts.hideMaxOverrideMsg ? '' : 'MAX • OVERRIDE SBLOCCATO')
    : `${prog.xp} / ${needed} XP`;
  return `
    <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-3 py-2 text-left">
      <div class="flex items-center justify-between text-[11px] font-black mb-1">
        <span class="text-yellow-300">⭐ LIVELLO ${prog.level} / ${MAX_CHAR_LEVEL}</span>
        ${rightLabel ? `<span class="${isMax ? 'text-amber-300' : 'text-slate-300'}">${rightLabel}</span>` : ''}
      </div>
      <div class="w-full h-2.5 bg-slate-800 rounded-full border-2 border-[#090d1a] overflow-hidden">
        <div class="h-full ${isMax ? 'bg-amber-400' : 'bg-sky-400'}" style="width:${pct}%"></div>
      </div>
    </div>
  `;
}
let pendingStarterMigrationSave = false;

function getCharDefaultLoadout(charId) {
  const ch = CHARACTERS[charId];
  return (ch && ch.defaultLoadout) ? ch.defaultLoadout : null;
}

function unlockCharacterWithStarterSet(charId) {
  const ch = CHARACTERS[charId];
  if (!ch) return false;
  if (!state.unlockedChars.includes(charId)) {
    state.unlockedChars.push(charId);
  }
  if (!Array.isArray(state.claimedCharStarterSets)) {
    state.claimedCharStarterSets = [];
  }
  if (state.claimedCharStarterSets.includes(charId)) return false;

  const def = getCharDefaultLoadout(charId);
  const loadout = getCharLoadout(charId);
  if (def) {
    for (const slotKey of REQUIRED_MOD_SLOTS) {
      const itemId = def[slotKey];
      if (!itemId || !ITEMS[itemId]) continue;
      state.inventory[itemId] = (state.inventory[itemId] || 0) + 1;
      loadout[slotKey] = itemId;
    }
  }
  state.claimedCharStarterSets.push(charId);
  return true;
}

function createInitialState() {
  const inventory = {};
  const charLoadouts = createInitialCharLoadouts();
  const starterUnlocked = ['brawler', 'kat'];
  for (const cid of starterUnlocked) {
    const def = getCharDefaultLoadout(cid);
    if (!def) continue;
    for (const slotKey of REQUIRED_MOD_SLOTS) {
      const itemId = def[slotKey];
      if (!itemId || !ITEMS[itemId]) continue;
      inventory[itemId] = (inventory[itemId] || 0) + 1;
      charLoadouts[cid][slotKey] = itemId;
    }
  }
  return {
    coins: 150, wins: 0, fastWins: 0, highHpWins: 0, packsOpened: 0,
    killsByChar: createInitialKillsByChar(),
    selectedChar: 'brawler', unlockedChars: [...starterUnlocked], claimedChallenges: [],
    claimedCharStarterSets: [...starterUnlocked],
    inventory, charProgress: createInitialCharProgress(), charOverrides: createInitialCharOverrides(),
    charLoadouts,
    keybinds: { ...DEFAULT_KEYBINDS }, controlMode: detectDeviceControlMode(),
    mobileLayout: cloneDefaultMobileLayout(),
    quality3d: 'hd'
  };
}
function mergeSavedState(saved) {
  const base = createInitialState();
  if (!saved || typeof saved !== 'object') return base;
  let migratedLegacyMod = false;
  const mergedInventory = {};
  if (saved.inventory && typeof saved.inventory === 'object') {
    for (const [rawId, qty] of Object.entries(saved.inventory)) {
      const id = rawId === 'agile_boots' ? 'feline_paws' : rawId;
      if (rawId === 'agile_boots') migratedLegacyMod = true;
      if (ITEMS[id] && typeof qty === 'number') {
        const cleanQty = Math.max(0, Math.floor(qty));
        if (cleanQty > 0) mergedInventory[id] = (mergedInventory[id] || 0) + cleanQty;
      }
    }
  }
  const unlockedChars = Array.isArray(saved.unlockedChars) ? Array.from(new Set(['brawler', 'kat', ...saved.unlockedChars.filter(c => CHARACTERS[c])])) : base.unlockedChars;
  const mergedCharProgress = createInitialCharProgress();
  if (saved.charProgress && typeof saved.charProgress === 'object') {
    for (const id of Object.keys(CHARACTERS)) {
      const cp = saved.charProgress[id];
      if (cp && typeof cp === 'object') {
        const lvl = clamp(Math.floor(Number(cp.level) || 1), 1, MAX_CHAR_LEVEL);
        const xp = lvl >= MAX_CHAR_LEVEL ? 0 : Math.max(0, Math.floor(Number(cp.xp) || 0));
        mergedCharProgress[id] = { level: lvl, xp };
      }
    }
  }
  const usedModCounts = {};
  const canClaimMod = (itemId) => {
    const owned = mergedInventory[itemId] || 0;
    const used = usedModCounts[itemId] || 0;
    if (used < owned) {
      usedModCounts[itemId] = used + 1;
      return true;
    }
    return false;
  };
  const mergedCharOverrides = createInitialCharOverrides();
  if (saved.charOverrides && typeof saved.charOverrides === 'object') {
    for (const id of Object.keys(CHARACTERS)) {
      const ov = saved.charOverrides[id];
      if (ov && ITEMS[ov]?.slot === 'override' && canClaimMod(ov)) mergedCharOverrides[id] = ov;
    }
  }
  const mergedCharLoadouts = createInitialCharLoadouts();
  if (saved.charLoadouts && typeof saved.charLoadouts === 'object') {
    for (const id of Object.keys(CHARACTERS)) {
      const cl = saved.charLoadouts[id];
      if (!cl || typeof cl !== 'object') continue;
      for (const slotKey of REQUIRED_MOD_SLOTS) {
        const expectedSlot = (slotKey === 'leftArm' || slotKey === 'rightArm') ? 'arm' : slotKey;
        const rawItemId = cl[slotKey];
        const itemId = rawItemId === 'agile_boots' ? 'feline_paws' : rawItemId;
        if (rawItemId === 'agile_boots') migratedLegacyMod = true;
        if (itemId && ITEMS[itemId]?.slot === expectedSlot && canClaimMod(itemId)) {
          mergedCharLoadouts[id][slotKey] = itemId;
        }
      }
    }
  }

  // Allineamento set iniziale per tutti gli account (garantisce 1x delle MOD del set ed equipaggia gli slot vuoti)
  const mergedClaimedStarterSets = Array.isArray(saved.claimedCharStarterSets)
    ? Array.from(new Set(saved.claimedCharStarterSets.filter(c => CHARACTERS[c])))
    : [];
  let migratedStarterSet = false;
  for (const charId of unlockedChars) {
    if (mergedClaimedStarterSets.includes(charId)) continue;
    const def = getCharDefaultLoadout(charId);
    if (def) {
      for (const slotKey of REQUIRED_MOD_SLOTS) {
        const itemId = def[slotKey];
        if (!itemId || !ITEMS[itemId]) continue;
        if ((mergedInventory[itemId] || 0) < 1) {
          mergedInventory[itemId] = 1;
        }
        if (!mergedCharLoadouts[charId][slotKey]) {
          const used = usedModCounts[itemId] || 0;
          if (used >= (mergedInventory[itemId] || 0)) {
            mergedInventory[itemId] = used + 1;
          }
          mergedCharLoadouts[charId][slotKey] = itemId;
          usedModCounts[itemId] = used + 1;
        }
      }
    }
    mergedClaimedStarterSets.push(charId);
    migratedStarterSet = true;
  }
  if (migratedStarterSet || migratedLegacyMod) {
    pendingStarterMigrationSave = true;
  }

  const mergedKillsByChar = createInitialKillsByChar();
  if (saved.killsByChar && typeof saved.killsByChar === 'object') {
    for (const id of Object.keys(CHARACTERS)) {
      const k = Number(saved.killsByChar[id]);
      if (!Number.isNaN(k) && k > 0) mergedKillsByChar[id] = Math.floor(k);
    }
  }
  const mergedMobileLayout = cloneDefaultMobileLayout();
  if (saved.mobileLayout && typeof saved.mobileLayout === 'object') {
    for (const key of Object.keys(mergedMobileLayout)) {
      const item = saved.mobileLayout[key];
      if (item && typeof item.x === 'number' && typeof item.y === 'number') {
        mergedMobileLayout[key] = {
          x: clamp(item.x, 6, 94), y: clamp(item.y, 10, 94),
          scale: typeof item.scale === 'number' ? clamp(item.scale, 0.6, 1.6) : 1.0,
          opacity: typeof item.opacity === 'number' ? clamp(item.opacity, 0.2, 1.0) : 0.9
        };
      }
    }
  }
  const selectedChar = unlockedChars.includes(saved.selectedChar) ? saved.selectedChar : base.selectedChar;
  return {
    coins: typeof saved.coins === 'number' ? saved.coins : base.coins,
    wins: typeof saved.wins === 'number' ? saved.wins : base.wins,
    fastWins: typeof saved.fastWins === 'number' ? saved.fastWins : base.fastWins,
    highHpWins: typeof saved.highHpWins === 'number' ? saved.highHpWins : base.highHpWins,
    packsOpened: typeof saved.packsOpened === 'number' ? saved.packsOpened : base.packsOpened,
    killsByChar: mergedKillsByChar, selectedChar, unlockedChars,
    claimedChallenges: Array.isArray(saved.claimedChallenges) ? saved.claimedChallenges.filter(id => id !== 'win_3' && !String(id).startsWith('win_3_s')) : [],
    claimedCharStarterSets: mergedClaimedStarterSets,
    inventory: mergedInventory, charProgress: mergedCharProgress, charOverrides: mergedCharOverrides,
    charLoadouts: mergedCharLoadouts, keybinds: { ...DEFAULT_KEYBINDS, ...(saved.keybinds || {}) },
    controlMode: (manualControlModeOverride && typeof state !== 'undefined') ? state.controlMode : detectDeviceControlMode(),
    mobileLayout: mergedMobileLayout,
    quality3d: saved.quality3d === 'mobile' ? 'mobile' : 'hd'
  };
}

let state = createInitialState();
let currentView = 'lobby';
let selectedDifficulty = 'normal';
let selectedBattleMode = '1v1';
let selectedGameType = 'elimination';
let selectedGarageSlot = 'leftArm';
let battlePaused = false;

function saveState() {
  pendingStarterMigrationSave = false;
  if (window.CloudStorage) window.CloudStorage.save(state);
}
