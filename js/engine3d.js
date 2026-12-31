// =========================================================================
// 4. MOTORE 3D HD CONDIVISO (THREE.JS + TEXTURE PROCEDURALI + POMELLI)
// =========================================================================
const VIEW_W = 480, VIEW_H = 800, CAM_ZOOM = 0.82;
let arenaHudW = VIEW_W, arenaHudH = VIEW_H, arenaHudScale = 1;
let battleMobileScaleFactor = 1;
const WORLD_SCALE = 0.04; // 25 px logici = 1.0 unità 3D

function toWorldX(px) { return (px - ARENA_W / 2) * WORLD_SCALE; }
function toWorldZ(py) { return (py - ARENA_H / 2) * WORLD_SCALE; }
function angle2dToYaw3d(ang2d) { return Math.PI / 2 - ang2d; }

let sharedRenderer = null;
let previewScene = null, previewCamera = null, previewHeroAnim = null, previewPedestal = null;
let previewCamYaw = 0.22, previewCamPitch = 0.18, previewCamDist = 7.0;
let previewLoopId = null, previewLastTime = 0;

let arenaScene = null, arenaCamera = null;
let arenaFloorMat = null;
let arenaBush3dGroups = [];
let arenaLockReticle = null, arenaLockOuter = null;
let arenaAimPreviewGroup = null;
const arenaAimSlots = { leftArm: null, rightArm: null, stolenArm: null };
let arenaCtf3d = null;
let arenaEscort3d = null;
let arenaDynamicGroup = null;
let arenaKeyLight = null;
let arenaHemiLight = null;
let arenaRimLight = null;
let arenaEnvGroup = null;
let arenaHazardsGroup = null;
let arenaDestructiblesGroup = null;
let arenaDestructible3dList = [];
let arenaAcidTextures = [];
let arenaFactoryAnim = { conveyors: [], robotArms: [], beacons: [], fans: [] };
let arenaExternalFloorTex = null;
let arenaWall3dTiles = [];
let arenaWallsGroup = null;
let arenaBushesGroup = null;
let arenaPropsGlbState = { crate: false, bush: false };
let glbArenaPropsTimer = null;
const _propDummy = typeof THREE !== 'undefined' ? new THREE.Object3D() : null;
const ARENA_GLB_NORM_CACHE = new Map();
const arenaStadiumPulse = { timer: 0, maxTimer: 0.9, color: null };
let _stadiumBaseBeamCol = null;
let _stadiumWhiteCol = null;
const PROJ_MAT_CACHE = new Map();
const PROJ_GLOW_MAT_CACHE = new Map();
const TRAIL_MAT_CACHE = new Map();

const PROC_TEX = {};
const PROC_BUMP = {};
const TOON_MAT_CACHE = new Map();
const BASIC_MAT_CACHE = new Map();
let TOON_GRADIENT = null;
let OUTLINE_MAT = null;
let SHARED_GEO = {};
let studioEnvMap = null;

// --- Sistema Caricamento & Cache Modelli .GLB Esterni (Three.js r128 GLTFLoader) ---
const GLB_CACHE = new Map();
const GLB_INFLIGHT = new Set();
const GLB_FAILED = new Set();
let glbPreloadStarted = false;
let glbLoaderUnavailable = false;
let glbRebuildTimer = null;

function createStudioEnvMap(renderer) {
  if (!renderer || typeof THREE === 'undefined' || !THREE.PMREMGenerator) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x52647e);

    const tmpGeos = [];
    const tmpMats = [];
    const addPanel = (w, h, colorHex, pos, lookAtZero = true) => {
      const g = new THREE.PlaneGeometry(w, h);
      const m = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (lookAtZero) mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      tmpGeos.push(g);
      tmpMats.push(m);
    };

    // Softbox studio lighting so PBR metallic GLB surfaces look bright and crisp
    addPanel(16, 16, 0xffffff, [0, 10, 0]);         // Overhead softbox
    addPanel(12, 10, 0xfff6e8, [7, 6, 8]);          // Warm key panel
    addPanel(12, 10, 0xd8f0ff, [-8, 4, 6]);         // Cool front fill
    addPanel(14, 10, 0x7dd3fc, [-6, 6, -9]);        // Cyan rim
    addPanel(10, 8,  0xfde68a, [8, 4, -8]);         // Warm back rim
    addPanel(20, 20, 0x3b4a62, [0, -9, 0]);         // Ground bounce

    const rt = pmrem.fromScene(envScene, 0.04);
    tmpGeos.forEach(g => g.dispose());
    tmpMats.forEach(m => m.dispose());
    pmrem.dispose();
    return rt.texture;
  } catch (err) {
    console.warn('Studio envMap fallback:', err);
    return null;
  }
}

function collectRegisteredGlbUrls() {
  const urls = new Set();
  if (typeof MODEL_REGISTRY === 'undefined' || !MODEL_REGISTRY) return [];
  const walk = (node) => {
    if (!node) return;
    if (typeof node === 'string' && /\.glb(\?|$)/i.test(node)) {
      urls.add(node);
    } else if (typeof node === 'object') {
      Object.values(node).forEach(walk);
    }
  };
  walk(MODEL_REGISTRY);
  return Array.from(urls);
}

function getRequiredGlbUrlsForHero(charId, loadout) {
  const urls = [];
  if (typeof MODEL_REGISTRY === 'undefined' || !MODEL_REGISTRY) return urls;
  const heroKey = (MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots[charId]) ? charId : 'brawler';
  const hMap = MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots[heroKey];
  if (hMap && typeof hMap === 'object') {
    if (typeof hMap.unified === 'string' && /\.glb(\?|$)/i.test(hMap.unified)) {
      urls.push(hMap.unified);
    } else {
      ['head', 'torso', 'arm', 'thigh', 'tail'].forEach(part => {
        if (typeof hMap[part] === 'string' && /\.glb(\?|$)/i.test(hMap[part])) {
          urls.push(hMap[part]);
        }
      });
    }
  }
  if (loadout) {
    ['leftArm', 'rightArm'].forEach(slot => {
      const id = loadout[slot];
      const u = id && MODEL_REGISTRY.arms && MODEL_REGISTRY.arms[id];
      if (typeof u === 'string' && /\.glb(\?|$)/i.test(u)) urls.push(u);
    });
    const legUrl = loadout.legs && MODEL_REGISTRY.legs && MODEL_REGISTRY.legs[loadout.legs];
    if (typeof legUrl === 'string' && /\.glb(\?|$)/i.test(legUrl)) urls.push(legUrl);
    const coreUrl = loadout.core && MODEL_REGISTRY.cores && MODEL_REGISTRY.cores[loadout.core];
    if (typeof coreUrl === 'string' && /\.glb(\?|$)/i.test(coreUrl)) urls.push(coreUrl);
  }
  return Array.from(new Set(urls));
}

function isHeroGlbPending(charId, loadout) {
  if (glbLoaderUnavailable) return false;
  const req = getRequiredGlbUrlsForHero(charId, loadout);
  if (!req.length) return false;
  return req.some(url => !GLB_CACHE.has(url) && !GLB_FAILED.has(url));
}

function schedulePreviewGlbRefresh() {
  clearTimeout(glbRebuildTimer);
  glbRebuildTimer = setTimeout(() => {
    if (currentView === 'lobby' || currentView === 'garage') {
      const wasEmpty = !previewHeroAnim;
      rebuildPreviewHero3D({ skipPop: !wasEmpty });
    }
  }, 40);
}

function scheduleArenaPropsGlbRefresh() {
  clearTimeout(glbArenaPropsTimer);
  glbArenaPropsTimer = setTimeout(() => {
    if (typeof ensureArenaPropsGlb3D === 'function') ensureArenaPropsGlb3D();
  }, 60);
}

// --- Sistema Calibrazione Universale Modelli .GLB ---
const IS_CALIBRA_MODE = typeof location !== 'undefined' && /[?&]calibra=1(&|$)/.test(location.search);
const CALIBRA_STORAGE_KEY = 'herobot_calibra_v1';

const DEFAULT_GLB_CALIBRATION = {
  herobots: {
    base: {
      bodyY: 0.62, bodyYNoLegs: 0.92, rootScale: 1, nameplateY: 1.54,
      torso: { pos: [0, 0.56, 0], rot: [0, 0, 0], scale: [1.24, 1.24, 1.24] },
      head: { pos: [0.06, -0.02, 0.05], rot: [0, 0, 0], scale: [1.66, 1.66, 1.66] },
      arm: { pos: [0.145, -0.7, -0.01], rot: [0, 0, 0], scale: [0.82, 0.82, 0.82] },
      thigh: { pos: [0, -0.59, 0], rot: [0, 0, 0], scale: [0.62, 0.62, 0.62] },
      tail: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      joints: {
        head: [0, 1.76, -0.02], shoulder: [0.51, 1.62, -0.02], armSocket: [0.145, -0.56, -0.04],
        hip: [0.23, 0.69, 0.01], legSocket: [0, -0.51, 0],
        coreSocket: [0, 1.33, 0.33], backSocket: [0, 1.38, -0.34], tail: [0, 0.72, -0.22]
      },
      modScales: { arm: 1, legXZ: 1, legY: 1, core: 1 }
    },
    speedster: {
      bodyY: 0.62, bodyYNoLegs: 0.92, rootScale: 1, nameplateY: 1.46,
      torso: { pos: [0.015, 0.56, 0], rot: [0, 0, 0], scale: [1.22, 1.22, 1.22] },
      head: { pos: [0, -0.08, 0.06], rot: [0, 0, 0], scale: [1.25, 1.25, 1.25] },
      arm: { pos: [0.11, -0.68, -0.01], rot: [0, 0, 0], scale: [0.8, 0.8, 0.8] },
      thigh: { pos: [0, -0.59, 0], rot: [0, 0, 0], scale: [0.61, 0.61, 0.61] },
      tail: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      joints: {
        head: [0, 1.8, -0.01], shoulder: [0.48, 1.6, -0.01], armSocket: [0.11, -0.55, -0.02],
        hip: [0.23, 0.69, 0.01], legSocket: [0, -0.51, 0],
        coreSocket: [0, 1.44, 0.35], backSocket: [0, 1.44, -0.31], tail: [0, 0.72, -0.22]
      },
      modScales: { arm: 0.9, legXZ: 0.92, legY: 1, core: 0.88 }
    },
    tank: {
      bodyY: 0.62, bodyYNoLegs: 0.92, rootScale: 1, nameplateY: 1.04,
      torso: { pos: [0, 0.58, 0], rot: [0, 0, 0], scale: [1.44, 1.44, 1.44] },
      head: { pos: [0, -0.06, 0.02], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9] },
      arm: { pos: [0.14, -0.84, -0.01], rot: [0, 0, 0], scale: [1.02, 1.02, 1.02] },
      thigh: { pos: [0, -0.6, 0], rot: [0, 0, 0], scale: [0.68, 0.68, 0.68] },
      tail: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      joints: {
        head: [0, 1.88, 0.01], shoulder: [0.56, 1.58, -0.01], armSocket: [0.2, -0.73, -0.01],
        hip: [0.27, 0.69, 0.01], legSocket: [0, -0.51, 0],
        coreSocket: [0, 1.37, 0.34], backSocket: [0, 1.42, -0.32], tail: [0, 0.72, -0.22]
      },
      modScales: { arm: 1.15, legXZ: 1.1, legY: 1, core: 1.18 }
    },
    kat: {
      bodyY: 0.62, bodyYNoLegs: 0.92, rootScale: 1, nameplateY: 1.46,
      torso: { pos: [0, 0.56, 0], rot: [0, 0, 0], scale: [1.24, 1.24, 1.24] },
      head: { pos: [0, -0.08, 0.06], rot: [0, 0, 0], scale: [1.2, 1.2, 1.2] },
      arm: { pos: [0.11, -0.68, -0.01], rot: [0, 0, 0], scale: [0.8, 0.8, 0.8] },
      thigh: { pos: [0, -0.59, 0], rot: [0, 0, 0], scale: [0.61, 0.61, 0.61] },
      tail: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      joints: {
        head: [0, 1.8, -0.01], shoulder: [0.48, 1.6, -0.01], armSocket: [0.11, -0.55, -0.02],
        hip: [0.23, 0.69, 0.01], legSocket: [0, -0.51, 0],
        coreSocket: [0, 1.44, 0.35], backSocket: [0, 1.44, -0.31], tail: [0, 0.72, -0.22]
      },
      modScales: { arm: 0.92, legXZ: 0.92, legY: 1, core: 0.90 }
    }
  },
  arms: {
    blaster: { pos: [0, -0.15, 0.5], rot: [0, 0, 0], scale: [0.97, 0.97, 0.97], muzzle: [0, 0.24, 1.11], flashScale: 0.88, mirrorR: false },
    minigun: { pos: [0, -0.39, 0.54], rot: [0, 0, 0], scale: [1.13, 1.13, 1.13], muzzle: [0, 0.05, 1.28], flashScale: 1.05, mirrorR: false },
    pulse_rifle: { pos: [0, -0.5, 0.66], rot: [0, 0, 0], scale: [1.08, 1.08, 1.08], muzzle: [0, 0.05, 1.23], flashScale: 0.95, mirrorR: false },
    triple: { pos: [0, -0.19, 0.7], rot: [0, 0, 0], scale: [1.12, 1.12, 1.12], muzzle: [0, 0, 1.15], flashScale: 1.05, mirrorR: false },
    bomber: { pos: [0, -0.21, 0.54], rot: [0, 0, 0], scale: [1.12, 1.12, 1.12], muzzle: [0, 0.02, 1.14], flashScale: 1.05, mirrorR: false },
    charged_fist: { pos: [0, -0.21, 0.54], rot: [0, 0, 0], scale: [1.1, 1.1, 1.1], muzzle: [0, 0, 1.12], flashScale: 1.15, mirrorR: false },
    feral_claw: { pos: [0, -0.19, 0.54], rot: [0, 0, 0], scale: [1.05, 1.05, 1.05], muzzle: [0, 0.12, 1.05], flashScale: 0.95, mirrorR: false },
    whiplash: { pos: [0, -0.15, 0.54], rot: [0, 0, 0], scale: [1.08, 1.08, 1.08], muzzle: [0, 0.11, 1.08], flashScale: 0.95, mirrorR: false },
    cannon: { pos: [0, -0.22, 0.36], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], muzzle: [0, 0.12, 0.85], flashScale: 0.92, mirrorR: false }
  },
  legs: {
    dash: { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], mirrorR: false },
    feline_paws: { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], mirrorR: false },
    turbo: { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.86, 0.78, 0.86], mirrorR: false },
    harvesting_boots: { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], mirrorR: false },
    longdash: { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], mirrorR: false }
  },
  cores: {
    shield: { pos: [0, -0.16, -0.07], rot: [0, 0, 0], scale: [0.34, 0.34, 0.34], socket: 'front' },
    stealth: { pos: [0, -0.16, -0.09], rot: [0, 0, 0], scale: [0.34, 0.34, 0.34], socket: 'front' },
    repair_core: { pos: [0, -0.16, -0.07], rot: [0, 0, 0], scale: [0.4, 0.4, 0.4], socket: 'front' },
    agility_plus: { pos: [0, -0.16, -0.09], rot: [0, 0, 0], scale: [0.34, 0.34, 0.34], socket: 'front' },
    jetwings: { pos: [0, -0.16, -0.07], rot: [0, 0, 0], scale: [0.34, 0.34, 0.34], socket: 'back' }
  },
  heroOverrides: {
    base: { arms: {}, legs: {}, cores: {} },
    speedster: { arms: {}, legs: {}, cores: {} },
    tank: { arms: {}, legs: {}, cores: {} },
    kat: { arms: {}, legs: {}, cores: {} }
  }
};

function deepCloneCalib(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function mergeCalibObj(target, src) {
  if (!src || typeof src !== 'object') return target;
  for (const k of Object.keys(src)) {
    const val = src[k];
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      target[k] = val.slice();
    } else if (typeof val === 'object') {
      if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) target[k] = {};
      mergeCalibObj(target[k], val);
    } else {
      target[k] = val;
    }
  }
  return target;
}

function normCalibVec3(v, defVal) {
  if (Array.isArray(v) && v.length >= 3) {
    return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  }
  if (typeof v === 'number' && !isNaN(v)) return [v, v, v];
  return defVal ? defVal.slice() : [0, 0, 0];
}

function getBaseGlbCalibration() {
  const base = deepCloneCalib(DEFAULT_GLB_CALIBRATION);
  if (typeof window !== 'undefined' && window.GLB_CALIBRATION) {
    mergeCalibObj(base, window.GLB_CALIBRATION);
  }
  return base;
}

function getActiveGlbCalibration() {
  if (window.__activeGlbCalibration) return window.__activeGlbCalibration;
  const cal = getBaseGlbCalibration();
  if (IS_CALIBRA_MODE) {
    try {
      const raw = localStorage.getItem(CALIBRA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') mergeCalibObj(cal, parsed);
      }
    } catch (e) {
      console.warn('Errore lettura bozza calibrazione:', e);
    }
  }
  window.__activeGlbCalibration = cal;
  return cal;
}

function getFallbackModCalib(category) {
  if (category === 'arms') return { pos: [0, -0.22, 0.36], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], muzzle: [0, 0.12, 0.85], flashScale: 0.92, mirrorR: false };
  if (category === 'legs') return { pos: [0, -0.73, 0.01], rot: [0, 0, 0], scale: [0.9, 0.9, 0.9], mirrorR: false };
  return { pos: [0, -0.16, -0.07], rot: [0, 0, 0], scale: [0.34, 0.34, 0.34], socket: 'front' };
}

function getHeroCalib(heroKey) {
  const cal = getActiveGlbCalibration();
  if (!cal.herobots) cal.herobots = {};
  if (!cal.herobots[heroKey]) {
    cal.herobots[heroKey] = deepCloneCalib(DEFAULT_GLB_CALIBRATION.herobots[heroKey] || DEFAULT_GLB_CALIBRATION.herobots.base);
  }
  return cal.herobots[heroKey];
}

function getModCalibInfo(heroKey, category, modId) {
  const cal = getActiveGlbCalibration();
  if (!cal[category]) cal[category] = {};
  if (!cal[category][modId]) cal[category][modId] = getFallbackModCalib(category);
  const ov = cal.heroOverrides && cal.heroOverrides[heroKey] && cal.heroOverrides[heroKey][category] && cal.heroOverrides[heroKey][category][modId];
  if (ov) return { cfg: ov, isOverride: true };
  return { cfg: cal[category][modId], isOverride: false };
}

function getModCalib(heroKey, category, modId) {
  return getModCalibInfo(heroKey, category, modId).cfg;
}

function applyGlbCalibrationToAnim(anim) {
  if (!anim || !anim._cal) return;
  const calRef = anim._cal;
  const heroKey = calRef.heroKey;
  const hCfg = getHeroCalib(heroKey);

  // Altezze generali, scala radice e targhetta
  anim.baseYWithLegs = typeof hCfg.bodyY === 'number' ? hCfg.bodyY : 0.62;
  anim.baseYNoLegs = typeof hCfg.bodyYNoLegs === 'number' ? hCfg.bodyYNoLegs : 0.92;
  anim.bodyGroup.position.y = anim.hasLegs ? anim.baseYWithLegs : anim.baseYNoLegs;
  const rootMult = typeof hCfg.rootScale === 'number' ? hCfg.rootScale : 1.0;
  anim.root.scale.setScalar((calRef.baseScale3d || 1.0) * rootMult);
  if (anim.nameplateAnchor && anim.isGlbHero && !anim.isUnifiedGlbHero && typeof hCfg.nameplateY === 'number') {
    anim.nameplateAnchor.position.y = hCfg.nameplateY;
  }

  // Corpo & Giunti del personaggio .GLB (solo formato classico a 4 file separati; i modelli unici usano giunti e socket di Blender)
  if (anim.isGlbHero && !anim.isUnifiedGlbHero) {
    const j = hCfg.joints || {};
    const setMeshTr = (mesh, tr, mirrorX) => {
      if (!mesh || !tr) return;
      const p = normCalibVec3(tr.pos, [0, 0, 0]);
      const r = normCalibVec3(tr.rot, [0, 0, 0]);
      const s = normCalibVec3(tr.scale, [1, 1, 1]);
      if (mirrorX === -1) {
        mesh.position.set(-p[0], p[1], p[2]);
        mesh.rotation.set(r[0], r[1], r[2]);
        mesh.scale.set(s[0], s[1], s[2]);
      } else if (mirrorX === 1) {
        mesh.position.set(p[0], p[1], p[2]);
        mesh.rotation.set(r[0], -r[1], -r[2]);
        mesh.scale.set(-s[0], s[1], s[2]);
      } else if (mirrorX === 'symL') {
        mesh.position.set(-p[0], p[1], p[2]);
        mesh.rotation.set(r[0], r[1], r[2]);
        mesh.scale.set(s[0], s[1], s[2]);
      } else if (mirrorX === 'symR') {
        mesh.position.set(p[0], p[1], p[2]);
        mesh.rotation.set(r[0], -r[1], -r[2]);
        mesh.scale.set(s[0], s[1], s[2]);
      } else {
        mesh.position.set(p[0], p[1], p[2]);
        mesh.rotation.set(r[0], r[1], r[2]);
        mesh.scale.set(s[0], s[1], s[2]);
      }
    };

    setMeshTr(calRef.torsoMesh, hCfg.torso, 0);
    if (j.coreSocket) anim.sockets.socket_core.position.set(j.coreSocket[0], j.coreSocket[1], j.coreSocket[2]);
    if (j.backSocket) anim.sockets.socket_back.position.set(j.backSocket[0], j.backSocket[1], j.backSocket[2]);

    if (j.head) anim.headGroup.position.set(j.head[0], j.head[1], j.head[2]);
    setMeshTr(calRef.headMesh, hCfg.head, 0);

    if (j.shoulder) {
      anim.shoulderL.position.set(-j.shoulder[0], j.shoulder[1], j.shoulder[2]);
      anim.shoulderR.position.set( j.shoulder[0], j.shoulder[1], j.shoulder[2]);
    }
    setMeshTr(calRef.armMeshL, hCfg.arm, -1);
    setMeshTr(calRef.armMeshR, hCfg.arm, 1);
    if (j.armSocket) {
      anim.sockets.socket_arm_L.position.set(-j.armSocket[0], j.armSocket[1], j.armSocket[2]);
      anim.sockets.socket_arm_R.position.set( j.armSocket[0], j.armSocket[1], j.armSocket[2]);
    }

    if (j.hip) {
      anim.hipL.position.set(-j.hip[0], j.hip[1], j.hip[2]);
      anim.hipR.position.set( j.hip[0], j.hip[1], j.hip[2]);
    }
    setMeshTr(calRef.thighMeshL, hCfg.thigh, 'symL');
    setMeshTr(calRef.thighMeshR, hCfg.thigh, 'symR');
    if (j.legSocket) {
      anim.sockets.socket_leg_L.position.set(-j.legSocket[0], j.legSocket[1], j.legSocket[2]);
      anim.sockets.socket_leg_R.position.set( j.legSocket[0], j.legSocket[1], j.legSocket[2]);
    }

    if (calRef.tailGroup && j.tail) {
      calRef.tailGroup.position.set(j.tail[0], j.tail[1], j.tail[2]);
    }
    if (calRef.tailMesh) setMeshTr(calRef.tailMesh, hCfg.tail, 0);
  }

  // MOD Braccia .GLB
  const mSc = hCfg.modScales || { arm: 1, legXZ: 1, legY: 1, core: 1 };
  const hScale = typeof mSc.arm === 'number' ? mSc.arm : 1;
  [calRef.armModL, calRef.armModR].forEach(entry => {
    if (!entry || !entry.mesh) return;
    const mCfg = getModCalib(heroKey, 'arms', entry.modId);
    const p = normCalibVec3(mCfg.pos, [0, -0.22, 0.36]);
    const r = normCalibVec3(mCfg.rot, [0, 0, 0]);
    const s = normCalibVec3(mCfg.scale, [0.9, 0.9, 0.9]);
    const mz = normCalibVec3(mCfg.muzzle, [0, 0.12, 0.85]);
    const mirror = entry.side > 0 && !!mCfg.mirrorR;
    entry.mesh.position.set((mirror ? -p[0] : p[0]) * hScale, p[1] * hScale, p[2] * hScale);
    entry.mesh.rotation.set(r[0], mirror ? -r[1] : r[1], mirror ? -r[2] : r[2]);
    entry.mesh.scale.set((mirror ? -s[0] : s[0]) * hScale, s[1] * hScale, s[2] * hScale);
    if (entry.muzzle) {
      entry.muzzle.position.set((mirror ? -mz[0] : mz[0]) * hScale, mz[1] * hScale, mz[2] * hScale);
      const fs = typeof mCfg.flashScale === 'number' ? mCfg.flashScale : 0.92;
      entry.muzzle.scale.set(fs, fs, 1);
    }
  });

  // MOD Gambe .GLB
  const xzScale = typeof mSc.legXZ === 'number' ? mSc.legXZ : 1;
  const yScale = typeof mSc.legY === 'number' ? mSc.legY : 1;
  [calRef.legModL, calRef.legModR].forEach(entry => {
    if (!entry || !entry.mesh) return;
    const mCfg = getModCalib(heroKey, 'legs', entry.modId);
    const p = normCalibVec3(mCfg.pos, [0, -0.73, 0.01]);
    const r = normCalibVec3(mCfg.rot, [0, 0, 0]);
    const s = normCalibVec3(mCfg.scale, [0.9, 0.9, 0.9]);
    const mirror = entry.side > 0 && !!mCfg.mirrorR;
    entry.mesh.position.set(mirror ? -p[0] : p[0], p[1], p[2]);
    entry.mesh.rotation.set(r[0], mirror ? -r[1] : r[1], mirror ? -r[2] : r[2]);
    entry.mesh.scale.set((mirror ? -s[0] : s[0]) * xzScale, s[1] * yScale, s[2] * xzScale);
  });

  // MOD Nucleo .GLB
  if (calRef.coreMod && calRef.coreMod.mesh) {
    const entry = calRef.coreMod;
    const mCfg = getModCalib(heroKey, 'cores', entry.modId);
    const cScale = typeof mSc.core === 'number' ? mSc.core : 1;
    const targetSock = mCfg.socket === 'back' ? entry.backSock : entry.frontSock;
    if (targetSock && entry.mesh.parent !== targetSock) {
      targetSock.add(entry.mesh);
    }
    const p = normCalibVec3(mCfg.pos, [0, -0.16, -0.07]);
    const r = normCalibVec3(mCfg.rot, [0, 0, 0]);
    const s = normCalibVec3(mCfg.scale, [0.34, 0.34, 0.34]);
    const uCoreOff = (anim.isUnifiedGlbHero && mCfg.socket !== 'back')
      ? (heroKey === 'base' ? [0, 0.02, 0.078] : ((heroKey === 'speedster' || heroKey === 'kat') ? [0, 0.02, 0.062] : [0, -0.095, 0.04]))
      : [0, 0, 0];
    entry.mesh.position.set(p[0] * cScale + uCoreOff[0], p[1] * cScale + uCoreOff[1], p[2] * cScale + uCoreOff[2]);
    entry.mesh.rotation.set(r[0], r[1], r[2]);
    entry.mesh.scale.set(s[0] * cScale, s[1] * cScale, s[2] * cScale);
  }
}

function buildGlbHeroParts(heroKey, glbMap, upperBody, lowerBody, anim, sockets) {
  anim._cal.torsoMesh = addGlbPart(upperBody, glbMap.torso, {});
  upperBody.add(sockets.socket_core);
  upperBody.add(sockets.socket_back);

  if (glbMap.tail && GLB_CACHE.has(glbMap.tail)) {
    const tailGroup = new THREE.Group();
    const tailMesh = addGlbPart(tailGroup, glbMap.tail, {});
    lowerBody.add(tailGroup);
    anim.tailSegments.push(tailGroup);
    anim._cal.tailGroup = tailGroup;
    anim._cal.tailMesh = tailMesh;
  }

  anim._cal.headMesh = addGlbPart(anim.headGroup, glbMap.head, {});

  [-1, 1].forEach(side => {
    const sh = side < 0 ? anim.shoulderL : anim.shoulderR;
    const m = addGlbPart(sh, glbMap.arm, {});
    if (side < 0) anim._cal.armMeshL = m; else anim._cal.armMeshR = m;
    const sock = side < 0 ? sockets.socket_arm_L : sockets.socket_arm_R;
    sh.add(sock);
  });

  [-1, 1].forEach(side => {
    const hip = side < 0 ? anim.hipL : anim.hipR;
    const m = addGlbPart(hip, glbMap.thigh, {});
    if (side < 0) anim._cal.thighMeshL = m; else anim._cal.thighMeshR = m;
    const sock = side < 0 ? sockets.socket_leg_L : sockets.socket_leg_R;
    hip.add(sock);
  });
}

// --- Montaggio Herobot da Unico File .GLB preparato su Blender (6 pezzi + 6 socket MOD) ---
function buildUnifiedGlbHero(heroKey, unifiedUrl, upperBody, lowerBody, anim, sockets) {
  const cached = GLB_CACHE.get(unifiedUrl);
  if (!cached) return false;

  const clone = cached.clone(true);
  clone.updateMatrixWorld(true);

  const findNode = (targetName) => {
    let exact = null;
    let ciMatch = null;
    const low = targetName.toLowerCase();
    clone.traverse(o => {
      if (!o || !o.name) return;
      if (o.name === targetName) exact = o;
      else if (!ciMatch && o.name.toLowerCase() === low) ciMatch = o;
    });
    return exact || ciMatch;
  };

  const partNodes = {
    torso: findNode('torso'),
    head: findNode('head'),
    arm_L: findNode('arm_L'),
    arm_R: findNode('arm_R'),
    thigh_L: findNode('thigh_L'),
    thigh_R: findNode('thigh_R'),
    tail: findNode('tail')
  };
  const sockNodes = {
    socket_arm_L: findNode('socket_arm_L'),
    socket_arm_R: findNode('socket_arm_R'),
    socket_leg_L: findNode('socket_leg_L'),
    socket_leg_R: findNode('socket_leg_R'),
    socket_core: findNode('socket_core'),
    socket_back: findNode('socket_back')
  };

  // Auto-rilevamento orientamento (-Z -> +Z): se il petto (socket_core) è dietro la schiena (socket_back), ruota di 180° su Y
  if (sockNodes.socket_core && sockNodes.socket_back) {
    const scTmp = new THREE.Vector3();
    const sbTmp = new THREE.Vector3();
    sockNodes.socket_core.getWorldPosition(scTmp);
    sockNodes.socket_back.getWorldPosition(sbTmp);
    if (scTmp.z < sbTmp.z) {
      clone.rotation.y += Math.PI;
      clone.updateMatrixWorld(true);
    }
  }

  const getWorldTRS = (node) => {
    if (!node) return null;
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    node.matrixWorld.decompose(pos, quat, scale);
    return { pos, quat, scale };
  };

  // Salva tutte le trasformazioni mondo e il bounding box PRIMA di smontare la gerarchia
  const bbox = new THREE.Box3().setFromObject(clone);
  const partTRS = {};
  Object.keys(partNodes).forEach(k => { partTRS[k] = getWorldTRS(partNodes[k]); });
  const sockTRS = {};
  Object.keys(sockNodes).forEach(k => { sockTRS[k] = getWorldTRS(sockNodes[k]); });

  const hCfg = getHeroCalib(heroKey);

  // Scala uniforme automatica: allinea l'altezza dal ginocchio alla testa a quella standard di gioco (Tank leggermente più compatto prima del root scale3d 1.08)
  const kneeYRaw = (sockTRS.socket_leg_L && sockTRS.socket_leg_R)
    ? (sockTRS.socket_leg_L.pos.y + sockTRS.socket_leg_R.pos.y) * 0.5
    : bbox.min.y;
  const rawBodySpan = Math.max(0.1, bbox.max.y - kneeYRaw);
  const defaultSpan = heroKey === 'tank' ? 2.70 : 2.92;
  const targetSpan = (typeof hCfg.unifiedHeight === 'number' && hCfg.unifiedHeight > 0) ? hCfg.unifiedHeight : defaultSpan;
  const S = (typeof hCfg.unifiedScale === 'number' && hCfg.unifiedScale > 0) ? hCfg.unifiedScale : (targetSpan / rawBodySpan);

  // Centratura automatica X/Z rispetto ai giunti di spalle/anche e torso
  let cxSum = 0, cxCnt = 0;
  if (partTRS.arm_L && partTRS.arm_R) { cxSum += (partTRS.arm_L.pos.x + partTRS.arm_R.pos.x) * 0.5; cxCnt++; }
  if (partTRS.thigh_L && partTRS.thigh_R) { cxSum += (partTRS.thigh_L.pos.x + partTRS.thigh_R.pos.x) * 0.5; cxCnt++; }
  const cx = cxCnt > 0 ? (cxSum / cxCnt) : (partTRS.torso ? partTRS.torso.pos.x : (bbox.min.x + bbox.max.x) * 0.5);
  const cz = partTRS.torso ? partTRS.torso.pos.z : (bbox.min.z + bbox.max.z) * 0.5;
  // Con bodyGroup.y = 0.62, kneeTargetY = 0.18 porta i pomelli ginocchia a Y = 0.80 (perfetto per le MOD stivali)
  const kneeTargetY = 0.18;

  const toBodyPos = (v) => new THREE.Vector3(
    (v.x - cx) * S,
    (v.y - kneeYRaw) * S + kneeTargetY,
    (v.z - cz) * S
  );

  // Scollega i nodi socket_* di Blender dai mesh prima di scalare e spostare i 6 pezzi
  Object.values(sockNodes).forEach(sn => {
    if (sn && sn.parent) sn.parent.remove(sn);
  });

  const attachPartTo = (node, trs, parentGroup, localPos) => {
    if (!node || !trs || !parentGroup) return null;
    if (node.parent) node.parent.remove(node);
    node.position.set(localPos ? localPos.x : 0, localPos ? localPos.y : 0, localPos ? localPos.z : 0);
    node.quaternion.copy(trs.quat);
    node.scale.set(trs.scale.x * S, trs.scale.y * S, trs.scale.z * S);
    node.traverse(o => {
      if (o.isMesh) {
        o.userData.isBodyPart = true;
        o.userData.isGlbMesh = true;
      }
    });
    parentGroup.add(node);
    return node;
  };

  // Pivot del busto esattamente all'altezza delle anche: così inclinazioni, torsioni e respiro non staccano mai il bacino dalle cosce
  const hipLPos = partTRS.thigh_L ? toBodyPos(partTRS.thigh_L.pos) : null;
  const hipRPos = partTRS.thigh_R ? toBodyPos(partTRS.thigh_R.pos) : null;
  const hipPivotY = (hipLPos && hipRPos)
    ? (hipLPos.y + hipRPos.y) * 0.5
    : (partTRS.torso ? toBodyPos(partTRS.torso.pos).y : 0.70);
  anim.upperBodyBaseY = hipPivotY;
  upperBody.position.y = hipPivotY;
  const toUpperPos = (v) => {
    const p = toBodyPos(v);
    p.y -= hipPivotY;
    return p;
  };

  // 1. Torso + socket Nucleo & Schiena (usa le posizioni mondo anche se annidati fra loro)
  if (partNodes.torso && partTRS.torso) {
    anim._cal.torsoMesh = attachPartTo(partNodes.torso, partTRS.torso, upperBody, toUpperPos(partTRS.torso.pos));
  }
  upperBody.add(sockets.socket_core);
  if (sockTRS.socket_core) sockets.socket_core.position.copy(toUpperPos(sockTRS.socket_core.pos));
  upperBody.add(sockets.socket_back);
  if (sockTRS.socket_back) sockets.socket_back.position.copy(toUpperPos(sockTRS.socket_back.pos));

  // 2. Testa (ruota attorno al perno sul collo)
  if (partNodes.head && partTRS.head) {
    anim.headGroup.position.copy(toUpperPos(partTRS.head.pos));
    anim._cal.headMesh = attachPartTo(partNodes.head, partTRS.head, anim.headGroup, null);
    anim.unifiedNameplateY = (bbox.max.y - partTRS.head.pos.y) * S + 0.16;
  }

  // 3. Braccia superiori SX / DX + socket polsi (non scalati, così le MOD restano a scala 1:1)
  if (partNodes.arm_L && partTRS.arm_L) {
    anim.shoulderL.position.copy(toUpperPos(partTRS.arm_L.pos));
    anim._cal.armMeshL = attachPartTo(partNodes.arm_L, partTRS.arm_L, anim.shoulderL, null);
    anim.shoulderL.add(sockets.socket_arm_L);
    if (sockTRS.socket_arm_L) {
      sockets.socket_arm_L.position.copy(sockTRS.socket_arm_L.pos).sub(partTRS.arm_L.pos).multiplyScalar(S);
    }
  }
  if (partNodes.arm_R && partTRS.arm_R) {
    anim.shoulderR.position.copy(toUpperPos(partTRS.arm_R.pos));
    anim._cal.armMeshR = attachPartTo(partNodes.arm_R, partTRS.arm_R, anim.shoulderR, null);
    anim.shoulderR.add(sockets.socket_arm_R);
    if (sockTRS.socket_arm_R) {
      sockets.socket_arm_R.position.copy(sockTRS.socket_arm_R.pos).sub(partTRS.arm_R.pos).multiplyScalar(S);
    }
  }

  // 4. Cosce SX / DX + socket ginocchia (non scalati)
  if (partNodes.thigh_L && partTRS.thigh_L) {
    anim.hipL.position.copy(hipLPos);
    anim._cal.thighMeshL = attachPartTo(partNodes.thigh_L, partTRS.thigh_L, anim.hipL, null);
    anim.hipL.add(sockets.socket_leg_L);
    if (sockTRS.socket_leg_L) {
      sockets.socket_leg_L.position.copy(sockTRS.socket_leg_L.pos).sub(partTRS.thigh_L.pos).multiplyScalar(S);
    }
  }
  if (partNodes.thigh_R && partTRS.thigh_R) {
    anim.hipR.position.copy(hipRPos);
    anim._cal.thighMeshR = attachPartTo(partNodes.thigh_R, partTRS.thigh_R, anim.hipR, null);
    anim.hipR.add(sockets.socket_leg_R);
    if (sockTRS.socket_leg_R) {
      sockets.socket_leg_R.position.copy(sockTRS.socket_leg_R.pos).sub(partTRS.thigh_R.pos).multiplyScalar(S);
    }
  }

  // 4b. Snodi meccanici interni nascosti nei tagli di collo, anche e spalle: invisibili a riposo, impediscono fessure trasparenti in Arena
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x1e2532, roughness: 0.72, metalness: 0.35 });
  const unitSphereGeo = getCachedGeo('unified_inner_joint_sph', () => new THREE.SphereGeometry(1, 10, 8));
  const unitCylGeo = getCachedGeo('unified_inner_hip_axle', () => new THREE.CylinderGeometry(1, 1, 1, 10));
  if (partNodes.head && partTRS.head) {
    const neckSph = new THREE.Mesh(unitSphereGeo, jointMat);
    neckSph.position.set(0, -0.02, 0);
    neckSph.scale.set(0.115, 0.125, 0.115);
    neckSph.userData.isBodyPart = true;
    anim.headGroup.add(neckSph);
  }
  if (hipLPos && hipRPos) {
    const hipSpan = Math.max(0.25, hipLPos.distanceTo(hipRPos));
    const hipR = hipSpan * 0.145;
    [anim.hipL, anim.hipR].forEach(hip => {
      const sph = new THREE.Mesh(unitSphereGeo, jointMat);
      sph.scale.setScalar(hipR);
      sph.userData.isBodyPart = true;
      hip.add(sph);
    });
    const axle = new THREE.Mesh(unitCylGeo, jointMat);
    const axleR = hipSpan * 0.088;
    axle.position.copy(hipLPos).add(hipRPos).multiplyScalar(0.5);
    axle.rotation.z = Math.PI / 2;
    axle.scale.set(axleR, hipSpan * 0.92, axleR);
    axle.userData.isBodyPart = true;
    lowerBody.add(axle);
  }
  if (partTRS.arm_L && partTRS.arm_R) {
    const shSpan = Math.max(0.4, toBodyPos(partTRS.arm_L.pos).distanceTo(toBodyPos(partTRS.arm_R.pos)));
    const shR = shSpan * 0.080;
    [anim.shoulderL, anim.shoulderR].forEach(sh => {
      const sph = new THREE.Mesh(unitSphereGeo, jointMat);
      sph.scale.setScalar(shR);
      sph.userData.isBodyPart = true;
      sh.add(sph);
    });
  }

  // 5. Coda opzionale (per futuri Speedster unificati)
  if (partNodes.tail && partTRS.tail) {
    const tailGroup = new THREE.Group();
    tailGroup.position.copy(toBodyPos(partTRS.tail.pos));
    const tailMesh = attachPartTo(partNodes.tail, partTRS.tail, tailGroup, null);
    lowerBody.add(tailGroup);
    anim.tailSegments.push(tailGroup);
    anim._cal.tailGroup = tailGroup;
    anim._cal.tailMesh = tailMesh;
  }

  anim.isUnifiedGlbHero = true;
  return true;
}

