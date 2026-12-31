// =========================================================================
// 5. INPUT & ACCOUNT
// =========================================================================
const activeInputs = new Set();
const mobileActions = new Set();
const mobileMove = { x: 0, y: 0 };
const bufferedActions = { leftArm: 0, rightArm: 0, stolenArm: 0, legs: 0, core: 0, override: 0 };
function queueBattleAction(action, duration = 0.18) {
  if (action in bufferedActions) {
    bufferedActions[action] = Math.max(bufferedActions[action], duration);
  }
}
function clearBufferedActions() {
  for (const k in bufferedActions) bufferedActions[k] = 0;
}
const mobileAim = {
  leftArm: { active: false, manual: false, angle: -Math.PI / 2, mag: 0, pointerId: null, seq: 0 },
  rightArm: { active: false, manual: false, angle: -Math.PI / 2, mag: 0, pointerId: null, seq: 0 },
  stolenArm: { active: false, manual: false, angle: -Math.PI / 2, mag: 0, pointerId: null, seq: 0 }
};
let mobileAimSeq = 0;

const pcMouse = {
  inside: false,
  ndcX: 0,
  ndcY: 0,
  arenaX: ARENA_W / 2,
  arenaY: ARENA_H / 2,
  hasAim: false
};

function updatePcMouseFromClient(clientX, clientY) {
  const frame = document.getElementById('arenaViewportFrame');
  if (!frame) return;
  const rect = frame.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  pcMouse.ndcX = clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1.25, 1.25);
  pcMouse.ndcY = clamp(-((clientY - rect.top) / rect.height) * 2 + 1, -1.25, 1.25);
  pcMouse.inside = true;
  pcMouse.hasAim = true;
}

function resetAimControls() {
  ['leftArm', 'rightArm', 'stolenArm'].forEach(slot => {
    mobileAim[slot].active = false;
    mobileAim[slot].manual = false;
    mobileAim[slot].mag = 0;
    mobileAim[slot].pointerId = null;
    const pad = document.getElementById(`mpad-${slot}`);
    const knob = document.getElementById(`mknob-${slot}`);
    if (pad) pad.classList.remove('aiming', 'manual');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  });
}
let listeningAction = null;
let selectedMobileCtrl = 'joystick';
let authModalTab = 'login';

function formatKeyCode(code) {
  if (!code) return '-';
  if (code === 'Space') return 'SPAZIO';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Mouse0') return 'MOUSE SX';
  if (code === 'Mouse1') return 'MOUSE CENTRO';
  if (code === 'Mouse2') return 'MOUSE DX';
  if (code.startsWith('Mouse')) return 'MOUSE ' + code.slice(5);
  return code.toUpperCase();
}

function startListeningKeybind(actionKey) { listeningAction = actionKey; renderSettings(); }
function assignKeybind(code) {
  if (!listeningAction) return;
  state.keybinds[listeningAction] = code;
  listeningAction = null;
  saveState(); playSound('click'); renderSettings();
  showToast(`✅ Comando assegnato: <b>${formatKeyCode(code)}</b>`);
}
function resetKeybinds() {
  state.keybinds = { ...DEFAULT_KEYBINDS };
  listeningAction = null;
  saveState(); playSound('click'); renderSettings();
  showToast('↺ Comandi PC ripristinati!');
}
function isActionActive(action) {
  return activeInputs.has(state.keybinds[action]) || mobileActions.has(action);
}

window.addEventListener('keydown', (e) => {
  if (listeningAction) {
    e.preventDefault();
    if (e.code === 'Escape') { listeningAction = null; renderSettings(); return; }
    assignKeybind(e.code); return;
  }
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (e.code === 'Escape') {
    const mModal = document.getElementById('missingModsModal');
    if (mModal && !mModal.classList.contains('hidden')) {
      e.preventDefault();
      closeMissingModsModal();
      return;
    }
    const tModal = document.getElementById('modTransferModal');
    if (tModal && !tModal.classList.contains('hidden')) {
      e.preventDefault();
      closeModTransferModal();
      return;
    }
    const gModal = document.getElementById('garageModModal');
    if (gModal && !gModal.classList.contains('hidden')) {
      e.preventDefault();
      closeGarageModModal();
      return;
    }
  }
  if (currentView === 'battle') {
    if (e.code === 'Escape' && battleState && !battleState.ended) {
      e.preventDefault();
      if (battlePaused) resumeBattleFromPause(); else openBattlePauseModal();
      return;
    }
    if (battlePaused) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    const firstPress = !activeInputs.has(e.code);
    activeInputs.add(e.code);
    if (firstPress) {
      if (e.code === state.keybinds.leftArm) queueBattleAction('leftArm', 0.16);
      if (e.code === state.keybinds.rightArm) queueBattleAction('rightArm', 0.16);
      if (e.code === state.keybinds.stolenArm) queueBattleAction('stolenArm', 0.16);
      const canActNow = battleState && !battleState.ended && battleState.countdown <= 0 && battleState.player.hp > 0;
      if (e.code === state.keybinds.legs) { if (!canActNow || !activateLegs(battleState.player)) queueBattleAction('legs', 0.18); }
      if (e.code === state.keybinds.core) { if (!canActNow || !activateCore(battleState.player)) queueBattleAction('core', 0.18); }
      if (e.code === state.keybinds.override) { if (!canActNow || !activateOverride(battleState.player)) queueBattleAction('override', 0.18); }
    }
  }
});
window.addEventListener('keyup', (e) => activeInputs.delete(e.code));
window.addEventListener('mousemove', (e) => {
  if (currentView !== 'battle' || battlePaused || state.controlMode !== 'pc') return;
  updatePcMouseFromClient(e.clientX, e.clientY);
});
window.addEventListener('mousedown', (e) => {
  if (listeningAction) { e.preventDefault(); assignKeybind(`Mouse${e.button}`); return; }
  if (currentView === 'battle' && !battlePaused && state.controlMode === 'pc') {
    if (e.target && e.target.closest('button')) return;
    updatePcMouseFromClient(e.clientX, e.clientY);
    const code = `Mouse${e.button}`;
    const firstPress = !activeInputs.has(code);
    activeInputs.add(code);
    if (firstPress) {
      if (code === state.keybinds.leftArm) queueBattleAction('leftArm', 0.16);
      if (code === state.keybinds.rightArm) queueBattleAction('rightArm', 0.16);
      if (code === state.keybinds.stolenArm) queueBattleAction('stolenArm', 0.16);
      const canActNow = battleState && !battleState.ended && battleState.countdown <= 0 && battleState.player.hp > 0;
      if (code === state.keybinds.legs) { if (!canActNow || !activateLegs(battleState.player)) queueBattleAction('legs', 0.18); }
      if (code === state.keybinds.core) { if (!canActNow || !activateCore(battleState.player)) queueBattleAction('core', 0.18); }
      if (code === state.keybinds.override) { if (!canActNow || !activateOverride(battleState.player)) queueBattleAction('override', 0.18); }
    }
  }
});
window.addEventListener('mouseup', (e) => activeInputs.delete(`Mouse${e.button}`));
window.addEventListener('contextmenu', (e) => { if (currentView === 'battle' || listeningAction) e.preventDefault(); });
window.addEventListener('blur', () => {
  activeInputs.clear();
  mobileActions.clear();
  clearBufferedActions();
  mobileMove.x = 0;
  mobileMove.y = 0;
  resetAimControls();
  if (typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
});

function updateAccountUI() {
  const nameEl = document.getElementById('accountNameLabel');
  const subEl = document.getElementById('accountSubLabel');
  const info = window.CloudStorage ? window.CloudStorage.getAccountInfo() : null;
  if (nameEl && subEl) {
    if (info) {
      nameEl.textContent = info.username.toUpperCase();
      subEl.textContent = 'ONLINE';
      subEl.classList.remove('text-slate-300');
      subEl.classList.add('text-emerald-300');
    } else {
      nameEl.textContent = 'OSPITE';
      subEl.textContent = 'ACCEDI';
      subEl.classList.remove('text-emerald-300');
      subEl.classList.add('text-slate-300');
    }
  }
}

function handleProfileCardClick() {
  const info = window.CloudStorage ? window.CloudStorage.getAccountInfo() : null;
  if (info) {
    const modal = document.getElementById('logoutConfirmModal');
    const userEl = document.getElementById('logoutConfirmUser');
    if (userEl) userEl.textContent = info.username;
    if (modal) modal.classList.remove('hidden');
  } else {
    openAuthModal();
  }
}
function closeLogoutConfirmModal() { document.getElementById('logoutConfirmModal')?.classList.add('hidden'); }

function openAuthModal() {
  const modal = document.getElementById('authModal');
  const loggedBox = document.getElementById('authLoggedInBox');
  const formBox = document.getElementById('authFormBox');
  const errBox = document.getElementById('authErrorMsg');
  if (!modal) return;
  if (errBox) errBox.classList.add('hidden');
  const info = window.CloudStorage ? window.CloudStorage.getAccountInfo() : null;
  if (info) {
    loggedBox.classList.remove('hidden');
    formBox.classList.add('hidden');
    document.getElementById('authUserLabel').textContent = info.username;
    document.getElementById('authProviderLabel').textContent = info.type === 'google'
      ? `Account Google (${info.email || 'Connesso'}) • Salvataggio attivo`
      : 'Account Herobot • Salvataggio online attivo';
  } else {
    loggedBox.classList.add('hidden');
    formBox.classList.remove('hidden');
    setAuthTab(authModalTab);
  }
  modal.classList.remove('hidden');
}
function closeAuthModal() { document.getElementById('authModal')?.classList.add('hidden'); }

function setAuthTab(tab) {
  authModalTab = tab;
  const loginBtn = document.getElementById('authTab-login');
  const regBtn = document.getElementById('authTab-register');
  const submitBtn = document.getElementById('authSubmitBtn');
  document.getElementById('authErrorMsg')?.classList.add('hidden');
  if (loginBtn && regBtn) {
    loginBtn.className = `brawl-btn py-1 text-xs ${tab === 'login' ? 'bg-sky-500 ring-2 ring-white' : 'bg-slate-600'}`;
    regBtn.className = `brawl-btn py-1 text-xs ${tab === 'register' ? 'bg-sky-500 ring-2 ring-white' : 'bg-slate-600'}`;
  }
  if (submitBtn) submitBtn.textContent = tab === 'login' ? '🔑 ACCEDI' : '✨ CREA ACCOUNT';
}

function showAuthError(msg) {
  const errBox = document.getElementById('authErrorMsg');
  if (!errBox) return;
  errBox.textContent = msg;
  errBox.classList.remove('hidden');
}

function refreshActiveView() {
  updateHud(); updateAccountUI(); applyQuality3DSetting();
  if (currentView === 'lobby') renderLobby();
  if (currentView === 'garage') renderGarage();
  if (currentView === 'gacha') renderGacha();
  if (currentView === 'market') renderMarket();
  if (currentView === 'challenges') renderChallenges();
  if (currentView === 'settings') renderSettings();
}

async function handleAuthSubmit() {
  const username = (document.getElementById('authUsername')?.value || '').trim();
  const password = document.getElementById('authPassword')?.value || '';
  const submitBtn = document.getElementById('authSubmitBtn');
  if (!window.CloudStorage) { showAuthError('Servizio di login non pronto.'); return; }
  if (submitBtn) submitBtn.disabled = true;
  const res = authModalTab === 'register'
    ? await window.CloudStorage.registerAccount(username, password, state)
    : await window.CloudStorage.loginAccount(username, password);
  if (submitBtn) submitBtn.disabled = false;
  if (!res.ok) { showAuthError(res.error); return; }
  if (res.data) state = mergeSavedState(res.data);
  saveState(); refreshActiveView(); closeAuthModal(); playSound('win');
  showToast(authModalTab === 'register' ? `🎉 Account <b>${res.account.username}</b> creato!` : `👋 Bentornato, <b>${res.account.username}</b>!`);
}

async function handleGoogleLogin() {
  const gBtn = document.getElementById('googleLoginBtn');
  if (!window.CloudStorage) return;
  if (gBtn) gBtn.disabled = true;
  const res = await window.CloudStorage.loginWithGoogle();
  if (gBtn) gBtn.disabled = false;
  if (!res.ok) { showAuthError(res.error); return; }
  if (res.data) state = mergeSavedState(res.data);
  saveState(); refreshActiveView(); closeAuthModal(); playSound('win');
  showToast(`👋 Accesso Google riuscito: <b>${res.account.username}</b>!`);
}

async function handleLogout() {
  if (window.CloudStorage) await window.CloudStorage.logoutAccount();
  updateAccountUI(); closeLogoutConfirmModal(); closeAuthModal();
  showToast('🚪 Sei uscito dal tuo account.');
}

// =========================================================================
// 6. NAVIGAZIONE, POPUP MODALITÀ & RENDER VISTE
// =========================================================================
function updateHud() {
  const coinsEl = document.getElementById('hudCoins');
  const winsEl = document.getElementById('hudWins');
  if (coinsEl) coinsEl.textContent = state.coins;
  if (winsEl) winsEl.textContent = state.wins;

  const claimable = CHALLENGES.filter(c => getChallengeStatus(c).canClaim).length;
  const badge = document.getElementById('challengesBadge');
  const lobbyChBadge = document.getElementById('lobbyChallengesBadge');
  if (badge) { badge.textContent = claimable; badge.classList.toggle('hidden', claimable <= 0); }
  if (lobbyChBadge) { lobbyChBadge.textContent = claimable; lobbyChBadge.classList.toggle('hidden', claimable <= 0); }
  const lobbyPacksBadge = document.getElementById('lobbyPacksBadge');
  if (lobbyPacksBadge) lobbyPacksBadge.classList.toggle('hidden', state.coins < 100);
  const lobbyGarageBadge = document.getElementById('lobbyGarageBadge');
  if (lobbyGarageBadge) lobbyGarageBadge.classList.toggle('hidden', isHerobotReadyForBattle(state.selectedChar));
}

function mountSettingsInto(targetId) {
  const shared = document.getElementById('settingsSharedContent');
  const target = document.getElementById(targetId);
  if (shared && target && shared.parentElement !== target) target.appendChild(shared);
}

function switchView(view) {
  if (currentView === 'battle' && view !== 'battle') {
    stopBattleLoop();
    battlePaused = false;
    document.getElementById('battlePauseModal')?.classList.add('hidden');
    mountSettingsInto('settingsPageMount');
  }
  if (view !== 'lobby' && view !== 'garage') stopPreviewLoop();
  if (currentView === 'garage' && view !== 'garage') closeGarageModModal();
  closeMissingModsModal();
  if (currentView === 'gacha' && view !== 'gacha') finishAllGachaSpins(true);

  listeningAction = null;
  currentView = view;

  const isBattle = view === 'battle';
  const appShell = document.getElementById('appShell');
  const header = document.getElementById('mainHeader');
  const secondaryNav = document.getElementById('secondaryNav');
  const mainContainer = document.getElementById('mainContainer');
  if (header) header.classList.toggle('hidden', isBattle);
  if (secondaryNav) {
    const showNav = view !== 'lobby' && !isBattle;
    secondaryNav.classList.toggle('hidden', !showNav);
    secondaryNav.classList.toggle('flex', showNav);
  }
  const isFixedFitView = (view === 'lobby' || view === 'battle');
  if (appShell) {
    appShell.classList.toggle('flex', isFixedFitView);
    appShell.classList.toggle('flex-col', isFixedFitView);
    appShell.classList.toggle('overflow-hidden', isFixedFitView);
    appShell.classList.toggle('block', !isFixedFitView);
    appShell.classList.toggle('app-scrollable', !isFixedFitView);
    appShell.scrollTop = 0;
  }
  if (mainContainer) {
    mainContainer.classList.toggle('flex-1', isFixedFitView);
    mainContainer.classList.toggle('min-h-0', isFixedFitView);
    mainContainer.classList.toggle('overflow-hidden', isFixedFitView);
    mainContainer.classList.toggle('max-w-5xl', !isBattle);
    mainContainer.classList.toggle('p-1.5', !isBattle);
    mainContainer.classList.toggle('sm:p-2.5', !isBattle);
    mainContainer.classList.toggle('pb-6', !isFixedFitView);
    mainContainer.classList.toggle('p-0', isBattle);
  }

  ['lobby', 'battle', 'garage', 'gacha', 'market', 'challenges', 'settings'].forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== view);
    const nav = document.getElementById(`nav-${v}`);
    if (nav) {
      nav.classList.toggle('ring-2', v === view);
      nav.classList.toggle('ring-white', v === view);
    }
  });

  if (view === 'lobby') renderLobby();
  if (view === 'garage') renderGarage();
  if (view === 'gacha') renderGacha();
  if (view === 'market') renderMarket();
  if (view === 'challenges') renderChallenges();
  if (view === 'settings') { mountSettingsInto('settingsPageMount'); renderSettings(); }
  updateHud();
}

