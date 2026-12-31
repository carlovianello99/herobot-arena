// =========================================================================
// 8. ARENA FULL 3D + LOGICA DI COMBATTIMENTO, CTF, CESPUGLI BLU & HUD
// =========================================================================
let battleState = null, battleAnimId = null, lastFrameTime = 0;

function clearArena3DDynamic() {
  if (arenaDynamicGroup) {
    while (arenaDynamicGroup.children.length > 0) {
      arenaDynamicGroup.remove(arenaDynamicGroup.children[0]);
    }
  }
  arenaCtf3d = null;
  arenaEscort3d = null;
  if (arenaLockReticle) arenaLockReticle.visible = false;
  if (typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
}

function isPointInBush(x, y, pad = 0) {
  return ARENA_BUSHES.some(b => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad);
}

function isFighterHiddenFrom(t, vt) {
  return !t || t.hp <= 0 || (t.team !== vt && (t.stealthTimer > 0 || (t.inBush && t.bushRevealTimer <= 0)));
}

function randomLoadout(charId) {
  const pick = (s) => {
    const pool = Object.values(ITEMS).filter(i => i.slot === s);
    return pool[Math.floor(Math.random() * pool.length)].id;
  };
  return {
    leftArm: pick('arm'),
    rightArm: pick('arm'),
    legs: pick('legs'),
    core: pick('core'),
    override: CHARACTERS[charId]?.defaultSuper || 'superlaser'
  };
}

function createFighter({ id, team, isPlayer, charId, loadout, x, y, diff, isCtf = false }) {
  const ch = CHARACTERS[charId] || CHARACTERS.brawler;
  const maxHp = Math.round(ch.hp * (team === 'red' ? diff.hpMult : 1) * (isCtf ? 0.5 : 1));
  const initAngle = team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
  const initYaw = angle2dToYaw3d(initAngle);
  const teamHex = team === 'blue' ? 0x38bdf8 : 0xf43f5e;
  const armL = ITEMS[loadout.leftArm] || ITEMS.blaster;
  const armR = ITEMS[loadout.rightArm] || ITEMS.blaster;
  const anim3d = createHerobotModel(charId, loadout, teamHex, isPlayer);
  anim3d.root.position.set(toWorldX(x), 0, toWorldZ(y));
  anim3d.lowerBody.rotation.y = initYaw;
  anim3d.upperBody.rotation.y = initYaw;
  if (typeof triggerHeroSpawnPop === 'function') triggerHeroSpawnPop(anim3d, 1.15);
  if (arenaDynamicGroup) arenaDynamicGroup.add(anim3d.root);

  return {
    id, team, isPlayer, charId, name: ch.name,
    color: isPlayer ? ch.color : (team === 'blue' ? '#38bdf8' : '#f43f5e'),
    accent: isPlayer ? ch.accent : (team === 'blue' ? '#7dd3fc' : '#fb7185'),
    loadout: { ...loadout },
    anim3d,
    x, y, spawnX: x, spawnY: y, respawnTimer: 0,
    vx: 0, vy: 0,
    radius: charId === 'tank' ? 26 : ((charId === 'speedster' || charId === 'kat') ? 20 : 22),
    angle: initAngle,
    legYaw: initYaw,
    aimYaw: initYaw,
    fireFaceTimer: 0,
    fireFaceAngle: initAngle,
    firingL: false,
    firingR: false,
    minimapFireTimer: 0,
    hp: maxHp, maxHp,
    baseSpeed: ch.speed * (ITEMS[loadout.legs]?.speedBonus || 1) * (team === 'red' ? diff.speedMult : 1),
    dmgMult: ch.dmgMult * (team === 'red' ? diff.dmgMult : 1),
    dmgReduction: ITEMS[loadout.legs]?.dmgReduction || 0,
    slowTimer: 0,
    slowMult: 1,
    cd: { leftArm: 0, rightArm: 0, stolenArm: 0, legs: 0, core: 0 },
    ammo: { leftArm: armL.magSize, rightArm: armR.magSize, stolenArm: 0 },
    maxAmmo: { leftArm: armL.magSize, rightArm: armR.magSize, stolenArm: 0 },
    reload: { leftArm: 0, rightArm: 0, stolenArm: 0 },
    reloadMax: { leftArm: 0, rightArm: 0, stolenArm: 0 },
    autoReloadProg: { leftArm: 0, rightArm: 0, stolenArm: 0 },
    autoReloadIdle: { leftArm: 0, rightArm: 0, stolenArm: 0 },
    autoReloadUiSpan: { leftArm: 0, rightArm: 0, stolenArm: 0 },
    stolenArm: null,
    grandTheftArmed: false,
    agilityTimer: 0,
    agilityDodgeChance: 0,
    bleed: null,
    whipPull: null,
    overrideCharge: 0,
    dashTimer: 0, dashVx: 0, dashVy: 0, dashInvuln: false,
    turboTimer: 0, shieldTimer: 0, stealthTimer: 0, flyTimer: 0, overclockTimer: 0,
    inBush: false, bushStayTimer: 0, bushHealTime: 0, bushRevealTimer: 0, bushHealFxTimer: 0, bushHealAccum: 0,
    hitFlash: 0,
    aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
    aiStrafeTimer: 1 + Math.random() * 1.5,
    aiPath: null,
    aiPathTimer: 0,
    aiPathGoalX: 0,
    aiPathGoalY: 0,
    aiPatrolX: ARENA_W / 2,
    aiPatrolY: ARENA_H / 2,
    aiStuckTimer: 0,
    aiUnstuckTimer: 0,
    aiUnstuckVx: 0,
    aiUnstuckVy: 0
  };
}

function buildEscortPath(activeMap, escortTeam) {
  const bSp = activeMap.spawns.blue1v1[0];
  const rSp = activeMap.spawns.red1v1[0];
  const start = escortTeam === 'blue' ? { x: bSp.x, y: bSp.y - 36 } : { x: rSp.x, y: rSp.y + 36 };
  const end   = escortTeam === 'blue' ? { x: rSp.x, y: rSp.y + 36 } : { x: bSp.x, y: bSp.y - 36 };

  // Calcola un percorso A* garantito libero da muri, vasche d'acido e casse, poi lo smussa
  const raw = computeNavPath(start.x, start.y, end.x, end.y);
  const full = [start, ...raw, end];
  const smooth = [full[0]];
  let idx = 0;
  while (idx < full.length - 1) {
    let next = idx + 1;
    for (let k = full.length - 1; k > idx + 1; k--) {
      if (hasClearPath(full[idx].x, full[idx].y, full[k].x, full[k].y, 32)) {
        next = k;
        break;
      }
    }
    smooth.push(full[next]);
    idx = next;
  }

  let totalLen = 0;
  const segLens = [];
  for (let i = 0; i < smooth.length - 1; i++) {
    const l = dist(smooth[i].x, smooth[i].y, smooth[i + 1].x, smooth[i + 1].y);
    segLens.push(l);
    totalLen += l;
  }
  return { points: smooth, segLens, totalLen };
}

function sampleEscortPath(esc, dAlong) {
  const pts = esc.path;
  if (!pts || pts.length < 2) return { x: esc.x, y: esc.y, angle: esc.angle };
  let rem = clamp(dAlong, 0, esc.totalLen);
  for (let i = 0; i < esc.segLens.length; i++) {
    const l = esc.segLens[i] || 1;
    if (rem <= l || i === esc.segLens.length - 1) {
      const t = clamp(rem / l, 0, 1);
      const a = pts[i], b = pts[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }
    rem -= l;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, angle: esc.angle };
}

function damageEscortRobot(amount, attacker) {
  const esc = battleState?.escort;
  if (!esc || esc.recovering || !attacker || attacker.team !== esc.defendTeam) return;
  const dmg = Math.max(1, Math.round(amount));
  esc.hp = Math.max(0, esc.hp - dmg);
  esc.hitFlash = 0.12;
  playSound('hit');
  spawnParticles(esc.x, esc.y, '#facc15', 5, 120);
  spawnFloatingText(esc.x, esc.y - 34, `-${dmg}`, '#fde047', 15);
  if (esc.hp <= 0) {
    esc.recovering = true;
    esc.moveState = 'recovering';
    spawnExplosion(esc.x, esc.y, '#facc15');
    spawnFloatingText(esc.x, esc.y - 46, '🔧 BLOCCATO! +200 HP/s', '#fde047', 17);
  }
}

function startMatch() {
  const missingSlots = getMissingModSlots(state.selectedChar);
  if (missingSlots.length > 0) {
    playSound('lose');
    openMissingModsModal(state.selectedChar, missingSlots);
    return;
  }

  initAudio();
  battlePaused = false;
  closeModePickerModal();
  closeMissingModsModal();
  stopPreviewLoop();
  switchView('battle');

  const activeMap = applyActiveArenaMap(selectedMapId);
  navGridReady = false;
  mount3DRenderer('arena3dHost');
  clearArena3DDynamic();
  if (typeof rebuildArenaEnvironment3D === 'function') rebuildArenaEnvironment3D(activeMap);
  if (typeof ensureArenaPropsGlb3D === 'function') ensureArenaPropsGlb3D();
  arenaBush3dGroups.forEach(bg => {
    bg.alpha = 1.0;
    bg.mats.forEach(m => {
      if (m.transparent) { m.transparent = false; m.depthWrite = true; m.needsUpdate = true; }
      m.opacity = 1.0;
    });
  });

  const diff = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.normal;
  const charKeys = Object.keys(CHARACTERS);
  const isCtf = selectedGameType === 'ctf';
  const isEscort = selectedGameType === 'escort';
  const hasRespawn = isCtf || isEscort;

  const blueSpawns = selectedBattleMode === '3v3' ? activeMap.spawns.blue3v3 : activeMap.spawns.blue1v1;
  const redSpawns  = selectedBattleMode === '3v3' ? activeMap.spawns.red3v3  : activeMap.spawns.red1v1;

  const player = createFighter({
    id: 'player', team: 'blue', isPlayer: true, charId: state.selectedChar,
    loadout: { ...getCharLoadout(state.selectedChar), override: getEffectiveOverride(state.selectedChar) },
    x: blueSpawns[0].x, y: blueSpawns[0].y, diff, isCtf: hasRespawn
  });
  const fighters = [player];

  if (selectedBattleMode === '3v3') {
    blueSpawns.slice(1).forEach((sp, idx) => {
      const cid = charKeys[Math.floor(Math.random() * charKeys.length)];
      fighters.push(createFighter({
        id: `ally_${idx}`, team: 'blue', isPlayer: false, charId: cid,
        loadout: randomLoadout(cid), x: sp.x, y: sp.y, diff, isCtf: hasRespawn
      }));
    });
    redSpawns.forEach((sp, idx) => {
      const cid = charKeys[Math.floor(Math.random() * charKeys.length)];
      fighters.push(createFighter({
        id: `enemy_${idx}`, team: 'red', isPlayer: false, charId: cid,
        loadout: randomLoadout(cid), x: sp.x, y: sp.y, diff, isCtf: hasRespawn
      }));
    });
  } else {
    const cid = charKeys[Math.floor(Math.random() * charKeys.length)];
    fighters.push(createFighter({
      id: 'enemy_0', team: 'red', isPlayer: false, charId: cid,
      loadout: randomLoadout(cid), x: redSpawns[0].x, y: redSpawns[0].y, diff, isCtf: hasRespawn
    }));
  }

  const ctfB = activeMap.ctfBases || { blue: { x: ARENA_W / 2, y: ARENA_H - 84 }, red: { x: ARENA_W / 2, y: 84 } };
  const ctfObj = isCtf ? {
    scores: { blue: 0, red: 0 },
    targetScore: 5,
    timeLeft: 120,
    goldenFlag: false,
    bases: {
      blue: { x: ctfB.blue.x, y: ctfB.blue.y },
      red: { x: ctfB.red.x, y: ctfB.red.y }
    },
    flags: {
      blue: { team: 'blue', x: ctfB.blue.x, y: ctfB.blue.y, state: 'home', carrier: null },
      red: { team: 'red', x: ctfB.red.x, y: ctfB.red.y, state: 'home', carrier: null }
    }
  } : null;

  if (ctfObj) arenaCtf3d = buildArenaCtf3D(ctfObj);

  let escortObj = null;
  if (isEscort) {
    const escortTeam = Math.random() < 0.5 ? 'blue' : 'red';
    const defendTeam = escortTeam === 'blue' ? 'red' : 'blue';
    const pData = buildEscortPath(activeMap, escortTeam);
    const p0 = pData.points[0];
    escortObj = {
      escortTeam, defendTeam,
      path: pData.points, segLens: pData.segLens, totalLen: pData.totalLen,
      distAlong: 0,
      x: p0.x, y: p0.y,
      angle: escortTeam === 'blue' ? -Math.PI / 2 : Math.PI / 2,
      radius: 30, controlRadius: 118,
      hp: 2000, maxHp: 2000,
      recovering: false, recoverRate: 200,
      speedFwd: 74, speedBack: 48,
      moveState: 'idle',
      timeLeft: 180,
      hitFlash: 0
    };
    arenaEscort3d = buildArenaEscort3D(escortObj);
    showToast(escortTeam === 'blue'
      ? '🤖 Ruolo: <b>ATTACCO</b> — Scorta il robot allo spawn nemico!'
      : '🛡️ Ruolo: <b>DIFESA</b> — Ferma il robot per 3 minuti!');
  }

  const startX3 = toWorldX(player.x);
  const startZ3 = toWorldZ(player.y);
  battleState = {
    diff, mode: selectedBattleMode, gameType: selectedGameType,
    ctf: ctfObj,
    escort: escortObj,
    player, fighters,
    projectiles: [], beams: [], meleeSlashes: [], particles: [], explosions: [], texts: [], scorchMarks: [], smokePuffs: [],
    cam3x: startX3 * 0.72,
    cam3z: startZ3 + 16.5,
    shake: 0, countdown: 2.2, pendingEndTimer: 0, pendingVictory: null, ended: false, elapsed: 0, matchTime: 0
  };

  if (arenaCamera) {
    arenaCamera.position.set(battleState.cam3x, 27.5, battleState.cam3z);
    arenaCamera.lookAt(battleState.cam3x * 0.92, 0.5, startZ3 - 1.5);
  }

  setupBattleRosterBanner(fighters);
  setupBattleMinimap(fighters);
  document.getElementById('matchEndOverlay').classList.add('hidden');
  document.getElementById('countdownOverlay').classList.remove('hidden');
  requestAnimationFrame(() => {
    resizeShared3D();
    setupMobileBattleControls(player);
  });
  lastFrameTime = performance.now();
  stopBattleLoop();
  battleAnimId = requestAnimationFrame(battleLoop);
}

function stopBattleLoop() {
  if (battleAnimId) { cancelAnimationFrame(battleAnimId); battleAnimId = null; }
  if (typeof window._cleanupMobileBattleInput === 'function') {
    window._cleanupMobileBattleInput();
    window._cleanupMobileBattleInput = null;
  }
  mobileActions.clear();
  if (typeof clearBufferedActions === 'function') clearBufferedActions();
  mobileMove.x = 0;
  mobileMove.y = 0;
  resetAimControls();
  if (typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
}

function updateMobileControlsScale() {
  const frame = document.getElementById('arenaViewportFrame');
  if (frame && frame.clientWidth > 0 && frame.clientHeight > 0) {
    battleMobileScaleFactor = Math.min(frame.clientWidth / VIEW_W, frame.clientHeight / VIEW_H);
  } else {
    battleMobileScaleFactor = 1;
  }
  const overlay = document.getElementById('mobileControlsOverlay');
  if (overlay && !overlay.classList.contains('hidden')) {
    overlay.querySelectorAll('.mobile-ctrl-item[data-ctrl-id]').forEach(el => {
      const cfg = state.mobileLayout[el.dataset.ctrlId];
      if (cfg) el.style.transform = `translate(-50%, -50%) scale(${cfg.scale * battleMobileScaleFactor})`;
    });
  }
  return battleMobileScaleFactor;
}

function setupMobileBattleControls(player) {
  if (typeof window._cleanupMobileBattleInput === 'function') {
    window._cleanupMobileBattleInput();
    window._cleanupMobileBattleInput = null;
  }
  const overlay = document.getElementById('mobileControlsOverlay');
  if (!overlay) return;
  overlay.innerHTML = '';
  if (state.controlMode !== 'mobile') {
    overlay.classList.add('hidden', 'pointer-events-none');
    overlay.classList.remove('pointer-events-auto');
    return;
  }
  overlay.classList.remove('hidden', 'pointer-events-none');
  overlay.classList.add('pointer-events-auto');
  const f = updateMobileControlsScale();

  const joyCfg = state.mobileLayout.joystick;
  const joyWrap = document.createElement('div');
  joyWrap.className = 'mobile-ctrl-item pointer-events-auto';
  joyWrap.dataset.ctrlId = 'joystick';
  joyWrap.style.left = `${joyCfg.x}%`;
  joyWrap.style.top = `${joyCfg.y}%`;
  joyWrap.style.opacity = String(joyCfg.opacity ?? 0.9);
  joyWrap.style.transform = `translate(-50%, -50%) scale(${joyCfg.scale * f})`;
  joyWrap.innerHTML = buildMobileCtrlMarkup('joystick', null, false, true);
  overlay.appendChild(joyWrap);

  const joyBase = joyWrap.querySelector('.joystick-base');
  const joyKnob = joyWrap.querySelector('.joystick-knob');

  const controls = {
    joystick: { id: 'joystick', kind: 'joystick', el: joyBase, knob: joyKnob, pad: null, extraHit: 26 }
  };

  ['leftArm', 'rightArm', 'stolenArm', 'legs', 'core', 'override'].forEach(actId => {
    const cfg = state.mobileLayout[actId] || DEFAULT_MOBILE_LAYOUT[actId];
    if (!cfg) return;
    const wrap = document.createElement('div');
    wrap.className = 'mobile-ctrl-item pointer-events-auto';
    wrap.dataset.ctrlId = actId;
    if (actId === 'stolenArm') {
      wrap.id = 'mwrap-stolenArm';
      wrap.style.display = player.stolenArm ? '' : 'none';
    }
    wrap.style.left = `${cfg.x}%`;
    wrap.style.top = `${cfg.y}%`;
    wrap.style.opacity = String(cfg.opacity ?? 0.9);
    wrap.style.transform = `translate(-50%, -50%) scale(${cfg.scale * f})`;

    const isArm = actId === 'leftArm' || actId === 'rightArm' || actId === 'stolenArm';
    const itemId = actId === 'stolenArm' ? player.stolenArm : player.loadout[actId];
    const btnMarkup = buildMobileCtrlMarkup(actId, itemId, false, true, {
      infiniteAmmo: isArm && hasInfiniteArmAmmo(player, actId)
    });
    wrap.innerHTML = isArm
      ? `<div id="mpad-${actId}" class="mobile-aim-pad"><div class="mobile-aim-ring"></div>${btnMarkup}<div id="mknob-${actId}" class="mobile-aim-knob"></div></div>`
      : btnMarkup;
    overlay.appendChild(wrap);
    const btn = wrap.querySelector('.mobile-action-btn');
    controls[actId] = {
      id: actId,
      kind: isArm ? 'arm' : 'skill',
      el: btn,
      pad: isArm ? wrap.querySelector('.mobile-aim-pad') : null,
      knob: isArm ? wrap.querySelector('.mobile-aim-knob') : null,
      extraHit: 14
    };
  });

  // Tracciamento multi-touch nativo per iOS Safari / Android (zero ritardi, zero selezione testo, tolleranza bordo)
  const DEADZONE_ENTER = 22;
  const DEADZONE_EXIT = 14;
  const MAX_DRAG = 96;
  const VISUAL_MAX_DRAG = 48;
  const activeTouches = new Map(); // id -> { ctrlId }
  let joyTouchId = null;

  const updateJoy = (cx, cy) => {
    const r = joyBase.getBoundingClientRect();
    const dx = (cx - (r.left + r.width / 2)) / (joyCfg.scale * battleMobileScaleFactor || 1);
    const dy = (cy - (r.top + r.height / 2)) / (joyCfg.scale * battleMobileScaleFactor || 1);
    const d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), cd = Math.min(36, d);
    joyKnob.style.transform = `translate(${Math.cos(ang) * cd}px, ${Math.sin(ang) * cd}px)`;
    mobileMove.x = d > 6 ? (Math.cos(ang) * cd) / 36 : 0;
    mobileMove.y = d > 6 ? (Math.sin(ang) * cd) / 36 : 0;
  };

  const resetJoy = () => {
    joyTouchId = null;
    joyBase.classList.remove('active');
    joyKnob.style.transform = 'translate(0,0)';
    mobileMove.x = 0;
    mobileMove.y = 0;
  };

  const updateArmAim = (actId, cx, cy) => {
    const ctrl = controls[actId];
    const aimState = mobileAim[actId];
    const originX = typeof aimState.startX === 'number' ? aimState.startX : cx;
    const originY = typeof aimState.startY === 'number' ? aimState.startY : cy;
    const dx = cx - originX;
    const dy = cy - originY;
    const d = Math.hypot(dx, dy);

    const entered = aimState.manual ? (d > DEADZONE_EXIT) : (d > DEADZONE_ENTER);

    if (entered) {
      const rawAng = Math.atan2(dy, dx);
      const t = clamp((d - DEADZONE_ENTER) / (MAX_DRAG - DEADZONE_ENTER), 0, 1);
      const rawMag = clamp(0.15 + 0.85 * Math.pow(t, 1.35), 0.15, 1);
      const visualDist = (0.18 + 0.82 * t) * VISUAL_MAX_DRAG;

      if (!aimState.manual) {
        aimState.manual = true;
        aimState.angle = rawAng;
        aimState.mag = rawMag;
        aimState.visualDist = visualDist;
        aimState.targetAngle = rawAng;
      } else if (d >= DEADZONE_ENTER * 0.85) {
        aimState.targetAngle = rawAng;
      }
      aimState.targetMag = rawMag;
      aimState.targetVisualDist = visualDist;
      aimState.pullT = t;
      aimState.seq = ++mobileAimSeq;
      if (ctrl.pad) ctrl.pad.classList.add('manual');
      if (ctrl.knob) ctrl.knob.style.transform = `translate(${Math.cos(aimState.angle) * aimState.visualDist}px, ${Math.sin(aimState.angle) * aimState.visualDist}px)`;
    } else {
      aimState.manual = false;
      aimState.mag = 0;
      aimState.targetMag = 0;
      aimState.targetAngle = null;
      aimState.visualDist = 0;
      aimState.targetVisualDist = 0;
      aimState.pullT = 0;
      if (ctrl.pad) ctrl.pad.classList.remove('manual');
      if (ctrl.knob) ctrl.knob.style.transform = 'translate(0px, 0px)';
    }
  };

  const releaseArm = (actId, tid) => {
    const ctrl = controls[actId];
    const aimState = mobileAim[actId];
    if (tid !== undefined && aimState.pointerId !== tid) return;
    const wasManual = !!aimState.manual;
    aimState.pointerId = null;
    aimState.active = false;
    aimState.manual = false;
    aimState.mag = 0;
    aimState.targetMag = 0;
    aimState.targetAngle = null;
    aimState.visualDist = 0;
    aimState.targetVisualDist = 0;
    aimState.pullT = 0;
    aimState.startX = null;
    aimState.startY = null;
    if (ctrl.el) ctrl.el.classList.remove('pressed');
    if (ctrl.pad) ctrl.pad.classList.remove('aiming', 'manual');
    if (ctrl.knob) ctrl.knob.style.transform = 'translate(0px, 0px)';
    mobileActions.delete(actId);
    // Se il giocatore stava mirando manualmente e rilascia, non sparare un colpo auto-aim residuo;
    // se era un tap veloce (< 1 frame), mantiene bufferedActions[actId] così il colpo parte sempre!
    if (wasManual && typeof bufferedActions !== 'undefined') {
      bufferedActions[actId] = 0;
    }
  };

  const releaseTouchById = (tid) => {
    const entry = activeTouches.get(tid);
    if (!entry) return;
    activeTouches.delete(tid);
    const { ctrlId } = entry;
    if (ctrlId === 'joystick') {
      if (joyTouchId === tid) resetJoy();
      return;
    }
    const ctrl = controls[ctrlId];
    if (!ctrl) return;
    if (ctrl.kind === 'arm') {
      releaseArm(ctrlId, tid);
    } else {
      let stillHeld = false;
      for (const v of activeTouches.values()) {
        if (v.ctrlId === ctrlId) { stillHeld = true; break; }
      }
      if (!stillHeld) {
        if (ctrl.el) ctrl.el.classList.remove('pressed');
        mobileActions.delete(ctrlId);
      }
    }
  };

  const findControlAtPoint = (cx, cy) => {
    let bestDirect = null, bestDirectD = Infinity;
    let bestHalo = null, bestHaloOverflow = Infinity;

    for (const key in controls) {
      const ctrl = controls[key];
      if (!ctrl.el) continue;
      const r = ctrl.el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const centerX = r.left + r.width / 2;
      const centerY = r.top + r.height / 2;
      const radius = Math.max(r.width, r.height) / 2;
      const d = Math.hypot(cx - centerX, cy - centerY);

      if (d <= radius) {
        if (d < bestDirectD) { bestDirectD = d; bestDirect = key; }
      } else if (d <= radius + ctrl.extraHit) {
        const overflow = d - radius;
        if (overflow < bestHaloOverflow) { bestHaloOverflow = overflow; bestHalo = key; }
      }
    }
    return bestDirect || bestHalo;
  };

  const startControlTouch = (tid, cx, cy) => {
    if (battlePaused || !battleState || battleState.ended) return;
    const ctrlId = findControlAtPoint(cx, cy);
    if (!ctrlId) return;

    const ctrl = controls[ctrlId];
    if (ctrlId === 'joystick') {
      if (joyTouchId !== null && joyTouchId !== tid) activeTouches.delete(joyTouchId);
      joyTouchId = tid;
      activeTouches.set(tid, { ctrlId: 'joystick' });
      joyBase.classList.add('active');
      updateJoy(cx, cy);
      return;
    }

    if (ctrl.kind === 'arm') {
      const aimState = mobileAim[ctrlId];
      if (aimState.pointerId !== null && aimState.pointerId !== tid) {
        activeTouches.delete(aimState.pointerId);
      }
      activeTouches.set(tid, { ctrlId });
      aimState.pointerId = tid;
      aimState.active = true;
      aimState.manual = false;
      aimState.mag = 0;
      aimState.targetMag = 0;
      aimState.targetAngle = null;
      aimState.visualDist = 0;
      aimState.targetVisualDist = 0;
      aimState.pullT = 0;
      aimState.startX = cx;
      aimState.startY = cy;
      aimState.seq = ++mobileAimSeq;
      if (ctrl.el) ctrl.el.classList.add('pressed');
      if (ctrl.pad) ctrl.pad.classList.add('aiming');
      mobileActions.add(ctrlId);
      if (typeof queueBattleAction === 'function') queueBattleAction(ctrlId, 0.18);
      updateArmAim(ctrlId, cx, cy);
      return;
    }

    // Abilità (Gambe, Nucleo, Super): esecuzione immediata + buffer 180ms se premuto un attimo prima della fine del cooldown
    activeTouches.set(tid, { ctrlId });
    if (ctrl.el) ctrl.el.classList.add('pressed');
    mobileActions.add(ctrlId);
    const canActNow = battleState && !battleState.ended && battleState.countdown <= 0 && battleState.player.hp > 0;
    let fired = false;
    if (canActNow) {
      if (ctrlId === 'legs') fired = !!activateLegs(battleState.player);
      else if (ctrlId === 'core') fired = !!activateCore(battleState.player);
      else if (ctrlId === 'override') fired = !!activateOverride(battleState.player);
    }
    if (!fired && typeof queueBattleAction === 'function') {
      queueBattleAction(ctrlId, 0.18);
    } else if (fired && typeof bufferedActions !== 'undefined') {
      bufferedActions[ctrlId] = 0;
    }
  };

  const moveControlTouch = (tid, cx, cy) => {
    const entry = activeTouches.get(tid);
    if (!entry) return;
    if (entry.ctrlId === 'joystick') {
      if (joyTouchId === tid) updateJoy(cx, cy);
    } else if (controls[entry.ctrlId]?.kind === 'arm') {
      if (mobileAim[entry.ctrlId].pointerId === tid) updateArmAim(entry.ctrlId, cx, cy);
    }
  };

  const syncStaleTouches = (touchList) => {
    const alive = new Set();
    for (let i = 0; i < touchList.length; i++) alive.add(touchList[i].identifier);
    for (const tid of Array.from(activeTouches.keys())) {
      if (typeof tid === 'number' && !alive.has(tid)) {
        releaseTouchById(tid);
      }
    }
  };

  let lastTouchEventAt = 0;
  const onTouchStart = (e) => {
    lastTouchEventAt = performance.now();
    if (battlePaused || !battleState || battleState.ended) return;
    e.preventDefault();
    syncStaleTouches(e.touches);
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      startControlTouch(t.identifier, t.clientX, t.clientY);
    }
  };
  const onTouchMove = (e) => {
    lastTouchEventAt = performance.now();
    if (battlePaused || !battleState || battleState.ended) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      moveControlTouch(t.identifier, t.clientX, t.clientY);
    }
  };
  const onTouchEndOrCancel = (e) => {
    lastTouchEventAt = performance.now();
    if (!battlePaused && battleState && !battleState.ended) e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      releaseTouchById(e.changedTouches[i].identifier);
    }
    syncStaleTouches(e.touches);
  };

  // Fallback Mouse (per chi prova i controlli mobile dal computer)
  const MOUSE_TID = 'mouse';
  const onMouseDown = (e) => {
    if (performance.now() - lastTouchEventAt < 650) return;
    if (e.button !== 0 || battlePaused || !battleState || battleState.ended) return;
    e.preventDefault();
    startControlTouch(MOUSE_TID, e.clientX, e.clientY);
  };
  const onMouseMove = (e) => {
    if (!activeTouches.has(MOUSE_TID)) return;
    e.preventDefault();
    moveControlTouch(MOUSE_TID, e.clientX, e.clientY);
  };
  const onMouseUp = () => {
    if (!activeTouches.has(MOUSE_TID)) return;
    releaseTouchById(MOUSE_TID);
  };

  overlay.addEventListener('touchstart', onTouchStart, { passive: false });
  overlay.addEventListener('touchmove', onTouchMove, { passive: false });
  overlay.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
  overlay.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });
  overlay.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  window._cleanupMobileBattleInput = () => {
    overlay.removeEventListener('touchstart', onTouchStart);
    overlay.removeEventListener('touchmove', onTouchMove);
    overlay.removeEventListener('touchend', onTouchEndOrCancel);
    overlay.removeEventListener('touchcancel', onTouchEndOrCancel);
    overlay.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    for (const tid of Array.from(activeTouches.keys())) releaseTouchById(tid);
    resetJoy();
  };
}
function syncStolenArmMobileButton(player) {
  if (!player || !player.isPlayer) return;
  const wrap = document.getElementById('mwrap-stolenArm');
  if (!wrap) return;
  if (!player.stolenArm || !ITEMS[player.stolenArm]) {
    wrap.style.display = 'none';
    mobileActions.delete('stolenArm');
    if (mobileAim.stolenArm) {
      mobileAim.stolenArm.active = false;
      mobileAim.stolenArm.manual = false;
      mobileAim.stolenArm.pointerId = null;
    }
    const pad = document.getElementById('mpad-stolenArm');
    const knob = document.getElementById('mknob-stolenArm');
    if (pad) pad.classList.remove('aiming', 'manual');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    return;
  }
  const item = ITEMS[player.stolenArm];
  wrap.style.display = '';
  const iconEl = document.getElementById('micon-stolenArm');
  const nameEl = document.getElementById('mname-stolenArm');
  const lblEl = document.getElementById('mlbl-stolenArm');
  if (iconEl) iconEl.innerHTML = item.icon || '🎭';
  if (nameEl) {
    const modName = item.name.toUpperCase();
    nameEl.textContent = modName;
    nameEl.style.fontSize = `${getMobileLabelFontSize(modName, true)}px`;
    nameEl.classList.toggle('whitespace-nowrap', modName.length <= 8);
  }
  if (lblEl) {
    lblEl.textContent = hasInfiniteArmAmmo(player, 'stolenArm') ? '∞' : `${player.ammo.stolenArm}/${player.maxAmmo.stolenArm}`;
    lblEl.style.color = '#ffffff';
  }
}