function preloadRegisteredModels(attempt = 0) {
  if (typeof THREE === 'undefined') return;
  if (typeof THREE.GLTFLoader !== 'function') {
    if (attempt < 12) {
      setTimeout(() => preloadRegisteredModels(attempt + 1), 250);
    } else {
      glbLoaderUnavailable = true;
      schedulePreviewGlbRefresh();
    }
    return;
  }
  if (glbPreloadStarted) return;
  const allUrls = collectRegisteredGlbUrls();
  if (!allUrls.length) return;
  glbPreloadStarted = true;

  // Scarica prima i .glb dell'Herobot attualmente visibile in Lobby/Garage
  let priorityUrls = [];
  try {
    const selChar = (typeof state !== 'undefined' && state && state.selectedChar) ? state.selectedChar : 'brawler';
    const selLoadout = typeof getCharLoadout === 'function' ? getCharLoadout(selChar) : null;
    priorityUrls = getRequiredGlbUrlsForHero(selChar, selLoadout);
  } catch (_) {}
  const prioritySet = new Set(priorityUrls);
  const orderedUrls = [...priorityUrls, ...allUrls.filter(u => !prioritySet.has(u))];

  const loader = new THREE.GLTFLoader();
  orderedUrls.forEach(url => {
    if (GLB_CACHE.has(url) || GLB_INFLIGHT.has(url)) return;
    GLB_INFLIGHT.add(url);
    const fetchUrl = IS_CALIBRA_MODE
      ? (url + (url.indexOf('?') >= 0 ? '&' : '?') + '_cb=' + Date.now())
      : url;
    loader.load(
      fetchUrl,
      (gltf) => {
        GLB_INFLIGHT.delete(url);
        const sceneRoot = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!sceneRoot) {
          GLB_FAILED.add(url);
          schedulePreviewGlbRefresh();
          return;
        }
        sceneRoot.traverse(o => {
          if (o.isMesh) {
            o.userData.isBodyPart = true;
            o.userData.isGlbMesh = true;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach(m => {
              if (!m) return;
              if (m.map) m.map.encoding = THREE.sRGBEncoding;
              if (m.emissiveMap) m.emissiveMap.encoding = THREE.sRGBEncoding;
              if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 1.2;
              m.needsUpdate = true;
            });
          }
        });
        GLB_CACHE.set(url, sceneRoot);
        const arenaReg = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.arena) || null;
        if (arenaReg && (url === arenaReg.crate || url === arenaReg.bush)) {
          scheduleArenaPropsGlbRefresh();
        } else {
          const activeChar = (IS_CALIBRA_MODE && window.__calibraPreviewChar)
            ? window.__calibraPreviewChar
            : (typeof state !== 'undefined' && state ? state.selectedChar : 'brawler');
          const baseLoadout = typeof getCharLoadout === 'function' ? getCharLoadout(activeChar) : null;
          const activeLoadout = (IS_CALIBRA_MODE && window.__calibraPreviewLoadout && baseLoadout)
            ? Object.assign({}, baseLoadout, window.__calibraPreviewLoadout)
            : baseLoadout;
          const req = getRequiredGlbUrlsForHero(activeChar, activeLoadout);
          if (!previewHeroAnim || req.includes(url)) {
            schedulePreviewGlbRefresh();
          }
        }
      },
      undefined,
      (err) => {
        GLB_INFLIGHT.delete(url);
        GLB_FAILED.add(url);
        console.warn('Errore caricamento GLB (uso fallback procedurale):', url, err);
        schedulePreviewGlbRefresh();
      }
    );
  });
}

function addGlbPart(parent, url, opts = {}) {
  const cached = GLB_CACHE.get(url);
  if (!cached || !parent) return null;
  const clone = cached.clone(true);
  if (opts.pos) clone.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) clone.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) {
    if (Array.isArray(opts.scale)) clone.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    else clone.scale.setScalar(opts.scale);
  }
  const isBody = opts.isBodyPart !== false;
  clone.traverse(o => {
    if (o.isMesh) {
      o.userData.isBodyPart = isBody;
      o.userData.isGlbMesh = true;
    }
  });
  parent.add(clone);
  return clone;
}

function makeCanvasTex(drawFn, repeatX = 1, repeatY = 1, width = 256, height = 256) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  drawFn(c.getContext('2d'), width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function cloneCanvasTex(baseTex, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(baseTex.image);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function makeBumpTex(drawFn, width = 256, height = 256) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, width, height);
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function init3DResources() {
  if (sharedRenderer || typeof THREE === 'undefined') return;

  sharedRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  sharedRenderer.outputEncoding = THREE.sRGBEncoding;
  sharedRenderer.shadowMap.enabled = true;
  sharedRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  arenaStadiumPulse.color = new THREE.Color(0x38e8ff);
  _stadiumBaseBeamCol = new THREE.Color(0x7dd3fc);
  _stadiumWhiteCol = new THREE.Color(0xffffff);
  sharedRenderer.domElement.style.width = '100%';
  sharedRenderer.domElement.style.height = '100%';
  sharedRenderer.domElement.style.display = 'block';

  // 4-band crisp cel-shading gradient (balanced for sRGB->Linear faithful colors)
  const gData = new Uint8Array([
    96, 102, 122, 255,
    172, 178, 192, 255,
    238, 240, 246, 255,
    255, 255, 255, 255
  ]);
  TOON_GRADIENT = new THREE.DataTexture(gData, 4, 1, THREE.RGBAFormat);
  TOON_GRADIENT.minFilter = THREE.NearestFilter;
  TOON_GRADIENT.magFilter = THREE.NearestFilter;
  TOON_GRADIENT.generateMipmaps = false;
  TOON_GRADIENT.needsUpdate = true;

  OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x10131c, side: THREE.BackSide });
  window.HIT_FLASH_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });

  SHARED_GEO = {
    projSphere: new THREE.SphereGeometry(1, 10, 10),
    projDart: new THREE.ConeGeometry(0.42, 2.2, 8),
    projBolt: new THREE.BoxGeometry(0.46, 0.32, 1.9),
    projCrescent: new THREE.TorusGeometry(0.85, 0.24, 6, 12, Math.PI * 0.85),
    projRing: new THREE.TorusGeometry(1.18, 0.14, 6, 16),
    partBox: new THREE.BoxGeometry(0.24, 0.24, 0.24),
    sparkStreak: new THREE.BoxGeometry(0.11, 0.11, 0.72),
    smokeSphere: new THREE.IcosahedronGeometry(0.55, 1),
    shardBox: new THREE.BoxGeometry(0.38, 0.26, 0.14),
    shadowDisc: new THREE.CircleGeometry(1, 14),
    ringUnit: new THREE.RingGeometry(0.82, 1.0, 28),
    fillDiscUnit: new THREE.CircleGeometry(1, 28),
    scorchPlane: new THREE.PlaneGeometry(2, 2),
    laserCyl: new THREE.CylinderGeometry(1, 1, 1, 8)
  };
  SHARED_GEO.projDart.rotateX(Math.PI / 2);
  SHARED_GEO.projCrescent.rotateX(Math.PI / 2);
  SHARED_GEO.projCrescent.rotateZ(-Math.PI * 0.425);

  // Procedural Color + Baked-AO + Bump Maps (256x256, cached once)
  PROC_TEX.metalPanel = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.14, '#f8fafc');
    g.addColorStop(0.78, '#e6ecf4');
    g.addColorStop(1, '#c8d2df');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Subtle baked AO around border
    ctx.strokeStyle = 'rgba(15,22,36,0.22)'; ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    // Specular top bevel glint
    ctx.fillStyle = 'rgba(255,255,255,0.52)'; ctx.fillRect(18, 16, w - 36, 18);
    // Recessed panel seams
    ctx.strokeStyle = 'rgba(16,22,34,0.34)'; ctx.lineWidth = 5;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.beginPath(); ctx.moveTo(16, h * 0.56); ctx.lineTo(w - 16, h * 0.56); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(16, h * 0.56 + 4); ctx.lineTo(w - 16, h * 0.56 + 4); ctx.stroke();
    // Corner bolts with shadow ring
    [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]].forEach(([x, y]) => {
      ctx.fillStyle = 'rgba(15,20,32,0.45)';
      ctx.beginPath(); ctx.arc(x, y + 2, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(220,230,242,0.75)';
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
    });
  });
  PROC_BUMP.metalPanel = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#929292'; ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.beginPath(); ctx.moveTo(14, h * 0.56); ctx.lineTo(w - 14, h * 0.56); ctx.stroke();
    [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]].forEach(([x, y]) => {
      ctx.fillStyle = '#303030'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
    });
  });

  PROC_TEX.tankIvory = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fff9eb');
    g.addColorStop(0.22, '#f5e9d0');
    g.addColorStop(0.76, '#e5d4b4');
    g.addColorStop(1, '#c7b38e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,254,248,0.62)'; ctx.fillRect(18, 16, w - 36, 26);
    // Armor plate grooves & contact shadow
    ctx.strokeStyle = 'rgba(42,35,28,0.52)'; ctx.lineWidth = 7;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(54,44,34,0.46)'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(14, h * 0.52); ctx.lineTo(w - 14, h * 0.52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.5, 14); ctx.lineTo(w * 0.5, h - 14); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,252,242,0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(14, h * 0.52 + 4); ctx.lineTo(w - 14, h * 0.52 + 4); ctx.stroke();
    // Slotted screws
    [[32, 32], [w - 32, 32], [32, h - 32], [w - 32, h - 32]].forEach(([x, y]) => {
      ctx.fillStyle = '#3c3631'; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8b8378'; ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1e1b18'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x - 4.5, y - 3); ctx.lineTo(x + 4.5, y + 3); ctx.stroke();
    });
  });
  PROC_BUMP.tankIvory = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = '#202020'; ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(12, h * 0.52); ctx.lineTo(w - 12, h * 0.52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.5, 12); ctx.lineTo(w * 0.5, h - 12); ctx.stroke();
    [[32, 32], [w - 32, 32], [32, h - 32], [w - 32, h - 32]].forEach(([x, y]) => {
      ctx.fillStyle = '#242424'; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dedede'; ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#181818'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 5, y - 3); ctx.lineTo(x + 5, y + 3); ctx.stroke();
    });
  });

  PROC_TEX.tankBronze = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ba937a');
    g.addColorStop(0.28, '#a07b64');
    g.addColorStop(0.74, '#876550');
    g.addColorStop(1, '#684c3b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Subtle metallic brushed horizontal streaks
    ctx.fillStyle = 'rgba(248,224,204,0.10)';
    for (let y = 10; y < h; y += 14) ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = 'rgba(255,232,212,0.28)'; ctx.fillRect(18, 16, w - 36, 22);
    ctx.strokeStyle = 'rgba(34,20,14,0.52)'; ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(34,20,14,0.38)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w * 0.5, 10); ctx.lineTo(w * 0.5, h - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, h * 0.58); ctx.lineTo(w - 10, h * 0.58); ctx.stroke();
  });
  PROC_BUMP.tankBronze = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#929292'; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#252525'; ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath(); ctx.moveTo(w * 0.5, 10); ctx.lineTo(w * 0.5, h - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, h * 0.58); ctx.lineTo(w - 10, h * 0.58); ctx.stroke();
  });

  PROC_TEX.tankSalopette = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7c8a9d');
    g.addColorStop(0.24, '#667385');
    g.addColorStop(0.75, '#525d6e');
    g.addColorStop(1, '#3b4454');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(218,232,250,0.22)'; ctx.fillRect(18, 14, w - 36, 26);
    // Armor bevels & inner frame shadow
    ctx.strokeStyle = '#181e29'; ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(18,24,34,0.58)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, h * 0.54); ctx.lineTo(w - 14, h * 0.54); ctx.stroke();
    ctx.strokeStyle = 'rgba(195,212,235,0.28)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(14, h * 0.54 + 4); ctx.lineTo(w - 14, h * 0.54 + 4); ctx.stroke();
    // Heavy recessed rivets
    [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(([x, y]) => {
      ctx.fillStyle = '#1d2430'; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8b99ac'; ctx.beginPath(); ctx.arc(x, y - 1, 4.5, 0, Math.PI * 2); ctx.fill();
    });
  });
  PROC_BUMP.tankSalopette = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#969696'; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#1d1d1d'; ctx.lineWidth = 9;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(12, h * 0.54); ctx.lineTo(w - 12, h * 0.54); ctx.stroke();
    [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(([x, y]) => {
      ctx.fillStyle = '#202020'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5e5e5'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    });
  });

  PROC_TEX.baseVest = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ec524b');
    g.addColorStop(0.28, '#d43832');
    g.addColorStop(0.78, '#b52925');
    g.addColorStop(1, '#8c1c19');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,212,202,0.24)'; ctx.fillRect(16, 14, w - 32, 26);
    ctx.strokeStyle = '#3d0e0e'; ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = 'rgba(55,12,12,0.50)'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(12, h * 0.62); ctx.lineTo(w - 12, h * 0.62); ctx.stroke();
    ctx.setLineDash([10, 7]);
    ctx.strokeStyle = 'rgba(255,226,216,0.34)'; ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.setLineDash([]);
  });
  PROC_BUMP.baseVest = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#8e8e8e'; ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#242424'; ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(12, h * 0.62); ctx.lineTo(w - 12, h * 0.62); ctx.stroke();
    ctx.setLineDash([10, 7]);
    ctx.strokeStyle = '#d4d4d4'; ctx.lineWidth = 3.5;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.setLineDash([]);
  });

  PROC_TEX.baseKhaki = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#e6c997');
    g.addColorStop(0.28, '#d1b07a');
    g.addColorStop(0.76, '#bc9962');
    g.addColorStop(1, '#997a49');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,248,224,0.30)'; ctx.fillRect(16, 14, w - 32, 26);
    ctx.strokeStyle = '#42311b'; ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = 'rgba(66,49,27,0.52)'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(10, h * 0.62); ctx.lineTo(w - 10, h * 0.62); ctx.stroke();
  });
  PROC_BUMP.baseKhaki = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#929292'; ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#262626'; ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(10, h * 0.62); ctx.lineTo(w - 10, h * 0.62); ctx.stroke();
  });

  PROC_TEX.speedsterHex = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#555a66');
    g.addColorStop(0.26, '#40444e');
    g.addColorStop(0.75, '#30333c');
    g.addColorStop(1, '#20222a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(14,16,22,0.68)'; ctx.lineWidth = 3.2;
    const r = 22;
    for (let y = 0; y < h + r; y += r * 1.5) {
      for (let x = 0; x < w + r; x += r * 1.73) {
        const ox = (Math.round(y / (r * 1.5)) % 2) * (r * 0.86);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + Math.PI / 6;
          const px = x + ox + Math.cos(a) * r * 0.9;
          const py = y + Math.sin(a) * r * 0.9;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
      }
    }
    // Subtle aerodynamic highlight rim
    ctx.strokeStyle = 'rgba(165,182,210,0.28)'; ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  });
  PROC_BUMP.speedsterHex = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#282828'; ctx.lineWidth = 3.8;
    const r = 22;
    for (let y = 0; y < h + r; y += r * 1.5) {
      for (let x = 0; x < w + r; x += r * 1.73) {
        const ox = (Math.round(y / (r * 1.5)) % 2) * (r * 0.86);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + Math.PI / 6;
          const px = x + ox + Math.cos(a) * r * 0.9;
          const py = y + Math.sin(a) * r * 0.9;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
      }
    }
  });

  PROC_TEX.pomelloMetal = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9ba6b6');
    g.addColorStop(0.28, '#737d8e');
    g.addColorStop(0.72, '#4e5766');
    g.addColorStop(1, '#303744');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(240,248,255,0.34)';
    ctx.fillRect(0, h * 0.13, w, h * 0.12);
    ctx.strokeStyle = 'rgba(18,24,34,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
  });
  PROC_BUMP.pomelloMetal = makeBumpTex((ctx, w, h) => {
    ctx.fillStyle = '#8a8a8a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#282828'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
  });

  PROC_TEX.hazard = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1c2331';
    for (let i = -w; i < w * 2; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0);
      ctx.lineTo(i - 40, h); ctx.lineTo(i - 64, h);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#10131c'; ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });

  PROC_TEX.stadiumFloor = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#738294'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7e8da0'; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#3e4c5e'; ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = 'rgba(56,189,248,0.22)'; ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#2b3646';
    [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
  }, 12, 20);

  PROC_TEX.metalCrate = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#64748b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7c8ea3'; ctx.fillRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = '#141824'; ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(28, 28); ctx.lineTo(w - 28, h - 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 28, 28); ctx.lineTo(28, h - 28); ctx.stroke();
    ctx.fillStyle = '#38e8ff';
    [[18, 18], [w - 38, 18], [18, h - 38], [w - 38, h - 38]].forEach(([x, y]) => {
      ctx.fillRect(x, y, 20, 20);
    });
  });

  PROC_TEX.factoryFloor = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1e2736'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#253042'; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // Subtle industrial grate lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, 12); ctx.lineTo(w / 2, h - 12);
    ctx.moveTo(12, h / 2); ctx.lineTo(w - 12, h / 2);
    ctx.stroke();
    // Corner bolts
    ctx.fillStyle = '#0f172a';
    [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
  }, 12, 12);

  PROC_TEX.woodCrate = makeCanvasTex((ctx, w, h) => {
    // Stylized wooden planks
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c68b4b');
    g.addColorStop(0.5, '#a86f38');
    g.addColorStop(1, '#855326');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Horizontal plank seams
    ctx.strokeStyle = '#4a2b11'; ctx.lineWidth = 6;
    for (let y = 52; y < h - 20; y += 50) {
      ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(w - 16, y); ctx.stroke();
    }
    // Outer wooden frame + diagonal brace
    ctx.strokeStyle = '#5c3616'; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.moveTo(26, 26); ctx.lineTo(w - 26, h - 26); ctx.stroke();
    ctx.strokeStyle = '#b97d42'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(26, 26); ctx.lineTo(w - 26, h - 26); ctx.stroke();
    ctx.strokeStyle = '#6b3f1a'; ctx.lineWidth = 28;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#241408'; ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // Nails
    ctx.fillStyle = '#1f2937';
    [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22], [w / 2, 22], [w / 2, h - 22]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
    });
  });

  PROC_TEX.acidVat = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, w * 0.65);
    g.addColorStop(0, '#84ff2e');
    g.addColorStop(0.45, '#4ade22');
    g.addColorStop(0.82, '#1f9d24');
    g.addColorStop(1, '#115e1b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Toxic bubbles & swirls
    const bubbles = [[48, 56, 18], [190, 72, 22], [116, 142, 26], [204, 196, 16], [62, 202, 20], [148, 42, 12], [38, 134, 13]];
    bubbles.forEach(([bx, by, br]) => {
      ctx.fillStyle = 'rgba(217, 255, 130, 0.45)';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(236, 255, 186, 0.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, br * 0.72, -0.4, 1.4); ctx.stroke();
    });
  }, 2, 2);

  PROC_TEX.factoryWall = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a2333');
    g.addColorStop(0.55, '#243044');
    g.addColorStop(1, '#141c29');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Corrugated steel vertical ribs
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 8, h);
    }
    // Horizontal steel girders
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillRect(0, h * 0.52, w, 12);
    // Glowing industrial factory windows (upper row)
    for (let i = 0; i < 4; i++) {
      const wx = 26 + i * 124;
      const wy = 32;
      const ww = 88, wh = 82;
      ctx.fillStyle = '#090d16';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      wg.addColorStop(0, i % 2 === 0 ? '#1e3a5f' : '#1b4332');
      wg.addColorStop(1, i % 2 === 0 ? '#38bdf8' : '#4ade22');
      ctx.fillStyle = wg;
      ctx.fillRect(wx, wy, ww, wh);
      // Window mullions
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh / 2 - 2, ww, 4);
    }
    // Rust / weathering accents
    ctx.fillStyle = 'rgba(180, 83, 9, 0.22)';
    ctx.fillRect(40, h - 56, 72, 34);
    ctx.fillRect(310, h - 64, 96, 42);
  }, 1, 1, 512, 256);

  PROC_TEX.factorySign = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
    // Caution stripes on left and right edges
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(14, 14, 18, h - 28);
    ctx.fillRect(w - 32, 14, 18, h - 28);
    ctx.fillStyle = '#4ade22';
    ctx.font = '900 42px Nunito, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('HEROBOT FACTORY', w / 2, h * 0.42);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px Nunito, sans-serif';
    ctx.fillText('SETTORE 04 • ZONA SCORIE', w / 2, h * 0.78);
  }, 1, 1, 512, 128);

  PROC_TEX.conveyorBelt = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#334155';
    for (let y = 0; y < h; y += 32) {
      ctx.fillRect(10, y + 4, w - 20, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(14, y + 8, 12, 4);
      ctx.fillRect(w - 26, y + 8, 12, 4);
      ctx.fillStyle = '#334155';
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
  }, 1, 6, 128, 128);
  PROC_TEX.conveyorBelt.wrapS = THREE.ClampToEdgeWrapping;
  PROC_TEX.conveyorBelt.wrapT = THREE.RepeatWrapping;

  PROC_TEX.factoryRoof = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#263245');
    g.addColorStop(0.5, '#1b2434');
    g.addColorStop(1, '#101724');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 5;
    for (let x = 0; x <= w; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    // Caution stripe along front edge
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#0f172a';
    for (let x = -30; x < w + 30; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 20, 0); ctx.lineTo(x + 6, 26); ctx.lineTo(x - 14, 26); ctx.closePath(); ctx.fill();
    }
    // Industrial skylight grates
    for (let i = 0; i < 4; i++) {
      const sx = i * 128 + 20;
      ctx.fillStyle = '#0b1220'; ctx.fillRect(sx, 54, 88, 72);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 4; ctx.strokeRect(sx, 54, 88, 72);
      ctx.fillStyle = 'rgba(74, 222, 34, 0.18)'; ctx.fillRect(sx + 6, 60, 76, 60);
    }
  }, 1, 1, 512, 256);

  PROC_TEX.factoryNightSky = makeCanvasTex((ctx, w, h) => {
    const sg = ctx.createLinearGradient(0, 0, 0, h);
    sg.addColorStop(0, '#040812');
    sg.addColorStop(0.65, '#0b1426');
    sg.addColorStop(1, '#122238');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
    // Faint stars
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    [[24, 34, 2], [78, 22, 2.5], [140, 48, 2], [210, 28, 3], [52, 88, 2], [184, 76, 2], [235, 92, 2]].forEach(([x, y, r]) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
    // Distant factory skyline silhouettes
    ctx.fillStyle = '#070d18';
    ctx.fillRect(0, h - 64, w, 64);
    ctx.fillRect(24, h - 108, 38, 44);
    ctx.fillRect(36, h - 138, 10, 32);
    ctx.fillRect(118, h - 98, 56, 36);
    ctx.fillRect(156, h - 144, 12, 48);
    ctx.fillRect(204, h - 88, 42, 26);
  }, 6, 1, 256, 256);

  function makeRadial(inner, mid, outer) {
    return makeCanvasTex((ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, inner); g.addColorStop(0.45, mid); g.addColorStop(1, outer);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
  }
  PROC_TEX.glowCyan   = makeRadial('rgba(200,255,255,1)', 'rgba(56,232,255,0.45)', 'rgba(56,232,255,0)');
  PROC_TEX.glowGreen  = makeRadial('rgba(220,255,200,1)', 'rgba(132,204,22,0.45)', 'rgba(132,204,22,0)');
  PROC_TEX.glowOrange = makeRadial('rgba(255,250,200,1)', 'rgba(249,115,22,0.55)', 'rgba(249,115,22,0)');
  PROC_TEX.blobShadow = makeRadial('rgba(6,10,20,0.62)',  'rgba(6,10,20,0.28)',   'rgba(6,10,20,0)');
  PROC_TEX.glowPurple = makeRadial('rgba(245,220,255,1)', 'rgba(168,85,247,0.55)', 'rgba(168,85,247,0)');
  PROC_TEX.glowRed    = makeRadial('rgba(255,235,215,1)', 'rgba(239,68,68,0.55)',  'rgba(239,68,68,0)');
  PROC_TEX.glowPink   = makeRadial('rgba(255,230,248,1)', 'rgba(236,72,153,0.62)', 'rgba(236,72,153,0)');

  PROC_TEX.muzzleStar = makeCanvasTex((ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    const spikes = 7;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? w * 0.46 : w * 0.18;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.46);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#fef08a');
    g.addColorStop(0.85, '#fb923c');
    g.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = g;
    ctx.fill();
  }, 1, 1, 128, 128);

  PROC_TEX.crateShadow = makeCanvasTex((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.16, w / 2, h / 2, w * 0.5);
    g.addColorStop(0, 'rgba(6, 12, 24, 0.55)');
    g.addColorStop(0.68, 'rgba(6, 12, 24, 0.30)');
    g.addColorStop(1, 'rgba(6, 12, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, 1, 1, 128, 128);

  PROC_TEX.scorchMark = makeCanvasTex((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.48);
    g.addColorStop(0, 'rgba(8, 11, 18, 0.72)');
    g.addColorStop(0.5, 'rgba(15, 23, 42, 0.42)');
    g.addColorStop(0.82, 'rgba(30, 41, 59, 0.14)');
    g.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2); ctx.fill();
  }, 1, 1, 128, 128);

  // Texture procedurali Stadio 3D (stile Lobby: bordo blu/arancio/giallo, spalti con pubblico, LED, stendardi, fari e cielo)
  PROC_TEX.stadiumWall = makeCanvasTex((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#38a7f5');
    g.addColorStop(0.55, '#1d7fd4');
    g.addColorStop(1, '#12569e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Strisce diagonali arancio-rosso e giallo oro stile Lobby
    const drawSkewBand = (x0, bw, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x0, 22);
      ctx.lineTo(x0 + bw, 22);
      ctx.lineTo(x0 + bw - 34, h - 20);
      ctx.lineTo(x0 - 34, h - 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0b182e';
      ctx.lineWidth = 4;
      ctx.stroke();
    };
    drawSkewBand(56, 36, '#f6c338');
    drawSkewBand(112, 168, '#e45735');
    drawSkewBand(300, 26, '#f6c338');

    // Bordo superiore ciano chiaro e profili scuri cartoon
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = '#0b182e';
    ctx.fillRect(0, 20, w, 6);
    ctx.fillRect(0, h - 18, w, 18);
  }, 1, 1, 512, 128);

  PROC_TEX.stadiumCrowd = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1b2e4b';
    ctx.fillRect(0, 0, w, h);

    const rows = 4;
    const rowH = h / rows;
    const shirtColors = ['#e45735', '#38bdf8', '#facc15', '#2dd4bf', '#fb923c', '#818cf8', '#f43f5e', '#4ade80', '#e2e8f0'];
    const skinColors = ['#f6c8a8', '#e5a97c', '#c7875c', '#f8d9c0'];
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH;
      // Gradone spalti
      ctx.fillStyle = r % 2 === 0 ? '#243b5e' : '#1e3352';
      ctx.fillRect(0, y0, w, rowH);
      ctx.fillStyle = '#3f628a';
      ctx.fillRect(0, y0, w, 7);
      ctx.fillStyle = '#0d1a2e';
      ctx.fillRect(0, y0 + 7, w, 3);

      // Spettatori cartoon stilizzati (lasciando libere le scalette ai lati e al centro)
      for (let sx = 12; sx < w - 12; sx += 17) {
        if ((sx > 236 && sx < 276) || sx < 22 || sx > w - 22) continue;
        const jx = (rand() - 0.5) * 4;
        const jy = (rand() - 0.5) * 4;
        const px = sx + jx;
        const py = y0 + rowH * 0.68 + jy;
        const shirt = shirtColors[Math.floor(rand() * shirtColors.length)];
        const skin = skinColors[Math.floor(rand() * skinColors.length)];

        // Braccia alzate esultanti su circa 1 spettatore su 3
        if (rand() < 0.36) {
          ctx.strokeStyle = '#0d1a2e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px - 8, py - 11); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(px + 5, py); ctx.lineTo(px + 8, py - 11); ctx.stroke();
          ctx.strokeStyle = shirt; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px - 8, py - 11); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(px + 5, py); ctx.lineTo(px + 8, py - 11); ctx.stroke();
        }

        // Busto
        ctx.fillStyle = shirt;
        ctx.strokeStyle = '#0d1a2e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py + 7, 7.5, Math.PI, 0);
        ctx.lineTo(px + 7.5, py + 15);
        ctx.lineTo(px - 7.5, py + 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Testa
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(px, py - 3, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Capelli / cappellino
        ctx.fillStyle = rand() < 0.5 ? '#1e293b' : (rand() < 0.5 ? '#78350f' : shirt);
        ctx.beginPath();
        ctx.arc(px, py - 5, 5.0, Math.PI, 0);
        ctx.fill();
      }
    }

    // Scalette azzurre tra i settori (come nella Lobby)
    [0, 240, w - 20].forEach((ax, idx) => {
      const aw = idx === 1 ? 32 : 20;
      ctx.fillStyle = '#7398ba';
      ctx.fillRect(ax, 0, aw, h);
      ctx.strokeStyle = '#0d1a2e';
      ctx.lineWidth = 3;
      ctx.strokeRect(ax, 0, aw, h);
      ctx.fillStyle = '#486a8c';
      for (let sy = 8; sy < h; sy += 16) {
        ctx.fillRect(ax + 3, sy, aw - 6, 4);
      }
    });

    // Cartelli luminosi sollevati dal pubblico
    const drawSign = (x, y, sw, sh, bg, starCol) => {
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#0d1a2e';
      ctx.lineWidth = 3;
      ctx.fillRect(x, y, sw, sh);
      ctx.strokeRect(x, y, sw, sh);
      if (starCol) {
        ctx.fillStyle = starCol;
        ctx.beginPath();
        ctx.arc(x + sw / 2, y + sh / 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawSign(64, 52, 28, 22, '#facc15', '#fffbeb');
    drawSign(172, 134, 30, 22, '#38bdf8', '#ffffff');
    drawSign(340, 82, 26, 20, '#e45735', '#fde047');
    drawSign(426, 168, 28, 22, '#38e8ff', '#ffffff');
  }, 1, 1, 512, 256);

  PROC_TEX.stadiumLed = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#4f7092';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7fa2c4';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillStyle = '#15253b';
    ctx.fillRect(0, h - 12, w, 12);
    ctx.fillRect(0, 12, w, 4);

    // Pannello LED Ciano a sinistra
    ctx.fillStyle = '#0b182e';
    ctx.fillRect(14, 22, 150, h - 42);
    const cg = ctx.createLinearGradient(18, 0, 160, 0);
    cg.addColorStop(0, '#0ea5e9'); cg.addColorStop(0.5, '#67e8f9'); cg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = cg;
    ctx.fillRect(18, 26, 142, h - 50);

    // Banda centrale con strisce diagonali giallo/rosso
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.moveTo(204, 24); ctx.lineTo(234, 24); ctx.lineTo(214, h - 22); ctx.lineTo(184, h - 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e45735';
    ctx.beginPath(); ctx.moveTo(238, 24); ctx.lineTo(276, 24); ctx.lineTo(256, h - 22); ctx.lineTo(218, h - 22); ctx.closePath(); ctx.fill();

    // Pannello LED Arancio-Oro a destra
    ctx.fillStyle = '#0b182e';
    ctx.fillRect(310, 22, 184, h - 42);
    const og = ctx.createLinearGradient(314, 0, 490, 0);
    og.addColorStop(0, '#f97316'); og.addColorStop(0.5, '#fde047'); og.addColorStop(1, '#fb923c');
    ctx.fillStyle = og;
    ctx.fillRect(314, 26, 176, h - 50);

    // Griglia pixel LED
    ctx.fillStyle = 'rgba(11, 24, 46, 0.25)';
    for (let gx = 18; gx < w - 18; gx += 10) ctx.fillRect(gx, 26, 2, h - 50);
    for (let gy = 30; gy < h - 26; gy += 10) ctx.fillRect(18, gy, w - 36, 2);
  }, 1, 1, 512, 96);
  PROC_TEX.stadiumLed.wrapS = THREE.RepeatWrapping;
  PROC_TEX.stadiumLed.wrapT = THREE.ClampToEdgeWrapping;

  PROC_TEX.trophyBanner = makeCanvasTex((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Forma stendardo a coda di rondine
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.lineTo(w - 10, 6);
    ctx.lineTo(w - 10, h - 44);
    ctx.lineTo(w / 2, h - 8);
    ctx.lineTo(10, h - 44);
    ctx.closePath();
    const rg = ctx.createLinearGradient(0, 0, 0, h);
    rg.addColorStop(0, '#d93d3d'); rg.addColorStop(1, '#9e2424');
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f6c338';
    ctx.stroke();

    // Contorno nero esterno
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b182e';
    ctx.stroke();

    // Trofeo dorato centrale
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    const cx = w / 2, cy = h * 0.44;
    // Coppa
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 22);
    ctx.lineTo(cx + 24, cy - 22);
    ctx.quadraticCurveTo(cx + 22, cy + 12, cx, cy + 18);
    ctx.quadraticCurveTo(cx - 22, cy + 12, cx - 24, cy - 22);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Manici
    ctx.beginPath(); ctx.arc(cx - 24, cy - 8, 9, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 24, cy - 8, 9, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    // Base trofeo
    ctx.fillRect(cx - 6, cy + 16, 12, 16);
    ctx.fillRect(cx - 18, cy + 30, 36, 9);
    ctx.strokeRect(cx - 18, cy + 30, 36, 9);
  }, 1, 1, 128, 256);

  PROC_TEX.floodlightPanel = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1e3552';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#091324';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const lx = 38 + c * 60;
        const ly = 36 + r * 56;
        const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, 24);
        lg.addColorStop(0, '#ffffff');
        lg.addColorStop(0.55, '#e0f7ff');
        lg.addColorStop(0.85, '#38bdf8');
        lg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 24, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, 1, 1, 256, 128);

  PROC_TEX.stadiumScoreboardBlue = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0a1628'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 4; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(26, 30, 72, 12);
    ctx.fillRect(26, 54, 90, 12);
    ctx.fillRect(26, 78, 58, 12);
    ctx.fillStyle = '#0f2138';
    ctx.fillRect(142, 24, 88, 80);
    ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 4; ctx.strokeRect(142, 24, 88, 80);
    ctx.fillStyle = '#38e8ff';
    ctx.font = '900 54px Nunito, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('HB', 186, 66);
  }, 1, 1, 256, 128);

  PROC_TEX.stadiumScoreboardRed = makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0a1628'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.strokeStyle = '#fda4af'; ctx.lineWidth = 4; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(26, 30, 72, 12);
    ctx.fillRect(26, 54, 90, 12);
    ctx.fillRect(26, 78, 58, 12);
    ctx.fillStyle = '#0f2138';
    ctx.fillRect(142, 24, 88, 80);
    ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 4; ctx.strokeRect(142, 24, 88, 80);
    ctx.fillStyle = '#fb7185';
    ctx.font = '900 54px Nunito, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('VS', 186, 66);
  }, 1, 1, 256, 128);

  PROC_TEX.stadiumSkyGrid = makeCanvasTex((ctx, w, h) => {
    const sg = ctx.createLinearGradient(0, 0, 0, h);
    sg.addColorStop(0, '#0f5ab8');
    sg.addColorStop(0.55, '#1d86e0');
    sg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
    ctx.lineWidth = 2;
    for (let gx = 0; gx <= w; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy <= h; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    // Piccole stelline luminose come nello sfondo della Lobby
    ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
    [[46, 52, 6], [134, 34, 8], [218, 76, 5], [88, 124, 7], [190, 140, 6]].forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.3, y - r * 0.3);
      ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.3, y + r * 0.3);
      ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.3, y + r * 0.3);
      ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.3, y - r * 0.3);
      ctx.closePath(); ctx.fill();
    });
  }, 6, 1, 256, 256);

  // Texture procedurale Tettoia Stadio (lato Sud visto dall'alto: lamiere blu-acciaio, lucernari azzurri, nervature e fascia stile Lobby)
  PROC_TEX.stadiumRoof = makeCanvasTex((ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4f7399');
    bg.addColorStop(0.28, '#365578');
    bg.addColorStop(0.75, '#253d5c');
    bg.addColorStop(1, '#1a2d47');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Pannelli metallici della copertura con linee di giunzione cartoon
    ctx.strokeStyle = '#0b182e';
    ctx.lineWidth = 5;
    for (let px = 0; px <= w; px += 128) {
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
    [44, 152, 224].forEach(py => {
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
    });

    // Riflessi chiari sul bordo superiore dei pannelli
    ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
    for (let px = 6; px < w; px += 128) {
      ctx.fillRect(px, 49, 116, 10);
      ctx.fillRect(px, 157, 116, 10);
    }

    // Fascia anteriore stile Lobby vicino al bordo interno (verso il campo, in alto nella UV)
    ctx.fillStyle = '#1d7fd4';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#56c8fa';
    ctx.fillRect(0, 0, w, 10);
    // Dettagli diagonali giallo/arancio stile Lobby sul cornicione della tettoia
    for (let bx = 28; bx < w; bx += 256) {
      ctx.fillStyle = '#f6c338';
      ctx.beginPath(); ctx.moveTo(bx, 12); ctx.lineTo(bx + 24, 12); ctx.lineTo(bx + 12, 38); ctx.lineTo(bx - 12, 38); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e45735';
      ctx.beginPath(); ctx.moveTo(bx + 32, 12); ctx.lineTo(bx + 96, 12); ctx.lineTo(bx + 84, 38); ctx.lineTo(bx + 20, 38); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#0b182e';
    ctx.fillRect(0, 39, w, 5);

    // Lucernari vetrati ciano-azzurri incassati nella tettoia
    for (let i = 0; i < 4; i++) {
      const sx = i * 128 + 18;
      const sy = 62;
      const sw = 92;
      const sh = 76;
      ctx.fillStyle = '#0b182e';
      ctx.fillRect(sx - 4, sy - 4, sw + 8, sh + 8);
      const gg = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      gg.addColorStop(0, '#38bdf8');
      gg.addColorStop(0.45, '#1d7fd4');
      gg.addColorStop(1, '#124682');
      ctx.fillStyle = gg;
      ctx.fillRect(sx, sy, sw, sh);
      // Riflesso diagonale sul vetro
      ctx.fillStyle = 'rgba(224, 242, 254, 0.32)';
      ctx.beginPath();
      ctx.moveTo(sx + 10, sy);
      ctx.lineTo(sx + 34, sy);
      ctx.lineTo(sx + 14, sy + sh);
      ctx.lineTo(sx, sy + sh);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + 44, sy);
      ctx.lineTo(sx + 54, sy);
      ctx.lineTo(sx + 34, sy + sh);
      ctx.lineTo(sx + 24, sy + sh);
      ctx.closePath();
      ctx.fill();
      // Traverse metalliche sopra il lucernario
      ctx.fillStyle = '#1a2d47';
      ctx.fillRect(sx, sy + sh * 0.48, sw, 4);
    }

    // Griglie di aerazione / pannelli tecnici sulla parte posteriore della tettoia
    for (let i = 0; i < 4; i++) {
      const vx = i * 128 + 22;
      const vy = 172;
      ctx.fillStyle = '#15243a';
      ctx.fillRect(vx, vy, 84, 38);
      ctx.strokeStyle = '#0b182e';
      ctx.lineWidth = 3;
      ctx.strokeRect(vx, vy, 84, 38);
      ctx.fillStyle = '#38577a';
      for (let ly = vy + 6; ly < vy + 34; ly += 8) {
        ctx.fillRect(vx + 6, ly, 72, 3);
      }
    }
  }, 1, 1, 512, 256);

  // --- Environment Map Studio PBR per i modelli .glb esterni ---
  studioEnvMap = createStudioEnvMap(sharedRenderer);

  // --- Preview Scene (Lobby & Garage — studio 4-point satin-metallic lighting) ---
  previewScene = new THREE.Scene();
  if (studioEnvMap) previewScene.environment = studioEnvMap;
  previewCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  previewScene.add(new THREE.HemisphereLight(0xf6faff, 0x33415c, 0.64));
  const pKey = new THREE.DirectionalLight(0xfffaf0, 0.92);
  pKey.position.set(4.5, 9.0, 8.0);
  previewScene.add(pKey);
  const pFill = new THREE.DirectionalLight(0xe8f2ff, 0.34);
  pFill.position.set(-5.5, 3.2, 5.8);
  previewScene.add(pFill);
  const pRim = new THREE.DirectionalLight(0x67e8f9, 0.62);
  pRim.position.set(-4.6, 6.4, -7.8);
  previewScene.add(pRim);
  const pRimWarm = new THREE.DirectionalLight(0xfde68a, 0.26);
  pRimWarm.position.set(5.4, 4.0, -6.5);
  previewScene.add(pRimWarm);

  // Piedistallo Garage stile Hangar 3D
  previewPedestal = new THREE.Group();
  addToonMesh(previewPedestal, new THREE.CylinderGeometry(1.72, 1.94, 0.22, 32), 0x263145, { pos: [0, -0.11, 0], finish: 'metal', outline: false });
  addToonMesh(previewPedestal, new THREE.CylinderGeometry(1.48, 1.56, 0.08, 32), 0x161e2e, { pos: [0, 0.01, 0], finish: 'metal', outline: false });
  const pedRing = new THREE.Mesh(new THREE.RingGeometry(1.32, 1.48, 36), new THREE.MeshBasicMaterial({ color: 0x5ce8ff, side: THREE.DoubleSide }));
  pedRing.rotation.x = -Math.PI / 2; pedRing.position.y = 0.055;
  previewPedestal.add(pedRing);
  const pedInnerGlow = new THREE.Mesh(new THREE.CircleGeometry(1.30, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
  pedInnerGlow.rotation.x = -Math.PI / 2; pedInnerGlow.position.y = 0.054;
  previewPedestal.add(pedInnerGlow);
  previewScene.add(previewPedestal);

  // --- Arena 3D Scene ---
  initArena3DScene();
  applyQuality3DSetting();
  setupPreviewInteractions();
  preloadRegisteredModels();
}

const HERO_GEO_CACHE = new Map();

function getCachedGeo(key, factoryFn) {
  if (HERO_GEO_CACHE.has(key)) return HERO_GEO_CACHE.get(key);
  const geo = factoryFn();
  HERO_GEO_CACHE.set(key, geo);
  return geo;
}

function normalizePlanarUVs(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!bb || !pos || !uv) return geo;
  const rx = Math.max(0.0001, bb.max.x - bb.min.x);
  const ry = Math.max(0.0001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / rx, (pos.getY(i) - bb.min.y) / ry);
  }
  uv.needsUpdate = true;
  return geo;
}

