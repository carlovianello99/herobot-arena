// =========================================================================
// PANNELLO DI CALIBRAZIONE UNIVERSALE 3D (?calibra=1) — HEROBOT ARENA
// Caricato dinamicamente solo con ?calibra=1 nell'URL.
// =========================================================================
(function initCalibraStudio() {
  if (window.__calibraInitialized) return;
  window.__calibraInitialized = true;

  const RAD2DEG = 180 / Math.PI;
  const DEG2RAD = Math.PI / 180;
  const HERO_IDS = [
    { charId: 'brawler', heroKey: 'base', label: 'Base' },
    { charId: 'speedster', heroKey: 'speedster', label: 'Speedster' },
    { charId: 'tank', heroKey: 'tank', label: 'Tank' }
  ];
  const HERO_LABEL = { base: 'Base', speedster: 'Speedster', tank: 'Tank' };

  const BODY_PARTS = [
    { id: 'part:torso', label: 'Torso (.glb)', group: 'Pezzi .GLB', kind: 'part', key: 'torso' },
    { id: 'part:head', label: 'Testa (.glb)', group: 'Pezzi .GLB', kind: 'part', key: 'head' },
    { id: 'part:arm', label: 'Braccia sup. (.glb)', group: 'Pezzi .GLB', kind: 'part', key: 'arm', symX: true },
    { id: 'part:thigh', label: 'Cosce (.glb)', group: 'Pezzi .GLB', kind: 'part', key: 'thigh', symX: true },
    { id: 'part:tail', label: 'Coda (.glb)', group: 'Pezzi .GLB', kind: 'part', key: 'tail', optional: true },
    { id: 'joint:head', label: 'Giunto Collo (head)', group: 'Giunti & Agganci', kind: 'joint', key: 'head' },
    { id: 'joint:shoulder', label: 'Giunto Spalle (±X)', group: 'Giunti & Agganci', kind: 'joint', key: 'shoulder', symX: true },
    { id: 'joint:armSocket', label: 'Aggancio Polsi (±X)', group: 'Giunti & Agganci', kind: 'joint', key: 'armSocket', symX: true },
    { id: 'joint:hip', label: 'Giunto Anche (±X)', group: 'Giunti & Agganci', kind: 'joint', key: 'hip', symX: true },
    { id: 'joint:legSocket', label: 'Aggancio Ginocchia (±X)', group: 'Giunti & Agganci', kind: 'joint', key: 'legSocket', symX: true },
    { id: 'joint:coreSocket', label: 'Aggancio Petto (Core)', group: 'Giunti & Agganci', kind: 'joint', key: 'coreSocket' },
    { id: 'joint:backSocket', label: 'Aggancio Schiena (Back)', group: 'Giunti & Agganci', kind: 'joint', key: 'backSocket' },
    { id: 'joint:tail', label: 'Giunto Coda (tail)', group: 'Giunti & Agganci', kind: 'joint', key: 'tail', optional: true },
    { id: 'general:hero', label: 'Altezza Suolo & Scale MOD', group: 'Generale Herobot', kind: 'general' }
  ];

  const ui = {
    minimized: false,
    dockRight: false,
    mainTab: 'body',        // 'body' | 'mod'
    bodyTarget: 'part:torso',
    modCat: 'arms',         // 'arms' | 'legs' | 'cores'
    modId: 'blaster',
    modScope: 'global',     // 'global' | 'hero'
    autoMountMod: true,
    uniformScale: true,
    fineStep: false,
    showJoints: false,
    showFloorGrid: false,
    pose: 'neutral',        // 'idle' | 'neutral' | 'aim' | 'run'
    forceMuzzle: false,
    activeCharId: 'brawler',
    activeHeroKey: 'base',
    lastSavedAt: null
  };

  window.__calibraPose = ui.pose;
  window.__calibraForceMuzzle = ui.forceMuzzle;

  let panelEl = null;
  let pillEl = null;
  let modalEl = null;
  let floorGridObj = null;
  let jointHelpers = [];

  function roundN(v, dec = 4) {
    const f = Math.pow(10, dec);
    return Math.round((Number(v) || 0) * f) / f;
  }

  function charIdToHeroKey(charId) {
    if (charId === 'speedster') return 'speedster';
    if (charId === 'tank') return 'tank';
    return 'base';
  }

  function getModDisplayName(modId) {
    if (typeof ITEMS !== 'undefined' && ITEMS[modId] && ITEMS[modId].name) {
      return ITEMS[modId].name;
    }
    return modId;
  }

  function isModGlbLoaded(cat, modId) {
    const reg = typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY[cat];
    const url = reg && reg[modId];
    return !!(url && typeof GLB_CACHE !== 'undefined' && GLB_CACHE.has(url));
  }

  function getModListForCat(cat) {
    const keys = new Set();
    if (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY[cat]) {
      Object.keys(MODEL_REGISTRY[cat]).forEach(k => keys.add(k));
    }
    const cal = getActiveGlbCalibration();
    if (cal && cal[cat]) {
      Object.keys(cal[cat]).forEach(k => keys.add(k));
    }
    return Array.from(keys);
  }

  function saveDraft() {
    try {
      const cal = getActiveGlbCalibration();
      localStorage.setItem(CALIBRA_STORAGE_KEY, JSON.stringify(cal));
      ui.lastSavedAt = Date.now();
      const st = document.getElementById('calStatusBadge');
      if (st) {
        st.textContent = '💾 Salvato';
        st.style.color = '#6ee7b7';
      }
    } catch (e) {
      console.warn('Impossibile salvare bozza calibrazione:', e);
    }
  }

  function formatConfigFileString() {
    const cal = deepCloneCalib(getActiveGlbCalibration());
    // Ripulisce i numeri con arrotondamento pulito a 4 decimali
    const cleanNum = (obj) => {
      if (Array.isArray(obj)) return obj.map(cleanNum);
      if (obj && typeof obj === 'object') {
        const out = {};
        for (const k of Object.keys(obj)) out[k] = cleanNum(obj[k]);
        return out;
      }
      if (typeof obj === 'number') return roundN(obj, 4);
      return obj;
    };
    const cleaned = cleanNum(cal);
    const jsonStr = JSON.stringify(cleaned, null, 2);
    return [
      '// =========================================================================',
      '// CONFIGURAZIONE CALIBRAZIONE MODELLI 3D (.GLB) — HEROBOT ARENA',
      '// Esportato dal pannello ?calibra=1',
      '// Carica questo file in js/calibration_config.js su GitHub.',
      '// =========================================================================',
      'window.GLB_CALIBRATION = ' + jsonStr + ';',
      ''
    ].join('\n');
  }

  function applyLiveAndSave() {
    if (typeof previewHeroAnim !== 'undefined' && previewHeroAnim) {
      applyGlbCalibrationToAnim(previewHeroAnim);
    }
    saveDraft();
  }

  // --- 3D Visual Helpers (Giunti & Griglia Pavimento Y=0) ---
  function clearJointHelpers() {
    jointHelpers.forEach(h => {
      if (h && h.parent) h.parent.remove(h);
    });
    jointHelpers = [];
  }

  function syncJointHelpers(anim) {
    clearJointHelpers();
    if (!ui.showJoints || !anim || typeof THREE === 'undefined') return;
    const makeDot = (parent, color, radius) => {
      if (!parent) return;
      const g = new THREE.Group();
      const sph = new THREE.Mesh(
        new THREE.SphereGeometry(radius || 0.065, 10, 10),
        new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.92 })
      );
      sph.renderOrder = 999;
      g.add(sph);
      const ax = new THREE.AxesHelper((radius || 0.065) * 3.2);
      ax.renderOrder = 999;
      if (ax.material) { ax.material.depthTest = false; }
      g.add(ax);
      parent.add(g);
      jointHelpers.push(g);
    };
    makeDot(anim.headGroup, 0xfacc15, 0.07);
    makeDot(anim.shoulderL, 0x4ade80, 0.07);
    makeDot(anim.shoulderR, 0x4ade80, 0.07);
    makeDot(anim.sockets.socket_arm_L, 0x38e8ff, 0.065);
    makeDot(anim.sockets.socket_arm_R, 0x38e8ff, 0.065);
    makeDot(anim.hipL, 0xfb923c, 0.07);
    makeDot(anim.hipR, 0xfb923c, 0.07);
    makeDot(anim.sockets.socket_leg_L, 0xc084fc, 0.065);
    makeDot(anim.sockets.socket_leg_R, 0xc084fc, 0.065);
    makeDot(anim.sockets.socket_core, 0xf472b6, 0.075);
    makeDot(anim.sockets.socket_back, 0x60a5fa, 0.07);
    if (anim._cal && anim._cal.tailGroup) {
      makeDot(anim._cal.tailGroup, 0x2dd4bf, 0.065);
    }
  }

  function syncFloorGrid() {
    if (typeof previewScene === 'undefined' || !previewScene || typeof THREE === 'undefined') return;
    if (!floorGridObj) {
      const grp = new THREE.Group();
      const grid = new THREE.GridHelper(4.4, 22, 0xfacc15, 0x38bdf8);
      grid.position.y = 0.005;
      grp.add(grid);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.48, 32),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.008;
      grp.add(ring);
      previewScene.add(grp);
      floorGridObj = grp;
    }
    floorGridObj.visible = !!ui.showFloorGrid;
  }

  // --- Gestione Anteprima MOD / Personaggio ---
  function selectHero(charId) {
    ui.activeCharId = charId;
    ui.activeHeroKey = charIdToHeroKey(charId);
    window.__calibraPreviewChar = charId;
    if (typeof rebuildPreviewHero3D === 'function') rebuildPreviewHero3D();
    syncModScopeFromData();
    renderPanelContent();
  }

  function applyAutoMountPreviewMod() {
    if (!ui.autoMountMod) return;
    if (!window.__calibraPreviewLoadout) window.__calibraPreviewLoadout = {};
    if (ui.modCat === 'arms') {
      window.__calibraPreviewLoadout.leftArm = ui.modId;
      window.__calibraPreviewLoadout.rightArm = ui.modId;
    } else if (ui.modCat === 'legs') {
      window.__calibraPreviewLoadout.legs = ui.modId;
    } else if (ui.modCat === 'cores') {
      window.__calibraPreviewLoadout.core = ui.modId;
    }
    if (typeof rebuildPreviewHero3D === 'function') rebuildPreviewHero3D();
  }

  function clearPreviewLoadout() {
    window.__calibraPreviewLoadout = null;
    if (typeof rebuildPreviewHero3D === 'function') rebuildPreviewHero3D();
    renderPanelContent();
  }

  function syncModScopeFromData() {
    const info = getModCalibInfo(ui.activeHeroKey, ui.modCat, ui.modId);
    ui.modScope = info.isOverride ? 'hero' : 'global';
  }

  function getOrCreateCurrentModCfg() {
    const cal = getActiveGlbCalibration();
    if (!cal[ui.modCat]) cal[ui.modCat] = {};
    if (!cal[ui.modCat][ui.modId]) cal[ui.modCat][ui.modId] = getFallbackModCalib(ui.modCat);
    if (ui.modScope === 'hero') {
      if (!cal.heroOverrides) cal.heroOverrides = { base: { arms: {}, legs: {}, cores: {} }, speedster: { arms: {}, legs: {}, cores: {} }, tank: { arms: {}, legs: {}, cores: {} } };
      if (!cal.heroOverrides[ui.activeHeroKey]) cal.heroOverrides[ui.activeHeroKey] = { arms: {}, legs: {}, cores: {} };
      if (!cal.heroOverrides[ui.activeHeroKey][ui.modCat]) cal.heroOverrides[ui.activeHeroKey][ui.modCat] = {};
      if (!cal.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId]) {
        cal.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId] = deepCloneCalib(cal[ui.modCat][ui.modId]);
        saveDraft();
      }
      return cal.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId];
    }
    return cal[ui.modCat][ui.modId];
  }

  function removeCurrentModHeroOverride() {
    const cal = getActiveGlbCalibration();
    if (cal.heroOverrides && cal.heroOverrides[ui.activeHeroKey] && cal.heroOverrides[ui.activeHeroKey][ui.modCat]) {
      delete cal.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId];
    }
    ui.modScope = 'global';
    applyLiveAndSave();
    renderPanelContent();
  }

  // --- Reset Pezzo / Reset Tutto ---
  function resetCurrentTarget() {
    const base = getBaseGlbCalibration();
    const cal = getActiveGlbCalibration();
    if (ui.mainTab === 'body') {
      const hDef = base.herobots[ui.activeHeroKey];
      const hCur = getHeroCalib(ui.activeHeroKey);
      const spec = BODY_PARTS.find(p => p.id === ui.bodyTarget);
      if (!spec || !hDef) return;
      if (spec.kind === 'part') {
        hCur[spec.key] = deepCloneCalib(hDef[spec.key]);
      } else if (spec.kind === 'joint') {
        if (!hCur.joints) hCur.joints = {};
        hCur.joints[spec.key] = hDef.joints[spec.key].slice();
      } else if (spec.kind === 'general') {
        hCur.bodyY = hDef.bodyY;
        hCur.bodyYNoLegs = hDef.bodyYNoLegs;
        hCur.rootScale = hDef.rootScale;
        hCur.nameplateY = hDef.nameplateY;
        hCur.modScales = deepCloneCalib(hDef.modScales);
      }
    } else {
      const defMod = (base[ui.modCat] && base[ui.modCat][ui.modId])
        ? deepCloneCalib(base[ui.modCat][ui.modId])
        : getFallbackModCalib(ui.modCat);
      if (ui.modScope === 'hero') {
        const ovDef = base.heroOverrides && base.heroOverrides[ui.activeHeroKey] && base.heroOverrides[ui.activeHeroKey][ui.modCat] && base.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId];
        cal.heroOverrides[ui.activeHeroKey][ui.modCat][ui.modId] = ovDef ? deepCloneCalib(ovDef) : defMod;
      } else {
        cal[ui.modCat][ui.modId] = defMod;
      }
    }
    applyLiveAndSave();
    renderPanelContent();
    if (typeof showToast === 'function') showToast('↺ Pezzo ripristinato ai valori iniziali');
  }

  function resetAllDrafts() {
    if (!confirm('Vuoi cancellare tutte le modifiche in bozza e tornare ai valori di calibration_config.js?')) return;
    try { localStorage.removeItem(CALIBRA_STORAGE_KEY); } catch (_) {}
    window.__activeGlbCalibration = getBaseGlbCalibration();
    if (typeof previewHeroAnim !== 'undefined' && previewHeroAnim) {
      applyGlbCalibrationToAnim(previewHeroAnim);
    }
    syncModScopeFromData();
    renderPanelContent();
    if (typeof showToast === 'function') showToast('🗑️ Tutte le bozze ripristinate');
  }

  // --- Export / Download / Import ---
  function copyConfigToClipboard() {
    const txt = formatConfigFileString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => {
        if (typeof showToast === 'function') showToast('📋 Configurazione copiata! Incollala in js/calibration_config.js');
      }).catch(() => openTextModal('Copia configurazione', txt, false));
    } else {
      openTextModal('Copia configurazione', txt, false);
    }
  }

  function downloadConfigFile() {
    const txt = formatConfigFileString();
    const blob = new Blob([txt], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'calibration_config.js';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
    if (typeof showToast === 'function') showToast('💾 Scaricato calibration_config.js — caricalo in js/ su GitHub!');
  }

  function openTextModal(title, initialVal, isImport) {
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'calibraModal';
      document.body.appendChild(modalEl);
    }
    modalEl.innerHTML = `
      <div class="cal-modal-box">
        <div class="cal-modal-head">
          <span>${title}</span>
          <button type="button" class="cal-mini-btn cal-danger" id="calModalClose">✕</button>
        </div>
        <p class="cal-modal-sub">${isImport ? 'Incolla il contenuto di calibration_config.js oppure il JSON della configurazione:' : 'Seleziona tutto e copia dentro js/calibration_config.js:'}</p>
        <textarea id="calModalArea" class="cal-modal-area app-scrollable" spellcheck="false"></textarea>
        <div class="cal-modal-foot">
          ${isImport ? '<button type="button" class="cal-btn cal-btn-ok" id="calModalApply">📥 Applica Config</button>' : '<button type="button" class="cal-btn cal-btn-pri" id="calModalSel">📋 Seleziona Tutto</button>'}
          <button type="button" class="cal-btn" id="calModalCancel">Chiudi</button>
        </div>
      </div>
    `;
    modalEl.style.display = 'flex';
    const area = document.getElementById('calModalArea');
    area.value = initialVal || '';
    const closeFn = () => { modalEl.style.display = 'none'; };
    document.getElementById('calModalClose').onclick = closeFn;
    document.getElementById('calModalCancel').onclick = closeFn;
    if (isImport) {
      document.getElementById('calModalApply').onclick = () => {
        try {
          let raw = area.value.trim();
          const eqIdx = raw.indexOf('=');
          if (raw.includes('GLB_CALIBRATION') && eqIdx >= 0) {
            raw = raw.slice(eqIdx + 1).trim();
          }
          if (raw.endsWith(';')) raw = raw.slice(0, -1).trim();
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || !parsed.herobots) {
            throw new Error('Struttura non valida (manca herobots)');
          }
          const merged = getBaseGlbCalibration();
          mergeCalibObj(merged, parsed);
          window.__activeGlbCalibration = merged;
          applyLiveAndSave();
          syncModScopeFromData();
          renderPanelContent();
          closeFn();
          if (typeof showToast === 'function') showToast('📥 Configurazione importata con successo!');
        } catch (err) {
          alert('Errore durante l\'importazione: ' + err.message);
        }
      };
    } else {
      document.getElementById('calModalSel').onclick = () => {
        area.focus();
        area.select();
        try { document.execCommand('copy'); } catch (_) {}
      };
    }
  }

  // --- Camera Quick Views ---
  function setCamPreset(preset) {
    if (typeof previewCamYaw === 'undefined') return;
    if (preset === 'front') { previewCamYaw = 0; previewCamPitch = 0.08; }
    else if (preset === 'right') { previewCamYaw = Math.PI / 2; previewCamPitch = 0.08; }
    else if (preset === 'left') { previewCamYaw = -Math.PI / 2; previewCamPitch = 0.08; }
    else if (preset === 'back') { previewCamYaw = Math.PI; previewCamPitch = 0.08; }
    else if (preset === 'zin') { previewCamDist = Math.max(3.6, (previewCamDist || 7.0) - 0.8); }
    else if (preset === 'zout') { previewCamDist = Math.min(11.5, (previewCamDist || 7.0) + 0.8); }
  }

  // --- Iniezione CSS ---
  function injectStyles() {
    if (document.getElementById('calibraStudioStyle')) return;
    const st = document.createElement('style');
    st.id = 'calibraStudioStyle';
    st.textContent = `
      #calibraPanel {
        position: fixed;
        bottom: 8px;
        left: 8px;
        z-index: 9999;
        width: min(352px, calc(100vw - 16px));
        max-height: min(78dvh, 640px);
        display: flex;
        flex-direction: column;
        background: rgba(11, 17, 34, 0.94);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 2px solid #38bdf8;
        border-radius: 14px;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.65);
        color: #f1f5f9;
        font-family: 'Nunito', system-ui, -apple-system, sans-serif;
        font-size: 11px;
        overflow: hidden;
        user-select: none;
      }
      #calibraPanel.dock-right { left: auto; right: 8px; }
      #calibraPill {
        position: fixed;
        bottom: 10px;
        left: 10px;
        z-index: 9999;
        display: none;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        background: rgba(11, 17, 34, 0.95);
        border: 2px solid #facc15;
        border-radius: 999px;
        color: #fde047;
        font-family: 'Nunito', system-ui, sans-serif;
        font-weight: 900;
        font-size: 12px;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
      }
      .cal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 7px 9px;
        background: linear-gradient(90deg, #162344, #1e293b);
        border-bottom: 1px solid #334155;
        cursor: grab;
        flex-shrink: 0;
      }
      .cal-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 900;
        font-size: 12px;
        color: #fde047;
        letter-spacing: 0.02em;
      }
      .cal-status { font-size: 9.5px; font-weight: 800; color: #94a3b8; }
      .cal-head-btns { display: flex; align-items: center; gap: 4px; }
      .cal-mini-btn {
        background: #334155;
        color: #f8fafc;
        border: 1px solid #475569;
        border-radius: 6px;
        padding: 2px 6px;
        font-size: 10px;
        font-weight: 800;
        cursor: pointer;
      }
      .cal-mini-btn:hover { background: #475569; }
      .cal-mini-btn.cal-danger { background: #be123c; border-color: #f43f5e; }
      .cal-body {
        overflow-y: auto;
        padding: 7px 9px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        flex: 1;
        min-height: 0;
        -webkit-overflow-scrolling: touch;
      }
      .cal-row { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .cal-seg {
        display: flex;
        background: #0f172a;
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 2px;
        gap: 2px;
        width: 100%;
      }
      .cal-seg-btn {
        flex: 1;
        background: transparent;
        color: #cbd5e1;
        border: none;
        border-radius: 6px;
        padding: 4px 5px;
        font-size: 10px;
        font-weight: 800;
        cursor: pointer;
        text-align: center;
        white-space: nowrap;
      }
      .cal-seg-btn.active { background: #0284c7; color: #ffffff; }
      .cal-seg-btn.active-amber { background: #eab308; color: #090d1a; }
      .cal-seg-btn.active-purple { background: #9333ea; color: #ffffff; }
      .cal-chip {
        background: #1e293b;
        color: #cbd5e1;
        border: 1px solid #334155;
        border-radius: 7px;
        padding: 3px 6px;
        font-size: 9.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .cal-chip.on { background: #0284c7; color: #fff; border-color: #7dd3fc; }
      .cal-chip.on-warn { background: #ea580c; color: #fff; border-color: #fdba74; }
      .cal-select {
        width: 100%;
        background: #16203c;
        color: #f8fafc;
        border: 1.5px solid #475569;
        border-radius: 8px;
        padding: 5px 7px;
        font-size: 11px;
        font-weight: 800;
        outline: none;
      }
      .cal-select:focus { border-color: #38bdf8; }
      .cal-group {
        background: rgba(22, 32, 60, 0.72);
        border: 1px solid #283558;
        border-radius: 10px;
        padding: 6px 7px;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .cal-group-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 9.5px;
        font-weight: 900;
        color: #7dd3fc;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .cal-ctrl {
        display: grid;
        grid-template-columns: 54px 1fr 20px 58px 20px;
        align-items: center;
        gap: 4px;
      }
      .cal-ctrl-lbl {
        font-size: 10px;
        font-weight: 800;
        color: #e2e8f0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cal-slider {
        width: 100%;
        accent-color: #facc15;
        cursor: pointer;
        height: 16px;
      }
      .cal-num {
        width: 100%;
        background: #0b1122;
        color: #fde047;
        border: 1px solid #334155;
        border-radius: 5px;
        padding: 2px 3px;
        font-size: 10px;
        font-weight: 800;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      .cal-step-btn {
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #1e293b;
        color: #f8fafc;
        border: 1px solid #475569;
        border-radius: 5px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        line-height: 1;
        padding: 0;
      }
      .cal-step-btn:hover { background: #334155; }
      .cal-note {
        font-size: 9.5px;
        color: #94a3b8;
        line-height: 1.3;
        background: rgba(15, 23, 42, 0.65);
        padding: 4px 6px;
        border-radius: 6px;
        border-left: 2px solid #38bdf8;
      }
      .cal-check {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        font-weight: 800;
        color: #e2e8f0;
        cursor: pointer;
      }
      .cal-footer {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px;
        padding: 7px 9px;
        background: #0f172a;
        border-top: 1px solid #334155;
        flex-shrink: 0;
      }
      .cal-btn {
        background: #334155;
        color: #f8fafc;
        border: 1px solid #475569;
        border-radius: 8px;
        padding: 5px 7px;
        font-size: 10px;
        font-weight: 900;
        cursor: pointer;
        text-align: center;
        white-space: nowrap;
      }
      .cal-btn:hover { filter: brightness(1.12); }
      .cal-btn-pri { background: #0284c7; border-color: #38bdf8; }
      .cal-btn-ok { background: #059669; border-color: #34d399; }
      .cal-btn-warn { background: #b45309; border-color: #f59e0b; }
      .cal-btn-err { background: #be123c; border-color: #fb7185; }
      #calibraModal {
        position: fixed;
        inset: 0;
        z-index: 10001;
        background: rgba(0, 0, 0, 0.78);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 14px;
      }
      .cal-modal-box {
        width: min(520px, 100%);
        background: #0f172a;
        border: 2px solid #38bdf8;
        border-radius: 14px;
        padding: 12px;
        color: #f1f5f9;
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-family: 'Nunito', system-ui, sans-serif;
      }
      .cal-modal-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-weight: 900;
        font-size: 13px;
        color: #fde047;
      }
      .cal-modal-sub { font-size: 11px; color: #cbd5e1; margin: 0; }
      .cal-modal-area {
        width: 100%;
        height: 240px;
        background: #020617;
        color: #7dd3fc;
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        resize: vertical;
        user-select: text;
      }
      .cal-modal-foot { display: flex; gap: 8px; justify-content: flex-end; }
    `;
    document.head.appendChild(st);
  }

  // --- Helper creazione riga slider + input numerico + step +/- ---
  function buildSliderRow(opts) {
    const row = document.createElement('div');
    row.className = 'cal-ctrl';
    const step = opts.step || (ui.fineStep ? 0.002 : 0.01);
    const dec = opts.dec !== undefined ? opts.dec : (step < 0.01 ? 3 : 2);

    const lbl = document.createElement('div');
    lbl.className = 'cal-ctrl-lbl';
    lbl.textContent = opts.label;
    lbl.title = opts.title || opts.label;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'cal-slider';
    slider.min = String(opts.min);
    slider.max = String(opts.max);
    slider.step = String(step);
    slider.value = String(roundN(opts.value, dec));

    const btnMinus = document.createElement('button');
    btnMinus.type = 'button';
    btnMinus.className = 'cal-step-btn';
    btnMinus.textContent = '−';

    const num = document.createElement('input');
    num.type = 'number';
    num.className = 'cal-num';
    num.step = String(step);
    num.value = String(roundN(opts.value, dec));

    const btnPlus = document.createElement('button');
    btnPlus.type = 'button';
    btnPlus.className = 'cal-step-btn';
    btnPlus.textContent = '+';

    const commit = (val) => {
      const n = parseFloat(val);
      if (isNaN(n)) return;
      const r = roundN(n, Math.max(dec, 4));
      slider.value = String(Math.max(opts.min, Math.min(opts.max, r)));
      num.value = String(roundN(r, dec));
      opts.onChange(r);
      applyLiveAndSave();
    };

    slider.addEventListener('input', () => commit(slider.value));
    num.addEventListener('change', () => commit(num.value));
    num.addEventListener('input', () => {
      const n = parseFloat(num.value);
      if (!isNaN(n)) {
        slider.value = String(Math.max(opts.min, Math.min(opts.max, n)));
        opts.onChange(roundN(n, 4));
        applyLiveAndSave();
      }
    });
    btnMinus.addEventListener('click', () => commit((parseFloat(num.value) || 0) - step));
    btnPlus.addEventListener('click', () => commit((parseFloat(num.value) || 0) + step));

    row.append(lbl, slider, btnMinus, num, btnPlus);
    return row;
  }

  function buildTransformControls(container, trObj, opts = {}) {
    trObj.pos = normCalibVec3(trObj.pos, [0, 0, 0]);
    trObj.rot = normCalibVec3(trObj.rot, [0, 0, 0]);
    trObj.scale = normCalibVec3(trObj.scale, [1, 1, 1]);

    // POSIZIONE
    const posGrp = document.createElement('div');
    posGrp.className = 'cal-group';
    posGrp.innerHTML = `<div class="cal-group-title"><span>Posizione${opts.symX ? ' (X simmetrica ±)' : ''}</span></div>`;
    const posMin = opts.posMin !== undefined ? opts.posMin : -1.8;
    const posMax = opts.posMax !== undefined ? opts.posMax : 1.8;
    ['X', 'Y', 'Z'].forEach((axis, idx) => {
      posGrp.appendChild(buildSliderRow({
        label: 'Pos ' + axis,
        value: trObj.pos[idx],
        min: posMin, max: posMax,
        onChange: (v) => { trObj.pos[idx] = v; }
      }));
    });
    container.appendChild(posGrp);

    // SCALA
    const scGrp = document.createElement('div');
    scGrp.className = 'cal-group';
    const scHead = document.createElement('div');
    scHead.className = 'cal-group-title';
    scHead.innerHTML = '<span>Scala</span>';
    const uniWrap = document.createElement('label');
    uniWrap.className = 'cal-check';
    const uniChk = document.createElement('input');
    uniChk.type = 'checkbox';
    uniChk.checked = ui.uniformScale;
    uniChk.onchange = () => { ui.uniformScale = uniChk.checked; renderPanelContent(); };
    uniWrap.append(uniChk, document.createTextNode('🔗 Uniforme'));
    scHead.appendChild(uniWrap);
    scGrp.appendChild(scHead);

    const scMax = opts.scaleMax || 2.8;
    if (ui.uniformScale) {
      const baseRef = trObj.scale.slice();
      const avg = (baseRef[0] + baseRef[1] + baseRef[2]) / 3 || 1;
      const ratios = [baseRef[0] / avg, baseRef[1] / avg, baseRef[2] / avg];
      scGrp.appendChild(buildSliderRow({
        label: 'Scala',
        value: avg,
        min: 0.05, max: scMax,
        onChange: (v) => {
          trObj.scale[0] = roundN(v * ratios[0], 4);
          trObj.scale[1] = roundN(v * ratios[1], 4);
          trObj.scale[2] = roundN(v * ratios[2], 4);
        }
      }));
    } else {
      ['X', 'Y', 'Z'].forEach((axis, idx) => {
        scGrp.appendChild(buildSliderRow({
          label: 'Scala ' + axis,
          value: trObj.scale[idx],
          min: 0.05, max: scMax,
          onChange: (v) => { trObj.scale[idx] = v; }
        }));
      });
    }
    container.appendChild(scGrp);

    // ROTAZIONE (in gradi)
    const rotGrp = document.createElement('div');
    rotGrp.className = 'cal-group';
    const rotHead = document.createElement('div');
    rotHead.className = 'cal-group-title';
    rotHead.innerHTML = '<span>Rotazione (°)</span>';
    const rotZero = document.createElement('button');
    rotZero.type = 'button';
    rotZero.className = 'cal-mini-btn';
    rotZero.textContent = '0°';
    rotZero.onclick = () => {
      trObj.rot = [0, 0, 0];
      applyLiveAndSave();
      renderPanelContent();
    };
    rotHead.appendChild(rotZero);
    rotGrp.appendChild(rotHead);

    ['X', 'Y', 'Z'].forEach((axis, idx) => {
      rotGrp.appendChild(buildSliderRow({
        label: 'Rot ' + axis + '°',
        value: trObj.rot[idx] * RAD2DEG,
        min: -180, max: 180,
        step: ui.fineStep ? 0.5 : 1,
        dec: ui.fineStep ? 1 : 0,
        onChange: (deg) => { trObj.rot[idx] = roundN(deg * DEG2RAD, 4); }
      }));
    });
    container.appendChild(rotGrp);
  }

  // --- Render Dinamico del Corpo del Pannello ---
  function renderPanelContent() {
    if (!panelEl) return;
    const body = document.getElementById('calBody');
    if (!body) return;
    const prevScroll = body.scrollTop;
    body.innerHTML = '';

    // 1. Selettore rapido Herobot + scorciatoia Garage
    const heroBar = document.createElement('div');
    heroBar.className = 'cal-row';
    const heroSeg = document.createElement('div');
    heroSeg.className = 'cal-seg';
    HERO_IDS.forEach(h => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-seg-btn' + (ui.activeHeroKey === h.heroKey ? ' active-amber' : '');
      b.textContent = h.label;
      b.onclick = () => selectHero(h.charId);
      heroSeg.appendChild(b);
    });
    heroBar.appendChild(heroSeg);
    body.appendChild(heroBar);

    // 2. Barra Posa + Helpers 3D + Camera
    const poseGrp = document.createElement('div');
    poseGrp.className = 'cal-group';

    const poseSeg = document.createElement('div');
    poseSeg.className = 'cal-seg';
    [
      { id: 'neutral', lbl: '🧍 Ferma' },
      { id: 'idle', lbl: '✨ Idle' },
      { id: 'aim', lbl: '🔫 Mira' },
      { id: 'run', lbl: '🏃 Corsa' }
    ].forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-seg-btn' + (ui.pose === p.id ? ' active' : '');
      b.textContent = p.lbl;
      b.onclick = () => {
        ui.pose = p.id;
        window.__calibraPose = p.id;
        renderPanelContent();
      };
      poseSeg.appendChild(b);
    });
    poseGrp.appendChild(poseSeg);

    const helperRow = document.createElement('div');
    helperRow.className = 'cal-row';
    const addToggleChip = (label, isOn, onClick, warnCls) => {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'cal-chip' + (isOn ? (warnCls ? ' on-warn' : ' on') : '');
      c.textContent = label;
      c.onclick = onClick;
      helperRow.appendChild(c);
    };
    addToggleChip('📍 Giunti', ui.showJoints, () => {
      ui.showJoints = !ui.showJoints;
      syncJointHelpers(typeof previewHeroAnim !== 'undefined' ? previewHeroAnim : null);
      renderPanelContent();
    });
    addToggleChip('⊞ Piano Y=0', ui.showFloorGrid, () => {
      ui.showFloorGrid = !ui.showFloorGrid;
      syncFloorGrid();
      renderPanelContent();
    });
    addToggleChip('🔥 Lampo', ui.forceMuzzle, () => {
      ui.forceMuzzle = !ui.forceMuzzle;
      window.__calibraForceMuzzle = ui.forceMuzzle;
      renderPanelContent();
    }, true);
    addToggleChip(ui.fineStep ? '🔍 Fine (0.002)' : '🔍 Passo 0.01', ui.fineStep, () => {
      ui.fineStep = !ui.fineStep;
      renderPanelContent();
    });
    if (typeof currentView !== 'undefined' && currentView !== 'garage' && typeof switchView === 'function') {
      addToggleChip('🛠️ Apri Garage', false, () => switchView('garage'));
    }
    poseGrp.appendChild(helperRow);

    const camRow = document.createElement('div');
    camRow.className = 'cal-row';
    [
      ['Fronte', 'front'], ['Lato DX', 'right'], ['Lato SX', 'left'],
      ['Retro', 'back'], ['Zoom +', 'zin'], ['Zoom −', 'zout']
    ].forEach(([lbl, id]) => {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'cal-chip';
      c.textContent = lbl;
      c.onclick = () => setCamPreset(id);
      camRow.appendChild(c);
    });
    poseGrp.appendChild(camRow);
    body.appendChild(poseGrp);

    // 3. Tab Principali: CORPO vs MOD
    const tabSeg = document.createElement('div');
    tabSeg.className = 'cal-seg';
    [
      { id: 'body', lbl: '🤖 CORPO & GIUNTI (' + HERO_LABEL[ui.activeHeroKey] + ')' },
      { id: 'mod', lbl: '🔧 MOD (.GLB)' }
    ].forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-seg-btn' + (ui.mainTab === t.id ? ' active-purple' : '');
      b.textContent = t.lbl;
      b.onclick = () => {
        ui.mainTab = t.id;
        if (t.id === 'mod') {
          syncModScopeFromData();
          applyAutoMountPreviewMod();
        }
        renderPanelContent();
      };
      tabSeg.appendChild(b);
    });
    body.appendChild(tabSeg);

    // 4. Contenuto Tab Attiva
    if (ui.mainTab === 'body') {
      renderBodyTab(body);
    } else {
      renderModTab(body);
    }

    body.scrollTop = prevScroll;
  }

  function renderBodyTab(body) {
    const hCfg = getHeroCalib(ui.activeHeroKey);
    const hasTail = !!(typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots[ui.activeCharId] && MODEL_REGISTRY.herobots[ui.activeCharId].tail);

    const sel = document.createElement('select');
    sel.className = 'cal-select';
    const groups = {};
    BODY_PARTS.forEach(p => {
      if (p.optional && !hasTail) return;
      if (!groups[p.group]) {
        groups[p.group] = document.createElement('optgroup');
        groups[p.group].label = p.group;
        sel.appendChild(groups[p.group]);
      }
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      if (p.id === ui.bodyTarget) opt.selected = true;
      groups[p.group].appendChild(opt);
    });
    sel.onchange = () => {
      ui.bodyTarget = sel.value;
      renderPanelContent();
    };
    body.appendChild(sel);

    if (typeof previewHeroAnim !== 'undefined' && previewHeroAnim && !previewHeroAnim.isGlbHero) {
      const warn = document.createElement('div');
      warn.className = 'cal-note';
      warn.style.borderLeftColor = '#f59e0b';
      warn.textContent = '⏳ I file .glb del corpo di ' + HERO_LABEL[ui.activeHeroKey] + ' stanno ancora caricando (o uno manca in assets/).';
      body.appendChild(warn);
    }

    const spec = BODY_PARTS.find(p => p.id === ui.bodyTarget) || BODY_PARTS[0];
    if (spec.kind === 'part') {
      if (!hCfg[spec.key]) hCfg[spec.key] = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
      buildTransformControls(body, hCfg[spec.key], {
        symX: !!spec.symX,
        posMin: -2.0, posMax: 2.0, scaleMax: 3.0
      });
    } else if (spec.kind === 'joint') {
      if (!hCfg.joints) hCfg.joints = {};
      if (!hCfg.joints[spec.key]) hCfg.joints[spec.key] = [0, 0, 0];
      const vec = hCfg.joints[spec.key];
      const grp = document.createElement('div');
      grp.className = 'cal-group';
      grp.innerHTML = `<div class="cal-group-title"><span>${spec.label}</span></div>`;
      ['X', 'Y', 'Z'].forEach((axis, idx) => {
        grp.appendChild(buildSliderRow({
          label: 'Pos ' + axis,
          value: vec[idx],
          min: idx === 0 && spec.symX ? 0 : -2.0,
          max: 2.6,
          onChange: (v) => { vec[idx] = v; }
        }));
      });
      body.appendChild(grp);
      const note = document.createElement('div');
      note.className = 'cal-note';
      note.textContent = '💡 Attiva "📍 Giunti" in alto per vedere il pallino colorato esatto dove ruota o si aggancia questo giunto.';
      body.appendChild(note);
    } else if (spec.kind === 'general') {
      const g1 = document.createElement('div');
      g1.className = 'cal-group';
      g1.innerHTML = '<div class="cal-group-title"><span>Altezza Suolo & Scala Herobot</span></div>';
      g1.appendChild(buildSliderRow({
        label: 'Suolo Y', title: 'Altezza da terra con gambe equipaggiate',
        value: hCfg.bodyY, min: -0.5, max: 1.8,
        onChange: (v) => { hCfg.bodyY = v; }
      }));
      g1.appendChild(buildSliderRow({
        label: 'No Gambe', title: 'Altezza da terra senza MOD gambe',
        value: hCfg.bodyYNoLegs, min: 0.0, max: 2.0,
        onChange: (v) => { hCfg.bodyYNoLegs = v; }
      }));
      g1.appendChild(buildSliderRow({
        label: 'Scala Hero', title: 'Moltiplicatore scala complessiva personaggio',
        value: hCfg.rootScale, min: 0.4, max: 1.8,
        onChange: (v) => { hCfg.rootScale = v; }
      }));
      g1.appendChild(buildSliderRow({
        label: 'Targhetta', title: 'Altezza targhetta nome sopra la testa in Lobby',
        value: hCfg.nameplateY, min: 0.4, max: 2.6,
        onChange: (v) => { hCfg.nameplateY = v; }
      }));
      body.appendChild(g1);

      if (!hCfg.modScales) hCfg.modScales = { arm: 1, legXZ: 1, legY: 1, core: 1 };
      const g2 = document.createElement('div');
      g2.className = 'cal-group';
      g2.innerHTML = `<div class="cal-group-title"><span>Moltiplicatori MOD su ${HERO_LABEL[ui.activeHeroKey]}</span></div>`;
      g2.appendChild(buildSliderRow({
        label: 'MOD Bracc.', value: hCfg.modScales.arm, min: 0.4, max: 1.8,
        onChange: (v) => { hCfg.modScales.arm = v; }
      }));
      g2.appendChild(buildSliderRow({
        label: 'Gambe XZ', value: hCfg.modScales.legXZ, min: 0.4, max: 1.8,
        onChange: (v) => { hCfg.modScales.legXZ = v; }
      }));
      g2.appendChild(buildSliderRow({
        label: 'Gambe Y', value: hCfg.modScales.legY, min: 0.4, max: 1.8,
        onChange: (v) => { hCfg.modScales.legY = v; }
      }));
      g2.appendChild(buildSliderRow({
        label: 'MOD Core', value: hCfg.modScales.core, min: 0.4, max: 2.0,
        onChange: (v) => { hCfg.modScales.core = v; }
      }));
      body.appendChild(g2);
    }
  }

  function renderModTab(body) {
    // 1. Categoria MOD
    const catSeg = document.createElement('div');
    catSeg.className = 'cal-seg';
    [
      { id: 'arms', lbl: '🔫 Braccia' },
      { id: 'legs', lbl: '👟 Gambe' },
      { id: 'cores', lbl: '🛡️ Nucleo' }
    ].forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-seg-btn' + (ui.modCat === c.id ? ' active' : '');
      b.textContent = c.lbl;
      b.onclick = () => {
        ui.modCat = c.id;
        const list = getModListForCat(c.id);
        if (!list.includes(ui.modId)) ui.modId = list[0] || '';
        syncModScopeFromData();
        applyAutoMountPreviewMod();
        renderPanelContent();
      };
      catSeg.appendChild(b);
    });
    body.appendChild(catSeg);

    // 2. Dropdown scelta MOD
    const modList = getModListForCat(ui.modCat);
    if (!modList.includes(ui.modId) && modList.length) ui.modId = modList[0];

    const sel = document.createElement('select');
    sel.className = 'cal-select';
    modList.forEach(mId => {
      const loaded = isModGlbLoaded(ui.modCat, mId);
      const opt = document.createElement('option');
      opt.value = mId;
      opt.textContent = (loaded ? '🟢 ' : '⚪ ') + getModDisplayName(mId) + ' (' + mId + ')' + (loaded ? '' : ' [procedurale]');
      if (mId === ui.modId) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = () => {
      ui.modId = sel.value;
      syncModScopeFromData();
      applyAutoMountPreviewMod();
      renderPanelContent();
    };
    body.appendChild(sel);

    // 3. Auto-monta in anteprima + Ripristina loadout reale
    const mountRow = document.createElement('div');
    mountRow.className = 'cal-row';
    mountRow.style.justifyContent = 'space-between';
    const chkWrap = document.createElement('label');
    chkWrap.className = 'cal-check';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = ui.autoMountMod;
    chk.onchange = () => {
      ui.autoMountMod = chk.checked;
      if (ui.autoMountMod) applyAutoMountPreviewMod();
      renderPanelContent();
    };
    chkWrap.append(chk, document.createTextNode('⚡ Auto-monta in anteprima'));
    mountRow.appendChild(chkWrap);

    if (window.__calibraPreviewLoadout) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'cal-mini-btn';
      clearBtn.textContent = '↺ Loadout reale';
      clearBtn.onclick = clearPreviewLoadout;
      mountRow.appendChild(clearBtn);
    }
    body.appendChild(mountRow);

    if (!isModGlbLoaded(ui.modCat, ui.modId)) {
      const note = document.createElement('div');
      note.className = 'cal-note';
      note.style.borderLeftColor = '#f59e0b';
      note.textContent = 'ℹ️ Questa MOD al momento non ha un file .glb attivo in MODEL_REGISTRY (usa modello procedurale). Appena aggiungerai il .glb in js/data.js potrai calibrarla live da qui.';
      body.appendChild(note);
    }

    // 4. Scope Globale vs Override solo su Herobot corrente
    const info = getModCalibInfo(ui.activeHeroKey, ui.modCat, ui.modId);
    const scopeGrp = document.createElement('div');
    scopeGrp.className = 'cal-group';
    const scopeSeg = document.createElement('div');
    scopeSeg.className = 'cal-seg';
    [
      { id: 'global', lbl: '🌐 Globale (tutti)' },
      { id: 'hero', lbl: '🎯 Solo ' + HERO_LABEL[ui.activeHeroKey] + (info.isOverride ? ' ✓' : '') }
    ].forEach(s => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cal-seg-btn' + (ui.modScope === s.id ? (s.id === 'hero' ? ' active-amber' : ' active') : '');
      b.textContent = s.lbl;
      b.onclick = () => {
        ui.modScope = s.id;
        if (s.id === 'hero') getOrCreateCurrentModCfg();
        applyLiveAndSave();
        renderPanelContent();
      };
      scopeSeg.appendChild(b);
    });
    scopeGrp.appendChild(scopeSeg);
    if (info.isOverride) {
      const ovRow = document.createElement('div');
      ovRow.className = 'cal-row';
      ovRow.style.justifyContent = 'space-between';
      ovRow.innerHTML = `<span style="color:#fde047;font-size:9.5px;font-weight:800;">Override attivo su ${HERO_LABEL[ui.activeHeroKey]}</span>`;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'cal-mini-btn cal-danger';
      delBtn.textContent = '✕ Usa Globale';
      delBtn.onclick = removeCurrentModHeroOverride;
      ovRow.appendChild(delBtn);
      scopeGrp.appendChild(ovRow);
    }
    body.appendChild(scopeGrp);

    // 5. Controlli Transform della MOD
    const mCfg = getOrCreateCurrentModCfg();
    buildTransformControls(body, mCfg, { posMin: -1.8, posMax: 1.8, scaleMax: 2.5 });

    // 6. Controlli Specifici per tipo MOD
    if (ui.modCat === 'arms') {
      mCfg.muzzle = normCalibVec3(mCfg.muzzle, [0, 0.12, 0.85]);
      const mzGrp = document.createElement('div');
      mzGrp.className = 'cal-group';
      mzGrp.innerHTML = '<div class="cal-group-title"><span>🔥 Bocca di Fuoco (Muzzle)</span></div>';
      ['X', 'Y', 'Z'].forEach((axis, idx) => {
        mzGrp.appendChild(buildSliderRow({
          label: 'Muzz ' + axis,
          value: mCfg.muzzle[idx],
          min: -1.5, max: 2.5,
          onChange: (v) => { mCfg.muzzle[idx] = v; }
        }));
      });
      mzGrp.appendChild(buildSliderRow({
        label: 'Lampo',
        value: typeof mCfg.flashScale === 'number' ? mCfg.flashScale : 0.92,
        min: 0.2, max: 2.2,
        onChange: (v) => { mCfg.flashScale = v; }
      }));
      const mirWrap = document.createElement('label');
      mirWrap.className = 'cal-check';
      const mirChk = document.createElement('input');
      mirChk.type = 'checkbox';
      mirChk.checked = !!mCfg.mirrorR;
      mirChk.onchange = () => { mCfg.mirrorR = mirChk.checked; applyLiveAndSave(); };
      mirWrap.append(mirChk, document.createTextNode('⇄ Specchia su Braccio DX (mirrorR)'));
      mzGrp.appendChild(mirWrap);
      body.appendChild(mzGrp);
    } else if (ui.modCat === 'legs') {
      const lGrp = document.createElement('div');
      lGrp.className = 'cal-group';
      const mirWrap = document.createElement('label');
      mirWrap.className = 'cal-check';
      const mirChk = document.createElement('input');
      mirChk.type = 'checkbox';
      mirChk.checked = !!mCfg.mirrorR;
      mirChk.onchange = () => { mCfg.mirrorR = mirChk.checked; applyLiveAndSave(); };
      mirWrap.append(mirChk, document.createTextNode('⇄ Specchia su Gamba DX (mirrorR)'));
      lGrp.appendChild(mirWrap);
      body.appendChild(lGrp);
    } else if (ui.modCat === 'cores') {
      const cGrp = document.createElement('div');
      cGrp.className = 'cal-group';
      cGrp.innerHTML = '<div class="cal-group-title"><span>Aggancio Nucleo</span></div>';
      const sockSeg = document.createElement('div');
      sockSeg.className = 'cal-seg';
      [
        { id: 'front', lbl: 'Petto (socket_core)' },
        { id: 'back', lbl: 'Schiena (socket_back)' }
      ].forEach(sk => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cal-seg-btn' + ((mCfg.socket || 'front') === sk.id ? ' active' : '');
        b.textContent = sk.lbl;
        b.onclick = () => {
          mCfg.socket = sk.id;
          applyLiveAndSave();
          renderPanelContent();
        };
        sockSeg.appendChild(b);
      });
      cGrp.appendChild(sockSeg);
      body.appendChild(cGrp);
    }
  }

  // --- Costruzione DOM Pannello + Drag su Desktop ---
  function mountPanel() {
    injectStyles();

    pillEl = document.createElement('button');
    pillEl.id = 'calibraPill';
    pillEl.type = 'button';
    pillEl.textContent = '🎯 CALIBRA 3D';
    pillEl.onclick = () => {
      ui.minimized = false;
      panelEl.style.display = 'flex';
      pillEl.style.display = 'none';
    };
    document.body.appendChild(pillEl);

    panelEl = document.createElement('div');
    panelEl.id = 'calibraPanel';
    panelEl.innerHTML = `
      <div class="cal-header" id="calDragHead">
        <div class="cal-title">
          <span>🎯 CALIBRA 3D</span>
          <span id="calStatusBadge" class="cal-status">pronto</span>
        </div>
        <div class="cal-head-btns">
          <button type="button" class="cal-mini-btn" id="calDockBtn" title="Sposta Sinistra / Destra">⇄</button>
          <button type="button" class="cal-mini-btn" id="calMinBtn" title="Riduci a icona">—</button>
        </div>
      </div>
      <div id="calBody" class="cal-body app-scrollable"></div>
      <div class="cal-footer">
        <button type="button" class="cal-btn cal-btn-warn" id="calResetPart">↺ Reset pezzo</button>
        <button type="button" class="cal-btn cal-btn-err" id="calResetAll">🗑️ Reset tutto</button>
        <button type="button" class="cal-btn cal-btn-pri" id="calCopyBtn">📋 Copia config</button>
        <button type="button" class="cal-btn cal-btn-ok" id="calDownBtn">💾 Scarica .js</button>
        <button type="button" class="cal-btn" id="calImportBtn" style="grid-column: span 2;">📥 Importa config (JSON / .js)</button>
      </div>
    `;
    document.body.appendChild(panelEl);

    // Impedisce ai tocchi/rotella sul pannello di ruotare/zoomare il canvas 3D sotto
    ['pointerdown', 'wheel', 'touchstart'].forEach(evt => {
      panelEl.addEventListener(evt, e => e.stopPropagation(), { passive: true });
    });

    document.getElementById('calDockBtn').onclick = () => {
      ui.dockRight = !ui.dockRight;
      panelEl.style.left = '';
      panelEl.style.top = '';
      panelEl.style.bottom = '8px';
      panelEl.classList.toggle('dock-right', ui.dockRight);
    };
    document.getElementById('calMinBtn').onclick = () => {
      ui.minimized = true;
      panelEl.style.display = 'none';
      pillEl.style.display = 'flex';
    };
    document.getElementById('calResetPart').onclick = resetCurrentTarget;
    document.getElementById('calResetAll').onclick = resetAllDrafts;
    document.getElementById('calCopyBtn').onclick = copyConfigToClipboard;
    document.getElementById('calDownBtn').onclick = downloadConfigFile;
    document.getElementById('calImportBtn').onclick = () => openTextModal('Importa configurazione', '', true);

    // Drag libero trascinando l'intestazione
    const head = document.getElementById('calDragHead');
    let drag = null;
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const r = panelEl.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      panelEl.classList.remove('dock-right');
      panelEl.style.bottom = 'auto';
      panelEl.style.right = 'auto';
      panelEl.style.left = r.left + 'px';
      panelEl.style.top = r.top + 'px';
      try { head.setPointerCapture(e.pointerId); } catch (_) {}
    });
    head.addEventListener('pointermove', e => {
      if (!drag) return;
      const maxX = Math.max(0, window.innerWidth - panelEl.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - 48);
      const nx = Math.max(0, Math.min(maxX, e.clientX - drag.dx));
      const ny = Math.max(0, Math.min(maxY, e.clientY - drag.dy));
      panelEl.style.left = nx + 'px';
      panelEl.style.top = ny + 'px';
    });
    const endDrag = () => { drag = null; };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', endDrag);

    // Hook chiamato da engine3d.js ogni volta che l'Herobot di anteprima viene ricostruito
    window.onCalibraHeroRebuilt = (anim, activeChar, activeLoadout) => {
      ui.activeCharId = activeChar || (typeof state !== 'undefined' ? state.selectedChar : 'brawler');
      ui.activeHeroKey = charIdToHeroKey(ui.activeCharId);
      syncJointHelpers(anim);
      syncFloorGrid();
      renderPanelContent();
    };

    // Sincronizzazione iniziale
    if (typeof state !== 'undefined' && state.selectedChar) {
      ui.activeCharId = state.selectedChar;
      ui.activeHeroKey = charIdToHeroKey(state.selectedChar);
    }
    syncModScopeFromData();
    syncFloorGrid();
    if (typeof previewHeroAnim !== 'undefined' && previewHeroAnim) {
      syncJointHelpers(previewHeroAnim);
    }
    renderPanelContent();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mountPanel, 80));
  } else {
    setTimeout(mountPanel, 80);
  }
})();