function setupBattleRosterBanner(fighters) {
  const banner = document.getElementById('battleRosterBanner');
  if (!banner) return;
  const blueTeam = fighters.filter(f => f.team === 'blue');
  const redTeam = fighters.filter(f => f.team === 'red');
  const renderSlot = (f) => {
    const teamStyle = f.isPlayer
      ? 'bg-sky-500/45 border-yellow-300 ring-1 ring-yellow-300/70'
      : (f.team === 'blue' ? 'bg-sky-600/35 border-sky-400' : 'bg-rose-600/35 border-rose-400');
    return `<div id="roster-${f.id}" class="battle-roster-slot ${teamStyle}" title="${f.name}"><span class="roster-icon">${HEROBOT_HEAD_SVG[f.charId] || '🤖'}</span><span id="roster-dead-${f.id}" class="roster-dead-mark"></span></div>`;
  };
  banner.innerHTML = `
    <div class="flex items-center gap-1">${blueTeam.map(renderSlot).join('')}</div>
    <span class="font-brawl text-[10px] sm:text-xs text-yellow-300 px-0.5 leading-none">VS</span>
    <div class="flex items-center gap-1">${redTeam.map(renderSlot).join('')}</div>
  `;
  banner.classList.remove('hidden');
  fighters.forEach(f => { f._rosterKey = 'alive'; });
}

function updateBattleRosterBanner(bs) {
  if (!bs || !bs.fighters) return;
  for (const f of bs.fighters) {
    const isDead = f.hp <= 0;
    const respSec = isDead && (bs.ctf || bs.escort) && f.respawnTimer > 0 ? Math.ceil(f.respawnTimer) : 0;
    const hasRespawn = respSec > 0;
    const key = isDead ? `dead_${respSec}` : 'alive';
    if (f._rosterKey === key) continue;
    f._rosterKey = key;
    const slotEl = document.getElementById(`roster-${f.id}`);
    if (slotEl) {
      slotEl.classList.toggle('is-dead', isDead);
      slotEl.classList.toggle('has-respawn', hasRespawn);
    }
    const markEl = document.getElementById(`roster-dead-${f.id}`);
    if (markEl) {
      markEl.textContent = hasRespawn ? `${respSec}s` : '';
    }
  }
}

function setupBattleMinimap(fighters) {
  const box = document.getElementById('battleMinimap');
  const bgCanvas = document.getElementById('battleMinimapBg');
  const iconsLayer = document.getElementById('battleMinimapIcons');
  if (!box || !bgCanvas || !iconsLayer) return;

  const isSq = ARENA_W === ARENA_H;
  bgCanvas.width = isSq ? 78 : 66;
  bgCanvas.height = isSq ? 78 : 110;
  box.style.aspectRatio = isSq ? '1 / 1' : '66 / 110';
  box.style.height = isSq ? (box.clientWidth ? box.clientWidth + 'px' : '64px') : '';

  const ctx = bgCanvas.getContext('2d');
  const w = bgCanvas.width, h = bgCanvas.height;
  const sx = w / ARENA_W, sy = h / ARENA_H;
  ctx.clearRect(0, 0, w, h);

  // Sfondo arena
  ctx.fillStyle = isSq ? '#0f172a' : '#131d36';
  ctx.fillRect(0, 0, w, h);

  // Linea metà campo
  ctx.strokeStyle = isSq ? 'rgba(74, 222, 34, 0.45)' : 'rgba(56, 189, 248, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  // Vasche di acido radioattivo
  ctx.fillStyle = '#4ade22';
  for (const hz of (ARENA_HAZARDS || [])) {
    ctx.fillRect(hz.x * sx, hz.y * sy, Math.max(3, hz.w * sx), Math.max(3, hz.h * sy));
  }

  // Cespugli blu
  ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
  for (const b of ARENA_BUSHES) {
    ctx.fillRect(b.x * sx, b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy));
  }

  // Casse di legno distruttibili
  ctx.fillStyle = '#c68b4b';
  for (const d of (ARENA_DESTRUCTIBLES || [])) {
    if (d.destroyed) continue;
    ctx.fillRect(d.x * sx, d.y * sy, Math.max(2, d.w * sx), Math.max(2, d.h * sy));
  }

  // Muri / casse metalliche
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#090d1a';
  ctx.lineWidth = 0.9;
  for (const wall of ARENA_WALLS) {
    const wx = wall.x * sx, wy = wall.y * sy;
    const ww = Math.max(2, wall.w * sx), wh = Math.max(2, wall.h * sy);
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeRect(wx, wy, ww, wh);
  }

  // Crea un marker DOM per ciascun Herobot (visibile solo quando spara, al 100% di opacità)
  iconsLayer.innerHTML = fighters.map(f => {
    const ringStyle = f.isPlayer
      ? 'background:#0ea5e9; border-color:#fde047; box-shadow:0 0 4px #fde047;'
      : (f.team === 'blue'
          ? 'background:#0ea5e9; border-color:#7dd3fc; box-shadow:0 0 3px #38bdf8;'
          : 'background:#e11d48; border-color:#fda4af; box-shadow:0 0 3px #f43f5e;');
    return `<div id="minimap-f-${f.id}" class="minimap-hero-marker" style="${ringStyle}"><span class="minimap-hero-icon">${HEROBOT_HEAD_SVG[f.charId] || '🤖'}</span></div>`;
  }).join('');

  fighters.forEach(f => { f._minimapVisible = false; });
  box.classList.remove('hidden');
}

function updateBattleMinimap(bs) {
  if (!bs || !bs.fighters) return;
  for (const f of bs.fighters) {
    const el = document.getElementById(`minimap-f-${f.id}`);
    if (!el) continue;
    const show = f.hp > 0 && f.minimapFireTimer > 0;
    if (show) {
      const px = clamp((f.x / ARENA_W) * 100, 9, 91);
      const py = clamp((f.y / ARENA_H) * 100, 6, 94);
      el.style.left = `${px.toFixed(1)}%`;
      el.style.top = `${py.toFixed(1)}%`;
    }
    if (f._minimapVisible !== show) {
      f._minimapVisible = show;
      el.classList.toggle('is-firing', show);
    }
  }
}

function exitMatchEarly() {
  stopBattleLoop();
  clearArena3DDynamic();
  document.getElementById('battleRosterBanner')?.classList.add('hidden');
  document.getElementById('battleMinimap')?.classList.add('hidden');
  switchView('lobby');
}

// --- VFX 3D Helpers ---
function spawnParticles(x, y, color, count = 8, speed = 130, opts = {}) {
  if (!battleState || !arenaDynamicGroup) return;
  const mat = getBasicMat(color);
  const yBase = opts.y3d !== undefined ? opts.y3d : 1.15;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = speed * WORLD_SCALE * (0.45 + Math.random() * 0.75);
    const life = (opts.life || 0.36) * (0.7 + Math.random() * 0.6);
    const mesh = new THREE.Mesh(SHARED_GEO.partBox, mat);
    const spread3 = (opts.spread || 8) * WORLD_SCALE;
    mesh.position.set(
      toWorldX(x) + (Math.random() - 0.5) * spread3,
      yBase + (Math.random() - 0.5) * 0.4,
      toWorldZ(y) + (Math.random() - 0.5) * spread3
    );
    arenaDynamicGroup.add(mesh);
    battleState.particles.push({
      mesh,
      vx: opts.upward ? Math.cos(ang) * sp * 0.35 : Math.cos(ang) * sp,
      vy: opts.upward ? (3.5 + Math.random() * 3.0) : (2.2 + Math.random() * 4.5),
      vz: opts.upward ? Math.sin(ang) * sp * 0.35 : Math.sin(ang) * sp,
      gravity: opts.upward ? -2.0 : -14.0,
      scaleBase: (opts.size || 3.5) / 3.2,
      life, maxLife: life
    });
  }
}

function spawnDirectionalSparks(x, y, dirX, dirY, color, count = 6, opts = {}) {
  if (!battleState || !arenaDynamicGroup || !SHARED_GEO.sparkStreak) return;
  const mat = getBasicMat(color);
  const yBase = opts.y3d !== undefined ? opts.y3d : 1.25;
  const baseAng = Math.atan2(dirY, dirX);
  for (let i = 0; i < count; i++) {
    const ang = baseAng + (Math.random() - 0.5) * (opts.spread || 1.15);
    const sp = (opts.speed || 180) * WORLD_SCALE * (0.55 + Math.random() * 0.75);
    const life = (opts.life || 0.24) * (0.7 + Math.random() * 0.5);
    const mesh = new THREE.Mesh(SHARED_GEO.sparkStreak, mat);
    mesh.position.set(toWorldX(x), yBase, toWorldZ(y));
    mesh.rotation.y = angle2dToYaw3d(ang);
    arenaDynamicGroup.add(mesh);
    battleState.particles.push({
      mesh, vx: Math.cos(ang) * sp, vy: 1.8 + Math.random() * 3.4, vz: Math.sin(ang) * sp,
      gravity: -16.0, scaleBase: opts.scale || 1.0, life, maxLife: life, isStreak: true
    });
  }
}

function spawnCartoonSmoke(x, y, count = 5, radiusPx = 36, colorHex = 0xcbd5e1) {
  if (!battleState || !arenaDynamicGroup || !SHARED_GEO.smokeSphere) return;
  const x3 = toWorldX(x), z3 = toWorldZ(y);
  const spread3 = radiusPx * WORLD_SCALE * 0.55;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist3 = spread3 * (0.35 + Math.random() * 0.75);
    const mat = new THREE.MeshToonMaterial({
      color: colorHex, gradientMap: TOON_GRADIENT, transparent: true, opacity: 0.84
    });
    const mesh = new THREE.Mesh(SHARED_GEO.smokeSphere, mat);
    mesh.position.set(x3 + Math.cos(ang) * dist3, 0.55 + Math.random() * 0.65, z3 + Math.sin(ang) * dist3);
    const s0 = 0.45 + Math.random() * 0.45;
    mesh.scale.setScalar(s0);
    arenaDynamicGroup.add(mesh);
    const life = 0.42 + Math.random() * 0.24;
    battleState.smokePuffs.push({
      mesh, mat, vx: Math.cos(ang) * 1.4, vy: 2.1 + Math.random() * 1.4, vz: Math.sin(ang) * 1.4,
      s0, sMax: s0 * 2.15, life, maxLife: life
    });
  }
}