function makeBeveledBox(w, h, d, r = 0.05, bevel = 0.03) {
  const key = `bbox_${w}_${h}_${d}_${r}_${bevel}`;
  return getCachedGeo(key, () => {
    const bw = Math.max(0.02, w - bevel * 2);
    const bh = Math.max(0.02, h - bevel * 2);
    const bd = Math.max(0.01, d - bevel * 2);
    const cr = Math.min(r, bw * 0.45, bh * 0.45);
    const hw = bw / 2, hh = bh / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-hw + cr, -hh);
    sh.lineTo(hw - cr, -hh);
    sh.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    sh.lineTo(hw, hh - cr);
    sh.quadraticCurveTo(hw, hh, hw - cr, hh);
    sh.lineTo(-hw + cr, hh);
    sh.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    sh.lineTo(-hw, -hh + cr);
    sh.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: bd, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 2, curveSegments: 4
    });
    geo.center();
    return normalizePlanarUVs(geo);
  });
}

function makeTaperedPlate(wTop, wBot, h, d, bevel = 0.035) {
  const key = `tplate_${wTop}_${wBot}_${h}_${d}_${bevel}`;
  return getCachedGeo(key, () => {
    const wt = Math.max(0.02, wTop - bevel * 2) / 2;
    const wb = Math.max(0.02, wBot - bevel * 2) / 2;
    const hh = Math.max(0.02, h - bevel * 2) / 2;
    const bd = Math.max(0.01, d - bevel * 2);
    const sh = new THREE.Shape();
    sh.moveTo(-wb, -hh);
    sh.lineTo(wb, -hh);
    sh.lineTo(wt, hh);
    sh.lineTo(-wt, hh);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: bd, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 2, curveSegments: 3
    });
    geo.center();
    return normalizePlanarUVs(geo);
  });
}

function makeExtrudedShape(key, shapeFn, depth, bevel = 0.028) {
  return getCachedGeo(key, () => {
    const sh = new THREE.Shape();
    shapeFn(sh);
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.01, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 6
    });
    geo.center();
    return normalizePlanarUVs(geo);
  });
}

// Hollow rectangular/U buckle frame (for Tank gold clasps & Base jacket buckles)
function makeBuckleFrameGeo(key, w, h, d, bar = 0.036) {
  return getCachedGeo(key, () => {
    const hw = w / 2, hh = h / 2;
    const r = Math.min(bar * 0.9, hw * 0.35, hh * 0.35);
    const sh = new THREE.Shape();
    sh.moveTo(-hw + r, -hh);
    sh.lineTo(hw - r, -hh);
    sh.quadraticCurveTo(hw, -hh, hw, -hh + r);
    sh.lineTo(hw, hh - r);
    sh.quadraticCurveTo(hw, hh, hw - r, hh);
    sh.lineTo(-hw + r, hh);
    sh.quadraticCurveTo(-hw, hh, -hw, hh - r);
    sh.lineTo(-hw, -hh + r);
    sh.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const iw = Math.max(0.015, hw - bar);
    const ih = Math.max(0.015, hh - bar);
    const hole = new THREE.Path();
    hole.moveTo(-iw, -ih);
    hole.lineTo(-iw, ih);
    hole.lineTo(iw, ih);
    hole.lineTo(iw, -ih);
    hole.closePath();
    sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.01, d - 0.016),
      bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008,
      bevelSegments: 2, curveSegments: 4
    });
    geo.center();
    return geo;
  });
}

// Curved armor shell / visor patch that wraps seamlessly around a curved cylinder/helmet facing +Z
function makeCurvedPatch(key, radius, thetaLen, height, thickness = 0.055, segs = 12, bevel = 0.014, taperBot = 1.0) {
  return getCachedGeo(key, () => {
    const rOut = radius + thickness * 0.5;
    const rIn = Math.max(0.02, radius - thickness * 0.5);
    const sh = new THREE.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = -thetaLen * 0.5 + (thetaLen * i) / segs;
      const x = Math.sin(a) * rOut;
      const y = Math.cos(a) * rOut;
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const a = -thetaLen * 0.5 + (thetaLen * i) / segs;
      sh.lineTo(Math.sin(a) * rIn, Math.cos(a) * rIn);
    }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.01, height - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 3
    });
    geo.translate(0, 0, -Math.max(0.01, height - bevel * 2) * 0.5);
    geo.rotateX(Math.PI / 2);
    if (taperBot !== 1.0) {
      const pos = geo.attributes.position;
      const halfH = Math.max(0.001, height * 0.5);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = clamp((halfH - y) / height, 0, 1);
        const f = 1.0 + (taperBot - 1.0) * t;
        pos.setX(i, pos.getX(i) * f);
      }
      geo.computeVertexNormals();
    }
    return normalizePlanarUVs(geo);
  });
}

function makeLatheProfile(key, pts, segs = 16, deformFn = null) {
  return getCachedGeo(key, () => {
    const v2 = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
    const geo = new THREE.LatheGeometry(v2, segs);
    if (deformFn) {
      const pos = geo.attributes.position;
      const maxY = pts[pts.length - 1][1] || 1;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const res = deformFn(x, y, z, clamp(y / maxY, 0, 1));
        pos.setXYZ(i, res[0], res[1], res[2]);
      }
      geo.computeVertexNormals();
    }
    return geo;
  });
}

function makeHairSpikeGeo(len, baseW, baseD, bendX = 0, bendZ = 0) {
  const key = `hspike_${len}_${baseW}_${baseD}_${bendX}_${bendZ}`;
  return getCachedGeo(key, () => {
    const geo = new THREE.ConeGeometry(1, len, 5, 4);
    geo.translate(0, len * 0.5, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clamp(y / len, 0, 1);
      const swell = Math.sin(t * Math.PI * 0.72) * 0.25 + (1 - t * 0.18);
      const x = pos.getX(i) * baseW * swell + bendX * t * t;
      const z = pos.getZ(i) * baseD * swell + bendZ * t * t;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function makeRibbonGeo(len, wStart, wEnd, waveAmp) {
  const key = `rib_${len}_${wStart}_${wEnd}_${waveAmp}`;
  return getCachedGeo(key, () => {
    const sh = new THREE.Shape();
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * len;
      const wy = Math.sin(t * Math.PI * 1.55) * waveAmp;
      const hw = (wStart * (1 - t) + wEnd * t) * 0.5;
      if (i === 0) sh.moveTo(x, wy + hw); else sh.lineTo(x, wy + hw);
    }
    sh.lineTo(len * 0.86, Math.sin(1.55 * Math.PI) * waveAmp);
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const x = t * len;
      const wy = Math.sin(t * Math.PI * 1.55) * waveAmp;
      const hw = (wStart * (1 - t) + wEnd * t) * 0.5;
      sh.lineTo(x, wy - hw);
    }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    geo.translate(0, 0, -0.012);
    return geo;
  });
}

// Satin-metallic & stylized armor shader material with procedural bump maps & sRGB->Linear faithful colors
const FINISH_PRESETS = {
  metal: { shininess: 72, specular: 0x8090a6, bumpScale: 0.032 },
  gold:  { shininess: 92, specular: 0xd6b667, bumpScale: 0.026 },
  armor: { shininess: 34, specular: 0x465266, bumpScale: 0.028 },
  matte: { shininess: 10, specular: 0x1c2230, bumpScale: 0.020 },
  glow:  { shininess: 14, specular: 0x262e3d, bumpScale: 0.000 }
};

function getToonMat(hex, opts = {}) {
  const texKey = opts.texName || '';
  const finish = opts.finish || (opts.emissive ? 'glow' : 'armor');
  const preset = FINISH_PRESETS[finish] || FINISH_PRESETS.armor;
  const hasBump = !!(texKey && PROC_BUMP[texKey] && finish !== 'glow');
  const bScale = opts.bumpScale !== undefined ? opts.bumpScale : (hasBump ? preset.bumpScale : 0);
  const key = `${hex}_${texKey}_${finish}_${bScale}_${opts.emissive || 0}_${opts.emissiveIntensity || 0}`;
  if (!opts.unique && TOON_MAT_CACHE.has(key)) return TOON_MAT_CACHE.get(key);
  const col = new THREE.Color(hex).convertSRGBToLinear();
  const spec = new THREE.Color(preset.specular).convertSRGBToLinear();
  const emis = opts.emissive ? new THREE.Color(opts.emissive).convertSRGBToLinear() : new THREE.Color(0x000000);
  const mat = new THREE.MeshPhongMaterial({
    color: col,
    map: texKey ? PROC_TEX[texKey] : null,
    bumpMap: hasBump ? PROC_BUMP[texKey] : null,
    bumpScale: bScale,
    specular: spec,
    shininess: preset.shininess,
    emissive: emis,
    emissiveIntensity: opts.emissiveIntensity || 0
  });
  if (!opts.unique) TOON_MAT_CACHE.set(key, mat);
  return mat;
}

function getBasicMat(colorHex) {
  const key = String(colorHex);
  if (BASIC_MAT_CACHE.has(key)) return BASIC_MAT_CACHE.get(key);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  BASIC_MAT_CACHE.set(key, mat);
  return mat;
}

function addToonMesh(parent, geo, color, opts = {}) {
  const mat = getToonMat(color, opts);
  const mesh = new THREE.Mesh(geo, mat);
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  mesh.userData.isBodyPart = opts.isBodyPart !== false;
  parent.add(mesh);

  if (opts.outline !== false) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const outMesh = new THREE.Mesh(geo, OUTLINE_MAT);
    if (bb) {
      const msx = opts.scale ? Math.abs(opts.scale[0]) : 1;
      const msy = opts.scale ? Math.abs(opts.scale[1]) : 1;
      const msz = opts.scale ? Math.abs(opts.scale[2]) : 1;
      const sx = Math.max(0.08, (bb.max.x - bb.min.x) * msx);
      const sy = Math.max(0.08, (bb.max.y - bb.min.y) * msy);
      const sz = Math.max(0.08, (bb.max.z - bb.min.z) * msz);
      const thick = opts.outlineWidth !== undefined ? opts.outlineWidth : 0.022;
      const ox = 1 + clamp((2 * thick) / sx, 0.026, 0.22);
      const oy = 1 + clamp((2 * thick) / sy, 0.026, 0.22);
      const oz = 1 + clamp((2 * thick) / sz, 0.026, 0.22);
      const cx = (bb.min.x + bb.max.x) * 0.5;
      const cy = (bb.min.y + bb.max.y) * 0.5;
      const cz = (bb.min.z + bb.max.z) * 0.5;
      outMesh.scale.set(ox, oy, oz);
      outMesh.position.set(cx * (1 - ox), cy * (1 - oy), cz * (1 - oz));
    } else {
      outMesh.scale.setScalar(opts.outlineScale || 1.055);
    }
    outMesh.userData.isOutline = true;
    outMesh.visible = state.quality3d === 'hd';
    mesh.add(outMesh);
  }
  return mesh;
}

function addGlowSprite(parent, tex, scale, pos) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  sp.scale.set(scale, scale, 1);
  sp.position.set(pos[0], pos[1], pos[2]);
  parent.add(sp);
  return sp;
}

