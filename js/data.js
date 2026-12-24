if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const rad = Math.min(Array.isArray(r) ? r[0] : (r || 0), Math.abs(w) / 2, Math.abs(h) / 2);
    this.moveTo(x + rad, y);
    this.arcTo(x + w, y, x + w, y + h, rad);
    this.arcTo(x + w, y + h, x, y + h, rad);
    this.arcTo(x, y + h, x, y, rad);
    this.arcTo(x, y, x + w, y, rad);
    this.closePath();
    return this;
  };
}

// =========================================================================
// ICONE SVG CONDIVISE
// =========================================================================
const COIN_SVG = `<svg class="coin-svg" viewBox="0 0 32 32" aria-label="monete"><circle cx="16" cy="16" r="14" fill="#facc15" stroke="#090d1a" stroke-width="3"/><circle cx="16" cy="16" r="9.5" fill="#eab308" stroke="#fef08a" stroke-width="2"/><path d="M16 9.5l1.9 4.2 4.6.5-3.4 3.1.9 4.5L16 19.6l-4 2.2.9-4.5-3.4-3.1 4.6-.5z" fill="#fef9c3" stroke="#090d1a" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const JET_SVG = `<svg class="jet-svg" viewBox="0 0 36 36" aria-label="Ali Jet"><path d="M18 19 L4 8 L7 22 L15 24 Z" fill="#facc15" stroke="#090d1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M18 19 L32 8 L29 22 L21 24 Z" fill="#facc15" stroke="#090d1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M18 11 L22 25 L18 29 L14 25 Z" fill="#38bdf8" stroke="#090d1a" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
const HEROBOT_HEAD_SVG = {
  brawler: `<svg class="hero-head-svg" viewBox="0 0 36 36" aria-label="Herobot Base"><path d="M8 14 L5 7 L13 10 L18 2 L23 10 L31 7 L28 14 Z" fill="#facc15" stroke="#090d1a" stroke-width="2.4" stroke-linejoin="round"/><rect x="7" y="13" width="22" height="19" rx="5" fill="#b0bec5" stroke="#090d1a" stroke-width="2.4"/><rect x="6" y="12" width="24" height="5" rx="2" fill="#f8fafc" stroke="#090d1a" stroke-width="2.2"/><rect x="10" y="19" width="16" height="6.5" rx="2.2" fill="#0f172a"/><rect x="12" y="20.6" width="4.5" height="3.2" rx="1" fill="#38e8ff"/><rect x="19.5" y="20.6" width="4.5" height="3.2" rx="1" fill="#38e8ff"/><rect x="12" y="27.2" width="12" height="4.8" rx="2" fill="#90a4ae" stroke="#090d1a" stroke-width="1.8"/></svg>`,
  speedster: `<svg class="hero-head-svg" viewBox="0 0 36 36" aria-label="Herobot Speedster"><path d="M18 2 L25 13 L11 13 Z" fill="#262b33" stroke="#090d1a" stroke-width="2.4" stroke-linejoin="round"/><rect x="4" y="16" width="5" height="8" rx="2" fill="#94a3b8" stroke="#090d1a" stroke-width="2"/><rect x="27" y="16" width="5" height="8" rx="2" fill="#94a3b8" stroke="#090d1a" stroke-width="2"/><path d="M8 15 C8 10 28 10 28 15 L26 27 C25 31 21 33 18 33 C15 33 11 31 10 27 Z" fill="#262b33" stroke="#090d1a" stroke-width="2.4" stroke-linejoin="round"/><rect x="10.5" y="16" width="15" height="8.5" rx="3" fill="#2dd4bf" stroke="#090d1a" stroke-width="2"/><path d="M12.2 18.6 L17 20 L16.2 22.3 L12 21 Z" fill="#84cc16" stroke="#090d1a" stroke-width="1"/><path d="M23.8 18.6 L19 20 L19.8 22.3 L24 21 Z" fill="#84cc16" stroke="#090d1a" stroke-width="1"/><path d="M13 26.5 L23 26.5 L21 31.5 L15 31.5 Z" fill="#1f242b" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  tank: `<svg class="hero-head-svg" viewBox="0 0 36 36" aria-label="Herobot Tank"><rect x="6" y="6" width="24" height="24" rx="9" fill="#8d6748" stroke="#090d1a" stroke-width="2.5"/><path d="M10 10 C13 8.5 23 8.5 26 10" fill="none" stroke="#b08968" stroke-width="2" stroke-linecap="round"/><rect x="9" y="14.5" width="18" height="6" rx="2.2" fill="#0f172a"/><rect x="11.2" y="16" width="5" height="3" rx="1" fill="#38e8ff"/><rect x="19.8" y="16" width="5" height="3" rx="1" fill="#38e8ff"/><path d="M7.5 22 L28.5 22 L27 29.5 C26.5 31.5 23.5 32.5 18 32.5 C12.5 32.5 9.5 31.5 9 29.5 Z" fill="#78553a" stroke="#090d1a" stroke-width="2.2" stroke-linejoin="round"/></svg>`
};

// =========================================================================
// 2. DATI DI GIOCO & REGISTRO FUTURI MODELLI .GLB
// =========================================================================
const MAX_CHAR_LEVEL = 10;

// Hook predisposto per sostituire singoli pezzi con futuri modelli .glb (AI 2D->3D o Blockbench)
const MODEL_REGISTRY = {
  herobots: {
    brawler: {
      head: 'assets/testa.glb',
      torso: 'assets/torso.glb',
      arm: 'assets/braccio.glb',
      thigh: 'assets/coscia.glb'
    },
    speedster: {
      head: 'assets/speedster_testa.glb',
      torso: 'assets/speedster_torso.glb',
      arm: 'assets/speedster_braccio.glb',
      thigh: 'assets/speedster_coscia.glb',
      tail: null
    },
    tank: null
  },
  arms: {
    blaster: 'assets/mod_pstl.glb?v=2',
    pulse_rifle: 'assets/mod_double_pulse.glb?v=1',
    minigun: 'assets/mod_hmg.glb?v=2',
    triple: 'assets/mod_trishot_spread.glb?v=1',
    cannon: null,
    bomber: null
  },
  legs: {
    dash: 'assets/mod_warboots.glb',
    agile_boots: null,
    turbo: 'assets/mod_turboots.glb?v=1',
    longdash: null
  },
  cores: {
    shield: 'assets/mod_scudo.glb?v=1',
    repair_core: null,
    stealth: 'assets/mod_stealth_cloak.glb?v=1',
    jetwings: null
  },
  arena: {
    crate: 'assets/cassa.glb?v=1',
    bush: 'assets/cespuglio.glb?v=1'
  }
};

const CHARACTERS = {
  brawler: {
    id: 'brawler', name: 'Herobot Base', desc: 'Equilibrato in ogni parametro, ideale per ogni build.',
    hp: 1000, speed: 135, hpRating: 3, speedRating: 3, dmgMult: 1.0, defaultSuper: 'superlaser',
    color: '#3b82f6', accent: '#60a5fa', scale3d: 1.00
  },
  speedster: {
    id: 'speedster', name: 'Herobot Speedster', desc: 'Agilissimo e letale nelle schivate, ma con meno vita.',
    hp: 820, speed: 166, hpRating: 2, speedRating: 5, dmgMult: 1.0, defaultSuper: 'overclock',
    color: '#10b981', accent: '#34d399', scale3d: 0.94
  },
  tank: {
    id: 'tank', name: 'Herobot Tank', desc: 'Corazza pesantissima e alta resistenza, ma più lento.',
    hp: 1420, speed: 110, hpRating: 5, speedRating: 2, dmgMult: 1.0, defaultSuper: 'shockwave',
    color: '#f59e0b', accent: '#fbbf24', scale3d: 1.08
  }
};

const ITEMS = {
  blaster: { id: 'blaster', name: 'P-STL', slot: 'arm', rarity: 'common', isDefault: true, icon: '🔫', color: '#38bdf8', desc: 'Colpi precisi e bilanciati. Arma iniziale standard.', damage: 70, range: 620, cooldown: 0.42, magSize: 8, reloadTime: 1.4, projSpeed: 470, projRadius: 6, count: 1, spread: 0 },
  pulse_rifle: { id: 'pulse_rifle', name: 'Fucile a Impulsi', slot: 'arm', rarity: 'common', isDefault: false, icon: '⚡', color: '#2dd4bf', desc: 'Spara una doppia raffica ravvicinata ad alta velocità.', damage: 48, range: 720, cooldown: 0.46, magSize: 6, reloadTime: 1.5, projSpeed: 540, projRadius: 5, count: 2, spread: 0.14 },
  minigun: { id: 'minigun', name: 'H-MG', slot: 'arm', rarity: 'rare', isDefault: false, icon: '🔥', color: '#f59e0b', desc: 'Cadenza di fuoco elevatissima per mettere sotto pressione.', damage: 34, range: 520, cooldown: 0.18, magSize: 20, reloadTime: 2.0, projSpeed: 510, projRadius: 4.5, count: 1, spread: 0.12 },
  triple: { id: 'triple', name: 'Triplo Raggio', slot: 'arm', rarity: 'rare', isDefault: false, icon: '🔱', color: '#a855f7', desc: 'Scaglia 3 raggi a ventaglio ideali a corta/media distanza.', damage: 54, range: 430, cooldown: 0.62, magSize: 4, reloadTime: 1.7, projSpeed: 460, projRadius: 5.5, count: 3, spread: 0.36 },
  cannon: { id: 'cannon', name: 'Cannone Pesante', slot: 'arm', rarity: 'epic', isDefault: false, icon: '💥', color: '#ef4444', desc: 'Colpo massiccio ad alto danno con leggera esplosione.', damage: 145, range: 780, cooldown: 0.92, magSize: 4, reloadTime: 1.8, projSpeed: 390, projRadius: 10, count: 1, spread: 0, splash: 42 },
  bomber: { id: 'bomber', name: 'Lancia-Bomba', slot: 'arm', rarity: 'epic', isDefault: false, icon: '💣', color: '#f97316', desc: 'Lancia bombe ad arco che superano i muri ed esplodono ad area.', damage: 115, range: 560, cooldown: 0.95, magSize: 3, reloadTime: 2.0, projSpeed: 340, projRadius: 9, count: 1, spread: 0, lob: true, splash: 68 },
  dash: { id: 'dash', name: 'WARBOOTS', slot: 'legs', rarity: 'common', isDefault: true, icon: '👟', color: '#38bdf8', desc: 'Scatto rapido direzionale per evitare i colpi.', cooldown: 2.2, speedBonus: 1.0, dashSpeed: 430, dashDur: 0.18, invuln: false },
  agile_boots: { id: 'agile_boots', name: 'Stivali Agili', slot: 'legs', rarity: 'common', isDefault: false, icon: '🥾', color: '#4ade80', desc: '+10% velocità base e scatto con ricarica più rapida.', cooldown: 1.6, speedBonus: 1.1, dashSpeed: 460, dashDur: 0.17, invuln: false },
  turbo: { id: 'turbo', name: 'TURBOOTS', slot: 'legs', rarity: 'rare', isDefault: false, icon: '🚀', color: '#f97316', desc: '+12% velocità base e attiva uno sprint turbo per 2.2s.', cooldown: 4.5, speedBonus: 1.12, turboDur: 2.2, turboMult: 1.65 },
  longdash: { id: 'longdash', name: 'Dash Lungo', slot: 'legs', rarity: 'epic', isDefault: false, icon: '💨', color: '#c084fc', desc: 'Scatto fulmineo a lunga distanza con breve invulnerabilità.', cooldown: 2.8, speedBonus: 1.06, dashSpeed: 620, dashDur: 0.23, invuln: true },
  shield: { id: 'shield', name: 'Scudo Impulso', slot: 'core', rarity: 'common', isDefault: true, icon: '🛡️', color: '#38bdf8', desc: 'Attiva una barriera che blocca tutti i danni per 2.2s.', type: 'shield', cooldown: 8.0, duration: 2.2 },
  repair_core: { id: 'repair_core', name: 'Nucleo Riparatore', slot: 'core', rarity: 'common', isDefault: false, icon: '💚', color: '#22c55e', desc: 'Ripara istantaneamente 220 HP durante il combattimento.', type: 'heal', cooldown: 9.0, healAmount: 220 },
  stealth: { id: 'stealth', name: 'Manto Stealth', slot: 'core', rarity: 'rare', isDefault: false, icon: '👻', color: '#a855f7', desc: 'Diventi invisibile per 3s: i nemici perdono il bersaglio.', type: 'stealth', cooldown: 9.5, duration: 3.0 },
  jetwings: { id: 'jetwings', name: 'Ali Jet', slot: 'core', rarity: 'epic', isDefault: false, icon: JET_SVG, color: '#facc15', desc: 'Prendi il volo per 3s sorvolando tutti i muri dell\'arena!', type: 'fly', cooldown: 9.0, duration: 3.0 },
  superlaser: { id: 'superlaser', name: 'Super Laser', slot: 'override', rarity: 'legendary', isDefault: false, icon: '⚡', color: '#38bdf8', desc: 'Raggio energetico perforante ad altissimo danno.', type: 'laser', damage: 280 },
  shockwave: { id: 'shockwave', name: 'Onda d\'Urto', slot: 'override', rarity: 'legendary', isDefault: false, icon: '🌀', color: '#2dd4bf', desc: 'Impulso circolare che danneggia e respinge i nemici vicini.', type: 'shockwave', damage: 240, radius: 210 },
  missiles: { id: 'missiles', name: 'Pioggia di Missili', slot: 'override', rarity: 'legendary', isDefault: false, icon: '🎯', color: '#f97316', desc: 'Lancia 6 missili a ricerca che superano i ripari.', type: 'missiles', damage: 85, count: 6 },
  overclock: { id: 'overclock', name: 'Overclock', slot: 'override', rarity: 'legendary', isDefault: false, icon: '🌟', color: '#facc15', desc: 'Raddoppia rateo di fuoco e velocità di ricarica e aumenta i danni del 25% per 4.5s.', type: 'overclock', duration: 4.5 }
};

const RARITY_STYLES = {
  common: { label: 'COMUNE', bg: 'bg-slate-600', text: 'text-slate-100', border: '#64748b' },
  rare: { label: 'RARO', bg: 'bg-sky-600', text: 'text-sky-100', border: '#0284c7' },
  epic: { label: 'EPICO', bg: 'bg-purple-600', text: 'text-purple-100', border: '#9333ea' },
  legendary: { label: 'LEGGENDARIO', bg: 'bg-amber-500', text: 'text-[#090d1a]', border: '#f59e0b' }
};

const CHALLENGES = [
  { id: 'fast_win_30s', title: 'Velocista dell\'Arena', getDesc: (s) => s.unlockChar ? `Vinci ${s.target} scontri entro 30 secondi per sbloccare Herobot Speedster.` : `Vinci ${s.target} scontri entro 30 secondi.`, getVal: (st) => st.fastWins || 0, steps: [{ target: 5, rewardCoins: 150, unlockChar: 'speedster' }, { target: 30, rewardCoins: 300 }, { target: 55, rewardCoins: 550 }, { target: 80, rewardCoins: 800 }] },
  { id: 'high_hp_win', title: 'Corazza Impenetrabile', getDesc: (s) => s.unlockChar ? `Vinci ${s.target} scontri restando sopra il 50% di vita per sbloccare Herobot Tank.` : `Vinci ${s.target} scontri restando sopra il 50% di vita.`, getVal: (st) => st.highHpWins, steps: [{ target: 5, rewardCoins: 150, unlockChar: 'tank' }, { target: 30, rewardCoins: 300 }, { target: 55, rewardCoins: 550 }, { target: 80, rewardCoins: 800 }] },
  { id: 'open_3_packs', title: 'Collezionista Gacha', getDesc: (s) => `Apri ${s.target} pacchetti nel negozio.`, getVal: (st) => st.packsOpened, steps: [{ target: 5, rewardCoins: 150 }, { target: 25, rewardCoins: 350 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'win_10', title: 'Campione Herobot', getDesc: (s) => `Raggiungi ${s.target} vittorie totali in arena.`, getVal: (st) => st.wins, steps: [{ target: 5, rewardCoins: 150 }, { target: 25, rewardCoins: 400 }, { target: 50, rewardCoins: 700 }, { target: 75, rewardCoins: 1050 }, { target: 100, rewardCoins: 1500 }] },
  { id: 'kills_brawler', title: 'Assaltatore Base', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Base.`, getVal: (st) => (st.killsByChar && st.killsByChar.brawler) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'kills_speedster', title: 'Lampo Letale', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Speedster.`, getVal: (st) => (st.killsByChar && st.killsByChar.speedster) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'kills_tank', title: 'Distruttore Corazzato', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Tank.`, getVal: (st) => (st.killsByChar && st.killsByChar.tank) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] }
];