function spawnScorchDecal(x, y, radiusPx = 56) {
  if (!battleState || !arenaDynamicGroup || !PROC_TEX.scorchMark || !SHARED_GEO.scorchPlane) return;
  const r3 = Math.max(0.8, radiusPx * WORLD_SCALE * 1.05);
  const mat = new THREE.MeshBasicMaterial({
    map: PROC_TEX.scorchMark, transparent: true, opacity: 0.80, depthWrite: false
  });
  const mesh = new THREE.Mesh(SHARED_GEO.scorchPlane, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = Math.random() * Math.PI * 2;
  mesh.scale.set(r3, r3, 1);
  mesh.position.set(toWorldX(x), 0.026, toWorldZ(y));
  arenaDynamicGroup.add(mesh);
  battleState.scorchMarks.push({ mesh, mat, life: 5.5, maxLife: 5.5 });
  if (battleState.scorchMarks.length > 14) {
    const old = battleState.scorchMarks.shift();
    if (old && old.mesh) arenaDynamicGroup.remove(old.mesh);
    if (old && old.mat) old.mat.dispose();
  }
}

function spawnBeam3D(beamData) {
  if (!battleState || !arenaDynamicGroup) return;
  if (beamData.ring) {
    const mat = new THREE.MeshBasicMaterial({ color: beamData.color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(SHARED_GEO.ringUnit, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(toWorldX(beamData.x1), 0.25, toWorldZ(beamData.y1));
    arenaDynamicGroup.add(mesh);
    beamData.mesh = mesh;
  } else {
    const p1 = new THREE.Vector3(toWorldX(beamData.x1), 1.45, toWorldZ(beamData.y1));
    const p2 = new THREE.Vector3(toWorldX(beamData.x2), 1.45, toWorldZ(beamData.y2));
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const grp = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({ color: beamData.color, transparent: true, opacity: 0.72 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    const outer = new THREE.Mesh(SHARED_GEO.laserCyl, outerMat);
    outer.scale.set(0.65, len, 0.65);
    const inner = new THREE.Mesh(SHARED_GEO.laserCyl, innerMat);
    inner.scale.set(0.28, len, 0.28);
    grp.add(outer, inner);
    grp.position.copy(p1).addScaledVector(dir, 0.5);
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    arenaDynamicGroup.add(grp);
    beamData.mesh = grp;
    beamData.outerMat = outerMat;
    beamData.innerMat = innerMat;
  }
  battleState.beams.push(beamData);
}

function spawnExplosion(x, y, baseColor) {
  if (!battleState || !arenaDynamicGroup) return;
  const colors = [baseColor, '#facc15', '#f97316', '#334155', '#ffffff'];
  const x3 = toWorldX(x), z3 = toWorldZ(y);

  const flashMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 });
  const flashMesh = new THREE.Mesh(SHARED_GEO.projSphere, flashMat);
  flashMesh.position.set(x3, 1.2, z3);
  arenaDynamicGroup.add(flashMesh);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const ringMesh = new THREE.Mesh(SHARED_GEO.ringUnit, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.set(x3, 0.25, z3);
  arenaDynamicGroup.add(ringMesh);

  const shards = [];
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
    const sp = (95 + Math.random() * 195) * WORLD_SCALE;
    const m = new THREE.Mesh(SHARED_GEO.shardBox, getBasicMat(colors[i % colors.length]));
    m.position.set(x3, 1.2, z3);
    arenaDynamicGroup.add(m);
    shards.push({
      mesh: m,
      vx: Math.cos(ang) * sp,
      vy: 4.5 + Math.random() * 5.5,
      vz: Math.sin(ang) * sp,
      rx: (Math.random() - 0.5) * 12,
      ry: (Math.random() - 0.5) * 12
    });
  }
  battleState.explosions.push({ life: 0.85, maxLife: 0.85, flashMesh, flashMat, ringMesh, ringMat, shards });
  spawnParticles(x, y, '#facc15', 16, 210);
  spawnParticles(x, y, '#f97316', 12, 160);
  spawnCartoonSmoke(x, y, 7, 54, 0x94a3b8);
  spawnScorchDecal(x, y, 64);
  if (typeof triggerStadiumPulse3D === 'function') triggerStadiumPulse3D(baseColor || '#facc15', 0.95);
  battleState.shake = Math.max(battleState.shake, 1.15);
  playSound('explosion');
}

function spawnFloatingText(x, y, text, color = '#ffffff', size = 16) {
  if (!battleState) return;
  battleState.texts.push({ x, y, text, color, size, life: 0.85, maxLife: 0.85, y3d: 3.1 });
}

function getCarriedFlag(f) {
  if (!battleState?.ctf || !f) return null;
  if (battleState.ctf.flags.blue.carrier === f) return battleState.ctf.flags.blue;
  if (battleState.ctf.flags.red.carrier === f) return battleState.ctf.flags.red;
  return null;
}

function findNearestEnemy(f) {
  let best = null, bestD = Infinity;
  for (const o of battleState.fighters) {
    if (o.team === f.team || o.hp <= 0 || isFighterHiddenFrom(o, f.team)) continue;
    const d = dist(f.x, f.y, o.x, o.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

function revealFighterInBush(f) {
  if (f?.inBush) {
    f.bushRevealTimer = 1.25;
    f.bushStayTimer = 0;
    f.bushHealTime = 0;
    f.bushHealAccum = 0;
  }
}

function triggerSplashExplosion(p) {
  if (!p.splash || !battleState) return;
  spawnBeam3D({ ring: true, x1: p.x, y1: p.y, r: p.splash, color: p.color, life: 0.26, maxLife: 0.26 });
  spawnParticles(p.x, p.y, p.color, 10, 150);
  spawnParticles(p.x, p.y, '#fef08a', 6, 110);
  spawnCartoonSmoke(p.x, p.y, 5, p.splash, 0xe2e8f0);
  spawnScorchDecal(p.x, p.y, p.splash * 0.85);
  battleState.shake = Math.max(battleState.shake, 0.45);
  if (battleState.pendingVictory === null) {
    for (const f of battleState.fighters) {
      if (f.team !== p.team && f.hp > 0 && dist(p.x, p.y, f.x, f.y) <= p.splash + f.radius) {
        damageFighter(f, p.damage, p.owner, p.isArmShot ? { isArmHit: true } : null);
      }
    }
    for (const d of (ARENA_DESTRUCTIBLES || [])) {
      if (d.destroyed) continue;
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      if (dist(p.x, p.y, cx, cy) <= p.splash + Math.max(d.w, d.h) * 0.5) {
        damageDestructibleCrate(d, p.damage);
      }
    }
    if (battleState.escort && p.team === battleState.escort.defendTeam && !battleState.escort.recovering) {
      if (dist(p.x, p.y, battleState.escort.x, battleState.escort.y) <= p.splash + battleState.escort.radius) {
        damageEscortRobot(p.damage, p.owner);
      }
    }
  }
}

function damageDestructibleCrate(crate, amount) {
  if (!crate || crate.destroyed) return;
  crate.hp = Math.max(0, crate.hp - Math.round(amount));
  const cx = crate.x + crate.w / 2, cy = crate.y + crate.h / 2;
  spawnParticles(cx, cy, '#c68b4b', 5, 110, { life: 0.25, size: 2.8 });
  if (crate.hp <= 0) {
    crate.destroyed = true;
    if (typeof destroyDestructible3D === 'function') destroyDestructible3D(crate);
    spawnParticles(cx, cy, '#a86f38', 14, 175, { life: 0.45, size: 3.6 });
    spawnParticles(cx, cy, '#f5d0a9', 8, 140, { life: 0.35, size: 2.6 });
    playSound('heavy');
    navGridReady = false;
  } else {
    if (typeof damageDestructible3D === 'function') damageDestructible3D(crate);
  }
}

const _pcRaycaster = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
const _pcNdcVec = typeof THREE !== 'undefined' ? new THREE.Vector2() : null;
const _pcGroundPlane = typeof THREE !== 'undefined' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.09) : null;
const _pcHitVec = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
const _muzzleTmpVec = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;

function updatePcMouseArenaPos() {
  if (!pcMouse.hasAim || !_pcRaycaster || !arenaCamera) return;
  _pcNdcVec.set(pcMouse.ndcX, pcMouse.ndcY);
  _pcRaycaster.setFromCamera(_pcNdcVec, arenaCamera);
  if (_pcRaycaster.ray.intersectPlane(_pcGroundPlane, _pcHitVec)) {
    pcMouse.arenaX = _pcHitVec.x / WORLD_SCALE + ARENA_W / 2;
    pcMouse.arenaY = _pcHitVec.z / WORLD_SCALE + ARENA_H / 2;
  }
}

function getArmMuzzlePos2D(f, slotKey, aimAngle) {
  const ang = aimAngle !== undefined ? aimAngle : f.angle;
  if (slotKey === 'stolenArm') {
    return {
      x: f.x + Math.cos(ang) * (f.radius + 8),
      y: f.y + Math.sin(ang) * (f.radius + 8),
      y3d: 1.45
    };
  }
  const muzzleObj = f.anim3d ? (slotKey === 'leftArm' ? f.anim3d.muzzleL : f.anim3d.muzzleR) : null;
  if (muzzleObj && _muzzleTmpVec) {
    // Sincronizza temporaneamente posizione, busto e posa di mira del braccio per avere la bocca arma esatta
    const rootPos = f.anim3d.root.position;
    const prevRx = rootPos.x, prevRy = rootPos.y, prevRz = rootPos.z;
    const ub = f.anim3d.upperBody;
    const prevRotX = ub.rotation.x, prevYaw = ub.rotation.y, prevRotZ = ub.rotation.z;
    const prevUbX = ub.position.x, prevUbZ = ub.position.z;
    const sh = slotKey === 'leftArm' ? f.anim3d.shoulderL : f.anim3d.shoulderR;
    const prevShX = sh ? sh.rotation.x : 0;
    const prevShZ = sh ? sh.rotation.z : 0;

    rootPos.set(toWorldX(f.x), 0, toWorldZ(f.y));
    ub.rotation.set(0, angle2dToYaw3d(ang), 0);
    ub.position.x = 0; ub.position.z = 0;
    if (sh) { sh.rotation.x = -0.44; sh.rotation.z = 0; }
    f.anim3d.root.updateMatrixWorld(true);
    muzzleObj.getWorldPosition(_muzzleTmpVec);

    rootPos.set(prevRx, prevRy, prevRz);
    ub.rotation.set(prevRotX, prevYaw, prevRotZ);
    ub.position.x = prevUbX; ub.position.z = prevUbZ;
    if (sh) { sh.rotation.x = prevShX; sh.rotation.z = prevShZ; }
    f.anim3d.root.updateMatrixWorld(true);

    return {
      x: _muzzleTmpVec.x / WORLD_SCALE + ARENA_W / 2,
      y: _muzzleTmpVec.z / WORLD_SCALE + ARENA_H / 2,
      y3d: Math.max(0.95, _muzzleTmpVec.y)
    };
  }
  const sideSign = slotKey === 'leftArm' ? -1 : 1;
  return {
    x: f.x + Math.cos(ang) * (f.radius + 6) + Math.cos(ang + Math.PI / 2) * (sideSign * (f.radius * 0.78)),
    y: f.y + Math.sin(ang) * (f.radius + 6) + Math.sin(ang + Math.PI / 2) * (sideSign * (f.radius * 0.78)),
    y3d: 1.45
  };
}

function clearWhipPull(f) {
  if (!f || !f.whipPull) return;
  if (f.whipPull.whip3d && typeof disposeWhipLine3D === 'function') {
    disposeWhipLine3D(f.whipPull.whip3d);
  }
  f.whipPull = null;
}

function startWhipPull(target, attacker, pullDur = 0.22) {
  if (!target || !attacker || target.hp <= 0 || attacker.hp <= 0) return;
  clearWhipPull(target);
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const d = Math.hypot(dx, dy);
  const stopDist = attacker.radius + target.radius + 22;
  const nx = d > 1 ? dx / d : Math.cos(attacker.angle);
  const ny = d > 1 ? dy / d : Math.sin(attacker.angle);
  const destX = d > stopDist ? attacker.x + nx * stopDist : target.x;
  const destY = d > stopDist ? attacker.y + ny * stopDist : target.y;
  let whip3d = null;
  if (arenaDynamicGroup && typeof createWhipLine3D === 'function') {
    whip3d = createWhipLine3D('#d946ef', 10);
    updateWhipLine3D(whip3d, attacker.x, attacker.y, target.x, target.y, 1.4, 0.42, 0);
    arenaDynamicGroup.add(whip3d.grp);
  }
  target.whipPull = {
    timer: pullDur,
    maxDur: pullDur,
    startX: target.x,
    startY: target.y,
    targetX: destX,
    targetY: destY,
    attacker,
    whip3d
  };
  spawnFloatingText(target.x, target.y - 44, '🪢 AGGANCIATO!', '#f0abfc', 13);
}

function spawnMeleeConeSlash(x, y, angle, rangePx, coneAngle, colorHex) {
  if (!battleState || !arenaDynamicGroup || typeof createMeleeConeSlash3D !== 'function') return;
  const slash3d = createMeleeConeSlash3D(x, y, angle, rangePx, coneAngle, colorHex);
  arenaDynamicGroup.add(slash3d.grp);
  battleState.meleeSlashes.push({
    slash3d,
    life: 0.22,
    maxLife: 0.22
  });
}

function hasWallBlockingSegment(x1, y1, x2, y2) {
  for (const w of ARENA_WALLS) {
    if (segmentHitsRectT(x1, y1, x2, y2, w.x, w.y, w.w, w.h) >= 0) return true;
  }
  return false;
}

function fireArm(f, slotKey, aimOpts = null) {
  const armId = getFighterArmId(f, slotKey);
  if (!armId || !ITEMS[armId]) return false;
  const infAmmo = hasInfiniteArmAmmo(f, slotKey);
  if (f.hp <= 0 || f.reload[slotKey] > 0 || f.cd[slotKey] > 0 || (!infAmmo && f.ammo[slotKey] <= 0)) return false;
  f.autoReloadProg[slotKey] = 0;
  f.autoReloadIdle[slotKey] = 0;
  f.autoReloadUiSpan[slotKey] = 0;
  revealFighterInBush(f);
  f.minimapFireTimer = 0.65;
  const item = ITEMS[armId];
  const shotAngle = (aimOpts && typeof aimOpts.angle === 'number') ? aimOpts.angle : f.angle;

  // Animazione 100% indipendente sul braccio + contraccolpo elastico del busto!
  if (f.anim3d) {
    if (slotKey === 'leftArm') {
      f.anim3d.aimL = 1.0; f.anim3d.recoilL = 1.0; f.anim3d.muzzleTimerL = 0.09; f.anim3d.spinL = 1.0;
    } else if (slotKey === 'rightArm') {
      f.anim3d.aimR = 1.0; f.anim3d.recoilR = 1.0; f.anim3d.muzzleTimerR = 0.09; f.anim3d.spinR = 1.0;
    }
    if (typeof triggerHeroShotKick === 'function') {
      const kickPower = item.damage >= 130 ? 1.4 : (item.damage >= 95 ? 1.15 : (item.cooldown <= 0.22 ? 0.5 : 0.85));
      triggerHeroShotKick(f.anim3d, slotKey === 'leftArm' ? -1 : 1, kickPower);
    }
  }

  // Calcolo posizione esatta della bocca dell'arma in 3D
  let ox, oy, y3d = 1.45;
  if (aimOpts && typeof aimOpts.ox === 'number' && typeof aimOpts.oy === 'number') {
    ox = aimOpts.ox;
    oy = aimOpts.oy;
    y3d = aimOpts.y3d || 1.45;
  } else {
    const mPos = getArmMuzzlePos2D(f, slotKey, shotAngle);
    ox = mPos.x; oy = mPos.y; y3d = mPos.y3d;
  }

  if (item.isMelee) {
    // Attacco corpo a corpo a cono (Feral Claw)
    const cone = item.coneAngle || 1.35;
    const halfCone = cone * 0.5;
    const dmg = Math.round(item.damage * f.dmgMult * (f.overclockTimer > 0 ? 1.25 : 1));
    spawnMeleeConeSlash(f.x, f.y, shotAngle, item.range, cone, item.color || '#ec4899');
    spawnDirectionalSparks(ox, oy, Math.cos(shotAngle), Math.sin(shotAngle), item.color || '#ec4899', 6, { speed: 210, life: 0.2, spread: cone * 0.7 });

    if (battleState.pendingVictory === null) {
      for (const o of battleState.fighters) {
        if (o.team === f.team || o.hp <= 0) continue;
        const d = dist(f.x, f.y, o.x, o.y);
        if (d > item.range + o.radius) continue;
        const angTo = Math.atan2(o.y - f.y, o.x - f.x);
        let diff = angTo - shotAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const angTol = halfCone + Math.atan2(o.radius, Math.max(18, d));
        if (Math.abs(diff) <= angTol && (f.flyTimer > 0 || !hasWallBlockingSegment(f.x, f.y, o.x, o.y))) {
          spawnDirectionalSparks(o.x, o.y, Math.cos(angTo), Math.sin(angTo), '#f472b6', 7, { speed: 200, life: 0.22 });
          damageFighter(o, dmg, f, { isArmHit: true });
        }
      }
      for (const cr of (ARENA_DESTRUCTIBLES || [])) {
        if (cr.destroyed) continue;
        const cx = cr.x + cr.w / 2, cy = cr.y + cr.h / 2;
        const d = dist(f.x, f.y, cx, cy);
        if (d > item.range + Math.max(cr.w, cr.h) * 0.55) continue;
        const angTo = Math.atan2(cy - f.y, cx - f.x);
        let diff = angTo - shotAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= halfCone + 0.35) {
          damageDestructibleCrate(cr, dmg);
        }
      }
      if (battleState.escort && f.team === battleState.escort.defendTeam && !battleState.escort.recovering) {
        const esc = battleState.escort;
        const d = dist(f.x, f.y, esc.x, esc.y);
        if (d <= item.range + esc.radius) {
          const angTo = Math.atan2(esc.y - f.y, esc.x - f.x);
          let diff = angTo - shotAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= halfCone + Math.atan2(esc.radius, Math.max(18, d))) {
            damageEscortRobot(dmg, f);
          }
        }
      }
    }
  } else {
    spawnParticles(ox, oy, '#fef08a', 3, 65, { life: 0.14, size: 2.2, y3d });

    let travelDist = item.range;
    if (item.lob) {
      if (aimOpts && aimOpts.manual && typeof aimOpts.targetDist === 'number') {
        travelDist = clamp(aimOpts.targetDist, 90, item.range);
      } else if (aimOpts && aimOpts.target) {
        travelDist = clamp(dist(ox, oy, aimOpts.target.x, aimOpts.target.y), 90, item.range);
      } else {
        const tgt = findNearestEnemy(f);
        if (tgt) travelDist = clamp(dist(ox, oy, tgt.x, tgt.y), 90, item.range);
      }
    }
    const lifeDur = item.lob
      ? Math.max(0.28, travelDist / item.projSpeed)
      : (item.range / item.projSpeed) + 0.15;

    for (let i = 0; i < item.count; i++) {
      const ang = shotAngle
        + (item.count === 1 ? 0 : ((i / (item.count - 1)) - 0.5) * item.spread)
        + (f.team === 'red' ? (Math.random() - 0.5) * battleState.diff.aimJitter : 0);

      const r3d = Math.max(0.18, item.projRadius * WORLD_SCALE * 1.2);
      const weaponId = item.id || 'blaster';
      const mesh = createProjectileVisual3D(weaponId, item.color, r3d, { lob: !!item.lob });
      mesh.position.set(toWorldX(ox), y3d, toWorldZ(oy));
      mesh.rotation.y = angle2dToYaw3d(ang);
      if (arenaDynamicGroup) arenaDynamicGroup.add(mesh);

      const trailW = weaponId === 'cannon' ? 0.56 : (weaponId === 'triple' ? 0.44 : (weaponId === 'minigun' ? 0.22 : 0.32));
      const trail = (!item.lob && !item.isWhip && arenaDynamicGroup)
        ? createRibbonTrail3D(item.color, trailW, state.quality3d === 'hd' ? 6 : 4)
        : null;
      if (trail) {
        updateRibbonTrail3D(trail, toWorldX(ox), y3d, toWorldZ(oy));
        arenaDynamicGroup.add(trail.mesh);
      }

      let whip3d = null;
      if (item.isWhip && arenaDynamicGroup && typeof createWhipLine3D === 'function') {
        whip3d = createWhipLine3D(item.color || '#d946ef', 10);
        updateWhipLine3D(whip3d, ox, oy, ox, oy, y3d, 0.35, 0);
        arenaDynamicGroup.add(whip3d.grp);
      }

      let shadowMesh = null;
      let lobTarget = null;
      if (item.lob && arenaDynamicGroup) {
        shadowMesh = new THREE.Mesh(SHARED_GEO.shadowDisc, getCachedProjMat(0x090d1a, 0.42));
        shadowMesh.rotation.x = -Math.PI / 2;
        shadowMesh.scale.setScalar(r3d * 1.25);
        shadowMesh.position.set(toWorldX(ox), 0.04, toWorldZ(oy));
        arenaDynamicGroup.add(shadowMesh);

        // Cerchio di atterraggio a terra con riempimento progressivo fino all'esplosione
        const landX = clamp(ox + Math.cos(ang) * travelDist, 12, ARENA_W - 12);
        const landY = clamp(oy + Math.sin(ang) * travelDist, 12, ARENA_H - 12);
        const splashR3 = Math.max(0.6, (item.splash || 68) * WORLD_SCALE);
        const tGrp = new THREE.Group();
        tGrp.position.set(toWorldX(landX), 0.055, toWorldZ(landY));
        const tCol = f.team === 'blue' ? 0xf97316 : 0xf43f5e;
        const outerR = new THREE.Mesh(
          SHARED_GEO.ringUnit,
          new THREE.MeshBasicMaterial({ color: tCol, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
        );
        outerR.rotation.x = -Math.PI / 2;
        outerR.scale.setScalar(splashR3);
        const fillDisc = new THREE.Mesh(
          SHARED_GEO.fillDiscUnit,
          new THREE.MeshBasicMaterial({ color: tCol, side: THREE.DoubleSide, transparent: true, opacity: 0.26, depthWrite: false })
        );
        fillDisc.rotation.x = -Math.PI / 2;
        fillDisc.position.y = 0.005;
        fillDisc.scale.setScalar(0.05);
        tGrp.add(outerR, fillDisc);
        arenaDynamicGroup.add(tGrp);
        lobTarget = { grp: tGrp, outerR, fillDisc, splashR3 };
      }

      battleState.projectiles.push({
        owner: f, team: f.team, weaponId, isArmShot: true,
        x: ox, y: oy, y3dBase: y3d,
        vx: Math.cos(ang) * item.projSpeed,
        vy: Math.sin(ang) * item.projSpeed,
        radius: item.projRadius,
        damage: Math.round(item.damage * f.dmgMult * (f.overclockTimer > 0 ? 1.25 : 1)),
        color: item.color,
        lob: !!item.lob,
        isWhip: !!item.isWhip,
        pullDur: item.pullDur || 0.22,
        whip3d,
        splash: item.splash || 0,
        slowMult: item.slowMult || 1,
        slowDur: item.slowDur || 0,
        homing: false,
        maxRange: item.lob ? travelDist : item.range,
        traveled: 0,
        life: lifeDur,
        maxLife: lifeDur,
        mesh, shadowMesh, trail, lobTarget
      });
    }
  }

  const effCd = getEffectiveArmCooldown(f, slotKey);
  if (infAmmo) {
    // Passiva One Gun Army: caricatore infinito e cadenza 4.5/s su P-STL
    f.ammo[slotKey] = f.maxAmmo[slotKey];
    f.reload[slotKey] = 0;
    f.reloadMax[slotKey] = 0;
    f.cd[slotKey] = effCd * (f.overclockTimer > 0 ? 0.5 : 1) * (f.team === 'red' ? battleState.diff.fireDelay : 1);
  } else {
    // Scala 1 colpo per raffica/ventaglio; a caricatore vuoto parte la ricarica automatica
    f.ammo[slotKey] = Math.max(0, f.ammo[slotKey] - 1);
    if (f.ammo[slotKey] === 0) {
      f.reload[slotKey] = item.reloadTime;
      f.reloadMax[slotKey] = item.reloadTime;
      f.cd[slotKey] = 0;
    } else {
      f.cd[slotKey] = effCd * (f.overclockTimer > 0 ? 0.5 : 1) * (f.team === 'red' ? battleState.diff.fireDelay : 1);
    }
  }

  playSound(item.isMelee ? 'dash' : (item.damage >= 110 ? 'heavy' : 'shoot'));
  return true;
}

function activateLegs(f) {
  if (f.cd.legs > 0 || f.hp <= 0) return false;
  const item = ITEMS[f.loadout.legs] || ITEMS.dash;
  f.cd.legs = item.cooldown;
  playSound('dash');
  spawnParticles(f.x, f.y, item.color, 10, 140, { y3d: 0.7 });
  if (item.turboDur) {
    f.turboTimer = item.turboDur;
    spawnFloatingText(f.x, f.y - 34, '🚀 TURBO!', '#fb923c', 15);
  } else {
    const dx = Math.hypot(f.vx, f.vy) > 0.1 ? f.vx : Math.cos(f.angle);
    const dy = Math.hypot(f.vx, f.vy) > 0.1 ? f.vy : Math.sin(f.angle);
    const l = Math.hypot(dx, dy) || 1;
    f.dashVx = (dx / l) * item.dashSpeed;
    f.dashVy = (dy / l) * item.dashSpeed;
    f.dashTimer = item.dashDur;
    f.dashInvuln = !!item.invuln;
  }
  return true;
}

function activateCore(f) {
  if (f.cd.core > 0 || f.hp <= 0) return false;
  const item = ITEMS[f.loadout.core] || ITEMS.shield;
  f.cd.core = item.cooldown;
  playSound('dash');
  if (item.type === 'shield') {
    f.shieldTimer = item.duration;
    spawnParticles(f.x, f.y, '#38bdf8', 12, 130);
    spawnFloatingText(f.x, f.y - 34, '🛡️ SCUDO!', '#7dd3fc', 15);
  } else if (item.type === 'heal') {
    const h = Math.min(f.maxHp - f.hp, item.healAmount || 220);
    f.hp += h;
    spawnParticles(f.x, f.y, '#4ade80', 14, 90, { upward: true, spread: 24, life: 0.55 });
    spawnFloatingText(f.x, f.y - 34, `+${Math.round(h)} HP`, '#4ade80', 17);
  } else if (item.type === 'stealth') {
    f.stealthTimer = item.duration;
    spawnParticles(f.x, f.y, '#c084fc', 14, 110);
    spawnFloatingText(f.x, f.y - 34, '👻 STEALTH!', '#d8b4fe', 15);
  } else if (item.type === 'fly') {
    f.flyTimer = item.duration;
    spawnParticles(f.x, f.y, '#facc15', 14, 150);
    spawnFloatingText(f.x, f.y - 34, '✈️ VOLO!', '#fde047', 15);
  } else if (item.type === 'agility') {
    f.agilityTimer = item.duration || 3.5;
    f.agilityDodgeChance = item.dodgeChance || 0.40;
    spawnParticles(f.x, f.y, '#f472b6', 14, 135);
    spawnFloatingText(f.x, f.y - 34, '⚡ AGILITÀ +40%!', '#f9a8d4', 15);
  }
  return true;
}

function activateOverride(f) {
  if (f.overrideCharge < 100 || f.hp <= 0) return false;
  const item = ITEMS[f.loadout.override] || ITEMS.superlaser;
  if (item.type === 'grand_theft' && f.grandTheftArmed) return false;
  if (item.type !== 'overclock' && item.type !== 'grand_theft') {
    revealFighterInBush(f);
    f.minimapFireTimer = 0.85;
    if (f.isPlayer && (item.type === 'laser' || item.type === 'missiles')) {
      if (state.controlMode === 'pc' && pcMouse.hasAim) {
        updatePcMouseArenaPos();
        const dx = pcMouse.arenaX - f.x, dy = pcMouse.arenaY - f.y;
        if (Math.hypot(dx, dy) > 4) f.angle = Math.atan2(dy, dx);
      } else if (state.controlMode === 'mobile' && !mobileAim.leftArm.manual && !mobileAim.rightArm.manual && !mobileAim.stolenArm.manual) {
        const tgt = findNearestEnemy(f);
        if (tgt) f.angle = Math.atan2(tgt.y - f.y, tgt.x - f.x);
      }
      f.fireFaceAngle = f.angle;
      f.fireFaceTimer = 0.32;
    }
  }
  f.overrideCharge = 0;
  playSound('super');
  battleState.shake = Math.max(battleState.shake, 0.85);

  if (item.type === 'laser') {
    const x2 = f.x + Math.cos(f.angle) * 760;
    const y2 = f.y + Math.sin(f.angle) * 760;
    spawnBeam3D({ x1: f.x, y1: f.y, x2, y2, color: '#38bdf8', life: 0.36, maxLife: 0.36 });
    spawnParticles(f.x + Math.cos(f.angle) * 26, f.y + Math.sin(f.angle) * 26, '#7dd3fc', 14, 180);
    for (const o of battleState.fighters) {
      if (o.team !== f.team && o.hp > 0) {
        const t = clamp(((o.x - f.x) * (x2 - f.x) + (o.y - f.y) * (y2 - f.y)) / (760 * 760), 0, 1);
        if (dist(o.x, o.y, f.x + t * (x2 - f.x), f.y + t * (y2 - f.y)) < o.radius + 24) {
          damageFighter(o, Math.round(item.damage * f.dmgMult), f);
        }
      }
    }
    if (battleState.escort && f.team === battleState.escort.defendTeam && !battleState.escort.recovering) {
      const esc = battleState.escort;
      const t = clamp(((esc.x - f.x) * (x2 - f.x) + (esc.y - f.y) * (y2 - f.y)) / (760 * 760), 0, 1);
      if (dist(esc.x, esc.y, f.x + t * (x2 - f.x), f.y + t * (y2 - f.y)) < esc.radius + 24) {
        damageEscortRobot(Math.round(item.damage * f.dmgMult), f);
      }
    }
  } else if (item.type === 'shockwave') {
    spawnBeam3D({ ring: true, x1: f.x, y1: f.y, r: item.radius, color: '#2dd4bf', life: 0.36, maxLife: 0.36 });
    spawnParticles(f.x, f.y, '#2dd4bf', 18, 220);
    for (const o of battleState.fighters) {
      if (o.team !== f.team && o.hp > 0) {
        const d = dist(f.x, f.y, o.x, o.y);
        if (d <= item.radius) {
          const landed = damageFighter(o, Math.round(item.damage * f.dmgMult), f);
          if (landed && o.hp > 0) {
            const pushAng = Math.atan2(o.y - f.y, o.x - f.x);
            o.x += Math.cos(pushAng) * 44;
            o.y += Math.sin(pushAng) * 44;
            resolveWallCollision(o);
          }
        }
      }
    }
    if (battleState.escort && f.team === battleState.escort.defendTeam && !battleState.escort.recovering) {
      if (dist(f.x, f.y, battleState.escort.x, battleState.escort.y) <= item.radius + battleState.escort.radius) {
        damageEscortRobot(Math.round(item.damage * f.dmgMult), f);
      }
    }
  } else if (item.type === 'missiles') {
    for (let i = 0; i < item.count; i++) {
      const ang = f.angle + ((i / (item.count - 1)) - 0.5) * 1.45;
      const r3d = 0.34;
      const mesh = createProjectileVisual3D('missiles', '#f97316', r3d, { homing: true });
      mesh.position.set(toWorldX(f.x), 2.1, toWorldZ(f.y));
      mesh.rotation.y = angle2dToYaw3d(ang);
      if (arenaDynamicGroup) arenaDynamicGroup.add(mesh);
      const trail = arenaDynamicGroup ? createRibbonTrail3D('#fb923c', 0.30, state.quality3d === 'hd' ? 5 : 4) : null;
      if (trail) {
        updateRibbonTrail3D(trail, toWorldX(f.x), 2.1, toWorldZ(f.y));
        arenaDynamicGroup.add(trail.mesh);
      }
      battleState.projectiles.push({
        owner: f, team: f.team, weaponId: 'missiles', x: f.x, y: f.y, y3dBase: 2.1,
        vx: Math.cos(ang) * 360, vy: Math.sin(ang) * 360,
        radius: 7.5, damage: Math.round(item.damage * f.dmgMult),
        color: '#f97316', lob: true, splash: 46, homing: true,
        life: 2.3, maxLife: 2.3, mesh, shadowMesh: null, trail, lobTarget: null
      });
    }
  } else if (item.type === 'overclock') {
    f.overclockTimer = item.duration;
    spawnParticles(f.x, f.y, '#facc15', 18, 160);
    spawnFloatingText(f.x, f.y - 36, '🌟 OVERCLOCK!', '#fde047', 17);
  } else if (item.type === 'grand_theft') {
    f.grandTheftArmed = true;
    spawnParticles(f.x, f.y, '#ec4899', 18, 165);
    spawnFloatingText(f.x, f.y - 38, '🎭 GRAND THEFT!', '#f472b6', 17);
  }
  return true;
}

function damageFighter(target, amount, attacker, opts = null) {
  if (target.hp <= 0) return false;
  const isBleed = !!(opts && opts.isBleed);

  if (!isBleed) {
    if (target.dashTimer > 0 && target.dashInvuln) return false;
    if (target.shieldTimer > 0) {
      spawnParticles(target.x, target.y, '#7dd3fc', 5, 110);
      spawnFloatingText(target.x, target.y - 26, 'BLOCCATO', '#7dd3fc', 13);
      return false;
    }
    // Passiva Speedster (20%) o Nucleo Agility Plus (40%): schiva colpo e annulla danni + effetti/CC
    const speedsterDodged = target.charId === 'speedster' && isFighterPassiveActive(target) && Math.random() < 0.20;
    const agilityDodged = !speedsterDodged && target.agilityTimer > 0 && Math.random() < (target.agilityDodgeChance || 0.40);
    if (speedsterDodged || agilityDodged) {
      playSound('dash');
      spawnParticles(target.x, target.y, '#fde047', 6, 135, { life: 0.28, size: 2.8 });
      spawnFloatingText(target.x, target.y - 30, 'SCHIVATO!', '#fde047', 14);
      return false;
    }
  }

  // Passiva Tank (Armored Skin) & riduzioni: ignorate dal sanguinamento Deep Wounds
  let finalAmount;
  if (isBleed) {
    finalAmount = Math.max(1, Math.round(amount));
  } else {
    const armoredSkinMult = (target.charId === 'tank' && isFighterPassiveActive(target)) ? 0.5 : 1;
    finalAmount = Math.max(1, Math.round(amount * (1 - (target.dmgReduction || 0)) * armoredSkinMult));
  }

  target.hp = Math.max(0, target.hp - finalAmount);
  target.hitFlash = 0.14;
  if (target.hp > 0 && target.anim3d && typeof triggerHeroHurt === 'function') {
    triggerHeroHurt(target.anim3d, attacker ? attacker.x : null, attacker ? attacker.y : null, target.x, target.y, target.aimYaw);
  }
  target.overrideCharge = Math.min(100, target.overrideCharge + finalAmount * 0.06);
  if (attacker && attacker.hp > 0) {
    attacker.overrideCharge = Math.min(100, attacker.overrideCharge + finalAmount * 0.11);
  }
  playSound('hit');
  spawnParticles(target.x, target.y, isBleed ? '#e11d48' : target.color, 6, 130);
  spawnFloatingText(
    target.x, target.y - 28,
    isBleed ? `🩸 -${finalAmount}` : `-${finalAmount}`,
    isBleed ? '#fb7185' : (target.team === 'red' ? '#fde047' : '#fb7185'),
    isBleed ? 15 : 16
  );

  if (!isBleed && opts && opts.slowDur > 0 && target.hp > 0) {
    target.slowTimer = Math.max(target.slowTimer || 0, opts.slowDur);
    target.slowMult = Math.min(target.slowMult || 1, opts.slowMult || 0.8);
    spawnParticles(target.x, target.y, '#38bdf8', 5, 95);
    spawnFloatingText(target.x, target.y - 46, '🐌 -20% VEL', '#7dd3fc', 12);
  }

  if (!isBleed && opts && opts.isWhip && target.hp > 0 && attacker && attacker.hp > 0) {
    startWhipPull(target, attacker, opts.pullDur || 0.22);
  }

  // Passiva Kat (Deep Wounds): si applica sui colpi (inclusa MOD rubata) e resetta il timer dei 3 tick
  if (!isBleed && opts && opts.isArmHit && target.hp > 0 && attacker && attacker.charId === 'kat' && target.team !== attacker.team && isFighterPassiveActive(attacker)) {
    const wasBleeding = !!target.bleed;
    target.bleed = { ticksLeft: 3, timer: 1.5, attacker, fxTimer: 0.25 };
    if (!wasBleeding) {
      spawnFloatingText(target.x, target.y - 48, '🩸 SANGUINA!', '#f43f5e', 13);
    }
  }

  if (target.hp <= 0) {
    target.hitFlash = 0;
    target.minimapFireTimer = 0;
    target.bleed = null;
    target.agilityTimer = 0;
    target.grandTheftArmed = false;
    target.stolenArm = null;
    clearWhipPull(target);
    if (target.isPlayer) syncStolenArmMobileButton(target);
    ['leftArm', 'rightArm', 'stolenArm'].forEach(k => {
      target.autoReloadProg[k] = 0;
      target.autoReloadIdle[k] = 0;
      target.autoReloadUiSpan[k] = 0;
    });
    if (target.anim3d) {
      target.anim3d.root.visible = false;
      target.anim3d.muzzleTimerL = 0;
      target.anim3d.muzzleTimerR = 0;
      if (target.anim3d.muzzleL) target.anim3d.muzzleL.visible = false;
      if (target.anim3d.muzzleR) target.anim3d.muzzleR.visible = false;
    }
    spawnExplosion(target.x, target.y, target.color);
    if (battleState?.ctf) {
      const c = getCarriedFlag(target);
      if (c) {
        c.carrier = null;
        c.state = 'dropped';
        c.x = target.x;
        c.y = target.y;
        spawnFloatingText(target.x, target.y - 40, '🚩 BANDIERA CADUTA!', '#fbbf24', 15);
      }
    }
    if (battleState?.ctf || battleState?.escort) {
      target.respawnTimer = 5.0;
    }
    // Ulti Grand Theft: su eliminazione (anche da sanguinamento) ruba la MOD braccio con DMG/s più alto
    if (attacker && attacker.hp > 0 && attacker.team !== target.team && attacker.grandTheftArmed) {
      const lId = target.loadout?.leftArm;
      const rId = target.loadout?.rightArm;
      const lDps = getArmDps(lId);
      const rDps = getArmDps(rId);
      const bestArmId = rDps > lDps ? rId : (lId || rId);
      if (bestArmId && ITEMS[bestArmId]) {
        attacker.grandTheftArmed = false;
        attacker.stolenArm = bestArmId;
        const stItem = ITEMS[bestArmId];
        attacker.cd.stolenArm = 0;
        attacker.ammo.stolenArm = stItem.magSize;
        attacker.maxAmmo.stolenArm = stItem.magSize;
        attacker.reload.stolenArm = 0;
        attacker.reloadMax.stolenArm = 0;
        attacker.autoReloadProg.stolenArm = 0;
        attacker.autoReloadIdle.stolenArm = 0;
        attacker.autoReloadUiSpan.stolenArm = 0;
        playSound('super');
        spawnParticles(attacker.x, attacker.y, '#ec4899', 16, 175);
        spawnFloatingText(attacker.x, attacker.y - 44, `🎭 RUBATA: ${stItem.name.toUpperCase()}!`, '#f472b6', 16);
        if (attacker.isPlayer) syncStolenArmMobileButton(attacker);
      }
    }
    if (attacker?.isPlayer && target.team !== attacker.team) {
      state.killsByChar[attacker.charId] = (state.killsByChar[attacker.charId] || 0) + 1;
      saveState();
    }
  }
  return true;
}

function resolveWallCollision(f) {
  f.x = clamp(f.x, f.radius + 8, ARENA_W - f.radius - 8);
  f.y = clamp(f.y, f.radius + 8, ARENA_H - f.radius - 8);
  if (f.flyTimer > 0) return;
  const pushOut = (rect) => {
    const cx = clamp(f.x, rect.x, rect.x + rect.w);
    const cy = clamp(f.y, rect.y, rect.y + rect.h);
    const dx = f.x - cx, dy = f.y - cy, d = Math.hypot(dx, dy);
    if (d < f.radius) {
      const p = f.radius - d;
      f.x += (dx / (d || 1)) * p;
      f.y += (dy / (d || 1)) * p;
    }
  };
  for (const w of ARENA_WALLS) pushOut(w);
  for (const h of (ARENA_HAZARDS || [])) pushOut(h);
  for (const d of (ARENA_DESTRUCTIBLES || [])) {
    if (!d.destroyed) pushOut(d);
  }
}

function segmentHitsRectT(x1, y1, x2, y2, rx, ry, rw, rh) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return -1;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return -1;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return -1;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1 ? t0 : -1;
}

// Griglia di navigazione A* dinamica per aggirare muri, vasche di acido e casse distruttibili
const NAV_CELL = 32;
let NAV_COLS = Math.floor(ARENA_W / NAV_CELL);
let NAV_ROWS = Math.floor(ARENA_H / NAV_CELL);
let NAV_TOTAL = NAV_COLS * NAV_ROWS;
let NAV_WALKABLE = new Uint8Array(NAV_TOTAL);
let _navG = new Float32Array(NAV_TOTAL);
let _navF = new Float32Array(NAV_TOTAL);
let _navFrom = new Int32Array(NAV_TOTAL);
let _navClosed = new Uint8Array(NAV_TOTAL);
let _navInOpen = new Uint8Array(NAV_TOTAL);
const _navOpen = [];
const _navDirs = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]
];
let navGridReady = false;

function initNavGrid() {
  if (navGridReady) return;
  navGridReady = true;
  NAV_COLS = Math.floor(ARENA_W / NAV_CELL);
  NAV_ROWS = Math.floor(ARENA_H / NAV_CELL);
  NAV_TOTAL = NAV_COLS * NAV_ROWS;
  if (NAV_WALKABLE.length !== NAV_TOTAL) {
    NAV_WALKABLE = new Uint8Array(NAV_TOTAL);
    _navG = new Float32Array(NAV_TOTAL);
    _navF = new Float32Array(NAV_TOTAL);
    _navFrom = new Int32Array(NAV_TOTAL);
    _navClosed = new Uint8Array(NAV_TOTAL);
    _navInOpen = new Uint8Array(NAV_TOTAL);
  }
  const wallPad = 30;
  for (let r = 0; r < NAV_ROWS; r++) {
    const cy = (r + 0.5) * NAV_CELL;
    for (let c = 0; c < NAV_COLS; c++) {
      const cx = (c + 0.5) * NAV_CELL;
      let ok = cx >= 28 && cx <= ARENA_W - 28 && cy >= 28 && cy <= ARENA_H - 28;
      if (ok) {
        for (const w of ARENA_WALLS) {
          if (cx > w.x - wallPad && cx < w.x + w.w + wallPad && cy > w.y - wallPad && cy < w.y + w.h + wallPad) {
            ok = false; break;
          }
        }
      }
      if (ok) {
        for (const h of (ARENA_HAZARDS || [])) {
          if (cx > h.x - wallPad && cx < h.x + h.w + wallPad && cy > h.y - wallPad && cy < h.y + h.h + wallPad) {
            ok = false; break;
          }
        }
      }
      if (ok) {
        for (const d of (ARENA_DESTRUCTIBLES || [])) {
          if (!d.destroyed && cx > d.x - wallPad && cx < d.x + d.w + wallPad && cy > d.y - wallPad && cy < d.y + d.h + wallPad) {
            ok = false; break;
          }
        }
      }
      NAV_WALKABLE[r * NAV_COLS + c] = ok ? 1 : 0;
    }
  }
}

function hasClearPath(x1, y1, x2, y2, pad) {
  for (const w of ARENA_WALLS) {
    if (segmentHitsRectT(x1, y1, x2, y2, w.x - pad, w.y - pad, w.w + pad * 2, w.h + pad * 2) >= 0) return false;
  }
  for (const h of (ARENA_HAZARDS || [])) {
    if (segmentHitsRectT(x1, y1, x2, y2, h.x - pad, h.y - pad, h.w + pad * 2, h.h + pad * 2) >= 0) return false;
  }
  for (const d of (ARENA_DESTRUCTIBLES || [])) {
    if (!d.destroyed && segmentHitsRectT(x1, y1, x2, y2, d.x - pad, d.y - pad, d.w + pad * 2, d.h + pad * 2) >= 0) return false;
  }
  return true;
}

function findNearestWalkableCell(x, y) {
  initNavGrid();
  const c0 = clamp(Math.floor(x / NAV_CELL), 0, NAV_COLS - 1);
  const r0 = clamp(Math.floor(y / NAV_CELL), 0, NAV_ROWS - 1);
  if (NAV_WALKABLE[r0 * NAV_COLS + c0]) return { c: c0, r: r0 };
  let best = null, bestD2 = Infinity;
  for (let rad = 1; rad <= 10; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      const r = r0 + dr;
      if (r < 0 || r >= NAV_ROWS) continue;
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = c0 + dc;
        if (c < 0 || c >= NAV_COLS) continue;
        if (!NAV_WALKABLE[r * NAV_COLS + c]) continue;
        const cx = (c + 0.5) * NAV_CELL, cy = (r + 0.5) * NAV_CELL;
        const d2 = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (d2 < bestD2) { bestD2 = d2; best = { c, r }; }
      }
    }
    if (best) return best;
  }
  return { c: c0, r: r0 };
}

function computeNavPath(sx, sy, gx, gy) {
  initNavGrid();
  const sCell = findNearestWalkableCell(sx, sy);
  const gCell = findNearestWalkableCell(gx, gy);
  const startIdx = sCell.r * NAV_COLS + sCell.c;
  const goalIdx = gCell.r * NAV_COLS + gCell.c;

  if (startIdx === goalIdx) {
    return [{ x: (gCell.c + 0.5) * NAV_CELL, y: (gCell.r + 0.5) * NAV_CELL }];
  }

  _navG.fill(1e9);
  _navF.fill(1e9);
  _navFrom.fill(-1);
  _navClosed.fill(0);
  _navInOpen.fill(0);
  _navOpen.length = 0;

  _navG[startIdx] = 0;
  _navF[startIdx] = Math.hypot(gCell.c - sCell.c, gCell.r - sCell.r);
  _navInOpen[startIdx] = 1;
  _navOpen.push(startIdx);

  let found = false;
  while (_navOpen.length > 0) {
    let bestPos = 0;
    let bestF = _navF[_navOpen[0]];
    for (let i = 1; i < _navOpen.length; i++) {
      const fi = _navF[_navOpen[i]];
      if (fi < bestF) { bestF = fi; bestPos = i; }
    }
    const cur = _navOpen[bestPos];
    _navOpen[bestPos] = _navOpen[_navOpen.length - 1];
    _navOpen.pop();
    _navInOpen[cur] = 0;
    _navClosed[cur] = 1;

    if (cur === goalIdx) { found = true; break; }

    const cc = cur % NAV_COLS;
    const cr = (cur - cc) / NAV_COLS;
    const curG = _navG[cur];

    for (let d = 0; d < 8; d++) {
      const dc = _navDirs[d][0], dr = _navDirs[d][1], cost = _navDirs[d][2];
      const nc = cc + dc, nr = cr + dr;
      if (nc < 0 || nc >= NAV_COLS || nr < 0 || nr >= NAV_ROWS) continue;
      const nIdx = nr * NAV_COLS + nc;
      if (_navClosed[nIdx] || !NAV_WALKABLE[nIdx]) continue;
      // Evita di tagliare gli spigoli dei muri in diagonale
      if (dc !== 0 && dr !== 0 && (!NAV_WALKABLE[cr * NAV_COLS + nc] || !NAV_WALKABLE[nr * NAV_COLS + cc])) continue;

      const tentG = curG + cost;
      if (tentG < _navG[nIdx]) {
        _navFrom[nIdx] = cur;
        _navG[nIdx] = tentG;
        _navF[nIdx] = tentG + Math.hypot(gCell.c - nc, gCell.r - nr);
        if (!_navInOpen[nIdx]) {
          _navInOpen[nIdx] = 1;
          _navOpen.push(nIdx);
        }
      }
    }
  }

  if (!found) return [{ x: (gCell.c + 0.5) * NAV_CELL, y: (gCell.r + 0.5) * NAV_CELL }];

  const rev = [];
  let cur = goalIdx;
  while (cur !== -1) {
    const c = cur % NAV_COLS;
    const r = (cur - c) / NAV_COLS;
    rev.push({ x: (c + 0.5) * NAV_CELL, y: (r + 0.5) * NAV_CELL });
    cur = _navFrom[cur];
  }
  rev.reverse();
  if (rev.length > 1 && dist(sx, sy, rev[0].x, rev[0].y) < 22) rev.shift();
  return rev;
}

function steerAroundWalls(f, gx, gy) {
  const dxGoal = gx - f.x, dyGoal = gy - f.y;
  const distGoal = Math.hypot(dxGoal, dyGoal);
  if (distGoal < 6) return { vx: 0, vy: 0, detouring: false };
  if (f.flyTimer > 0 || hasClearPath(f.x, f.y, gx, gy, f.radius + 6)) {
    f.aiPath = null;
    return { vx: dxGoal / distGoal, vy: dyGoal / distGoal, detouring: false };
  }

  const needRefresh = !f.aiPath || f.aiPath.length === 0 || (f.aiPathTimer || 0) <= 0 || dist(gx, gy, f.aiPathGoalX || 0, f.aiPathGoalY || 0) > 56;
  if (needRefresh) {
    f.aiPath = computeNavPath(f.x, f.y, gx, gy);
    f.aiPathGoalX = gx;
    f.aiPathGoalY = gy;
    f.aiPathTimer = 0.28;
  }

  while (f.aiPath.length > 1 && dist(f.x, f.y, f.aiPath[0].x, f.aiPath[0].y) < 26) {
    f.aiPath.shift();
  }

  // Smussamento traiettoria: punta direttamente al waypoint più lontano visibile
  let targetIdx = 0;
  const maxLook = Math.min(f.aiPath.length - 1, 8);
  for (let k = maxLook; k >= 1; k--) {
    if (hasClearPath(f.x, f.y, f.aiPath[k].x, f.aiPath[k].y, f.radius + 5)) {
      targetIdx = k;
      break;
    }
  }
  if (targetIdx > 0) f.aiPath.splice(0, targetIdx);

  const wp = f.aiPath[0];
  const ddx = wp.x - f.x, ddy = wp.y - f.y;
  const l = Math.hypot(ddx, ddy);
  if (l < 1) return { vx: dxGoal / distGoal, vy: dyGoal / distGoal, detouring: true };
  return { vx: ddx / l, vy: ddy / l, detouring: true };
}

function tryAiFireArms(f, d) {
  const slots = f.stolenArm ? ['leftArm', 'rightArm', 'stolenArm'] : ['leftArm', 'rightArm'];
  slots.forEach(slotKey => {
    const armId = getFighterArmId(f, slotKey);
    const w = armId ? ITEMS[armId] : null;
    if (!w) return;
    const hasShot = hasInfiniteArmAmmo(f, slotKey) || f.ammo[slotKey] > 0;
    if (f.cd[slotKey] <= 0 && f.reload[slotKey] <= 0 && hasShot && d <= w.range) {
      fireArm(f, slotKey);
      if (slotKey === 'leftArm') f.firingL = true; else if (slotKey === 'rightArm') f.firingR = true;
    }
  });
}

function updateAI(f, dt) {
  const bs = battleState;
  const target = findNearestEnemy(f);
  f.aiStrafeTimer -= dt;
  if (f.aiStrafeTimer <= 0) {
    f.aiStrafeDir *= -1;
    f.aiStrafeTimer = 1.0 + Math.random() * 1.2;
  }
  if (f.aiPathTimer > 0) f.aiPathTimer = Math.max(0, f.aiPathTimer - dt);

  if (f.aiUnstuckTimer > 0) {
    f.aiUnstuckTimer = Math.max(0, f.aiUnstuckTimer - dt);
    f.vx = f.aiUnstuckVx;
    f.vy = f.aiUnstuckVy;
    f.angle = target ? Math.atan2(target.y - f.y, target.x - f.x) : Math.atan2(f.vy, f.vx);
    if (target) tryAiFireArms(f, dist(f.x, f.y, target.x, target.y));
    return;
  }

  if (bs.ctf) {
    const ownTeam = f.team;
    const enemyTeam = ownTeam === 'blue' ? 'red' : 'blue';
    const ownBase = bs.ctf.bases[ownTeam];
    const ownFlag = bs.ctf.flags[ownTeam];
    const enemyFlag = bs.ctf.flags[enemyTeam];
    const carried = getCarriedFlag(f);

    let gx = null, gy = null;
    if (carried) {
      gx = ownBase.x; gy = ownBase.y;
    } else if (ownFlag.state === 'dropped' && !ownFlag.carrier && dist(f.x, f.y, ownFlag.x, ownFlag.y) < 520) {
      gx = ownFlag.x; gy = ownFlag.y;
    } else if (ownFlag.carrier && ownFlag.carrier.hp > 0 && !isFighterHiddenFrom(ownFlag.carrier, ownTeam) && dist(f.x, f.y, ownFlag.carrier.x, ownFlag.carrier.y) < 420) {
      gx = ownFlag.carrier.x; gy = ownFlag.carrier.y;
    } else if (!enemyFlag.carrier) {
      gx = enemyFlag.x; gy = enemyFlag.y;
    } else if (target) {
      gx = target.x; gy = target.y;
    } else if (enemyFlag.carrier && enemyFlag.carrier.hp > 0) {
      gx = enemyFlag.carrier.x; gy = enemyFlag.carrier.y;
    } else {
      gx = ARENA_W / 2; gy = ARENA_H / 2;
    }

    if (gx !== null && gy !== null) {
      const mv = steerAroundWalls(f, gx, gy);
      f.vx = mv.vx; f.vy = mv.vy;
      f.angle = target ? Math.atan2(target.y - f.y, target.x - f.x) : Math.atan2(f.vy, f.vx);
    } else {
      f.vx = f.vy = 0;
    }

    if (target) {
      const d = dist(f.x, f.y, target.x, target.y);
      tryAiFireArms(f, d);
      if (f.overrideCharge >= 100 && d < 500) activateOverride(f);
      if (f.hp < f.maxHp * 0.45 && f.cd.core <= 0) activateCore(f);
    }
    if (carried && f.cd.legs <= 0) activateLegs(f);
    return;
  }

  if (bs.escort) {
    const esc = bs.escort;
    const dRobot = dist(f.x, f.y, esc.x, esc.y);
    const mv = steerAroundWalls(f, esc.x, esc.y);
    f.vx = dRobot > 48 ? mv.vx : 0;
    f.vy = dRobot > 48 ? mv.vy : 0;

    // Chi difende può sparare al robot (se non sta già rigenerando) o ai nemici vicini
    const canShootRobot = f.team === esc.defendTeam && !esc.recovering && dRobot < 380;
    if (target && (!canShootRobot || dist(f.x, f.y, target.x, target.y) < dRobot + 60)) {
      const d = dist(f.x, f.y, target.x, target.y);
      f.angle = Math.atan2(target.y - f.y, target.x - f.x);
      tryAiFireArms(f, d);
      if (f.overrideCharge >= 100 && d < 500) activateOverride(f);
    } else if (canShootRobot) {
      f.angle = Math.atan2(esc.y - f.y, esc.x - f.x);
      tryAiFireArms(f, dRobot);
    } else if (Math.hypot(f.vx, f.vy) > 0.1) {
      f.angle = Math.atan2(f.vy, f.vx);
    }
    if (f.hp < f.maxHp * 0.45 && f.cd.core <= 0) activateCore(f);
    return;
  }

  if (!target) {
    // Pattuglia verso i cespugli / centro arena quando tutti i nemici sono nascosti
    if (dist(f.x, f.y, f.aiPatrolX, f.aiPatrolY) < 42) {
      const b = ARENA_BUSHES[Math.floor(Math.random() * ARENA_BUSHES.length)];
      f.aiPatrolX = b.x + b.w / 2;
      f.aiPatrolY = b.y + b.h / 2;
    }
    const mv = steerAroundWalls(f, f.aiPatrolX, f.aiPatrolY);
    f.vx = mv.vx; f.vy = mv.vy;
    if (Math.hypot(f.vx, f.vy) > 0.1) f.angle = Math.atan2(f.vy, f.vx);
    return;
  }

  const d = dist(f.x, f.y, target.x, target.y);
  const ang = Math.atan2(target.y - f.y, target.x - f.x);
  f.angle = ang;

  const minArmRange = Math.min(ITEMS[f.loadout.leftArm]?.range || 600, ITEMS[f.loadout.rightArm]?.range || 600);
  const retreatDist = minArmRange < 240 ? 75 : 160;
  const strafeDist = minArmRange < 240 ? 150 : 300;
  let gx = target.x, gy = target.y;
  if (d < retreatDist) {
    gx = clamp(f.x - Math.cos(ang) * 180, 64, ARENA_W - 64);
    gy = clamp(f.y - Math.sin(ang) * 180, 64, ARENA_H - 64);
  } else if (d <= strafeDist) {
    gx = clamp(f.x + Math.cos(ang + Math.PI / 2) * 160 * f.aiStrafeDir, 64, ARENA_W - 64);
    gy = clamp(f.y + Math.sin(ang + Math.PI / 2) * 160 * f.aiStrafeDir, 64, ARENA_H - 64);
  }
  if (dist(f.x, f.y, gx, gy) < 28) {
    f.aiStrafeDir *= -1;
    gx = ARENA_W / 2;
    gy = ARENA_H / 2;
  }

  const mv = steerAroundWalls(f, gx, gy);
  let mx = mv.vx, my = mv.vy;
  if (!mv.detouring && d > 300) {
    mx += Math.cos(ang + Math.PI / 2) * 0.35 * f.aiStrafeDir;
    my += Math.sin(ang + Math.PI / 2) * 0.35 * f.aiStrafeDir;
  }
  const l = Math.hypot(mx, my) || 1;
  f.vx = mx / l; f.vy = my / l;
  tryAiFireArms(f, d);
  if (f.overrideCharge >= 100 && d < 520) activateOverride(f);
  if (f.hp < f.maxHp * 0.42 && f.cd.core <= 0) activateCore(f);
}

function animatePostMatchFighters(bs, t, dt) {
  if (!bs || !bs.fighters) return;
  const winTeam = bs.pendingVictory === true ? 'blue' : (bs.pendingVictory === false ? 'red' : null);
  for (const f of bs.fighters) {
    if (f.hp <= 0 || !f.anim3d) continue;
    f.anim3d.root.visible = true;
    f.anim3d.root.position.set(toWorldX(f.x), 0, toWorldZ(f.y));
    const won = winTeam !== null && f.team === winTeam;
    if (won) {
      f.legYaw = lerpAngle(f.legYaw, 0, Math.min(1, dt * 7));
      f.aimYaw = lerpAngle(f.aimYaw, 0, Math.min(1, dt * 7));
    }
    f.anim3d.lowerBody.rotation.y = f.legYaw;
    animateHerobot3D(f.anim3d, t, dt, {
      isMoving: false,
      isVictory: won,
      isDefeat: winTeam !== null && !won,
      baseUpperYaw: f.aimYaw,
      moveYaw: f.legYaw
    });
  }
}

function updateBattle(dt) {
  const bs = battleState;
  if (!bs || battlePaused) return;
  bs.elapsed = (bs.elapsed || 0) + dt;
  const t = bs.elapsed;
  if (bs.ended) {
    animatePostMatchFighters(bs, t, dt);
    if (arenaStadium3d && arenaStadium3d.userData.ledTextures) {
      const ledOff = (t * 0.08) % 1;
      for (const lt of arenaStadium3d.userData.ledTextures) lt.offset.x = ledOff;
    }
    if (typeof updateArenaDynamicProps3D === 'function') updateArenaDynamicProps3D(dt, t);
    return;
  }
  if (arenaStadium3d && arenaStadium3d.userData.ledTextures) {
    const ledOff = (t * 0.08) % 1;
    for (const lt of arenaStadium3d.userData.ledTextures) lt.offset.x = ledOff;
  }
  if (arenaStadium3d && arenaStadiumPulse.timer > 0) {
    arenaStadiumPulse.timer = Math.max(0, arenaStadiumPulse.timer - dt);
    const k = arenaStadiumPulse.timer / (arenaStadiumPulse.maxTimer || 1);
    const pulse = Math.sin(k * Math.PI * 3) * 0.5 + 0.5;
    if (arenaStadium3d.userData.beamMat && _stadiumBaseBeamCol && arenaStadiumPulse.color) {
      arenaStadium3d.userData.beamMat.opacity = 0.15 + k * (0.14 + pulse * 0.18);
      arenaStadium3d.userData.beamMat.color.lerpColors(_stadiumBaseBeamCol, arenaStadiumPulse.color, k * 0.8);
    }
    if (arenaStadium3d.userData.ledMats && _stadiumWhiteCol && arenaStadiumPulse.color) {
      for (const lm of arenaStadium3d.userData.ledMats) {
        lm.color.lerpColors(_stadiumWhiteCol, arenaStadiumPulse.color, k * 0.65 * (0.4 + 0.6 * pulse));
      }
    }
  } else if (arenaStadium3d && arenaStadium3d.userData.beamMat && arenaStadium3d.userData.beamMat.opacity > 0.155) {
    arenaStadium3d.userData.beamMat.opacity = 0.15;
    arenaStadium3d.userData.beamMat.color.setHex(0x7dd3fc);
    if (arenaStadium3d.userData.ledMats) {
      for (const lm of arenaStadium3d.userData.ledMats) lm.color.setHex(0xffffff);
    }
  }
  if (typeof updateArenaWallHits3D === 'function') updateArenaWallHits3D(dt);
  if (typeof updateArenaDynamicProps3D === 'function') updateArenaDynamicProps3D(dt, t);

  if (bs.countdown > 0) {
    bs.countdown -= dt;
    const txt = document.getElementById('countdownText');
    if (bs.countdown > 0) {
      txt.textContent = bs.countdown > 1.4 ? '3' : (bs.countdown > 0.7 ? '2' : '1');
    } else {
      document.getElementById('countdownOverlay').classList.add('hidden');
      playSound('super');
    }
    if (typeof bufferedActions !== 'undefined') {
      for (const k in bufferedActions) {
        if (bufferedActions[k] > 0) bufferedActions[k] = Math.max(0, bufferedActions[k] - dt);
      }
    }
    // Continua ad animare (incluso atterraggio spawn) durante il 3-2-1
    for (const f of bs.fighters) {
      if (f.anim3d) animateHerobot3D(f.anim3d, t, dt, { isMoving: false, baseUpperYaw: f.aimYaw, moveYaw: f.legYaw });
    }
    return;
  }

  if (bs.shake > 0) bs.shake = Math.max(0, bs.shake - dt * 2.8);

  let playerLockedTarget = null;

  if (bs.pendingVictory === null) {
    bs.matchTime = (bs.matchTime || 0) + dt;
    for (const f of bs.fighters) {
      f.firingL = false;
      f.firingR = false;

      if (f.hp <= 0) {
        if (f.isPlayer && typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
        if (f.anim3d) f.anim3d.root.visible = false;
        if ((bs.ctf || bs.escort) && f.respawnTimer > 0) {
          f.respawnTimer -= dt;
          if (f.respawnTimer <= 0) {
            const respawnAngle = f.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
            const respawnYaw = angle2dToYaw3d(respawnAngle);
            f.hp = f.maxHp;
            f.x = f.spawnX;
            f.y = f.spawnY;
            f.vx = 0;
            f.vy = 0;
            f.angle = respawnAngle;
            f.legYaw = respawnYaw;
            f.aimYaw = respawnYaw;
            f.fireFaceTimer = 0;
            f.hitFlash = 0;
            f.shieldTimer = 1.4;
            f.stealthTimer = 0;
            f.flyTimer = 0;
            f.dashTimer = 0;
            f.turboTimer = 0;
            f.overclockTimer = 0;
            f.agilityTimer = 0;
            f.grandTheftArmed = false;
            f.stolenArm = null;
            f.bleed = null;
            clearWhipPull(f);
            if (f.isPlayer) syncStolenArmMobileButton(f);
            f.slowTimer = 0;
            f.slowMult = 1;
            f.inBush = false;
            f.bushStayTimer = 0;
            f.bushHealTime = 0;
            f.bushRevealTimer = 0;
            ['leftArm', 'rightArm'].forEach(k => {
              const w = ITEMS[f.loadout[k]] || ITEMS.blaster;
              f.ammo[k] = w.magSize;
              f.maxAmmo[k] = w.magSize;
              f.reload[k] = 0;
              f.reloadMax[k] = 0;
              f.autoReloadProg[k] = 0;
              f.autoReloadIdle[k] = 0;
              f.autoReloadUiSpan[k] = 0;
              f.cd[k] = 0;
            });
            if (f.anim3d) {
              f.anim3d.aimL = 0; f.anim3d.aimR = 0;
              f.anim3d.recoilL = 0; f.anim3d.recoilR = 0;
              f.anim3d.spinL = 0; f.anim3d.spinR = 0;
              f.anim3d.bodyKick = 0; f.anim3d.hurtTimer = 0;
              f.anim3d.muzzleTimerL = 0; f.anim3d.muzzleTimerR = 0;
              f.anim3d.root.position.set(toWorldX(f.x), 0, toWorldZ(f.y));
              f.anim3d.lowerBody.rotation.set(0, respawnYaw, 0);
              f.anim3d.upperBody.rotation.set(0, respawnYaw, 0);
              f.anim3d.upperBody.position.set(0, 0, 0);
              if (typeof triggerHeroSpawnPop === 'function') triggerHeroSpawnPop(f.anim3d, 1.1);
              animateHerobot3D(f.anim3d, t, 0, {
                isMoving: false,
                isShielded: true,
                baseUpperYaw: respawnYaw,
                moveYaw: respawnYaw,
                stealthVisual: false,
                hitFlash: false
              });
              f.anim3d.root.updateMatrixWorld(true);
              f.anim3d.root.visible = true;
            }
            spawnParticles(f.x, f.y, '#38bdf8', 14, 150);
            if (f.isPlayer) spawnFloatingText(f.x, f.y - 34, '⚡ RIENTRATO!', '#7dd3fc', 16);
          }
        }
        continue;
      }

      ['leftArm', 'rightArm', 'stolenArm', 'legs', 'core'].forEach(k => { f.cd[k] = Math.max(0, (f.cd[k] || 0) - dt); });
      const reloadRate = f.overclockTimer > 0 ? 2.0 : 1.0;
      const activeArmSlots = f.stolenArm ? ['leftArm', 'rightArm', 'stolenArm'] : ['leftArm', 'rightArm'];
      activeArmSlots.forEach(k => {
        if (f.reload[k] > 0) {
          f.reload[k] = Math.max(0, f.reload[k] - dt * reloadRate);
          if (f.reload[k] === 0) {
            const w = ITEMS[getFighterArmId(f, k)] || ITEMS.blaster;
            f.ammo[k] = w.magSize;
            f.maxAmmo[k] = w.magSize;
            f.reloadMax[k] = 0;
          }
        }
      });
      f.turboTimer = Math.max(0, f.turboTimer - dt);
      f.slowTimer = Math.max(0, (f.slowTimer || 0) - dt);
      if (f.slowTimer <= 0) f.slowMult = 1;
      f.shieldTimer = Math.max(0, f.shieldTimer - dt);
      f.stealthTimer = Math.max(0, f.stealthTimer - dt);
      f.flyTimer = Math.max(0, f.flyTimer - dt);
      f.overclockTimer = Math.max(0, f.overclockTimer - dt);
      f.agilityTimer = Math.max(0, (f.agilityTimer || 0) - dt);

      // Tick sanguinamento passiva Deep Wounds (10% HP max ogni 1.5s, 3 tick, true damage)
      if (f.bleed && f.hp > 0) {
        f.bleed.timer -= dt;
        f.bleed.fxTimer = (f.bleed.fxTimer || 0) - dt;
        if (f.bleed.fxTimer <= 0) {
          f.bleed.fxTimer = 0.30;
          if (!isFighterHiddenFrom(f, 'blue')) {
            spawnParticles(f.x, f.y, '#e11d48', 2, 55, { upward: true, spread: 18, life: 0.34, size: 2.6 });
          }
        }
        if (f.bleed.timer <= 0) {
          const bleedDmg = Math.max(1, Math.round(f.maxHp * 0.10));
          const bleedAttacker = f.bleed.attacker;
          f.bleed.ticksLeft -= 1;
          if (f.bleed.ticksLeft > 0) {
            f.bleed.timer = 1.5;
          } else {
            f.bleed = null;
          }
          damageFighter(f, bleedDmg, bleedAttacker, { isBleed: true });
          if (f.hp <= 0) continue;
        }
      }
      f.hitFlash = Math.max(0, f.hitFlash - dt);
      f.bushRevealTimer = Math.max(0, f.bushRevealTimer - dt);
      f.bushHealFxTimer = Math.max(0, f.bushHealFxTimer - dt);
      f.minimapFireTimer = Math.max(0, (f.minimapFireTimer || 0) - dt);

      const prevX = f.x, prevY = f.y;

      if (f.isPlayer) {
        if (state.controlMode === 'pc') updatePcMouseArenaPos();

        let mx = (isActionActive('right') ? 1 : 0) - (isActionActive('left') ? 1 : 0) + mobileMove.x;
        let my = (isActionActive('down') ? 1 : 0) - (isActionActive('up') ? 1 : 0) + mobileMove.y;
        const l = Math.hypot(mx, my);
        f.vx = l > 1 ? mx / l : mx;
        f.vy = l > 1 ? my / l : my;

        const moveAngle = l > 0.1 ? Math.atan2(f.vy, f.vx) : null;
        const nearestTgt = findNearestEnemy(f);
        const holdL = isActionActive('leftArm');
        const holdR = isActionActive('rightArm');
        const holdS = !!(f.stolenArm && isActionActive('stolenArm'));
        const bufL = typeof bufferedActions !== 'undefined' && bufferedActions.leftArm > 0;
        const bufR = typeof bufferedActions !== 'undefined' && bufferedActions.rightArm > 0;
        const bufS = !!(f.stolenArm && typeof bufferedActions !== 'undefined' && bufferedActions.stolenArm > 0);
        const wantL = holdL || bufL;
        const wantR = holdR || bufR;
        const wantS = holdS || bufS;
        f._wantFire = { leftArm: !!holdL, rightArm: !!holdR, stolenArm: !!holdS };

        if (typeof bufferedActions !== 'undefined') {
          if (bufferedActions.legs > 0 && activateLegs(f)) bufferedActions.legs = 0;
          if (bufferedActions.core > 0 && activateCore(f)) bufferedActions.core = 0;
          if (bufferedActions.override > 0 && activateOverride(f)) bufferedActions.override = 0;
        }

        // Risoluzione mira per singolo braccio:
        // - Mobile: tap/centro = mira automatica al centro del nemico più vicino; trascinamento = manuale immediata nella direzione puntata
        // - PC: segue il cursore del mouse (fallback a mira automatica solo se il mouse non è ancora entrato)
        const resolveArmAim = (slotKey) => {
          const item = ITEMS[getFighterArmId(f, slotKey)] || ITEMS.blaster;
          let baseAngle = moveAngle !== null ? moveAngle : f.angle;
          let manual = false;
          let target = null;
          let targetDist = item.range;

          if (state.controlMode === 'mobile') {
            const ma = mobileAim[slotKey];
            if (ma.manual) {
              const targetAng = typeof ma.targetAngle === 'number' ? ma.targetAngle : ma.angle;
              const targetMag = typeof ma.targetMag === 'number' ? ma.targetMag : ma.mag;
              const pullT = typeof ma.pullT === 'number' ? ma.pullT : 1;

              let diff = targetAng - ma.angle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;

              // Filtro anti-tremolio + smorzamento progressivo per un controllo molto preciso
              const absDiff = Math.abs(diff);
              if (absDiff > 0.015) {
                const angRate = (4.2 + clamp(absDiff / 1.4, 0, 1) * 4.8) * (0.65 + 0.35 * pullT);
                const angSmooth = 1 - Math.exp(-angRate * dt);
                ma.angle += diff * angSmooth;
              }

              const magSmooth = 1 - Math.exp(-6.0 * dt);
              ma.mag += (targetMag - ma.mag) * magSmooth;

              const targetVis = typeof ma.targetVisualDist === 'number' ? ma.targetVisualDist : 0;
              ma.visualDist = typeof ma.visualDist === 'number' ? ma.visualDist : targetVis;
              ma.visualDist += (targetVis - ma.visualDist) * magSmooth;
              const knobEl = document.getElementById(`mknob-${slotKey}`);
              if (knobEl) {
                knobEl.style.transform = `translate(${Math.cos(ma.angle) * ma.visualDist}px, ${Math.sin(ma.angle) * ma.visualDist}px)`;
              }

              baseAngle = ma.angle;
              manual = true;
              targetDist = item.lob ? clamp(item.range * ma.mag, 90, item.range) : item.range;
            } else if (nearestTgt) {
              baseAngle = Math.atan2(nearestTgt.y - f.y, nearestTgt.x - f.x);
              target = nearestTgt;
              targetDist = clamp(dist(f.x, f.y, nearestTgt.x, nearestTgt.y), 90, item.range);
            }
          } else {
            if (pcMouse.hasAim) {
              const dx = pcMouse.arenaX - f.x;
              const dy = pcMouse.arenaY - f.y;
              const d = Math.hypot(dx, dy);
              baseAngle = d > 4 ? Math.atan2(dy, dx) : baseAngle;
              manual = true;
              targetDist = clamp(d, 90, item.range);
            } else if (nearestTgt) {
              baseAngle = Math.atan2(nearestTgt.y - f.y, nearestTgt.x - f.x);
              target = nearestTgt;
              targetDist = clamp(dist(f.x, f.y, nearestTgt.x, nearestTgt.y), 90, item.range);
            }
          }

          // Calcola posizione esatta della bocca del braccio e raffina l'angolo dal braccio stesso
          const mPos = getArmMuzzlePos2D(f, slotKey, baseAngle);
          let finalAngle = baseAngle;
          if (!manual && target) {
            const dFromArm = dist(mPos.x, mPos.y, target.x, target.y);
            if (dFromArm > 18) finalAngle = Math.atan2(target.y - mPos.y, target.x - mPos.x);
            targetDist = clamp(dFromArm, 90, item.range);
          } else if (manual && state.controlMode === 'pc' && pcMouse.hasAim) {
            const dFromCenter = dist(f.x, f.y, pcMouse.arenaX, pcMouse.arenaY);
            if (dFromCenter > 48) {
              finalAngle = Math.atan2(pcMouse.arenaY - mPos.y, pcMouse.arenaX - mPos.x);
              targetDist = clamp(dist(mPos.x, mPos.y, pcMouse.arenaX, pcMouse.arenaY), 90, item.range);
            }
          }

          return {
            angle: finalAngle,
            bodyAngle: baseAngle,
            manual,
            target,
            targetDist,
            ox: mPos.x,
            oy: mPos.y,
            y3d: mPos.y3d
          };
        };

        const aimL = wantL ? resolveArmAim('leftArm') : null;
        const aimR = wantR ? resolveArmAim('rightArm') : null;
        const aimS = wantS ? resolveArmAim('stolenArm') : null;

        // Orientamento del personaggio:
        // guarda verso la direzione di movimento, tranne quando spara (guarda verso la direzione di sparo)
        f.fireFaceTimer = Math.max(0, (f.fireFaceTimer || 0) - dt);
        const activeAims = [
          aimL ? { aim: aimL, seq: mobileAim.leftArm.seq } : null,
          aimR ? { aim: aimR, seq: mobileAim.rightArm.seq } : null,
          aimS ? { aim: aimS, seq: mobileAim.stolenArm.seq } : null
        ].filter(Boolean);
        let primaryAim = null;
        if (activeAims.length > 0) {
          activeAims.sort((a, b) => (Number(b.aim.manual) - Number(a.aim.manual)) || (b.seq - a.seq));
          primaryAim = activeAims[0].aim;
        }

        if (primaryAim) {
          f.fireFaceAngle = primaryAim.bodyAngle;
          f.fireFaceTimer = 0.24;
          f.angle = primaryAim.bodyAngle;
        } else if (f.fireFaceTimer > 0) {
          f.angle = f.fireFaceAngle;
        } else if (moveAngle !== null) {
          f.angle = moveAngle;
        }

        // Mirino Lock-On visibile solo quando è attiva la mira automatica (non manuale)
        const usingManual = (aimL && aimL.manual) || (aimR && aimR.manual) || (aimS && aimS.manual) || (state.controlMode === 'pc' && pcMouse.hasAim);
        playerLockedTarget = usingManual ? null : nearestTgt;

        if (wantL && f.reload.leftArm <= 0) {
          if (fireArm(f, 'leftArm', aimL) && typeof bufferedActions !== 'undefined') bufferedActions.leftArm = 0;
          f.firingL = true;
        }
        if (wantR && f.reload.rightArm <= 0) {
          if (fireArm(f, 'rightArm', aimR) && typeof bufferedActions !== 'undefined') bufferedActions.rightArm = 0;
          f.firingR = true;
        }
        if (wantS && f.stolenArm && f.reload.stolenArm <= 0) {
          if (fireArm(f, 'stolenArm', aimS) && typeof bufferedActions !== 'undefined') bufferedActions.stolenArm = 0;
        }
        if (typeof bufferedActions !== 'undefined') {
          for (const k in bufferedActions) {
            if (bufferedActions[k] > 0) bufferedActions[k] = Math.max(0, bufferedActions[k] - dt);
          }
        }

        // Salva le anteprime da aggiornare dopo la risoluzione del movimento del frame
        f._pendingAimL = holdL ? aimL : null;
        f._pendingAimR = holdR ? aimR : null;
        f._pendingAimS = holdS ? aimS : null;
      } else {
        f._wantFire = { leftArm: false, rightArm: false, stolenArm: false };
        updateAI(f, dt);
      }

      // Ricarica automatica parziale dopo inattività pari a reloadTime (grafica dopo 0.5s)
      activeArmSlots.forEach(k => {
        const w = ITEMS[getFighterArmId(f, k)] || ITEMS.blaster;
        const holding = !!(f._wantFire && f._wantFire[k]);
        const canAutoReload = !hasInfiniteArmAmmo(f, k) && f.reload[k] <= 0 && f.ammo[k] > 0 && f.ammo[k] < f.maxAmmo[k];
        if (!canAutoReload || holding) {
          f.autoReloadProg[k] = 0;
          f.autoReloadIdle[k] = 0;
          f.autoReloadUiSpan[k] = 0;
          return;
        }
        const prevIdle = f.autoReloadIdle[k];
        f.autoReloadIdle[k] += dt;
        f.autoReloadProg[k] += dt * reloadRate;
        if (prevIdle < 0.5 && f.autoReloadIdle[k] >= 0.5) {
          f.autoReloadUiSpan[k] = Math.max(0.1, w.reloadTime - f.autoReloadProg[k]);
        }
        if (f.autoReloadProg[k] >= w.reloadTime) {
          f.ammo[k] = w.magSize;
          f.maxAmmo[k] = w.magSize;
          f.autoReloadProg[k] = 0;
          f.autoReloadIdle[k] = 0;
          f.autoReloadUiSpan[k] = 0;
        }
      });

      if (f.whipPull) {
        const wp = f.whipPull;
        wp.timer -= dt;
        const prog = 1 - clamp(wp.timer / (wp.maxDur || 0.22), 0, 1);
        const eased = 1 - Math.pow(1 - prog, 2.4);
        f.x = wp.startX + (wp.targetX - wp.startX) * eased;
        f.y = wp.startY + (wp.targetY - wp.startY) * eased;
        resolveWallCollision(f);
        if (wp.whip3d && typeof updateWhipLine3D === 'function') {
          const ax = wp.attacker ? wp.attacker.x : wp.targetX;
          const ay = wp.attacker ? wp.attacker.y : wp.targetY;
          updateWhipLine3D(wp.whip3d, ax, ay, f.x, f.y, 1.4, 0.32 * (1 - prog), t * 28);
        }
        if (Math.random() < 0.65) {
          spawnParticles(f.x, f.y, '#e879f9', 1, 55, { life: 0.18, size: 2.5, y3d: 1.2 });
        }
        if (wp.timer <= 0 || !wp.attacker || wp.attacker.hp <= 0) {
          clearWhipPull(f);
        }
      } else if (f.dashTimer > 0) {
        f.dashTimer -= dt;
        f.x += f.dashVx * dt;
        f.y += f.dashVy * dt;
        if (Math.random() < 0.65) spawnParticles(f.x, f.y, ITEMS[f.loadout.legs]?.color || '#38bdf8', 1, 45, { life: 0.2, size: 2.8, y3d: 0.7 });
      } else {
        const tm = f.turboTimer > 0 ? (ITEMS[f.loadout.legs]?.turboMult || 1.6) : 1;
        const sm = f.slowTimer > 0 ? (f.slowMult || 0.8) : 1;
        f.x += f.vx * f.baseSpeed * tm * sm * dt;
        f.y += f.vy * f.baseSpeed * tm * sm * dt;
        if (f.turboTimer > 0 && Math.random() < 0.5) {
          spawnParticles(f.x, f.y, '#fb923c', 1, 60, { life: 0.22, size: 3.2, y3d: 0.7 });
        }
      }
      resolveWallCollision(f);

      // Rotazione indipendente gambe (direzione movimento) vs busto (Lock-On)
      const moved = dist(prevX, prevY, f.x, f.y);
      if (!f.isPlayer && f.dashTimer <= 0) {
        if (moved < f.baseSpeed * dt * 0.25) {
          f.aiStuckTimer += dt;
          if (f.aiStuckTimer > 0.40) {
            f.aiStuckTimer = 0;
            f.aiPath = null;
            f.aiPathTimer = 0;
            const openCell = findNearestWalkableCell(f.x, f.y);
            const ox = (openCell.c + 0.5) * NAV_CELL;
            const oy = (openCell.r + 0.5) * NAV_CELL;
            let ux = ox - f.x, uy = oy - f.y;
            if (Math.hypot(ux, uy) < 12) {
              f.aiStrafeDir *= -1;
              const randAng = Math.atan2(ARENA_H / 2 - f.y, ARENA_W / 2 - f.x) + f.aiStrafeDir * 0.9;
              ux = Math.cos(randAng);
              uy = Math.sin(randAng);
            }
            const ul = Math.hypot(ux, uy) || 1;
            f.aiUnstuckVx = ux / ul;
            f.aiUnstuckVy = uy / ul;
            f.aiUnstuckTimer = 0.42;
          }
        } else {
          f.aiStuckTimer = Math.max(0, f.aiStuckTimer - dt * 2);
        }
      }
      const isMoving = moved > 0.35 || f.dashTimer > 0;
      const desiredAimYaw = angle2dToYaw3d(f.angle);
      if (f.isPlayer) {
        if (f.dashTimer > 0) {
          f.legYaw = lerpAngle(f.legYaw, Math.atan2(f.dashVx, f.dashVy), Math.min(1, dt * 18));
        } else if (f.fireFaceTimer > 0) {
          // Mentre spara: tutto il PG guarda nella direzione di sparo anche se si muove in un'altra direzione
          f.legYaw = lerpAngle(f.legYaw, desiredAimYaw, Math.min(1, dt * 20));
        } else if (Math.hypot(f.vx, f.vy) > 0.12) {
          const desiredLegYaw = Math.atan2(f.vx, f.vy);
          f.legYaw = lerpAngle(f.legYaw, desiredLegYaw, Math.min(1, dt * 16));
        }
        f.aimYaw = lerpAngle(f.aimYaw, desiredAimYaw, Math.min(1, dt * (f.fireFaceTimer > 0 ? 24 : 16)));
      } else {
        if (Math.hypot(f.vx, f.vy) > 0.12) {
          const desiredLegYaw = Math.atan2(f.vx, f.vy);
          f.legYaw = lerpAngle(f.legYaw, desiredLegYaw, Math.min(1, dt * 14));
        } else if (f.dashTimer > 0) {
          f.legYaw = lerpAngle(f.legYaw, Math.atan2(f.dashVx, f.dashVy), Math.min(1, dt * 18));
        }
        f.aimYaw = lerpAngle(f.aimYaw, desiredAimYaw, Math.min(1, dt * 16));
      }

      // Cespugli blu: invisibilità + timer 3s rigenerazione vita progressiva 10%/s -> 30%/s (con isteresi sul bordo)
      const wasInBush = !!f.inBush;
      const nowInBush = f.flyTimer <= 0 && isPointInBush(f.x, f.y, wasInBush ? 6 : 0);
      if (nowInBush) {
        f.inBush = true;
        if (f.bushRevealTimer <= 0) {
          f.bushStayTimer += dt;
          if (f.bushStayTimer >= 3.0 && f.hp < f.maxHp) {
            const healRamp = clamp((f.bushHealTime || 0) / 4.0, 0, 1);
            const healRate = 0.10 + 0.20 * healRamp;
            const healTick = f.maxHp * healRate * dt;
            f.hp = Math.min(f.maxHp, f.hp + healTick);
            f.bushHealTime = (f.bushHealTime || 0) + dt;
            f.bushHealAccum = (f.bushHealAccum || 0) + healTick;
            if (f.bushHealFxTimer <= 0) {
              f.bushHealFxTimer = 0.55;
              if (!isFighterHiddenFrom(f, 'blue')) {
                spawnParticles(f.x, f.y, '#4ade80', 4, 52, { upward: true, spread: 24, life: 0.65, size: 3.2 });
                if (f.bushHealAccum >= 18) {
                  spawnFloatingText(f.x, f.y - 32, `🌿 +${Math.round(f.bushHealAccum)} HP`, '#4ade80', 14);
                  f.bushHealAccum = 0;
                }
              }
            }
          } else if (f.hp >= f.maxHp) {
            f.bushHealTime = 0;
            f.bushHealAccum = 0;
          }
        } else {
          f.bushStayTimer = 0;
          f.bushHealTime = 0;
          f.bushHealAccum = 0;
        }
      } else {
        f.inBush = false;
        f.bushStayTimer = 0;
        f.bushHealTime = 0;
        f.bushRevealTimer = wasInBush ? Math.max(f.bushRevealTimer, 0.18) : 0;
        f.bushHealAccum = 0;
      }

      // Sincronizza modello 3D
      if (f.anim3d) {
        const hiddenFromPlayer = isFighterHiddenFrom(f, 'blue');
        f.anim3d.root.visible = !hiddenFromPlayer;
        f.anim3d.root.position.set(toWorldX(f.x), 0, toWorldZ(f.y));
        f.anim3d.lowerBody.rotation.y = f.legYaw;
        const isHealingInBush = f.inBush && f.bushStayTimer >= 3.0 && f.bushRevealTimer <= 0 && f.hp < f.maxHp;
        const stealthVisual = f.stealthTimer > 0 || (f.team === 'blue' && f.inBush && f.bushRevealTimer <= 0);
        animateHerobot3D(f.anim3d, t, dt, {
          isMoving,
          isDashing: f.dashTimer > 0,
          isTurbo: f.turboTimer > 0,
          isFlying: f.flyTimer > 0,
          isShielded: f.shieldTimer > 0,
          isOverclock: f.overclockTimer > 0,
          isAgility: f.agilityTimer > 0,
          isGrandTheftArmed: !!f.grandTheftArmed,
          superReady: f.overrideCharge >= 100,
          isHealing: isHealingInBush,
          firingL: f.firingL,
          firingR: f.firingR,
          baseUpperYaw: f.aimYaw,
          moveYaw: f.legYaw,
          stealthVisual,
          hitFlash: f.hitFlash > 0
        });
      }

      // Anteprima 3D della gittata (solo per armi a lancio: mostra solo dove atterrerà il colpo)
      if (f.isPlayer && typeof updateArmAimPreview3D === 'function') {
        ['leftArm', 'rightArm', 'stolenArm'].forEach(slotKey => {
          const a = slotKey === 'leftArm' ? f._pendingAimL : (slotKey === 'rightArm' ? f._pendingAimR : f._pendingAimS);
          const armId = getFighterArmId(f, slotKey);
          const item = armId ? ITEMS[armId] : null;
          if (a && item && f.hp > 0 && item.lob) {
            const mPos = getArmMuzzlePos2D(f, slotKey, a.bodyAngle);
            let pAng = a.angle;
            let pDist = a.targetDist;
            if (!a.manual && a.target) {
              const dArm = dist(mPos.x, mPos.y, a.target.x, a.target.y);
              if (dArm > 18) pAng = Math.atan2(a.target.y - mPos.y, a.target.x - mPos.x);
              pDist = clamp(dArm, 90, item.range);
            } else if (a.manual && state.controlMode === 'pc' && pcMouse.hasAim) {
              const dCtr = dist(f.x, f.y, pcMouse.arenaX, pcMouse.arenaY);
              if (dCtr > 48) {
                pAng = Math.atan2(pcMouse.arenaY - mPos.y, pcMouse.arenaX - mPos.x);
                pDist = clamp(dist(mPos.x, mPos.y, pcMouse.arenaX, pcMouse.arenaY), 90, item.range);
              }
            }
            updateArmAimPreview3D(slotKey, {
              visible: true,
              ox: mPos.x,
              oy: mPos.y,
              angle: pAng,
              item,
              manual: a.manual,
              targetDist: pDist,
              reloading: f.reload[slotKey] > 0,
              walls: ARENA_WALLS
            });
          } else {
            updateArmAimPreview3D(slotKey, { visible: false });
          }
        });
        f._pendingAimL = null;
        f._pendingAimR = null;
        f._pendingAimS = null;
      }
    }

    // Aggiorna mirino Lock-On 3D
    if (arenaLockReticle) {
      if (playerLockedTarget && bs.player.hp > 0) {
        arenaLockReticle.visible = true;
        arenaLockReticle.position.set(toWorldX(playerLockedTarget.x), 0.06, toWorldZ(playerLockedTarget.y));
        if (arenaLockOuter) arenaLockOuter.rotation.z += dt * 2.4;
      } else {
        arenaLockReticle.visible = false;
      }
    }

    // Aggiorna cespugli blu 3D (oscillazione elastica + semitrasparenza se la squadra blu è dentro)
    if (typeof updateArenaBushes3D === 'function') updateArenaBushes3D(dt, t, bs.fighters);

    // Logica Cattura la Bandiera
    if (bs.ctf) {
      if (!bs.ctf.goldenFlag) {
        bs.ctf.timeLeft = Math.max(0, bs.ctf.timeLeft - dt);
        if (bs.ctf.timeLeft <= 0) {
          if (bs.ctf.scores.blue !== bs.ctf.scores.red) {
            bs.pendingVictory = bs.ctf.scores.blue > bs.ctf.scores.red;
            bs.pendingEndTimer = 1.2;
          } else {
            bs.ctf.goldenFlag = true;
            spawnFloatingText(bs.player.x, bs.player.y - 60, '⚡ GOLDEN FLAG!', '#fde047', 22);
            playSound('super');
          }
        }
      }

      for (const fl of [bs.ctf.flags.blue, bs.ctf.flags.red]) {
        if (fl.carrier) {
          if (fl.carrier.hp <= 0) {
            fl.x = fl.carrier.x; fl.y = fl.carrier.y;
            fl.carrier = null; fl.state = 'dropped';
          } else {
            fl.x = fl.carrier.x; fl.y = fl.carrier.y;
          }
        }
      }

      for (const f of bs.fighters) {
        if (f.hp <= 0) continue;
        const carried = getCarriedFlag(f);
        if (!carried) {
          for (const fl of [bs.ctf.flags.blue, bs.ctf.flags.red]) {
            if (!fl.carrier && !(fl.team === f.team && fl.state === 'home') && dist(f.x, f.y, fl.x, fl.y) <= f.radius + 28) {
              fl.carrier = f; fl.state = 'carried';
              playSound(fl.team === f.team ? 'dash' : 'super');
              spawnParticles(fl.x, fl.y, fl.team === 'blue' ? '#38bdf8' : '#f43f5e', 12, 140);
              spawnFloatingText(f.x, f.y - 40, fl.team === f.team ? '🛡️ RIPORTA ALLA BASE!' : '🚩 BANDIERA PRESA!', fl.team === 'blue' ? '#7dd3fc' : '#fda4af', 15);
              break;
            }
          }
        } else {
          const ob = bs.ctf.bases[f.team];
          if (dist(f.x, f.y, ob.x, ob.y) <= 46) {
            if (carried.team === f.team) {
              carried.carrier = null; carried.state = 'home'; carried.x = ob.x; carried.y = ob.y;
              playSound('win');
              spawnParticles(ob.x, ob.y, f.team === 'blue' ? '#38bdf8' : '#f43f5e', 14, 150);
              spawnFloatingText(ob.x, ob.y - 40, '🛡️ BANDIERA AL SICURO!', '#7dd3fc', 16);
            } else {
              bs.ctf.scores[f.team] += 1;
              if (typeof triggerStadiumPulse3D === 'function') triggerStadiumPulse3D(f.team === 'blue' ? 0x38bdf8 : 0xf43f5e, 1.35);
              const eb = bs.ctf.bases[carried.team];
              carried.carrier = null; carried.state = 'home'; carried.x = eb.x; carried.y = eb.y;
              playSound('win');
              bs.shake = Math.max(bs.shake, 0.75);
              spawnParticles(ob.x, ob.y, '#facc15', 22, 200);
              spawnFloatingText(ob.x, ob.y - 45, f.team === 'blue' ? '🚩 +1 PUNTO BLU!' : '🚩 +1 PUNTO ROSSO!', '#fde047', 19);
              if (bs.ctf.goldenFlag || bs.ctf.scores[f.team] >= bs.ctf.targetScore) {
                bs.pendingVictory = f.team === 'blue';
                bs.pendingEndTimer = 1.2;
                break;
              }
            }
          }
        }
      }

      // Sincronizza bandiere 3D
      if (arenaCtf3d) {
        ['blue', 'red'].forEach(team => {
          const fl = bs.ctf.flags[team];
          const fl3 = arenaCtf3d.flags[team];
          if (!fl3) return;
          const hideFlag = fl.carrier && isFighterHiddenFrom(fl.carrier, 'blue');
          fl3.grp.visible = !hideFlag;
          fl3.grp.position.set(toWorldX(fl.x), fl.carrier ? (fl.carrier.flyTimer > 0 ? 4.4 : 2.8) : 0, toWorldZ(fl.y));
          fl3.grp.scale.setScalar(fl.carrier ? 0.65 : 1.0);
          fl3.banner.rotation.y = Math.sin(t * 7 + (team === 'blue' ? 0 : 1.5)) * 0.22;
          fl3.dropRing.visible = fl.state === 'dropped';
          if (fl3.dropRing.visible) fl3.dropRing.scale.setScalar(1 + Math.sin(t * 8) * 0.14);
        });
      }
    }

    // Logica Modalità Scorta
    if (bs.escort) {
      const esc = bs.escort;
      esc.timeLeft = Math.max(0, esc.timeLeft - dt);
      esc.hitFlash = Math.max(0, esc.hitFlash - dt);

      if (esc.timeLeft <= 0) {
        bs.pendingVictory = (esc.defendTeam === 'blue');
        bs.pendingEndTimer = 1.2;
      } else if (esc.recovering) {
        esc.moveState = 'recovering';
        esc.hp = Math.min(esc.maxHp, esc.hp + esc.recoverRate * dt);
        if (esc.hp >= esc.maxHp) {
          esc.recovering = false;
          esc.hp = esc.maxHp;
          playSound('super');
          spawnParticles(esc.x, esc.y, '#4ade80', 16, 150);
          spawnFloatingText(esc.x, esc.y - 44, '🤖 ROBOT RIPARTITO!', '#4ade80', 17);
        }
      } else {
        const hasEscort = bs.fighters.some(f => f.hp > 0 && f.team === esc.escortTeam && dist(f.x, f.y, esc.x, esc.y) <= esc.controlRadius);
        const hasDefend = bs.fighters.some(f => f.hp > 0 && f.team === esc.defendTeam && dist(f.x, f.y, esc.x, esc.y) <= esc.controlRadius);

        if (hasEscort && !hasDefend) {
          esc.moveState = 'forward';
          esc.distAlong = Math.min(esc.totalLen, esc.distAlong + esc.speedFwd * dt);
        } else if (hasDefend && !hasEscort) {
          esc.moveState = 'backward';
          esc.distAlong = Math.max(0, esc.distAlong - esc.speedBack * dt);
        } else if (hasEscort && hasDefend) {
          esc.moveState = 'contested';
        } else {
          esc.moveState = 'idle';
        }

        const pose = sampleEscortPath(esc, esc.distAlong);
        esc.x = pose.x;
        esc.y = pose.y;
        esc.angle = pose.angle;

        if (esc.distAlong >= esc.totalLen - 1) {
          bs.pendingVictory = (esc.escortTeam === 'blue');
          bs.pendingEndTimer = 1.2;
          spawnParticles(esc.x, esc.y, '#facc15', 24, 210);
          playSound('win');
        }
      }

      // Sincronizza modello 3D del Robot di Scorta
      if (arenaEscort3d) {
        arenaEscort3d.robotGrp.position.set(toWorldX(esc.x), 0, toWorldZ(esc.y));
        arenaEscort3d.body.rotation.y = angle2dToYaw3d(esc.angle);
        arenaEscort3d.body.position.y = (esc.moveState === 'forward' || esc.moveState === 'backward')
          ? Math.abs(Math.sin(t * 10)) * 0.08 : 0;
        arenaEscort3d.shieldGrp.visible = esc.recovering;
        if (esc.recovering) arenaEscort3d.shieldGrp.rotation.y += dt * 2.2;

        const ringCol = esc.recovering ? 0xfacc15
          : (esc.moveState === 'forward' ? (esc.escortTeam === 'blue' ? 0x38bdf8 : 0xf43f5e)
            : (esc.moveState === 'backward' ? (esc.defendTeam === 'blue' ? 0x38bdf8 : 0xf43f5e)
              : (esc.moveState === 'contested' ? 0xf59e0b : 0x94a3b8)));
        arenaEscort3d.zoneRingMat.color.setHex(ringCol);
        arenaEscort3d.zoneFillMat.color.setHex(ringCol);
      }
    }
  }

  // Proiettili 3D
  for (let i = bs.projectiles.length - 1; i >= 0; i--) {
    const p = bs.projectiles[i];
    p.life -= dt;
    if (p.homing) {
      let best = null, bestD = Infinity;
      for (const o of bs.fighters) {
        if (o.team !== p.team && o.hp > 0 && !isFighterHiddenFrom(o, p.team)) {
          const d = dist(p.x, p.y, o.x, o.y);
          if (d < bestD) { bestD = d; best = o; }
        }
      }
      if (best) {
        const sp = Math.hypot(p.vx, p.vy) || 360;
        const wantAng = Math.atan2(best.y - p.y, best.x - p.x);
        const curAng = Math.atan2(p.vy, p.vx);
        let diffAng = wantAng - curAng;
        while (diffAng > Math.PI) diffAng -= Math.PI * 2;
        while (diffAng < -Math.PI) diffAng += Math.PI * 2;
        const newAng = curAng + clamp(diffAng, -5.2 * dt, 5.2 * dt);
        p.vx = Math.cos(newAng) * sp;
        p.vy = Math.sin(newAng) * sp;
      }
      if (Math.random() < 0.5) spawnParticles(p.x, p.y, '#fb923c', 1, 35, { life: 0.18, size: 2.2, y3d: 2.0 });
    }

    const stepX = p.vx * dt;
    const stepY = p.vy * dt;
    const stepDist = Math.hypot(stepX, stepY);
    const prevTraveled = p.traveled || 0;
    let reachedRange = false;
    if (p.maxRange > 0 && prevTraveled + stepDist >= p.maxRange) {
      const frac = stepDist > 0 ? clamp((p.maxRange - prevTraveled) / stepDist, 0, 1) : 0;
      p.x += stepX * frac;
      p.y += stepY * frac;
      p.traveled = p.maxRange;
      reachedRange = true;
    } else {
      p.x += stepX;
      p.y += stepY;
      p.traveled = prevTraveled + stepDist;
    }

    if (p.mesh) {
      const x3 = toWorldX(p.x), z3 = toWorldZ(p.y);
      let y3 = p.y3dBase || 1.4;
      let lobProg = 0;
      if (p.lob) {
        lobProg = p.maxRange > 0
          ? clamp((p.traveled || 0) / p.maxRange, 0, 1)
          : 1 - clamp(p.life / (p.maxLife || 1.1), 0, 1);
        y3 = 1.2 + Math.sin(lobProg * Math.PI) * 4.4;
      }
      p.mesh.position.set(x3, y3, z3);
      const moveAng = Math.atan2(p.vy, p.vx);
      if (p.lob && !p.homing) {
        p.mesh.rotation.x += dt * 9.5;
        p.mesh.rotation.z += dt * 6.0;
        if (p.lobTarget) {
          p.lobTarget.fillDisc.scale.setScalar(Math.max(0.05, p.lobTarget.splashR3 * lobProg));
        }
      } else {
        p.mesh.rotation.y = angle2dToYaw3d(moveAng);
        if (p.mesh.userData && p.mesh.userData.spinRing) p.mesh.userData.spinRing.rotation.z += dt * 11;
      }
      if (p.trail) updateRibbonTrail3D(p.trail, x3, y3, z3);
      if (p.whip3d && p.owner && typeof updateWhipLine3D === 'function') {
        updateWhipLine3D(p.whip3d, p.owner.x, p.owner.y, p.x, p.y, y3, 0.36, t * 24);
      }
      if (p.shadowMesh) p.shadowMesh.position.set(x3, 0.04, z3);
    }

    const expired = p.life <= 0 || reachedRange;
    const outOfBounds = p.x < 0 || p.x > ARENA_W || p.y < 0 || p.y > ARENA_H;
    let hitWall = false;
    let hitCrate = null;
    if (!outOfBounds && !p.lob) {
      for (const w of ARENA_WALLS) {
        if (p.x + p.radius > w.x && p.x - p.radius < w.x + w.w && p.y + p.radius > w.y && p.y - p.radius < w.y + w.h) {
          hitWall = true; break;
        }
      }
      if (!hitWall) {
        for (const d of (ARENA_DESTRUCTIBLES || [])) {
          if (!d.destroyed && p.x + p.radius > d.x && p.x - p.radius < d.x + d.w && p.y + p.radius > d.y && p.y - p.radius < d.y + d.h) {
            hitCrate = d; break;
          }
        }
      }
    }

    let hitFighter = null;
    if (!outOfBounds && !hitWall && !hitCrate && bs.pendingVictory === null) {
      for (const f of bs.fighters) {
        if (f.team !== p.team && f.hp > 0 && dist(p.x, p.y, f.x, f.y) < f.radius + p.radius) {
          hitFighter = f; break;
        }
      }
    }

    let hitEscort = false;
    if (!outOfBounds && !hitWall && !hitCrate && !hitFighter && bs.pendingVictory === null && bs.escort && !bs.escort.recovering) {
      if (p.team === bs.escort.defendTeam && dist(p.x, p.y, bs.escort.x, bs.escort.y) < bs.escort.radius + p.radius) {
        hitEscort = true;
      }
    }

    if (hitFighter || hitEscort || hitWall || hitCrate || expired || outOfBounds) {
      if (p.splash && (hitFighter || hitEscort || hitWall || hitCrate || expired)) {
        if (hitWall && typeof triggerWallHit3D === 'function') triggerWallHit3D(p.x, p.y, p.vx, p.vy);
        triggerSplashExplosion(p);
      } else if (hitFighter) {
        spawnDirectionalSparks(p.x, p.y, p.vx, p.vy, p.color, 6, { speed: 190, life: 0.22 });
        damageFighter(hitFighter, p.damage, p.owner, {
          isArmHit: !!p.isArmShot,
          isWhip: !!p.isWhip,
          pullDur: p.pullDur || 0.22,
          slowMult: p.slowMult || 1,
          slowDur: p.slowDur || 0
        });
      } else if (hitEscort) {
        spawnDirectionalSparks(p.x, p.y, p.vx, p.vy, p.color, 5, { speed: 175, life: 0.2 });
        damageEscortRobot(p.damage, p.owner);
      } else if (hitCrate) {
        damageDestructibleCrate(hitCrate, p.damage);
      } else if (hitWall) {
        if (typeof triggerWallHit3D === 'function') triggerWallHit3D(p.x, p.y, p.vx, p.vy);
        spawnDirectionalSparks(p.x, p.y, -p.vx, -p.vy, '#fef08a', 5, { speed: 165, life: 0.2 });
        spawnParticles(p.x, p.y, p.color, 4, 85, { life: 0.18 });
      }
      if (p.mesh && arenaDynamicGroup) arenaDynamicGroup.remove(p.mesh);
      if (p.shadowMesh && arenaDynamicGroup) arenaDynamicGroup.remove(p.shadowMesh);
      if (p.trail && arenaDynamicGroup) {
        arenaDynamicGroup.remove(p.trail.mesh);
        p.trail.geo.dispose();
      }
      if (p.whip3d && typeof disposeWhipLine3D === 'function') {
        disposeWhipLine3D(p.whip3d);
      }
      if (p.lobTarget && arenaDynamicGroup) {
        arenaDynamicGroup.remove(p.lobTarget.grp);
        if (p.lobTarget.outerR && p.lobTarget.outerR.material) p.lobTarget.outerR.material.dispose();
        if (p.lobTarget.fillDisc && p.lobTarget.fillDisc.material) p.lobTarget.fillDisc.material.dispose();
      }
      bs.projectiles.splice(i, 1);
    }
  }

  // Raggi Laser & Onde d'Urto 3D
  for (let i = bs.beams.length - 1; i >= 0; i--) {
    const b = bs.beams[i];
    b.life -= dt;
    const a = clamp(b.life / (b.maxLife || 0.3), 0, 1);
    if (b.mesh) {
      if (b.ring) {
        const rad3 = Math.max(0.1, b.r * WORLD_SCALE * (1.15 - a * 0.65));
        b.mesh.scale.setScalar(rad3);
        b.mesh.material.opacity = a * 0.9;
      } else {
        b.mesh.scale.set(Math.max(0.05, a), 1, Math.max(0.05, a));
        if (b.outerMat) b.outerMat.opacity = a * 0.72;
        if (b.innerMat) b.innerMat.opacity = a * 0.95;
      }
    }
    if (b.life <= 0) {
      if (b.mesh && arenaDynamicGroup) arenaDynamicGroup.remove(b.mesh);
      bs.beams.splice(i, 1);
    }
  }

  // Artigliate Melee 3D (Feral Claw)
  if (bs.meleeSlashes) {
    for (let i = bs.meleeSlashes.length - 1; i >= 0; i--) {
      const ms = bs.meleeSlashes[i];
      ms.life -= dt;
      const prog = 1 - clamp(ms.life / (ms.maxLife || 0.22), 0, 1);
      const alpha = clamp(ms.life / (ms.maxLife || 0.22), 0, 1);
      if (ms.slash3d && ms.slash3d.grp) {
        const sc = 0.72 + prog * 0.42;
        ms.slash3d.grp.scale.set(sc, 1, sc);
        if (ms.slash3d.fanMat) ms.slash3d.fanMat.opacity = alpha * 0.34;
        if (ms.slash3d.clawMats) {
          ms.slash3d.clawMats.forEach((m, idx) => { m.opacity = alpha * (idx === 1 ? 0.95 : 0.85); });
        }
      }
      if (ms.life <= 0) {
        if (ms.slash3d) {
          if (ms.slash3d.grp && arenaDynamicGroup) arenaDynamicGroup.remove(ms.slash3d.grp);
          if (ms.slash3d.fanMat) ms.slash3d.fanMat.dispose();
          if (ms.slash3d.clawMats) ms.slash3d.clawMats.forEach(m => m.dispose());
          if (ms.slash3d.geos) ms.slash3d.geos.forEach(g => g.dispose());
        }
        bs.meleeSlashes.splice(i, 1);
      }
    }
  }

  // Esplosioni 3D
  for (let i = bs.explosions.length - 1; i >= 0; i--) {
    const e = bs.explosions[i];
    e.life -= dt;
    const prog = 1 - clamp(e.life / (e.maxLife || 0.85), 0, 1);
    const alpha = clamp(e.life / (e.maxLife || 0.85), 0, 1);
    if (e.ringMesh) {
      e.ringMesh.scale.setScalar(0.8 + prog * 3.2);
      e.ringMat.opacity = alpha * 0.85;
    }
    if (e.flashMesh) {
      e.flashMesh.visible = prog < 0.35;
      e.flashMesh.scale.setScalar(Math.max(0.1, 1.5 * (1 - prog * 2.4)));
      e.flashMat.opacity = Math.max(0, 1 - prog / 0.35);
    }
    e.shards.forEach(s => {
      s.vy -= 15 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.12, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      s.mesh.scale.setScalar(Math.max(0.01, alpha));
    });
    if (e.life <= 0) {
      if (arenaDynamicGroup) {
        if (e.flashMesh) arenaDynamicGroup.remove(e.flashMesh);
        if (e.ringMesh) arenaDynamicGroup.remove(e.ringMesh);
        e.shards.forEach(s => arenaDynamicGroup.remove(s.mesh));
      }
      bs.explosions.splice(i, 1);
    }
  }

  // Particelle 3D
  for (let i = bs.particles.length - 1; i >= 0; i--) {
    const pt = bs.particles[i];
    pt.life -= dt;
    const a = clamp(pt.life / (pt.maxLife || 0.35), 0, 1);
    pt.vy += pt.gravity * dt;
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
    pt.mesh.position.z += pt.vz * dt;
    if (pt.isStreak) {
      const sc = Math.max(0.01, pt.scaleBase * a);
      pt.mesh.scale.set(sc, sc, Math.max(0.01, pt.scaleBase * (0.35 + 0.85 * a)));
    } else {
      pt.mesh.scale.setScalar(Math.max(0.01, pt.scaleBase * a));
    }
    if (pt.life <= 0) {
      if (arenaDynamicGroup) arenaDynamicGroup.remove(pt.mesh);
      bs.particles.splice(i, 1);
    }
  }

  // Nuvolette di fumo cartoon
  for (let i = bs.smokePuffs.length - 1; i >= 0; i--) {
    const sm = bs.smokePuffs[i];
    sm.life -= dt;
    const prog = 1 - clamp(sm.life / (sm.maxLife || 0.5), 0, 1);
    sm.mesh.position.x += sm.vx * dt;
    sm.mesh.position.y += sm.vy * dt;
    sm.mesh.position.z += sm.vz * dt;
    const s = sm.s0 + (sm.sMax - sm.s0) * Math.sqrt(prog);
    sm.mesh.scale.setScalar(s);
    sm.mat.opacity = 0.82 * (1 - prog);
    if (sm.life <= 0) {
      if (arenaDynamicGroup) arenaDynamicGroup.remove(sm.mesh);
      sm.mat.dispose();
      bs.smokePuffs.splice(i, 1);
    }
  }

  // Segni di bruciatura temporanei sul pavimento
  for (let i = bs.scorchMarks.length - 1; i >= 0; i--) {
    const sc = bs.scorchMarks[i];
    sc.life -= dt;
    sc.mat.opacity = clamp(sc.life / 1.5, 0, 1) * 0.78;
    if (sc.life <= 0) {
      if (arenaDynamicGroup) arenaDynamicGroup.remove(sc.mesh);
      sc.mat.dispose();
      bs.scorchMarks.splice(i, 1);
    }
  }

  // Testi fluttuanti
  for (let i = bs.texts.length - 1; i >= 0; i--) {
    const tx = bs.texts[i];
    tx.life -= dt;
    tx.y3d += dt * 1.9;
    if (tx.life <= 0) bs.texts.splice(i, 1);
  }

  // Camera 3D stile Brawl Stars che segue il giocatore + screen shake
  const px3 = toWorldX(bs.player.x);
  const pz3 = toWorldZ(bs.player.y);
  const maxCamX = Math.max(10.5, (ARENA_W * WORLD_SCALE) * 0.36);
  const minCamZ = -(ARENA_H * WORLD_SCALE) * 0.32;
  const maxCamZ = (ARENA_H * WORLD_SCALE) * 0.48 + 14.5;
  const targetCamX = clamp(px3 * 0.78, -maxCamX, maxCamX);
  const targetCamZ = clamp(pz3 + 16.5, minCamZ, maxCamZ);
  bs.cam3x += (targetCamX - bs.cam3x) * Math.min(1, dt * 6.5);
  bs.cam3z += (targetCamZ - bs.cam3z) * Math.min(1, dt * 6.5);
  const sx = bs.shake > 0 ? (Math.random() - 0.5) * bs.shake : 0;
  const sz = bs.shake > 0 ? (Math.random() - 0.5) * bs.shake : 0;
  if (arenaCamera) {
    arenaCamera.position.set(bs.cam3x + sx, 27.5, bs.cam3z + sz);
    arenaCamera.lookAt(bs.cam3x * 0.92, 0.5, bs.cam3z - 18.0);
  }

  // Aggiorna banner Herobot e minimappa (solo chi sta sparando)
  updateBattleRosterBanner(bs);
  updateBattleMinimap(bs);

  // Aggiorna cooldown, caricatore e ricarica pulsanti Mobile Touch
  if (state.controlMode === 'mobile') {
    const p = bs.player;
    const ocSpeed = p.overclockTimer > 0 ? 2 : 1;
    (p.stolenArm ? ['leftArm', 'rightArm', 'stolenArm'] : ['leftArm', 'rightArm']).forEach(id => {
      const w = ITEMS[getFighterArmId(p, id)] || ITEMS.blaster;
      const infAmmo = hasInfiniteArmAmmo(p, id);
      const isEmptyReload = !infAmmo && p.reload[id] > 0;
      const isAutoReloadUi = !infAmmo && !isEmptyReload && p.autoReloadIdle[id] >= 0.5 && p.autoReloadProg[id] > 0;
      const effCdMax = getEffectiveArmCooldown(p, id) / ocSpeed;

      let pctCd = 0;
      if (isEmptyReload) {
        pctCd = p.reloadMax[id] > 0 ? clamp((p.reload[id] / p.reloadMax[id]) * 100, 0, 100) : 0;
      } else if (isAutoReloadUi) {
        const rem = Math.max(0, w.reloadTime - p.autoReloadProg[id]);
        const visSpan = p.autoReloadUiSpan[id] > 0 ? p.autoReloadUiSpan[id] : Math.max(0.1, w.reloadTime - 0.5);
        pctCd = clamp((rem / visSpan) * 100, 0, 100);
      } else {
        pctCd = effCdMax > 0 ? clamp((p.cd[id] / effCdMax) * 100, 0, 100) : 0;
      }

      const el = document.getElementById(`mcd-${id}`);
      const btnEl = document.getElementById(`mbtn-${id}`);
      const lblEl = document.getElementById(`mlbl-${id}`);
      if (el) {
        el.style.height = `${pctCd}%`;
        el.style.borderTop = pctCd > 1
          ? (isEmptyReload
              ? '2px solid rgba(250,204,21,0.85)'
              : (isAutoReloadUi ? '2px solid rgba(56,189,248,0.9)' : '2px solid rgba(255,255,255,0.45)'))
          : 'none';
      }
      // Il pomello resta pienamente attivo durante la ricarica automatica interrompibile
      if (btnEl) btnEl.classList.toggle('on-cd', isEmptyReload);
      if (lblEl) {
        if (infAmmo) {
          lblEl.textContent = '∞';
          lblEl.style.color = '#fde047';
        } else if (isEmptyReload) {
          lblEl.textContent = `${(p.reload[id] / ocSpeed).toFixed(1)}s`;
          lblEl.style.color = '#fde047';
        } else if (isAutoReloadUi) {
          lblEl.textContent = `↻ ${p.ammo[id]}/${p.maxAmmo[id]}`;
          lblEl.style.color = '#7dd3fc';
        } else {
          lblEl.textContent = `${p.ammo[id]}/${p.maxAmmo[id]}`;
          lblEl.style.color = '#ffffff';
        }
      }
    });
    [
      ['legs', p.cd.legs, ITEMS[p.loadout.legs].cooldown],
      ['core', p.cd.core, ITEMS[p.loadout.core].cooldown]
    ].forEach(([id, c, m]) => {
      const pctCd = m > 0 ? clamp((c / m) * 100, 0, 100) : 0;
      const el = document.getElementById(`mcd-${id}`);
      const btnEl = document.getElementById(`mbtn-${id}`);
      const lblEl = document.getElementById(`mlbl-${id}`);
      if (el) {
        el.style.height = `${pctCd}%`;
        el.style.borderTop = pctCd > 1 ? '2px solid rgba(255,255,255,0.45)' : 'none';
      }
      if (btnEl) btnEl.classList.toggle('on-cd', c > 0.05);
      if (lblEl) {
        const onCd = c > 0.05;
        if (onCd) {
          lblEl.textContent = `${c.toFixed(1)}s`;
          lblEl.style.fontSize = '9.5px';
          lblEl.classList.remove('mobile-btn-label-mod', 'whitespace-nowrap');
        } else {
          const modName = typeof getModCtrlName === 'function' ? getModCtrlName(id, p.loadout[id]) : (ITEMS[p.loadout[id]]?.name || MOBILE_CONTROL_META[id].short).toUpperCase();
          const modFs = typeof getMobileLabelFontSize === 'function' ? getMobileLabelFontSize(modName, false) : 8.5;
          lblEl.textContent = modName;
          lblEl.style.fontSize = `${modFs}px`;
          lblEl.classList.add('mobile-btn-label-mod');
          lblEl.classList.toggle('whitespace-nowrap', modName.length <= 8);
        }
      }
    });
    const pct = Math.round(p.overrideCharge);
    const mOvCd = document.getElementById('mcd-override');
    const mOvBtn = document.getElementById('mbtn-override');
    const mOvLbl = document.getElementById('mlbl-override');
    const ovReady = pct >= 100;
    const gtArmed = !!p.grandTheftArmed;
    if (mOvCd) {
      mOvCd.style.height = gtArmed ? '0%' : `${100 - pct}%`;
      mOvCd.style.borderTop = (!gtArmed && !ovReady && pct > 0) ? '2px solid rgba(253,224,71,0.55)' : 'none';
    }
    if (mOvBtn) {
      mOvBtn.classList.toggle('super-ready', ovReady && !gtArmed);
      mOvBtn.classList.toggle('grand-theft-armed', gtArmed);
      mOvBtn.classList.toggle('on-cd', !ovReady && !gtArmed);
    }
    if (mOvLbl) {
      mOvLbl.textContent = gtArmed ? 'ARMATO!' : (ovReady ? 'PRONTO!' : `${pct}%`);
      mOvLbl.style.color = gtArmed ? '#f9a8d4' : '#ffffff';
    }
  }

  if (bs.pendingVictory !== null) {
    if (typeof hideArmAimPreviews3D === 'function') hideArmAimPreviews3D();
    animatePostMatchFighters(bs, t, dt);
    bs.pendingEndTimer -= dt;
    if (bs.pendingEndTimer <= 0) endMatch(bs.pendingVictory);
    return;
  }

  if (!bs.ctf && !bs.escort) {
    const b = bs.fighters.filter(f => f.team === 'blue' && f.hp > 0).length;
    const r = bs.fighters.filter(f => f.team === 'red' && f.hp > 0).length;
    if (r === 0 || b === 0) {
      bs.pendingVictory = r === 0;
      bs.pendingEndTimer = 1.2;
    }
  }
}

function endMatch(victory) {
  battleState.ended = true;
  updateBattleRosterBanner(battleState);
  updateBattleMinimap(battleState);
  const modeMult = battleState.mode === '3v3' ? 1.25 : 1.0;
  const reward = victory ? Math.round(battleState.diff.reward * modeMult) : Math.round(battleState.diff.reward * 0.25);
  const xpRes = addCharXp(battleState.player.charId, Math.round((victory ? 60 : 25) * modeMult));
  const wasAlreadyMax = xpRes.startLevel >= MAX_CHAR_LEVEL;
  state.coins += reward;
  if (victory) {
    state.wins += 1;
    if (battleState.player.hp >= battleState.player.maxHp * 0.5) state.highHpWins += 1;
    if ((battleState.matchTime || 0) <= 30) state.fastWins = (state.fastWins || 0) + 1;
  }
  saveState();
  updateHud();
  playSound(victory ? 'win' : 'lose');
  document.getElementById('matchEndIcon').textContent = victory ? '🏆' : '💥';
  document.getElementById('matchEndTitle').textContent = victory ? 'VITTORIA!' : 'SCONFITTA';
  document.getElementById('matchEndSubtitle').textContent = battleState.ctf
    ? `Punteggio finale: Blu ${battleState.ctf.scores.blue} - ${battleState.ctf.scores.red} Rossi`
    : (battleState.escort
        ? (battleState.escort.distAlong >= battleState.escort.totalLen - 1
            ? 'Il robot di scorta ha raggiunto lo spawn avversario!'
            : 'Tempo scaduto: la difesa ha fermato il robot!')
        : (victory ? 'Hai dominato l\'arena!' : 'Riprova con una nuova strategia!'));
  document.getElementById('matchEndReward').innerHTML = `+${reward} ${COIN_SVG}`;
  document.getElementById('matchEndXp').innerHTML = `${renderCharLevelHtml(battleState.player.charId, { hideMaxOverrideMsg: wasAlreadyMax })}${xpRes.unlockedOverride ? '<div class="mt-1 text-amber-300 font-black">🔓 CHIP OVERRIDE SBLOCCATO!</div>' : ''}`;
  document.getElementById('matchEndOverlay').classList.remove('hidden');
}

// --- HUD 2D IN SOVRIMPRESSIONE SULL'ARENA 3D ---
const _projVec = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
function project3DtoHud(wx, wy, wz) {
  if (!_projVec || !arenaCamera) return null;
  _projVec.set(wx, wy, wz).project(arenaCamera);
  return {
    x: (_projVec.x * 0.5 + 0.5) * arenaHudW,
    y: (-_projVec.y * 0.5 + 0.5) * arenaHudH,
    inFront: _projVec.z < 1
  };
}

function drawHudPassiveIcon(ctx, cx, cy, charId, active) {
  const r = 7.5;
  ctx.save();
  ctx.translate(cx, cy);

  // Alone dorato leggero quando la passiva è attiva (stessa palette gialla del tasto Ulti)
  if (active) {
    ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
    ctx.shadowBlur = 5;
  }

  const grad = ctx.createLinearGradient(0, -r, 0, r);
  if (active) {
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.6, '#f59e0b');
    grad.addColorStop(1, '#b45309');
  } else {
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.6, '#64748b');
    grad.addColorStop(1, '#334155');
  }

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.lineWidth = 2;
  ctx.strokeStyle = '#090d1a';
  ctx.stroke();

  // Riflesso superiore stile cartoon
  ctx.beginPath();
  ctx.arc(0, -1, r - 1.6, Math.PI * 1.15, Math.PI * 1.85);
  ctx.strokeStyle = active ? 'rgba(254, 249, 195, 0.65)' : 'rgba(226, 232, 240, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.stroke();

  const symFill = active ? '#ffffff' : '#cbd5e1';
  const symAccent = active ? '#fef9c3' : '#94a3b8';

  if (charId === 'brawler') {
    // One Gun Army: simbolo infinito + punta proiettile
    ctx.beginPath();
    ctx.moveTo(0, -5.0);
    ctx.lineTo(1.3, -3.1);
    ctx.lineTo(1.3, -1.7);
    ctx.lineTo(-1.3, -1.7);
    ctx.lineTo(-1.3, -3.1);
    ctx.closePath();
    ctx.fillStyle = symAccent;
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fill();

    const traceInf = () => {
      ctx.beginPath();
      ctx.moveTo(-2.7, -0.8);
      ctx.bezierCurveTo(-5.1, -0.8, -5.1, 3.6, -2.7, 3.6);
      ctx.bezierCurveTo(-1.0, 3.6, -0.4, 2.0, 0, 1.4);
      ctx.bezierCurveTo(0.4, 2.0, 1.0, 3.6, 2.7, 3.6);
      ctx.bezierCurveTo(5.1, 3.6, 5.1, -0.8, 2.7, -0.8);
      ctx.bezierCurveTo(1.0, -0.8, 0.4, 0.8, 0, 1.4);
      ctx.bezierCurveTo(-0.4, 0.8, -1.0, -0.8, -2.7, -0.8);
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceInf();
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 2.7;
    ctx.stroke();
    traceInf();
    ctx.strokeStyle = symFill;
    ctx.lineWidth = 1.35;
    ctx.stroke();
  } else if (charId === 'speedster') {
    // Catch Me If You Can: fulmine + scia di velocità
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.6, -1.4); ctx.lineTo(-2.5, -1.4);
    ctx.moveTo(-4.2, 2.0); ctx.lineTo(-2.0, 2.0);
    ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.strokeStyle = symAccent; ctx.lineWidth = 0.9; ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1.6, -5.0);
    ctx.lineTo(-3.1, 0.6);
    ctx.lineTo(-0.1, 0.6);
    ctx.lineTo(-1.4, 5.1);
    ctx.lineTo(3.9, -0.9);
    ctx.lineTo(0.8, -0.9);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = symFill;
    ctx.fill();
  } else if (charId === 'kat') {
    // Deep Wounds: 3 graffi diagonali
    ctx.lineCap = 'round';
    const drawSlash = (x1, y1, x2, y2, w1, w2, col) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = '#090d1a'; ctx.lineWidth = w1; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = w2; ctx.stroke();
    };
    drawSlash(-3.6, -2.8, 1.2, 3.4, 2.4, 1.15, symFill);
    drawSlash(-1.0, -4.0, 3.6, 2.2, 2.4, 1.15, symFill);
    drawSlash(1.4, -3.2, 4.6, 1.2, 2.0, 0.95, symAccent);
  } else {
    // Armored Skin: scudo corazzato
    ctx.beginPath();
    ctx.moveTo(0, -4.7);
    ctx.lineTo(4.2, -3.0);
    ctx.lineTo(4.2, 0.5);
    ctx.quadraticCurveTo(4.2, 3.4, 0, 5.0);
    ctx.quadraticCurveTo(-4.2, 3.4, -4.2, 0.5);
    ctx.lineTo(-4.2, -3.0);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = symFill;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-2.2, -0.3);
    ctx.lineTo(0, 1.3);
    ctx.lineTo(2.2, -0.3);
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  ctx.restore();
}