// --- Costruzione 3 Herobot MAX-DETAIL (Tank, Base, Speedster) con Pomelli HD su Gomiti, Ginocchia e Petto ---
function createHerobotModel(charId, loadout, teamColorHex = null, isPlayer = false) {
  const heroKey = charId === 'brawler' ? 'base' : (charId === 'speedster' ? 'speedster' : (charId === 'kat' ? 'kat' : 'tank'));
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const lowerBody = new THREE.Group();
  const upperBody = new THREE.Group();
  lowerBody.rotation.order = 'YXZ';
  upperBody.rotation.order = 'YXZ';
  bodyGroup.add(lowerBody);
  bodyGroup.add(upperBody);
  root.add(bodyGroup);

  const sockets = {
    socket_arm_L: new THREE.Group(),
    socket_arm_R: new THREE.Group(),
    socket_leg_L: new THREE.Group(),
    socket_leg_R: new THREE.Group(),
    socket_core: new THREE.Group(),
    socket_back: new THREE.Group()
  };

  const anim = {
    root, bodyGroup, lowerBody, upperBody,
    headGroup: new THREE.Group(),
    shoulderL: new THREE.Group(),
    shoulderR: new THREE.Group(),
    hipL: new THREE.Group(),
    hipR: new THREE.Group(),
    tailSegments: [],
    bandanaRibbons: [],
    minigunBarrelsL: [],
    minigunBarrelsR: [],
    jetFlames: [],
    wingGroups: [],
    muzzleL: null,
    muzzleR: null,
    shieldMesh: null,
    overclockRing: null,
    agilityRing: null,
    grandTheftRing: null,
    superReadyRing: null,
    healRing: null,
    teamRing: null,
    coreFXGroup: new THREE.Group(),
    aimL: 0, aimR: 0,
    recoilL: 0, recoilR: 0,
    spinL: 0, spinR: 0,
    muzzleTimerL: 0, muzzleTimerR: 0,
    runPhase: 0,
    runBlend: 0,
    bodyKick: 0,
    bodyKickSide: 0,
    hurtTimer: 0,
    hurtDur: 0.24,
    hurtDirX: 0,
    hurtDirZ: -1,
    spawnTimer: 0,
    spawnDur: 0.48,
    spawnStrength: 1.0,
    victoryPhase: 0,
    victoryBlend: 0,
    curSquashY: 1.0,
    curSquashXZ: 1.0,
    hasLegs: !!(loadout && loadout.legs && loadout.legs !== 'none'),
    heroKey, sockets,
    bodyMeshes: [],
    baseYWithLegs: 0.62,
    baseYNoLegs: 0.92,
    _cal: {
      heroKey, charId,
      baseScale3d: (CHARACTERS[charId] && CHARACTERS[charId].scale3d) || 1.0,
      torsoMesh: null, headMesh: null,
      armMeshL: null, armMeshR: null,
      thighMeshL: null, thighMeshR: null,
      tailGroup: null, tailMesh: null,
      armModL: null, armModR: null,
      legModL: null, legModR: null,
      coreMod: null
    }
  };

  anim.headGroup.rotation.order = 'YXZ';
  upperBody.add(anim.headGroup);
  upperBody.add(anim.shoulderL);
  upperBody.add(anim.shoulderR);
  lowerBody.add(anim.hipL);
  lowerBody.add(anim.hipR);
  root.add(anim.coreFXGroup);

  // Blob Shadow
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 2.15),
    new THREE.MeshBasicMaterial({ map: PROC_TEX.blobShadow, transparent: true, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  root.add(blob);

  if (teamColorHex !== null) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.14, 28),
      new THREE.MeshBasicMaterial({ color: isPlayer ? 0xfacc15 : teamColorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    root.add(ring);
    anim.teamRing = ring;

    const supRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.36, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    supRing.rotation.x = -Math.PI / 2;
    supRing.position.y = 0.04;
    supRing.visible = false;
    root.add(supRing);
    anim.superReadyRing = supRing;

    const hRing = new THREE.Mesh(
      new THREE.RingGeometry(1.22, 1.44, 28),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    hRing.rotation.x = -Math.PI / 2;
    hRing.position.y = 0.05;
    hRing.visible = false;
    root.add(hRing);
    anim.healRing = hRing;

    const ocRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.28, 6),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ocRing.rotation.x = -Math.PI / 2;
    ocRing.position.y = 1.25;
    ocRing.visible = false;
    root.add(ocRing);
    anim.overclockRing = ocRing;

    const agRing = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.24, 18),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    agRing.rotation.x = -Math.PI / 2;
    agRing.position.y = 0.72;
    agRing.visible = false;
    root.add(agRing);
    anim.agilityRing = agRing;

    const gtRing = new THREE.Mesh(
      new THREE.RingGeometry(1.24, 1.46, 8),
      new THREE.MeshBasicMaterial({ color: 0xec4899, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    gtRing.rotation.x = -Math.PI / 2;
    gtRing.position.y = 0.08;
    gtRing.visible = false;
    root.add(gtRing);
    anim.grandTheftRing = gtRing;
  }

  // Pomello sferico metallico HD con collare scuro, anello lucido e perni laterali incassati
  function addPomello(parent, radius) {
    addToonMesh(parent, getCachedGeo(`pcuff_${radius}`, () => new THREE.CylinderGeometry(radius * 0.96, radius * 0.86, radius * 0.72, 16)), 0x363f4e, { pos: [0, radius * 0.64, 0], finish: 'metal', isBodyPart: false });
    addToonMesh(parent, getCachedGeo(`pring_${radius}`, () => new THREE.CylinderGeometry(radius * 1.06, radius * 1.06, radius * 0.22, 16)), 0x677284, { pos: [0, radius * 0.44, 0], finish: 'metal', isBodyPart: false });
    addToonMesh(parent, getCachedGeo(`paxle_${radius}`, () => new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, radius * 2.30, 12)), 0x525d6e, { pos: [0, radius * 0.46, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', isBodyPart: false });
    [-1, 1].forEach(s => {
      addToonMesh(parent, getCachedGeo(`pcap_${radius}`, () => new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, radius * 0.14, 12)), 0x9aa6b5, { pos: [s * radius * 1.14, radius * 0.46, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false, isBodyPart: false });
      addToonMesh(parent, getCachedGeo(`pbolt_${radius}`, () => new THREE.CylinderGeometry(radius * 0.13, radius * 0.13, radius * 0.16, 8)), 0x252c38, { pos: [s * radius * 1.15, radius * 0.46, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false, isBodyPart: false });
    });
    addToonMesh(parent, getCachedGeo(`pball_${radius}`, () => new THREE.SphereGeometry(radius, 18, 16)), 0xffffff, { pos: [0, 0, 0], texName: 'pomelloMetal', finish: 'metal', isBodyPart: false });
  }

  if (heroKey === 'base') {
    const baseGlb = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots.brawler) || null;
    const useBaseUnified = !!(baseGlb && baseGlb.unified && GLB_CACHE.has(baseGlb.unified));
    const useBaseGlb = useBaseUnified || !!(baseGlb && GLB_CACHE.has(baseGlb.head) && GLB_CACHE.has(baseGlb.torso) && GLB_CACHE.has(baseGlb.arm) && GLB_CACHE.has(baseGlb.thigh));
    anim.isGlbHero = useBaseGlb;

    if (useBaseUnified) {
      buildUnifiedGlbHero('base', baseGlb.unified, upperBody, lowerBody, anim, sockets);
    } else if (useBaseGlb) {
      buildGlbHeroParts('base', baseGlb, upperBody, lowerBody, anim, sockets);
    } else {

      // =====================================================================
      // HEROBOT BASE (V3 MAX) — Capelli biondi asimmetrici anime, fascia bianca
      // con code curvate, volto acciaio scolpito, giacca rossa aperta a risvolti,
      // fibbie vuote su cinghie marroni, piastrine militari, cintura a tasche,
      // cosce kaki con placche ginocchio
      // =====================================================================
      // Inner dark mechanical skeleton (contact AO at armpits, neck & waist)
      addToonMesh(upperBody, getCachedGeo('base_inner_core', () => new THREE.CylinderGeometry(0.32, 0.28, 0.88, 12)), 0x232a36, { pos: [0, 1.38, 0], finish: 'matte', outline: false });
      addToonMesh(upperBody, getCachedGeo('base_sh_bar', () => new THREE.CylinderGeometry(0.14, 0.14, 1.24, 10)), 0x2a3240, { pos: [0, 1.72, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false });

      // Petto bianco corazzato + 3 fasce addominali acciaio scolpite
      addToonMesh(upperBody, makeTaperedPlate(0.92, 0.72, 0.68, 0.58, 0.055), 0xeaeef2, { pos: [0, 1.52, 0], texName: 'metalPanel', finish: 'armor' });
      addToonMesh(upperBody, makeBeveledBox(0.05, 0.50, 0.06, 0.015, 0.008), 0xb7c3cf, { pos: [0, 1.54, 0.28], finish: 'metal', outline: false });
      addToonMesh(upperBody, makeTaperedPlate(0.70, 0.62, 0.14, 0.51, 0.03), 0x8694a4, { pos: [0, 1.20, 0.01], finish: 'metal' });
      addToonMesh(upperBody, makeTaperedPlate(0.64, 0.56, 0.13, 0.49, 0.03), 0x6c7a8a, { pos: [0, 1.07, 0.01], finish: 'metal' });
      addToonMesh(upperBody, makeTaperedPlate(0.58, 0.54, 0.11, 0.47, 0.025), 0x525e6e, { pos: [0, 0.96, 0.01], finish: 'metal' });

      // Piastrine militari al collo (catenina a maglie + 2 piastrine argento con bordo)
      addToonMesh(upperBody, getCachedGeo('base_chain', () => new THREE.TorusGeometry(0.22, 0.020, 8, 18, Math.PI * 1.14)), 0x3b4556, { pos: [0, 1.88, 0.30], rot: [0.16, 0, Math.PI * 0.93], finish: 'metal', outline: false });
      addToonMesh(upperBody, makeBeveledBox(0.115, 0.175, 0.036, 0.032, 0.01), 0xe4ecf4, { pos: [-0.048, 1.66, 0.318], rot: [0, 0, 0.16], finish: 'metal', outlineWidth: 0.014 });
      addToonMesh(upperBody, makeBeveledBox(0.115, 0.175, 0.036, 0.032, 0.01), 0xb6c5d4, { pos: [0.052, 1.64, 0.334], rot: [0, 0, -0.15], finish: 'metal', outlineWidth: 0.014 });

      // Giacca tattica rossa aperta scolpita (lembi sagomati con apertura a V sul petto!)
      const baseJacketLapelGeo = makeExtrudedShape('base_jacket_lapel_L', (sh) => {
        sh.moveTo(-0.18, -0.37);
        sh.lineTo(0.14, -0.37);
        sh.lineTo(0.18, -0.10);
        sh.lineTo(0.10, 0.37);
        sh.lineTo(-0.18, 0.37);
        sh.closePath();
      }, 0.65, 0.038);
      [-1, 1].forEach(side => {
        addToonMesh(upperBody, baseJacketLapelGeo, 0xffffff, { pos: [side * 0.36, 1.52, 0.01], scale: [-side, 1, 1], rot: [0, side * 0.06, 0], texName: 'baseVest', finish: 'matte' });
        // Cinghia marrone verticale + vera fibbia rettangolare vuota in metallo!
        addToonMesh(upperBody, makeBeveledBox(0.105, 0.44, 0.075, 0.02, 0.012), 0x5c4234, { pos: [side * 0.35, 1.63, 0.336], finish: 'matte', outlineWidth: 0.015 });
        addToonMesh(upperBody, makeBuckleFrameGeo('base_j_buckle', 0.15, 0.13, 0.065, 0.032), 0xc7d3df, { pos: [side * 0.35, 1.67, 0.368], finish: 'metal', outlineWidth: 0.014 });
        // Risvolto / tasca diagonale sul basso della giacca
        addToonMesh(upperBody, makeBeveledBox(0.24, 0.10, 0.075, 0.02, 0.014), 0xa82420, { pos: [side * 0.35, 1.25, 0.33], rot: [0, 0, side * 0.24], finish: 'matte' });
      });
      addToonMesh(upperBody, makeBeveledBox(0.96, 0.74, 0.26, 0.06, 0.04), 0xffffff, { pos: [0, 1.52, -0.24], texName: 'baseVest', finish: 'matte' });
      // Colletto rialzato rosso curvo avvolgente attorno alla nuca con fodera scura
      addToonMesh(upperBody, makeCurvedPatch('base_collar_v3', 0.44, Math.PI * 1.48, 0.25, 0.09, 14, 0.018, 1.08), 0xcf3530, { pos: [0, 1.94, -0.02], rot: [0, Math.PI, 0], finish: 'matte' });
      addToonMesh(upperBody, makeCurvedPatch('base_collar_in_v3', 0.38, Math.PI * 1.40, 0.22, 0.04, 12, 0.008, 1.05), 0x6b1614, { pos: [0, 1.94, -0.02], rot: [0, Math.PI, 0], finish: 'matte', outline: false });

      // Cintura tattica marrone con fibbia centrale + 4 tasche 3D con patta
      addToonMesh(lowerBody, makeBeveledBox(0.94, 0.22, 0.58, 0.06, 0.03), 0x946b4c, { pos: [0, 0.89, 0], finish: 'matte' });
      addToonMesh(lowerBody, makeTaperedPlate(0.36, 0.22, 0.36, 0.55, 0.045), 0x896245, { pos: [0, 0.77, 0.05], finish: 'armor' });
      addToonMesh(lowerBody, makeBeveledBox(0.24, 0.14, 0.10, 0.025, 0.015), 0xa87e5e, { pos: [0, 0.88, 0.32], finish: 'armor' });
      [-1, 1].forEach(side => {
        addToonMesh(lowerBody, makeBeveledBox(0.24, 0.24, 0.16, 0.04, 0.02), 0x7b563c, { pos: [side * 0.35, 0.89, 0.29], finish: 'matte' });
        addToonMesh(lowerBody, makeBeveledBox(0.25, 0.085, 0.175, 0.02, 0.012), 0xa67c5c, { pos: [side * 0.35, 0.96, 0.298], finish: 'matte' });
        addToonMesh(lowerBody, makeBeveledBox(0.16, 0.24, 0.24, 0.04, 0.02), 0x7b563c, { pos: [side * 0.49, 0.89, 0.02], finish: 'matte' });
        addToonMesh(lowerBody, makeBeveledBox(0.175, 0.08, 0.25, 0.02, 0.012), 0xa67c5c, { pos: [side * 0.495, 0.96, 0.02], finish: 'matte' });
      });
      addToonMesh(lowerBody, makeBeveledBox(0.72, 0.22, 0.48, 0.05, 0.03), 0x4c5868, { pos: [0, 0.71, 0], finish: 'metal' });

      // Socket Nucleo e Schiena
      sockets.socket_core.position.set(0, 1.38, 0.34);
      upperBody.add(sockets.socket_core);
      addToonMesh(sockets.socket_core, getCachedGeo('sock_hex_m', () => new THREE.CylinderGeometry(0.19, 0.20, 0.08, 6)), 0x252e3d, { rot: [Math.PI / 2, 0, 0], finish: 'metal', isBodyPart: false });
      sockets.socket_back.position.set(0, 1.56, -0.38);
      upperBody.add(sockets.socket_back);

      // Testa robotica acciaio sfaccettata con fascia bianca curva, code svolazzanti e 15 ciuffi anime
      anim.headGroup.position.set(0, 2.02, 0);
      addToonMesh(anim.headGroup, getCachedGeo('base_neck', () => new THREE.CylinderGeometry(0.18, 0.22, 0.20, 12)), 0x424d5d, { pos: [0, 0.04, 0], finish: 'metal' });
      addToonMesh(anim.headGroup, makeTaperedPlate(0.74, 0.56, 0.65, 0.62, 0.068), 0xbbc9d7, { pos: [0, 0.34, 0], texName: 'metalPanel', finish: 'metal' });
      // Guance angolate + ponte nasale + mento corazzato scolpito
      addToonMesh(anim.headGroup, makeTaperedPlate(0.16, 0.11, 0.32, 0.15, 0.024), 0xcfdbe6, { pos: [0, 0.27, 0.29], finish: 'metal' });
      addToonMesh(anim.headGroup, makeTaperedPlate(0.46, 0.28, 0.21, 0.18, 0.035), 0x91a3b4, { pos: [0, 0.11, 0.26], finish: 'metal' });
      addToonMesh(anim.headGroup, makeBeveledBox(0.18, 0.08, 0.09, 0.02, 0.012), 0x6f8194, { pos: [0, 0.09, 0.33], finish: 'metal' });
      [-1, 1].forEach(s => {
        addToonMesh(anim.headGroup, getCachedGeo('base_ear', () => new THREE.CylinderGeometry(0.145, 0.145, 0.11, 14)), 0x8696a7, { pos: [s * 0.38, 0.33, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
        addToonMesh(anim.headGroup, getCachedGeo('base_ear_in', () => new THREE.CylinderGeometry(0.085, 0.085, 0.13, 12)), 0x3b4656, { pos: [s * 0.39, 0.33, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false });
      });
      // Visiera curva scura e occhi ciano luminosi inclinati
      addToonMesh(anim.headGroup, makeCurvedPatch('base_visor_bg', 0.34, 1.38, 0.19, 0.06, 10, 0.012), 0x0e1522, { pos: [0, 0.37, 0.00], outline: false, finish: 'matte', isBodyPart: false });
      [-1, 1].forEach(s => {
        addToonMesh(anim.headGroup, makeBeveledBox(0.195, 0.095, 0.055, 0.026, 0.01), 0x4ce8ff, { pos: [s * 0.148, 0.37, 0.332], rot: [0, s * 0.24, s * 0.16], emissive: 0x38e8ff, emissiveIntensity: 0.98, finish: 'glow', outline: false, isBodyPart: false });
        addToonMesh(anim.headGroup, makeBeveledBox(0.115, 0.048, 0.04, 0.015, 0.005), 0xebfeff, { pos: [s * 0.148, 0.37, 0.348], rot: [0, s * 0.24, s * 0.16], emissive: 0xd0fbff, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false });
        addGlowSprite(anim.headGroup, PROC_TEX.glowCyan, 0.38, [s * 0.148, 0.37, 0.40]);
      });

      // Fascia bianca avvolgente con pieghe + nodo laterale + 2 code svolazzanti sagomate
      addToonMesh(anim.headGroup, makeBeveledBox(0.80, 0.175, 0.72, 0.11, 0.032), 0xf3f5f7, { pos: [0, 0.56, 0], finish: 'matte' });
      addToonMesh(anim.headGroup, makeBeveledBox(0.81, 0.028, 0.73, 0.02, 0.005), 0xc9d2dc, { pos: [0, 0.55, 0], finish: 'matte', outline: false });
      addToonMesh(anim.headGroup, getCachedGeo('band_knot', () => new THREE.SphereGeometry(0.105, 12, 10)), 0xe8edf2, { pos: [0.40, 0.56, -0.10], finish: 'matte' });
      [
        { len: 0.70, w1: 0.135, w2: 0.058, amp: 0.068, y: 0.59, z: -0.11, col: 0xf6f8fa, rz: 0.18 },
        { len: 0.58, w1: 0.125, w2: 0.052, amp: -0.055, y: 0.51, z: -0.14, col: 0xdce2ea, rz: -0.28 }
      ].forEach(rb => {
        const rib = new THREE.Group();
        rib.position.set(0.40, rb.y, rb.z);
        rib.userData.baseRotZ = rb.rz;
        addToonMesh(rib, makeRibbonGeo(rb.len, rb.w1, rb.w2, rb.amp), rb.col, { pos: [0, 0, 0], finish: 'matte', outlineWidth: 0.016 });
        anim.headGroup.add(rib);
        anim.bandanaRibbons.push(rib);
      });

      // Capelli biondo-oro anime (calotta + 15 ciuffi curvi dinamici, incluso il sweep verso destra del concept!)
      addToonMesh(anim.headGroup, getCachedGeo('hair_cap', () => new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)), 0xf5c43d, { pos: [0, 0.58, -0.02], scale: [1.08, 0.78, 1.04], finish: 'matte' });
      [
        // Punte centrali alte e dinamiche (leggero sweep a destra come nel disegno)
        { p: [0.04, 0.76, 0.02], r: [0.10, 0, -0.20], len: 0.72, bw: 0.23, bd: 0.16, bx: 0.18, bz: -0.06, c: 0xfad04e },
        { p: [-0.14, 0.75, 0.03], r: [0.10, 0, 0.30], len: 0.64, bw: 0.21, bd: 0.15, bx: -0.10, bz: -0.04, c: 0xfee47a },
        { p: [0.22, 0.74, -0.01], r: [0.08, 0, -0.58], len: 0.62, bw: 0.20, bd: 0.15, bx: 0.20, bz: -0.06, c: 0xf7c640 },
        // Punte laterali esplosive
        { p: [-0.30, 0.69, 0.04], r: [0.14, 0, 0.86], len: 0.52, bw: 0.17, bd: 0.13, bx: -0.15, bz: 0.02, c: 0xf2b832 },
        { p: [0.33, 0.69, 0.02], r: [0.10, 0, -0.92], len: 0.55, bw: 0.17, bd: 0.13, bx: 0.18, bz: -0.04, c: 0xefa82b },
        { p: [-0.36, 0.62, -0.09], r: [-0.14, 0, 1.18], len: 0.44, bw: 0.15, bd: 0.12, bx: -0.10, bz: -0.08, c: 0xe39d26 },
        { p: [0.36, 0.62, -0.09], r: [-0.14, 0, -1.18], len: 0.46, bw: 0.15, bd: 0.12, bx: 0.12, bz: -0.08, c: 0xe39d26 },
        // Ciuffi posteriori pieni (vista 360°)
        { p: [0, 0.74, -0.18], r: [-0.46, 0, -0.08], len: 0.54, bw: 0.21, bd: 0.15, bx: 0.06, bz: -0.15, c: 0xeba72f },
        { p: [-0.21, 0.69, -0.22], r: [-0.58, 0, 0.44], len: 0.48, bw: 0.17, bd: 0.14, bx: -0.08, bz: -0.13, c: 0xdf9b26 },
        { p: [0.21, 0.69, -0.22], r: [-0.58, 0, -0.44], len: 0.48, bw: 0.17, bd: 0.14, bx: 0.08, bz: -0.13, c: 0xdf9b26 },
        { p: [0, 0.58, -0.32], r: [-1.18, 0, 0], len: 0.36, bw: 0.15, bd: 0.11, bx: 0.02, bz: -0.10, c: 0xd69020 },
        // Ciuffi frontali iconici che scendono sulla fascia bianca
        { p: [-0.26, 0.67, 0.26], r: [2.44, 0, 0.36], len: 0.42, bw: 0.125, bd: 0.08, bx: -0.09, bz: 0.08, c: 0xfee97e },
        { p: [0.25, 0.67, 0.26], r: [2.40, 0, -0.40], len: 0.44, bw: 0.13, bd: 0.08, bx: 0.11, bz: 0.08, c: 0xfee97e },
        { p: [-0.08, 0.69, 0.31], r: [2.16, 0, 0.18], len: 0.30, bw: 0.105, bd: 0.07, bx: -0.05, bz: 0.06, c: 0xfff2a0 },
        { p: [0.11, 0.69, 0.30], r: [2.18, 0, -0.20], len: 0.28, bw: 0.10, bd: 0.07, bx: 0.05, bz: 0.06, c: 0xfff2a0 }
      ].forEach(sp => addToonMesh(anim.headGroup, makeHairSpikeGeo(sp.len, sp.bw, sp.bd, sp.bx, sp.bz), sp.c, { pos: sp.p, rot: sp.r, finish: 'matte', outlineWidth: 0.018 }));

      // Spallacci rossi a doppio strato e braccia superiori acciaio
      anim.shoulderL.position.set(-0.68, 1.72, 0);
      anim.shoulderR.position.set(0.68, 1.72, 0);
      [-1, 1].forEach(side => {
        const sh = side < 0 ? anim.shoulderL : anim.shoulderR;
        addToonMesh(sh, getCachedGeo('base_sh_ball', () => new THREE.SphereGeometry(0.18, 10, 10)), 0x2c3544, { pos: [-side * 0.06, -0.04, 0], finish: 'metal', outline: false });
        addToonMesh(sh, makeTaperedPlate(0.48, 0.36, 0.34, 0.48, 0.05), 0xffffff, { pos: [side * 0.05, 0.07, 0], rot: [0, 0, -side * 0.24], texName: 'baseVest', finish: 'armor' });
        addToonMesh(sh, makeBeveledBox(0.34, 0.10, 0.42, 0.03, 0.015), 0xe85048, { pos: [side * 0.05, 0.21, 0], rot: [0, 0, -side * 0.24], finish: 'armor' });
        addToonMesh(sh, makeBeveledBox(0.14, 0.045, 0.06, 0.01, 0.006), 0x3b1212, { pos: [side * 0.14, 0.09, 0.23], rot: [0, 0, -side * 0.24], finish: 'matte', outline: false });
        addToonMesh(sh, getCachedGeo('base_bicep', () => new THREE.CylinderGeometry(0.158, 0.142, 0.43, 14)), 0x99a9b9, { pos: [side * 0.04, -0.26, 0], texName: 'metalPanel', finish: 'metal' });
        addToonMesh(sh, getCachedGeo('base_bicep_ring', () => new THREE.CylinderGeometry(0.172, 0.172, 0.08, 14)), 0x525e6e, { pos: [side * 0.04, -0.22, 0], finish: 'metal' });
        const sock = side < 0 ? sockets.socket_arm_L : sockets.socket_arm_R;
        sock.position.set(side * 0.04, -0.56, 0);
        sh.add(sock);
        addPomello(sock, 0.18);
      });

      // Cosce corazzate color sabbia/kaki con placca ginocchiera e pomelli
      anim.hipL.position.set(-0.28, 0.68, 0);
      anim.hipR.position.set(0.28, 0.68, 0);
      [-1, 1].forEach(side => {
        const hip = side < 0 ? anim.hipL : anim.hipR;
        addToonMesh(hip, getCachedGeo('base_hip_ball', () => new THREE.SphereGeometry(0.15, 10, 10)), 0x2a3240, { pos: [0, -0.02, 0], finish: 'metal', outline: false });
        addToonMesh(hip, makeTaperedPlate(0.36, 0.29, 0.48, 0.39, 0.05), 0xffffff, { pos: [0, -0.22, 0], texName: 'baseKhaki', finish: 'armor' });
        addToonMesh(hip, makeBeveledBox(0.24, 0.13, 0.08, 0.03, 0.015), 0xb89660, { pos: [0, -0.37, 0.185], finish: 'armor' });
        const sock = side < 0 ? sockets.socket_leg_L : sockets.socket_leg_R;
        sock.position.set(0, -0.52, 0);
        hip.add(sock);
        addPomello(sock, 0.17);
      });
    }
  } else if (heroKey === 'speedster') {
    const spdGlb = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots.speedster) || null;
    const useSpdUnified = !!(spdGlb && spdGlb.unified && GLB_CACHE.has(spdGlb.unified));
    const useSpdGlb = useSpdUnified || !!(spdGlb && GLB_CACHE.has(spdGlb.head) && GLB_CACHE.has(spdGlb.torso) && GLB_CACHE.has(spdGlb.arm) && GLB_CACHE.has(spdGlb.thigh));
    anim.isGlbHero = useSpdGlb;

    if (useSpdUnified) {
      buildUnifiedGlbHero('speedster', spdGlb.unified, upperBody, lowerBody, anim, sockets);
    } else if (useSpdGlb) {
      buildGlbHeroParts('speedster', spdGlb, upperBody, lowerBody, anim, sockets);
    } else {
    // =====================================================================
    // HEROBOT SPEEDSTER (V3 MAX) — Casco conico aerodinamico raked-back,
    // visiera turchese CURVA avvolgente, occhi lime curvi inclinati, gemma
    // romboidale verde neon incastonata nel petto a V, bulloni spalla argento,
    // bicipiti argento chiaro e coda curva a 11 segmenti antracite/turchese
    // =====================================================================
    // Dark inner skeletal core
    addToonMesh(upperBody, getCachedGeo('spd_inner', () => new THREE.CylinderGeometry(0.24, 0.20, 0.80, 12)), 0x1a1d26, { pos: [0, 1.36, 0], finish: 'matte', outline: false });

    // Busto slanciato a V antracite + pettorali a chevron scolpiti attorno alla gemma
    addToonMesh(upperBody, makeTaperedPlate(0.86, 0.54, 0.64, 0.48, 0.055), 0xffffff, { pos: [0, 1.50, 0], texName: 'speedsterHex', finish: 'armor' });
    [-1, 1].forEach(side => {
      addToonMesh(upperBody, makeTaperedPlate(0.32, 0.18, 0.32, 0.12, 0.028), 0x4f5460, { pos: [side * 0.22, 1.57, 0.22], rot: [0, side * 0.18, side * 0.12], finish: 'armor' });
      addToonMesh(upperBody, makeBeveledBox(0.18, 0.08, 0.22, 0.03, 0.015), 0x3b3f4a, { pos: [side * 0.22, 1.84, 0], rot: [0, 0, -side * 0.22], finish: 'armor' });
    });
    addToonMesh(upperBody, makeTaperedPlate(0.56, 0.48, 0.14, 0.41, 0.03), 0x8d97a4, { pos: [0, 1.18, 0.01], finish: 'metal' });
    addToonMesh(upperBody, makeTaperedPlate(0.49, 0.42, 0.13, 0.39, 0.03), 0x76808d, { pos: [0, 1.05, 0.01], finish: 'metal' });
    addToonMesh(upperBody, makeTaperedPlate(0.44, 0.39, 0.11, 0.37, 0.025), 0x5c6472, { pos: [0, 0.94, 0.01], finish: 'metal' });
    addToonMesh(lowerBody, makeTaperedPlate(0.62, 0.32, 0.30, 0.43, 0.045), 0xffffff, { pos: [0, 0.80, 0], texName: 'speedsterHex', finish: 'armor' });

    // Gemma romboidale verde neon sfaccettata incassata nel petto
    sockets.socket_core.position.set(0, 1.48, 0.28);
    upperBody.add(sockets.socket_core);
    addToonMesh(sockets.socket_core, getCachedGeo('spd_gem_frame', () => new THREE.CylinderGeometry(0.23, 0.23, 0.075, 4)), 0x262a34, { rot: [Math.PI / 2, 0, 0], scale: [0.84, 1, 1.18], finish: 'metal', isBodyPart: false });
    addToonMesh(sockets.socket_core, getCachedGeo('spd_gem_core', () => new THREE.OctahedronGeometry(0.165, 0)), 0xa0fa66, { pos: [0, 0, 0.025], scale: [0.76, 1.18, 0.44], emissive: 0x84f542, emissiveIntensity: 0.90, finish: 'glow', outline: false, isBodyPart: false });
    addToonMesh(sockets.socket_core, getCachedGeo('spd_gem_hi', () => new THREE.OctahedronGeometry(0.085, 0)), 0xf2ffd4, { pos: [0, 0.02, 0.058], scale: [0.72, 1.12, 0.32], emissive: 0xeaffb8, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false });
    addGlowSprite(sockets.socket_core, PROC_TEX.glowGreen, 0.54, [0, 0, 0.10]);
    sockets.socket_back.position.set(0, 1.54, -0.28);
    upperBody.add(sockets.socket_back);

    // Coda fluida a 11 segmenti curvi alternati antracite (#2c303a) e turchese (#4ba6bc)
    let tailParent = lowerBody;
    for (let i = 0; i < 11; i++) {
      const segGroup = new THREE.Group();
      if (i === 0) {
        segGroup.position.set(0, 0.76, -0.19);
        segGroup.rotation.set(-0.42, 0.16, 0);
      } else {
        segGroup.position.set(0, -0.024, -0.165);
        segGroup.userData.baseYaw = i < 6 ? 0.17 : 0.12;
        segGroup.userData.basePitch = i < 4 ? 0.03 : 0.095;
      }
      const r = Math.max(0.042, 0.155 - i * 0.0108);
      const isTeal = i % 2 === 1 && i < 10;
      const col = isTeal ? 0x4ca8be : 0x2c303a;
      const geo = i === 10
        ? getCachedGeo('spd_tail_tip', () => new THREE.ConeGeometry(0.064, 0.30, 12))
        : getCachedGeo(`spd_tail_v3_${i}`, () => new THREE.CylinderGeometry(r * 0.89, r, 0.185, 14));
      addToonMesh(segGroup, geo, col, {
        pos: [0, 0, -0.088],
        rot: [i === 10 ? -Math.PI / 2 : Math.PI / 2, 0, 0],
        emissive: isTeal ? 0x1d687a : 0,
        emissiveIntensity: isTeal ? 0.25 : 0,
        finish: isTeal ? 'armor' : 'metal',
        outlineWidth: 0.016,
        isBodyPart: !isTeal
      });
      tailParent.add(segGroup);
      anim.tailSegments.push(segGroup);
      tailParent = segGroup;
    }

    // Casco conico aerodinamico scolpito (con leggera inclinazione aerodinamica indietro e profilo filante!)
    anim.headGroup.position.set(0, 1.94, 0);
    addToonMesh(anim.headGroup, getCachedGeo('spd_neck', () => new THREE.CylinderGeometry(0.14, 0.175, 0.20, 12)), 0x2c303a, { pos: [0, 0.04, 0], finish: 'metal' });
    const spdHelmetGeo = makeLatheProfile('spd_helmet_v3', [
      [0.02, 0.05], [0.21, 0.09], [0.30, 0.21], [0.375, 0.36],
      [0.37, 0.52], [0.32, 0.69], [0.22, 0.88], [0.10, 1.04], [0.015, 1.13]
    ], 20, (x, y, z, t) => {
      // Aerodynamic backward rake toward the tip + sleek slightly narrower cheeks
      const rakeZ = -0.15 * t * t;
      const cheekTaper = y < 0.32 ? 0.94 : 1.0;
      return [x * 0.96 * cheekTaper, y, z * 1.08 + rakeZ];
    });
    addToonMesh(anim.headGroup, spdHelmetGeo, 0xffffff, { pos: [0, 0, 0], texName: 'speedsterHex', finish: 'armor' });
    // Cresta frontale affilata scolpita sul casco
    addToonMesh(anim.headGroup, makeTaperedPlate(0.11, 0.25, 0.48, 0.13, 0.026), 0x4c515d, { pos: [0, 0.69, 0.24], rot: [-0.42, 0, 0], finish: 'armor' });
    // Visiera/maschera turchese CURVA avvolgente attorno al volto del casco!
    addToonMesh(anim.headGroup, makeCurvedPatch('spd_visor_v3', 0.365, 1.48, 0.27, 0.055, 14, 0.014, 0.86), 0x4ec8d0, { pos: [0, 0.36, 0.015], emissive: 0x1b838e, emissiveIntensity: 0.34, finish: 'armor', isBodyPart: false });
    // Ponte nasale scuro a V che scende dalla fronte in mezzo alla visiera turchese
    addToonMesh(anim.headGroup, makeTaperedPlate(0.22, 0.055, 0.20, 0.08, 0.015), 0x2b2f39, { pos: [0, 0.42, 0.382], rot: [-0.14, 0, 0], finish: 'armor', outline: false });
    // Occhi affilati verde lime CURVI inclinati verso l'alto (seguono la curva della visiera!)
    [-1, 1].forEach(s => {
      addToonMesh(anim.headGroup, makeBeveledBox(0.20, 0.105, 0.042, 0.028, 0.008), 0x111720, { pos: [s * 0.138, 0.362, 0.370], rot: [0, s * 0.38, s * 0.30], finish: 'matte', outline: false, isBodyPart: false });
      addToonMesh(anim.headGroup, makeBeveledBox(0.165, 0.075, 0.042, 0.022, 0.008), 0xa8fc68, { pos: [s * 0.140, 0.362, 0.382], rot: [0, s * 0.38, s * 0.30], emissive: 0x94f84e, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
      addToonMesh(anim.headGroup, makeBeveledBox(0.092, 0.038, 0.032, 0.012, 0.004), 0xf4ffd4, { pos: [s * 0.142, 0.362, 0.394], rot: [0, s * 0.38, s * 0.30], emissive: 0xeeffb8, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false });
      addGlowSprite(anim.headGroup, PROC_TEX.glowGreen, 0.36, [s * 0.148, 0.364, 0.435]);
    });
    // Mascella / mento corazzato scuro affilato + capsule orecchie argento
    addToonMesh(anim.headGroup, makeTaperedPlate(0.38, 0.20, 0.21, 0.20, 0.032), 0x333742, { pos: [0, 0.155, 0.275], finish: 'armor' });
    addToonMesh(anim.headGroup, makeTaperedPlate(0.16, 0.10, 0.12, 0.08, 0.015), 0x474c58, { pos: [0, 0.15, 0.36], finish: 'metal', outline: false });
    [-1, 1].forEach(s => {
      addToonMesh(anim.headGroup, getCachedGeo('spd_ear', () => new THREE.CylinderGeometry(0.148, 0.148, 0.115, 14)), 0xa8b2be, { pos: [s * 0.365, 0.35, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
      addToonMesh(anim.headGroup, getCachedGeo('spd_ear_in', () => new THREE.CylinderGeometry(0.088, 0.088, 0.135, 12)), 0x323642, { pos: [s * 0.375, 0.35, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false });
    });

    // Spalle antracite + bulloni frontali argento incassati + bicipiti argento chiaro
    anim.shoulderL.position.set(-0.54, 1.68, 0);
    anim.shoulderR.position.set(0.54, 1.68, 0);
    [-1, 1].forEach(side => {
      const sh = side < 0 ? anim.shoulderL : anim.shoulderR;
      addToonMesh(sh, getCachedGeo('spd_sh_joint', () => new THREE.SphereGeometry(0.14, 10, 10)), 0x222630, { pos: [-side * 0.05, -0.02, 0], finish: 'metal', outline: false });
      addToonMesh(sh, makeBeveledBox(0.33, 0.25, 0.39, 0.09, 0.042), 0x3c404b, { pos: [side * 0.03, 0.06, 0], rot: [0, 0, -side * 0.22], finish: 'armor' });
      addToonMesh(sh, getCachedGeo('spd_sh_bolt', () => new THREE.CylinderGeometry(0.078, 0.078, 0.06, 14)), 0x98a4b2, { pos: [-side * 0.04, -0.02, 0.185], rot: [Math.PI / 2, 0, 0], finish: 'metal', outlineWidth: 0.014 });
      addToonMesh(sh, makeBeveledBox(0.09, 0.02, 0.03, 0.005, 0.002), 0x232730, { pos: [-side * 0.04, -0.02, 0.215], rot: [0, 0, 0.65], finish: 'metal', outline: false });
      addToonMesh(sh, getCachedGeo('spd_bicep', () => new THREE.CylinderGeometry(0.128, 0.112, 0.43, 14)), 0xacb8c5, { pos: [side * 0.02, -0.25, 0], texName: 'metalPanel', finish: 'metal' });
      const sock = side < 0 ? sockets.socket_arm_L : sockets.socket_arm_R;
      sock.position.set(side * 0.02, -0.52, 0);
      sh.add(sock);
      addPomello(sock, 0.15);
    });

    // Cosce slanciate antracite + pomelli ginocchia
    anim.hipL.position.set(-0.22, 0.72, 0);
    anim.hipR.position.set(0.22, 0.72, 0);
    [-1, 1].forEach(side => {
      const hip = side < 0 ? anim.hipL : anim.hipR;
      addToonMesh(hip, getCachedGeo('spd_hip_ball', () => new THREE.SphereGeometry(0.12, 10, 10)), 0x1e222b, { pos: [0, -0.02, 0], finish: 'metal', outline: false });
      addToonMesh(hip, makeTaperedPlate(0.29, 0.22, 0.48, 0.31, 0.045), 0xffffff, { pos: [0, -0.22, 0], texName: 'speedsterHex', finish: 'armor' });
      addToonMesh(hip, makeBeveledBox(0.065, 0.35, 0.06, 0.02, 0.01), 0x5c6372, { pos: [0, -0.22, 0.145], finish: 'metal', outline: false });
      const sock = side < 0 ? sockets.socket_leg_L : sockets.socket_leg_R;
      sock.position.set(0, -0.52, 0);
      hip.add(sock);
      addPomello(sock, 0.15);
    });
    }
  } else if (heroKey === 'kat') {
    const katGlb = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots.kat) || null;
    const useKatUnified = !!(katGlb && katGlb.unified && GLB_CACHE.has(katGlb.unified));
    anim.isGlbHero = useKatUnified;

    if (useKatUnified) {
      buildUnifiedGlbHero('kat', katGlb.unified, upperBody, lowerBody, anim, sockets);
    } else {
      // Fallback procedurale felino se herobot_kat.glb non è ancora caricato
      addToonMesh(upperBody, makeTaperedPlate(0.84, 0.56, 0.64, 0.46, 0.05), 0x312e47, { pos: [0, 1.50, 0], texName: 'speedsterHex', finish: 'armor' });
      addToonMesh(lowerBody, makeTaperedPlate(0.60, 0.34, 0.30, 0.42, 0.045), 0x26233a, { pos: [0, 0.80, 0], finish: 'armor' });
      sockets.socket_core.position.set(0, 1.46, 0.27);
      upperBody.add(sockets.socket_core);
      sockets.socket_back.position.set(0, 1.52, -0.27);
      upperBody.add(sockets.socket_back);
      anim.headGroup.position.set(0, 1.94, 0);
      addToonMesh(anim.headGroup, getCachedGeo('kat_fb_head', () => new THREE.SphereGeometry(0.35, 16, 14)), 0x3b3854, { pos: [0, 0.34, 0], finish: 'armor' });
      [-1, 1].forEach(s => {
        addToonMesh(anim.headGroup, getCachedGeo('kat_fb_ear', () => new THREE.ConeGeometry(0.11, 0.28, 4)), 0x2d2b42, { pos: [s * 0.22, 0.68, 0], rot: [0, 0, -s * 0.24], finish: 'armor' });
        addToonMesh(anim.headGroup, makeBeveledBox(0.16, 0.075, 0.045, 0.02, 0.008), 0xf472b6, { pos: [s * 0.135, 0.36, 0.32], rot: [0, s * 0.24, s * 0.22], emissive: 0xec4899, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
      });
      anim.shoulderL.position.set(-0.54, 1.68, 0);
      anim.shoulderR.position.set(0.54, 1.68, 0);
      [-1, 1].forEach(side => {
        const sh = side < 0 ? anim.shoulderL : anim.shoulderR;
        addToonMesh(sh, getCachedGeo('kat_fb_bicep', () => new THREE.CylinderGeometry(0.125, 0.11, 0.43, 12)), 0x3b3854, { pos: [side * 0.02, -0.25, 0], finish: 'metal' });
        const sock = side < 0 ? sockets.socket_arm_L : sockets.socket_arm_R;
        sock.position.set(side * 0.02, -0.52, 0);
        sh.add(sock);
        addPomello(sock, 0.15);
      });
      anim.hipL.position.set(-0.22, 0.72, 0);
      anim.hipR.position.set(0.22, 0.72, 0);
      [-1, 1].forEach(side => {
        const hip = side < 0 ? anim.hipL : anim.hipR;
        addToonMesh(hip, makeTaperedPlate(0.29, 0.22, 0.48, 0.31, 0.045), 0x312e47, { pos: [0, -0.22, 0], finish: 'armor' });
        const sock = side < 0 ? sockets.socket_leg_L : sockets.socket_leg_R;
        sock.position.set(0, -0.52, 0);
        hip.add(sock);
        addPomello(sock, 0.15);
      });
    }
  } else {
    const tankGlb = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.herobots && MODEL_REGISTRY.herobots.tank) || null;
    const useTankUnified = !!(tankGlb && tankGlb.unified && GLB_CACHE.has(tankGlb.unified));
    const useTankGlb = useTankUnified || !!(tankGlb && GLB_CACHE.has(tankGlb.head) && GLB_CACHE.has(tankGlb.torso) && GLB_CACHE.has(tankGlb.arm) && GLB_CACHE.has(tankGlb.thigh));
    anim.isGlbHero = useTankGlb;

    if (useTankUnified) {
      buildUnifiedGlbHero('tank', tankGlb.unified, upperBody, lowerBody, anim, sockets);
    } else if (useTankGlb) {
      buildGlbHeroParts('tank', tankGlb, upperBody, lowerBody, anim, sockets);
    } else {
    // =====================================================================
    // HEROBOT TANK (V3 MAX) — Cranio bronzo scolpito con sopracciglia e
    // mascella corazzata, petto e spallacci multi-strato avorio con viti,
    // pettorina salopette sagomata ardesia, bretelle con VERE fibbie vuote
    // dorate e rivetti, cosce massicce ardesia
    // =====================================================================
    // Inner dark bronze-steel frame (contact AO at shoulders & waist)
    addToonMesh(upperBody, getCachedGeo('tank_inner_core', () => new THREE.CylinderGeometry(0.46, 0.40, 0.96, 14)), 0x3b2d24, { pos: [0, 1.44, 0], finish: 'metal', outline: false });

    // Petto superiore avorio caldo + colletto curvo corazzato avorio
    addToonMesh(upperBody, makeTaperedPlate(1.44, 1.20, 0.74, 0.80, 0.068), 0xffffff, { pos: [0, 1.66, 0], texName: 'tankIvory', finish: 'armor' });
    addToonMesh(upperBody, makeCurvedPatch('tank_collar_v3', 0.47, Math.PI * 1.62, 0.24, 0.11, 16, 0.02, 1.06), 0xf3e5ca, { pos: [0, 2.04, 0.02], rot: [0, Math.PI, 0], finish: 'armor' });
    // Fianchi bronzo-scuro sotto la salopette
    addToonMesh(upperBody, makeTaperedPlate(1.18, 0.96, 0.56, 0.74, 0.05), 0x6b5141, { pos: [0, 1.18, 0], finish: 'metal' });

    // Pettorina salopette sagomata esattamente come il concept (con angoli superiori smussati per le fibbie!)
    const tankBibGeo = makeExtrudedShape('tank_bib_v3', (sh) => {
      sh.moveTo(-0.56, -0.25);
      sh.lineTo(0.56, -0.25);
      sh.lineTo(0.49, 0.15);
      sh.lineTo(0.34, 0.25);
      sh.lineTo(-0.34, 0.25);
      sh.lineTo(-0.49, 0.15);
      sh.closePath();
    }, 0.17, 0.032);
    addToonMesh(upperBody, tankBibGeo, 0xffffff, { pos: [0, 1.38, 0.39], texName: 'tankSalopette', finish: 'armor' });
    // 3 fasce addominali ardesia a gradoni
    addToonMesh(upperBody, makeTaperedPlate(0.98, 0.86, 0.16, 0.81, 0.032), 0x626f82, { pos: [0, 1.15, 0.04], finish: 'armor' });
    addToonMesh(upperBody, makeTaperedPlate(0.86, 0.77, 0.15, 0.77, 0.03), 0x525e70, { pos: [0, 1.01, 0.03], finish: 'armor' });
    addToonMesh(upperBody, makeTaperedPlate(1.14, 1.02, 0.68, 0.18, 0.04), 0xffffff, { pos: [0, 1.32, -0.37], texName: 'tankSalopette', finish: 'armor' });

    // Bretelle ardesia sagomate sulle spalle + doppie VERE fibbie/ganci dorati vuoti + rivetti ottone!
    [-1, 1].forEach(side => {
      const sx = side * 0.38;
      addToonMesh(upperBody, makeBeveledBox(0.195, 0.56, 0.105, 0.03, 0.018), 0x5f6b7d, { pos: [sx, 1.79, 0.405], rot: [0.08, 0, -side * 0.06], finish: 'armor' });
      addToonMesh(upperBody, makeBeveledBox(0.195, 0.115, 0.88, 0.03, 0.018), 0x5f6b7d, { pos: [sx, 2.04, 0.01], finish: 'armor' });
      addToonMesh(upperBody, makeBeveledBox(0.195, 0.56, 0.105, 0.03, 0.018), 0x5f6b7d, { pos: [sx, 1.79, -0.39], rot: [-0.06, 0, -side * 0.05], finish: 'armor' });
      // Passante dorato superiore vuoto
      addToonMesh(upperBody, makeBuckleFrameGeo('tank_g_slide', 0.25, 0.095, 0.095, 0.030), 0xd4ac56, { pos: [sx, 1.79, 0.45], finish: 'gold', outlineWidth: 0.015 });
      // Gancio/fibbia inferiore dorata vuota + rivetto circolare dorato agganciato alla pettorina
      addToonMesh(upperBody, makeBuckleFrameGeo('tank_g_clasp', 0.24, 0.15, 0.095, 0.036), 0xd4ac56, { pos: [sx, 1.58, 0.462], finish: 'gold', outlineWidth: 0.015 });
      addToonMesh(upperBody, getCachedGeo('tank_rivet', () => new THREE.CylinderGeometry(0.052, 0.052, 0.065, 12)), 0xe8c574, { pos: [sx, 1.54, 0.492], rot: [Math.PI / 2, 0, 0], finish: 'gold', outlineWidth: 0.013 });
      addToonMesh(upperBody, getCachedGeo('tank_rivet_in', () => new THREE.CylinderGeometry(0.025, 0.025, 0.07, 8)), 0x5e4a22, { pos: [sx, 1.54, 0.495], rot: [Math.PI / 2, 0, 0], finish: 'metal', outline: false });
    });

    // Cintura corazzata segmentata + bacino ardesia bluastro
    addToonMesh(lowerBody, makeBeveledBox(1.18, 0.24, 0.77, 0.07, 0.04), 0xffffff, { pos: [0, 0.85, 0], texName: 'tankSalopette', finish: 'armor' });
    addToonMesh(lowerBody, makeTaperedPlate(0.48, 0.30, 0.36, 0.73, 0.045), 0x566274, { pos: [0, 0.72, 0.05], finish: 'armor' });
    [-1, 1].forEach(side => {
      addToonMesh(lowerBody, makeBeveledBox(0.27, 0.20, 0.15, 0.04, 0.02), 0x6e7b8f, { pos: [side * 0.39, 0.85, 0.36], rot: [0, side * 0.18, 0], finish: 'armor' });
    });

    // Socket Nucleo e Schiena
    sockets.socket_core.position.set(0, 1.35, 0.49);
    upperBody.add(sockets.socket_core);
    addToonMesh(sockets.socket_core, getCachedGeo('sock_hex_l', () => new THREE.CylinderGeometry(0.23, 0.24, 0.10, 6)), 0x252e3d, { rot: [Math.PI / 2, 0, 0], finish: 'metal', isBodyPart: false });
    sockets.socket_back.position.set(0, 1.64, -0.46);
    upperBody.add(sockets.socket_back);

    // Testa corazzata in bronzo caldo scolpita (cranio + arcata sopracciliare + maschera facciale + pistoni collo)
    anim.headGroup.position.set(0, 2.08, 0.04);
    addToonMesh(anim.headGroup, getCachedGeo('tank_neck', () => new THREE.CylinderGeometry(0.24, 0.29, 0.24, 14)), 0x523c30, { pos: [0, 0.05, 0], finish: 'metal' });
    [-0.15, 0.15].forEach(nx => {
      addToonMesh(anim.headGroup, getCachedGeo('tank_piston', () => new THREE.CylinderGeometry(0.048, 0.048, 0.23, 10)), 0x7f604d, { pos: [nx, 0.07, 0.17], finish: 'metal', outline: false });
    });
    const tankSkullGeo = makeLatheProfile('tank_skull_v3', [
      [0.02, 0.08], [0.22, 0.10], [0.285, 0.22], [0.335, 0.38],
      [0.335, 0.54], [0.28, 0.67], [0.16, 0.745], [0.02, 0.77]
    ], 20, (x, y, z) => [x * 0.97, y, z * 1.03]);
    addToonMesh(anim.headGroup, tankSkullGeo, 0xffffff, { pos: [0, 0, 0], texName: 'tankBronze', finish: 'metal' });
    // Arcata sopracciliare + placca centrale fronte + mascella scolpita a placche
    addToonMesh(anim.headGroup, makeCurvedPatch('tank_brow_v3', 0.33, 1.32, 0.11, 0.06, 12, 0.015), 0xa8846d, { pos: [0, 0.49, 0.02], finish: 'metal' });
    addToonMesh(anim.headGroup, makeTaperedPlate(0.46, 0.34, 0.29, 0.23, 0.04), 0x8b6954, { pos: [0, 0.22, 0.205], finish: 'metal' });
    addToonMesh(anim.headGroup, makeTaperedPlate(0.28, 0.21, 0.16, 0.12, 0.022), 0xa17e67, { pos: [0, 0.17, 0.285], finish: 'metal' });
    addToonMesh(anim.headGroup, makeBeveledBox(0.18, 0.07, 0.08, 0.02, 0.01), 0x694d3c, { pos: [0, 0.10, 0.315], finish: 'metal', outline: false });
    [-1, 1].forEach(s => {
      addToonMesh(anim.headGroup, getCachedGeo('tank_ear', () => new THREE.CylinderGeometry(0.115, 0.115, 0.095, 12)), 0x7b5c49, { pos: [s * 0.335, 0.36, 0.01], rot: [0, 0, Math.PI / 2], finish: 'metal' });
      addToonMesh(anim.headGroup, getCachedGeo('tank_ear_in', () => new THREE.CylinderGeometry(0.065, 0.065, 0.11, 10)), 0x453328, { pos: [s * 0.345, 0.36, 0.01], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false });
    });
    // Visiera curva scura e occhi ciano brillanti
    addToonMesh(anim.headGroup, makeCurvedPatch('tank_visor_bg', 0.33, 1.28, 0.14, 0.055, 10, 0.01), 0x0e1522, { pos: [0, 0.39, 0.01], finish: 'matte', outline: false, isBodyPart: false });
    [-1, 1].forEach(s => {
      addToonMesh(anim.headGroup, makeBeveledBox(0.165, 0.075, 0.052, 0.022, 0.008), 0x5ce8ff, { pos: [s * 0.128, 0.39, 0.336], rot: [0, s * 0.24, s * 0.12], emissive: 0x38e8ff, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
      addToonMesh(anim.headGroup, makeBeveledBox(0.095, 0.038, 0.036, 0.01, 0.004), 0xebfeff, { pos: [s * 0.128, 0.39, 0.350], rot: [0, s * 0.24, s * 0.12], emissive: 0xd0fbff, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false });
      addGlowSprite(anim.headGroup, PROC_TEX.glowCyan, 0.38, [s * 0.132, 0.39, 0.405]);
    });

    // Enormi spallacci corazzati multi-strato avorio con viti incassate + bicipiti bronzo + pomelli pesanti
    anim.shoulderL.position.set(-0.94, 1.78, 0);
    anim.shoulderR.position.set(0.94, 1.78, 0);
    [-1, 1].forEach(side => {
      const sh = side < 0 ? anim.shoulderL : anim.shoulderR;
      // Snodo spalla meccanico scuro visibile sotto lo spallaccio
      addToonMesh(sh, getCachedGeo('tank_sh_joint', () => new THREE.CylinderGeometry(0.19, 0.19, 0.26, 14)), 0x3b4454, { pos: [-side * 0.12, -0.07, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
      addToonMesh(sh, getCachedGeo('tank_sh_ring', () => new THREE.CylinderGeometry(0.12, 0.12, 0.28, 12)), 0x6f7c8e, { pos: [-side * 0.12, -0.07, 0], rot: [0, 0, Math.PI / 2], finish: 'metal', outline: false });
      // Guscio principale spallaccio avorio + seconda piastra superiore rialzata + vite frontale a taglio
      addToonMesh(sh, getCachedGeo('tank_pauldron', () => new THREE.SphereGeometry(0.47, 18, 14)), 0xffffff, { pos: [side * 0.06, 0.09, 0], scale: [1.06, 0.94, 1.12], texName: 'tankIvory', finish: 'armor' });
      addToonMesh(sh, makeBeveledBox(0.46, 0.18, 0.58, 0.07, 0.032), 0xf9f0dc, { pos: [side * 0.10, 0.30, 0], rot: [0, 0, -side * 0.34], finish: 'armor' });
      addToonMesh(sh, makeCurvedPatch('tank_paul_rim', 0.46, 1.55, 0.11, 0.07, 12, 0.015), 0xdac8a6, { pos: [side * 0.06, -0.08, 0], rot: [0, side * Math.PI * 0.5, 0], finish: 'armor' });
      addToonMesh(sh, getCachedGeo('tank_sh_bolt', () => new THREE.CylinderGeometry(0.078, 0.078, 0.065, 14)), 0x657080, { pos: [side * 0.04, 0.06, 0.455], rot: [Math.PI / 2, 0, 0], finish: 'metal', outlineWidth: 0.014 });
      addToonMesh(sh, makeBeveledBox(0.095, 0.022, 0.03, 0.005, 0.002), 0x202530, { pos: [side * 0.04, 0.06, 0.488], rot: [0, 0, 0.6], finish: 'metal', outline: false });
      // Bicipite massiccio bronzo con piastra protettiva esterna
      addToonMesh(sh, getCachedGeo('tank_bicep', () => new THREE.CylinderGeometry(0.255, 0.225, 0.50, 14)), 0xffffff, { pos: [side * 0.08, -0.32, 0], texName: 'tankBronze', finish: 'metal' });
      addToonMesh(sh, makeBeveledBox(0.32, 0.27, 0.33, 0.055, 0.028), 0x8d6c57, { pos: [side * 0.13, -0.30, 0.08], finish: 'metal' });
      const sock = side < 0 ? sockets.socket_arm_L : sockets.socket_arm_R;
      sock.position.set(side * 0.08, -0.68, 0);
      sh.add(sock);
      addPomello(sock, 0.23);
    });

    // Cosce massicce ardesia bluastro + ginocchiere smussate + pomelli
    anim.hipL.position.set(-0.37, 0.70, 0);
    anim.hipR.position.set(0.37, 0.70, 0);
    [-1, 1].forEach(side => {
      const hip = side < 0 ? anim.hipL : anim.hipR;
      addToonMesh(hip, getCachedGeo('tank_hip_ball', () => new THREE.SphereGeometry(0.20, 12, 10)), 0x2c3442, { pos: [0, -0.02, 0], finish: 'metal', outline: false });
      addToonMesh(hip, makeTaperedPlate(0.49, 0.41, 0.50, 0.49, 0.06), 0xffffff, { pos: [0, -0.22, 0], rot: [0, 0, -side * 0.05], texName: 'tankSalopette', finish: 'armor' });
      addToonMesh(hip, makeBeveledBox(0.31, 0.17, 0.10, 0.035, 0.02), 0x727f92, { pos: [0, -0.34, 0.225], finish: 'armor' });
      const sock = side < 0 ? sockets.socket_leg_L : sockets.socket_leg_R;
      sock.position.set(0, -0.52, 0);
      hip.add(sock);
      addPomello(sock, 0.22);
    });
    }
  }

  // Attach MODs (Braccio SX, Braccio DX, Gambe, Nucleo)
  attachArmMod3D(sockets.socket_arm_L, loadout.leftArm, -1, anim);
  attachArmMod3D(sockets.socket_arm_R, loadout.rightArm, 1, anim);
  attachLegMod3D(sockets.socket_leg_L, loadout.legs, -1, anim);
  attachLegMod3D(sockets.socket_leg_R, loadout.legs, 1, anim);
  attachCoreMod3D(sockets.socket_core, sockets.socket_back, loadout.core, anim);

  bodyGroup.traverse(o => {
    if (o.isMesh && !o.userData.isOutline && o.userData.isBodyPart) {
      anim.bodyMeshes.push(o);
      if (teamColorHex !== null) o.castShadow = true;
    }
  });

  const nameplateAnchor = new THREE.Object3D();
  const anchorY = (anim.isUnifiedGlbHero && typeof anim.unifiedNameplateY === 'number')
    ? anim.unifiedNameplateY
    : (heroKey === 'base' ? (anim.isGlbHero ? 1.54 : 1.48) : ((heroKey === 'speedster' || heroKey === 'kat') ? (anim.isGlbHero ? 1.46 : 1.32) : (anim.isGlbHero ? 1.04 : 1.00)));
  nameplateAnchor.position.set(0, anchorY, 0);
  anim.headGroup.add(nameplateAnchor);
  anim.nameplateAnchor = nameplateAnchor;
  bodyGroup.position.y = anim.hasLegs ? 0.62 : 0.92;

  const scale3d = (CHARACTERS[charId] && CHARACTERS[charId].scale3d) || 1.0;
  root.scale.setScalar(scale3d);
  applyGlbCalibrationToAnim(anim);
  return anim;
}

function attachArmMod3D(socket, modId, side, anim) {
  if (!modId || modId === 'none') return;

  // Modelli 3D .GLB per MOD braccia (calibrati da GLB_CALIBRATION)
  const armGlbUrl = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.arms && MODEL_REGISTRY.arms[modId]) || null;
  if (armGlbUrl && GLB_CACHE.has(armGlbUrl)) {
    const g = new THREE.Group();
    g.position.set(0, 0, 0);
    // Compensa l'inclinazione del braccio in mira (-0.44) così la canna (+Z) spara perfettamente orizzontale
    g.rotation.x = 0.44;
    socket.add(g);

    const mesh = addGlbPart(g, armGlbUrl, {});
    const isPinkFlash = (modId === 'feral_claw' || modId === 'whiplash');
    const isCyanFlash = (modId === 'pulse_rifle' || modId === 'triple' || modId === 'charged_fist');
    const flashTex = isPinkFlash ? (PROC_TEX.glowPink || PROC_TEX.glowPurple) : (isCyanFlash ? (PROC_TEX.glowCyan || PROC_TEX.glowOrange) : (PROC_TEX.muzzleStar || PROC_TEX.glowOrange));
    const flash = addGlowSprite(g, flashTex, 0.92, [0, 0.12, 0.85]);
    flash.visible = false;
    if (side < 0) {
      anim.muzzleL = flash;
      if (anim._cal) anim._cal.armModL = { modId, side, group: g, mesh, muzzle: flash };
    } else {
      anim.muzzleR = flash;
      if (anim._cal) anim._cal.armModR = { modId, side, group: g, mesh, muzzle: flash };
    }
    return;
  }

  const g = new THREE.Group();
  g.position.set(0, -0.02, 0.02);
  g.rotation.x = -Math.PI * 0.44;
  socket.add(g);

  // Collare di aggancio meccanico HD attorno al pomello
  addToonMesh(g, getCachedGeo('arm_cuff', () => new THREE.CylinderGeometry(0.21, 0.23, 0.17, 14)), 0x2a3342, { pos: [0, -0.06, 0], finish: 'metal' });
  addToonMesh(g, getCachedGeo('arm_cuff_rim', () => new THREE.CylinderGeometry(0.24, 0.24, 0.055, 14)), 0x626e80, { pos: [0, -0.14, 0], finish: 'metal' });

  let muzzleY = -0.84;
  if (modId === 'blaster') {
    addToonMesh(g, makeBeveledBox(0.32, 0.46, 0.34, 0.06, 0.03), 0x1688d4, { pos: [0, -0.35, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.14, 0.38, 0.09, 0.02, 0.015), 0x3b4758, { pos: [0, -0.36, -0.18], finish: 'metal' });
    [-1, 1].forEach(s => {
      addToonMesh(g, makeBeveledBox(0.05, 0.22, 0.12, 0.015, 0.008), 0x38e8ff, { pos: [s * 0.165, -0.35, 0], emissive: 0x38e8ff, emissiveIntensity: 0.80, finish: 'glow', outline: false, isBodyPart: false });
    });
    addToonMesh(g, getCachedGeo('bl_shroud', () => new THREE.CylinderGeometry(0.12, 0.15, 0.24, 14)), 0x3d495b, { pos: [0, -0.65, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('bl_ring', () => new THREE.CylinderGeometry(0.148, 0.148, 0.07, 14)), 0x202836, { pos: [0, -0.74, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('bl_tip', () => new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12)), 0x5ce8ff, { pos: [0, -0.79, 0], emissive: 0x38e8ff, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
  } else if (modId === 'pulse_rifle') {
    addToonMesh(g, makeBeveledBox(0.28, 0.54, 0.30, 0.05, 0.03), 0xedf2f7, { pos: [0, -0.38, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.32, 0.26, 0.22, 0.04, 0.02), 0x12b380, { pos: [0, -0.35, 0.05], finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.20, 0.14, 0.08, 0.02, 0.01), 0x4ef5b8, { pos: [0, -0.35, 0.16], emissive: 0x10b981, emissiveIntensity: 0.88, finish: 'glow', outline: false, isBodyPart: false });
    addToonMesh(g, makeBeveledBox(0.22, 0.075, 0.12, 0.02, 0.01), 0x384354, { pos: [0, -0.78, 0], finish: 'metal' });
    [-0.072, 0.072].forEach(bx => {
      addToonMesh(g, getCachedGeo('pr_bar', () => new THREE.CylinderGeometry(0.048, 0.052, 0.40, 12)), 0x455366, { pos: [bx, -0.76, 0], finish: 'metal' });
      addToonMesh(g, getCachedGeo('pr_tip', () => new THREE.CylinderGeometry(0.042, 0.042, 0.08, 10)), 0x4ef5b8, { pos: [bx, -0.97, 0], emissive: 0x34d399, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
    });
    muzzleY = -1.02;
  } else if (modId === 'minigun') {
    addToonMesh(g, makeBeveledBox(0.36, 0.38, 0.36, 0.06, 0.03), 0xf09a1a, { pos: [0, -0.31, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, getCachedGeo('mg_drum', () => new THREE.CylinderGeometry(0.165, 0.165, 0.22, 14)), 0x3a4556, { pos: [side * 0.24, -0.31, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
    addToonMesh(g, getCachedGeo('mg_drumcap', () => new THREE.CylinderGeometry(0.105, 0.105, 0.24, 12)), 0xe2b144, { pos: [side * 0.24, -0.31, 0], rot: [0, 0, Math.PI / 2], finish: 'gold', outline: false });
    const barrelCluster = new THREE.Group();
    barrelCluster.position.set(0, -0.69, 0);
    g.add(barrelCluster);
    for (let bi = 0; bi < 6; bi++) {
      const ang = (bi / 6) * Math.PI * 2;
      addToonMesh(barrelCluster, getCachedGeo('mg_bar', () => new THREE.CylinderGeometry(0.032, 0.032, 0.56, 8)), 0x5c6b7e, { pos: [Math.cos(ang) * 0.088, 0, Math.sin(ang) * 0.088], finish: 'metal', outlineWidth: 0.012 });
    }
    addToonMesh(barrelCluster, getCachedGeo('mg_clamp', () => new THREE.CylinderGeometry(0.148, 0.148, 0.065, 14)), 0xf5c42e, { pos: [0, -0.16, 0], finish: 'gold' });
    addToonMesh(barrelCluster, getCachedGeo('mg_clamp2', () => new THREE.CylinderGeometry(0.148, 0.148, 0.055, 14)), 0x262e3d, { pos: [0, 0.12, 0], finish: 'metal' });
    if (side < 0) anim.minigunBarrelsL.push(barrelCluster);
    else anim.minigunBarrelsR.push(barrelCluster);
    muzzleY = -1.00;
  } else if (modId === 'triple') {
    addToonMesh(g, makeTaperedPlate(0.32, 0.44, 0.42, 0.28, 0.04), 0x8b35ea, { pos: [0, -0.32, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, getCachedGeo('tr_core', () => new THREE.OctahedronGeometry(0.105, 0)), 0xf0abfc, { pos: [0, -0.32, 0.145], emissive: 0xe879f9, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
    [-0.16, 0, 0.16].forEach((px, idx) => {
      const rotZ = (idx - 1) * 0.24;
      addToonMesh(g, makeBeveledBox(0.085, 0.34, 0.13, 0.02, 0.012), 0x3b4758, { pos: [px, -0.62, 0], rot: [0, 0, rotZ], finish: 'metal' });
      addToonMesh(g, getCachedGeo('tr_orb', () => new THREE.SphereGeometry(0.068, 12, 10)), 0xf5b8ff, { pos: [px * 1.36, -0.79, 0], emissive: 0xe879f9, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
    });
  } else if (modId === 'cannon') {
    addToonMesh(g, makeBeveledBox(0.44, 0.50, 0.42, 0.06, 0.035), 0xd93829, { pos: [0, -0.36, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.46, 0.18, 0.44, 0.04, 0.02), 0xffffff, { pos: [0, -0.44, 0], texName: 'hazard', finish: 'armor' });
    [-1, 1].forEach(s => {
      addToonMesh(g, getCachedGeo('cn_pist', () => new THREE.CylinderGeometry(0.045, 0.045, 0.42, 10)), 0x9aa6b5, { pos: [s * 0.23, -0.60, 0], finish: 'metal' });
    });
    addToonMesh(g, getCachedGeo('cn_bar', () => new THREE.CylinderGeometry(0.19, 0.23, 0.44, 16)), 0x414d5f, { pos: [0, -0.74, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('cn_muzz', () => new THREE.CylinderGeometry(0.255, 0.245, 0.16, 16)), 0x222936, { pos: [0, -0.96, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('cn_glow', () => new THREE.CylinderGeometry(0.145, 0.145, 0.08, 14)), 0xfb923c, { pos: [0, -1.03, 0], emissive: 0xf97316, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
    muzzleY = -1.10;
  } else if (modId === 'bomber') {
    addToonMesh(g, getCachedGeo('bm_body', () => new THREE.CylinderGeometry(0.26, 0.22, 0.54, 16)), 0xf0741a, { pos: [0, -0.40, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, getCachedGeo('bm_band', () => new THREE.CylinderGeometry(0.278, 0.278, 0.12, 16)), 0x384254, { pos: [0, -0.36, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('bm_rim', () => new THREE.CylinderGeometry(0.288, 0.288, 0.13, 16)), 0x212836, { pos: [0, -0.68, 0], finish: 'metal' });
    addToonMesh(g, getCachedGeo('bm_orb', () => new THREE.SphereGeometry(0.17, 14, 12)), 0xfacc15, { pos: [0, -0.73, 0], emissive: 0xf59e0b, emissiveIntensity: 0.92, finish: 'glow', outline: false, isBodyPart: false });
    muzzleY = -0.84;
  } else if (modId === 'charged_fist') {
    addToonMesh(g, makeBeveledBox(0.36, 0.42, 0.36, 0.06, 0.03), 0x3d3b3f, { pos: [0, -0.34, 0], texName: 'metalPanel', finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.46, 0.42, 0.44, 0.08, 0.04), 0x693c28, { pos: [0, -0.70, 0], texName: 'tankBronze', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.38, 0.14, 0.14, 0.03, 0.015), 0x38e8ff, { pos: [0, -0.90, 0], emissive: 0x38e8ff, emissiveIntensity: 0.95, finish: 'glow', outline: false, isBodyPart: false });
    muzzleY = -0.98;
  } else if (modId === 'feral_claw') {
    addToonMesh(g, makeBeveledBox(0.30, 0.42, 0.30, 0.06, 0.03), 0x312e47, { pos: [0, -0.35, 0], texName: 'metalPanel', finish: 'armor' });
    [-0.10, 0, 0.10].forEach(cx => {
      addToonMesh(g, getCachedGeo('fc_blade', () => new THREE.ConeGeometry(0.042, 0.44, 6)), 0xf472b6, { pos: [cx, -0.76, 0], rot: [Math.PI, 0, 0], emissive: 0xec4899, emissiveIntensity: 0.92, finish: 'glow', outline: false, isBodyPart: false });
    });
    muzzleY = -0.94;
  } else if (modId === 'whiplash') {
    addToonMesh(g, makeBeveledBox(0.28, 0.46, 0.28, 0.05, 0.025), 0x312e47, { pos: [0, -0.36, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, getCachedGeo('wl_tip', () => new THREE.CylinderGeometry(0.075, 0.10, 0.28, 12)), 0xd946ef, { pos: [0, -0.72, 0], emissive: 0xd946ef, emissiveIntensity: 0.92, finish: 'glow', outline: false, isBodyPart: false });
    muzzleY = -0.90;
  }

  const flash = addGlowSprite(g, PROC_TEX.muzzleStar || PROC_TEX.glowOrange, 0.98, [0, muzzleY, 0]);
  flash.visible = false;
  if (side < 0) anim.muzzleL = flash; else anim.muzzleR = flash;
}

function attachLegMod3D(socket, modId, side, anim) {
  if (!modId || modId === 'none') return;
  const g = new THREE.Group();
  socket.add(g);

  // Modelli 3D .GLB per MOD gambe (calibrati da GLB_CALIBRATION)
  const legGlbUrl = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.legs && MODEL_REGISTRY.legs[modId]) || null;
  if (legGlbUrl && GLB_CACHE.has(legGlbUrl)) {
    const mesh = addGlbPart(g, legGlbUrl, {});
    if (anim._cal) {
      if (side < 0) anim._cal.legModL = { modId, side, group: g, mesh };
      else anim._cal.legModR = { modId, side, group: g, mesh };
    }
    return;
  }

  if (modId === 'dash') {
    addToonMesh(g, makeTaperedPlate(0.30, 0.26, 0.44, 0.30, 0.04), 0x627285, { pos: [0, -0.28, 0], texName: 'metalPanel', finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.32, 0.21, 0.48, 0.06, 0.03), 0x364152, { pos: [0, -0.58, 0.08], finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.34, 0.055, 0.50, 0.03, 0.01), 0x1c222e, { pos: [0, -0.68, 0.08], finish: 'matte', outline: false });
    addToonMesh(g, makeBeveledBox(0.34, 0.08, 0.18, 0.02, 0.012), 0x4ce8ff, { pos: [0, -0.52, 0.25], emissive: 0x0284c7, emissiveIntensity: 0.68, finish: 'glow', isBodyPart: false });
  } else if (modId === 'feline_paws') {
    addToonMesh(g, makeTaperedPlate(0.26, 0.20, 0.46, 0.28, 0.04), 0x312e47, { pos: [0, -0.28, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.26, 0.18, 0.48, 0.06, 0.025), 0x26233a, { pos: [0, -0.58, 0.09], finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.28, 0.06, 0.50, 0.03, 0.01), 0xec4899, { pos: [0, -0.66, 0.09], emissive: 0xec4899, emissiveIntensity: 0.72, finish: 'glow', outline: false, isBodyPart: false });
  } else if (modId === 'turbo') {
    addToonMesh(g, makeTaperedPlate(0.36, 0.32, 0.46, 0.36, 0.045), 0xf06d1a, { pos: [0, -0.28, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.38, 0.23, 0.52, 0.06, 0.03), 0x262e3d, { pos: [0, -0.58, 0.08], finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.30, 0.08, 0.18, 0.02, 0.012), 0xf5c42e, { pos: [0, -0.51, 0.26], finish: 'gold' });
    addToonMesh(g, getCachedGeo('tb_noz', () => new THREE.CylinderGeometry(0.09, 0.135, 0.26, 14)), 0xf5c42e, { pos: [0, -0.34, -0.25], rot: [0.45, 0, 0], finish: 'gold' });
    const flame = addToonMesh(g, getCachedGeo('tb_flm', () => new THREE.ConeGeometry(0.095, 0.36, 8)), 0x4ce8ff, {
      pos: [0, -0.49, -0.37], rot: [-2.7, 0, 0], emissive: 0x38e8ff, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false
    });
    anim.jetFlames.push(flame);
  } else if (modId === 'longdash') {
    addToonMesh(g, makeTaperedPlate(0.30, 0.24, 0.46, 0.32, 0.04), 0x7c3aed, { pos: [0, -0.28, 0], texName: 'metalPanel', finish: 'armor' });
    addToonMesh(g, makeBeveledBox(0.31, 0.20, 0.50, 0.06, 0.025), 0x232a38, { pos: [0, -0.58, 0.09], finish: 'metal' });
    addToonMesh(g, makeTaperedPlate(0.05, 0.08, 0.38, 0.28, 0.015), 0x4ce8ff, { pos: [side * 0.18, -0.32, -0.14], rot: [0.25, side * 0.24, 0], emissive: 0x38e8ff, emissiveIntensity: 0.76, finish: 'glow', isBodyPart: false });
  } else if (modId === 'harvesting_boots') {
    addToonMesh(g, makeTaperedPlate(0.36, 0.32, 0.46, 0.36, 0.045), 0x434a54, { pos: [0, -0.28, 0], texName: 'metalPanel', finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.38, 0.23, 0.54, 0.06, 0.03), 0x242328, { pos: [0, -0.58, 0.08], finish: 'metal' });
    addToonMesh(g, makeBeveledBox(0.30, 0.10, 0.18, 0.02, 0.012), 0x6a6053, { pos: [0, -0.52, 0.26], finish: 'armor' });
  }
}

function attachCoreMod3D(frontSock, backSock, modId, anim) {
  if (!modId || modId === 'none') return;
  const coreGlbUrl = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.cores && MODEL_REGISTRY.cores[modId]) || null;
  if (coreGlbUrl && GLB_CACHE.has(coreGlbUrl)) {
    const mesh = addGlbPart(frontSock, coreGlbUrl, { isBodyPart: true });
    if (anim._cal) {
      anim._cal.coreMod = { modId, mesh, frontSock, backSock };
    }
  } else if (modId === 'shield') {
    addToonMesh(frontSock, getCachedGeo('cr_sh_ring', () => new THREE.CylinderGeometry(0.178, 0.178, 0.07, 6)), 0x3a4658, { pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0], finish: 'metal', isBodyPart: false });
    addToonMesh(frontSock, getCachedGeo('cr_sh_core', () => new THREE.CylinderGeometry(0.125, 0.125, 0.10, 6)), 0x4ce8ff, { pos: [0, 0, 0.04], rot: [Math.PI / 2, 0, 0], emissive: 0x38e8ff, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
  } else if (modId === 'stealth') {
    addToonMesh(frontSock, getCachedGeo('cr_st_base', () => new THREE.CylinderGeometry(0.175, 0.175, 0.07, 8)), 0x252038, { pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0], finish: 'metal', isBodyPart: false });
    addToonMesh(frontSock, getCachedGeo('cr_st_gem', () => new THREE.OctahedronGeometry(0.145, 0)), 0xc084fc, { pos: [0, 0, 0.06], emissive: 0xa855f7, emissiveIntensity: 0.96, finish: 'glow', isBodyPart: false });
  } else if (modId === 'agility_plus') {
    addToonMesh(frontSock, getCachedGeo('cr_ag_base', () => new THREE.CylinderGeometry(0.175, 0.175, 0.07, 6)), 0x312e47, { pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0], finish: 'metal', isBodyPart: false });
    addToonMesh(frontSock, getCachedGeo('cr_ag_gem', () => new THREE.OctahedronGeometry(0.14, 0)), 0xf472b6, { pos: [0, 0, 0.06], emissive: 0xec4899, emissiveIntensity: 0.96, finish: 'glow', isBodyPart: false });
  } else if (modId === 'repair_core') {
    addToonMesh(frontSock, getCachedGeo('cr_rp_base', () => new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14)), 0xedf2f7, { pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0], finish: 'armor', isBodyPart: false });
    addToonMesh(frontSock, makeBeveledBox(0.24, 0.09, 0.08, 0.02, 0.01), 0x34d399, { pos: [0, 0, 0.05], emissive: 0x10b981, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
    addToonMesh(frontSock, makeBeveledBox(0.09, 0.24, 0.08, 0.02, 0.01), 0x34d399, { pos: [0, 0, 0.05], emissive: 0x10b981, emissiveIntensity: 0.96, finish: 'glow', outline: false, isBodyPart: false });
  } else if (modId === 'jetwings') {
    addToonMesh(frontSock, getCachedGeo('cr_jw_core', () => new THREE.CylinderGeometry(0.145, 0.145, 0.10, 6)), 0x38bdf8, { pos: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0], emissive: 0x0284c7, emissiveIntensity: 0.88, finish: 'glow', isBodyPart: false });
    addToonMesh(backSock, makeBeveledBox(0.58, 0.50, 0.28, 0.07, 0.03), 0x364152, { pos: [0, 0, -0.14], texName: 'metalPanel', finish: 'metal' });
    addToonMesh(backSock, makeBeveledBox(0.18, 0.36, 0.10, 0.03, 0.015), 0x38bdf8, { pos: [0, 0.02, -0.28], emissive: 0x0284c7, emissiveIntensity: 0.65, finish: 'glow', isBodyPart: false });
    [-1, 1].forEach(side => {
      const wing = new THREE.Group();
      wing.position.set(side * 0.26, 0.10, -0.20);
      backSock.add(wing);
      addToonMesh(wing, makeTaperedPlate(1.04, 0.72, 0.24, 0.08, 0.02), 0xf5c42e, { pos: [side * 0.48, 0.18, -0.06], rot: [0, -side * 0.25, side * 0.28], finish: 'gold' });
      addToonMesh(wing, makeTaperedPlate(0.78, 0.54, 0.16, 0.06, 0.015), 0x38e8ff, { pos: [side * 0.38, -0.04, -0.08], rot: [0, -side * 0.25, side * 0.12], emissive: 0x38e8ff, emissiveIntensity: 0.62, finish: 'glow', isBodyPart: false });
      addToonMesh(wing, getCachedGeo('jw_noz', () => new THREE.CylinderGeometry(0.10, 0.145, 0.28, 12)), 0x222a38, { pos: [side * 0.04, -0.24, -0.06], finish: 'metal' });
      const flame = addToonMesh(wing, getCachedGeo('jw_flm', () => new THREE.ConeGeometry(0.11, 0.46, 8)), 0x4ce8ff, {
        pos: [side * 0.04, -0.56, -0.06], rot: [Math.PI, 0, 0], emissive: 0x38e8ff, emissiveIntensity: 1.0, finish: 'glow', outline: false, isBodyPart: false
      });
      anim.jetFlames.push(flame);
      anim.wingGroups.push({ group: wing, side });
    });
  }

  // Geodesic Shield dome (always attached so spawn-shield & Scudo Impulso both display in 3D)
  const shieldGrp = new THREE.Group();
  shieldGrp.position.set(0, 1.4, 0);
  shieldGrp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide })));
  shieldGrp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.57, 1), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, wireframe: true })));
  shieldGrp.visible = false;
  anim.coreFXGroup.add(shieldGrp);
  anim.shieldMesh = shieldGrp;
}

// --- Trigger Azioni Elastiche Stile Brawl Stars (Spawn, Rinculo Busto, Danno) ---
function triggerHeroSpawnPop(anim, strength = 1.0) {
  if (!anim) return;
  anim.spawnDur = 0.48;
  anim.spawnTimer = anim.spawnDur;
  anim.spawnStrength = strength;
}

function triggerHeroShotKick(anim, side, power = 1.0) {
  if (!anim) return;
  const p = clamp(power, 0.3, 1.5);
  anim.bodyKick = Math.min(1.5, (anim.bodyKick || 0) * 0.35 + p);
  anim.bodyKickSide = (side < 0 ? -1 : 1) * Math.min(1.25, p);
}

function triggerHeroHurt(anim, attackerX, attackerY, targetX, targetY, aimYaw = 0) {
  if (!anim) return;
  anim.hurtDur = 0.24;
  anim.hurtTimer = anim.hurtDur;
  let localFwd = -1;
  let localRight = 0;
  if (typeof attackerX === 'number' && typeof attackerY === 'number' &&
      typeof targetX === 'number' && typeof targetY === 'number') {
    const dx = targetX - attackerX;
    const dz = targetY - attackerY;
    const d = Math.hypot(dx, dz);
    if (d > 1) {
      const nx = dx / d;
      const nz = dz / d;
      const sy = Math.sin(aimYaw || 0);
      const cy = Math.cos(aimYaw || 0);
      localFwd = nx * sy + nz * cy;
      localRight = nx * cy - nz * sy;
    }
  }
  anim.hurtDirZ = localFwd;
  anim.hurtDirX = localRight;
}

// Profili di movimento e personalità stile Brawl Stars per ciascun Herobot
const HERO_ANIM_PROFILES = {
  base: {
    idleSpeed: 3.15, idleBob: 0.044, idleSquash: 0.026,
    previewTilt: 0.035, previewYaw: 0.095, previewSpreadZ: 0.062,
    previewArmFlair: 0.10, previewArmL: -0.14, previewArmR: -0.05,
    strideFreq: 11.6, strideAmp: 0.62, armSwing: 0.44,
    leanFwd: 0.18, bounceH: 0.14, squashAmp: 0.088, torsoTwist: 0.20, hipRoll: 0.065
  },
  speedster: {
    idleSpeed: 4.35, idleBob: 0.060, idleSquash: 0.030,
    previewTilt: 0.115, previewYaw: 0.14, previewSpreadZ: 0.072,
    previewArmFlair: 0.14, previewArmL: -0.22, previewArmR: 0.10,
    strideFreq: 14.6, strideAmp: 0.72, armSwing: 0.56,
    leanFwd: 0.26, bounceH: 0.13, squashAmp: 0.078, torsoTwist: 0.25, hipRoll: 0.082
  },
  tank: {
    idleSpeed: 1.85, idleBob: 0.030, idleSquash: 0.024,
    previewTilt: 0.052, previewYaw: 0.06, previewSpreadZ: 0.095,
    previewArmFlair: 0.175, previewArmL: -0.06, previewArmR: -0.04,
    strideFreq: 8.8, strideAmp: 0.48, armSwing: 0.34,
    leanFwd: 0.135, bounceH: 0.11, squashAmp: 0.108, torsoTwist: 0.15, hipRoll: 0.092
  },
  kat: {
    idleSpeed: 4.0, idleBob: 0.055, idleSquash: 0.028,
    previewTilt: 0.095, previewYaw: 0.12, previewSpreadZ: 0.068,
    previewArmFlair: 0.13, previewArmL: -0.18, previewArmR: 0.08,
    strideFreq: 13.8, strideAmp: 0.68, armSwing: 0.52,
    leanFwd: 0.24, bounceH: 0.135, squashAmp: 0.082, torsoTwist: 0.23, hipRoll: 0.078
  }
};

// --- Animatore Condiviso (Stile Brawl Stars: Peso, Squash & Stretch, Personalità & Feedback Elastico) ---
function animateHerobot3D(anim, t, dt, opts = {}) {
  const isMoving = !!opts.isMoving;
  const isDashing = !!opts.isDashing;
  const isFlying = !!opts.isFlying;
  const isShielded = !!opts.isShielded;
  const isTurbo = !!opts.isTurbo;
  const isPreview = !!opts.isPreview;
  const isVictory = !!opts.isVictory;
  const isDefeat = !!opts.isDefeat;
  const firingL = !!opts.firingL;
  const firingR = !!opts.firingR;
  const stealthOn = !!opts.stealthVisual;
  const hitFlash = !!opts.hitFlash;
  const prof = HERO_ANIM_PROFILES[anim.heroKey] || HERO_ANIM_PROFILES.base;

  const baseY = anim.hasLegs
    ? (typeof anim.baseYWithLegs === 'number' ? anim.baseYWithLegs : 0.62)
    : (typeof anim.baseYNoLegs === 'number' ? anim.baseYNoLegs : 0.92);

  if (opts.calibraPose === 'neutral' || opts.calibraPose === 'aim') {
    anim.bodyGroup.position.set(0, baseY, 0);
    anim.bodyGroup.scale.set(1, 1, 1);
    anim.bodyGroup.rotation.set(0, 0, 0);
    anim.lowerBody.rotation.set(0, 0, 0);
    anim.upperBody.position.set(0, anim.upperBodyBaseY || 0, 0);
    anim.upperBody.rotation.set(0, 0, 0);
    anim.upperBody.scale.set(1, 1, 1);
    anim.headGroup.rotation.set(0, 0, 0);
    anim.hipL.rotation.set(0, 0, 0);
    anim.hipR.rotation.set(0, 0, 0);
    const armX = opts.calibraPose === 'aim' ? -0.44 : 0;
    anim.shoulderL.rotation.set(armX, 0, 0);
    anim.shoulderR.rotation.set(armX, 0, 0);
    if (anim.muzzleL) anim.muzzleL.visible = !!opts.forceMuzzle;
    if (anim.muzzleR) anim.muzzleR.visible = !!opts.forceMuzzle;
    return;
  }

  const smooth10 = Math.min(1, dt * 10);
  const smooth14 = Math.min(1, dt * 14);

  // 1. Timer reazioni elastiche (sparo, danno, spawn-hop, vittoria)
  anim.bodyKick = Math.max(0, (anim.bodyKick || 0) - dt * 6.4);
  anim.hurtTimer = Math.max(0, (anim.hurtTimer || 0) - dt);
  anim.spawnTimer = Math.max(0, (anim.spawnTimer || 0) - dt);

  const targetRun = (isMoving && !isFlying && !isVictory && !isDefeat) ? 1 : 0;
  anim.runBlend += (targetRun - (anim.runBlend || 0)) * Math.min(1, dt * 11);
  const speedMult = (isDashing || isTurbo) ? 1.52 : 1.0;
  if (anim.runBlend > 0.01) {
    anim.runPhase = (anim.runPhase || 0) + dt * prof.strideFreq * speedMult;
  }

  const targetVictory = isVictory ? 1 : 0;
  anim.victoryBlend += (targetVictory - (anim.victoryBlend || 0)) * Math.min(1, dt * 8);
  if (isVictory) {
    anim.victoryPhase = (anim.victoryPhase || 0) + dt;
  } else {
    anim.victoryPhase = 0;
  }

  // Braccia 100% Indipendenti (rinculo + mira)
  anim.recoilL = Math.max(0, anim.recoilL - dt * 5.8);
  anim.recoilR = Math.max(0, anim.recoilR - dt * 5.8);
  anim.spinL = Math.max(0, anim.spinL - dt * 2.6);
  anim.spinR = Math.max(0, anim.spinR - dt * 2.6);

  const targetAimL = (!isVictory && !isDefeat && (firingL || anim.recoilL > 0.04)) ? 1 : 0;
  const targetAimR = (!isVictory && !isDefeat && (firingR || anim.recoilR > 0.04)) ? 1 : 0;
  anim.aimL += (targetAimL - anim.aimL) * Math.min(1, dt * (targetAimL ? 20 : 8));
  anim.aimR += (targetAimR - anim.aimR) * Math.min(1, dt * (targetAimR ? 20 : 8));
  const aimMax = Math.max(anim.aimL, anim.aimR);

  // 2. Ciclo corsa (Squash & Stretch sincronizzato al passo + contro-rotazione + rollio)
  const rSin = Math.sin(anim.runPhase || 0);
  const rAbs = Math.abs(rSin);
  const rb = anim.runBlend;
  // Quando rSin = 0 (piede a terra): cos(2*phase) = +1 -> compressione verticale (squash)
  // Quando |rSin| = 1 (picco passo): cos(2*phase) = -1 -> allungamento verticale (stretch)
  const runSquash = -Math.cos((anim.runPhase || 0) * 2) * prof.squashAmp * rb;
  const runBounceY = rAbs * prof.bounceH * rb;
  const runTwist = -rSin * prof.torsoTwist * rb * (1 - 0.65 * aimMax);
  const runRoll = rSin * prof.hipRoll * rb;

  // 3. Personalità Idle (Lobby / Garage / Arena fermo)
  const idleS = Math.sin(t * prof.idleSpeed);
  const idleC = Math.cos(t * prof.idleSpeed);
  const idleBounce = Math.abs(Math.sin(t * prof.idleSpeed));
  let idleY = 0;
  let idleSquash = 0;
  let idleTiltX = 0;
  let idleRollZ = 0;
  let idleYaw = 0;

  if (isPreview) {
    // Lobby e Garage: posa neutra statica pulita (nessuna animazione o posa personalizzata)
    idleY = 0;
    idleSquash = 0;
    idleTiltX = 0;
    idleRollZ = 0;
    idleYaw = 0;
  } else if (isDefeat) {
    idleY = Math.sin(t * 1.5) * 0.02 - 0.05;
    idleSquash = -0.04 + Math.sin(t * 1.5) * 0.015;
    idleTiltX = 0.14;
  } else {
    idleY = idleS * (prof.idleBob * 0.65);
    idleSquash = idleC * (prof.idleSquash * 0.6);
    idleTiltX = idleS * 0.014;
  }

  // 4. Mini-salto elastico di Spawn / Selezione Garage / Respawn
  let spawnJumpY = 0;
  let spawnSquash = 0;
  let spawnAirTuck = 0;
  if (anim.spawnTimer > 0 && anim.spawnDur > 0) {
    const u = 1 - clamp(anim.spawnTimer / anim.spawnDur, 0, 1);
    const st = anim.spawnStrength || 1.0;
    if (u < 0.50) {
      const hp = u / 0.50;
      const arc = Math.sin(hp * Math.PI);
      spawnJumpY = arc * 0.85 * st;
      spawnSquash = arc * 0.13 * st;
      spawnAirTuck = arc;
    } else {
      const lp = (u - 0.50) / 0.50;
      spawnSquash = -Math.sin(lp * Math.PI * 1.65) * Math.exp(-lp * 2.1) * (1 - lp) * 0.28 * st;
    }
  }

  // 5. Sussulto rapido elastico al danno
  let hurtPitch = 0;
  let hurtRoll = 0;
  let hurtSquash = 0;
  let hurtImp = 0;
  if (anim.hurtTimer > 0 && anim.hurtDur > 0) {
    const u = 1 - clamp(anim.hurtTimer / anim.hurtDur, 0, 1);
    hurtImp = Math.sin(u * Math.PI) * Math.exp(-u * 1.6) * (1 - u * 0.35);
    hurtPitch = hurtImp * (anim.hurtDirZ || -1) * 0.24;
    hurtRoll = -hurtImp * (anim.hurtDirX || 0) * 0.22;
    hurtSquash = -Math.sin(u * Math.PI) * (1 - u) * 0.12;
  }

  // 6. Contraccolpo elastico del busto allo sparo
  const kick = anim.bodyKick || 0;
  const kickWave = Math.sin(Math.min(1, kick) * Math.PI);
  const kickPitch = -kick * 0.16;
  const kickTwist = (anim.bodyKickSide || 0) * kick * 0.13;
  const kickSquash = -kickWave * 0.055;

  // 7. Esultanza di Vittoria (saltelli gioiosi con braccia alzate e squash & stretch)
  let victJumpY = 0;
  let victSquash = 0;
  let victTiltX = 0;
  let victRollZ = 0;
  let victYaw = 0;
  if (anim.victoryBlend > 0.01) {
    const vb = anim.victoryBlend;
    const vp = anim.victoryPhase || 0;
    const hopFreq = anim.heroKey === 'tank' ? 5.2 : (anim.heroKey === 'speedster' ? 7.6 : 6.4);
    const hopSin = Math.sin(vp * hopFreq);
    const hop = Math.max(0, hopSin);
    const land = Math.max(0, -hopSin);
    const hopH = anim.heroKey === 'tank' ? 0.44 : (anim.heroKey === 'speedster' ? 0.68 : 0.58);
    victJumpY = hop * hopH * vb;
    victSquash = (hop * 0.13 - land * 0.15) * vb;
    victTiltX = (-0.08 * hop + 0.06 * land) * vb;
    victRollZ = Math.sin(vp * hopFreq * 0.5) * 0.10 * vb;
    victYaw = Math.sin(vp * hopFreq * 0.5) * (anim.heroKey === 'speedster' ? 0.24 : 0.14) * vb;
  }

  // 8. Squash & Stretch complessivo con piedi ancorati al terreno
  const rawSquash = clamp(
    idleSquash * (1 - rb) + runSquash + spawnSquash + hurtSquash + kickSquash + victSquash,
    -0.22,
    0.20
  );
  const targetSy = 1 + rawSquash;
  const targetSxz = 1 / Math.sqrt(Math.max(0.72, targetSy));
  anim.curSquashY += (targetSy - (anim.curSquashY || 1)) * Math.min(1, dt * 18);
  anim.curSquashXZ += (targetSxz - (anim.curSquashXZ || 1)) * Math.min(1, dt * 18);
  anim.bodyGroup.scale.set(anim.curSquashXZ, anim.curSquashY, anim.curSquashXZ);

  let targetY = baseY * anim.curSquashY
    + idleY * (1 - rb) * (1 - anim.victoryBlend)
    + runBounceY
    + spawnJumpY
    + victJumpY;
  if (isFlying) targetY += 1.65 + Math.sin(t * 9) * 0.12;
  anim.bodyGroup.position.y += (targetY - anim.bodyGroup.position.y) * Math.min(1, dt * 16);

  // 9. Inclinazione direzionale nella direzione di marcia + rollio + contraccolpo busto
  const baseUpperYaw = opts.baseUpperYaw !== undefined ? opts.baseUpperYaw : idleYaw;
  const moveYaw = opts.moveYaw !== undefined ? opts.moveYaw : baseUpperYaw;
  const leanAmt = (isDashing || isTurbo) ? (prof.leanFwd + 0.17) : prof.leanFwd;
  const relMove = moveYaw - baseUpperYaw;
  const fwdFactor = Math.cos(relMove);
  const rightFactor = Math.sin(relMove);
  const moveLeanX = leanAmt * (fwdFactor >= 0 ? fwdFactor : fwdFactor * 0.55) * rb;
  const moveLeanZ = -leanAmt * rightFactor * 0.72 * rb;

  const targetUpperX = moveLeanX
    + idleTiltX * (1 - rb) * (1 - anim.victoryBlend)
    + kickPitch
    + hurtPitch
    + victTiltX;
  const targetUpperZ = moveLeanZ
    + runRoll * 0.75
    + idleRollZ * (1 - rb) * (1 - anim.victoryBlend)
    + hurtRoll
    + victRollZ;

  anim.upperBody.rotation.x += (targetUpperX - anim.upperBody.rotation.x) * smooth14;
  anim.upperBody.rotation.z += (targetUpperZ - anim.upperBody.rotation.z) * smooth14;

  const armTwist = (anim.recoilR - anim.recoilL) * 0.12 + kickTwist;
  const finalUpperYaw = baseUpperYaw + runTwist + armTwist + victYaw;
  anim.upperBody.rotation.y = finalUpperYaw;

  // Leggero spostamento elastico indietro del busto allo sparo
  const kickShift = kick * 0.065;
  anim.upperBody.position.x = -Math.sin(finalUpperYaw) * kickShift;
  anim.upperBody.position.z = -Math.cos(finalUpperYaw) * kickShift;

  anim.upperBody.scale.set(1, 1, 1);

  // Oscillazione elastica del bacino/lowerBody in corsa (in Lobby/Garage resta neutro)
  if (isPreview) {
    anim.lowerBody.rotation.set(0, 0, 0);
  } else {
    anim.lowerBody.rotation.x += (leanAmt * 0.28 * rb - anim.lowerBody.rotation.x) * smooth10;
    anim.lowerBody.rotation.z += (-runRoll * 0.85 - anim.lowerBody.rotation.z) * smooth14;
  }

  // 10. Testa: stabilizzata sul bersaglio in corsa, espressiva per personalità in Lobby/Garage
  let headY = 0;
  let headX = 0;
  let headZ = 0;
  if (isVictory) {
    const vp = anim.victoryPhase || 0;
    headY = -victYaw * 0.65 + Math.sin(vp * 4.5) * 0.10;
    headX = -0.10 - Math.max(0, Math.sin(vp * 6.4)) * 0.08;
    headZ = Math.sin(vp * 3.2) * 0.09;
  } else if (isDefeat) {
    headX = 0.24;
    headY = Math.sin(t * 1.1) * 0.06;
    headZ = 0.05;
  } else if (isPreview) {
    headY = 0;
    headX = 0;
    headZ = 0;
  } else {
    // In arena: contro-stabilizzazione forte per tenere la testa fissa verso il bersaglio/mira
    headY = -(runTwist + armTwist * 0.55) * 0.85;
    headX = -(anim.upperBody.rotation.x) * 0.55;
    headZ = -(anim.upperBody.rotation.z) * 0.68;
  }
  headX -= hurtImp * 0.22;
  headX += kick * 0.06;
  anim.headGroup.rotation.y += (headY - anim.headGroup.rotation.y) * smooth14;
  anim.headGroup.rotation.x += (headX - anim.headGroup.rotation.x) * smooth14;
  anim.headGroup.rotation.z += (headZ - anim.headGroup.rotation.z) * smooth14;

  // Code bandana
  anim.bandanaRibbons.forEach((rib, idx) => {
    const baseZ = rib.userData.baseRotZ !== undefined ? rib.userData.baseRotZ : (idx === 0 ? 0.16 : -0.22);
    rib.rotation.z = baseZ + Math.sin(t * (isMoving || isVictory ? 14 : 4.8) + idx * 1.1) * (isVictory ? 0.24 : 0.16);
    rib.rotation.y = Math.cos(t * 3.8 + idx) * 0.14 - 0.24;
  });

  // 11. Gambe (corsa con peso, salto spawn, esultanza, posa eroica per personalità)
  if (isVictory) {
    const vp = anim.victoryPhase || 0;
    const hop = Math.max(0, Math.sin(vp * (anim.heroKey === 'tank' ? 5.2 : 6.4)));
    anim.hipL.rotation.x += (-hop * 0.34 - anim.hipL.rotation.x) * smooth14;
    anim.hipR.rotation.x += (-hop * 0.22 - anim.hipR.rotation.x) * smooth14;
    anim.hipL.rotation.z = -0.08 - hop * 0.09;
    anim.hipR.rotation.z =  0.08 + hop * 0.09;
  } else if (rb > 0.05 && !isFlying) {
    const swing = rSin * prof.strideAmp * rb;
    anim.hipL.rotation.x = swing - spawnAirTuck * 0.24;
    anim.hipR.rotation.x = -swing + spawnAirTuck * 0.16;
    anim.hipL.rotation.z = -0.03 * rb;
    anim.hipR.rotation.z =  0.03 * rb;
  } else if (isPreview) {
    anim.hipL.rotation.set(0, 0, 0);
    anim.hipR.rotation.set(0, 0, 0);
  } else {
    anim.hipL.rotation.x = anim.hipL.rotation.x * 0.82 - spawnAirTuck * 0.24;
    anim.hipR.rotation.x = anim.hipR.rotation.x * 0.82 + spawnAirTuck * 0.16;
    anim.hipL.rotation.z = -spawnAirTuck * 0.05;
    anim.hipR.rotation.z =  spawnAirTuck * 0.05;
  }

  // 12. Braccia (indipendenti in sparo, oscillazione energica in corsa, personalità in preview, trionfo in vittoria)
  if (isVictory) {
    const vp = anim.victoryPhase || 0;
    const pump = Math.sin(vp * 7.2);
    if (anim.heroKey === 'speedster') {
      // Un braccio alzato a festa e l'altro energico
      anim.shoulderL.rotation.x += ((-2.45 + pump * 0.22) - anim.shoulderL.rotation.x) * smooth14;
      anim.shoulderR.rotation.x += ((-0.95 - pump * 0.30) - anim.shoulderR.rotation.x) * smooth14;
      anim.shoulderL.rotation.z += ((-0.26 - pump * 0.08) - anim.shoulderL.rotation.z) * smooth14;
      anim.shoulderR.rotation.z += ((0.30 + pump * 0.08) - anim.shoulderR.rotation.z) * smooth14;
    } else if (anim.heroKey === 'tank') {
      // Entrambe le braccia aperte e sollevate con forza
      anim.shoulderL.rotation.x += ((-2.15 + pump * 0.24) - anim.shoulderL.rotation.x) * smooth10;
      anim.shoulderR.rotation.x += ((-2.15 + pump * 0.24) - anim.shoulderR.rotation.x) * smooth10;
      anim.shoulderL.rotation.z += ((-0.38 - Math.abs(pump) * 0.10) - anim.shoulderL.rotation.z) * smooth10;
      anim.shoulderR.rotation.z += ((0.38 + Math.abs(pump) * 0.10) - anim.shoulderR.rotation.z) * smooth10;
    } else {
      // Base: doppie braccia alzate che pompano a ritmo
      anim.shoulderL.rotation.x += ((-2.35 + pump * 0.28) - anim.shoulderL.rotation.x) * smooth14;
      anim.shoulderR.rotation.x += ((-2.35 - pump * 0.28) - anim.shoulderR.rotation.x) * smooth14;
      anim.shoulderL.rotation.z += ((-0.28 - pump * 0.06) - anim.shoulderL.rotation.z) * smooth14;
      anim.shoulderR.rotation.z += ((0.28 - pump * 0.06) - anim.shoulderR.rotation.z) * smooth14;
    }
  } else {
    let restSwingL, restSwingR;
    if (rb > 0.05 && !isFlying) {
      // Braccia in controfase rispetto alle gambe (hipL = +rSin -> braccio SX va indietro = -rSin)
      restSwingL = -rSin * prof.armSwing * rb - 0.10 * rb;
      restSwingR =  rSin * prof.armSwing * rb - 0.10 * rb;
    } else if (isPreview) {
      restSwingL = 0;
      restSwingR = 0;
    } else if (isDefeat) {
      restSwingL = 0.10;
      restSwingR = 0.10;
    } else {
      restSwingL = Math.sin(t * 2.2) * 0.04;
      restSwingR = -Math.sin(t * 2.2) * 0.04;
    }

    // Leggero sollevamento durante salto spawn o sussulto danno
    const extraLift = -spawnAirTuck * 0.34 - hurtImp * 0.24;
    const firePoseL = -0.44 - anim.recoilL * 0.46;
    const firePoseR = -0.44 - anim.recoilR * 0.46;

    anim.shoulderL.rotation.x = (restSwingL + extraLift) * (1 - anim.aimL) + firePoseL * anim.aimL;
    anim.shoulderR.rotation.x = (restSwingR + extraLift) * (1 - anim.aimR) + firePoseR * anim.aimR;

    const armFlair = isPreview ? 0 : (rb * 0.06);
    const flairPulse = 0;
    const hopFlair = spawnAirTuck * 0.14 + hurtImp * 0.12;
    anim.shoulderL.rotation.z = (-armFlair - flairPulse - hopFlair) * (1 - anim.aimL);
    anim.shoulderR.rotation.z = ( armFlair + flairPulse + hopFlair) * (1 - anim.aimR);
  }

  if (anim.muzzleL) { anim.muzzleTimerL = Math.max(0, anim.muzzleTimerL - dt); anim.muzzleL.visible = !!opts.forceMuzzle || anim.muzzleTimerL > 0; }
  if (anim.muzzleR) { anim.muzzleTimerR = Math.max(0, anim.muzzleTimerR - dt); anim.muzzleR.visible = !!opts.forceMuzzle || anim.muzzleTimerR > 0; }

  anim.tailSegments.forEach((seg, idx) => {
    const baseY = seg.userData.baseYaw || 0;
    const baseX = seg.userData.basePitch || 0;
    seg.rotation.y = baseY + Math.sin(t * (isMoving || isVictory ? 9 : 4.2) - idx * 0.40) * (isMoving || isVictory ? 0.25 : 0.13);
    if (idx > 0) seg.rotation.x = baseX + Math.cos(t * 3.4 - idx * 0.35) * 0.035;
  });

  if (firingL || anim.spinL > 0.02) {
    const spL = firingL ? 22 : 22 * anim.spinL;
    anim.minigunBarrelsL.forEach(b => { b.rotation.y += dt * spL; });
  }
  if (firingR || anim.spinR > 0.02) {
    const spR = firingR ? 22 : 22 * anim.spinR;
    anim.minigunBarrelsR.forEach(b => { b.rotation.y += dt * spR; });
  }

  anim.jetFlames.forEach(fl => {
    const boost = isFlying || isDashing || isTurbo ? 1.55 : (isMoving ? 1.15 : 0.72);
    fl.scale.set(1, boost + Math.sin(t * 30) * 0.25, 1);
  });
  anim.wingGroups.forEach(w => {
    const targetRotY = isFlying ? -w.side * (0.28 + Math.sin(t * 14) * 0.18) : -w.side * 0.08;
    w.group.rotation.y += (targetRotY - w.group.rotation.y) * Math.min(1, dt * 10);
  });

  if (anim.shieldMesh) {
    anim.shieldMesh.visible = isShielded;
    if (isShielded) {
      anim.shieldMesh.rotation.y += dt * 1.6;
      anim.shieldMesh.position.y = anim.bodyGroup.position.y + 1.05;
    }
  }

  if (anim.overclockRing) {
    anim.overclockRing.visible = !!opts.isOverclock;
    if (anim.overclockRing.visible) anim.overclockRing.rotation.z += dt * 4.5;
  }

  if (anim.agilityRing) {
    anim.agilityRing.visible = !!opts.isAgility;
    if (anim.agilityRing.visible) {
      anim.agilityRing.rotation.z -= dt * 6.5;
      anim.agilityRing.position.y = 0.72 + Math.sin(t * 14) * 0.22;
      anim.agilityRing.scale.setScalar(1 + Math.sin(t * 12) * 0.08);
    }
  }

  if (anim.grandTheftRing) {
    anim.grandTheftRing.visible = !!opts.isGrandTheftArmed;
    if (anim.grandTheftRing.visible) {
      anim.grandTheftRing.rotation.z += dt * 3.8;
      anim.grandTheftRing.scale.setScalar(1 + Math.sin(t * 9) * 0.1);
    }
  }

  if (anim.superReadyRing) {
    anim.superReadyRing.visible = !!opts.superReady;
    if (anim.superReadyRing.visible) anim.superReadyRing.scale.setScalar(1 + Math.sin(t * 8) * 0.08);
  }

  if (anim.healRing) {
    anim.healRing.visible = !!opts.isHealing;
    if (anim.healRing.visible) anim.healRing.scale.setScalar(1 + Math.sin(t * 10) * 0.09);
  }

  if (anim._lastStealth !== stealthOn || anim._lastHitFlash !== hitFlash) {
    anim._lastStealth = stealthOn;
    anim._lastHitFlash = hitFlash;
    anim.bodyMeshes.forEach(m => {
      if (!m.userData._origMat) m.userData._origMat = m.material;
      if (hitFlash && window.HIT_FLASH_MAT) {
        m.material = window.HIT_FLASH_MAT;
      } else if (stealthOn) {
        if (!m.userData._stealthMat) {
          const orig = m.userData._origMat;
          const makeStealth = (mat) => {
            const c = mat.clone();
            c.transparent = true;
            c.opacity = 0.36;
            return c;
          };
          m.userData._stealthMat = Array.isArray(orig) ? orig.map(makeStealth) : makeStealth(orig);
        }
        m.material = m.userData._stealthMat;
      } else {
        m.material = m.userData._origMat;
      }
    });
  }
}

// --- Montaggio Renderer Condiviso (Lobby / Garage / Battle) ---
function mount3DRenderer(hostId) {
  init3DResources();
  if (!sharedRenderer) return;
  const host = document.getElementById(hostId);
  if (!host) return;
  if (sharedRenderer.domElement.parentElement !== host) {
    host.appendChild(sharedRenderer.domElement);
  }
  resizeShared3D();
}

const _lobbyTagVec = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;

function syncLobbyHeroPosition() {
  const stage = document.querySelector('#view-lobby .lobby-stage');
  const host = document.getElementById('lobby3dHost');
  if (!stage || !host) return;
  const sw = stage.clientWidth;
  const sh = stage.clientHeight;
  const ch = host.clientHeight;
  if (!sw || !sh || !ch) return;

  const bg = document.getElementById('lobbyBgImg');
  let pedFromBottom = Math.max(122, sh * 0.235);
  if (bg && !bg.classList.contains('hidden') && bg.naturalWidth > 0 && bg.naturalHeight > 0) {
    const scale = Math.max(sw / bg.naturalWidth, sh / bg.naturalHeight);
    const dispH = bg.naturalHeight * scale;
    const offsetY = -(dispH - sh) * 0.84;
    // 0.774 corrisponde al centro-interno del disco luminoso del piedistallo in bg-lobby.png
    const pedFromTop = offsetY + 0.774 * dispH;
    pedFromBottom = sh - pedFromTop;
  }

  // Con lookY=1.92 e dist=6.35 i piedi del modello 3D si trovano a ~14.9% dal bordo inferiore del canvas
  const feetOffsetPx = ch * 0.149;
  const maxBottom = Math.max(64, sh - ch - 44);
  const targetBottom = clamp(pedFromBottom - feetOffsetPx, 64, maxBottom);
  host.style.bottom = Math.round(targetBottom) + 'px';
}

function updateLobbyHeroTag(pitchVal) {
  const tag = document.getElementById('lobbyHeroTag');
  const wrap = document.getElementById('lobbyHeroWrap');
  const host = document.getElementById('lobby3dHost');
  if (!tag || !wrap || !host || !previewHeroAnim || !previewHeroAnim.nameplateAnchor || !previewCamera || !_lobbyTagVec) return;

  previewHeroAnim.root.updateMatrixWorld(true);
  previewHeroAnim.nameplateAnchor.getWorldPosition(_lobbyTagVec);
  _lobbyTagVec.project(previewCamera);

  const wRect = wrap.getBoundingClientRect();
  const hRect = host.getBoundingClientRect();
  if (!wRect.width || !wRect.height || !hRect.width || !hRect.height) return;

  const tagX = (hRect.left - wRect.left) + (_lobbyTagVec.x * 0.5 + 0.5) * hRect.width;
  const rawTagY = (hRect.top - wRect.top) + (-_lobbyTagVec.y * 0.5 + 0.5) * hRect.height;
  const tagY = clamp(rawTagY, 28, Math.max(28, wRect.height - 96));

  // Leggera prospettiva 3D coerente con inclinazione e rotazione dell'Herobot (sempre leggibile)
  const tiltX = clamp((pitchVal - 0.18) * -28, -14, 14);
  const tiltY = Math.sin(previewCamYaw - 0.22) * -14;
  tag.style.transform = `translate3d(${tagX.toFixed(1)}px, ${tagY.toFixed(1)}px, 0) translate(-50%, -100%) perspective(460px) rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg)`;
  tag.style.visibility = '';
}

function resizeShared3D() {
  if (currentView === 'lobby') syncLobbyHeroPosition();
  if (!sharedRenderer || !sharedRenderer.domElement.parentElement) return;
  const host = sharedRenderer.domElement.parentElement;
  const w = Math.max(1, host.clientWidth);
  const h = Math.max(1, host.clientHeight);
  sharedRenderer.setSize(w, h, false);
  if (currentView === 'battle') {
    const aspect = w / h;
    if (arenaCamera) {
      arenaCamera.aspect = aspect;
      // Mantiene invariata l'ampiezza orizzontale anche sugli smartphone molto alti
      if (aspect < VIEW_W / VIEW_H) {
        const refHalfTan = Math.tan((54 * Math.PI) / 360) * (VIEW_W / VIEW_H);
        arenaCamera.fov = clamp((2 * Math.atan(refHalfTan / aspect) * 180) / Math.PI, 54, 64);
      } else {
        arenaCamera.fov = 54;
      }
      arenaCamera.updateProjectionMatrix();
    }
    const baseScale = Math.min(w / VIEW_W, h / VIEW_H) || 1;
    arenaHudW = w / baseScale;
    arenaHudH = h / baseScale;
    const hudCanvas = document.getElementById('arenaHudCanvas');
    if (hudCanvas) {
      const dpr = state.quality3d === 'hd' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const targetW = Math.max(1, Math.round(w * dpr));
      const targetH = Math.max(1, Math.round(h * dpr));
      if (hudCanvas.width !== targetW) hudCanvas.width = targetW;
      if (hudCanvas.height !== targetH) hudCanvas.height = targetH;
      arenaHudScale = baseScale * dpr;
    }
    if (typeof updateMobileControlsScale === 'function') updateMobileControlsScale();
  } else {
    if (previewCamera) { previewCamera.aspect = w / h; previewCamera.updateProjectionMatrix(); }
  }
}
window.addEventListener('resize', resizeShared3D);

let _lastRealSelectedChar = null;

function setPreviewLoadingIndicator(show) {
  const activeHostId = currentView === 'garage' ? 'garage3dHost' : (currentView === 'lobby' ? 'lobby3dHost' : null);
  ['lobby3dHost', 'garage3dHost'].forEach(hostId => {
    const host = document.getElementById(hostId);
    if (!host) return;
    let loader = host.querySelector('.preview-glb-loader');
    const visibleHere = !!show && hostId === activeHostId;
    if (visibleHere && !loader) {
      loader = document.createElement('div');
      loader.className = 'preview-glb-loader';
      loader.innerHTML = '<div class="preview-glb-spinner"></div><div class="preview-glb-label">CARICAMENTO...</div>';
      host.appendChild(loader);
    }
    if (loader) loader.classList.toggle('hidden', !visibleHere);
  });
}

function rebuildPreviewHero3D(opts = {}) {
  init3DResources();
  if (!previewScene) return;
  if (_lastRealSelectedChar !== null && _lastRealSelectedChar !== state.selectedChar) {
    window.__calibraPreviewChar = null;
  }
  _lastRealSelectedChar = state.selectedChar;
  const activeChar = (IS_CALIBRA_MODE && window.__calibraPreviewChar) ? window.__calibraPreviewChar : state.selectedChar;
  const baseLoadout = getCharLoadout(activeChar);
  const activeLoadout = (IS_CALIBRA_MODE && window.__calibraPreviewLoadout)
    ? Object.assign({}, baseLoadout, window.__calibraPreviewLoadout)
    : baseLoadout;
  if (isHeroGlbPending(activeChar, activeLoadout)) {
    if (previewHeroAnim) {
      previewScene.remove(previewHeroAnim.root);
      previewHeroAnim = null;
    }
    if (previewPedestal) previewPedestal.visible = (currentView === 'garage');
    setPreviewLoadingIndicator(true);
    const tag = document.getElementById('lobbyHeroTag');
    if (tag && currentView === 'lobby') tag.style.visibility = 'hidden';
    return;
  }
  setPreviewLoadingIndicator(false);
  if (previewHeroAnim) previewScene.remove(previewHeroAnim.root);
  previewHeroAnim = createHerobotModel(activeChar, activeLoadout);
  previewScene.add(previewHeroAnim.root);
  // Nessun saltello/animazione d'ingresso in Lobby e Garage (resta attivo solo in Arena)
  if (previewPedestal) previewPedestal.visible = (currentView === 'garage');
  if (IS_CALIBRA_MODE && typeof window.onCalibraHeroRebuilt === 'function') {
    window.onCalibraHeroRebuilt(previewHeroAnim, activeChar, activeLoadout);
  }
}

function triggerPreviewArmShot(side) {
  if (!previewHeroAnim) return;
  const loadout = getCharLoadout(state.selectedChar);
  const slotKey = side === 'L' ? 'leftArm' : 'rightArm';
  const itemId = loadout[slotKey];
  if (!itemId || !ITEMS[itemId]) {
    showToast(`⚠️ Nessuna MOD equipaggiata su <b>${SLOT_NAMES_IT[slotKey]}</b>!`);
    playSound('lose');
    return;
  }
  const it = ITEMS[itemId];
  const kickPower = it.damage >= 130 ? 1.4 : (it.damage >= 95 ? 1.15 : (it.cooldown <= 0.22 ? 0.5 : 0.85));
  if (side === 'L') {
    previewHeroAnim.aimL = 1.0; previewHeroAnim.recoilL = 1.0;
    previewHeroAnim.muzzleTimerL = 0.11; previewHeroAnim.spinL = 1.0;
  } else {
    previewHeroAnim.aimR = 1.0; previewHeroAnim.recoilR = 1.0;
    previewHeroAnim.muzzleTimerR = 0.11; previewHeroAnim.spinR = 1.0;
  }
  triggerHeroShotKick(previewHeroAnim, side === 'L' ? -1 : 1, kickPower);
  playSound(it.damage >= 110 ? 'heavy' : 'shoot');
}

function setupPreviewInteractions() {
  ['lobby3dHost', 'garage3dHost'].forEach(hostId => {
    const host = document.getElementById(hostId);
    if (!host) return;
    let dragging = false, movedDist = 0, startX = 0, startY = 0, lastX = 0, lastY = 0;

    host.addEventListener('pointerdown', e => {
      dragging = true; movedDist = 0;
      startX = lastX = e.clientX; startY = lastY = e.clientY;
      try { host.setPointerCapture(e.pointerId); } catch (_) {}
    });
    host.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      movedDist += Math.hypot(dx, dy);
      previewCamYaw -= dx * 0.012;
      previewCamPitch = clamp(previewCamPitch + dy * 0.008, -0.1, 0.85);
      lastX = e.clientX; lastY = e.clientY;
    });
    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      if (hostId === 'lobby3dHost' && movedDist < 8) {
        playSound('click');
        switchView('garage');
      }
    };
    host.addEventListener('pointerup', finishDrag);
    host.addEventListener('pointercancel', () => { dragging = false; });
    host.addEventListener('wheel', e => {
      if (hostId !== 'garage3dHost') return;
      e.preventDefault();
      previewCamDist = clamp(previewCamDist + e.deltaY * 0.004, 4.8, 10.5);
    }, { passive: false });
  });
}

function startPreviewLoop() {
  if (previewLoopId) return;
  previewLastTime = performance.now();
  const tick = (now) => {
    if (currentView !== 'lobby' && currentView !== 'garage') {
      previewLoopId = null;
      return;
    }
    const dt = Math.min(0.05, (now - previewLastTime) / 1000);
    previewLastTime = now;
    const t = now * 0.001;

    if (previewHeroAnim) {
      const calPose = IS_CALIBRA_MODE ? (window.__calibraPose || 'idle') : 'idle';
      const calMuzzle = IS_CALIBRA_MODE && (!!window.__calibraForceMuzzle || calPose === 'aim');
      animateHerobot3D(previewHeroAnim, t, dt, {
        isMoving: calPose === 'run',
        isPreview: calPose === 'idle',
        calibraPose: calPose,
        firingL: calPose === 'aim',
        firingR: calPose === 'aim',
        forceMuzzle: calMuzzle
      });
    }
    const isLobby = currentView === 'lobby';
    const distVal = isLobby ? 6.35 : previewCamDist;
    const lookY = isLobby ? 1.92 : 1.82;
    const pitchVal = isLobby ? clamp(previewCamPitch, -0.05, 0.55) : previewCamPitch;
    previewCamera.position.set(
      Math.sin(previewCamYaw) * Math.cos(pitchVal) * distVal,
      lookY + Math.sin(pitchVal) * distVal,
      Math.cos(previewCamYaw) * Math.cos(pitchVal) * distVal
    );
    previewCamera.lookAt(0, lookY, 0);
    sharedRenderer.setClearColor(0x000000, 0);
    sharedRenderer.render(previewScene, previewCamera);
    if (isLobby) updateLobbyHeroTag(pitchVal);

    previewLoopId = requestAnimationFrame(tick);
  };
  previewLoopId = requestAnimationFrame(tick);
}

function stopPreviewLoop() {
  if (previewLoopId) { cancelAnimationFrame(previewLoopId); previewLoopId = null; }
  setPreviewLoadingIndicator(false);
}

function applyQuality3DSetting() {
  const isHd = state.quality3d === 'hd';
  if (sharedRenderer) {
    sharedRenderer.setPixelRatio(isHd ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    sharedRenderer.shadowMap.enabled = isHd;
    sharedRenderer.shadowMap.needsUpdate = true;
  }
  if (arenaKeyLight) arenaKeyLight.castShadow = isHd;
  [previewScene, arenaScene].forEach(sc => {
    if (!sc) return;
    sc.traverse(o => {
      if (o.userData && o.userData.isOutline) o.visible = isHd;
      if (o.userData && o.userData.isStadiumBeam) o.visible = isHd;
    });
  });
  const bHd = document.getElementById('qual3d-hd');
  const bMob = document.getElementById('qual3d-mobile');
  if (bHd && bMob) {
    bHd.classList.toggle('ring-2', isHd); bHd.classList.toggle('ring-white', isHd);
    bMob.classList.toggle('ring-2', !isHd); bMob.classList.toggle('ring-white', !isHd);
  }
  resizeShared3D();
}

function setQuality3D(q) {
  state.quality3d = q === 'mobile' ? 'mobile' : 'hd';
  saveState();
  playSound('click');
  applyQuality3DSetting();
  showToast(state.quality3d === 'hd' ? '🧱 Qualità grafica HD attivata' : '🪶 Qualità grafica Leggera attivata');
}

// --- Costruzione Spalti 3D in stile Lobby attorno all'Arena ---
function buildArenaStadium3D(scene, arenaW3, arenaH3) {
  const stadiumGroup = new THREE.Group();
  const halfW = arenaW3 / 2;
  const halfH = arenaH3 / 2;

  // Piano base blu-stadio esterno per eliminare ogni possibile vuoto sotto/oltre gli spalti
  const outerDeck = new THREE.Mesh(
    new THREE.PlaneGeometry(arenaW3 + 96, arenaH3 + 96),
    new THREE.MeshBasicMaterial({ color: 0x163b6b })
  );
  outerDeck.rotation.x = -Math.PI / 2;
  outerDeck.position.y = -0.18;
  stadiumGroup.add(outerDeck);

  // Materiali condivisi leggeri
  const steelLightMat = new THREE.MeshToonMaterial({ color: 0x6286aa, gradientMap: TOON_GRADIENT });
  const steelMidMat   = new THREE.MeshToonMaterial({ color: 0x3b5878, gradientMap: TOON_GRADIENT });
  const steelDarkMat  = new THREE.MeshToonMaterial({ color: 0x1b2e49, gradientMap: TOON_GRADIENT });
  const railCyanMat   = new THREE.MeshBasicMaterial({ color: 0x56c8fa });
  const trimMat       = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
  const bannerMat     = new THREE.MeshBasicMaterial({ map: PROC_TEX.trophyBanner, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide });
  const lightFaceMat  = new THREE.MeshBasicMaterial({ map: PROC_TEX.floodlightPanel });
  const scoreBlueMat  = new THREE.MeshBasicMaterial({ map: PROC_TEX.stadiumScoreboardBlue });
  const scoreRedMat   = new THREE.MeshBasicMaterial({ map: PROC_TEX.stadiumScoreboardRed });
  const beamMat       = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.15,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  stadiumGroup.userData.beamMat = beamMat;
  stadiumGroup.userData.ledMats = [];

  const makeWallMat  = (repX) => new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.stadiumWall, repX, 1), side: THREE.DoubleSide });
  const makeCrowdMat = (repX) => new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.stadiumCrowd, repX, 1), side: THREE.DoubleSide });
  const makeRoofMat  = (repX) => new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.stadiumRoof, repX, 1), side: THREE.DoubleSide });
  const makeLedMat   = (repX) => {
    const tex = cloneCanvasTex(PROC_TEX.stadiumLed, repX, 1);
    tex.wrapT = THREE.ClampToEdgeWrapping;
    stadiumGroup.userData.ledTextures = stadiumGroup.userData.ledTextures || [];
    stadiumGroup.userData.ledTextures.push(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    stadiumGroup.userData.ledMats.push(mat);
    return mat;
  };

  // Striscia neon ciano lungo i 4 bordi del pavimento giocabile
  [
    [0, 0.025, -halfH + 0.10, arenaW3, 0.18],
    [0, 0.025,  halfH - 0.10, arenaW3, 0.18],
    [-halfW + 0.10, 0.025, 0, 0.18, arenaH3],
    [ halfW - 0.10, 0.025, 0, 0.18, arenaH3]
  ].forEach(([x, y, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), trimMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, y, z);
    stadiumGroup.add(strip);
  });

  // Helper per quad a 4 vertici esatti (raccordi d'angolo senza fessure)
  function addQuad(parent, pBL, pBR, pTR, pTL, mat) {
    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      pBL[0], pBL[1], pBL[2],
      pBR[0], pBR[1], pBR[2],
      pTR[0], pTR[1], pTR[2],
      pBL[0], pBL[1], pBL[2],
      pTR[0], pTR[1], pTR[2],
      pTL[0], pTL[1], pTL[2]
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    parent.add(m);
    return m;
  }

  // Helper per una torre faro stile Lobby
  function createFloodlightTower(x, y, z, tiltX = 0.42) {
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 0.65), steelDarkMat);
    pole.position.y = 1.5;
    tg.add(pole);
    const head = new THREE.Group();
    head.position.set(0, 3.2, 0.45);
    head.rotation.x = tiltX;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.65), steelMidMat);
    head.add(housing);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.95), lightFaceMat);
    face.position.z = 0.35;
    head.add(face);
    // Fascio luminoso azzurro semitrasparente (nascosto in modalità Leggera)
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 13.5), beamMat);
    beam.position.set(0, -6.2, 3.8);
    beam.rotation.x = -0.36;
    beam.userData.isStadiumBeam = true;
    beam.visible = state.quality3d === 'hd';
    head.add(beam);
    tg.add(head);
    return tg;
  }

  // Costruisce uno dei 4 lati in coordinate locali (+Z = verso il campo, -Z = verso l'esterno)
  function buildSide(length, opts) {
    const g = new THREE.Group();
    const repWall  = Math.max(2, Math.round(length / 11));
    const repCrowd = Math.max(3, Math.round(length / 12));
    const repLed   = Math.max(2, Math.round(length / 14));
    const wallH    = opts.lowSouth ? 1.55 : 2.15;

    // 1. Muretto bordo campo blu/arancio/giallo
    const wallBox = new THREE.Mesh(new THREE.BoxGeometry(length, wallH, 1.25), steelDarkMat);
    wallBox.position.set(0, wallH / 2, -0.625);
    g.add(wallBox);
    const wallFront = new THREE.Mesh(new THREE.PlaneGeometry(length, wallH), makeWallMat(repWall));
    wallFront.position.set(0, wallH / 2, 0.02);
    g.add(wallFront);
    const wallTop = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 1.38), railCyanMat);
    wallTop.position.set(0, wallH + 0.06, -0.625);
    g.add(wallTop);

    if (opts.lowSouth) {
      // Lato Sud (prospettiva da sopra la tribuna alleata): Tettoia dello stadio vista dall'alto
      // Lascia sempre visibile l'intero campo fino al bordo sud (z = +32) senza coprire gli Herobot.
      const roofSpanW = length + 35.0; // Copre per intero il lato Sud e raccorda gli angoli SW/SE
      const d0 = 2.1, y0 = 3.9;        // Bordo anteriore aggettante della tettoia
      const d1 = 18.8, y1 = 10.6;      // Bordo posteriore più alto (inclinato verso la camera)
      const slopeLen = Math.hypot(d1 - d0, y1 - y0);
      const slopePitch = Math.atan2(y1 - y0, d1 - d0);

      // Ombra profonda sotto la tettoia tra il muretto sud e il bordo aggettante
      const underShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(roofSpanW, 4.6),
        new THREE.MeshBasicMaterial({ color: 0x091426 })
      );
      underShadow.rotation.x = -Math.PI / 2;
      underShadow.position.set(0, 0.08, -3.5);
      g.add(underShadow);

      // Superficie principale della tettoia (pannelli metallici, lucernari azzurri e strisce Lobby)
      const roofGroup = new THREE.Group();
      roofGroup.position.set(0, (y0 + y1) / 2, -(d0 + d1) / 2);
      roofGroup.rotation.x = slopePitch; // Fronte (+Z locale) più basso, retro (-Z locale) più alto
      g.add(roofGroup);

      const roofTop = new THREE.Mesh(
        new THREE.PlaneGeometry(roofSpanW, slopeLen),
        makeRoofMat(Math.max(4, Math.round(roofSpanW / 14)))
      );
      roofTop.rotation.x = -Math.PI / 2;
      roofGroup.add(roofTop);

      // Spessore scuro sotto la lastra della tettoia (effetto solido 3D)
      const roofSlab = new THREE.Mesh(
        new THREE.BoxGeometry(roofSpanW, 0.55, slopeLen),
        steelDarkMat
      );
      roofSlab.position.set(0, -0.30, 0);
      roofGroup.add(roofSlab);

      // Cornicione anteriore con bordino ciano luminoso
      const frontFascia = new THREE.Mesh(
        new THREE.BoxGeometry(roofSpanW + 0.2, 0.85, 0.72),
        steelMidMat
      );
      frontFascia.position.set(0, -0.10, slopeLen / 2 - 0.22);
      roofGroup.add(frontFascia);

      const frontGlow = new THREE.Mesh(
        new THREE.BoxGeometry(roofSpanW + 0.24, 0.16, 0.26),
        railCyanMat
      );
      frontGlow.position.set(0, 0.28, slopeLen / 2 + 0.06);
      roofGroup.add(frontGlow);

      // Costolature / travi strutturali 3D rialzate lungo la tettoia
      const ribPositions = [-30.0, -21.0, -13.0, -5.0, 5.0, 13.0, 21.0, 30.0];
      ribPositions.forEach(rx => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, slopeLen + 0.1), steelLightMat);
        rib.position.set(rx, 0.22, 0);
        roofGroup.add(rib);

        const ribTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, slopeLen * 0.82), railCyanMat);
        ribTrim.position.set(rx, 0.46, 0.35);
        roofGroup.add(ribTrim);
      });

      // Trave trasversale posteriore della copertura
      const rearBeam = new THREE.Mesh(new THREE.BoxGeometry(roofSpanW, 0.85, 1.35), steelLightMat);
      rearBeam.position.set(0, 0.38, -slopeLen / 2 + 0.65);
      roofGroup.add(rearBeam);

      // Retro dei fari dello stadio montati sul bordo della tettoia (puntati verso il campo)
      [-14.5, -5.0, 5.0, 14.5].forEach(lx => {
        const pod = new THREE.Group();
        pod.position.set(lx, 0.48, slopeLen / 2 - 1.55);

        // Staffe di supporto sulla tettoia
        [-0.95, 0.95].forEach(sx => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.28), steelDarkMat);
          leg.position.set(sx, 0.28, 0);
          pod.add(leg);
        });

        // Corpo posteriore del faro inclinato verso l'arena
        const housing = new THREE.Group();
        housing.position.set(0, 0.78, 0.12);
        housing.rotation.x = 0.24;
        const backBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.86, 0.82), steelDarkMat);
        housing.add(backBox);
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.16, 0.90), steelLightMat);
        topCap.position.y = 0.42;
        housing.add(topCap);
        // Alette di raffreddamento posteriori
        [-0.85, 0, 0.85].forEach(fx => {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.46, 0.14), steelMidMat);
          fin.position.set(fx, 0, -0.44);
          housing.add(fin);
        });
        // Striscia luminosa del fascio sul bordo anteriore (verso il campo)
        const lensRim = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.18, 0.18), trimMat);
        lensRim.position.set(0, -0.28, 0.42);
        housing.add(lensRim);

        pod.add(housing);
        roofGroup.add(pod);
      });

      return g;
    }

    // 2. Primo Anello (spalti inferiori con pubblico e scalette)
    const t1d0 = 1.25, t1y0 = wallH, t1d1 = 8.4, t1y1 = 6.4;
    const t1Len = Math.hypot(t1d1 - t1d0, t1y1 - t1y0);
    const t1Ang = Math.atan2(t1d1 - t1d0, t1y1 - t1y0);
    const tier1 = new THREE.Mesh(new THREE.PlaneGeometry(length, t1Len), makeCrowdMat(repCrowd));
    tier1.position.set(0, (t1y0 + t1y1) / 2, -(t1d0 + t1d1) / 2);
    tier1.rotation.x = -t1Ang;
    g.add(tier1);

    // 3. Balconata intermedia con fascia LED luminosa
    const mezY = t1y1;
    const mezD = t1d1;
    const mezH = 1.95;
    const mezBody = new THREE.Mesh(new THREE.BoxGeometry(length, mezH, 1.5), steelMidMat);
    mezBody.position.set(0, mezY + mezH / 2, -mezD - 0.65);
    g.add(mezBody);
    const mezLed = new THREE.Mesh(new THREE.PlaneGeometry(length, mezH - 0.16), makeLedMat(repLed));
    mezLed.position.set(0, mezY + mezH / 2, -mezD + 0.13);
    g.add(mezLed);
    const mezTopRim = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, 1.8), steelLightMat);
    mezTopRim.position.set(0, mezY + mezH + 0.10, -mezD - 0.60);
    g.add(mezTopRim);

    // 4. Secondo Anello (spalti superiori)
    const t2d0 = mezD + 1.2, t2y0 = mezY + mezH + 0.12, t2d1 = 16.2, t2y1 = 12.6;
    const t2Len = Math.hypot(t2d1 - t2d0, t2y1 - t2y0);
    const t2Ang = Math.atan2(t2d1 - t2d0, t2y1 - t2y0);
    const tier2 = new THREE.Mesh(new THREE.PlaneGeometry(length, t2Len), makeCrowdMat(repCrowd));
    tier2.position.set(0, (t2y0 + t2y1) / 2, -(t2d0 + t2d1) / 2);
    tier2.rotation.x = -t2Ang;
    g.add(tier2);

    // 5. Coronamento superiore (muro d'anello esterno + corrimano)
    const crown = new THREE.Mesh(new THREE.BoxGeometry(length, 2.2, 1.8), steelMidMat);
    crown.position.set(0, t2y1 + 0.9, -t2d1 - 0.7);
    g.add(crown);
    const crownRim = new THREE.Mesh(new THREE.BoxGeometry(length, 0.26, 2.1), steelLightMat);
    crownRim.position.set(0, t2y1 + 2.05, -t2d1 - 0.65);
    g.add(crownRim);

    // 6. Pilastri divisori e stendardi rossi col trofeo dorato
    const pillarPositions = opts.isNorth
      ? [-14.0, -7.0, 7.0, 14.0]
      : [-22.0, -7.5, 7.5, 22.0];
    pillarPositions.forEach((px, idx) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 7.2, 1.35), steelLightMat);
      pil.position.set(px, mezY + 3.4, -mezD - 0.35);
      g.add(pil);

      // Stendardi rossi col trofeo appesi ai pilastri
      if (opts.isNorth || idx % 2 === 0) {
        const bnr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.1), bannerMat);
        bnr.position.set(px, mezY + 3.5, -mezD + 0.48);
        g.add(bnr);
      }
    });

    // 7. Tabelloni segnapunti sul lato Nord (come nella Lobby)
    if (opts.isNorth) {
      const sbL = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.5, 0.55), steelDarkMat);
      sbL.position.set(-5.6, mezY + mezH + 1.35, -mezD - 0.25);
      const sbLFace = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), scoreBlueMat);
      sbLFace.position.z = 0.30;
      sbL.add(sbLFace);
      g.add(sbL);

      const sbR = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.5, 0.55), steelDarkMat);
      sbR.position.set(5.6, mezY + mezH + 1.35, -mezD - 0.25);
      const sbRFace = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), scoreRedMat);
      sbRFace.position.z = 0.30;
      sbR.add(sbRFace);
      g.add(sbR);
    }

    // 8. Torri Faro sul coronamento superiore
    const lightXs = opts.isNorth
      ? [-13.5, 13.5]
      : [-18.0, 0, 18.0];
    lightXs.forEach(lx => {
      g.add(createFloodlightTower(lx, t2y1 + 1.8, -t2d1 - 0.35, 0.44));
    });

    return g;
  }

  // Monta i 4 lati attorno al campo
  const northSide = buildSide(arenaW3, { isNorth: true, lowSouth: false });
  northSide.position.set(0, 0, -halfH);
  stadiumGroup.add(northSide);

  const southSide = buildSide(arenaW3, { isNorth: false, lowSouth: true });
  southSide.position.set(0, 0, halfH);
  southSide.rotation.y = Math.PI;
  stadiumGroup.add(southSide);

  const westSide = buildSide(arenaH3, { isNorth: false, lowSouth: false });
  westSide.position.set(-halfW, 0, 0);
  westSide.rotation.y = Math.PI / 2;
  stadiumGroup.add(westSide);

  const eastSide = buildSide(arenaH3, { isNorth: false, lowSouth: false });
  eastSide.position.set(halfW, 0, 0);
  eastSide.rotation.y = -Math.PI / 2;
  stadiumGroup.add(eastSide);

  // Raccordi angolari smussati (NW, NE completi a 2 anelli + SW, SE raccordati bassi)
  const cornerWallMat  = makeWallMat(2);
  const cornerCrowdMat = makeCrowdMat(2);
  const cornerLedMat   = makeLedMat(2);

  [
    { sx: -1, sz: -1, high: true },
    { sx:  1, sz: -1, high: true },
    { sx: -1, sz:  1, high: false },
    { sx:  1, sz:  1, high: false }
  ].forEach(({ sx, sz, high }) => {
    const px = (d, y) => [sx * (halfW + d), y, sz * halfH];
    const pz = (d, y) => [sx * halfW, y, sz * (halfH + d)];
    const wallH = high ? 2.15 : 1.55;

    // Pilastro d'angolo a chiusura perfetta del bordo campo
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.45, wallH + 0.14, 1.45), steelLightMat);
    post.position.set(sx * (halfW + 0.62), (wallH + 0.14) / 2, sz * (halfH + 0.62));
    stadiumGroup.add(post);

    if (high) {
      // Angoli Nord-Ovest e Nord-Est: raccordano Primo Anello, Balconata LED, Secondo Anello e Coronamento
      addQuad(stadiumGroup, pz(1.25, 2.15), px(1.25, 2.15), px(8.4, 6.4), pz(8.4, 6.4), cornerCrowdMat);
      addQuad(stadiumGroup, pz(8.4, 6.4), px(8.4, 6.4), px(8.4, 8.35), pz(8.4, 8.35), cornerLedMat);
      addQuad(stadiumGroup, pz(8.4, 8.35), px(8.4, 8.35), px(9.6, 8.47), pz(9.6, 8.47), steelLightMat);
      addQuad(stadiumGroup, pz(9.6, 8.47), px(9.6, 8.47), px(16.2, 12.6), pz(16.2, 12.6), cornerCrowdMat);
      addQuad(stadiumGroup, pz(16.2, 12.6), px(16.2, 12.6), px(16.2, 14.8), pz(16.2, 14.8), steelMidMat);

      // Torre Faro angolare orientata verso il centro del campo
      const cTower = createFloodlightTower(0, 0, 0, 0.42);
      cTower.position.set(sx * (halfW + 10.5), 14.2, sz * (halfH + 10.5));
      cTower.rotation.y = sx < 0 ? Math.PI / 4 : -Math.PI / 4;
      stadiumGroup.add(cTower);
    } else {
      // Angoli Sud-Ovest e Sud-Est: testata strutturale pulita che chiude le tribune laterali sotto la tettoia Sud
      addQuad(stadiumGroup, px(1.25, 0), px(16.8, 0), px(16.8, 14.8), px(1.25, 2.15), steelDarkMat);
      const endPillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 15.2, 1.6), steelMidMat);
      endPillar.position.set(sx * (halfW + 16.5), 7.6, sz * (halfH + 0.5));
      stadiumGroup.add(endPillar);
      const innerSupport = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.4), steelLightMat);
      innerSupport.position.set(sx * (halfW + 1.6), 2.2, sz * (halfH + 1.6));
      stadiumGroup.add(innerSupport);
    }
  });

  // Cielo blu con griglia leggera (stile sfondo Lobby) oltre il coronamento Nord/Ovest/Est
  const skyMat = new THREE.MeshBasicMaterial({ map: PROC_TEX.stadiumSkyGrid, side: THREE.BackSide, fog: false });
  const skyCyl = new THREE.Mesh(new THREE.CylinderGeometry(86, 86, 56, 28, 1, true), skyMat);
  skyCyl.position.set(0, 14, -4);
  stadiumGroup.add(skyCyl);

  scene.add(stadiumGroup);
  return stadiumGroup;
}