function openModePickerModal() {
  playSound('click');
  syncModePickerButtons();
  document.getElementById('modePickerModal')?.classList.remove('hidden');
}
function closeModePickerModal() {
  document.getElementById('modePickerModal')?.classList.add('hidden');
  renderLobby();
}
function syncModePickerButtons() {
  ['stadium', 'fabbrica'].forEach(mid => {
    const btn = document.getElementById(`map-${mid}`);
    if (btn) { btn.classList.toggle('ring-2', mid === selectedMapId); btn.classList.toggle('ring-white', mid === selectedMapId); }
  });
  ['elimination', 'ctf', 'escort'].forEach(t => {
    const btn = document.getElementById(`gtype-${t}`);
    if (btn) { btn.classList.toggle('ring-2', t === selectedGameType); btn.classList.toggle('ring-white', t === selectedGameType); }
  });
  ['1v1', '3v3'].forEach(m => {
    const btn = document.getElementById(`mode-${m}`);
    if (btn) { btn.classList.toggle('ring-2', m === selectedBattleMode); btn.classList.toggle('ring-white', m === selectedBattleMode); }
  });
  ['easy', 'normal', 'hard'].forEach(d => {
    const btn = document.getElementById(`diff-${d}`);
    if (btn) { btn.classList.toggle('ring-2', d === selectedDifficulty); btn.classList.toggle('ring-white', d === selectedDifficulty); }
  });
}
function setArenaMap(mapId) { selectedMapId = ARENA_MAPS[mapId] ? mapId : 'stadium'; playSound('click'); syncModePickerButtons(); renderLobby(); }
function setGameType(type) { selectedGameType = type; playSound('click'); syncModePickerButtons(); renderLobby(); }
function setBattleMode(mode) { selectedBattleMode = mode; playSound('click'); syncModePickerButtons(); renderLobby(); }
function setDifficulty(diff) { selectedDifficulty = diff; playSound('click'); syncModePickerButtons(); renderLobby(); }

function renderLobby() {
  const lobbyBg = document.getElementById('lobbyBgImg');
  if (lobbyBg && lobbyBg.complete && lobbyBg.naturalWidth > 0) {
    lobbyBg.classList.remove('hidden');
    document.querySelector('.lobby-pedestal-glow')?.classList.add('hidden');
  }
  const ch = CHARACTERS[state.selectedChar] || CHARACTERS.brawler;
  const prog = getCharProgress(ch.id);
  document.getElementById('lobbyCharName').textContent = ch.name.toUpperCase();
  document.getElementById('lobbyLevelVal').textContent = prog.level;

  const isCtf = selectedGameType === 'ctf';
  const isEscort = selectedGameType === 'escort';
  const thumb = document.getElementById('lobbyModeThumb');
  const title = document.getElementById('lobbyModeTitle');
  const fmt = document.getElementById('lobbyModeFormat');
  const diffEl = document.getElementById('lobbyModeDiff');
  const diffCfg = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.normal;

  if (thumb) {
    thumb.textContent = isCtf ? '🚩' : (isEscort ? '🤖' : '⚔️');
    const bgCls = isCtf ? 'bg-rose-600' : (isEscort ? 'bg-amber-500' : 'bg-emerald-600');
    thumb.className = `w-8 h-8 rounded-lg ${bgCls} border-2 border-[#090d1a] flex items-center justify-center text-base shrink-0`;
  }
  if (title) title.textContent = isCtf ? 'CATTURA LA BANDIERA' : (isEscort ? 'SCORTA' : 'ELIMINAZIONE');
  const mapEl = document.getElementById('lobbyModeMap');
  const activeMap = typeof getActiveArenaMap === 'function' ? getActiveArenaMap() : { icon: '🏟️', shortName: 'STADIO' };
  if (mapEl) mapEl.textContent = `${activeMap.icon} ${activeMap.shortName}`;
  if (fmt) fmt.textContent = selectedBattleMode === '3v3' ? '3 vs 3' : '1 vs 1';
  if (diffEl) diffEl.textContent = diffCfg.label;

  const ready = isHerobotReadyForBattle(ch.id);
  const combatBtn = document.getElementById('lobbyCombatBtn');
  const combatSub = document.getElementById('lobbyCombatSub');
  if (combatBtn) {
    combatBtn.classList.toggle('opacity-65', !ready);
    combatBtn.classList.toggle('grayscale-[35%]', !ready);
  }
  if (combatSub) {
    combatSub.textContent = ready ? '⚔️' : '⚠️ MOD MANCANTI';
    combatSub.className = ready
      ? 'text-xs leading-none mt-0.5'
      : 'font-sans text-[8px] font-black text-rose-100 leading-none mt-0.5';
  }

  syncLobbyHeroPosition();
  mount3DRenderer('lobby3dHost');
  rebuildPreviewHero3D();
  startPreviewLoop();
  requestAnimationFrame(() => { syncLobbyHeroPosition(); resizeShared3D(); });
}

// =========================================================================
// 7. GARAGE, PACCHETTI, SFIDE & IMPOSTAZIONI
// =========================================================================
const GARAGE_SLOT_META = {
  leftArm:  { label: 'BRACCIO SX', title: '🔫 BRACCIO SX', subtitle: "Scegli la MOD da equipaggiare sul braccio sinistro.", itemSlot: 'arm' },
  rightArm: { label: 'BRACCIO DX', title: '🔫 BRACCIO DX', subtitle: "Scegli la MOD da equipaggiare sul braccio destro.", itemSlot: 'arm' },
  legs:     { label: 'GAMBE',      title: '👟 GAMBE',      subtitle: "Scegli la MOD per velocità e scatto.", itemSlot: 'legs' },
  core:     { label: 'NUCLEO',     title: '🛡️ NUCLEO',     subtitle: "Scegli il modulo tattico sul petto.", itemSlot: 'core' },
  override: { label: 'OVERRIDE',   title: '⚡ OVERRIDE',   subtitle: "Personalizza la mossa speciale del tuo Herobot.", itemSlot: 'override' }
};

function renderMiniStatBlocks(val, activeColor) {
  const filled = clamp(Math.round(val), 1, 5);
  let html = '<div class="flex items-center gap-0.5 w-full">';
  for (let i = 1; i <= 5; i++) {
    const bg = i <= filled ? activeColor : '#0f172a';
    html += `<span class="flex-1 h-1.5 sm:h-2 rounded-[2px] border border-[#090d1a]" style="background:${bg};"></span>`;
  }
  html += '</div>';
  return html;
}

function selectChar(charId) {
  if (!state.unlockedChars.includes(charId)) { showToast('🔒 Completa la sfida corrispondente per sbloccare questo Herobot!'); return; }
  state.selectedChar = charId; saveState(); playSound('click'); renderGarage(); updateHud();
}