function drawHudFlagBadge(ctx, x, y, team) {
  const col = team === 'blue' ? '#38bdf8' : '#f43f5e';
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -18); ctx.stroke();
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -18); ctx.stroke();
  ctx.fillStyle = col; ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(1, -18); ctx.lineTo(15, -14); ctx.lineTo(1, -9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawPcSkillBar(ctx, p) {
  if (state.controlMode !== 'pc' || !p) return;
  const ocSpeed = p.overclockTimer > 0 ? 2 : 1;
  const armL = ITEMS[p.loadout.leftArm] || ITEMS.blaster;
  const armR = ITEMS[p.loadout.rightArm] || ITEMS.blaster;
  const legItem = ITEMS[p.loadout.legs] || ITEMS.dash;
  const coreItem = ITEMS[p.loadout.core] || ITEMS.shield;
  const ovItem = ITEMS[p.loadout.override] || ITEMS.superlaser;
  const slots = [
    {
      id: 'leftArm', isArm: true, label: armL.name.toUpperCase(),
      infiniteAmmo: hasInfiniteArmAmmo(p, 'leftArm'),
      cd: p.cd.leftArm, max: getEffectiveArmCooldown(p, 'leftArm') / ocSpeed,
      ammo: p.ammo.leftArm, maxAmmo: p.maxAmmo.leftArm,
      reload: p.reload.leftArm, reloadMax: p.reloadMax.leftArm,
      reloadTime: armL.reloadTime,
      autoReloadProg: p.autoReloadProg ? p.autoReloadProg.leftArm : 0,
      autoReloadIdle: p.autoReloadIdle ? p.autoReloadIdle.leftArm : 0,
      autoReloadUiSpan: p.autoReloadUiSpan ? p.autoReloadUiSpan.leftArm : 0,
      key: formatKeyCode(state.keybinds.leftArm), col: '#0ea5e9'
    },
    {
      id: 'rightArm', isArm: true, label: armR.name.toUpperCase(),
      infiniteAmmo: hasInfiniteArmAmmo(p, 'rightArm'),
      cd: p.cd.rightArm, max: getEffectiveArmCooldown(p, 'rightArm') / ocSpeed,
      ammo: p.ammo.rightArm, maxAmmo: p.maxAmmo.rightArm,
      reload: p.reload.rightArm, reloadMax: p.reloadMax.rightArm,
      reloadTime: armR.reloadTime,
      autoReloadProg: p.autoReloadProg ? p.autoReloadProg.rightArm : 0,
      autoReloadIdle: p.autoReloadIdle ? p.autoReloadIdle.rightArm : 0,
      autoReloadUiSpan: p.autoReloadUiSpan ? p.autoReloadUiSpan.rightArm : 0,
      key: formatKeyCode(state.keybinds.rightArm), col: '#3b82f6'
    },
    { id: 'legs', label: legItem.name.toUpperCase(), cd: p.cd.legs, max: legItem.cooldown, key: formatKeyCode(state.keybinds.legs), col: '#10b981' },
    { id: 'core', label: coreItem.name.toUpperCase(), cd: p.cd.core, max: coreItem.cooldown, key: formatKeyCode(state.keybinds.core), col: '#8b5cf6' },
    { id: 'override', label: ovItem.name.toUpperCase(), charge: p.overrideCharge, armed: !!p.grandTheftArmed, key: formatKeyCode(state.keybinds.override), col: '#eab308' }
  ];
  if (p.stolenArm && ITEMS[p.stolenArm]) {
    const stItem = ITEMS[p.stolenArm];
    slots.push({
      id: 'stolenArm', isArm: true, isStolen: true, label: stItem.name.toUpperCase(),
      infiniteAmmo: hasInfiniteArmAmmo(p, 'stolenArm'),
      cd: p.cd.stolenArm, max: getEffectiveArmCooldown(p, 'stolenArm') / ocSpeed,
      ammo: p.ammo.stolenArm, maxAmmo: p.maxAmmo.stolenArm,
      reload: p.reload.stolenArm, reloadMax: p.reloadMax.stolenArm,
      reloadTime: stItem.reloadTime,
      autoReloadProg: p.autoReloadProg ? p.autoReloadProg.stolenArm : 0,
      autoReloadIdle: p.autoReloadIdle ? p.autoReloadIdle.stolenArm : 0,
      autoReloadUiSpan: p.autoReloadUiSpan ? p.autoReloadUiSpan.stolenArm : 0,
      key: formatKeyCode(state.keybinds.stolenArm), col: '#ec4899'
    });
  }
  const boxW = slots.length > 5 ? 70 : 76, boxH = 48, gap = slots.length > 5 ? 5 : 6;
  const totalW = slots.length * boxW + (slots.length - 1) * gap;
  const startX = (arenaHudW - totalW) / 2;
  const y = arenaHudH - boxH - 10;

  ctx.save();
  slots.forEach((s, idx) => {
    const x = startX + idx * (boxW + gap);
    const isReloading = !!(s.isArm && !s.infiniteAmmo && s.reload > 0);
    const isAutoReloadUi = !!(s.isArm && !s.infiniteAmmo && !isReloading && s.autoReloadIdle >= 0.5 && s.autoReloadProg > 0);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = (s.id === 'override' && s.armed)
      ? '#f472b6'
      : ((s.id === 'override' && s.charge >= 100)
          ? '#fde047'
          : (s.isStolen ? '#ec4899' : (isReloading ? '#f59e0b' : (isAutoReloadUi ? '#38bdf8' : '#090d1a'))));
    ctx.lineWidth = (s.id === 'override' && (s.charge >= 100 || s.armed)) || s.isStolen ? 3 : 2.5;
    ctx.beginPath(); ctx.roundRect(x, y, boxW, boxH, 9); ctx.fill(); ctx.stroke();

    if (s.id === 'override') {
      const frac = s.armed ? 1 : clamp((s.charge || 0) / 100, 0, 1);
      ctx.fillStyle = s.armed ? 'rgba(236, 72, 153, 0.42)' : (frac >= 1 ? 'rgba(250, 204, 21, 0.42)' : 'rgba(234, 179, 8, 0.25)');
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2 + (boxH - 4) * (1 - frac), boxW - 4, (boxH - 4) * frac, 7); ctx.fill();
    } else if (isReloading && s.reloadMax > 0) {
      const frac = clamp(s.reload / s.reloadMax, 0, 1);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2 + (boxH - 4) * (1 - frac), boxW - 4, (boxH - 4) * frac, 7); ctx.fill();
    } else if (isAutoReloadUi) {
      const rem = Math.max(0, s.reloadTime - s.autoReloadProg);
      const visSpan = s.autoReloadUiSpan > 0 ? s.autoReloadUiSpan : Math.max(0.1, s.reloadTime - 0.5);
      const frac = clamp(rem / visSpan, 0, 1);
      ctx.fillStyle = s.col + '22';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, boxW - 4, boxH - 4, 7); ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2 + (boxH - 4) * (1 - frac), boxW - 4, (boxH - 4) * frac, 7); ctx.fill();
    } else if (s.cd > 0 && s.max > 0) {
      const frac = clamp(s.cd / s.max, 0, 1);
      ctx.fillStyle = s.isArm ? s.col + '22' : 'rgba(0, 0, 0, 0.58)';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, boxW - 4, boxH - 4, 7); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.50)';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2 + (boxH - 4) * (1 - frac), boxW - 4, (boxH - 4) * frac, 7); ctx.fill();
    } else {
      ctx.fillStyle = s.col + '33';
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, boxW - 4, boxH - 4, 7); ctx.fill();
    }

    const maxLabelW = boxW - 8;
    let labelFontSize = 8.5;
    ctx.font = `900 ${labelFontSize}px Nunito, sans-serif`;
    while (labelFontSize > 5.5 && ctx.measureText(s.label).width > maxLabelW) {
      labelFontSize -= 0.5;
      ctx.font = `900 ${labelFontSize}px Nunito, sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(s.label, x + boxW / 2, y + 13, maxLabelW);

    if (s.isArm) {
      ctx.font = s.infiniteAmmo ? '900 13px Nunito, sans-serif' : '900 11px Nunito, sans-serif';
      ctx.fillStyle = (s.infiniteAmmo || isReloading) ? '#fde047' : (isAutoReloadUi ? '#7dd3fc' : '#ffffff');
      const midText = s.infiniteAmmo
        ? '∞'
        : (isReloading
            ? `${(s.reload / ocSpeed).toFixed(1)}s`
            : (isAutoReloadUi ? `↻ ${s.ammo}/${s.maxAmmo}` : `${s.ammo}/${s.maxAmmo}`));
      ctx.fillText(midText, x + boxW / 2, y + 29);

      ctx.font = '900 7.5px Nunito, sans-serif';
      ctx.fillStyle = isReloading ? '#fbbf24' : (isAutoReloadUi ? '#7dd3fc' : '#94a3b8');
      ctx.fillText(isReloading ? 'RICARICA' : s.key, x + boxW / 2, y + 41);
    } else {
      ctx.font = '900 10px Nunito, sans-serif';
      ctx.fillStyle = (s.id === 'override' && s.armed) ? '#f9a8d4' : ((s.id === 'override' && s.charge >= 100) ? '#fde047' : '#ffffff');
      const valText = s.id === 'override'
        ? (s.armed ? 'ARMATO!' : (s.charge >= 100 ? 'PRONTO!' : `${Math.round(s.charge)}%`))
        : (s.cd > 0.05 ? `${s.cd.toFixed(1)}s` : s.key);
      ctx.fillText(valText, x + boxW / 2, y + 32);
    }
  });
  ctx.restore();
}

function drawArenaHudOverlay(ctx, bs) {
  if (!ctx || !bs) return;
  ctx.setTransform(arenaHudScale, 0, 0, arenaHudScale, 0, 0);
  ctx.clearRect(0, 0, arenaHudW, arenaHudH);

  // 1. Barre HP & Badge Cespuglio proiettate sopra ogni Herobot 3D
  for (const f of bs.fighters) {
    if (f.hp <= 0 || isFighterHiddenFrom(f, 'blue')) continue;
    const headY = f.flyTimer > 0 ? 5.2 : 3.55;
    const pt = project3DtoHud(toWorldX(f.x), headY, toWorldZ(f.y));
    if (!pt || !pt.inFront) continue;

    const barW = 58, barH = 10;
    const bx = pt.x - barW / 2;
    const by = pt.y - 12;
    const pct = clamp(f.hp / f.maxHp, 0, 1);

    ctx.save();
    ctx.fillStyle = '#090d1a';
    ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, barW + 4, barH + 4, 5); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 3); ctx.fill();
    ctx.fillStyle = f.isPlayer ? '#22c55e' : (f.team === 'blue' ? '#38bdf8' : '#ef4444');
    if (pct > 0) { ctx.beginPath(); ctx.roundRect(bx, by, Math.max(4, barW * pct), barH, 3); ctx.fill(); }

    ctx.font = '900 9px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#090d1a';
    ctx.fillStyle = '#ffffff';
    ctx.strokeText(Math.ceil(f.hp), pt.x, by + 8.5);
    ctx.fillText(Math.ceil(f.hp), pt.x, by + 8.5);

    // Icona abilità passiva accanto alla barra vita (visibile a tutti i giocatori)
    drawHudPassiveIcon(ctx, bx + barW + 10.5, by + barH / 2, f.charId, isFighterPassiveActive(f));
    if (f.bleed && f.bleed.ticksLeft > 0) {
      ctx.font = '900 10px Nunito, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fb7185';
      ctx.strokeText('🩸', bx - 3, by + 9);
      ctx.fillText('🩸', bx - 3, by + 9);
      ctx.textAlign = 'center';
    }

    let topY = by - 6;
    if (f.isPlayer && f.inBush && f.bushRevealTimer <= 0) {
      const healing = f.bushStayTimer >= 3.0 && f.hp < f.maxHp;
      const healPct = Math.round((0.10 + 0.20 * clamp((f.bushHealTime || 0) / 4.0, 0, 1)) * 100);
      const badge = healing ? `🌿 +${healPct}%/s` : (f.hp < f.maxHp ? `👁️ ${(3 - f.bushStayTimer).toFixed(1)}s` : '👁️ NASCOSTO');
      ctx.font = '900 10px Nunito, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090d1a';
      ctx.fillStyle = healing ? '#4ade80' : '#bae6fd';
      ctx.strokeText(badge, pt.x, topY);
      ctx.fillText(badge, pt.x, topY);
      topY -= 14;
    }
    const carried = getCarriedFlag(f);
    if (carried) drawHudFlagBadge(ctx, pt.x - 6, topY, carried.team);
    ctx.restore();
  }

  // 2. Testi fluttuanti 3D -> 2D (con rimbalzo elastico sui primi 0.14s)
  for (const tx of bs.texts) {
    const pt = project3DtoHud(toWorldX(tx.x), tx.y3d, toWorldZ(tx.y));
    if (!pt || !pt.inFront) continue;
    const maxL = tx.maxLife || 0.85;
    const elapsedTx = maxL - tx.life;
    const popScale = elapsedTx < 0.14
      ? 1 + Math.sin((elapsedTx / 0.14) * Math.PI) * 0.42
      : 1.0;
    const a = clamp(tx.life / maxL, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pt.x, pt.y);
    ctx.scale(popScale, popScale);
    ctx.font = `900 ${tx.size || 16}px Nunito, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#090d1a';
    ctx.fillStyle = tx.color;
    ctx.strokeText(tx.text, 0, 0);
    ctx.fillText(tx.text, 0, 0);
    ctx.restore();
  }

  // 3. Indicatori fuori schermo (nemici & bandiere CTF)
  const drawArrow = (wx, wy, color, icon) => {
    const pt = project3DtoHud(toWorldX(wx), 1.5, toWorldZ(wy));
    if (!pt) return;
    let sx = pt.x, sy = pt.y;
    if (!pt.inFront) { sx = arenaHudW - sx; sy = arenaHudH - sy; }
    if (pt.inFront && sx >= 16 && sx <= arenaHudW - 16 && sy >= 16 && sy <= arenaHudH - 16) return;
    const cx = arenaHudW / 2, cy = arenaHudH / 2;
    const ang = Math.atan2(sy - cy, sx - cx);
    const pad = 22;
    const ax = clamp(cx + Math.cos(ang) * 900, pad, arenaHudW - pad);
    const ay = clamp(cy + Math.sin(ang) * 900, pad + ((bs.ctf || bs.escort) ? 86 : 46), arenaHudH - pad);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = color; ctx.strokeStyle = '#090d1a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-4, 0); ctx.lineTo(-7, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    if (icon) {
      ctx.save();
      ctx.font = '900 11px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(icon, ax - Math.cos(ang) * 14, ay - Math.sin(ang) * 14 + 4);
      ctx.restore();
    }
  };

  // Temporaneamente disabilitate le frecce che indicano i nemici fuori schermo
  const showEnemyOffscreenArrows = false;
  if (showEnemyOffscreenArrows) {
    for (const f of bs.fighters) {
      if (f.team === 'red' && f.hp > 0 && !isFighterHiddenFrom(f, 'blue')) {
        drawArrow(f.x, f.y, '#f43f5e', null);
      }
    }
  }
  if (bs.ctf) {
    const rf = bs.ctf.flags.red, bf = bs.ctf.flags.blue;
    if (rf.state !== 'carried' || rf.carrier?.team !== 'blue') drawArrow(rf.x, rf.y, '#facc15', '🚩');
    if (bf.state === 'dropped' || bf.carrier?.team === 'red') drawArrow(bf.x, bf.y, '#38bdf8', '🛡️');
  }

  // 4. Banner superiore Cattura la Bandiera (posizionato sotto al banner Herobot)
  if (bs.ctf) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = bs.ctf.goldenFlag ? '#facc15' : '#090d1a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(arenaHudW / 2 - 138, 56, 276, 34, 11); ctx.fill(); ctx.stroke();

    ctx.font = '900 14px Nunito, sans-serif';
    ctx.textAlign = 'center';
    const timeStr = bs.ctf.goldenFlag
      ? '⚡ GOLDEN FLAG'
      : `${Math.floor(bs.ctf.timeLeft / 60)}:${String(Math.ceil(bs.ctf.timeLeft % 60)).padStart(2, '0')}`;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`🚩 ${bs.ctf.scores.blue}/${bs.ctf.targetScore}`, arenaHudW / 2 - 86, 78);
    ctx.fillStyle = bs.ctf.goldenFlag ? '#fde047' : '#ffffff';
    ctx.fillText(timeStr, arenaHudW / 2, 78);
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`${bs.ctf.scores.red}/${bs.ctf.targetScore} 🚩`, arenaHudW / 2 + 86, 78);
    ctx.restore();
  }

  // 4b. HUD Scorta: barra vita sopra il robot + banner progresso e timer 3:00
  if (bs.escort) {
    const esc = bs.escort;
    // Barra HP sopra il robot 3D
    const rpt = project3DtoHud(toWorldX(esc.x), 3.35, toWorldZ(esc.y));
    if (rpt && rpt.inFront) {
      const bw = 82, bh = 12;
      const bx = rpt.x - bw / 2, by = rpt.y - 14;
      const pct = clamp(esc.hp / esc.maxHp, 0, 1);
      ctx.save();
      ctx.fillStyle = '#090d1a';
      ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5); ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.fill();
      ctx.fillStyle = esc.recovering ? '#facc15' : (esc.escortTeam === 'blue' ? '#38bdf8' : '#f43f5e');
      if (pct > 0) { ctx.beginPath(); ctx.roundRect(bx, by, Math.max(4, bw * pct), bh, 3); ctx.fill(); }
      ctx.font = '900 9px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.6; ctx.strokeStyle = '#090d1a'; ctx.fillStyle = '#ffffff';
      const hpTxt = esc.recovering ? `🔧 ${Math.ceil(esc.hp)}/${esc.maxHp}` : `${Math.ceil(esc.hp)}/${esc.maxHp}`;
      ctx.strokeText(hpTxt, rpt.x, by + 9.5);
      ctx.fillText(hpTxt, rpt.x, by + 9.5);
      ctx.restore();
    }

    // Freccia fuori schermo verso il robot
    drawArrow(esc.x, esc.y, esc.escortTeam === 'blue' ? '#38bdf8' : '#f43f5e', '🤖');

    // Banner superiore Scorta
    const progPct = esc.totalLen > 0 ? Math.round((esc.distAlong / esc.totalLen) * 100) : 0;
    const totalSec = Math.ceil(esc.timeLeft);
    const min = Math.floor(totalSec / 60);
    const sec = String(totalSec % 60).padStart(2, '0');
    const roleTxt = esc.escortTeam === 'blue' ? '🤖 SCORTA' : '🛡️ DIFESA';
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = esc.recovering ? '#facc15' : '#090d1a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(arenaHudW / 2 - 144, 56, 288, 36, 11); ctx.fill(); ctx.stroke();

    ctx.font = '900 12px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = esc.escortTeam === 'blue' ? '#38bdf8' : '#fb7185';
    ctx.fillText(roleTxt, arenaHudW / 2 - 96, 78);

    // Mini barra progresso percorso
    const px = arenaHudW / 2 - 46, py = 67, pw = 92, ph = 14;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 5); ctx.fill();
    ctx.fillStyle = esc.escortTeam === 'blue' ? '#38bdf8' : '#f43f5e';
    if (progPct > 0) { ctx.beginPath(); ctx.roundRect(px, py, Math.max(6, (pw * progPct) / 100), ph, 5); ctx.fill(); }
    ctx.font = '900 9.5px Nunito, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${progPct}%`, arenaHudW / 2, 77.5);

    ctx.font = '900 13px Nunito, sans-serif';
    ctx.fillStyle = esc.timeLeft <= 20 ? '#fde047' : '#ffffff';
    ctx.fillText(`⏱ ${min}:${sec}`, arenaHudW / 2 + 98, 78);
    ctx.restore();
  }

  // 5. Countdown Respawn Giocatore (in CTF / Scorta)
  if ((bs.ctf || bs.escort) && bs.player.hp <= 0 && bs.player.respawnTimer > 0 && !bs.ended) {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 13, 26, 0.80)';
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(arenaHudW / 2 - 125, arenaHudH / 2 - 30, 250, 56, 14); ctx.fill(); ctx.stroke();
    ctx.font = '900 18px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`⏳ RESPAWN TRA ${Math.ceil(bs.player.respawnTimer)}s`, arenaHudW / 2, arenaHudH / 2 + 5);
    ctx.restore();
  }

  // 6. Barra compatta Cooldown & Super in modalità PC
  drawPcSkillBar(ctx, bs.player);
}