let arenaStadium3d = null;

// --- Perimetro Industriale Notturno Immersivo per Fabbrica Herobot ---
function buildArenaFactoryPerimeter3D(parent, arenaW3, arenaH3) {
  const g = new THREE.Group();
  const halfW = arenaW3 / 2;
  const halfH = arenaH3 / 2;
  arenaFactoryAnim = { conveyors: [], robotArms: [], beacons: [], fans: [] };

  // Terreno scuro esterno
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(arenaW3 + 96, arenaH3 + 96),
    new THREE.MeshBasicMaterial({ color: 0x070c17 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.18;
  g.add(outerGround);

  // Materiali condivisi leggeri
  const steelDarkMat  = new THREE.MeshToonMaterial({ color: 0x131b2b, gradientMap: TOON_GRADIENT });
  const steelMidMat   = new THREE.MeshToonMaterial({ color: 0x263245, gradientMap: TOON_GRADIENT });
  const steelLightMat = new THREE.MeshToonMaterial({ color: 0x475569, gradientMap: TOON_GRADIENT });
  const rustMat       = new THREE.MeshToonMaterial({ color: 0x7c4a2d, gradientMap: TOON_GRADIENT });
  const yellowIndMat  = new THREE.MeshToonMaterial({ color: 0xeab308, gradientMap: TOON_GRADIENT });
  const orangeArmMat  = new THREE.MeshToonMaterial({ color: 0xf97316, gradientMap: TOON_GRADIENT });
  const acidGlowMat   = new THREE.MeshBasicMaterial({ color: 0x4ade22 });
  const lampWarmMat   = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const beaconMat     = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const hazardMat     = new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.hazard, 14, 1) });
  const beamWarmMat   = new THREE.MeshBasicMaterial({
    color: 0xfde68a, transparent: true, opacity: 0.13,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const beamGreenMat  = new THREE.MeshBasicMaterial({
    color: 0x4ade22, transparent: true, opacity: 0.11,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });

  // 1. Muretto bordo campo + fasce giallo/nere industriali
  const lowH = 1.9;
  [
    [0, lowH / 2, -halfH - 0.65, arenaW3 + 2.6, lowH, 1.3],
    [0, 0.75,      halfH + 0.65, arenaW3 + 2.6, 1.5,  1.3],
    [-halfW - 0.65, lowH / 2, 0, 1.3, lowH, arenaH3],
    [ halfW + 0.65, lowH / 2, 0, 1.3, lowH, arenaH3]
  ].forEach(([x, y, z, w, h, d]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steelDarkMat);
    m.position.set(x, y, z);
    g.add(m);
  });

  [
    [0, 0.03, -halfH + 0.16, arenaW3, 0.30],
    [0, 0.03,  halfH - 0.16, arenaW3, 0.30],
    [-halfW + 0.16, 0.03, 0, 0.30, arenaH3],
    [ halfW - 0.16, 0.03, 0, 0.30, arenaH3]
  ].forEach(([x, y, z, w, d]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hazardMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, y, z);
    g.add(strip);
  });

  // Helper: braccio robotico industriale giallo/arancio animato
  function createRobotArm(x, y, z, facingSign) {
    const base = new THREE.Group();
    base.position.set(x, y, z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 1.1, 10), steelDarkMat);
    ped.position.y = 0.55;
    base.add(ped);

    const turret = new THREE.Group();
    turret.position.y = 1.1;
    base.add(turret);

    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 0.55), yellowIndMat);
    lowerArm.position.set(facingSign * 0.4, 1.4, 0);
    lowerArm.rotation.z = -facingSign * 0.25;
    turret.add(lowerArm);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), steelDarkMat);
    joint.position.set(facingSign * 0.8, 2.9, 0);
    turret.add(joint);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.44, 0.44), orangeArmMat);
    upperArm.position.set(facingSign * 1.9, 2.75, 0);
    upperArm.rotation.z = -facingSign * 0.12;
    turret.add(upperArm);

    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.6), steelLightMat);
    claw.position.set(facingSign * 3.1, 2.55, 0);
    turret.add(claw);

    arenaFactoryAnim.robotArms.push({ turret, baseRotY: 0, phase: x * 0.3 + z * 0.2 });
    return base;
  }

  // Helper: silos scorie radioattive con tubo e indicatore verde luminoso
  function createToxicSilo(x, z) {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 9.5, 14), steelMidMat);
    body.position.y = 4.75;
    sg.add(body);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), steelLightMat);
    dome.position.y = 9.5;
    sg.add(dome);
    // Anelli metallici + barra livello acido luminosa
    [2.5, 6.8].forEach(ry => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.58, 0.42, 14), rustMat);
      band.position.y = ry;
      sg.add(band);
    });
    const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.35), acidGlowMat);
    gauge.position.set(0, 4.8, 2.42);
    sg.add(gauge);
    // Tubo di scarico verso l'arena
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 4.8, 8), rustMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0, 1.4, 4.2);
    sg.add(pipe);
    return sg;
  }

  // 2. LATO NORD: Parete alta fabbrica + Passerella + Insegna HEROBOT FACTORY + Silos + Carroponte
  const northWallH = 12.5;
  const northWallZ = -halfH - 9.2;
  const northWallMat = new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.factoryWall, 4, 1) });
  const northWall = new THREE.Mesh(new THREE.PlaneGeometry(arenaW3 + 18, northWallH), northWallMat);
  northWall.position.set(0, northWallH / 2, northWallZ);
  g.add(northWall);

  // Passerella metallica sopraelevata Nord
  const catwalkN = new THREE.Mesh(new THREE.BoxGeometry(arenaW3 + 16, 0.45, 3.2), steelMidMat);
  catwalkN.position.set(0, 5.8, northWallZ + 1.8);
  g.add(catwalkN);
  const railN = new THREE.Mesh(new THREE.BoxGeometry(arenaW3 + 16, 0.16, 0.16), yellowIndMat);
  railN.position.set(0, 6.85, northWallZ + 3.25);
  g.add(railN);

  // Insegna luminosa gigante HEROBOT FACTORY
  const signBacking = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.8, 0.65), steelDarkMat);
  signBacking.position.set(0, 9.6, northWallZ + 0.55);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 3.4), new THREE.MeshBasicMaterial({ map: PROC_TEX.factorySign }));
  signFace.position.z = 0.36;
  signBacking.add(signFace);
  g.add(signBacking);

  // 2 Silos giganti di scorie radioattive ai lati Nord
  g.add(createToxicSilo(-halfW + 6.5, -halfH - 5.2));
  g.add(createToxicSilo( halfW - 6.5, -halfH - 5.2));

  // Carroponte giallo/nero (Overhead Crane) sospeso sul lato Nord
  const craneBeam = new THREE.Mesh(new THREE.BoxGeometry(arenaW3 + 14, 1.35, 1.4), yellowIndMat);
  craneBeam.position.set(0, 12.2, -halfH - 3.6);
  g.add(craneBeam);
  const craneTrolley = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 2.2), steelDarkMat);
  craneTrolley.position.set(-5.5, 11.4, -halfH - 3.6);
  g.add(craneTrolley);
  const craneCable = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 3.2, 6), steelLightMat);
  craneCable.position.set(-5.5, 9.4, -halfH - 3.6);
  g.add(craneCable);
  const craneHook = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), orangeArmMat);
  craneHook.position.set(-5.5, 7.6, -halfH - 3.6);
  g.add(craneHook);

  // 3. LATI OVEST ED EST: Pareti industriali + Nastri trasportatori animati + Bracci robotici
  [-1, 1].forEach(side => {
    const wallX = side * (halfW + 9.2);
    const sideWallMat = new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.factoryWall, 4, 1), side: THREE.DoubleSide });
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(arenaH3 + 18, northWallH), sideWallMat);
    sideWall.position.set(wallX, northWallH / 2, 0);
    sideWall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(sideWall);

    // Passerella laterale
    const cw = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.45, arenaH3 + 16), steelMidMat);
    cw.position.set(side * (halfW + 7.5), 5.8, 0);
    g.add(cw);
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, arenaH3 + 16), yellowIndMat);
    cr.position.set(side * (halfW + 6.1), 6.85, 0);
    g.add(cr);

    // Nastro trasportatore animato parallelo al bordo campo
    const beltX = side * (halfW + 3.6);
    const beltBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, arenaH3 + 2), steelDarkMat);
    beltBase.position.set(beltX, 0.575, 0);
    g.add(beltBase);
    const beltTex = cloneCanvasTex(PROC_TEX.conveyorBelt, 1, 10);
    beltTex.wrapS = THREE.ClampToEdgeWrapping;
    beltTex.wrapT = THREE.RepeatWrapping;
    arenaFactoryAnim.conveyors.push({ tex: beltTex, dir: side });
    const beltTop = new THREE.Mesh(new THREE.PlaneGeometry(2.4, arenaH3 + 2), new THREE.MeshBasicMaterial({ map: beltTex }));
    beltTop.rotation.x = -Math.PI / 2;
    beltTop.position.set(beltX, 1.18, 0);
    g.add(beltTop);

    // Casse/telai robotici appoggiati sul nastro
    [-14, -4, 6, 15].forEach((cz, idx) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 1.5), idx % 2 === 0 ? steelLightMat : rustMat);
      box.position.set(beltX, 1.82, cz);
      g.add(box);
    });

    // 2 Bracci robotici di assemblaggio per lato
    g.add(createRobotArm(side * (halfW + 6.4), 0, -10, -side));
    g.add(createRobotArm(side * (halfW + 6.4), 0,  10, -side));
  });

  // 4. LATO SUD: Tettoia industriale bassa vista dall'alto (non copre mai la visuale) con ventole rotanti
  const roofSpanW = arenaW3 + 24;
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 6.2, halfH + 9.4);
  roofGroup.rotation.x = -0.34;
  g.add(roofGroup);

  const roofTop = new THREE.Mesh(
    new THREE.PlaneGeometry(roofSpanW, 14.5),
    new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.factoryRoof, 4, 1) })
  );
  roofTop.rotation.x = -Math.PI / 2;
  roofGroup.add(roofTop);

  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofSpanW, 0.55, 14.5), steelDarkMat);
  roofSlab.position.y = -0.30;
  roofGroup.add(roofSlab);

  // 3 Ventole di aerazione industriale rotanti sulla tettoia Sud
  [-14, 0, 14].forEach(fx => {
    const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.85, 14), steelMidMat);
    fanHousing.position.set(fx, 0.42, 0.5);
    roofGroup.add(fanHousing);
    const fanHub = new THREE.Group();
    fanHub.position.set(fx, 0.86, 0.5);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.10, 0.52), steelLightMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.10, 3.4), steelLightMat);
    fanHub.add(b1, b2);
    roofGroup.add(fanHub);
    arenaFactoryAnim.fans.push(fanHub);
  });

  // 5. 4 Torri angolari con lampeggianti arancioni rotanti e fasci di luce notturni
  [
    [-halfW - 1.4, -halfH - 1.4],
    [ halfW + 1.4, -halfH - 1.4],
    [-halfW - 1.4,  halfH + 1.4],
    [ halfW + 1.4,  halfH + 1.4]
  ].forEach(([px, pz], idx) => {
    const isNorth = pz < 0;
    const h = isNorth ? 9.5 : 5.2;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.2, h, 2.2), steelDarkMat);
    pil.position.set(px, h / 2, pz);
    g.add(pil);

    // Lampeggiante di avviso rotante in cima
    const beaconGrp = new THREE.Group();
    beaconGrp.position.set(px, h + 0.55, pz);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.8, 10), beaconMat);
    beaconGrp.add(dome);
    g.add(beaconGrp);
    arenaFactoryAnim.beacons.push({ mesh: dome, phase: idx * 1.57 });

    // Lampada e fascio volumetrico (nascosto in modalità Leggera) sui pilastri Nord
    if (isNorth) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 0.8), lampWarmMat);
      lamp.position.set(px, h - 1.1, pz + 1.3);
      g.add(lamp);

      const beam = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 13.0), idx % 2 === 0 ? beamWarmMat : beamGreenMat);
      beam.position.set(px + (px < 0 ? 2.4 : -2.4), h - 6.8, pz + 4.8);
      beam.rotation.x = -0.38;
      beam.rotation.y = px < 0 ? 0.35 : -0.35;
      beam.userData.isStadiumBeam = true;
      beam.visible = state.quality3d === 'hd';
      g.add(beam);
    }
  });

  // 6. Cielo notturno industriale con stelle e skyline di ciminiere
  const skyCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(84, 84, 54, 28, 1, true),
    new THREE.MeshBasicMaterial({ map: PROC_TEX.factoryNightSky, side: THREE.BackSide, fog: false })
  );
  skyCyl.position.set(0, 14, -4);
  g.add(skyCyl);

  parent.add(g);
  return g;
}