function openGarageModModal(slotKey) {
  if (!GARAGE_SLOT_META[slotKey]) return;
  selectedGarageSlot = slotKey;
  playSound('click');
  renderGarageModModal();
  document.getElementById('garageModModal')?.classList.remove('hidden');
}

function closeGarageModModal() {
  document.getElementById('garageModModal')?.classList.add('hidden');
  closeModTransferModal();
}

function closeModTransferModal() {
  document.getElementById('modTransferModal')?.classList.add('hidden');
}

function openMissingModsModal(charId, missingSlots) {
  const modal = document.getElementById('missingModsModal');
  const msgEl = document.getElementById('missingModsMessage');
  const slotsEl = document.getElementById('missingModsSlots');
  if (!modal || !msgEl || !slotsEl) return;

  const ch = CHARACTERS[charId] || CHARACTERS.brawler;
  msgEl.innerHTML = `Per entrare in partita con <b>${ch.name}</b> devi prima equipaggiare una MOD in tutti gli slot:`;
  slotsEl.innerHTML = missingSlots.map(k =>
    `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/80 text-[11px] font-black text-rose-100">${SLOT_ICONS_IT[k] || '🔧'} ${SLOT_NAMES_IT[k]}</span>`
  ).join('');

  modal.classList.remove('hidden');
}

function closeMissingModsModal() {
  document.getElementById('missingModsModal')?.classList.add('hidden');
}

function goToGarageFromMissingModal() {
  closeMissingModsModal();
  playSound('click');
  switchView('garage');
}

function openModTransferModal(targetSlotKey, itemId, locs) {
  const modal = document.getElementById('modTransferModal');
  const iconEl = document.getElementById('modTransferIcon');
  const msgEl = document.getElementById('modTransferMessage');
  const actionsEl = document.getElementById('modTransferActions');
  if (!modal || !msgEl || !actionsEl) return;

  const targetCharId = state.selectedChar;
  const targetChar = CHARACTERS[targetCharId];
  const item = ITEMS[itemId];
  const owned = state.inventory[itemId] || 0;

  if (iconEl) iconEl.innerHTML = item ? item.icon : '⚠️';

  if (locs.length === 1) {
    const src = locs[0];
    const srcChar = CHARACTERS[src.charId];
    const sameHero = src.charId === targetCharId;
    msgEl.innerHTML = sameHero
      ? `Hai solo <b>x${owned} ${item.name}</b> ed è già equipaggiata su <b>${SLOT_NAMES_IT[src.slotKey]}</b> di <b>${srcChar.name}</b>.<br>Vuoi rimuoverla da <b>${SLOT_NAMES_IT[src.slotKey]}</b> per equipaggiarla su <b>${SLOT_NAMES_IT[targetSlotKey]}</b>?`
      : `Hai solo <b>x${owned} ${item.name}</b> ed è già equipaggiata su <b>${srcChar.name}</b> (${SLOT_NAMES_IT[src.slotKey]}).<br>Vuoi rimuoverla da <b>${srcChar.name}</b> per equipaggiarla su <b>${targetChar.name}</b>?`;

    actionsEl.innerHTML = `
      <div class="grid grid-cols-2 gap-2">
        <button onclick="closeModTransferModal()" class="brawl-btn py-1.5 text-xs bg-slate-600">ANNULLA</button>
        <button onclick="confirmModTransfer('${src.charId}', '${src.slotKey}', '${targetCharId}', '${targetSlotKey}', '${itemId}')" class="brawl-btn py-1.5 text-xs bg-amber-500">🔄 SPOSTA MOD</button>
      </div>
    `;
  } else {
    msgEl.innerHTML = `Tutte le <b>x${owned}</b> copie di <b>${item.name}</b> sono già equipaggiate.<br>Scegli da quale Herobot rimuoverla per equipaggiarla su <b>${targetChar.name}</b> (${SLOT_NAMES_IT[targetSlotKey]}):`;
    const moveBtns = locs.map(src => {
      const srcName = CHARACTERS[src.charId]?.name || src.charId;
      return `<button onclick="confirmModTransfer('${src.charId}', '${src.slotKey}', '${targetCharId}', '${targetSlotKey}', '${itemId}')" class="brawl-btn w-full py-1.5 px-2 text-xs bg-amber-500">🔄 Rimuovi da ${srcName} (${SLOT_NAMES_IT[src.slotKey]})</button>`;
    }).join('');
    actionsEl.innerHTML = `${moveBtns}<button onclick="closeModTransferModal()" class="brawl-btn w-full py-1.5 text-xs bg-slate-600">ANNULLA</button>`;
  }

  playSound('click');
  modal.classList.remove('hidden');
}

function confirmModTransfer(fromCharId, fromSlotKey, toCharId, toSlotKey, itemId) {
  if (fromSlotKey === 'override') {
    state.charOverrides[fromCharId] = null;
  } else {
    getCharLoadout(fromCharId)[fromSlotKey] = null;
  }

  if (toSlotKey === 'override') {
    state.charOverrides[toCharId] = itemId;
  } else {
    getCharLoadout(toCharId)[toSlotKey] = itemId;
  }

  saveState();
  playSound('click');
  closeModTransferModal();
  closeGarageModModal();
  renderGarage();
  updateHud();

  const itemName = ITEMS[itemId]?.name || itemId;
  const fromName = CHARACTERS[fromCharId]?.name || fromCharId;
  const toName = CHARACTERS[toCharId]?.name || toCharId;
  showToast(fromCharId === toCharId
    ? `🔄 <b>${itemName}</b> spostata su <b>${SLOT_NAMES_IT[toSlotKey]}</b>!`
    : `🔄 <b>${itemName}</b> spostata da <b>${fromName}</b> a <b>${toName}</b>!`);
}

function selectGarageSlot(slotKey) { openGarageModModal(slotKey); }

function equipItem(slotKey, itemId) {
  const charId = state.selectedChar;

  if (slotKey === 'override') {
    const prog = getCharProgress(charId);
    if (prog.level < MAX_CHAR_LEVEL) {
      showToast(`🔒 Porta questo Herobot al <b>Livello ${MAX_CHAR_LEVEL}</b> per sbloccare il Chip Override!`);
      playSound('lose');
      return;
    }
    if (itemId === null) {
      state.charOverrides[charId] = null;
      saveState(); playSound('click'); closeGarageModModal(); renderGarage(); updateHud();
      showToast('⚡ Ripristinata la Super Personale!');
      return;
    }
    const owned = state.inventory[itemId] || 0;
    if (owned <= 0) return;
    if (state.charOverrides[charId] === itemId) return;

    const locs = getItemEquipLocations(itemId);
    if (owned - locs.length <= 0) {
      openModTransferModal('override', itemId, locs);
      return;
    }
    state.charOverrides[charId] = itemId;
    saveState(); playSound('click'); closeGarageModModal(); renderGarage(); updateHud();
    return;
  }

  const loadout = getCharLoadout(charId);
  if (itemId === null) {
    loadout[slotKey] = null;
    saveState(); playSound('click'); closeGarageModModal(); renderGarage(); updateHud();
    showToast(`🔧 MOD rimossa da <b>${SLOT_NAMES_IT[slotKey]}</b>.`);
    return;
  }

  const owned = state.inventory[itemId] || 0;
  if (owned <= 0) return;
  if (loadout[slotKey] === itemId) return;

  const locs = getItemEquipLocations(itemId);
  if (owned - locs.length <= 0) {
    openModTransferModal(slotKey, itemId, locs);
    return;
  }

  loadout[slotKey] = itemId;
  saveState(); playSound('click'); closeGarageModModal(); renderGarage(); updateHud();
}