function renderArena() {
  if (sharedRenderer && arenaScene && arenaCamera) {
    const bgHex = (typeof getActiveArenaMap === 'function' && getActiveArenaMap().theme === 'factory_night') ? 0x090f1d : 0x1462b3;
    sharedRenderer.setClearColor(bgHex, 1);
    sharedRenderer.render(arenaScene, arenaCamera);
  }
  const hudCanvas = document.getElementById('arenaHudCanvas');
  if (hudCanvas && battleState) {
    drawArenaHudOverlay(hudCanvas.getContext('2d'), battleState);
  }
}

function battleLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  if (!battlePaused) {
    updateBattle(dt);
    renderArena();
  }
  if (currentView === 'battle') battleAnimId = requestAnimationFrame(battleLoop);
}

// Adatta la pagina esattamente allo spazio visibile di Safari (senza barra scorrevole esterna)
function syncAppViewportHeight() {
  const activeTag = document.activeElement ? document.activeElement.tagName : '';
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
  const h = window.innerHeight || document.documentElement.clientHeight;
  if (h > 0) {
    document.documentElement.style.setProperty('--app-height', h + 'px');
  }
  if (window.scrollY !== 0 || window.scrollX !== 0) {
    window.scrollTo(0, 0);
  }
  resizeShared3D();
  if (typeof fitGaragePassiveBanner === 'function' && currentView === 'garage') fitGaragePassiveBanner();
}