// --- Vasche di Acido / Scorie Radioattive 3D ---
function buildArenaHazards3D() {
  if (!arenaHazardsGroup) return;
  clearGroupChildren(arenaHazardsGroup);
  arenaAcidTextures = [];
  if (!ARENA_HAZARDS || ARENA_HAZARDS.length === 0) return;

  const rimMat = new THREE.MeshToonMaterial({ color: 0x1e293b, gradientMap: TOON_GRADIENT });
  const hazStripeMat = new THREE.MeshBasicMaterial({ map: cloneCanvasTex(PROC_TEX.hazard, 4, 1) });

  for (const h of ARENA_HAZARDS) {
    const w3 = h.w * WORLD_SCALE;
    const d3 = h.h * WORLD_SCALE;
    const cx = toWorldX(h.x + h.w / 2);
    const cz = toWorldZ(h.y + h.h / 2);

    const vatGrp = new THREE.Group();
    vatGrp.position.set(cx, 0, cz);

    // Superficie acido radioattivo luminoso animato
    const acidTex = cloneCanvasTex(PROC_TEX.acidVat, 2, 2);
    arenaAcidTextures.push(acidTex);
    const acidMat = new THREE.MeshBasicMaterial({ map: acidTex, color: 0xd9ff70 });
    const acidPlane = new THREE.Mesh(new THREE.PlaneGeometry(w3 - 0.36, d3 - 0.36), acidMat);
    acidPlane.rotation.x = -Math.PI / 2;
    acidPlane.position.y = 0.06;
    vatGrp.add(acidPlane);

    // Alone verde radioattivo sopra la vasca
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(w3 + 1.4, d3 + 1.4),
      new THREE.MeshBasicMaterial({ map: PROC_TEX.glowGreen, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.12;
    vatGrp.add(glow);

    // Bordo rialzato di contenimento giallo/nero sui 4 lati
    const rimH = 0.34, rimT = 0.32;
    [
      [0, rimH / 2, -d3 / 2 + rimT / 2, w3, rimH, rimT],
      [0, rimH / 2,  d3 / 2 - rimT / 2, w3, rimH, rimT],
      [-w3 / 2 + rimT / 2, rimH / 2, 0, rimT, rimH, d3 - rimT * 2],
      [ w3 / 2 - rimT / 2, rimH / 2, 0, rimT, rimH, d3 - rimT * 2]
    ].forEach(([rx, ry, rz, rw, rh, rd]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), rimMat);
      bar.position.set(rx, ry, rz);
      vatGrp.add(bar);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), hazStripeMat);
      top.rotation.x = -Math.PI / 2;
      top.position.set(rx, rh + 0.01, rz);
      vatGrp.add(top);
    });

    arenaHazardsGroup.add(vatGrp);
  }
}