function renderGarageModModal() {
  const activeChar = CHARACTERS[state.selectedChar] || CHARACTERS.brawler;
  const activeLoadout = getCharLoadout(activeChar.id);
  const activeProg = getCharProgress(activeChar.id);
  const overrideUnlocked = activeProg.level >= MAX_CHAR_LEVEL;
  const meta = GARAGE_SLOT_META[selectedGarageSlot] || GARAGE_SLOT_META.leftArm;
  const titleEl = document.getElementById('garageModModalTitle');
  const subEl = document.getElementById('garageModModalSubtitle');
  const itemListEl = document.getElementById('garageItemList');
  if (titleEl) titleEl.textContent = selectedGarageSlot === 'override' && !overrideUnlocked ? '🔒 OVERRIDE' : meta.title;
  if (subEl) subEl.textContent = meta.subtitle;
  if (!itemListEl) return;

  if (selectedGarageSlot === 'override') {
    const defaultSuperItem = ITEMS[activeChar.defaultSuper] || ITEMS.superlaser;
    if (!overrideUnlocked) {
      itemListEl.innerHTML = `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-3 text-center space-y-2"><div class="text-2xl leading-none">🔒</div><div class="font-brawl text-lg text-amber-300 leading-none">OVERRIDE BLOCCATO</div><p class="text-[11px] text-slate-300 leading-snug">Porta <b>${activeChar.name}</b> al <b>Livello ${MAX_CHAR_LEVEL}</b> per sbloccarlo. Super attiva: <b>${defaultSuperItem.icon} ${defaultSuperItem.name}</b>.</p>${renderCharLevelHtml(activeChar.id)}</div>`;
    } else {
      const customEquipped = isCustomOverrideActive(activeChar.id) ? state.charOverrides[activeChar.id] : null;
      const ownedOverrides = Object.values(ITEMS).filter(it => it.slot === 'override' && (state.inventory[it.id] || 0) > 0);
      const defaultCard = `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2" style="border-left: 4px solid #38bdf8;"><div class="flex items-start gap-2 min-w-0 flex-1"><span class="text-lg leading-none shrink-0 mt-0.5">${defaultSuperItem.icon}</span><div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 flex-wrap"><span class="font-brawl text-sm text-white leading-none">${defaultSuperItem.name}</span><span class="px-1 py-0.5 rounded text-[8px] font-black leading-none bg-sky-600 text-sky-100">PERSONALE</span>${renderModSetBadge(defaultSuperItem)}</div><p class="text-[10px] text-slate-300 leading-snug mt-0.5">${defaultSuperItem.desc}</p></div></div><div class="shrink-0">${!customEquipped ? `<span class="inline-block px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400 font-brawl text-[10px] text-sky-300 whitespace-nowrap">✅ ATTIVA</span>` : `<button onclick="equipItem('override', null)" class="brawl-btn px-2 py-1 text-[10px] bg-sky-500 whitespace-nowrap">USA</button>`}</div></div>`;
      const ownedCards = ownedOverrides.map(it => {
        const qty = state.inventory[it.id] || 0;
        const locs = getItemEquipLocations(it.id);
        const freeCount = Math.max(0, qty - locs.length);
        const isEquipped = customEquipped === it.id;
        const needsTransfer = !isEquipped && freeCount <= 0;
        const usedBadge = needsTransfer && locs[0]
          ? `<span class="px-1 py-0.5 rounded text-[8px] font-black leading-none bg-amber-500/20 border border-amber-400/70 text-amber-200">SU ${(CHARACTERS[locs[0].charId]?.name || '').replace('Herobot ', '').toUpperCase()}</span>`
          : '';
        const actionHtml = isEquipped
          ? `<span class="inline-block px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400 font-brawl text-[10px] text-amber-300 whitespace-nowrap">✅ ATTIVA</span>`
          : `<button onclick="equipItem('override', '${it.id}')" class="brawl-btn px-2 py-1 text-[10px] ${needsTransfer ? 'bg-amber-500' : 'bg-emerald-500'} whitespace-nowrap">${needsTransfer ? 'SPOSTA' : 'EQUIPAGGIA'}</button>`;
        return `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2" style="border-left: 4px solid #f59e0b;"><div class="flex items-start gap-2 min-w-0 flex-1"><span class="text-lg leading-none shrink-0 mt-0.5">${it.icon}</span><div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 flex-wrap"><span class="font-brawl text-sm text-white leading-none">${it.name}</span><span class="px-1 py-0.5 rounded text-[8px] font-black leading-none bg-amber-500 text-[#090d1a]">LEGGENDARIO</span>${renderModSetBadge(it)}<span class="text-[10px] font-black text-yellow-300 leading-none">Disp. ${freeCount}/${qty}</span>${usedBadge}</div><p class="text-[10px] text-slate-300 leading-snug mt-0.5">${it.desc}</p></div></div><div class="shrink-0">${actionHtml}</div></div>`;
      }).join('');
      itemListEl.innerHTML = defaultCard + ownedCards;
    }
  } else {
    const items = Object.values(ITEMS).filter(it => it.slot === meta.itemSlot && (state.inventory[it.id] || 0) > 0);
    if (items.length === 0) {
      itemListEl.innerHTML = `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-4 text-center text-xs text-slate-300">Nessuna MOD disponibile in inventario per questo slot. Apri pacchetti nel Negozio!</div>`;
    } else {
      itemListEl.innerHTML = items.map(it => {
        const qty = state.inventory[it.id] || 0;
        const rar = RARITY_STYLES[it.rarity] || RARITY_STYLES.common;
        const isEquipped = activeLoadout[selectedGarageSlot] === it.id;
        const locs = getItemEquipLocations(it.id);
        const freeCount = Math.max(0, qty - locs.length);
        const needsTransfer = !isEquipped && freeCount <= 0;

        let usedBadge = '';
        if (needsTransfer && locs.length > 0) {
          const first = locs[0];
          const label = first.charId === activeChar.id
            ? (first.slotKey === 'leftArm' ? 'SU BR. SX' : 'SU BR. DX')
            : `SU ${(CHARACTERS[first.charId]?.name || '').replace('Herobot ', '').toUpperCase()}`;
          usedBadge = `<span class="px-1 py-0.5 rounded text-[8px] font-black leading-none bg-amber-500/20 border border-amber-400/70 text-amber-200">${label}</span>`;
        }

        const actionHtml = isEquipped
          ? `<div class="flex flex-col items-end gap-1"><span class="inline-block px-2 py-0.5 rounded-lg bg-sky-500/20 border border-sky-400 font-brawl text-[10px] text-sky-300 whitespace-nowrap">✅ ATTIVA</span><button onclick="equipItem('${selectedGarageSlot}', null)" class="brawl-btn px-2 py-0.5 text-[9px] bg-rose-600 whitespace-nowrap">RIMUOVI</button></div>`
          : `<button onclick="equipItem('${selectedGarageSlot}', '${it.id}')" class="brawl-btn px-2 py-1 text-[10px] ${needsTransfer ? 'bg-amber-500' : 'bg-emerald-500'} whitespace-nowrap">${needsTransfer ? 'SPOSTA' : 'EQUIPAGGIA'}</button>`;

        const armStatsHtml = it.slot === 'arm'
          ? `<div class="grid grid-cols-5 gap-1 mt-1.5 font-sans" style="text-shadow:none;">
              <div class="bg-[#0f172a]/90 border border-[#090d1a] rounded px-0.5 py-0.5 text-center leading-tight" title="Danno per colpo"><div class="text-[7px] font-black text-rose-300">DMG</div><div class="text-[9px] font-extrabold text-white">${it.damage}${it.count > 1 ? `×${it.count}` : ''}</div></div>
              <div class="bg-[#0f172a]/90 border border-[#090d1a] rounded px-0.5 py-0.5 text-center leading-tight" title="Gittata massima"><div class="text-[7px] font-black text-sky-300">GIT</div><div class="text-[9px] font-extrabold text-white">${it.range}</div></div>
              <div class="bg-[#0f172a]/90 border border-[#090d1a] rounded px-0.5 py-0.5 text-center leading-tight" title="Cadenza (colpi al secondo)"><div class="text-[7px] font-black text-amber-300">CAD</div><div class="text-[9px] font-extrabold text-white">${(1 / it.cooldown).toFixed(1)}/s</div></div>
              <div class="bg-[#0f172a]/90 border border-[#090d1a] rounded px-0.5 py-0.5 text-center leading-tight" title="Dimensioni caricatore"><div class="text-[7px] font-black text-emerald-300">CAR</div><div class="text-[9px] font-extrabold text-white">${it.magSize}</div></div>
              <div class="bg-[#0f172a]/90 border border-[#090d1a] rounded px-0.5 py-0.5 text-center leading-tight" title="Tempo di ricarica"><div class="text-[7px] font-black text-purple-300">RIC</div><div class="text-[9px] font-extrabold text-white">${it.reloadTime.toFixed(1)}s</div></div>
            </div>`
          : '';

        return `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2" style="border-left: 4px solid ${rar.border};"><div class="flex items-start gap-2 min-w-0 flex-1"><span class="text-lg leading-none shrink-0 mt-0.5">${it.icon}</span><div class="min-w-0 flex-1"><div class="flex items-center gap-1.5 flex-wrap"><span class="font-brawl text-sm text-white leading-none">${it.name}</span><span class="px-1 py-0.5 rounded text-[8px] font-black leading-none ${rar.bg} ${rar.text}">${rar.label}</span>${renderModSetBadge(it)}<span class="text-[10px] font-black ${freeCount > 0 ? 'text-yellow-300' : 'text-amber-300'} leading-none">Disp. ${freeCount}/${qty}</span>${usedBadge}</div><p class="text-[10px] text-slate-300 leading-snug mt-0.5">${it.desc}</p>${armStatsHtml}</div></div><div class="shrink-0">${actionHtml}</div></div>`;
      }).join('');
    }
  }
  itemListEl.scrollTop = 0;
}

function fitGaragePassiveBanner() {
  const box = document.getElementById('garagePassiveBox');
  if (!box || box.classList.contains('hidden')) return;
  const body = box.querySelector('.garage-passive-body');
  const header = box.querySelector('.garage-passive-header');
  const badge = box.querySelector('.garage-passive-badge');
  const title = box.querySelector('.garage-passive-title');
  const pill = box.querySelector('.garage-passive-pill');
  const desc = box.querySelector('.garage-passive-desc');
  if (!body || !header || !title || !desc) return;

  const availW = header.clientWidth;
  const bodyH = body.clientHeight;
  if (availW <= 0 || bodyH <= 0) return;

  const isWide = window.innerWidth >= 640;
  const baseTitleFs = isWide ? 16 : 14;
  const baseBadgeFs = 8;
  const baseGap = 6;
  const baseBadgePx = 6;
  const basePillPx = 4;

  const applyHeaderScale = (s) => {
    title.style.fontSize = `${Math.max(8, baseTitleFs * s).toFixed(2)}px`;
    const bFs = Math.max(5.8, baseBadgeFs * (0.2 + 0.8 * s));
    const bPx = Math.max(2.5, baseBadgePx * s);
    const pPx = Math.max(2.5, basePillPx * s);
    if (badge) {
      badge.style.fontSize = `${bFs.toFixed(2)}px`;
      badge.style.paddingLeft = `${bPx.toFixed(1)}px`;
      badge.style.paddingRight = `${bPx.toFixed(1)}px`;
    }
    if (pill) {
      pill.style.fontSize = `${bFs.toFixed(2)}px`;
      pill.style.paddingLeft = `${pPx.toFixed(1)}px`;
      pill.style.paddingRight = `${pPx.toFixed(1)}px`;
    }
    header.style.gap = `${Math.max(2.5, baseGap * s).toFixed(1)}px`;
  };

  const measureHeaderW = () => {
    const kids = [badge, title, pill].filter(Boolean);
    const gapPx = parseFloat(header.style.gap) || baseGap;
    let sumW = Math.max(0, kids.length - 1) * gapPx;
    for (const el of kids) sumW += el.getBoundingClientRect().width;
    return Math.max(header.scrollWidth, sumW);
  };

  // 1. Adatta la riga intestazione (PASSIVA + Nome + Pillola MOD) su una singola riga
  applyHeaderScale(1);
  let curHeaderW = measureHeaderW();
  if (curHeaderW > availW + 0.5) {
    let scale = clamp((availW / curHeaderW) * 0.98, 0.42, 1);
    applyHeaderScale(scale);
    for (let i = 0; i < 18 && measureHeaderW() > availW + 0.5 && scale > 0.42; i++) {
      scale = Math.max(0.42, scale - 0.03);
      applyHeaderScale(scale);
    }
  }

  // 2. Adatta la descrizione allo spazio verticale residuo dentro il banner a dimensione fissa
  const headerH = header.getBoundingClientRect().height;
  const marginTop = 3;
  const availDescH = Math.max(14, bodyH - headerH - marginTop);
  let descFs = isWide ? 11 : 10;
  desc.style.marginTop = `${marginTop}px`;
  desc.style.lineHeight = '1.22';
  desc.style.fontSize = `${descFs.toFixed(2)}px`;

  for (let i = 0; i < 24 && Math.max(desc.scrollHeight, desc.getBoundingClientRect().height) > availDescH + 0.5 && descFs > 6.5; i++) {
    descFs = Math.max(6.5, descFs - 0.25);
    desc.style.fontSize = `${descFs.toFixed(2)}px`;
    if (descFs <= 9.0) desc.style.lineHeight = '1.14';
  }
}

if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    if (typeof currentView !== 'undefined' && currentView === 'garage') fitGaragePassiveBanner();
  });
}