const DIFFICULTIES = {
  easy: { label: 'FACILE', reward: 60, hpMult: 0.75, dmgMult: 0.7, speedMult: 0.85, fireDelay: 1.45, aimJitter: 0.24 },
  normal: { label: 'NORMALE', reward: 100, hpMult: 0.95, dmgMult: 0.85, speedMult: 0.95, fireDelay: 1.15, aimJitter: 0.14 },
  hard: { label: 'DIFFICILE', reward: 160, hpMult: 1.15, dmgMult: 1.0, speedMult: 1.05, fireDelay: 0.95, aimJitter: 0.06 }
};

const DEFAULT_KEYBINDS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', leftArm: 'KeyJ', rightArm: 'KeyK', legs: 'Space', core: 'KeyL', override: 'KeyI' };
const ACTION_LABELS = [
  { key: 'up', label: 'Muovi Su', icon: '⬆️' },
  { key: 'down', label: 'Muovi Giù', icon: '⬇️' },
  { key: 'left', label: 'Muovi Sinistra', icon: '⬅️' },
  { key: 'right', label: 'Muovi Destra', icon: '➡️' },
  { key: 'leftArm', label: 'Spara Braccio SX', icon: '🔫' },
  { key: 'rightArm', label: 'Spara Braccio DX', icon: '🔫' },
  { key: 'legs', label: 'Attiva Gambe', icon: '👟' },
  { key: 'core', label: 'Attiva Nucleo', icon: '🛡️' },
  { key: 'override', label: 'Chip Override', icon: '⚡' }
];