// --- Casse di Legno Distruttibili 3D ---
function buildArenaDestructibles3D() {
  if (!arenaDestructiblesGroup) return;
  clearGroupChildren(arenaDestructiblesGroup);
  arenaDestructible3dList = [];
  if (!ARENA_DESTRUCTIBLES || ARENA_DESTRUCTIBLES.length === 0) return;

  const shadowMat = new THREE.MeshBasicMaterial({
    map: PROC_TEX.crateShadow, transparent: true, depthWrite: false, opacity: 0.78
  });

  for (const d of ARENA_DESTRUCTIBLES) {
    const tw = d.w * WORLD_SCALE;
    const td = d.h * WORLD_SCALE;
    const h3 = 1.82;
    const cx = toWorldX(d.x + d.w / 2);
    const cz = toWorldZ(d.y + d.h / 2);

    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);

    const ao = new THREE.Mesh(new THREE.PlaneGeometry(tw * 1.38, td * 1.38), shadowMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(0.10, 0.024, 0.12);
    grp.add(ao);

    const mesh = addToonMesh(grp, new THREE.BoxGeometry(tw * 0.94, h3, td * 0.94), 0xffffff, {
      pos: [0, h3 / 2, 0], texName: 'woodCrate', unique: true, outlineScale: 1.045
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    arenaDestructiblesGroup.add(grp);
    const entry = { data: d, grp, mesh, baseY: h3 / 2, hitTimer: 0 };
    d._mesh3d = entry;
    arenaDestructible3dList.push(entry);
  }
}

function damageDestructible3D(crateData) {
  const entry = crateData && crateData._mesh3d;
  if (!entry) return;
  entry.hitTimer = 0.16;
  const ratio = clamp(crateData.hp / (crateData.maxHp || 260), 0.25, 1);
  if (entry.mesh && entry.mesh.material && entry.mesh.material.color) {
    entry.mesh.material.color.setRGB(0.65 + 0.35 * ratio, 0.55 + 0.45 * ratio, 0.50 + 0.50 * ratio);
  }
}

function destroyDestructible3D(crateData) {
  const entry = crateData && crateData._mesh3d;
  if (!entry) return;
  entry.grp.visible = false;
}

function updateArenaDynamicProps3D(dt, t) {
  // Animazione scorrimento acido radioattivo
  if (arenaAcidTextures && arenaAcidTextures.length > 0) {
    for (const tex of arenaAcidTextures) {
      tex.offset.x = (t * 0.07) % 1;
      tex.offset.y = Math.sin(t * 0.8) * 0.06;
    }
  }
  // Animazione dettagli fabbrica (nastri, bracci robotici, ventole, lampeggianti)
  if (arenaFactoryAnim) {
    for (const cv of arenaFactoryAnim.conveyors) {
      cv.tex.offset.y = (t * 0.45 * cv.dir) % 1;
    }
    for (const arm of arenaFactoryAnim.robotArms) {
      arm.turret.rotation.y = Math.sin(t * 1.15 + arm.phase) * 0.48;
    }
    for (const fan of arenaFactoryAnim.fans) {
      fan.rotation.y += dt * 3.8;
    }
    for (const bc of arenaFactoryAnim.beacons) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 5.2 + bc.phase);
      bc.mesh.scale.set(1, 0.9 + 0.25 * pulse, 1);
    }
  }
  // Vibrazione casse di legno colpite
  for (const entry of arenaDestructible3dList) {
    if (!entry.grp.visible) continue;
    if (entry.hitTimer > 0) {
      entry.hitTimer = Math.max(0, entry.hitTimer - dt);
      const p = entry.hitTimer / 0.16;
      const s = 1 + Math.sin(p * Math.PI * 3) * 0.08 * p;
      entry.mesh.scale.set(s, 1 - 0.06 * p, s);
    } else if (entry.mesh.scale.x !== 1) {
      entry.mesh.scale.set(1, 1, 1);
    }
  }
}

// --- Ricostruzione Ambiente 3D per la Mappa Attiva (Stadio o Fabbrica) ---
function rebuildArenaEnvironment3D(mapCfg) {
  if (!arenaScene || !arenaEnvGroup) return;
  const m = mapCfg || (typeof getActiveArenaMap === 'function' ? getActiveArenaMap() : { theme: 'stadium', w: 960, h: 1600 });
  const isFactory = m.theme === 'factory_night';
  const arenaW3 = ARENA_W * WORLD_SCALE;
  const arenaH3 = ARENA_H * WORLD_SCALE;

  clearGroupChildren(arenaEnvGroup);
  arenaStadium3d = null;

  // Illuminazione & Atmosfera
  if (isFactory) {
    arenaScene.background = new THREE.Color(0x090f1d);
    arenaScene.fog = new THREE.Fog(0x0b1324, 62, 148);
    if (arenaHemiLight) { arenaHemiLight.color.setHex(0x64748b); arenaHemiLight.groundColor.setHex(0x0f172a); arenaHemiLight.intensity = 0.62; }
    if (arenaKeyLight) { arenaKeyLight.color.setHex(0xffe6b3); arenaKeyLight.intensity = 0.88; }
    if (arenaRimLight) { arenaRimLight.color.setHex(0x4ade22); arenaRimLight.intensity = 0.62; }
  } else {
    arenaScene.background = new THREE.Color(0x1462b3);
    arenaScene.fog = new THREE.Fog(0x1b74cc, 72, 158);
    if (arenaHemiLight) { arenaHemiLight.color.setHex(0xdbeafe); arenaHemiLight.groundColor.setHex(0x1e293b); arenaHemiLight.intensity = 0.72; }
    if (arenaKeyLight) { arenaKeyLight.color.setHex(0xfff6e5); arenaKeyLight.intensity = 0.96; }
    if (arenaRimLight) { arenaRimLight.color.setHex(0x38e8ff); arenaRimLight.intensity = 0.56; }
  }

  // Pavimento
  const floorTex = isFactory ? PROC_TEX.factoryFloor : (arenaExternalFloorTex || PROC_TEX.stadiumFloor);
  arenaFloorMat = new THREE.MeshToonMaterial({
    color: isFactory ? 0xdbe4f0 : 0xe6edf5,
    map: floorTex,
    gradientMap: TOON_GRADIENT
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(arenaW3, arenaH3), arenaFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  arenaEnvGroup.add(floor);

  // Decal tattici sul pavimento
  const decalGroup = new THREE.Group();
  const lineCol = isFactory ? 0x4ade22 : 0x38e8ff;
  const cyanLineMat = new THREE.MeshBasicMaterial({ color: lineCol, transparent: true, opacity: isFactory ? 0.26 : 0.42, depthWrite: false });
  const softLineMat = new THREE.MeshBasicMaterial({ color: isFactory ? 0x94a3b8 : 0xbae6fd, transparent: true, opacity: 0.16, depthWrite: false });

  const midLine = new THREE.Mesh(new THREE.PlaneGeometry(arenaW3 - 0.8, 0.24), cyanLineMat);
  midLine.rotation.x = -Math.PI / 2;
  midLine.position.y = 0.016;
  decalGroup.add(midLine);

  if (!isFactory) {
    const centerOuter = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 40), cyanLineMat);
    centerOuter.rotation.x = -Math.PI / 2;
    centerOuter.position.y = 0.017;
    const centerInner = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 40),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.09, depthWrite: false })
    );
    centerInner.rotation.x = -Math.PI / 2;
    centerInner.position.y = 0.014;
    decalGroup.add(centerOuter, centerInner);

    [-arenaW3 * 0.27, arenaW3 * 0.27].forEach(lx => {
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.14, arenaH3 - 5.0), softLineMat);
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(lx, 0.014, 0);
      decalGroup.add(lane);
    });
  }

  // Pedane di spawn Blu (Sud) e Rossa (Nord)
  const padZ = isFactory ? arenaH3 * 0.455 : arenaH3 * 0.415;
  const padW = isFactory ? arenaW3 * 0.34 : arenaW3 * 0.56;
  const padD = isFactory ? 2.2 : 3.6;
  [
    { z:  padZ, col: 0x38bdf8 },
    { z: -padZ, col: 0xf43f5e }
  ].forEach(pad => {
    const padFill = new THREE.Mesh(
      new THREE.PlaneGeometry(padW, padD),
      new THREE.MeshBasicMaterial({ color: pad.col, transparent: true, opacity: 0.16, depthWrite: false })
    );
    padFill.rotation.x = -Math.PI / 2;
    padFill.position.set(0, 0.015, pad.z);
    const padBorder = new THREE.Mesh(
      new THREE.PlaneGeometry(padW, 0.16),
      new THREE.MeshBasicMaterial({ color: pad.col, transparent: true, opacity: 0.58, depthWrite: false })
    );
    padBorder.rotation.x = -Math.PI / 2;
    padBorder.position.set(0, 0.017, pad.z + (pad.z > 0 ? -padD / 2 : padD / 2));
    decalGroup.add(padFill, padBorder);
  });

  // Fascia AO lungo i 4 bordi
  const edgeAoMat = new THREE.MeshBasicMaterial({ color: 0x09111f, transparent: true, opacity: 0.32, depthWrite: false });
  [
    [0, -arenaH3 / 2 + 0.55, arenaW3, 1.1],
    [0,  arenaH3 / 2 - 0.55, arenaW3, 1.1],
    [-arenaW3 / 2 + 0.55, 0, 1.1, arenaH3],
    [ arenaW3 / 2 - 0.55, 0, 1.1, arenaH3]
  ].forEach(([ex, ez, ew, ed]) => {
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(ew, ed), edgeAoMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(ex, 0.012, ez);
    decalGroup.add(ao);
  });
  arenaEnvGroup.add(decalGroup);

  if (isFactory) {
    buildArenaFactoryPerimeter3D(arenaEnvGroup, arenaW3, arenaH3);
  } else {
    arenaStadium3d = buildArenaStadium3D(arenaEnvGroup, arenaW3, arenaH3);
  }

  buildArenaWalls3D();
  buildArenaBushes3D();
  buildArenaHazards3D();
  buildArenaDestructibles3D();
}

// --- Costruzione Scena Arena 3D ---
function initArena3DScene() {
  arenaScene = new THREE.Scene();
  arenaScene.background = new THREE.Color(0x1462b3);
  if (studioEnvMap) arenaScene.environment = studioEnvMap;
  arenaScene.fog = new THREE.Fog(0x1b74cc, 72, 158);

  arenaCamera = new THREE.PerspectiveCamera(50, VIEW_W / VIEW_H, 0.5, 190);

  arenaHemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
  arenaScene.add(arenaHemiLight);

  arenaKeyLight = new THREE.DirectionalLight(0xfff6e5, 0.96);
  arenaKeyLight.position.set(16, 32, 18);
  arenaKeyLight.castShadow = (state.quality3d === 'hd');
  arenaKeyLight.shadow.mapSize.set(1024, 1024);
  arenaKeyLight.shadow.camera.left = -28;
  arenaKeyLight.shadow.camera.right = 28;
  arenaKeyLight.shadow.camera.top = 35;
  arenaKeyLight.shadow.camera.bottom = -35;
  arenaKeyLight.shadow.camera.near = 6;
  arenaKeyLight.shadow.camera.far = 90;
  arenaKeyLight.shadow.bias = -0.0008;
  arenaScene.add(arenaKeyLight);

  arenaRimLight = new THREE.DirectionalLight(0x38e8ff, 0.56);
  arenaRimLight.position.set(-16, 18, -22);
  arenaScene.add(arenaRimLight);

  arenaEnvGroup = new THREE.Group();
  arenaScene.add(arenaEnvGroup);

  arenaWallsGroup = new THREE.Group();
  arenaScene.add(arenaWallsGroup);
  arenaBushesGroup = new THREE.Group();
  arenaScene.add(arenaBushesGroup);
  arenaHazardsGroup = new THREE.Group();
  arenaScene.add(arenaHazardsGroup);
  arenaDestructiblesGroup = new THREE.Group();
  arenaScene.add(arenaDestructiblesGroup);

  rebuildArenaEnvironment3D(typeof getActiveArenaMap === 'function' ? getActiveArenaMap() : null);

  // Mirino Lock-On rotante ai piedi del nemico bersagliato
  arenaLockReticle = new THREE.Group();
  arenaLockOuter = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.40, 6),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
  );
  const lockInner = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.0, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  arenaLockOuter.rotation.x = -Math.PI / 2;
  lockInner.rotation.x = -Math.PI / 2;
  arenaLockReticle.add(arenaLockOuter, lockInner);
  arenaLockReticle.position.y = 0.06;
  arenaLockReticle.visible = false;
  arenaScene.add(arenaLockReticle);

  // Anteprima 3D della gittata dei colpi (indipendente per Braccio SX e Braccio DX)
  arenaAimPreviewGroup = new THREE.Group();
  arenaScene.add(arenaAimPreviewGroup);
  arenaAimSlots.leftArm = createArmAimPreview3D();
  arenaAimSlots.rightArm = createArmAimPreview3D();
  arenaAimSlots.stolenArm = createArmAimPreview3D();
  arenaAimPreviewGroup.add(arenaAimSlots.leftArm.grp, arenaAimSlots.rightArm.grp, arenaAimSlots.stolenArm.grp);

  // Gruppo dinamico pulito ad ogni nuova partita (Fighters, Proiettili, CTF, VFX)
  arenaDynamicGroup = new THREE.Group();
  arenaScene.add(arenaDynamicGroup);
}

function createFlag3D(team) {
  const grp = new THREE.Group();
  const col = team === 'blue' ? 0x38bdf8 : 0xf43f5e;
  addToonMesh(grp, new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), 0xe2e8f0, { pos: [0, 1.5, 0], outlineScale: 1.15 });
  addToonMesh(grp, new THREE.SphereGeometry(0.20, 8, 8), 0xfacc15, { pos: [0, 3.05, 0], outlineScale: 1.1 });
  const banner = addToonMesh(grp, new THREE.BoxGeometry(1.45, 0.85, 0.10), col, { pos: [0.76, 2.50, 0], emissive: col, emissiveIntensity: 0.25, outlineScale: 1.07 });
  const dropRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.12, 24),
    new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  dropRing.rotation.x = -Math.PI / 2;
  dropRing.position.y = 0.06;
  dropRing.visible = false;
  grp.add(dropRing);
  return { grp, banner, dropRing };
}

function buildArenaCtf3D(ctf) {
  if (!ctf || !arenaDynamicGroup) return null;
  const obj = { bases: {}, flags: {} };
  ['blue', 'red'].forEach(team => {
    const b = ctf.bases[team];
    const col = team === 'blue' ? 0x38bdf8 : 0xf43f5e;
    const baseGrp = new THREE.Group();
    baseGrp.position.set(toWorldX(b.x), 0.03, toWorldZ(b.y));
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.85, 28),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.26, side: THREE.DoubleSide })
    );
    disc.rotation.x = -Math.PI / 2;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.65, 1.92, 28),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    baseGrp.add(disc, ring);
    arenaDynamicGroup.add(baseGrp);
    obj.bases[team] = { grp: baseGrp, ring };

    const fl = createFlag3D(team);
    fl.grp.position.set(toWorldX(b.x), 0, toWorldZ(b.y));
    arenaDynamicGroup.add(fl.grp);
    obj.flags[team] = fl;
  });
  return obj;
}