function renderGarage() {
  const activeChar = CHARACTERS[state.selectedChar] || CHARACTERS.brawler;
  const activeLoadout = getCharLoadout(activeChar.id);
  const activeProg = getCharProgress(activeChar.id);
  const overrideUnlocked = activeProg.level >= MAX_CHAR_LEVEL;

  // 1. Selezione Herobot (icona, nome, livello, stato MOD, vita, velocità)
  document.getElementById('garageCharList').innerHTML = Object.values(CHARACTERS).map(ch => {
    const unlocked = state.unlockedChars.includes(ch.id);
    const selected = state.selectedChar === ch.id;
    const cp = getCharProgress(ch.id);
    const ready = isHerobotReadyForBattle(ch.id);
    const shortName = ch.name.replace('Herobot ', '').toUpperCase();
    return `
      <button onclick="selectChar('${ch.id}')" class="brawl-btn p-1.5 sm:p-2 text-left flex flex-col justify-between gap-1.5 min-w-0 ${selected ? 'bg-[#243056] ring-2 ring-white' : (unlocked ? 'bg-[#151c33]' : 'bg-slate-800/80 opacity-65')}">
        <div class="flex items-center gap-1 sm:gap-1.5 min-w-0 w-full">
          <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#0f172a]/85 border border-[#090d1a] flex items-center justify-center shrink-0 text-base sm:text-xl leading-none">
            ${HEROBOT_HEAD_SVG[ch.id] || '🤖'}
          </div>
          <div class="min-w-0 flex-1 leading-tight">
            <div class="font-brawl text-[10px] sm:text-xs ${selected ? 'text-yellow-300' : 'text-white'} truncate leading-none">${shortName}</div>
            <div class="text-[8px] sm:text-[10px] font-sans font-black ${unlocked ? (ready ? 'text-sky-300' : 'text-amber-300') : 'text-slate-400'} mt-0.5 leading-none whitespace-nowrap" style="text-shadow:none;">${unlocked ? `LIV. ${cp.level}${ready ? '' : ' ⚠️'}` : '🔒 BLOCCATO'}</div>
          </div>
        </div>
        <div class="w-full space-y-1 font-sans" style="text-shadow:none;">
          <div>
            <div class="text-[7.5px] sm:text-[9px] font-black text-emerald-300 leading-none mb-0.5">VITA</div>
            ${renderMiniStatBlocks(ch.hpRating, '#22c55e')}
          </div>
          <div>
            <div class="text-[7.5px] sm:text-[9px] font-black text-sky-300 leading-none mb-0.5">VELOCITÀ</div>
            ${renderMiniStatBlocks(ch.speedRating, '#38bdf8')}
          </div>
        </div>
      </button>
    `;
  }).join('');

  // 2. Blocchetto stato avanzamento livello + avviso slot mancanti
  document.getElementById('garageCharLevelBox').innerHTML = renderCharLevelHtml(activeChar.id);
  const missingSlots = getMissingModSlots(activeChar.id);
  const readyBanner = document.getElementById('garageReadyBanner');
  if (readyBanner) {
    if (missingSlots.length > 0) {
      readyBanner.className = 'w-full bg-rose-500/20 border-2 border-rose-400/80 rounded-xl px-2.5 py-1.5 text-[10px] sm:text-xs font-extrabold text-rose-100 text-center';
      readyBanner.innerHTML = `⚠️ Equipaggia tutti gli slot per combattere — Mancano: <b>${missingSlots.map(k => SLOT_NAMES_IT[k]).join(', ')}</b>`;
    } else {
      readyBanner.className = 'hidden';
      readyBanner.innerHTML = '';
    }
  }

  // 2b. Abilità passiva del personaggio (tra banner livello e anteprima 3D)
  const passiveBox = document.getElementById('garagePassiveBox');
  if (passiveBox) {
    const passive = activeChar.passive;
    if (passive) {
      const reqItem = ITEMS[passive.reqMod];
      const reqEquipped = hasPassiveReqMod(activeChar.id, activeLoadout);
      const passiveIconHtml = getPassiveIconSvg(activeChar.id, reqEquipped);

      passiveBox.className = 'garage-passive-box relative w-full rounded-xl border-2 border-[#090d1a] transition-all bg-[#151c33]';
      passiveBox.style.borderLeft = `4px solid ${reqEquipped ? '#eab308' : '#64748b'}`;

      passiveBox.innerHTML = `
        <div class="garage-passive-row">
          <div class="garage-passive-main">
            <div class="w-8 h-8 rounded-lg bg-[#0f172a] border border-[#090d1a] flex items-center justify-center text-lg leading-none shrink-0">
              ${passiveIconHtml}
            </div>
            <div class="garage-passive-body">
              <div class="garage-passive-header">
                <span class="garage-passive-badge text-[8px] font-black tracking-wide px-1.5 py-0.5 rounded ${reqEquipped ? 'bg-amber-500/20 border border-amber-400/60 text-yellow-300' : 'bg-slate-600/30 border border-slate-500/50 text-slate-300'}">PASSIVA</span>
                <span class="garage-passive-title font-brawl text-sm sm:text-base text-white">${passive.name}</span>
                ${reqItem ? `<span class="garage-passive-pill px-1 py-0.5 rounded text-[8px] font-black ${reqEquipped ? 'bg-amber-500/25 border border-amber-400/75 text-yellow-200' : 'bg-slate-700/70 border border-slate-500/70 text-slate-300'}">${reqEquipped ? '✓ ' : ''}${reqItem.name}</span>` : ''}
              </div>
              <p class="garage-passive-desc text-[10px] sm:text-[11px] text-slate-300">${passive.desc}</p>
            </div>
          </div>
          <div class="garage-passive-status bg-[#0f172a]/90 border border-[#090d1a] rounded-lg px-1.5 py-1 text-center leading-tight">
            <div class="text-[7.5px] font-black ${reqEquipped ? 'text-yellow-300' : 'text-slate-400'} tracking-wide">STATO</div>
            <div class="text-[10px] sm:text-[11px] font-extrabold ${reqEquipped ? 'text-yellow-300' : 'text-slate-400'} whitespace-nowrap">${reqEquipped ? 'ATTIVA' : 'INATTIVA'}</div>
          </div>
        </div>
      `;
      fitGaragePassiveBanner();
    } else {
      passiveBox.className = 'hidden';
      passiveBox.innerHTML = '';
    }
  }

  // 3. Pulsanti MOD nelle due corsie laterali (supportano lo stato VUOTO)
  const laneSlots = [
    { key: 'leftArm', label: 'BRACCIO SX' },
    { key: 'legs',    label: 'GAMBE' },
    { key: 'rightArm', label: 'BRACCIO DX' },
    { key: 'core',    label: 'NUCLEO' }
  ];
  laneSlots.forEach(s => {
    const btn = document.getElementById(`garageBtn-${s.key}`);
    if (!btn) return;
    const item = activeLoadout[s.key] ? ITEMS[activeLoadout[s.key]] : null;
    btn.classList.toggle('ring-1', !item);
    btn.classList.toggle('ring-rose-400/90', !item);
    btn.innerHTML = item
      ? `
        <span class="text-sm sm:text-lg leading-none">${item.icon}</span>
        <span class="text-[8.5px] sm:text-[10px] text-white leading-[1.08] whitespace-normal break-words mt-0.5">${s.label}</span>
        <span class="font-sans text-[7.5px] sm:text-[9px] font-extrabold text-sky-300 leading-[1.1] whitespace-normal break-words w-full" style="text-shadow:none;">${item.name}</span>
      `
      : `
        <span class="text-sm sm:text-lg leading-none opacity-85">➕</span>
        <span class="text-[8.5px] sm:text-[10px] text-white leading-[1.08] whitespace-normal break-words mt-0.5">${s.label}</span>
        <span class="font-sans text-[7.5px] sm:text-[9px] font-black text-rose-300 leading-[1.1] whitespace-normal break-words w-full" style="text-shadow:none;">VUOTO</span>
      `;
  });

  // 4. Slot Ulti predefinita del personaggio (tra Anteprima 3D e Override)
  const defaultUltiBox = document.getElementById('garageDefaultUltiBox');
  if (defaultUltiBox) {
    const defaultSuperItem = ITEMS[activeChar.defaultSuper] || ITEMS.superlaser;
    const customOverrideId = isCustomOverrideActive(activeChar.id) ? state.charOverrides[activeChar.id] : null;
    const overrideItem = customOverrideId ? ITEMS[customOverrideId] : null;
    const isOverridden = Boolean(overrideItem);

    const dmgLabel = defaultSuperItem.damage ? 'DANNO' : 'EFFETTO';
    const dmgValue = defaultSuperItem.damage
      ? `${defaultSuperItem.damage}${defaultSuperItem.count > 1 ? `×${defaultSuperItem.count}` : ''}`
      : (defaultSuperItem.type === 'overclock'
          ? `+25% (${defaultSuperItem.duration}s)`
          : (defaultSuperItem.type === 'grand_theft'
              ? 'FURTO MOD'
              : (defaultSuperItem.duration ? `${defaultSuperItem.duration}s` : '—')));

    defaultUltiBox.className = `relative w-full rounded-xl border-2 border-[#090d1a] px-2.5 py-2 overflow-hidden transition-all ${
      isOverridden ? 'bg-[#0c1121]' : 'bg-[#151c33]'
    }`;
    defaultUltiBox.style.borderLeft = `4px solid ${isOverridden ? '#475569' : (defaultSuperItem.color || '#38bdf8')}`;

    defaultUltiBox.innerHTML = `
      <div class="flex items-start justify-between gap-2 transition-all ${isOverridden ? 'opacity-25 grayscale select-none' : ''}">
        <div class="flex items-start gap-2 min-w-0 flex-1">
          <div class="w-8 h-8 rounded-lg bg-[#0f172a] border border-[#090d1a] flex items-center justify-center text-lg leading-none shrink-0 mt-0.5">
            ${defaultSuperItem.icon}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[8px] font-black tracking-wide px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 leading-none">ULTI PREDEFINITA</span>
              <span class="font-brawl text-sm sm:text-base text-white leading-none">${defaultSuperItem.name}</span>
              ${renderModSetBadge(defaultSuperItem)}
            </div>
            <p class="text-[10px] sm:text-[11px] text-slate-300 leading-snug mt-1">${defaultSuperItem.desc}</p>
          </div>
        </div>
        <div class="shrink-0 bg-[#0f172a]/90 border border-[#090d1a] rounded-lg px-2 py-1 text-center leading-tight">
          <div class="text-[7.5px] font-black text-rose-300 tracking-wide">${dmgLabel}</div>
          <div class="text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap">${dmgValue}</div>
        </div>
      </div>
      ${isOverridden ? `
        <div class="absolute inset-0 flex items-center justify-center bg-[#090d1a]/60 backdrop-blur-[1px] px-2 pointer-events-none">
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border-2 border-amber-400 shadow-[0_2px_0_#090d1a] max-w-full">
            <span class="text-sm leading-none shrink-0">⚡</span>
            <span class="font-brawl text-xs sm:text-sm text-amber-300 tracking-wide leading-none truncate">OVERRIDE ATTIVO: ${overrideItem.name.toUpperCase()}</span>
          </div>
        </div>
      ` : ''}
    `;
  }

  // 5. Pulsante Override sotto tutto
  const ovBtn = document.getElementById('garageBtn-override');
  if (ovBtn) {
    const effOv = ITEMS[getEffectiveOverride(activeChar.id)] || ITEMS.superlaser;
    const isCustomOv = isCustomOverrideActive(activeChar.id);
    ovBtn.className = `brawl-btn w-full py-2 px-3 flex items-center justify-between gap-2 text-left ${overrideUnlocked ? 'bg-[#151c33] ring-1 ring-amber-400/70' : 'bg-slate-800/85 opacity-85'}`;
    ovBtn.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-lg sm:text-xl leading-none shrink-0">${overrideUnlocked ? effOv.icon : '🔒'}</span>
        <div class="min-w-0 leading-tight">
          <div class="font-brawl text-xs sm:text-sm ${overrideUnlocked ? 'text-amber-300' : 'text-slate-200'} leading-none">${overrideUnlocked ? 'OVERRIDE' : '🔒 OVERRIDE'}</div>
          <div class="font-sans text-[10px] sm:text-xs font-extrabold text-slate-300 truncate mt-0.5" style="text-shadow:none;">${effOv.name}${overrideUnlocked ? (isCustomOv ? ' • Chip attivo' : ' • Super personale') : ` • Sblocca al Liv. ${MAX_CHAR_LEVEL}`}</div>
        </div>
      </div>
      <span class="shrink-0 px-2 py-0.5 rounded-lg bg-[#243056] border border-[#090d1a] font-sans text-[9px] sm:text-[10px] font-black text-yellow-300" style="text-shadow:none;">${overrideUnlocked ? 'CAMBIA ▾' : 'DETTAGLI'}</span>
    `;
  }

  const gModal = document.getElementById('garageModModal');
  if (gModal && !gModal.classList.contains('hidden')) {
    renderGarageModModal();
  }

  mount3DRenderer('garage3dHost');
  rebuildPreviewHero3D();
  startPreviewLoop();
  requestAnimationFrame(() => { resizeShared3D(); fitGaragePassiveBanner(); });
}

const gachaSpinState = { base: null, super: null };

function finishAllGachaSpins(silent = true) {
  ['base', 'super'].forEach(pt => {
    if (gachaSpinState[pt] && typeof gachaSpinState[pt].finish === 'function') {
      gachaSpinState[pt].finish(silent);
    }
  });
}

function openPack(packType) {
  if (gachaSpinState[packType]) return;
  const cost = packType === 'super' ? 300 : 100;
  if (state.coins < cost) { showToast('❌ Monete insufficienti!'); playSound('lose'); return; }

  state.coins -= cost;
  state.packsOpened += 1;
  const roll = Math.random();
  let rarity = 'common';
  if (packType === 'super') rarity = roll < 0.10 ? 'legendary' : (roll < 0.35 ? 'epic' : (roll < 0.80 ? 'rare' : 'common'));
  else rarity = roll < 0.02 ? 'legendary' : (roll < 0.08 ? 'epic' : (roll < 0.32 ? 'rare' : 'common'));

  const allPackItems = Object.values(ITEMS);
  let pool = allPackItems.filter(it => it.rarity === rarity);
  if (pool.length === 0) pool = allPackItems;
  const found = pool[Math.floor(Math.random() * pool.length)];
  const prevQty = state.inventory[found.id] || 0;
  const newQty = prevQty + 1;
  state.inventory[found.id] = newQty;
  saveState();

  // Aggiorna subito il contatore monete speso, senza spoilerare la MOD nell'inventario
  const coinsEl = document.getElementById('hudCoins');
  if (coinsEl) coinsEl.textContent = state.coins;
  playSound('click');

  const resBox = document.getElementById(`gachaResult-${packType}`);
  const btn = document.getElementById(`packBtn-${packType}`);
  const rar = RARITY_STYLES[found.rarity] || RARITY_STYLES.common;

  const renderFinalReveal = (silent) => {
    if (btn) {
      btn.disabled = false;
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
    }
    if (resBox) {
      resBox.style.borderColor = rar.border || '#090d1a';
      resBox.style.boxShadow = `0 0 12px ${rar.border || '#facc15'}66`;
      resBox.innerHTML = `<div class="gacha-reveal-flash" style="background:radial-gradient(circle, rgba(255,255,255,0.9) 0%, ${rar.border || '#facc15'} 55%, transparent 100%);"></div><div class="animate-pop-in p-1.5 flex flex-col items-center justify-center w-full min-w-0 relative z-10"><div class="text-2xl leading-none">${found.icon}</div><div class="mt-1 flex items-center justify-center gap-1 flex-wrap"><span class="px-1.5 py-0.5 rounded text-[8px] font-black leading-none whitespace-nowrap ${rar.bg} ${rar.text}">${rar.label}</span>${renderModSetBadge(found)}</div><div class="font-brawl text-xs sm:text-sm text-yellow-300 leading-tight mt-0.5 w-full truncate">${found.name}</div><div class="text-[9px] text-sky-300 font-black mt-0.5 whitespace-nowrap">x${newQty} • ${prevQty > 0 ? 'Doppione' : 'Nuovo!'}</div></div>`;
    }
    updateHud();
    renderGacha();
    if (!silent) playSound(rarity === 'legendary' || rarity === 'epic' ? 'super' : 'win');
  };

  if (!resBox) {
    renderFinalReveal(false);
    return;
  }

  if (btn) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = '🎰 GIRANDO...';
  }

  // Costruisce la striscia verticale della slot machine (21 slot, vincitore all'indice 18)
  const CELL_H = 54;
  const TARGET_IDX = 18;
  const TOTAL_SLOTS = 21;
  const highTierPool = allPackItems.filter(it => it.rarity === 'epic' || it.rarity === 'legendary');
  const reelItems = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (i === TARGET_IDX) {
      reelItems.push(found);
      continue;
    }
    const prevId = i > 0 ? reelItems[i - 1].id : null;
    const avoidFound = (i === TARGET_IDX - 1 || i === TARGET_IDX + 1) ? found.id : null;
    const useTease = (i === TARGET_IDX - 1 || i === TARGET_IDX + 1) && highTierPool.length > 1 && Math.random() < 0.55;
    const srcPool = useTease ? highTierPool : allPackItems;
    let candidates = srcPool.filter(it => it.id !== prevId && it.id !== avoidFound);
    if (candidates.length === 0) candidates = allPackItems;
    reelItems.push(candidates[Math.floor(Math.random() * candidates.length)]);
  }

  const trackHtml = reelItems.map(it => {
    const itRar = RARITY_STYLES[it.rarity] || RARITY_STYLES.common;
    return `<div class="gacha-slot-item"><div class="text-xl leading-none">${it.icon}</div><div class="flex items-center justify-center gap-1 max-w-full min-w-0"><span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${itRar.border};"></span><span class="text-[9px] font-extrabold text-white truncate leading-tight">${it.name}</span></div></div>`;
  }).join('');

  resBox.style.borderColor = '#facc15';
  resBox.style.boxShadow = '0 0 10px rgba(250, 204, 21, 0.35)';
  resBox.innerHTML = `<div class="gacha-slot-viewport"><div class="gacha-slot-track">${trackHtml}</div><div class="gacha-slot-fade-top"></div><div class="gacha-slot-fade-bot"></div><div class="gacha-slot-payline"><span>▸</span><span>◂</span></div></div>`;

  const trackEl = resBox.querySelector('.gacha-slot-track');
  const viewH = resBox.clientHeight || 104;
  const startY = (viewH - CELL_H) / 2;
  const targetY = startY - TARGET_IDX * CELL_H;
  const totalDist = startY - targetY;
  const DURATION = 1750;
  const startTime = performance.now();
  let lastStepIdx = 0;
  let lastTickTime = 0;
  let done = false;
  let rafId = null;

  const finish = (silent = false) => {
    if (done) return;
    done = true;
    if (rafId) cancelAnimationFrame(rafId);
    gachaSpinState[packType] = null;
    renderFinalReveal(silent);
  };

  const step = (now) => {
    if (done) return;
    const p = clamp((now - startTime) / DURATION, 0, 1);
    // Decelerazione fluida da slot machine con micro-assestamento finale
    const eased = 1 - Math.pow(1 - p, 4);
    const curY = startY - totalDist * eased;
    if (trackEl) trackEl.style.transform = `translate3d(0, ${curY.toFixed(1)}px, 0)`;

    const stepIdx = Math.floor((startY - curY + CELL_H * 0.5) / CELL_H);
    if (stepIdx > lastStepIdx) {
      lastStepIdx = stepIdx;
      if (now - lastTickTime >= 42) {
        lastTickTime = now;
        playSound('slotTick');
      }
    }

    if (p < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish(false);
    }
  };

  gachaSpinState[packType] = { finish };
  if (trackEl) trackEl.style.transform = `translate3d(0, ${startY.toFixed(1)}px, 0)`;
  rafId = requestAnimationFrame(step);
}