const DEFAULT_MOBILE_LAYOUT = {
  joystick: { x: 22, y: 86, scale: 1.0, opacity: 0.9 },
  core: { x: 84, y: 86, scale: 0.92, opacity: 0.9 },
  legs: { x: 63, y: 86, scale: 0.92, opacity: 0.9 },
  leftArm: { x: 69, y: 77, scale: 0.96, opacity: 0.9 },
  rightArm: { x: 84, y: 73.5, scale: 0.96, opacity: 0.9 },
  override: { x: 84, y: 61, scale: 0.96, opacity: 0.9 }
};

const MOBILE_CONTROL_META = {
  joystick: { label: '🕹️ JOYSTICK', short: 'JOY', bg: '#0284c7', grad: 'radial-gradient(circle at 32% 28%, #7dd3fc, #0284c7)' },
  leftArm:  { label: '🔫 BRACCIO SX', short: 'BR. SX', bg: '#0ea5e9', grad: 'linear-gradient(180deg, #38bdf8 0%, #0284c7 62%, #0369a1 100%)' },
  rightArm: { label: '🔫 BRACCIO DX', short: 'BR. DX', bg: '#3b82f6', grad: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 62%, #1d4ed8 100%)' },
  legs:     { label: '👟 GAMBE', short: 'GAMBE', bg: '#10b981', grad: 'linear-gradient(180deg, #34d399 0%, #059669 62%, #047857 100%)' },
  core:     { label: '🛡️ NUCLEO', short: 'NUCLEO', bg: '#8b5cf6', grad: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 62%, #5b21b6 100%)' },
  override: { label: '⚡ OVERRIDE', short: 'SUPER', bg: '#eab308', grad: 'linear-gradient(180deg, #fde047 0%, #f59e0b 60%, #b45309 100%)' }
};

const JOYSTICK_RING_SVG = `<svg class="joystick-ring-svg" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="38" fill="none" stroke="rgba(125,211,252,0.28)" stroke-width="1.8" stroke-dasharray="6 5"/><path d="M56 10 L61 18 L51 18 Z" fill="rgba(186,230,253,0.68)"/><path d="M56 102 L61 94 L51 94 Z" fill="rgba(186,230,253,0.68)"/><path d="M10 56 L18 51 L18 61 Z" fill="rgba(186,230,253,0.68)"/><path d="M102 56 L94 51 L94 61 Z" fill="rgba(186,230,253,0.68)"/></svg>`;

function buildMobileCtrlMarkup(ctrlId, itemId, isSelected = false, isBattle = false) {
  const meta = MOBILE_CONTROL_META[ctrlId] || MOBILE_CONTROL_META.joystick;
  const selRing = isSelected ? 'ring-4 ring-yellow-300' : '';
  if (ctrlId === 'joystick') {
    return `<div class="joystick-base ${selRing}">${JOYSTICK_RING_SVG}<div class="joystick-knob"${isBattle ? ' id="battleJoyKnob"' : ''}></div></div>`;
  }
  const fallbackIcons = { leftArm: '🔫', rightArm: '🔫', legs: '👟', core: '🛡️', override: '⚡' };
  const iconHtml = (itemId && ITEMS[itemId]?.icon) || fallbackIcons[ctrlId] || '⚡';
  let labelTxt = meta.short;
  if (isBattle) {
    if (ctrlId === 'override') {
      labelTxt = '0%';
    } else if (ctrlId === 'leftArm' || ctrlId === 'rightArm') {
      const mag = (itemId && ITEMS[itemId]?.magSize) || ITEMS.blaster.magSize;
      labelTxt = `${mag}/${mag}`;
    }
  }
  const idAttr = isBattle ? ` id="mbtn-${ctrlId}"` : '';
  const cdHtml = isBattle ? `<div id="mcd-${ctrlId}" class="mobile-btn-cd" style="height:${ctrlId === 'override' ? '100%' : '0%'}"></div>` : '';
  const lblIdAttr = isBattle ? ` id="mlbl-${ctrlId}"` : '';
  return `<div${idAttr} class="mobile-action-btn ${selRing}" style="background:${meta.grad}">${cdHtml}<div class="mobile-btn-icon">${iconHtml}</div><div${lblIdAttr} class="mobile-btn-label">${labelTxt}</div></div>`;
}

function cloneDefaultMobileLayout() {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT_MOBILE_LAYOUT)) {
    out[k] = { x: v.x, y: v.y, scale: v.scale, opacity: v.opacity };
  }
  return out;
}