function buildArenaEscort3D(escort) {
  if (!escort || !arenaDynamicGroup) return null;
  const teamCol = escort.escortTeam === 'blue' ? 0x38bdf8 : 0xf43f5e;
  const trackGrp = new THREE.Group();

  // Binario / linea luminosa a terra lungo i waypoint del percorso
  const railMat = new THREE.MeshBasicMaterial({ color: teamCol, transparent: true, opacity: 0.55, depthWrite: false });
  const coreRailMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72, depthWrite: false });
  const pts = escort.path || [];
  for (let i = 0; i < pts.length - 1; i++) {
    const x1 = toWorldX(pts[i].x), z1 = toWorldZ(pts[i].y);
    const x2 = toWorldX(pts[i + 1].x), z2 = toWorldZ(pts[i + 1].y);
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ang = Math.atan2(dx, dz);

    const seg = new THREE.Mesh(new THREE.PlaneGeometry(0.55, len), railMat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -ang;
    seg.position.set((x1 + x2) / 2, 0.032, (z1 + z2) / 2);
    trackGrp.add(seg);

    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len), coreRailMat);
    inner.rotation.x = -Math.PI / 2;
    inner.rotation.z = -ang;
    inner.position.set((x1 + x2) / 2, 0.036, (z1 + z2) / 2);
    trackGrp.add(inner);
  }

  // Pedana di arrivo allo spawn avversario
  const endPt = pts[pts.length - 1];
  if (endPt) {
    const goalGrp = new THREE.Group();
    goalGrp.position.set(toWorldX(endPt.x), 0.04, toWorldZ(endPt.y));
    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 2.15, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    goalRing.rotation.x = -Math.PI / 2;
    const goalFill = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 28),
      new THREE.MeshBasicMaterial({ color: teamCol, side: THREE.DoubleSide, transparent: true, opacity: 0.25 })
    );
    goalFill.rotation.x = -Math.PI / 2;
    goalGrp.add(goalFill, goalRing);
    trackGrp.add(goalGrp);
  }
  arenaDynamicGroup.add(trackGrp);

  // Modello 3D del Robot di Scorta (chassis cingolato + nucleo luminoso + beacon)
  const robotGrp = new THREE.Group();
  robotGrp.position.set(toWorldX(escort.x), 0, toWorldZ(escort.y));

  // Anello zona di controllo a terra
  const ctrlR3 = escort.controlRadius * WORLD_SCALE;
  const zoneRingMat = new THREE.MeshBasicMaterial({ color: teamCol, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false });
  const zoneFillMat = new THREE.MeshBasicMaterial({ color: teamCol, side: THREE.DoubleSide, transparent: true, opacity: 0.14, depthWrite: false });
  const zoneRing = new THREE.Mesh(new THREE.RingGeometry(ctrlR3 - 0.18, ctrlR3, 36), zoneRingMat);
  zoneRing.rotation.x = -Math.PI / 2;
  zoneRing.position.y = 0.045;
  const zoneFill = new THREE.Mesh(new THREE.CircleGeometry(ctrlR3 - 0.18, 36), zoneFillMat);
  zoneFill.rotation.x = -Math.PI / 2;
  zoneFill.position.y = 0.04;
  robotGrp.add(zoneFill, zoneRing);

  // Corpo orientabile del robot
  const body = new THREE.Group();
  robotGrp.add(body);
  // Cingoli laterali
  [-0.92, 0.92].forEach(sx => {
    addToonMesh(body, new THREE.BoxGeometry(0.42, 0.65, 2.2), 0x1e293b, { pos: [sx, 0.36, 0], finish: 'metal' });
  });
  // Scafo centrale corazzato
  addToonMesh(body, makeBeveledBox(1.55, 0.95, 1.85, 0.12, 0.05), 0xe2e8f0, { pos: [0, 0.88, 0], texName: 'metalPanel', finish: 'armor' });
  addToonMesh(body, makeBeveledBox(1.25, 0.35, 1.45, 0.08, 0.03), teamCol, { pos: [0, 1.48, -0.05], finish: 'armor' });
  // Visiera frontale e nucleo energetico
  addToonMesh(body, makeBeveledBox(0.95, 0.32, 0.18, 0.05, 0.02), 0x0f172a, { pos: [0, 1.02, 0.92], outline: false });
  const coreBeacon = addToonMesh(body, new THREE.SphereGeometry(0.28, 12, 10), teamCol, {
    pos: [0, 1.88, -0.05], emissive: teamCol, emissiveIntensity: 0.9, finish: 'glow', outline: false
  });
  addToonMesh(body, new THREE.CylinderGeometry(0.08, 0.12, 0.32, 10), 0x475569, { pos: [0, 1.66, -0.05], finish: 'metal' });

  // Scudo di rigenerazione (visibile solo quando è a 0 HP e recupera +200 HP/s)
  const shieldGrp = new THREE.Group();
  shieldGrp.position.y = 1.1;
  shieldGrp.add(new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.75, 1),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  ));
  shieldGrp.add(new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.78, 1),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, wireframe: true })
  ));
  shieldGrp.visible = false;
  robotGrp.add(shieldGrp);

  arenaDynamicGroup.add(robotGrp);
  return { trackGrp, robotGrp, body, coreBeacon, zoneRingMat, zoneFillMat, shieldGrp };
}

// Caricamento opzionale pavimento.png dalla cartella assets/ (ricampionato 512x512 POT per evitare texture nere in WebGL/Safari)
function tryLoadExternalArenaFloor() {
  const img = new Image();
  img.onload = () => {
    if (!arenaFloorMat || typeof THREE === 'undefined') return;
    if (!img.naturalWidth || !img.naturalHeight) return;
    try {
      const tile = document.createElement('canvas');
      tile.width = 512;
      tile.height = 512;
      const tctx = tile.getContext('2d');
      if (!tctx) return;
      tctx.fillStyle = '#738294';
      tctx.fillRect(0, 0, 512, 512);
      tctx.drawImage(img, 0, 0, 512, 512);

      // Verifica che il canvas non sia bloccato (tainted) o completamente nero
      const sample = tctx.getImageData(256, 256, 1, 1).data;
      if (sample[3] === 0) return;

      const tex = new THREE.CanvasTexture(tile);
      tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(12, 20);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      arenaExternalFloorTex = tex;
      const curMap = typeof getActiveArenaMap === 'function' ? getActiveArenaMap() : null;
      if (!curMap || curMap.theme === 'stadium') {
        arenaFloorMat.color.setHex(0xe4ecf4);
        arenaFloorMat.map = tex;
        arenaFloorMat.needsUpdate = true;
      }
    } catch (err) {
      // In caso di errore (es. apertura da file:// locale), mantiene la texture procedurale HD
      console.warn('Fallback pavimento procedurale:', err);
    }
  };
  img.src = 'assets/pavimento.png';
}

// --- Anteprima 3D della gittata dal braccio attivo (linea, ventaglio, splash e arco bomba) ---
function createArmAimPreview3D() {
  const grp = new THREE.Group();
  grp.visible = false;

  // Fino a 3 corsie (1 per armi singole, 2 per Fucile a Impulsi, 3 per Triplo Raggio)
  // Geometria costruita sul piano XZ estesa da z = 0 fino a z = +1 (allineata con angle2dToYaw3d)
  const lanes = [];
  const tipShape = new THREE.Shape();
  tipShape.moveTo(0, 0.36);
  tipShape.lineTo(-0.30, -0.14);
  tipShape.lineTo(0.30, -0.14);
  tipShape.closePath();
  const sharedTipGeo = new THREE.ShapeGeometry(tipShape);
  sharedTipGeo.rotateX(Math.PI / 2); // punta rivolta lungo +Z

  for (let i = 0; i < 3; i++) {
    const laneGrp = new THREE.Group();

    const fillGeo = new THREE.PlaneGeometry(1, 1);
    fillGeo.rotateX(-Math.PI / 2);
    fillGeo.translate(0, 0, 0.5);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);

    const lineGeo = new THREE.PlaneGeometry(1, 1);
    lineGeo.rotateX(-Math.PI / 2);
    lineGeo.translate(0, 0, 0.5);
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false
    });
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.position.y = 0.015;

    const tipMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false
    });
    const tipMesh = new THREE.Mesh(sharedTipGeo, tipMat);
    tipMesh.position.y = 0.02;

    laneGrp.add(fillMesh, lineMesh, tipMesh);
    grp.add(laneGrp);
    lanes.push({ laneGrp, fillMesh, fillMat, lineMesh, lineMat, tipMesh, tipMat });
  }

  // Cerchio impatto / splash (Cannone Pesante e Lancia-Bomba)
  const impactGrp = new THREE.Group();
  const impactFillMat = new THREE.MeshBasicMaterial({
    color: 0xf97316, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false
  });
  const impactFill = new THREE.Mesh(new THREE.CircleGeometry(1, 30), impactFillMat);
  impactFill.rotation.x = -Math.PI / 2;

  const impactRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false
  });
  const impactRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 30), impactRingMat);
  impactRing.rotation.x = -Math.PI / 2;
  impactRing.position.y = 0.015;

  impactGrp.add(impactFill, impactRing);
  impactGrp.visible = false;
  grp.add(impactGrp);

  // Sfere arco parabolico per Lancia-Bomba
  const arcDots = [];
  const dotGeo = new THREE.SphereGeometry(0.13, 8, 8);
  for (let i = 0; i < 12; i++) {
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.88 });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.visible = false;
    grp.add(dot);
    arcDots.push({ mesh: dot, mat: dotMat });
  }

  return { grp, lanes, impactGrp, impactFillMat, impactRingMat, arcDots };
}

function hideArmAimPreviews3D() {
  if (arenaAimSlots.leftArm) arenaAimSlots.leftArm.grp.visible = false;
  if (arenaAimSlots.rightArm) arenaAimSlots.rightArm.grp.visible = false;
  if (arenaAimSlots.stolenArm) arenaAimSlots.stolenArm.grp.visible = false;
}

function updateArmAimPreview3D(slotKey, opts) {
  const slot = arenaAimSlots[slotKey];
  if (!slot) return;

  // Elimina l'anteprima per tutte le armi che sparano dritte (incluso il Cannone Pesante)
  if (!opts || !opts.visible || !opts.item || !opts.item.lob) {
    slot.grp.visible = false;
    return;
  }

  const { ox, oy, angle, item, manual, targetDist, reloading } = opts;
  const baseColor = item.color || (manual ? '#facc15' : '#38bdf8');
  const colHex = new THREE.Color(baseColor);
  const rimHex = new THREE.Color(manual ? '#fef08a' : '#ffffff');
  const alphaMult = reloading ? 0.45 : 1.0;

  slot.grp.visible = true;
  // Per le armi a lancio nasconde fasce dritte e pallini dell'arco: mostra solo dove atterrerà il colpo
  slot.lanes.forEach(l => { l.laneGrp.visible = false; });
  slot.arcDots.forEach(d => { d.mesh.visible = false; });

  const d = clamp(targetDist || item.range, 90, item.range);
  const tx = clamp(ox + Math.cos(angle) * d, 12, ARENA_W - 12);
  const ty = clamp(oy + Math.sin(angle) * d, 12, ARENA_H - 12);
  const r3 = Math.max(0.5, (item.splash || 68) * WORLD_SCALE);

  slot.impactGrp.visible = true;
  slot.impactGrp.position.set(toWorldX(tx), 0.09, toWorldZ(ty));
  slot.impactGrp.scale.setScalar(r3);
  slot.impactFillMat.color.copy(colHex);
  slot.impactFillMat.opacity = 0.25 * alphaMult;
  slot.impactRingMat.color.copy(rimHex);
  slot.impactRingMat.opacity = 0.92 * alphaMult;
}


// --- Materiali cache leggeri per proiettili, glow e scie (zero allocazioni ripetitive) ---
function getCachedProjMat(colorHex, opacity = 0.92) {
  const key = `${colorHex}_${opacity}`;
  if (PROJ_MAT_CACHE.has(key)) return PROJ_MAT_CACHE.get(key);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: opacity < 1, opacity });
  PROJ_MAT_CACHE.set(key, mat);
  return mat;
}

function getCachedGlowSpriteMat(texKey) {
  if (PROJ_GLOW_MAT_CACHE.has(texKey)) return PROJ_GLOW_MAT_CACHE.get(texKey);
  const tex = PROC_TEX[texKey] || PROC_TEX.glowCyan;
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  PROJ_GLOW_MAT_CACHE.set(texKey, mat);
  return mat;
}

function addCachedGlowSprite(parent, texKey, scale, pos) {
  const sp = new THREE.Sprite(getCachedGlowSpriteMat(texKey));
  sp.scale.set(scale, scale, 1);
  sp.position.set(pos[0], pos[1], pos[2]);
  parent.add(sp);
  return sp;
}

function getCachedTrailMat(colorHex) {
  const key = String(colorHex);
  if (TRAIL_MAT_CACHE.has(key)) return TRAIL_MAT_CACHE.get(key);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex, transparent: true, opacity: 0.52,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
  });
  TRAIL_MAT_CACHE.set(key, mat);
  return mat;
}

// --- Costruzione Proiettili 3D stile Brawl Stars (doppio strato + silhouette per ogni arma) ---
function createProjectileVisual3D(weaponId, colorHex, r3d, opts = {}) {
  const grp = new THREE.Group();
  const outerMat = getCachedProjMat(colorHex, 0.92);
  const coreMat  = getBasicMat(0xffffff);

  let glowKey = 'glowCyan';
  if (weaponId === 'minigun' || weaponId === 'bomber' || opts.homing) glowKey = 'glowOrange';
  else if (weaponId === 'triple') glowKey = 'glowPurple';
  else if (weaponId === 'cannon') glowKey = 'glowRed';
  else if (weaponId === 'pulse_rifle') glowKey = 'glowGreen';
  else if (weaponId === 'whiplash' || weaponId === 'feral_claw') glowKey = 'glowPink';

  if (opts.homing) {
    const body = new THREE.Mesh(SHARED_GEO.projDart, outerMat);
    body.scale.set(r3d * 1.35, r3d * 1.35, r3d * 1.65);
    const core = new THREE.Mesh(SHARED_GEO.projDart, coreMat);
    core.scale.set(r3d * 0.72, r3d * 0.72, r3d * 1.15);
    grp.add(body, core);
    addCachedGlowSprite(grp, 'glowOrange', r3d * 4.2, [0, 0, -r3d * 1.4]);
  } else if (weaponId === 'bomber' || opts.lob) {
    const shell = new THREE.Mesh(SHARED_GEO.projSphere, getToonMat(0x1e293b, { finish: 'metal' }));
    shell.scale.setScalar(r3d * 1.05);
    const rim = new THREE.Mesh(SHARED_GEO.projSphere, getCachedProjMat(colorHex, 0.88));
    rim.scale.set(r3d * 1.24, r3d * 0.42, r3d * 1.24);
    const spark = addCachedGlowSprite(grp, PROC_TEX.muzzleStar ? 'muzzleStar' : 'glowOrange', r3d * 3.1, [0, r3d * 1.2, 0]);
    grp.add(shell, rim);
    grp.userData.fuseSpark = spark;
  } else if (weaponId === 'cannon') {
    const outer = new THREE.Mesh(SHARED_GEO.projSphere, outerMat);
    outer.scale.setScalar(r3d * 1.15);
    const core = new THREE.Mesh(SHARED_GEO.projSphere, coreMat);
    core.scale.setScalar(r3d * 0.62);
    const ring = new THREE.Mesh(SHARED_GEO.projRing, getBasicMat(0xfef08a));
    ring.scale.setScalar(r3d * 0.95);
    grp.add(outer, core, ring);
    grp.userData.spinRing = ring;
    addCachedGlowSprite(grp, glowKey, r3d * 4.4, [0, 0, 0]);
  } else if (weaponId === 'triple') {
    const arcOuter = new THREE.Mesh(SHARED_GEO.projCrescent, outerMat);
    arcOuter.scale.setScalar(r3d * 1.35);
    const arcCore = new THREE.Mesh(SHARED_GEO.projCrescent, coreMat);
    arcCore.scale.set(r3d * 1.25, r3d * 0.65, r3d * 0.85);
    grp.add(arcOuter, arcCore);
    addCachedGlowSprite(grp, glowKey, r3d * 3.8, [0, 0, 0]);
  } else if (weaponId === 'charged_fist') {
    const waveOuter = new THREE.Mesh(SHARED_GEO.projCrescent, outerMat);
    waveOuter.scale.set(r3d * 1.15, r3d * 0.95, r3d * 1.15);
    const waveCore = new THREE.Mesh(SHARED_GEO.projCrescent, coreMat);
    waveCore.scale.set(r3d * 0.95, r3d * 0.55, r3d * 0.72);
    grp.add(waveOuter, waveCore);
    addCachedGlowSprite(grp, 'glowOrange', r3d * 3.6, [0, 0, 0]);
  } else if (weaponId === 'whiplash') {
    const tipOuter = new THREE.Mesh(SHARED_GEO.projDart, outerMat);
    tipOuter.scale.set(r3d * 1.15, r3d * 1.15, r3d * 1.55);
    const tipCore = new THREE.Mesh(SHARED_GEO.projDart, coreMat);
    tipCore.scale.set(r3d * 0.58, r3d * 0.58, r3d * 1.22);
    const ring = new THREE.Mesh(SHARED_GEO.projRing, getBasicMat(0xfce7f3));
    ring.scale.setScalar(r3d * 0.85);
    grp.add(tipOuter, tipCore, ring);
    grp.userData.spinRing = ring;
    addCachedGlowSprite(grp, 'glowPink', r3d * 4.0, [0, 0, 0]);
  } else if (weaponId === 'pulse_rifle') {
    const outer = new THREE.Mesh(SHARED_GEO.projBolt, outerMat);
    outer.scale.set(r3d * 1.1, r3d * 1.1, r3d * 1.45);
    const core = new THREE.Mesh(SHARED_GEO.projBolt, coreMat);
    core.scale.set(r3d * 0.55, r3d * 0.6, r3d * 1.25);
    grp.add(outer, core);
    addCachedGlowSprite(grp, glowKey, r3d * 3.2, [0, 0, 0]);
  } else if (weaponId === 'minigun') {
    const outer = new THREE.Mesh(SHARED_GEO.projBolt, outerMat);
    outer.scale.set(r3d * 0.95, r3d * 0.95, r3d * 1.55);
    const core = new THREE.Mesh(SHARED_GEO.projBolt, coreMat);
    core.scale.set(r3d * 0.5, r3d * 0.55, r3d * 1.3);
    grp.add(outer, core);
    addCachedGlowSprite(grp, 'glowOrange', r3d * 2.8, [0, 0, 0]);
  } else {
    // P-STL (Blaster): dardo energetico affusolato
    const outer = new THREE.Mesh(SHARED_GEO.projDart, outerMat);
    outer.scale.set(r3d * 1.3, r3d * 1.3, r3d * 1.35);
    const core = new THREE.Mesh(SHARED_GEO.projDart, coreMat);
    core.scale.set(r3d * 0.68, r3d * 0.68, r3d * 1.05);
    grp.add(outer, core);
    addCachedGlowSprite(grp, glowKey, r3d * 3.5, [0, 0, 0]);
  }
  return grp;
}

// --- Scia a nastro continua (Ribbon Trail) leggera ---
function createRibbonTrail3D(colorHex, width = 0.34, segments = 6) {
  const verts = new Float32Array((segments + 1) * 2 * 3);
  const indices = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex(indices);
  const mat = getCachedTrailMat(colorHex);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, geo, mat, width, segments, pts: [] };
}

function updateRibbonTrail3D(trail, x3, y3, z3) {
  if (!trail) return;
  trail.pts.unshift([x3, y3, z3]);
  const maxPts = trail.segments + 1;
  if (trail.pts.length > maxPts) trail.pts.length = maxPts;
  while (trail.pts.length < maxPts) trail.pts.push([x3, y3, z3]);

  const pos = trail.geo.attributes.position.array;
  for (let i = 0; i < maxPts; i++) {
    const p = trail.pts[i];
    const next = trail.pts[Math.min(i + 1, maxPts - 1)];
    const prev = trail.pts[Math.max(i - 1, 0)];
    const dx = prev[0] - next[0], dz = prev[2] - next[2];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const halfW = trail.width * (1 - i / (maxPts - 1)) * 0.5;
    const idx = i * 6;
    pos[idx]     = p[0] + nx * halfW; pos[idx + 1] = p[1]; pos[idx + 2] = p[2] + nz * halfW;
    pos[idx + 3] = p[0] - nx * halfW; pos[idx + 4] = p[1]; pos[idx + 5] = p[2] - nz * halfW;
  }
  trail.geo.attributes.position.needsUpdate = true;
}

// --- Vibrazione casse colpite & Pulse LED stadio ---
function triggerWallHit3D(px, py, vx, vy) {
  const wx = toWorldX(px), wz = toWorldZ(py);
  const sp = Math.hypot(vx, vy) || 1;
  const dx = vx / sp, dz = vy / sp;
  for (const tile of arenaWall3dTiles) {
    const d = Math.hypot(tile.baseX - wx, tile.baseZ - wz);
    if (d < 2.2) {
      tile.hitTimer = 0.16;
      tile.hitDirX = dx;
      tile.hitDirZ = dz;
    }
  }
}

function triggerStadiumPulse3D(colorHex = 0xfacc15, duration = 0.95) {
  arenaStadiumPulse.timer = duration;
  arenaStadiumPulse.maxTimer = duration;
  if (arenaStadiumPulse.color) arenaStadiumPulse.color.set(colorHex);
}


// --- Estrazione normalizzata (centrata in XZ e poggiata su Y=0) per prop .GLB dell'arena ---
function getNormalizedArenaGlbAsset(url) {
  if (!url || !GLB_CACHE.has(url)) return null;
  if (ARENA_GLB_NORM_CACHE.has(url)) return ARENA_GLB_NORM_CACHE.get(url);
  const root = GLB_CACHE.get(url);
  root.updateMatrixWorld(true);
  let srcMesh = null;
  root.traverse(o => { if (!srcMesh && o.isMesh && o.geometry) srcMesh = o; });
  if (!srcMesh) return null;

  const geo = srcMesh.geometry.clone();
  geo.applyMatrix4(srcMesh.matrixWorld);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const minY = bb.min.y;
  geo.translate(-cx, -minY, -cz);
  geo.computeBoundingBox();
  const nb = geo.boundingBox;
  const sizeX = Math.max(0.01, nb.max.x - nb.min.x);
  const sizeY = Math.max(0.01, nb.max.y - nb.min.y);
  const sizeZ = Math.max(0.01, nb.max.z - nb.min.z);

  const rawMat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
  const mat = rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial({ color: 0x94a3b8 });
  if (mat.map) mat.map.encoding = THREE.sRGBEncoding;
  if (mat.emissiveMap) mat.emissiveMap.encoding = THREE.sRGBEncoding;

  const entry = { geo, mat, sizeX, sizeY, sizeZ };
  ARENA_GLB_NORM_CACHE.set(url, entry);
  return entry;
}

function clearGroupChildren(grp) {
  if (!grp) return;
  while (grp.children.length > 0) grp.remove(grp.children[0]);
}

// --- Muri/Casse 3D dell'arena (InstancedMesh con assets/cassa.glb + fallback procedurale) ---
function buildArenaWalls3D() {
  if (!arenaWallsGroup) return;
  clearGroupChildren(arenaWallsGroup);
  arenaWall3dTiles = [];

  const crateUrl = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.arena && MODEL_REGISTRY.arena.crate) || null;
  const glbCrate = getNormalizedArenaGlbAsset(crateUrl);
  arenaPropsGlbState.crate = !!glbCrate;

  const crateShadowMat = new THREE.MeshBasicMaterial({
    map: PROC_TEX.crateShadow, transparent: true, depthWrite: false, opacity: 0.82
  });

  // Pre-calcola tutte le celle cassa
  const specs = [];
  const h3 = 2.05;
  for (let wi = 0; wi < ARENA_WALLS.length; wi++) {
    const w = ARENA_WALLS[wi];
    const cols = Math.max(1, Math.round(w.w / 46));
    const rows = Math.max(1, Math.round(w.h / 46));
    const tw = (w.w / cols) * WORLD_SCALE;
    const td = (w.h / rows) * WORLD_SCALE;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = toWorldX(w.x + (c + 0.5) * (w.w / cols));
        const cz = toWorldZ(w.y + (r + 0.5) * (w.h / rows));
        const seed = (wi * 17 + r * 7 + c * 13);
        const isSquareish = Math.abs(tw - td) < 0.22;
        const rotY = isSquareish ? (seed % 4) * (Math.PI * 0.5) : (seed % 2) * Math.PI;
        specs.push({ cx, cz, tw, td, h3, rotY });
      }
    }
  }

  // Ombre di contatto morbide alla base (piantano ogni cassa a terra)
  for (const s of specs) {
    const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(s.tw * 1.42, s.td * 1.42), crateShadowMat);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.set(s.cx + 0.12, 0.022, s.cz + 0.14);
    arenaWallsGroup.add(aoPlane);
  }

  if (glbCrate && _propDummy) {
    const mat = glbCrate.mat.clone();
    if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 1.35;
    mat.needsUpdate = true;

    const instMesh = new THREE.InstancedMesh(glbCrate.geo, mat, specs.length);
    instMesh.castShadow = true;
    instMesh.receiveShadow = true;
    instMesh.frustumCulled = false;

    specs.forEach((s, idx) => {
      const baseSX = (s.tw * 0.985) / glbCrate.sizeX;
      const baseSY = s.h3 / glbCrate.sizeY;
      const baseSZ = (s.td * 0.985) / glbCrate.sizeZ;
      _propDummy.position.set(s.cx, 0, s.cz);
      _propDummy.rotation.set(0, s.rotY, 0);
      _propDummy.scale.set(baseSX, baseSY, baseSZ);
      _propDummy.updateMatrix();
      instMesh.setMatrixAt(idx, _propDummy.matrix);

      arenaWall3dTiles.push({
        instMesh, instIndex: idx,
        baseX: s.cx, baseY: 0, baseZ: s.cz,
        baseSX, baseSY, baseSZ, rotY: s.rotY,
        hitTimer: 0, hitDirX: 0, hitDirZ: 0, dirty: false
      });
    });
    instMesh.instanceMatrix.needsUpdate = true;
    arenaWallsGroup.add(instMesh);
  } else {
    // Fallback procedurale finché cassa.glb non è scaricato
    for (const s of specs) {
      const crate = addToonMesh(arenaWallsGroup, new THREE.BoxGeometry(s.tw * 0.96, s.h3, s.td * 0.96), 0xffffff, {
        pos: [s.cx, s.h3 / 2, s.cz], texName: 'metalCrate', outlineScale: 1.045
      });
      crate.castShadow = true;
      crate.receiveShadow = true;
      arenaWall3dTiles.push({
        mesh: crate, baseX: s.cx, baseY: s.h3 / 2, baseZ: s.cz,
        baseSX: 1, baseSY: 1, baseSZ: 1, rotY: 0,
        hitTimer: 0, hitDirX: 0, hitDirZ: 0, dirty: false
      });
    }
  }
}

// --- Cespugli Blu 3D dell'arena (1 InstancedMesh per cespuglio con assets/cespuglio.glb + fallback) ---
function buildArenaBushes3D() {
  if (!arenaBushesGroup) return;
  clearGroupChildren(arenaBushesGroup);
  arenaBush3dGroups = [];

  const bushUrl = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.arena && MODEL_REGISTRY.arena.bush) || null;
  const glbBush = getNormalizedArenaGlbAsset(bushUrl);
  arenaPropsGlbState.bush = !!glbBush;

  const bushShadowMat = new THREE.MeshBasicMaterial({
    map: PROC_TEX.blobShadow, transparent: true, depthWrite: false, opacity: 0.54
  });

  ARENA_BUSHES.forEach((b, bi) => {
    const cols = Math.max(2, Math.round(b.w / 42));
    const rows = Math.max(2, Math.round(b.h / 42));
    const tw = (b.w / cols) * WORLD_SCALE;
    const td = (b.h / rows) * WORLD_SCALE;
    const grp = new THREE.Group();
    const mats = [];
    const tufts = [];

    const cellList = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = toWorldX(b.x + (c + 0.5) * (b.w / cols));
        const cz = toWorldZ(b.y + (r + 0.5) * (b.h / rows));
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), bushShadowMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(cx, 0.02, cz);
        grp.add(sh);
        cellList.push({ r, c, cx, cz });
      }
    }

    if (glbBush && _propDummy) {
      const mat = glbBush.mat.clone();
      if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 1.18;
      if (mat.emissive) {
        mat.emissive.setHex(0x072642);
        mat.emissiveIntensity = 0.24;
      }
      mat.transparent = false;
      mat.opacity = 1.0;
      mat.depthWrite = true;
      mat.needsUpdate = true;
      mats.push(mat);

      const instMesh = new THREE.InstancedMesh(glbBush.geo, mat, cellList.length);
      instMesh.castShadow = false;
      instMesh.receiveShadow = true;
      instMesh.frustumCulled = false;

      cellList.forEach((cell, idx) => {
        const baseRotY = 0;
        const baseSX = (tw * 1.24) / glbBush.sizeX;
        const baseSY = 1.88 / glbBush.sizeY;
        const baseSZ = (td * 1.24) / glbBush.sizeZ;

        _propDummy.position.set(cell.cx, 0, cell.cz);
        _propDummy.rotation.set(0, baseRotY, 0);
        _propDummy.scale.set(baseSX, baseSY, baseSZ);
        _propDummy.updateMatrix();
        instMesh.setMatrixAt(idx, _propDummy.matrix);

        tufts.push({
          instMesh, instIndex: idx,
          cx: cell.cx, cz: cell.cz,
          phase: (cell.r * 3 + cell.c * 5 + bi) * 0.7,
          baseRotY, baseSX, baseSY, baseSZ,
          rustle: 0, rustleDirX: 0, rustleDirZ: 0
        });
      });
      instMesh.instanceMatrix.needsUpdate = true;
      grp.add(instMesh);
      arenaBushesGroup.add(grp);
      arenaBush3dGroups.push({ bush: b, grp, instMesh, mats, tufts, alpha: 1.0 });
    } else {
      for (const cell of cellList) {
        const tuft = addToonMesh(grp, new THREE.DodecahedronGeometry(0.95, 0), (cell.r + cell.c) % 2 === 0 ? 0x0284c7 : 0x38bdf8, {
          pos: [cell.cx, 0.88, cell.cz], scale: [1.05, 1.18, 1.05], unique: true, outlineScale: 1.06
        });
        mats.push(tuft.material);
        tufts.push({
          mesh: tuft, cx: cell.cx, cz: cell.cz,
          phase: (cell.r * 3 + cell.c * 5) * 0.7,
          baseRotY: 0, baseSX: 1.05, baseSY: 1.18, baseSZ: 1.05,
          rustle: 0, rustleDirX: 0, rustleDirZ: 0
        });
      }
      arenaBushesGroup.add(grp);
      arenaBush3dGroups.push({ bush: b, grp, instMesh: null, mats, tufts, alpha: 1.0 });
    }
  });
}

function ensureArenaPropsGlb3D() {
  const arenaReg = (typeof MODEL_REGISTRY !== 'undefined' && MODEL_REGISTRY.arena) || null;
  if (!arenaReg) return;
  if (arenaReg.crate && GLB_CACHE.has(arenaReg.crate) && !arenaPropsGlbState.crate) {
    buildArenaWalls3D();
  }
  if (arenaReg.bush && GLB_CACHE.has(arenaReg.bush) && !arenaPropsGlbState.bush) {
    buildArenaBushes3D();
  }
}

// --- Aggiornamento frame-by-frame vibrazione casse (InstancedMesh + fallback) ---
function updateArenaWallHits3D(dt) {
  let dirtyInst = null;
  for (const tile of arenaWall3dTiles) {
    if (tile.hitTimer > 0) {
      tile.hitTimer = Math.max(0, tile.hitTimer - dt);
      const p = tile.hitTimer / 0.16;
      const wob = Math.sin(p * Math.PI * 3) * 0.14 * p;
      const px = tile.baseX + tile.hitDirX * wob;
      const pz = tile.baseZ + tile.hitDirZ * wob;
      const sx = tile.baseSX * (1 + p * 0.04);
      const sy = tile.baseSY * (1 - p * 0.05);
      const sz = tile.baseSZ * (1 + p * 0.04);
      if (tile.instMesh && _propDummy) {
        _propDummy.position.set(px, tile.baseY, pz);
        _propDummy.rotation.set(0, tile.rotY, 0);
        _propDummy.scale.set(sx, sy, sz);
        _propDummy.updateMatrix();
        tile.instMesh.setMatrixAt(tile.instIndex, _propDummy.matrix);
        dirtyInst = tile.instMesh;
      } else if (tile.mesh) {
        tile.mesh.position.set(px, tile.baseY, pz);
        tile.mesh.scale.set(sx, sy, sz);
      }
      tile.dirty = true;
    } else if (tile.dirty) {
      if (tile.instMesh && _propDummy) {
        _propDummy.position.set(tile.baseX, tile.baseY, tile.baseZ);
        _propDummy.rotation.set(0, tile.rotY, 0);
        _propDummy.scale.set(tile.baseSX, tile.baseSY, tile.baseSZ);
        _propDummy.updateMatrix();
        tile.instMesh.setMatrixAt(tile.instIndex, _propDummy.matrix);
        dirtyInst = tile.instMesh;
      } else if (tile.mesh) {
        tile.mesh.position.set(tile.baseX, tile.baseY, tile.baseZ);
        tile.mesh.scale.set(tile.baseSX, tile.baseSY, tile.baseSZ);
      }
      tile.dirty = false;
    }
  }
  if (dirtyInst) dirtyInst.instanceMatrix.needsUpdate = true;
}

// --- Aggiornamento frame-by-frame cespugli blu (trasparenza + oscillazione elastica) ---
function updateArenaBushes3D(dt, t, fighters) {
  for (const bg of arenaBush3dGroups) {
    const b = bg.bush;
    const allyInside = fighters.some(f => f.team === 'blue' && f.hp > 0 && f.flyTimer <= 0 && f.x >= b.x - 10 && f.x <= b.x + b.w + 10 && f.y >= b.y - 10 && f.y <= b.y + b.h + 10);
    const targetAlpha = allyInside ? 0.34 : 1.0;
    bg.alpha += (targetAlpha - bg.alpha) * Math.min(1, dt * 10);
    const isTrans = bg.alpha < 0.98;
    for (const m of bg.mats) {
      if (m.transparent !== isTrans) {
        m.transparent = isTrans;
        m.depthWrite = !isTrans;
        m.needsUpdate = true;
      }
      m.opacity = bg.alpha;
    }

    for (const tuft of bg.tufts) {
      for (const f of fighters) {
        if (f.hp <= 0 || f.flyTimer > 0) continue;
        const fx3 = toWorldX(f.x), fz3 = toWorldZ(f.y);
        const dx = tuft.cx - fx3, dz = tuft.cz - fz3;
        const d2 = dx * dx + dz * dz;
        if (d2 < 3.6 && Math.hypot(f.vx, f.vy) > 0.12) {
          const d = Math.sqrt(d2) || 1;
          tuft.rustle = Math.min(1, (tuft.rustle || 0) + dt * 6.5);
          tuft.rustleDirX = dx / d;
          tuft.rustleDirZ = dz / d;
        }
      }
      tuft.rustle = Math.max(0, (tuft.rustle || 0) - dt * 3.2);
      const sway = Math.sin(t * 15 + tuft.phase) * 0.16 * tuft.rustle;
      const rz = Math.sin(t * 2.4 + tuft.phase) * 0.042 + sway + (tuft.rustleDirX || 0) * 0.15 * tuft.rustle;
      const rx = (tuft.rustleDirZ || 0) * 0.15 * tuft.rustle;
      const squash = 1 - 0.17 * tuft.rustle;
      const stretch = 1 + 0.12 * tuft.rustle;

      if (bg.instMesh && _propDummy) {
        _propDummy.position.set(tuft.cx, 0, tuft.cz);
        _propDummy.rotation.set(rx, tuft.baseRotY, rz);
        _propDummy.scale.set(tuft.baseSX * stretch, tuft.baseSY * squash, tuft.baseSZ * stretch);
        _propDummy.updateMatrix();
        bg.instMesh.setMatrixAt(tuft.instIndex, _propDummy.matrix);
      } else if (tuft.mesh) {
        tuft.mesh.rotation.z = rz;
        tuft.mesh.rotation.x = rx;
        tuft.mesh.scale.set(tuft.baseSX * stretch, tuft.baseSY * squash, tuft.baseSZ * stretch);
      }
    }
    if (bg.instMesh) bg.instMesh.instanceMatrix.needsUpdate = true;
  }
}


// --- Effetto 3D Cono Artigliata Melee (Feral Claw) ---
function createMeleeConeSlash3D(x, y, angle, rangePx, coneAngle, colorHex = '#ec4899') {
  const grp = new THREE.Group();
  const r3 = Math.max(1.2, rangePx * WORLD_SCALE);
  const halfCone = (coneAngle || 1.35) * 0.5;
  const col = new THREE.Color(colorHex);

  // Ventaglio luminoso traslucido sul piano dell'attacco
  const fanGeo = new THREE.CircleGeometry(r3, 18, -halfCone, halfCone * 2);
  fanGeo.rotateX(-Math.PI / 2);
  fanGeo.rotateY(Math.PI / 2);
  const fanMat = new THREE.MeshBasicMaterial({
    color: col, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const fanMesh = new THREE.Mesh(fanGeo, fanMat);
  grp.add(fanMesh);

  // 3 archi artiglio sovrapposti con scia rosa-bianca
  const clawMats = [];
  const clawMeshes = [];
  [0.98, 0.82, 0.66].forEach((rFrac, idx) => {
    const thick = idx === 0 ? 0.24 : 0.16;
    const arcGeo = new THREE.RingGeometry(Math.max(0.1, r3 * rFrac - thick), r3 * rFrac, 18, 1, -halfCone, halfCone * 2);
    arcGeo.rotateX(-Math.PI / 2);
    arcGeo.rotateY(Math.PI / 2);
    const arcMat = new THREE.MeshBasicMaterial({
      color: idx === 1 ? 0xffffff : col,
      transparent: true, opacity: idx === 1 ? 0.95 : 0.86,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.position.y = (idx - 1) * 0.22;
    grp.add(arcMesh);
    clawMats.push(arcMat);
    clawMeshes.push(arcMesh);
  });

  grp.position.set(toWorldX(x), 1.38, toWorldZ(y));
  grp.rotation.y = angle2dToYaw3d(angle);
  return { grp, fanMat, clawMats, clawMeshes, geos: [fanGeo, ...clawMeshes.map(m => m.geometry)] };
}

// --- Effetto 3D Frusta Energetica Dinamica (Whiplash) ---
function createWhipLine3D(colorHex = '#d946ef', segments = 10) {
  const grp = new THREE.Group();
  const buildRibbon = (col, width, opacity) => {
    const verts = new Float32Array((segments + 1) * 2 * 3);
    const indices = [];
    for (let i = 0; i < segments; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: col, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    grp.add(mesh);
    return { geo, mat, width };
  };
  const outer = buildRibbon(colorHex, 0.42, 0.78);
  const inner = buildRibbon(0xffffff, 0.16, 0.96);
  return { grp, outer, inner, segments };
}

function updateWhipLine3D(whip, x1, y1, x2, y2, y3d = 1.4, waveAmp = 0.45, phase = 0) {
  if (!whip) return;
  const wx1 = toWorldX(x1), wz1 = toWorldZ(y1);
  const wx2 = toWorldX(x2), wz2 = toWorldZ(y2);
  const dx = wx2 - wx1, dz = wz2 - wz1;
  const len = Math.hypot(dx, dz) || 0.001;
  const nx = -dz / len, nz = dx / len;
  const segs = whip.segments;

  [whip.outer, whip.inner].forEach(rib => {
    const pos = rib.geo.attributes.position.array;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const env = Math.sin(u * Math.PI);
      const wave = Math.sin(u * Math.PI * 2.2 + phase) * waveAmp * env;
      const cx = wx1 + dx * u + nx * wave;
      const cz = wz1 + dz * u + nz * wave;
      const cy = y3d + Math.sin(u * Math.PI) * 0.18;
      const hw = rib.width * (0.55 + 0.45 * (1 - u * 0.45)) * 0.5;
      const idx = i * 6;
      pos[idx]     = cx + nx * hw; pos[idx + 1] = cy; pos[idx + 2] = cz + nz * hw;
      pos[idx + 3] = cx - nx * hw; pos[idx + 4] = cy; pos[idx + 5] = cz - nz * hw;
    }
    rib.geo.attributes.position.needsUpdate = true;
  });
}

function disposeWhipLine3D(whip) {
  if (!whip) return;
  if (whip.grp && whip.grp.parent) whip.grp.parent.remove(whip.grp);
  if (whip.outer) { whip.outer.geo.dispose(); whip.outer.mat.dispose(); }
  if (whip.inner) { whip.inner.geo.dispose(); whip.inner.mat.dispose(); }
}