function renderGacha() {
  const sum = document.getElementById('gachaInventorySummary');
  if (!sum) return;
  const categories = [
    { slot: 'arm', title: '🔫 BRACCIA', color: 'text-sky-300' },
    { slot: 'legs', title: '👟 GAMBE', color: 'text-emerald-300' },
    { slot: 'core', title: '🛡️ NUCLEO', color: 'text-purple-300' },
    { slot: 'override', title: '⚡ CHIP OVERRIDE', color: 'text-amber-300' }
  ];
  sum.innerHTML = categories.map(cat => {
    const list = Object.values(ITEMS).filter(it => it.slot === cat.slot);
    const ownedCount = list.filter(it => (state.inventory[it.id] || 0) > 0).length;
    return `<div><div class="flex items-center justify-between mb-1"><h4 class="font-brawl text-sm sm:text-base ${cat.color} leading-none whitespace-nowrap">${cat.title}</h4><span class="text-[10px] font-black text-slate-400 whitespace-nowrap">${ownedCount}/${list.length}</span></div><div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">${list.map(it => {
      const qty = state.inventory[it.id] || 0;
      const rar = RARITY_STYLES[it.rarity] || RARITY_STYLES.common;
      return `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-2 py-1.5 flex flex-col gap-1 min-w-0 ${qty === 0 ? 'opacity-55' : ''}" style="border-left: 4px solid ${rar.border};"><div class="flex items-center justify-between gap-1 min-w-0"><span class="text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap truncate leading-tight">${it.icon} ${it.name}</span><span class="text-[11px] sm:text-xs font-black ${qty > 0 ? 'text-yellow-300' : 'text-slate-400'} shrink-0 whitespace-nowrap leading-tight">x${qty}</span></div><div class="flex items-center justify-between gap-1"><div class="flex items-center gap-1 flex-wrap min-w-0"><span class="px-1.5 py-0.5 rounded text-[8px] font-black leading-none whitespace-nowrap ${rar.bg} ${rar.text}">${rar.label}</span>${renderModSetBadge(it)}</div>${qty === 0 ? '<span class="text-[9px] leading-none text-slate-400 shrink-0" title="Non ancora trovata">🔒</span>' : ''}</div></div>`;
    }).join('')}</div></div>`;
  }).join('');
}

let marketTab = 'buy';
let marketBuyFilter = 'all';
const marketSellQty = {};

function setMarketTab(tab) {
  if (tab !== 'buy' && tab !== 'sell') return;
  marketTab = tab;
  playSound('click');
  renderMarket();
}

function setMarketBuyFilter(filterSlot) {
  marketBuyFilter = filterSlot || 'all';
  playSound('click');
  renderMarket();
}

function buyMarketMod(itemId) {
  const item = ITEMS[itemId];
  if (!item) return;
  const price = getModBuyPrice(item);
  if (state.coins < price) {
    showToast(`❌ Monete insufficienti! Ti servono <b>${price}</b> ${COIN_SVG}.`);
    playSound('lose');
    return;
  }
  state.coins -= price;
  state.inventory[itemId] = (state.inventory[itemId] || 0) + 1;
  saveState();
  updateHud();
  playSound('win');
  renderMarket();
  showToast(`🎪 Acquistata <b>${item.name}</b> per ${price} ${COIN_SVG} (Ora x${state.inventory[itemId]})!`);
}

function stepMarketSellQty(itemId, delta) {
  const info = getModSellInfo(itemId);
  if (info.maxSellable <= 0) return;
  const cur = clamp(Math.floor(marketSellQty[itemId] || 0), 0, info.maxSellable);
  const next = clamp(cur + delta, 0, info.maxSellable);
  if (next === cur) return;
  marketSellQty[itemId] = next;
  playSound('click');
  renderMarket();
}

function setMarketSellQtyMax(itemId) {
  const info = getModSellInfo(itemId);
  if (info.maxSellable <= 0) return;
  marketSellQty[itemId] = info.maxSellable;
  playSound('click');
  renderMarket();
}

function sellMarketMod(itemId) {
  const item = ITEMS[itemId];
  if (!item) return;
  const info = getModSellInfo(itemId);
  if (info.maxSellable <= 0) {
    showToast('🔒 Non puoi vendere copie equipaggiate e devi tenere almeno 1 copia in inventario.');
    playSound('lose');
    return;
  }
  const qty = clamp(Math.floor(marketSellQty[itemId] || 0), 0, info.maxSellable);
  if (qty <= 0) {
    showToast('ℹ️ Seleziona almeno <b>1</b> copia da vendere.');
    playSound('click');
    return;
  }
  const unitPrice = getModSellPrice(item);
  const totalGain = unitPrice * qty;
  state.inventory[itemId] = info.owned - qty;
  state.coins += totalGain;

  marketSellQty[itemId] = 0;

  saveState();
  updateHud();
  playSound('win');
  renderMarket();
  showToast(`💰 Vendute <b>x${qty} ${item.name}</b> per <b>+${totalGain}</b> ${COIN_SVG}!`);
}

function renderMarket() {
  const container = document.getElementById('marketContent');
  if (!container) return;

  const tabBuyBtn = document.getElementById('marketTab-buy');
  const tabSellBtn = document.getElementById('marketTab-sell');
  const filtersBox = document.getElementById('marketBuyFilters');
  const sellTabBadge = document.getElementById('marketSellTabBadge');

  if (tabBuyBtn && tabSellBtn) {
    tabBuyBtn.classList.toggle('ring-2', marketTab === 'buy');
    tabBuyBtn.classList.toggle('ring-white', marketTab === 'buy');
    tabSellBtn.classList.toggle('ring-2', marketTab === 'sell');
    tabSellBtn.classList.toggle('ring-white', marketTab === 'sell');
  }
  if (filtersBox) filtersBox.classList.toggle('hidden', marketTab !== 'buy');

  ['all', 'arm', 'legs', 'core', 'override'].forEach(f => {
    const fBtn = document.getElementById(`marketFilter-${f}`);
    if (fBtn) {
      fBtn.classList.toggle('ring-2', marketBuyFilter === f);
      fBtn.classList.toggle('ring-white', marketBuyFilter === f);
    }
  });

  // Calcola badge totale copie vendibili per la scheda Vendi Doppie
  const allItems = Object.values(ITEMS);
  let totalSellableCopies = 0;
  allItems.forEach(it => {
    totalSellableCopies += getModSellInfo(it.id).maxSellable;
  });
  if (sellTabBadge) {
    sellTabBadge.textContent = totalSellableCopies;
    sellTabBadge.classList.toggle('hidden', totalSellableCopies <= 0);
  }

  const categories = [
    { slot: 'arm', title: '🔫 BRACCIA', color: 'text-sky-300' },
    { slot: 'legs', title: '👟 GAMBE', color: 'text-emerald-300' },
    { slot: 'core', title: '🛡️ NUCLEO', color: 'text-purple-300' },
    { slot: 'override', title: '⚡ CHIP OVERRIDE', color: 'text-amber-300' }
  ];

  if (marketTab === 'buy') {
    const visibleCats = marketBuyFilter === 'all'
      ? categories
      : categories.filter(c => c.slot === marketBuyFilter);

    container.innerHTML = visibleCats.map(cat => {
      const list = allItems.filter(it => it.slot === cat.slot);
      return `
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <h3 class="font-brawl text-sm sm:text-base ${cat.color} leading-none">${cat.title}</h3>
            <span class="text-[10px] font-black text-slate-400">${list.length} MOD</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${list.map(it => {
              const rar = RARITY_STYLES[it.rarity] || RARITY_STYLES.common;
              const qty = state.inventory[it.id] || 0;
              const buyPrice = getModBuyPrice(it);
              const canAfford = state.coins >= buyPrice;
              return `
                <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 min-w-0" style="border-left: 4px solid ${rar.border};">
                  <div class="flex items-start gap-2 min-w-0 flex-1">
                    <div class="w-9 h-9 rounded-lg bg-[#0f172a] border border-[#090d1a] flex items-center justify-center text-lg leading-none shrink-0 mt-0.5">${it.icon}</div>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-brawl text-sm text-white leading-none">${it.name}</span>
                        <span class="px-1 py-0.5 rounded text-[8px] font-black leading-none ${rar.bg} ${rar.text}">${rar.label}</span>
                        ${renderModSetBadge(it)}
                        <span class="text-[10px] font-black ${qty > 0 ? 'text-yellow-300' : 'text-slate-400'} leading-none">x${qty}</span>
                      </div>
                      <p class="text-[10px] text-slate-300 leading-snug mt-0.5">${it.desc}</p>
                    </div>
                  </div>
                  <div class="shrink-0 flex flex-col items-end gap-1">
                    <button onclick="buyMarketMod('${it.id}')" class="brawl-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap flex items-center gap-1 ${canAfford ? 'bg-emerald-500' : 'bg-slate-700 opacity-70'}">
                      <span>${buyPrice}</span>${COIN_SVG}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');
    return;
  }

  // SCHEDA VENDI DOPPIE
  const duplicateItems = allItems.filter(it => (state.inventory[it.id] || 0) >= 2);
  if (duplicateItems.length === 0) {
    container.innerHTML = `
      <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-5 text-center space-y-2.5">
        <div class="text-4xl leading-none">🎪</div>
        <div class="font-brawl text-xl text-yellow-300 leading-none">NESSUNA MOD DOPPIA</div>
        <p class="text-xs text-slate-300 max-w-sm mx-auto leading-snug">Non hai ancora MOD in copia doppia da vendere. Apri pacchetti nel Negozio per trovare doppioni e trasformarli in monete!</p>
        <button onclick="switchView('gacha')" class="brawl-btn px-4 py-1.5 text-xs bg-sky-500">🏪 VAI AL NEGOZIO</button>
      </div>
    `;
    return;
  }

  let totalPotentialCoins = 0;
  duplicateItems.forEach(it => {
    const info = getModSellInfo(it.id);
    totalPotentialCoins += info.maxSellable * getModSellPrice(it);
  });

  const infoBanner = `
    <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-xs">
      <span class="font-bold text-slate-300">🛡️ Almeno <b>1 copia</b> resta sempre in inventario e le MOD equipaggiate non vengono vendute.</span>
      <span class="font-black text-yellow-300 whitespace-nowrap">Vendibili ora: <b>${totalSellableCopies}</b> (${totalPotentialCoins} ${COIN_SVG})</span>
    </div>
  `;

  const cardsHtml = duplicateItems.map(it => {
    const rar = RARITY_STYLES[it.rarity] || RARITY_STYLES.common;
    const info = getModSellInfo(it.id);
    const unitPrice = getModSellPrice(it);
    const canSell = info.maxSellable > 0;

    let selQty = 0;
    if (canSell) {
      selQty = clamp(Math.floor(marketSellQty[it.id] || 0), 0, info.maxSellable);
      marketSellQty[it.id] = selQty;
    } else {
      delete marketSellQty[it.id];
    }
    const gainTotal = unitPrice * selQty;
    const remainAfter = info.owned - selQty;

    const controlsHtml = canSell
      ? `
        <div class="pt-2 border-t border-slate-700/60 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1 shrink-0">
              <button onclick="stepMarketSellQty('${it.id}', -1)" ${selQty <= 0 ? 'disabled' : ''} class="brawl-btn w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-sm bg-slate-700 leading-none">−</button>
              <div class="min-w-[34px] sm:min-w-[40px] h-7 sm:h-8 px-1.5 rounded-lg bg-[#0f172a] border-2 border-[#090d1a] flex items-center justify-center font-brawl text-sm ${selQty > 0 ? 'text-yellow-300' : 'text-slate-400'} leading-none">${selQty}</div>
              <button onclick="stepMarketSellQty('${it.id}', 1)" ${selQty >= info.maxSellable ? 'disabled' : ''} class="brawl-btn w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-sm bg-slate-700 leading-none">+</button>
              <button onclick="setMarketSellQtyMax('${it.id}')" ${selQty >= info.maxSellable ? 'disabled' : ''} class="brawl-btn h-7 sm:h-8 px-2 text-[9.5px] sm:text-[10px] bg-sky-600 leading-none">MAX</button>
            </div>
            <button onclick="sellMarketMod('${it.id}')" ${selQty <= 0 ? 'disabled' : ''} class="brawl-btn h-7 sm:h-8 px-2.5 sm:px-3 text-[11px] sm:text-xs ${selQty > 0 ? 'bg-amber-500' : 'bg-slate-700 opacity-60'} whitespace-nowrap flex items-center justify-center gap-1 shrink-0">
              <span>${selQty > 0 ? `VENDI +${gainTotal}` : 'VENDI'}</span>${selQty > 0 ? COIN_SVG : ''}
            </button>
          </div>
          ${selQty > 0 ? `<div class="flex items-center justify-between text-[9.5px] font-bold text-slate-400 px-0.5"><span>Selezionate: <b class="text-yellow-300">x${selQty}</b></span><span>Restano in inventario: <b class="text-slate-200">x${remainAfter}</b></span></div>` : ''}
        </div>
      `
      : `
        <div class="pt-2 border-t border-slate-700/60">
          <div class="text-[10px] font-black text-amber-300 bg-amber-500/15 border border-amber-400/50 rounded-lg px-2.5 py-1.5 text-center leading-snug">🔒 Tutte le copie sono equipaggiate — rimuovile dal Garage per venderle</div>
        </div>
      `;

    return `
      <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between gap-2" style="border-left: 4px solid ${rar.border};">
        <div class="space-y-2">
          <!-- Riga 1: Icona, Nome, Badge e Prezzo unitario -->
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <div class="w-10 h-10 rounded-lg bg-[#0f172a] border border-[#090d1a] flex items-center justify-center text-xl leading-none shrink-0">${it.icon}</div>
              <div class="min-w-0 flex-1">
                <div class="font-brawl text-sm sm:text-base text-white leading-tight truncate">${it.name}</div>
                <div class="flex items-center gap-1 flex-wrap mt-1">
                  <span class="px-1.5 py-0.5 rounded text-[8px] font-black leading-none whitespace-nowrap ${rar.bg} ${rar.text}">${rar.label}</span>
                  ${renderModSetBadge(it)}
                </div>
              </div>
            </div>
            <div class="shrink-0 bg-[#0f172a] border border-[#090d1a] rounded-lg px-2 py-1 text-right leading-tight">
              <div class="text-[7px] sm:text-[7.5px] font-black text-slate-400 whitespace-nowrap">VALORE COPIA</div>
              <div class="font-brawl text-xs sm:text-sm text-yellow-300 flex items-center justify-end gap-0.5 leading-none mt-0.5 whitespace-nowrap"><span>+${unitPrice}</span>${COIN_SVG}</div>
            </div>
          </div>

          <!-- Riga 2: Contatori copie a piena larghezza -->
          <div class="grid grid-cols-3 gap-1.5 text-center">
            <div class="bg-[#0f172a] border border-[#090d1a] rounded-lg px-1 py-1 leading-tight">
              <div class="text-[7px] min-[390px]:text-[7.5px] sm:text-[8px] font-black text-sky-300 whitespace-nowrap">IN POSSESSO</div>
              <div class="font-brawl text-sm text-white leading-tight mt-0.5">${info.owned}</div>
            </div>
            <div class="bg-[#0f172a] border border-[#090d1a] rounded-lg px-1 py-1 leading-tight">
              <div class="text-[7px] min-[390px]:text-[7.5px] sm:text-[8px] font-black text-amber-300 whitespace-nowrap">EQUIPAGGIATE</div>
              <div class="font-brawl text-sm ${info.equipped > 0 ? 'text-amber-300' : 'text-slate-400'} leading-tight mt-0.5">${info.equipped}</div>
            </div>
            <div class="bg-[#0f172a] border border-[#090d1a] rounded-lg px-1 py-1 leading-tight">
              <div class="text-[7px] min-[390px]:text-[7.5px] sm:text-[8px] font-black text-emerald-300 whitespace-nowrap">VENDIBILI</div>
              <div class="font-brawl text-sm ${canSell ? 'text-emerald-300' : 'text-rose-300'} leading-tight mt-0.5">${info.maxSellable}</div>
            </div>
          </div>
        </div>

        <!-- Riga 3: Selettore quantità e pulsante Vendi -->
        ${controlsHtml}
      </div>
    `;
  }).join('');

  container.innerHTML = infoBanner + `<div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${cardsHtml}</div>`;
}

function claimChallenge(id) {
  const ch = CHALLENGES.find(c => c.id === id);
  if (!ch) return;
  const st = getChallengeStatus(ch);
  if (st.allClaimed || !st.canClaim) return;
  state.claimedChallenges.push(`${ch.id}_s${st.stepIdx}`);
  state.coins += st.step.rewardCoins;
  const newlyUnlockedChar = !!(st.step.unlockChar && !state.unlockedChars.includes(st.step.unlockChar));
  let grantedSet = false;
  if (newlyUnlockedChar) {
    grantedSet = unlockCharacterWithStarterSet(st.step.unlockChar);
  }
  saveState(); updateHud(); playSound('win'); renderChallenges();
  const unlockChar = newlyUnlockedChar ? CHARACTERS[st.step.unlockChar] : null;
  const unlockHead = newlyUnlockedChar && HEROBOT_HEAD_SVG[st.step.unlockChar] ? ` + ${HEROBOT_HEAD_SVG[st.step.unlockChar]} <b>${unlockChar ? unlockChar.name : ''}</b>${grantedSet ? ' (Set MOD equipaggiato!)' : ''}` : '';
  showToast(`🎉 Sfida riscattata! +${st.step.rewardCoins} ${COIN_SVG}${unlockHead}`);
}

function renderChallenges() {
  const list = document.getElementById('challengesList');
  if (!list) return;
  list.innerHTML = CHALLENGES.map(c => {
    const st = getChallengeStatus(c);
    const pct = Math.round((st.val / st.step.target) * 100);
    const unlockStepIdx = c.steps.findIndex(s => s.unlockChar);
    const unlockId = unlockStepIdx >= 0 ? c.steps[unlockStepIdx].unlockChar : null;
    const unlockChar = unlockId ? CHARACTERS[unlockId] : null;
    const isCharObtained = !!unlockId && (state.unlockedChars.includes(unlockId) || isChallengeStepClaimed(c.id, unlockStepIdx));
    const headBadge = unlockId && HEROBOT_HEAD_SVG[unlockId]
      ? `<div class="flex items-center justify-center bg-[#1b2442] border-2 border-[#090d1a] rounded-lg p-0.5 shadow-[0_2px_0_#090d1a] ${isCharObtained ? 'opacity-50' : ''}" title="${isCharObtained ? `${unlockChar ? unlockChar.name : unlockId} già sbloccato` : `Sblocca ${unlockChar ? unlockChar.name : unlockId}`}">${HEROBOT_HEAD_SVG[unlockId]}</div>`
      : '';
    const rewardsHtml = `
      <div class="flex items-center gap-1 shrink-0">
        <div class="flex items-center gap-1 bg-[#1b2442] border-2 border-[#090d1a] rounded-lg px-1.5 py-0.5 shadow-[0_2px_0_#090d1a] ${st.allClaimed ? 'opacity-50' : ''}">
          <span class="font-brawl text-yellow-300 text-xs leading-none">+${st.step.rewardCoins}</span>
          <span class="text-xs leading-none">${COIN_SVG}</span>
        </div>
        ${headBadge}
      </div>
    `;
    const statusHtml = st.allClaimed
      ? '<div class="px-2 py-0.5 rounded-lg bg-slate-700 border-2 border-[#090d1a] font-brawl text-[11px] text-white whitespace-nowrap text-center">✅ FATTO</div>'
      : (st.canClaim
          ? `<button onclick="claimChallenge('${c.id}')" class="brawl-btn px-2.5 py-0.5 text-[11px] bg-emerald-500 whitespace-nowrap">RISCUOTI!</button>`
          : '<div class="px-2 py-0.5 rounded-lg bg-slate-800 border-2 border-[#090d1a] font-brawl text-[11px] text-slate-400 whitespace-nowrap text-center">IN CORSO</div>');
    return `
      <div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-3 py-2.5 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <h3 class="font-brawl text-base sm:text-lg text-yellow-300 leading-tight">${c.title}</h3>
            <p class="text-[11px] sm:text-xs text-slate-300 leading-snug mt-0.5">${c.getDesc(st.step)}</p>
          </div>
          ${rewardsHtml}
        </div>
        <div class="flex items-center justify-between gap-2">
          <div class="relative flex-1 min-w-0 h-4 bg-slate-800 rounded-full border-2 border-[#090d1a] overflow-hidden">
            <div class="h-full bg-emerald-400 transition-all" style="width:${pct}%"></div>
            <div class="absolute inset-0 flex items-center justify-center text-[10px] font-black text-white leading-none" style="text-shadow: 0 1px 0 #090d1a, 1px 0 0 #090d1a, -1px 0 0 #090d1a, 0 -1px 0 #090d1a;">${st.val} / ${st.step.target}</div>
          </div>
          <div class="shrink-0">${statusHtml}</div>
        </div>
      </div>
    `;
  }).join('');
}

function openBattlePauseModal() {
  if (currentView !== 'battle' || !battleState || battleState.ended) return;
  battlePaused = true; activeInputs.clear(); mobileActions.clear(); clearBufferedActions(); mobileMove.x = 0; mobileMove.y = 0; resetAimControls(); if (typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
  mountSettingsInto('pauseSettingsMount');
  document.getElementById('battlePauseModal')?.classList.remove('hidden');
  const card = document.getElementById('battlePauseCard');
  if (card) card.scrollTop = 0;
  updateMuteUI();
  applyQuality3DSetting();
  renderSettings();
}
function resumeBattleFromPause() {
  battlePaused = false; listeningAction = null;
  document.getElementById('battlePauseModal')?.classList.add('hidden');
  mountSettingsInto('settingsPageMount');
  if (battleState) setupMobileBattleControls(battleState.player);
  resizeShared3D();
  lastFrameTime = performance.now();
}
function setControlMode(mode) {
  if (mode !== 'pc' && mode !== 'mobile') return;
  manualControlModeOverride = true; state.controlMode = mode; listeningAction = null;
  saveState(); playSound('click'); renderSettings();
  if (currentView === 'battle' && battleState) setupMobileBattleControls(battleState.player);
}
function setMobileControlScale(val) { state.mobileLayout[selectedMobileCtrl].scale = clamp(Math.round(val * 20) / 20, 0.6, 1.6); saveState(); renderMobileLayoutEditor(); }
function stepMobileScale(d) { setMobileControlScale(state.mobileLayout[selectedMobileCtrl].scale + d); }
function setMobileControlOpacity(val) { state.mobileLayout[selectedMobileCtrl].opacity = clamp(Math.round(val * 20) / 20, 0.2, 1.0); saveState(); renderMobileLayoutEditor(); }
function stepMobileOpacity(d) { setMobileControlOpacity((state.mobileLayout[selectedMobileCtrl].opacity ?? 0.9) + d); }
function resetMobileLayout() { state.mobileLayout = cloneDefaultMobileLayout(); saveState(); playSound('click'); renderMobileLayoutEditor(); }

function renderMobileLayoutEditor() {
  const editor = document.getElementById('mobileLayoutEditor');
  const controlsLayer = document.getElementById('mobileEditorControlsLayer') || editor;
  const bgCanvas = document.getElementById('mobileEditorBgCanvas');
  if (!editor || !controlsLayer) return;
  if (bgCanvas) drawMobileEditorBg(bgCanvas.getContext('2d'));
  const selCfg = state.mobileLayout[selectedMobileCtrl] || state.mobileLayout.joystick;
  const selMeta = MOBILE_CONTROL_META[selectedMobileCtrl] || MOBILE_CONTROL_META.joystick;
  document.getElementById('mobileSelectedLabel').textContent = selMeta.label;
  document.getElementById('mobileScaleSlider').value = selCfg.scale;
  document.getElementById('mobileScaleValue').textContent = `${Math.round(selCfg.scale * 100)}%`;
  document.getElementById('mobileOpacitySlider').value = selCfg.opacity ?? 0.9;
  document.getElementById('mobileOpacityValue').textContent = `${Math.round((selCfg.opacity ?? 0.9) * 100)}%`;
  controlsLayer.querySelectorAll('.mobile-ctrl-item').forEach(el => el.remove());
  const editorW = editor.clientWidth || editor.getBoundingClientRect().width || 292;
  const f = editorW / VIEW_W;
  Object.entries(state.mobileLayout).forEach(([ctrlId, cfg]) => {
    const meta = MOBILE_CONTROL_META[ctrlId];
    if (!meta) return;
    const activeLoadout = getCharLoadout(state.selectedChar);
    const itemId = ctrlId === 'override' ? getEffectiveOverride(state.selectedChar) : (ctrlId === 'stolenArm' ? null : activeLoadout[ctrlId]);
    const wrap = document.createElement('div');
    wrap.className = 'mobile-ctrl-item cursor-grab';
    wrap.style.left = `${cfg.x}%`; wrap.style.top = `${cfg.y}%`; wrap.style.opacity = String(cfg.opacity ?? 0.9);
    wrap.style.transform = `translate(-50%, -50%) scale(${cfg.scale * f})`;
    wrap.innerHTML = buildMobileCtrlMarkup(ctrlId, itemId, ctrlId === selectedMobileCtrl, false);
    wrap.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); selectedMobileCtrl = ctrlId;
      try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
      const rect = editor.getBoundingClientRect();
      const onMove = (ev) => {
        ev.preventDefault();
        if (!rect.width || !rect.height) return;
        state.mobileLayout[ctrlId].x = Math.round(clamp(((ev.clientX - rect.left) / rect.width) * 100, 8, 92) * 10) / 10;
        state.mobileLayout[ctrlId].y = Math.round(clamp(((ev.clientY - rect.top) / rect.height) * 100, 10, 92) * 10) / 10;
        wrap.style.left = `${state.mobileLayout[ctrlId].x}%`; wrap.style.top = `${state.mobileLayout[ctrlId].y}%`;
      };
      const onUp = () => {
        wrap.removeEventListener('pointermove', onMove);
        wrap.removeEventListener('pointerup', onUp);
        wrap.removeEventListener('pointercancel', onUp);
        saveState(); renderMobileLayoutEditor();
      };
      wrap.addEventListener('pointermove', onMove);
      wrap.addEventListener('pointerup', onUp);
      wrap.addEventListener('pointercancel', onUp);
    });
    controlsLayer.appendChild(wrap);
  });
}

function renderSettings() {
  applyQuality3DSetting();
  const isMobile = state.controlMode === 'mobile';
  const bPc = document.getElementById('ctrlMode-pc');
  const bCtrlMob = document.getElementById('ctrlMode-mobile');
  if (bPc && bCtrlMob) {
    bPc.classList.toggle('ring-2', !isMobile); bPc.classList.toggle('ring-white', !isMobile);
    bCtrlMob.classList.toggle('ring-2', isMobile); bCtrlMob.classList.toggle('ring-white', isMobile);
  }
  document.getElementById('settings-pc-panel').classList.toggle('hidden', isMobile);
  document.getElementById('settings-mobile-panel').classList.toggle('hidden', !isMobile);
  if (isMobile) {
    renderMobileLayoutEditor();
    requestAnimationFrame(() => renderMobileLayoutEditor());
    return;
  }
  const status = document.getElementById('keybindStatusMsg');
  if (listeningAction) {
    const act = ACTION_LABELS.find(a => a.key === listeningAction);
    status.innerHTML = `⏳ Premi un tasto per: <b>${act ? act.label : listeningAction}</b> (ESC per annullare)`;
    status.classList.remove('hidden');
  } else status.classList.add('hidden');
  document.getElementById('settingsKeybindList').innerHTML = ACTION_LABELS.map(a => `<div class="bg-[#151c33] border-2 border-[#090d1a] rounded-xl px-3 py-1.5 flex items-center justify-between gap-2"><span class="font-extrabold text-xs">${a.icon} ${a.label}</span><button onclick="startListeningKeybind('${a.key}')" class="brawl-btn px-2.5 py-1 text-xs min-w-[78px] ${listeningAction === a.key ? 'bg-yellow-400 !text-[#090d1a]' : 'bg-sky-500'}">${listeningAction === a.key ? 'PREMI...' : formatKeyCode(state.keybinds[a.key])}</button></div>`).join('');
}

function drawMobileEditorBg(ctx) {
  if (!ctx) return;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#6f7f91';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  for (let gx = 0; gx <= VIEW_W; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, VIEW_H); ctx.stroke(); }
  for (let gy = 0; gy <= VIEW_H; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(VIEW_W, gy); ctx.stroke(); }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath(); ctx.moveTo(0, VIEW_H * 0.48); ctx.lineTo(VIEW_W, VIEW_H * 0.48); ctx.stroke();
  ctx.setLineDash([]);

  // Casse stilizzate in anteprima editor mobile
  [
    [56, 180, 92, 42], [332, 180, 92, 42],
    [182, 340, 116, 46], [56, 510, 92, 42], [332, 510, 92, 42]
  ].forEach(([x, y, w, h]) => {
    ctx.fillStyle = '#475569'; ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  });

  // Cespugli blu in anteprima editor mobile
  [[34, 290, 56, 92], [390, 290, 56, 92]].forEach(([x, y, w, h]) => {
    ctx.fillStyle = 'rgba(14, 165, 233, 0.72)'; ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  });

  // Sagoma Herobot al centro
  ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(VIEW_W / 2, VIEW_H * 0.62, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