// Protezione comandi nativi Safari iOS su tutta l'area di gioco (menu + arena)
(function initSafariGameGuard() {
  const getEl = (t) => (t instanceof Element ? t : t?.parentElement);
  const isEditable = (el) => !!(el && el.closest('input, textarea, select, [contenteditable="true"]'));
  const clearNonInputSelection = () => {
    if (isEditable(document.activeElement)) return;
    const sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount > 0) {
      try { sel.removeAllRanges(); } catch (_) {}
    }
  };

  syncAppViewportHeight();
  window.addEventListener('resize', syncAppViewportHeight);
  window.addEventListener('orientationchange', () => setTimeout(syncAppViewportHeight, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncAppViewportHeight);
  }
  window.addEventListener('focusout', () => {
    setTimeout(syncAppViewportHeight, 80);
  });

  // 1. Blocca pinch-to-zoom con due dita ovunque (senza interferire col multitouch dei tasti in arena)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(evt => {
    document.addEventListener(evt, e => e.preventDefault(), { passive: false });
  });

  // 2. Blocca selezione testo / barra blu di Safari iOS al doppio tap o pressione prolungata
  document.addEventListener('selectstart', e => {
    const el = getEl(e.target);
    if (!isEditable(el)) e.preventDefault();
  }, { passive: false });

  document.addEventListener('selectionchange', clearNonInputSelection);

  document.addEventListener('touchstart', e => {
    const el = getEl(e.target);
    if (!el || isEditable(el)) return;
    // Nell'arena 3D impedisce a Safari di avviare la selezione parola o la lente sul doppio tap
    if (el.closest('#arena3dHost, #arenaHudCanvas') && !el.closest('#battlePauseModal, #matchEndOverlay, button')) {
      e.preventDefault();
    }
  }, { passive: false });

  // 3. Blocca scorrimento/rimbalzo del browser fuori dai menu interni scorrevoli
  document.addEventListener('touchmove', e => {
    if (typeof e.scale === 'number' && e.scale !== 1) {
      e.preventDefault();
      return;
    }
    const el = getEl(e.target);
    if (!el) { e.preventDefault(); return; }
    if (el.closest('input[type="range"]')) return;
    const inFixedCanvasArea = el.closest('#view-battle, #mobileLayoutEditor, #lobby3dHost, #garage3dHost');
    const inInternalScroller = el.closest('.app-scrollable, #battlePauseCard, #garageItemList, #authModal');
    if (inFixedCanvasArea || !inInternalScroller) {
      e.preventDefault();
    }
  }, { passive: false });

  // 4. Blocca lo zoom e la selezione parola da doppio tap/click ovunque
  document.addEventListener('dblclick', e => {
    const el = getEl(e.target);
    if (!isEditable(el)) {
      e.preventDefault();
      clearNonInputSelection();
    }
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener('touchend', e => {
    const now = Date.now();
    const el = getEl(e.target);
    const isInteractive = el && el.closest('button, input, select, textarea, a, label, [onclick]');
    if (now - lastTouchEnd <= 320 && !isInteractive) {
      e.preventDefault();
    }
    lastTouchEnd = now;
    if (!isEditable(el)) clearNonInputSelection();
  }, { passive: false });

  // 5. Blocca il menu a pressione prolungata (tranne nei campi di testo del Login)
  document.addEventListener('contextmenu', e => {
    const el = getEl(e.target);
    if (listeningAction || !isEditable(el)) {
      e.preventDefault();
    }
  });
})();

let appBooted = false;
function bootApp() {
  if (appBooted) return;
  appBooted = true;
  init3DResources();
  tryLoadExternalArenaFloor();
  updateHud();
  updateAccountUI();
  updateMuteUI();
  selectedDifficulty = 'normal';
  selectedBattleMode = '1v1';
  selectedGameType = 'elimination';
  syncModePickerButtons();
  switchView('lobby');
  const initCloudOnce = () => {
    if (!window.CloudStorage || window._cloudInitStarted) return;
    window._cloudInitStarted = true;
    window.CloudStorage.init((cloudData) => {
      if (cloudData) {
        state = mergeSavedState(cloudData);
        if (typeof pendingStarterMigrationSave !== 'undefined' && pendingStarterMigrationSave) {
          saveState();
        }
      }
      refreshActiveView();
    });
  };
  if (window.CloudStorage) {
    initCloudOnce();
  } else {
    window.onCloudStorageReady = initCloudOnce;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
window.addEventListener('pageshow', () => {
  syncAppViewportHeight();
});