function detectDeviceControlMode() {
  try {
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
    if (isMobileUA || isIPadOS || (coarsePointer && noHover)) return 'mobile';
  } catch (_) {}
  return 'pc';
}


// =========================================================================
// MAPPA ARENA (MURI & CESPUGLI)
// =========================================================================
const ARENA_WALLS = [
  { x: 110, y: 280, w: 150, h: 46 }, { x: 700, y: 280, w: 150, h: 46 },
  { x: 110, y: 1274, w: 150, h: 46 }, { x: 700, y: 1274, w: 150, h: 46 },
  { x: 380, y: 470, w: 200, h: 48 }, { x: 380, y: 1082, w: 200, h: 48 },
  { x: 160, y: 740, w: 90, h: 120 }, { x: 710, y: 740, w: 90, h: 120 },
  { x: 430, y: 760, w: 100, h: 80 }
];

const ARENA_BUSHES = [
  { x: 80, y: 406, w: 84, h: 126 }, { x: 796, y: 406, w: 84, h: 126 },
  { x: 80, y: 1068, w: 84, h: 126 }, { x: 796, y: 1068, w: 84, h: 126 },
  { x: 284, y: 636, w: 84, h: 84 }, { x: 592, y: 636, w: 84, h: 84 },
  { x: 284, y: 880, w: 84, h: 84 }, { x: 592, y: 880, w: 84, h: 84 }
];
