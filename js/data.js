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
const HEROBOT_HEAD_SVG = {
  brawler: `<svg class="hero-head-svg" viewBox="0 0 40 40" aria-label="Herobot Base"><path d="M27 16 Q33 16 37 13 L35.5 17.2 Q32.5 19.5 27.5 19 Z" fill="#e2e8f0" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M27.5 18.8 Q33 20.5 36.5 24 L33.2 23.6 Q30.5 21.6 27 20.6 Z" fill="#cbd5e1" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 16.5 L4.5 12.5 L9 12 L7.5 6.5 L13.5 9.5 L16 3 L21 8.5 L28 4.2 L25.5 10.5 L33 9.2 L28.5 14.5 L31.5 17.2 L27 17.5 L10 17.5 Z" fill="#f5c43d" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M13.5 9.5 L16 4.8 L19.5 9.5 L25.5 6.2 L23.5 11.5 L12.5 12.5 Z" fill="#fde047"/><rect x="5.5" y="18.5" width="4.2" height="8.5" rx="2" fill="#475569" stroke="#090d1a" stroke-width="1.8"/><rect x="28.3" y="18.5" width="4.2" height="8.5" rx="2" fill="#475569" stroke="#090d1a" stroke-width="1.8"/><path d="M8.5 16.5 L29.5 16.5 L28.2 29.2 L22.5 35 L15.5 35 L9.8 29.2 Z" fill="#b8c5d0" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M9.8 21 L13.2 24.5 L13.8 32.5 L10.6 29 Z" fill="#dce5ed"/><path d="M28.2 21 L24.8 24.5 L24.2 32.5 L27.4 29 Z" fill="#8b9aa8"/><rect x="7.8" y="13.2" width="22.4" height="4.8" rx="1.8" fill="#f8fafc" stroke="#090d1a" stroke-width="1.9"/><line x1="9.5" y1="15.8" x2="28.5" y2="15.8" stroke="#cbd5e1" stroke-width="1.1"/><path d="M10.5 13 L7.2 20.5 L11.4 17.2 L12.8 21.5 L15.4 15.2 Z" fill="#facc15" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><path d="M23.5 13 L29.2 21 L25.2 18.8 L22.2 14.5 Z" fill="#f5c43d" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 19.2 L19 21.4 L27 19.2 L26.2 24.8 L20.4 25.4 L19 23.6 L17.6 25.4 L11.8 24.8 Z" fill="#0f172a"/><path d="M12.4 20.4 L17.6 22.1 L16.8 24.2 L12.8 23.6 Z" fill="#38e8ff"/><path d="M25.6 20.4 L20.4 22.1 L21.2 24.2 L25.2 23.6 Z" fill="#38e8ff"/><path d="M13.5 21.3 L16.5 22.3 L16.1 23.2 L13.7 22.8 Z" fill="#e0faff"/><path d="M24.5 21.3 L21.5 22.3 L21.9 23.2 L24.3 22.8 Z" fill="#e0faff"/><path d="M17.6 24.5 L20.4 24.5 L19.8 28.4 L19 29.2 L18.2 28.4 Z" fill="#dce5ed" stroke="#090d1a" stroke-width="1.2" stroke-linejoin="round"/><path d="M15.4 31.2 L22.6 31.2 L21.6 35 L16.4 35 Z" fill="#7c8b99" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  speedster: `<svg class="hero-head-svg" viewBox="0 0 40 40" aria-label="Herobot Speedster"><path d="M6 19.5 L9.8 18.5 L10.2 28.2 L6.6 26.8 Z" fill="#3f4652" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M34 19.5 L30.2 18.5 L29.8 28.2 L33.4 26.8 Z" fill="#3f4652" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><line x1="7.4" y1="20.6" x2="7.8" y2="25.8" stroke="#5eead4" stroke-width="1.4" stroke-linecap="round"/><line x1="32.6" y1="20.6" x2="32.2" y2="25.8" stroke="#5eead4" stroke-width="1.4" stroke-linecap="round"/><path d="M20 2.5 C26.5 6.5 31.5 13.8 31.2 22.8 L29.2 31.2 C27.5 34.5 23.6 36.8 20 36.8 C16.4 36.8 12.5 34.5 10.8 31.2 L8.8 22.8 C8.5 13.8 13.5 6.5 20 2.5 Z" fill="#323844" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M20 3.8 L24 11.2 L22.2 15.2 L17.8 15.2 L16 11.2 Z" fill="#525b6b"/><path d="M16.4 14.2 L23.6 14.2 L24.6 19.4 L20 22.2 L15.4 19.4 Z" fill="#434b59" stroke="#090d1a" stroke-width="1.4" stroke-linejoin="round"/><path d="M10.4 18.6 L15.8 19.8 L20 23.2 L24.2 19.8 L29.6 18.6 L28.2 27.6 L23.4 29.8 L20 27.8 L16.6 29.8 L11.8 27.6 Z" fill="#2ab7c4" stroke="#090d1a" stroke-width="1.7" stroke-linejoin="round"/><path d="M11.6 19.6 L15.4 20.6 L14.4 23 L11.2 21.8 Z" fill="#67e8f9" opacity="0.65"/><path d="M28.4 19.6 L24.6 20.6 L25.6 23 L28.8 21.8 Z" fill="#67e8f9" opacity="0.65"/><path d="M12.2 21.2 L18.2 23.8 L17.4 26.8 L12.8 25.4 Z" fill="#0f172a"/><path d="M27.8 21.2 L21.8 23.8 L22.6 26.8 L27.2 25.4 Z" fill="#0f172a"/><path d="M12.9 22.1 L17.4 24.1 L16.9 26.1 L13.4 25 Z" fill="#a3e635"/><path d="M27.1 22.1 L22.6 24.1 L23.1 26.1 L26.6 25 Z" fill="#a3e635"/><path d="M13.9 23.1 L16.4 24.3 L16.1 25.3 L14.2 24.7 Z" fill="#ecfccb"/><path d="M26.1 23.1 L23.6 24.3 L23.9 25.3 L25.8 24.7 Z" fill="#ecfccb"/><path d="M15.2 29.4 L20 27.6 L24.8 29.4 L23.2 35.8 L16.8 35.8 Z" fill="#242933" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><path d="M17.2 32.8 L22.8 32.8 L22 35.8 L18 35.8 Z" fill="#464f5e" stroke="#090d1a" stroke-width="1.2"/></svg>`,
  tank: `<svg class="hero-head-svg" viewBox="0 0 40 40" aria-label="Herobot Tank"><rect x="4.5" y="16" width="4.5" height="9" rx="2" fill="#6f4f3b" stroke="#090d1a" stroke-width="1.8"/><rect x="31" y="16" width="4.5" height="9" rx="2" fill="#6f4f3b" stroke="#090d1a" stroke-width="1.8"/><path d="M7.5 14 C7.5 7 12.8 4.5 20 4.5 C27.2 4.5 32.5 7 32.5 14 L31.2 29.5 C30.5 33.6 26.4 35.8 20 35.8 C13.6 35.8 9.5 33.6 8.8 29.5 Z" fill="#9c7459" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/><path d="M12 8.2 C15 6.6 25 6.6 28 8.2 L26.5 12.2 L13.5 12.2 Z" fill="#bd9477"/><path d="M8.8 14 L31.2 14 L29.8 17.2 L10.2 17.2 Z" fill="#b0866b" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><rect x="10.2" y="16.8" width="19.6" height="6.8" rx="2.2" fill="#0f172a"/><path d="M12 18.4 L18.2 19.1 L17.8 22.1 L12.2 21.7 Z" fill="#38e8ff"/><path d="M28 18.4 L21.8 19.1 L22.2 22.1 L27.8 21.7 Z" fill="#38e8ff"/><rect x="13.2" y="19.4" width="3.8" height="1.5" rx="0.6" fill="#e0faff"/><rect x="23" y="19.4" width="3.8" height="1.5" rx="0.6" fill="#e0faff"/><path d="M9.4 24.2 L15 24.2 L16.2 26.2 L23.8 26.2 L25 24.2 L30.6 24.2 L29.6 31.2 C28.5 34 24.8 35.6 20 35.6 C15.2 35.6 11.5 34 10.4 31.2 Z" fill="#7c5942" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><rect x="15.2" y="28.2" width="9.6" height="4.8" rx="1.5" fill="#9c7459" stroke="#090d1a" stroke-width="1.5"/><line x1="16.8" y1="30.6" x2="23.2" y2="30.6" stroke="#4a3325" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  kat: `<svg class="hero-head-svg" viewBox="0 0 40 40" aria-label="Herobot Kat"><path d="M8.5 18 L6.2 4.2 L16.8 11.2 Z" fill="#2d2b42" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M31.5 18 L33.8 4.2 L23.2 11.2 Z" fill="#2d2b42" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M9.8 15.2 L8.8 7.8 L14.8 11.8 Z" fill="#ec4899"/><path d="M30.2 15.2 L31.2 7.8 L25.2 11.8 Z" fill="#ec4899"/><path d="M8.5 16.5 C8.5 11.2 13.4 9.5 20 9.5 C26.6 9.5 31.5 11.2 31.5 16.5 L30.2 28.4 C29 32.8 24.5 35.8 20 35.8 C15.5 35.8 11 32.8 9.8 28.4 Z" fill="#3b3854" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/><path d="M12.5 11.5 C16 10.4 24 10.4 27.5 11.5 L25.4 16.2 L14.6 16.2 Z" fill="#524d73"/><path d="M10.4 18.2 L18.5 20.6 L20 19.2 L21.5 20.6 L29.6 18.2 L28.4 26.2 L22.2 27.8 L20 25.8 L17.8 27.8 L11.6 26.2 Z" fill="#0f172a"/><path d="M11.8 19.8 L18.2 22 L17.2 24.8 L12.4 23.6 Z" fill="#f472b6"/><path d="M28.2 19.8 L21.8 22 L22.8 24.8 L27.6 23.6 Z" fill="#f472b6"/><path d="M13.2 21 L16.8 22.3 L16.3 23.5 L13.4 22.8 Z" fill="#fce7f3"/><path d="M26.8 21 L23.2 22.3 L23.7 23.5 L26.6 22.8 Z" fill="#fce7f3"/><path d="M18.4 26.8 L21.6 26.8 L20 29 Z" fill="#ec4899" stroke="#090d1a" stroke-width="1.2" stroke-linejoin="round"/><path d="M14.8 30.8 L20 32.4 L25.2 30.8" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

const MOD_ICONS = {
  blaster: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="P-STL"><rect x="31.5" y="11.2" width="5.5" height="5.4" rx="1.4" fill="#94a3b8" stroke="#090d1a" stroke-width="1.8"/><path d="M14.5 20.5 L31.2 20.5 L29.5 24.8 L26 26.2 L25.2 31.2 L20.2 31.2 L18.2 26.8 L14.5 26.8 Z" fill="#525b68" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M23.5 21.8 L27.6 21.8 L25.2 26.8 L22.2 26.8 Z" fill="#8b6645"/><path d="M16 10.2 L18.2 8.2 L29.8 8.2 L31.4 6.5 L33.2 8.5 L33.2 18.6 L14.2 18.6 Z" fill="#7c8748" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><path d="M18.2 9.4 L31.8 9.4 L31.8 11.4 L17.2 11.4 Z" fill="#9ea962"/><line x1="27.4" y1="12.6" x2="26.2" y2="16.2" stroke="#2c331c" stroke-width="1.5" stroke-linecap="round"/><line x1="30.2" y1="12.6" x2="29" y2="16.2" stroke="#2c331c" stroke-width="1.5" stroke-linecap="round"/><path d="M3.2 20.4 L10.2 19.2 L13 21.2 L21.8 21.2 L22.8 29.8 L13 30.8 L10.2 32.2 L3.2 31 Z" fill="#9ea9b7" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><rect x="11.2" y="20.4" width="3.2" height="10.8" rx="1" fill="#475569" stroke="#090d1a" stroke-width="1.5"/><path d="M4.6 21.8 L9.6 21.2 L9.6 25 L4.6 25 Z" fill="#d3dce6"/><path d="M15.4 22.8 L20.8 22.8 L20.8 26 L15.4 26 Z" fill="#cbd5e1"/><rect x="17.8" y="10.8" width="8.6" height="9.2" rx="2" fill="#94a3b8" stroke="#090d1a" stroke-width="1.7"/><rect x="19.4" y="12.3" width="5.4" height="6.2" rx="1" fill="#1e293b"/><path d="M20.6 17.5 L20.6 13.3 L22.8 13.3 C23.9 13.3 24.3 14.1 24.3 14.8 C24.3 15.6 23.8 16.2 22.7 16.2 L21.7 16.2 L21.7 17.5 Z" fill="#facc15"/></svg>`,
  pulse_rifle: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Fucile a Impulsi"><rect x="28.5" y="11.6" width="8.6" height="4.8" rx="1.4" fill="#3a414d" stroke="#090d1a" stroke-width="1.8"/><rect x="28.5" y="17.8" width="8.6" height="4.8" rx="1.4" fill="#3a414d" stroke="#090d1a" stroke-width="1.8"/><rect x="31.2" y="12.9" width="4.2" height="2.2" rx="0.8" fill="#5eead4"/><rect x="31.2" y="19.1" width="4.2" height="2.2" rx="0.8" fill="#5eead4"/><path d="M9.6 22.6 L16.2 21 L19 32.8 L12.4 34.4 Z" fill="#2e343e" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><path d="M12.6 24.5 L15.1 23.9 L16.7 30.8 L14.2 31.4 Z" fill="#2dd4bf"/><path d="M13.3 25.4 L14.6 25.1 L15.7 29.8 L14.4 30.1 Z" fill="#ccfbf1"/><path d="M3.2 12 L5.4 9.8 L29.6 9.8 L30.8 11.4 L30.8 23.6 L17.6 23.6 L16.2 25.2 L9.4 25.2 L8.2 22.8 L3.2 21.8 Z" fill="#323843" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M5.6 11 L28.8 11 L28.8 12.6 L5.6 12.6 Z" fill="#525c6c"/><rect x="5.4" y="11" width="1.9" height="10.4" rx="0.6" fill="#2dd4bf"/><rect x="17.8" y="13.4" width="9.8" height="3.8" rx="1.2" fill="#0f172a" stroke="#090d1a" stroke-width="1.2"/><rect x="19" y="14.1" width="7.4" height="2.4" rx="0.9" fill="#2dd4bf"/><rect x="20.2" y="14.7" width="5" height="1.2" rx="0.5" fill="#ccfbf1"/><rect x="16.4" y="18.8" width="12.2" height="5.4" rx="1.6" fill="#262b34" stroke="#090d1a" stroke-width="1.5"/><line x1="18.6" y1="22.8" x2="18.6" y2="20.6" stroke="#525c6c" stroke-width="1.3" stroke-linecap="round"/><line x1="21.4" y1="22.8" x2="21.4" y2="20.6" stroke="#525c6c" stroke-width="1.3" stroke-linecap="round"/><line x1="24.2" y1="22.8" x2="24.2" y2="20.6" stroke="#525c6c" stroke-width="1.3" stroke-linecap="round"/><line x1="27" y1="22.8" x2="27" y2="20.6" stroke="#525c6c" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  minigun: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="H-MG"><rect x="31.5" y="11.2" width="5.6" height="5.4" rx="1.2" fill="#64748b" stroke="#090d1a" stroke-width="1.8"/><rect x="33.4" y="12.6" width="1.8" height="2.6" rx="0.5" fill="#1e293b"/><rect x="31.2" y="17.8" width="4.2" height="3.2" rx="1" fill="#475569" stroke="#090d1a" stroke-width="1.5"/><path d="M14.2 22.8 L20.4 22.2 L22.2 33.4 L16 34.4 Z" fill="#3f4754" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><line x1="17.8" y1="24.5" x2="19.2" y2="32.2" stroke="#64748b" stroke-width="1.3" stroke-linecap="round"/><path d="M3.2 11 L15.4 11 L16.2 12.2 L28.4 12.2 L30.2 8.2 L32.2 8.2 L32.2 18.2 L20.2 18.2 L19.4 23.6 L13.4 24.4 L12.4 21.8 L3.2 21.8 Z" fill="#6d7d47" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><path d="M5.2 12.2 L14.5 12.2 L14.5 13.8 L5.2 13.8 Z" fill="#8fa162"/><path d="M19.8 13.2 L30.8 13.2 L30.8 14.8 L19.8 14.8 Z" fill="#8fa162"/><rect x="3.2" y="10.4" width="3" height="4.2" rx="0.8" fill="#c99c52" stroke="#090d1a" stroke-width="1.3"/><rect x="12.2" y="10.4" width="3" height="4.2" rx="0.8" fill="#c99c52" stroke="#090d1a" stroke-width="1.3"/><rect x="20.4" y="17.2" width="11.6" height="6.2" rx="2" fill="#ba8c44" stroke="#090d1a" stroke-width="1.8"/><line x1="23.2" y1="17.8" x2="23.2" y2="22.8" stroke="#5c4218" stroke-width="1.4"/><line x1="26.2" y1="17.8" x2="26.2" y2="22.8" stroke="#5c4218" stroke-width="1.4"/><line x1="29.2" y1="17.8" x2="29.2" y2="22.8" stroke="#5c4218" stroke-width="1.4"/><line x1="21.4" y1="18.8" x2="30.8" y2="18.8" stroke="#e2ba74" stroke-width="1.2" stroke-linecap="round"/><rect x="4.6" y="12.4" width="9.6" height="9.8" rx="2" fill="#94a3b8" stroke="#090d1a" stroke-width="1.7"/><rect x="6.4" y="14.1" width="6" height="6.4" rx="1" fill="#1e293b"/><path d="M7.3 15 L8.6 15 L8.6 16.7 L10.2 16.7 L10.2 15 L11.5 15 L11.5 19.6 L10.2 19.6 L10.2 17.9 L8.6 17.9 L8.6 19.6 L7.3 19.6 Z" fill="#facc15"/></svg>`,
  triple: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Triplo Raggio"><circle cx="35.6" cy="14.2" r="1.8" fill="#67e8f9"/><circle cx="37.2" cy="20.6" r="2.1" fill="#a5f3fc"/><circle cx="35.6" cy="27" r="1.8" fill="#67e8f9"/><rect x="20.4" y="14.4" width="5.2" height="12.4" rx="1.6" fill="#47515e" stroke="#090d1a" stroke-width="1.8"/><path d="M25.2 16.2 L33.6 16.2 L35 17.6 L35 23.6 L33.6 25 L25.2 25 Z" fill="#596370" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M31 15.8 L32.8 14.2 L34.2 16.2 Z" fill="#3a424d" stroke="#090d1a" stroke-width="1.3"/><path d="M31 25.4 L32.8 27 L34.2 25 Z" fill="#3a424d" stroke="#090d1a" stroke-width="1.3"/><rect x="24.2" y="18.6" width="6.2" height="4" rx="1.1" fill="#53a7c4" stroke="#090d1a" stroke-width="1.4"/><ellipse cx="6.2" cy="20.6" rx="2.6" ry="6.2" fill="#37404c" stroke="#090d1a" stroke-width="1.8"/><path d="M5.6 15.2 L2.6 11.4 L11.4 11.4 L15.2 14 L21.4 15.2 L21.4 26 L14 27.6 L8.8 28.4 L5.6 26.2 L7.6 23.2 L7.6 18 Z" fill="#4ea0bd" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M4.6 12.3 L11 12.3 L14.4 14.6 L20.2 16 L20.2 19.6 L13.4 19.6 L10.2 17.2 L7.8 17.2 Z" fill="#7ecce3"/><path d="M7.6 18.8 L11.2 19.4 L14.2 21 L20.6 21" fill="none" stroke="#1f4c5e" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  cannon: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Cannone Pesante"><rect x="19" y="13.2" width="13.5" height="13.6" rx="2.2" fill="#475569" stroke="#090d1a" stroke-width="2"/><rect x="29.4" y="11.2" width="6.2" height="17.6" rx="2" fill="#1e293b" stroke="#090d1a" stroke-width="2"/><ellipse cx="35.6" cy="20" rx="2.4" ry="5.2" fill="#fb923c" stroke="#090d1a" stroke-width="1.6"/><ellipse cx="35.8" cy="20" rx="1.2" ry="2.8" fill="#fef08a"/><rect x="19.5" y="9.8" width="9.8" height="3" rx="1.2" fill="#cbd5e1" stroke="#090d1a" stroke-width="1.5"/><rect x="19.5" y="27.2" width="9.8" height="3" rx="1.2" fill="#cbd5e1" stroke="#090d1a" stroke-width="1.5"/><rect x="3.5" y="10.2" width="17.2" height="19.6" rx="3.4" fill="#dc2626" stroke="#090d1a" stroke-width="2"/><rect x="5.4" y="12" width="13.4" height="4.4" rx="1.4" fill="#f87171"/><rect x="14.2" y="10.4" width="5.8" height="19.2" rx="1.2" fill="#f59e0b" stroke="#090d1a" stroke-width="1.7"/><path d="M14.8 14.5 L19.4 11.2 L19.4 14.2 L14.8 17.5 Z" fill="#1e293b"/><path d="M14.8 21 L19.4 17.7 L19.4 20.7 L14.8 24 Z" fill="#1e293b"/><path d="M14.8 27.2 L19.4 24.2 L19.4 27 L16.2 29.2 Z" fill="#1e293b"/></svg>`,
  bomber: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Lancia-Bomba"><circle cx="31.5" cy="20" r="6.6" fill="#facc15" stroke="#090d1a" stroke-width="2"/><circle cx="32.6" cy="18.4" r="2.6" fill="#fef9c3"/><rect x="23.8" y="9.4" width="5.8" height="21.2" rx="2.4" fill="#1e293b" stroke="#090d1a" stroke-width="2"/><rect x="4" y="10.8" width="20.6" height="18.4" rx="4.2" fill="#f97316" stroke="#090d1a" stroke-width="2"/><rect x="6" y="12.6" width="16.4" height="4.4" rx="1.8" fill="#fdba74"/><rect x="12.6" y="10.2" width="5.4" height="19.6" rx="1.4" fill="#334155" stroke="#090d1a" stroke-width="1.8"/><circle cx="15.3" cy="14" r="1.1" fill="#94a3b8"/><circle cx="15.3" cy="26" r="1.1" fill="#94a3b8"/></svg>`,
  charged_fist: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Charged Fist"><path d="M4 13.5 L15.5 12 L18 14.5 L18 25.5 L15.5 28 L4 26.5 Z" fill="#3d3b3f" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="15" width="7.5" height="4" rx="1.2" fill="#766f66"/><path d="M16 10.5 L29.5 10.5 L34.5 14.5 L35.5 24 L31 29.5 L16 29.5 Z" fill="#693c28" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M18.2 12.4 L28.8 12.4 L32 15.2 L18.2 15.2 Z" fill="#9a5c40"/><rect x="28" y="13.5" width="6.2" height="4" rx="1.4" fill="#3d3b3f" stroke="#090d1a" stroke-width="1.5"/><rect x="28.5" y="18.2" width="6.5" height="4" rx="1.4" fill="#3d3b3f" stroke="#090d1a" stroke-width="1.5"/><rect x="27.5" y="23" width="6" height="4" rx="1.4" fill="#3d3b3f" stroke="#090d1a" stroke-width="1.5"/><path d="M21 17 L24.2 17 L22.4 20.5 L25.6 20.5 L20.4 26.2 L21.8 22.2 L19.2 22.2 Z" fill="#38e8ff" stroke="#e0faff" stroke-width="0.8" stroke-linejoin="round"/></svg>`,
  feral_claw: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Feral Claw"><path d="M19 10.5 Q29 7 36.5 10.5 Q30 14 21 15.5 Z" fill="#f472b6" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M20.5 17.2 Q30.5 15.8 37.5 20.2 Q30 22.8 20.5 22.4 Z" fill="#ec4899" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M19 24.4 Q28.5 25.4 35.5 30.2 Q28.2 31.2 19 29 Z" fill="#f472b6" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M4.2 13.5 L15.5 11.2 L22 13.5 L22.5 26.5 L15.5 29 L4.2 26.5 Z" fill="#312e47" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M6.4 15.2 L15 13.6 L19.8 15.2 L19.8 19 L6.4 19 Z" fill="#524d73"/><rect x="13.5" y="16.4" width="5.2" height="7.2" rx="1.4" fill="#ec4899" stroke="#090d1a" stroke-width="1.4"/><line x1="23.5" y1="11.8" x2="32.5" y2="10.6" stroke="#fce7f3" stroke-width="1.2" stroke-linecap="round"/><line x1="23.5" y1="19.6" x2="33.5" y2="19.8" stroke="#fce7f3" stroke-width="1.2" stroke-linecap="round"/><line x1="23" y1="26.8" x2="31.2" y2="28.6" stroke="#fce7f3" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  whiplash: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Whiplash"><path d="M16 18 C22 10 31 9 34.5 14.5 C37.5 19.5 31 27 24.5 25 C19.5 23.5 21 17 26.5 17.5 C30 17.8 31 21 28.5 22.8" fill="none" stroke="#090d1a" stroke-width="5.2" stroke-linecap="round"/><path d="M16 18 C22 10 31 9 34.5 14.5 C37.5 19.5 31 27 24.5 25 C19.5 23.5 21 17 26.5 17.5 C30 17.8 31 21 28.5 22.8" fill="none" stroke="#e879f9" stroke-width="2.8" stroke-linecap="round"/><path d="M16 18 C22 10 31 9 34.5 14.5 C37.5 19.5 31 27 24.5 25" fill="none" stroke="#fdf4ff" stroke-width="1.1" stroke-linecap="round"/><circle cx="28.5" cy="22.8" r="2.6" fill="#f472b6" stroke="#090d1a" stroke-width="1.3"/><path d="M4.5 24 L13.8 14.6 L19.4 20.2 L10.2 29.6 Z" fill="#312e47" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M6.8 23.8 L13.6 17 L16.2 19.6 L9.4 26.4 Z" fill="#524d73"/><rect x="13" y="13.8" width="5.4" height="5.4" rx="1.4" transform="rotate(45 15.7 16.5)" fill="#d946ef" stroke="#090d1a" stroke-width="1.5"/></svg>`,
  dash: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="WARBOOTS"><rect x="10.5" y="4" width="12.8" height="7.6" rx="1.8" fill="#444b54" stroke="#090d1a" stroke-width="1.9"/><path d="M22.5 5.6 L25.6 6.8 L27.2 11.4 L24.6 15.6 L21.2 12.6 Z" fill="#d1b47b" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M10.4 11.6 L21.8 11.6 L24.4 16.4 L25.8 23.2 L21.8 26.8 L25.4 27.6 L32.2 26.6 C34.2 26.8 35.2 28.4 35.2 31.6 L6.8 31.6 L7.8 26.6 L10.2 25.4 L7.6 21.8 L8.4 14.8 Z" fill="#c2a46d" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M10.2 13.4 L20.4 13.4 L22.6 18.2 L10.2 18.2 Z" fill="#dcc28e"/><path d="M25.6 27.8 L32.8 28.2 L33.4 30.8 L24.4 30.8 Z" fill="#dcc28e"/><path d="M21.4 25.4 L25.6 22.8 L28.4 25.6 L24.2 28.6 Z" fill="#444b54" stroke="#090d1a" stroke-width="1.5" stroke-linejoin="round"/><circle cx="16.4" cy="9.6" r="3.4" fill="#94a3b8" stroke="#090d1a" stroke-width="1.6"/><circle cx="16.4" cy="9.6" r="1.7" fill="#525c69"/><circle cx="14.6" cy="25.6" r="4.2" fill="#d1b47b" stroke="#090d1a" stroke-width="1.7"/><circle cx="14.6" cy="25.6" r="2.2" fill="#b09158" stroke="#090d1a" stroke-width="1.1"/><path d="M5.6 31.4 L36 31.4 L36 35.4 L31.2 35.4 L30.2 34.2 L26.4 34.2 L25.4 35.4 L20.2 35.4 L18.6 33.8 L15.8 33.8 L14.4 35.4 L6.4 35.4 Z" fill="#3d434c" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  feline_paws: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Feline Paws"><path d="M11.6 5 L22.4 5 L24 16.5 L20 24.5 L29.5 25.5 C33.5 26 35.8 28.5 35.4 32.8 L9.2 32.8 L8.4 25.8 L12.4 21.5 L10 13.5 Z" fill="#312e47" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M12.8 7 L20.8 7 L21.8 15 L12.2 15 Z" fill="#524d73"/><path d="M12.2 24.8 L21.2 24.8 L28.8 27.2 L28.2 30.8 L11.4 30.8 Z" fill="#464166"/><ellipse cx="15.5" cy="18.2" rx="3.4" ry="2.2" fill="#ec4899" stroke="#090d1a" stroke-width="1.3"/><path d="M29.8 27.8 L34.6 29 L33.6 31.8 L29.2 31 Z" fill="#f472b6" stroke="#090d1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M24 27.6 L28.2 28.4 L27.6 31.2 L23.5 30.6 Z" fill="#f472b6" stroke="#090d1a" stroke-width="1.3" stroke-linejoin="round"/><rect x="8.6" y="32.4" width="27.2" height="3.6" rx="1.6" fill="#ec4899" stroke="#090d1a" stroke-width="1.8"/></svg>`,
  turbo: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="TURBOOTS"><circle cx="13.2" cy="32.4" r="5" fill="#262b33" stroke="#090d1a" stroke-width="1.9"/><circle cx="13.2" cy="32.4" r="2.2" fill="#64748b"/><circle cx="29.4" cy="32.4" r="5" fill="#262b33" stroke="#090d1a" stroke-width="1.9"/><circle cx="29.4" cy="32.4" r="2.2" fill="#64748b"/><rect x="11.6" y="3.8" width="11.8" height="7" rx="1.8" fill="#3a404a" stroke="#090d1a" stroke-width="1.8"/><path d="M9.6 24.4 L25.6 21.2 L32.6 26.8 L32.2 31.2 L9.4 31.2 Z" fill="#3a404a" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><path d="M23 5.2 L25.8 6.4 L27.6 10.6 L24.6 14.8 L21.6 11.8 Z" fill="#46c2cb" stroke="#090d1a" stroke-width="1.7" stroke-linejoin="round"/><path d="M10.4 11.2 L21.8 11.2 L25 16.4 L25.8 21.8 L19.6 25.4 L10.2 24.2 L8 19.6 L9.2 14.2 Z" fill="#2fa5ae" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M11 12.8 L20.2 12.8 L22.6 17.6 L11 17.6 Z" fill="#67dce3"/><circle cx="17.2" cy="9.2" r="3.2" fill="#7c8591" stroke="#090d1a" stroke-width="1.6"/><circle cx="17.2" cy="9.2" r="1.6" fill="#464d57"/><circle cx="15.2" cy="23.4" r="3.8" fill="#7c8591" stroke="#090d1a" stroke-width="1.6"/><circle cx="15.2" cy="23.4" r="2" fill="#464d57"/><path d="M6.4 27.6 L16.2 28.4 L16.8 32.6 L6 32.2 Z" fill="#35b3bc" stroke="#090d1a" stroke-width="1.7" stroke-linejoin="round"/><path d="M25.6 23.4 L32.2 25.6 L31.2 29 L24.4 28.4 Z" fill="#46c2cb" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><path d="M21.2 28.8 L32.4 28.8 L33.6 32.6 L20.2 32.6 Z" fill="#2fa5ae" stroke="#090d1a" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  longdash: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Dash Lungo"><path d="M14.2 12 L3 7.6 L6.2 17.8 L3.6 22.8 L13.4 24.4 Z" fill="#38e8ff" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/><path d="M5.8 10.6 L12.4 13.8 L8.4 16.6 Z" fill="#e0faff"/><path d="M13.2 5.4 L25.6 5.4 L24.2 24.4 L12.6 24.4 Z" fill="#7c3aed" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M15.2 7.2 L20.4 7.2 L19.6 21.8 L14.6 21.8 Z" fill="#a78bfa"/><path d="M11.2 23.8 L25.2 23.8 L35 28.6 C36.2 29.4 36.2 32.2 35.2 34.4 L10.2 34.4 Z" fill="#232a38" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M22.8 27.6 L32.4 30.2 L31.6 31.8 L22.2 29.6 Z" fill="#38e8ff"/></svg>`,
  harvesting_boots: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Harvesting Boots"><rect x="10.2" y="4.5" width="13.2" height="8" rx="1.8" fill="#434a54" stroke="#090d1a" stroke-width="1.9"/><path d="M9.6 12.5 L23.8 12.5 L25.8 23.5 L33.4 26 C35.2 26.6 35.8 28.6 35.4 31.8 L7.4 31.8 L8.4 24.5 Z" fill="#525b68" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M11.4 14.2 L21.8 14.2 L23.2 19.2 L11.4 19.2 Z" fill="#7c8796"/><path d="M12.5 21.5 L20.5 21.5 L20.5 25.4 C20.5 27.6 18.6 29.2 16.5 30 C14.4 29.2 12.5 27.6 12.5 25.4 Z" fill="#38bdf8" stroke="#090d1a" stroke-width="1.5" stroke-linejoin="round"/><path d="M25.2 26.8 L32.6 28.4 L32 30.8 L24.6 30.8 Z" fill="#8b7d6b"/><path d="M6.2 31.6 L36.2 31.6 L36.2 35.6 L30.8 35.6 L29.6 34.2 L25.2 34.2 L24 35.6 L18.6 35.6 L17.4 34.2 L13 34.2 L11.8 35.6 L6.2 35.6 Z" fill="#242328" stroke="#090d1a" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  shield: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Scudo Impulso"><polygon points="20,2.6 34.8,11.3 34.8,28.7 20,37.4 5.2,28.7 5.2,11.3" fill="#78828e" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/><polygon points="20,5.2 32.4,12.5 32.4,27.5 20,34.8 7.6,27.5 7.6,12.5" fill="#94a0ad"/><circle cx="20" cy="5.6" r="1.2" fill="#334155"/><circle cx="32.2" cy="12.8" r="1.2" fill="#334155"/><circle cx="32.2" cy="27.2" r="1.2" fill="#334155"/><circle cx="20" cy="34.4" r="1.2" fill="#334155"/><circle cx="7.8" cy="27.2" r="1.2" fill="#334155"/><circle cx="7.8" cy="12.8" r="1.2" fill="#334155"/><polygon points="20,8.2 30,14 30,26 20,31.8 10,26 10,14" fill="#0284c7" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><polygon points="20,9.6 28.6,14.6 28.6,25.4 20,30.4 11.4,25.4 11.4,14.6" fill="#38bdf8"/><path d="M14.2 15.6 C12.4 18.2 12.4 22.2 14.2 24.8" fill="none" stroke="#e0faff" stroke-width="2" stroke-linecap="round"/><path d="M25.8 15.6 C27.6 18.2 27.6 22.2 25.8 24.8" fill="none" stroke="#e0faff" stroke-width="2" stroke-linecap="round"/><path d="M20 13.6 L24.2 15.4 L24.2 20.2 C24.2 23.2 22.2 25.4 20 26.6 C17.8 25.4 15.8 23.2 15.8 20.2 L15.8 15.4 Z" fill="#7dd3fc" stroke="#e0faff" stroke-width="1.9" stroke-linejoin="round"/><path d="M20 14.8 L20 25.2 C18.5 24.3 17 22.6 17 20.1 L17 16.2 Z" fill="#e0faff" opacity="0.6"/></svg>`,
  repair_core: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Regen"><circle cx="20" cy="20" r="16.4" fill="#e2e8f0" stroke="#090d1a" stroke-width="2.1"/><circle cx="20" cy="20" r="13.8" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/><circle cx="20" cy="5.8" r="1.2" fill="#475569"/><circle cx="34.2" cy="20" r="1.2" fill="#475569"/><circle cx="20" cy="34.2" r="1.2" fill="#475569"/><circle cx="5.8" cy="20" r="1.2" fill="#475569"/><circle cx="20" cy="20" r="11" fill="#064e3b" stroke="#090d1a" stroke-width="1.8"/><path d="M17 12.2 L23 12.2 L23 17 L27.8 17 L27.8 23 L23 23 L23 27.8 L17 27.8 L17 23 L12.2 23 L12.2 17 L17 17 Z" fill="#34d399" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round"/><rect x="18.6" y="13.8" width="2.8" height="12.4" rx="1" fill="#a7f3d0"/><rect x="13.8" y="18.6" width="12.4" height="2.8" rx="1" fill="#a7f3d0"/></svg>`,
  stealth: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Manto Stealth"><polygon points="20,2.6 34.8,11.3 34.8,28.7 20,37.4 5.2,28.7 5.2,11.3" fill="#78828e" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/><polygon points="20,5.2 32.4,12.5 32.4,27.5 20,34.8 7.6,27.5 7.6,12.5" fill="#94a0ad"/><circle cx="20" cy="5.6" r="1.2" fill="#334155"/><circle cx="32.2" cy="12.8" r="1.2" fill="#334155"/><circle cx="32.2" cy="27.2" r="1.2" fill="#334155"/><circle cx="20" cy="34.4" r="1.2" fill="#334155"/><circle cx="7.8" cy="27.2" r="1.2" fill="#334155"/><circle cx="7.8" cy="12.8" r="1.2" fill="#334155"/><polygon points="20,8.2 30,14 30,26 20,31.8 10,26 10,14" fill="#0b0f19" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 15.8 C11.4 18.4 11.4 21.8 13 24.4" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="3.2 2.2"/><path d="M27 15.8 C28.6 18.4 28.6 21.8 27 24.4" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="3.2 2.2"/><path d="M20 12.2 C18 12.2 16.8 14.2 17.4 16.8 L20 18.4 L22.6 16.8 C23.2 14.2 22 12.2 20 12.2 Z" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/><path d="M17.4 17.6 L14.4 26 L17.6 27.2 L18.8 21.8 L20 26.2 L21.2 21.8 L22.4 27.2 L25.6 26 L22.6 17.6 Z" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  agility_plus: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Agility Plus"><polygon points="20,2.6 34.8,11.3 34.8,28.7 20,37.4 5.2,28.7 5.2,11.3" fill="#47425e" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/><polygon points="20,5.2 32.4,12.5 32.4,27.5 20,34.8 7.6,27.5 7.6,12.5" fill="#635c82"/><polygon points="20,8.2 30,14 30,26 20,31.8 10,26 10,14" fill="#1e152b" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 24.5 L20 15.5 L27 24.5" fill="none" stroke="#f472b6" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.5 19 L20 12 L25.5 19" fill="none" stroke="#fce7f3" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.8 25.5 L22.2 25.5 M20 23.3 L20 27.7" stroke="#ec4899" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  jetwings: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Ali Jet"><path d="M13.6 28.8 L15.4 36.8 L17.2 28.8 Z" fill="#38e8ff" stroke="#090d1a" stroke-width="1.5" stroke-linejoin="round"/><path d="M22.8 28.8 L24.6 36.8 L26.4 28.8 Z" fill="#38e8ff" stroke="#090d1a" stroke-width="1.5" stroke-linejoin="round"/><path d="M16.4 16.2 L2.6 7.8 L5.6 19.6 L15.4 22.8 Z" fill="#f5c42e" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M23.6 16.2 L37.4 7.8 L34.4 19.6 L24.6 22.8 Z" fill="#f5c42e" stroke="#090d1a" stroke-width="2" stroke-linejoin="round"/><path d="M5.2 10.6 L14.8 16.6 L14.4 18.6 L6 14.4 Z" fill="#fef08a"/><path d="M34.8 10.6 L25.2 16.6 L25.6 18.6 L34 14.4 Z" fill="#fef08a"/><path d="M15.4 21 L5.6 21.4 L8.4 27 L15.4 25.8 Z" fill="#38e8ff" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><path d="M24.6 21 L34.4 21.4 L31.6 27 L24.6 25.8 Z" fill="#38e8ff" stroke="#090d1a" stroke-width="1.8" stroke-linejoin="round"/><rect x="13.2" y="25.2" width="4.4" height="4.4" rx="1" fill="#1e293b" stroke="#090d1a" stroke-width="1.6"/><rect x="22.4" y="25.2" width="4.4" height="4.4" rx="1" fill="#1e293b" stroke="#090d1a" stroke-width="1.6"/><rect x="14.6" y="12.2" width="10.8" height="14.6" rx="2.8" fill="#364152" stroke="#090d1a" stroke-width="2"/><polygon points="20,14.8 23,17.2 23,21.6 20,24 17,21.6 17,17.2" fill="#38bdf8" stroke="#090d1a" stroke-width="1.4"/><circle cx="20" cy="19.4" r="1.5" fill="#e0faff"/></svg>`,
  superlaser: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Super Laser"><path d="M14 4 L14 8 M20 4 L20 8 M26 4 L26 8 M14 32 L14 36 M20 32 L20 36 M26 32 L26 36 M4 14 L8 14 M4 20 L8 20 M4 26 L8 26 M32 14 L36 14 M32 20 L36 20 M32 26 L36 26" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="7" width="26" height="26" rx="4.5" fill="#f59e0b" stroke="#090d1a" stroke-width="2.1"/><rect x="9" y="9" width="22" height="5" rx="2" fill="#fde047"/><rect x="10.8" y="10.8" width="18.4" height="18.4" rx="2.8" fill="#0c1933" stroke="#090d1a" stroke-width="1.7"/><line x1="13" y1="27" x2="27" y2="13" stroke="#38e8ff" stroke-width="5.2" stroke-linecap="round"/><line x1="13" y1="27" x2="27" y2="13" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/><circle cx="26.2" cy="13.8" r="2.6" fill="#e0faff"/><path d="M22.5 13 L25 14.5 M27 17.5 L25.5 15" stroke="#38e8ff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  shockwave: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Onda d'Urto"><path d="M14 4 L14 8 M20 4 L20 8 M26 4 L26 8 M14 32 L14 36 M20 32 L20 36 M26 32 L26 36 M4 14 L8 14 M4 20 L8 20 M4 26 L8 26 M32 14 L36 14 M32 20 L36 20 M32 26 L36 26" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="7" width="26" height="26" rx="4.5" fill="#f59e0b" stroke="#090d1a" stroke-width="2.1"/><rect x="9" y="9" width="22" height="5" rx="2" fill="#fde047"/><rect x="10.8" y="10.8" width="18.4" height="18.4" rx="2.8" fill="#0b242c" stroke="#090d1a" stroke-width="1.7"/><circle cx="20" cy="20" r="7.4" fill="none" stroke="#2dd4bf" stroke-width="1.8" stroke-dasharray="4.5 2.4"/><circle cx="20" cy="20" r="4.6" fill="none" stroke="#5eead4" stroke-width="2"/><circle cx="20" cy="20" r="2.2" fill="#ccfbf1"/></svg>`,
  missiles: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Pioggia di Missili"><path d="M14 4 L14 8 M20 4 L20 8 M26 4 L26 8 M14 32 L14 36 M20 32 L20 36 M26 32 L26 36 M4 14 L8 14 M4 20 L8 20 M4 26 L8 26 M32 14 L36 14 M32 20 L36 20 M32 26 L36 26" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="7" width="26" height="26" rx="4.5" fill="#f59e0b" stroke="#090d1a" stroke-width="2.1"/><rect x="9" y="9" width="22" height="5" rx="2" fill="#fde047"/><rect x="10.8" y="10.8" width="18.4" height="18.4" rx="2.8" fill="#21141c" stroke="#090d1a" stroke-width="1.7"/><line x1="13" y1="21.5" x2="18.5" y2="16" stroke="#fb923c" stroke-width="2" stroke-linecap="round"/><line x1="15.5" y1="26.5" x2="23.5" y2="18.5" stroke="#facc15" stroke-width="2.4" stroke-linecap="round"/><line x1="20.5" y1="27" x2="26.2" y2="21.3" stroke="#fb923c" stroke-width="2" stroke-linecap="round"/><path d="M16.4 18.2 L20.8 13.8 L22.2 15.2 L17.8 19.6 Z" fill="#f8fafc"/><polygon points="20.2,14.4 23,13 21.6,15.8" fill="#f97316"/><path d="M19.8 22.4 L25.4 16.8 L26.8 18.2 L21.2 23.8 Z" fill="#ffffff"/><polygon points="24.8,17.4 27.6,16 26.2,18.8" fill="#ef4444"/><path d="M23 24.6 L26.6 21 L27.8 22.2 L24.2 25.8 Z" fill="#f8fafc"/><polygon points="26,21.6 28.4,20.4 27.2,22.8" fill="#f97316"/></svg>`,
  overclock: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Overclock"><path d="M14 4 L14 8 M20 4 L20 8 M26 4 L26 8 M14 32 L14 36 M20 32 L20 36 M26 32 L26 36 M4 14 L8 14 M4 20 L8 20 M4 26 L8 26 M32 14 L36 14 M32 20 L36 20 M32 26 L36 26" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="7" width="26" height="26" rx="4.5" fill="#f59e0b" stroke="#090d1a" stroke-width="2.1"/><rect x="9" y="9" width="22" height="5" rx="2" fill="#fde047"/><rect x="10.8" y="10.8" width="18.4" height="18.4" rx="2.8" fill="#241608" stroke="#090d1a" stroke-width="1.7"/><path d="M13 17 L16.2 13.8 M27 17 L23.8 13.8" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round"/><polygon points="21.4,12.2 15.2,21 19.6,21 18.4,27.8 24.8,19 20.4,19" fill="#facc15" stroke="#fef9c3" stroke-width="0.9" stroke-linejoin="round"/></svg>`,
  grand_theft: `<svg class="mod-icon-svg" viewBox="0 0 40 40" aria-label="Grand Theft"><path d="M14 4 L14 8 M20 4 L20 8 M26 4 L26 8 M14 32 L14 36 M20 32 L20 36 M26 32 L26 36 M4 14 L8 14 M4 20 L8 20 M4 26 L8 26 M32 14 L36 14 M32 20 L36 20 M32 26 L36 26" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="7" width="26" height="26" rx="4.5" fill="#f59e0b" stroke="#090d1a" stroke-width="2.1"/><rect x="9" y="9" width="22" height="5" rx="2" fill="#fde047"/><rect x="10.8" y="10.8" width="18.4" height="18.4" rx="2.8" fill="#23102b" stroke="#090d1a" stroke-width="1.7"/><path d="M13 17.5 C15 14.5 18.2 15.2 20 17.2 C21.8 15.2 25 14.5 27 17.5 C27.8 20.5 25.5 23.6 22.4 23.2 C21 23 20.4 21.8 20 21.2 C19.6 21.8 19 23 17.6 23.2 C14.5 23.6 12.2 20.5 13 17.5 Z" fill="#ec4899" stroke="#fce7f3" stroke-width="1.1" stroke-linejoin="round"/><ellipse cx="16.6" cy="19.2" rx="1.9" ry="1.1" fill="#ffffff"/><ellipse cx="23.4" cy="19.2" rx="1.9" ry="1.1" fill="#ffffff"/><path d="M14.5 26.2 L25.5 26.2" stroke="#f472b6" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="2.5 2"/></svg>`
};

const JET_SVG = MOD_ICONS.jetwings;

function getPassiveIconSvg(charId, active = true) {
  const outerFill = active ? '#eab308' : '#475569';
  const topHighlight = active ? '#fde047' : '#94a3b8';
  const bottomShade = active ? '#b45309' : '#334155';
  const innerRing = active ? '#fef08a' : '#64748b';
  const symFill = active ? '#ffffff' : '#cbd5e1';
  const symAccent = active ? '#fef9c3' : '#94a3b8';

  const baseBg =
    `<circle cx="20" cy="20" r="17" fill="${outerFill}" stroke="#090d1a" stroke-width="2.4"/>` +
    `<path d="M7.5 16.5 C10 8.5 30 8.5 32.5 16.5 C27 12.2 13 12.2 7.5 16.5 Z" fill="${topHighlight}" opacity="0.88"/>` +
    `<path d="M6.8 24 C10.5 32.8 29.5 32.8 33.2 24 C28 29.5 12 29.5 6.8 24 Z" fill="${bottomShade}" opacity="0.65"/>` +
    `<circle cx="20" cy="20" r="13.8" fill="none" stroke="${innerRing}" stroke-width="1.3" opacity="0.65"/>`;

  let symbol = '';
  let label = 'Passiva';
  if (charId === 'brawler') {
    label = 'One Gun Army';
    symbol =
      `<path d="M20 7.2 L22.4 10.6 L22.4 13.8 L17.6 13.8 L17.6 10.6 Z" fill="${symAccent}" stroke="#090d1a" stroke-width="1.7" stroke-linejoin="round"/>` +
      `<path d="M13.2 16.2 C9.6 16.2 7.4 18.8 7.4 22.2 C7.4 25.6 9.6 28.2 13.2 28.2 C16.3 28.2 18.2 25.8 20 23.2 C21.8 25.8 23.7 28.2 26.8 28.2 C30.4 28.2 32.6 25.6 32.6 22.2 C32.6 18.8 30.4 16.2 26.8 16.2 C23.7 16.2 21.8 18.6 20 21.2 C18.2 18.6 16.3 16.2 13.2 16.2 Z" fill="none" stroke="#090d1a" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M13.2 16.2 C9.6 16.2 7.4 18.8 7.4 22.2 C7.4 25.6 9.6 28.2 13.2 28.2 C16.3 28.2 18.2 25.8 20 23.2 C21.8 25.8 23.7 28.2 26.8 28.2 C30.4 28.2 32.6 25.6 32.6 22.2 C32.6 18.8 30.4 16.2 26.8 16.2 C23.7 16.2 21.8 18.6 20 21.2 C18.2 18.6 16.3 16.2 13.2 16.2 Z" fill="none" stroke="${symFill}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (charId === 'speedster') {
    label = 'Catch Me If You Can';
    symbol =
      `<line x1="7.5" y1="15.5" x2="12.5" y2="15.5" stroke="#090d1a" stroke-width="3.6" stroke-linecap="round"/>` +
      `<line x1="7.5" y1="15.5" x2="12.5" y2="15.5" stroke="${symAccent}" stroke-width="1.8" stroke-linecap="round"/>` +
      `<line x1="8.8" y1="24.8" x2="14.2" y2="24.8" stroke="#090d1a" stroke-width="3.6" stroke-linecap="round"/>` +
      `<line x1="8.8" y1="24.8" x2="14.2" y2="24.8" stroke="${symAccent}" stroke-width="1.8" stroke-linecap="round"/>` +
      `<polygon points="23.4,7.6 12.6,21.2 19.6,21.2 16.8,32.6 29.2,18.2 21.8,18.2" fill="${symFill}" stroke="#090d1a" stroke-width="2.1" stroke-linejoin="round"/>`;
  } else if (charId === 'kat') {
    label = 'Deep Wounds';
    symbol =
      `<path d="M10.5 12.5 L22.5 28.5" stroke="#090d1a" stroke-width="5.2" stroke-linecap="round"/>` +
      `<path d="M16.5 9.8 L28.5 25.8" stroke="#090d1a" stroke-width="5.2" stroke-linecap="round"/>` +
      `<path d="M22.2 12.2 L31.2 24.2" stroke="#090d1a" stroke-width="4.6" stroke-linecap="round"/>` +
      `<path d="M10.5 12.5 L22.5 28.5" stroke="${symFill}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M16.5 9.8 L28.5 25.8" stroke="${symFill}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M22.2 12.2 L31.2 24.2" stroke="${symAccent}" stroke-width="2.1" stroke-linecap="round"/>` +
      `<path d="M13.5 24.5 C11.5 27.5 11.5 30.8 13.8 30.8 C16.1 30.8 16.1 27.5 13.5 24.5 Z" fill="${active ? '#f43f5e' : '#94a3b8'}" stroke="#090d1a" stroke-width="1.4" stroke-linejoin="round"/>`;
  } else {
    label = 'Armored Skin';
    symbol =
      `<path d="M20 8.2 L30.2 12.2 L30.2 20.6 C30.2 26.5 25.8 30.6 20 32.8 C14.2 30.6 9.8 26.5 9.8 20.6 L9.8 12.2 Z" fill="${symFill}" stroke="#090d1a" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="M20 10.6 L20 30.2 C15.6 28.4 12.2 25.1 12.2 20.4 L12.2 13.8 Z" fill="${symAccent}" opacity="0.85"/>` +
      `<path d="M14.2 18.8 L20 22.4 L25.8 18.8" fill="none" stroke="#090d1a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<svg class="passive-icon-svg" viewBox="0 0 40 40" aria-label="${label}">${baseBg}${symbol}</svg>`;
}

const PASSIVE_ICONS = {
  brawler: getPassiveIconSvg('brawler', true),
  speedster: getPassiveIconSvg('speedster', true),
  tank: getPassiveIconSvg('tank', true),
  kat: getPassiveIconSvg('kat', true)
};

// =========================================================================
// 2. DATI DI GIOCO & REGISTRO FUTURI MODELLI .GLB
// =========================================================================
const MAX_CHAR_LEVEL = 10;

// Hook predisposto per sostituire singoli pezzi con futuri modelli .glb (AI 2D->3D o Blockbench)
const MODEL_REGISTRY = {
  herobots: {
    brawler: {
      unified: 'assets/herobot_base.glb?v=1'
    },
    speedster: {
      unified: 'assets/herobot_speedster.glb?v=1'
    },
    tank: {
      unified: 'assets/herobot_tank.glb?v=1'
    },
    kat: {
      unified: 'assets/herobot_kat.glb?v=1'
    }
  },
  arms: {
    blaster: 'assets/mod_pstl.glb?v=2',
    pulse_rifle: 'assets/mod_double_pulse.glb?v=1',
    minigun: 'assets/mod_hmg.glb?v=2',
    triple: 'assets/mod_trishot_spread.glb?v=1',
    charged_fist: 'assets/mod_charged_fist.glb?v=1',
    feral_claw: 'assets/mod_feral_claw.glb?v=1',
    whiplash: 'assets/mod_whiplash.glb?v=1',
    cannon: null,
    bomber: 'assets/mod_lancia_bomba.glb?v=1'
  },
  legs: {
    dash: 'assets/mod_warboots.glb',
    feline_paws: 'assets/mod_feline_paws.glb?v=1',
    turbo: 'assets/mod_turboots.glb?v=1',
    harvesting_boots: 'assets/mod_harvesting_boots.glb?v=1',
    longdash: null
  },
  cores: {
    shield: 'assets/mod_scudo.glb?v=1',
    repair_core: 'assets/mod_regen.glb?v=1',
    stealth: 'assets/mod_stealth_cloak.glb?v=1',
    agility_plus: 'assets/mod_agility_plus.glb?v=1',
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
    defaultLoadout: { leftArm: 'blaster', rightArm: 'minigun', legs: 'dash', core: 'shield' },
    passive: {
      id: 'one_gun_army',
      name: 'One Gun Army',
      reqMod: 'blaster',
      reqSlot: 'arm',
      desc: 'Se equipaggi P-STL, P-STL ottiene caricatore infinito e cadenza 4.5/s.'
    },
    color: '#3b82f6', accent: '#60a5fa', scale3d: 1.00
  },
  speedster: {
    id: 'speedster', name: 'Herobot Speedster', desc: 'Agilissimo e letale nelle schivate, ma con meno vita.',
    hp: 820, speed: 166, hpRating: 2, speedRating: 5, dmgMult: 1.0, defaultSuper: 'overclock',
    defaultLoadout: { leftArm: 'pulse_rifle', rightArm: 'triple', legs: 'turbo', core: 'stealth' },
    passive: {
      id: 'catch_me_if_you_can',
      name: 'Catch Me If You Can',
      reqMod: 'turbo',
      reqSlot: 'legs',
      desc: 'Se equipaggi TURBOOTS, per ogni colpo subito hai il 20% di possibilità di schivarlo senza subire danni.'
    },
    color: '#10b981', accent: '#34d399', scale3d: 0.94
  },
  tank: {
    id: 'tank', name: 'Herobot Tank', desc: 'Corazza pesantissima e alta resistenza, ma più lento.',
    hp: 1420, speed: 110, hpRating: 5, speedRating: 2, dmgMult: 1.0, defaultSuper: 'shockwave',
    defaultLoadout: { leftArm: 'charged_fist', rightArm: 'bomber', legs: 'harvesting_boots', core: 'repair_core' },
    passive: {
      id: 'armored_skin',
      name: 'Armored Skin',
      reqMod: 'charged_fist',
      reqSlot: 'arm',
      desc: 'Se equipaggi Charged Fist, quando la vita scende al 35% o meno ogni danno subito viene dimezzato.'
    },
    color: '#f59e0b', accent: '#fbbf24', scale3d: 1.08
  },
  kat: {
    id: 'kat', name: 'Herobot Kat', desc: 'Assassina felina agilissima: ferite profonde e furto delle MOD nemiche.',
    hp: 880, speed: 158, hpRating: 2, speedRating: 4, dmgMult: 1.0, defaultSuper: 'grand_theft',
    defaultLoadout: { leftArm: 'feral_claw', rightArm: 'whiplash', legs: 'feline_paws', core: 'agility_plus' },
    passive: {
      id: 'deep_wounds',
      name: 'Deep Wounds',
      reqMod: 'feral_claw',
      reqSlot: 'arm',
      desc: 'Se equipaggi Feral Claw, ogni colpo applica sanguinamento: 10% HP max ogni 1.5s per 3 tick (4.5s), ignorando armature e riduzioni.'
    },
    color: '#ec4899', accent: '#f472b6', scale3d: 0.96
  }
};

function hasPassiveReqMod(charId, loadout) {
  const passive = CHARACTERS[charId]?.passive;
  if (!passive || !loadout) return false;
  if (passive.reqSlot === 'arm') {
    return loadout.leftArm === passive.reqMod || loadout.rightArm === passive.reqMod;
  }
  return loadout[passive.reqSlot] === passive.reqMod;
}

function isFighterPassiveActive(fighter) {
  if (!fighter || !hasPassiveReqMod(fighter.charId, fighter.loadout)) return false;
  if (fighter.charId === 'tank') {
    return fighter.hp > 0 && fighter.hp <= fighter.maxHp * 0.35;
  }
  return true;
}

function getFighterArmId(fighter, slotKey) {
  if (!fighter) return null;
  if (slotKey === 'stolenArm') return fighter.stolenArm || null;
  return fighter.loadout ? fighter.loadout[slotKey] : null;
}

function getArmDps(itemId) {
  const it = ITEMS[itemId];
  if (!it || it.slot !== 'arm') return 0;
  return (it.damage * (it.count || 1)) / Math.max(0.05, it.cooldown || 1);
}

function hasInfiniteArmAmmo(fighter, slotKey) {
  return Boolean(fighter && fighter.charId === 'brawler' && getFighterArmId(fighter, slotKey) === 'blaster');
}

function getEffectiveArmCooldown(fighter, slotKey) {
  const item = ITEMS[getFighterArmId(fighter, slotKey)] || ITEMS.blaster;
  if (hasInfiniteArmAmmo(fighter, slotKey)) return 1 / 4.5;
  return item.cooldown;
}

const ITEMS = {
  blaster: { id: 'blaster', setChar: 'brawler', name: 'P-STL', slot: 'arm', rarity: 'common', isDefault: true, icon: MOD_ICONS.blaster, color: '#38bdf8', desc: 'Colpi precisi e bilanciati. Arma iniziale standard.', damage: 70, range: 620, cooldown: 0.42, magSize: 8, reloadTime: 1.4, projSpeed: 470, projRadius: 6, count: 1, spread: 0 },
  pulse_rifle: { id: 'pulse_rifle', setChar: 'speedster', name: 'Fucile a Impulsi', slot: 'arm', rarity: 'common', isDefault: false, icon: MOD_ICONS.pulse_rifle, color: '#2dd4bf', desc: 'Spara una doppia raffica ravvicinata ad alta velocità.', damage: 48, range: 720, cooldown: 0.46, magSize: 6, reloadTime: 1.5, projSpeed: 540, projRadius: 5, count: 2, spread: 0.14 },
  minigun: { id: 'minigun', setChar: 'brawler', name: 'H-MG', slot: 'arm', rarity: 'rare', isDefault: false, icon: MOD_ICONS.minigun, color: '#f59e0b', desc: 'Cadenza di fuoco elevatissima per mettere sotto pressione.', damage: 34, range: 520, cooldown: 0.18, magSize: 20, reloadTime: 2.0, projSpeed: 510, projRadius: 4.5, count: 1, spread: 0.12 },
  triple: { id: 'triple', setChar: 'speedster', name: 'Triplo Raggio', slot: 'arm', rarity: 'rare', isDefault: false, icon: MOD_ICONS.triple, color: '#a855f7', desc: 'Scaglia 3 raggi a ventaglio ideali a corta/media distanza.', damage: 54, range: 430, cooldown: 0.62, magSize: 4, reloadTime: 1.7, projSpeed: 460, projRadius: 5.5, count: 3, spread: 0.36 },
  charged_fist: { id: 'charged_fist', setChar: 'tank', name: 'Charged Fist', slot: 'arm', rarity: 'rare', isDefault: false, icon: MOD_ICONS.charged_fist, color: '#f59e0b', desc: 'Pugno caricato a cortissima gittata: danno elevato e rallenta il bersaglio del 20% per 2s.', damage: 215, range: 190, cooldown: 1.3, magSize: 1, reloadTime: 1.3, projSpeed: 560, projRadius: 15, count: 1, spread: 0, slowMult: 0.8, slowDur: 2.0 },
  feral_claw: { id: 'feral_claw', setChar: 'kat', name: 'Feral Claw', slot: 'arm', rarity: 'rare', isDefault: false, icon: MOD_ICONS.feral_claw, color: '#ec4899', desc: 'Artigliata corpo a corpo a cono: gittata brevissima ma letale e rapidissima.', damage: 130, range: 145, cooldown: 0.42, magSize: 5, reloadTime: 1.4, projSpeed: 0, projRadius: 12, count: 1, spread: 0, isMelee: true, coneAngle: 1.35 },
  whiplash: { id: 'whiplash', setChar: 'kat', name: 'Whiplash', slot: 'arm', rarity: 'epic', isDefault: false, icon: MOD_ICONS.whiplash, color: '#d946ef', desc: 'Scaglia una frusta energetica che danneggia e trascina rapidamente il nemico verso di te.', damage: 95, range: 480, cooldown: 1.05, magSize: 3, reloadTime: 1.8, projSpeed: 640, projRadius: 8, count: 1, spread: 0, isWhip: true, pullDur: 0.22 },
  cannon: { id: 'cannon', name: 'Cannone Pesante', slot: 'arm', rarity: 'epic', isDefault: false, icon: MOD_ICONS.cannon, color: '#ef4444', desc: 'Colpo massiccio ad alto danno con leggera esplosione.', damage: 145, range: 780, cooldown: 0.92, magSize: 4, reloadTime: 1.8, projSpeed: 390, projRadius: 10, count: 1, spread: 0, splash: 42 },
  bomber: { id: 'bomber', setChar: 'tank', name: 'Lancia-Bomba', slot: 'arm', rarity: 'epic', isDefault: false, icon: MOD_ICONS.bomber, color: '#f97316', desc: 'Lancia bombe ad arco che superano i muri ed esplodono ad area.', damage: 115, range: 560, cooldown: 0.95, magSize: 3, reloadTime: 2.0, projSpeed: 340, projRadius: 9, count: 1, spread: 0, lob: true, splash: 68 },
  dash: { id: 'dash', setChar: 'brawler', name: 'WARBOOTS', slot: 'legs', rarity: 'common', isDefault: true, icon: MOD_ICONS.dash, color: '#38bdf8', desc: 'Scatto rapido direzionale per evitare i colpi.', cooldown: 2.2, speedBonus: 1.0, dashSpeed: 430, dashDur: 0.18, invuln: false },
  feline_paws: { id: 'feline_paws', setChar: 'kat', name: 'Feline Paws', slot: 'legs', rarity: 'common', isDefault: false, icon: MOD_ICONS.feline_paws, color: '#ec4899', desc: '+10% velocità base e scatto felino con ricarica più rapida.', cooldown: 1.6, speedBonus: 1.1, dashSpeed: 460, dashDur: 0.17, invuln: false },
  turbo: { id: 'turbo', setChar: 'speedster', name: 'TURBOOTS', slot: 'legs', rarity: 'rare', isDefault: false, icon: MOD_ICONS.turbo, color: '#f97316', desc: '+12% velocità base e attiva uno sprint turbo per 2.2s.', cooldown: 4.5, speedBonus: 1.12, turboDur: 2.2, turboMult: 1.65 },
  harvesting_boots: { id: 'harvesting_boots', setChar: 'tank', name: 'Harvesting Boots', slot: 'legs', rarity: 'rare', isDefault: false, icon: MOD_ICONS.harvesting_boots, color: '#94a3b8', desc: 'Scatto rapido e resistenza passiva del 30% ai danni subiti.', cooldown: 2.4, speedBonus: 1.0, dashSpeed: 420, dashDur: 0.18, invuln: false, dmgReduction: 0.30 },
  longdash: { id: 'longdash', name: 'Dash Lungo', slot: 'legs', rarity: 'epic', isDefault: false, icon: MOD_ICONS.longdash, color: '#c084fc', desc: 'Scatto fulmineo a lunga distanza con breve invulnerabilità.', cooldown: 2.8, speedBonus: 1.06, dashSpeed: 620, dashDur: 0.23, invuln: true },
  shield: { id: 'shield', setChar: 'brawler', name: 'Scudo Impulso', slot: 'core', rarity: 'common', isDefault: true, icon: MOD_ICONS.shield, color: '#38bdf8', desc: 'Attiva una barriera che blocca tutti i danni per 2.2s.', type: 'shield', cooldown: 8.0, duration: 2.2 },
  repair_core: { id: 'repair_core', setChar: 'tank', name: 'Regen', slot: 'core', rarity: 'common', isDefault: false, icon: MOD_ICONS.repair_core, color: '#22c55e', desc: 'Ripara istantaneamente 220 HP durante il combattimento.', type: 'heal', cooldown: 9.0, healAmount: 220 },
  stealth: { id: 'stealth', setChar: 'speedster', name: 'Manto Stealth', slot: 'core', rarity: 'rare', isDefault: false, icon: MOD_ICONS.stealth, color: '#a855f7', desc: 'Diventi invisibile per 3s: i nemici perdono il bersaglio.', type: 'stealth', cooldown: 9.5, duration: 3.0 },
  agility_plus: { id: 'agility_plus', setChar: 'kat', name: 'Agility Plus', slot: 'core', rarity: 'rare', isDefault: false, icon: MOD_ICONS.agility_plus, color: '#f472b6', desc: 'Per 3.5s hai il 40% di probabilità di schivare ogni colpo annullandone danni ed effetti.', type: 'agility', cooldown: 8.5, duration: 3.5, dodgeChance: 0.40 },
  jetwings: { id: 'jetwings', name: 'Ali Jet', slot: 'core', rarity: 'epic', isDefault: false, icon: MOD_ICONS.jetwings, color: '#facc15', desc: 'Prendi il volo per 3s sorvolando tutti i muri dell\'arena!', type: 'fly', cooldown: 9.0, duration: 3.0 },
  superlaser: { id: 'superlaser', setChar: 'brawler', name: 'Super Laser', slot: 'override', rarity: 'legendary', isDefault: false, icon: MOD_ICONS.superlaser, color: '#38bdf8', desc: 'Raggio energetico perforante ad altissimo danno.', type: 'laser', damage: 280 },
  shockwave: { id: 'shockwave', setChar: 'tank', name: 'Onda d\'Urto', slot: 'override', rarity: 'legendary', isDefault: false, icon: MOD_ICONS.shockwave, color: '#2dd4bf', desc: 'Impulso circolare che danneggia e respinge i nemici vicini.', type: 'shockwave', damage: 240, radius: 210 },
  missiles: { id: 'missiles', name: 'Pioggia di Missili', slot: 'override', rarity: 'legendary', isDefault: false, icon: MOD_ICONS.missiles, color: '#f97316', desc: 'Lancia 6 missili a ricerca che superano i ripari.', type: 'missiles', damage: 85, count: 6 },
  overclock: { id: 'overclock', setChar: 'speedster', name: 'Overclock', slot: 'override', rarity: 'legendary', isDefault: false, icon: MOD_ICONS.overclock, color: '#facc15', desc: 'Raddoppia rateo di fuoco e velocità di ricarica e aumenta i danni del 25% per 4.5s.', type: 'overclock', duration: 4.5 },
  grand_theft: { id: 'grand_theft', setChar: 'kat', name: 'Grand Theft', slot: 'override', rarity: 'legendary', isDefault: false, icon: MOD_ICONS.grand_theft, color: '#ec4899', desc: 'Resta attiva fino alla prima eliminazione (o morte): rubi la MOD braccio col DMG/s più alto del nemico in uno slot extra fino alla morte.', type: 'grand_theft' }
};

const RARITY_STYLES = {
  common: { label: 'COMUNE', bg: 'bg-slate-600', text: 'text-slate-100', border: '#64748b' },
  rare: { label: 'RARO', bg: 'bg-sky-600', text: 'text-sky-100', border: '#0284c7' },
  epic: { label: 'EPICO', bg: 'bg-purple-600', text: 'text-purple-100', border: '#9333ea' },
  legendary: { label: 'LEGGENDARIO', bg: 'bg-amber-500', text: 'text-[#090d1a]', border: '#f59e0b' }
};

const MOD_SET_STYLES = {
  brawler: { label: 'Set Base', cls: 'bg-blue-500/25 border border-blue-400/75 text-blue-200' },
  speedster: { label: 'Set Speedster', cls: 'bg-emerald-500/25 border border-emerald-400/75 text-emerald-200' },
  tank: { label: 'Set Tank', cls: 'bg-amber-500/25 border border-amber-400/75 text-amber-200' },
  kat: { label: 'Set Kat', cls: 'bg-pink-500/25 border border-pink-400/75 text-pink-200' }
};

function renderModSetBadge(itemOrId, extraClass = '') {
  const item = typeof itemOrId === 'string' ? ITEMS[itemOrId] : itemOrId;
  if (!item || !item.setChar || !MOD_SET_STYLES[item.setChar]) return '';
  const st = MOD_SET_STYLES[item.setChar];
  return `<span class="px-1 py-0.5 rounded text-[8px] font-black leading-none whitespace-nowrap ${st.cls}${extraClass ? ' ' + extraClass : ''}">${st.label}</span>`;
}

const MOD_BASE_VALUES = {
  common: 50,
  rare: 100,
  epic: 200,
  legendary: 400
};

function getModBaseValue(itemOrId) {
  const item = typeof itemOrId === 'string' ? ITEMS[itemOrId] : itemOrId;
  if (!item) return MOD_BASE_VALUES.common;
  if (typeof item.baseValue === 'number' && item.baseValue > 0) return item.baseValue;
  return MOD_BASE_VALUES[item.rarity] || MOD_BASE_VALUES.common;
}

function getModBuyPrice(itemOrId) {
  return getModBaseValue(itemOrId) * 10;
}

function getModSellPrice(itemOrId) {
  return Math.floor(getModBaseValue(itemOrId) / 2);
}

const CHALLENGES = [
  { id: 'fast_win_30s', title: 'Velocista dell\'Arena', getDesc: (s) => s.unlockChar ? `Vinci ${s.target} scontri entro 30 secondi per sbloccare Herobot Speedster.` : `Vinci ${s.target} scontri entro 30 secondi.`, getVal: (st) => st.fastWins || 0, steps: [{ target: 5, rewardCoins: 150, unlockChar: 'speedster' }, { target: 30, rewardCoins: 300 }, { target: 55, rewardCoins: 550 }, { target: 80, rewardCoins: 800 }] },
  { id: 'high_hp_win', title: 'Corazza Impenetrabile', getDesc: (s) => s.unlockChar ? `Vinci ${s.target} scontri restando sopra il 50% di vita per sbloccare Herobot Tank.` : `Vinci ${s.target} scontri restando sopra il 50% di vita.`, getVal: (st) => st.highHpWins, steps: [{ target: 5, rewardCoins: 150, unlockChar: 'tank' }, { target: 30, rewardCoins: 300 }, { target: 55, rewardCoins: 550 }, { target: 80, rewardCoins: 800 }] },
  { id: 'open_3_packs', title: 'Collezionista Gacha', getDesc: (s) => `Apri ${s.target} pacchetti nel negozio.`, getVal: (st) => st.packsOpened, steps: [{ target: 5, rewardCoins: 150 }, { target: 25, rewardCoins: 350 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'win_10', title: 'Campione Herobot', getDesc: (s) => `Raggiungi ${s.target} vittorie totali in arena.`, getVal: (st) => st.wins, steps: [{ target: 5, rewardCoins: 150 }, { target: 25, rewardCoins: 400 }, { target: 50, rewardCoins: 700 }, { target: 75, rewardCoins: 1050 }, { target: 100, rewardCoins: 1500 }] },
  { id: 'kills_brawler', title: 'Assaltatore Base', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Base.`, getVal: (st) => (st.killsByChar && st.killsByChar.brawler) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'kills_speedster', title: 'Lampo Letale', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Speedster.`, getVal: (st) => (st.killsByChar && st.killsByChar.speedster) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'kills_tank', title: 'Distruttore Corazzato', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Tank.`, getVal: (st) => (st.killsByChar && st.killsByChar.tank) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] },
  { id: 'kills_kat', title: 'Artiglio Letale', getDesc: (s) => `Elimina ${s.target} nemici usando Herobot Kat.`, getVal: (st) => (st.killsByChar && st.killsByChar.kat) || 0, steps: [{ target: 5, rewardCoins: 120 }, { target: 25, rewardCoins: 320 }, { target: 50, rewardCoins: 600 }, { target: 75, rewardCoins: 900 }, { target: 100, rewardCoins: 1300 }] }
];

const DIFFICULTIES = {
  easy: { label: 'FACILE', reward: 30, hpMult: 0.75, dmgMult: 0.7, speedMult: 0.85, fireDelay: 1.45, aimJitter: 0.24 },
  normal: { label: 'NORMALE', reward: 50, hpMult: 0.95, dmgMult: 0.85, speedMult: 0.95, fireDelay: 1.15, aimJitter: 0.14 },
  hard: { label: 'DIFFICILE', reward: 80, hpMult: 1.15, dmgMult: 1.0, speedMult: 1.05, fireDelay: 0.95, aimJitter: 0.06 }
};

const DEFAULT_KEYBINDS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', leftArm: 'KeyJ', rightArm: 'KeyK', stolenArm: 'KeyU', legs: 'Space', core: 'KeyL', override: 'KeyI' };
const ACTION_LABELS = [
  { key: 'up', label: 'Muovi Su', icon: '⬆️' },
  { key: 'down', label: 'Muovi Giù', icon: '⬇️' },
  { key: 'left', label: 'Muovi Sinistra', icon: '⬅️' },
  { key: 'right', label: 'Muovi Destra', icon: '➡️' },
  { key: 'leftArm', label: 'Spara Braccio SX', icon: '🔫' },
  { key: 'rightArm', label: 'Spara Braccio DX', icon: '🔫' },
  { key: 'legs', label: 'Attiva Gambe', icon: '👟' },
  { key: 'core', label: 'Attiva Nucleo', icon: '🛡️' },
  { key: 'override', label: 'Chip Override', icon: '⚡' },
  { key: 'stolenArm', label: 'MOD Rubata (Grand Theft)', icon: '🎭' }
];

const DEFAULT_MOBILE_LAYOUT = {
  joystick: { x: 22, y: 86, scale: 1.0, opacity: 0.9 },
  core: { x: 84, y: 86, scale: 0.92, opacity: 0.9 },
  legs: { x: 63, y: 86, scale: 0.92, opacity: 0.9 },
  leftArm: { x: 69, y: 77, scale: 0.96, opacity: 0.9 },
  rightArm: { x: 84, y: 73.5, scale: 0.96, opacity: 0.9 },
  override: { x: 84, y: 61, scale: 0.96, opacity: 0.9 },
  stolenArm: { x: 69, y: 61, scale: 0.96, opacity: 0.9 }
};

const MOBILE_CONTROL_META = {
  joystick: { label: '🕹️ JOYSTICK', short: 'JOY', bg: '#0284c7', grad: 'radial-gradient(circle at 32% 28%, #7dd3fc, #0284c7)' },
  leftArm:  { label: '🔫 BRACCIO SX', short: 'BR. SX', bg: '#0ea5e9', grad: 'linear-gradient(180deg, #38bdf8 0%, #0284c7 62%, #0369a1 100%)' },
  rightArm: { label: '🔫 BRACCIO DX', short: 'BR. DX', bg: '#3b82f6', grad: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 62%, #1d4ed8 100%)' },
  legs:     { label: '👟 GAMBE', short: 'GAMBE', bg: '#10b981', grad: 'linear-gradient(180deg, #34d399 0%, #059669 62%, #047857 100%)' },
  core:     { label: '🛡️ NUCLEO', short: 'NUCLEO', bg: '#8b5cf6', grad: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 62%, #5b21b6 100%)' },
  override: { label: '⚡ OVERRIDE', short: 'SUPER', bg: '#eab308', grad: 'linear-gradient(180deg, #fde047 0%, #f59e0b 60%, #b45309 100%)' },
  stolenArm:{ label: '🎭 MOD RUBATA', short: 'RUBATA', bg: '#ec4899', grad: 'linear-gradient(180deg, #f472b6 0%, #db2777 62%, #9d174d 100%)' }
};

const JOYSTICK_RING_SVG = `<svg class="joystick-ring-svg" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="38" fill="none" stroke="rgba(125,211,252,0.28)" stroke-width="1.8" stroke-dasharray="6 5"/><path d="M56 10 L61 18 L51 18 Z" fill="rgba(186,230,253,0.68)"/><path d="M56 102 L61 94 L51 94 Z" fill="rgba(186,230,253,0.68)"/><path d="M10 56 L18 51 L18 61 Z" fill="rgba(186,230,253,0.68)"/><path d="M102 56 L94 51 L94 61 Z" fill="rgba(186,230,253,0.68)"/></svg>`;

function getModCtrlName(ctrlId, itemId) {
  const item = itemId && ITEMS[itemId];
  if (item && item.name) return item.name.toUpperCase();
  const meta = MOBILE_CONTROL_META[ctrlId];
  return (meta && meta.short) ? meta.short : '';
}

function getMobileLabelFontSize(text, compact = false) {
  const s = String(text || '').trim().toUpperCase();
  const total = s.length;
  if (total <= 5) return compact ? 8.2 : 9.5;
  if (total <= 8) return compact ? 7.4 : 8.4;
  const words = s.replace(/-/g, ' ').split(/\s+/).filter(Boolean);
  const longest = words.reduce((m, w) => Math.max(m, w.length), total);
  if (words.length <= 1) {
    return compact ? 6.6 : 7.5;
  }
  if (total <= 11) return compact ? 6.6 : 7.6;
  if (total <= 13) return compact ? (longest <= 7 ? 6.2 : 5.8) : (longest <= 7 ? 7.2 : 6.7);
  if (total <= 16) return compact ? 5.7 : 6.5;
  return compact ? 5.3 : 5.9;
}

function buildMobileCtrlMarkup(ctrlId, itemId, isSelected = false, isBattle = false, opts = null) {
  const meta = MOBILE_CONTROL_META[ctrlId] || MOBILE_CONTROL_META.joystick;
  const selRing = isSelected ? 'ring-4 ring-yellow-300' : '';
  if (ctrlId === 'joystick') {
    return `<div class="joystick-base ${selRing}">${JOYSTICK_RING_SVG}<div class="joystick-knob"${isBattle ? ' id="battleJoyKnob"' : ''}></div></div>`;
  }
  const fallbackIcons = { leftArm: '🔫', rightArm: '🔫', stolenArm: '🎭', legs: '👟', core: '🛡️', override: '⚡' };
  const iconHtml = (itemId && ITEMS[itemId]?.icon) || fallbackIcons[ctrlId] || '⚡';
  const modName = getModCtrlName(ctrlId, itemId);
  const idAttr = isBattle ? ` id="mbtn-${ctrlId}"` : '';
  const iconIdAttr = isBattle ? ` id="micon-${ctrlId}"` : '';
  const nameIdAttr = isBattle ? ` id="mname-${ctrlId}"` : '';
  const cdHtml = isBattle ? `<div id="mcd-${ctrlId}" class="mobile-btn-cd" style="height:${ctrlId === 'override' ? '100%' : '0%'}"></div>` : '';
  const lblIdAttr = isBattle ? ` id="mlbl-${ctrlId}"` : '';
  const stolenCls = ctrlId === 'stolenArm' ? ' stolen-slot' : '';

  const showDualNameAndStat = isBattle && (ctrlId === 'leftArm' || ctrlId === 'rightArm' || ctrlId === 'stolenArm' || ctrlId === 'override');
  if (showDualNameAndStat) {
    let statusTxt = '0%';
    if (ctrlId === 'leftArm' || ctrlId === 'rightArm' || ctrlId === 'stolenArm') {
      if (opts && opts.infiniteAmmo) {
        statusTxt = '∞';
      } else {
        const mag = (itemId && ITEMS[itemId]?.magSize) || ITEMS.blaster.magSize;
        statusTxt = `${mag}/${mag}`;
      }
    }
    const nameFs = getMobileLabelFontSize(modName, true);
    const nowrapCls = modName.length <= 8 ? ' whitespace-nowrap' : '';
    return `<div${idAttr} class="mobile-action-btn has-mod-name${stolenCls} ${selRing}" style="background:${meta.grad}">${cdHtml}<div${iconIdAttr} class="mobile-btn-icon">${iconHtml}</div><div${nameIdAttr} class="mobile-btn-modname${nowrapCls}" style="font-size:${nameFs}px">${modName}</div><div${lblIdAttr} class="mobile-btn-label">${statusTxt}</div></div>`;
  }

  const lblFs = getMobileLabelFontSize(modName, false);
  const nowrapCls = modName.length <= 8 ? ' whitespace-nowrap' : '';
  return `<div${idAttr} class="mobile-action-btn ${selRing}" style="background:${meta.grad}">${cdHtml}<div class="mobile-btn-icon">${iconHtml}</div><div${lblIdAttr} class="mobile-btn-label mobile-btn-label-mod${nowrapCls}" style="font-size:${lblFs}px">${modName}</div></div>`;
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
// MAPPE ARENA (STADIO HEROBOT + FABBRICA HEROBOT)
// =========================================================================
const ARENA_MAPS = {
  stadium: {
    id: 'stadium',
    name: 'Stadio Herobot',
    shortName: 'STADIO',
    icon: '🏟️',
    theme: 'stadium',
    desc: 'Arena classica dello Stadio',
    w: 960,
    h: 1600,
    walls: [
      { x: 110, y: 280, w: 150, h: 46 }, { x: 700, y: 280, w: 150, h: 46 },
      { x: 110, y: 1274, w: 150, h: 46 }, { x: 700, y: 1274, w: 150, h: 46 },
      { x: 380, y: 470, w: 200, h: 48 }, { x: 380, y: 1082, w: 200, h: 48 },
      { x: 160, y: 740, w: 90, h: 120 }, { x: 710, y: 740, w: 90, h: 120 },
      { x: 430, y: 760, w: 100, h: 80 }
    ],
    bushes: [
      { x: 80, y: 406, w: 84, h: 126 }, { x: 796, y: 406, w: 84, h: 126 },
      { x: 80, y: 1068, w: 84, h: 126 }, { x: 796, y: 1068, w: 84, h: 126 },
      { x: 284, y: 636, w: 84, h: 84 }, { x: 592, y: 636, w: 84, h: 84 },
      { x: 284, y: 880, w: 84, h: 84 }, { x: 592, y: 880, w: 84, h: 84 }
    ],
    hazards: [],
    destructibles: [],
    spawns: {
      blue1v1: [{ x: 480, y: 1455 }],
      red1v1: [{ x: 480, y: 155 }],
      blue3v3: [{ x: 480, y: 1455 }, { x: 260, y: 1425 }, { x: 700, y: 1425 }],
      red3v3: [{ x: 260, y: 165 }, { x: 480, y: 165 }, { x: 700, y: 165 }]
    },
    ctfBases: {
      blue: { x: 480, y: 1516 },
      red: { x: 480, y: 84 }
    }
  },
  fabbrica: {
    id: 'fabbrica',
    name: 'Fabbrica Herobot',
    shortName: 'FABBRICA',
    icon: '🏭',
    theme: 'factory_night',
    desc: 'Fabbrica notturna • Acido & Casse di legno',
    w: 1200,
    h: 1200,
    walls: [{"x": 150, "y": 100, "w": 50, "h": 50}, {"x": 200, "y": 100, "w": 50, "h": 50}, {"x": 450, "y": 100, "w": 50, "h": 50}, {"x": 500, "y": 100, "w": 50, "h": 50}, {"x": 550, "y": 100, "w": 50, "h": 50}, {"x": 600, "y": 100, "w": 50, "h": 50}, {"x": 650, "y": 100, "w": 50, "h": 50}, {"x": 700, "y": 100, "w": 50, "h": 50}, {"x": 200, "y": 150, "w": 50, "h": 50}, {"x": 250, "y": 150, "w": 50, "h": 50}, {"x": 850, "y": 150, "w": 50, "h": 50}, {"x": 250, "y": 200, "w": 50, "h": 50}, {"x": 850, "y": 200, "w": 50, "h": 50}, {"x": 250, "y": 250, "w": 50, "h": 50}, {"x": 850, "y": 250, "w": 50, "h": 50}, {"x": 900, "y": 250, "w": 50, "h": 50}, {"x": 950, "y": 250, "w": 50, "h": 50}, {"x": 1000, "y": 250, "w": 50, "h": 50}, {"x": 1000, "y": 300, "w": 50, "h": 50}, {"x": 100, "y": 350, "w": 50, "h": 50}, {"x": 100, "y": 400, "w": 50, "h": 50}, {"x": 700, "y": 400, "w": 50, "h": 50}, {"x": 750, "y": 400, "w": 50, "h": 50}, {"x": 800, "y": 400, "w": 50, "h": 50}, {"x": 850, "y": 400, "w": 50, "h": 50}, {"x": 100, "y": 450, "w": 50, "h": 50}, {"x": 300, "y": 450, "w": 50, "h": 50}, {"x": 350, "y": 450, "w": 50, "h": 50}, {"x": 750, "y": 450, "w": 50, "h": 50}, {"x": 100, "y": 500, "w": 50, "h": 50}, {"x": 350, "y": 500, "w": 50, "h": 50}, {"x": 750, "y": 500, "w": 50, "h": 50}, {"x": 1000, "y": 500, "w": 50, "h": 50}, {"x": 1050, "y": 500, "w": 50, "h": 50}, {"x": 100, "y": 550, "w": 50, "h": 50}, {"x": 1050, "y": 550, "w": 50, "h": 50}, {"x": 100, "y": 600, "w": 50, "h": 50}, {"x": 1050, "y": 600, "w": 50, "h": 50}, {"x": 100, "y": 650, "w": 50, "h": 50}, {"x": 150, "y": 650, "w": 50, "h": 50}, {"x": 400, "y": 650, "w": 50, "h": 50}, {"x": 800, "y": 650, "w": 50, "h": 50}, {"x": 1050, "y": 650, "w": 50, "h": 50}, {"x": 400, "y": 700, "w": 50, "h": 50}, {"x": 800, "y": 700, "w": 50, "h": 50}, {"x": 850, "y": 700, "w": 50, "h": 50}, {"x": 1050, "y": 700, "w": 50, "h": 50}, {"x": 300, "y": 750, "w": 50, "h": 50}, {"x": 350, "y": 750, "w": 50, "h": 50}, {"x": 400, "y": 750, "w": 50, "h": 50}, {"x": 450, "y": 750, "w": 50, "h": 50}, {"x": 1050, "y": 750, "w": 50, "h": 50}, {"x": 1050, "y": 800, "w": 50, "h": 50}, {"x": 150, "y": 850, "w": 50, "h": 50}, {"x": 150, "y": 900, "w": 50, "h": 50}, {"x": 200, "y": 900, "w": 50, "h": 50}, {"x": 250, "y": 900, "w": 50, "h": 50}, {"x": 300, "y": 900, "w": 50, "h": 50}, {"x": 900, "y": 900, "w": 50, "h": 50}, {"x": 300, "y": 950, "w": 50, "h": 50}, {"x": 900, "y": 950, "w": 50, "h": 50}, {"x": 300, "y": 1000, "w": 50, "h": 50}, {"x": 900, "y": 1000, "w": 50, "h": 50}, {"x": 950, "y": 1000, "w": 50, "h": 50}, {"x": 450, "y": 1050, "w": 50, "h": 50}, {"x": 500, "y": 1050, "w": 50, "h": 50}, {"x": 550, "y": 1050, "w": 50, "h": 50}, {"x": 600, "y": 1050, "w": 50, "h": 50}, {"x": 650, "y": 1050, "w": 50, "h": 50}, {"x": 700, "y": 1050, "w": 50, "h": 50}, {"x": 950, "y": 1050, "w": 50, "h": 50}, {"x": 1000, "y": 1050, "w": 50, "h": 50}],
    bushes: [{"x": 150, "y": 150, "w": 50, "h": 50}, {"x": 900, "y": 150, "w": 50, "h": 50}, {"x": 150, "y": 200, "w": 100, "h": 50}, {"x": 900, "y": 200, "w": 150, "h": 50}, {"x": 600, "y": 250, "w": 100, "h": 50}, {"x": 500, "y": 300, "w": 200, "h": 50}, {"x": 800, "y": 450, "w": 100, "h": 50}, {"x": 800, "y": 500, "w": 50, "h": 50}, {"x": 1100, "y": 500, "w": 100, "h": 50}, {"x": 0, "y": 550, "w": 100, "h": 50}, {"x": 1100, "y": 550, "w": 100, "h": 50}, {"x": 0, "y": 600, "w": 100, "h": 50}, {"x": 1100, "y": 600, "w": 100, "h": 50}, {"x": 0, "y": 650, "w": 100, "h": 50}, {"x": 350, "y": 650, "w": 50, "h": 50}, {"x": 300, "y": 700, "w": 100, "h": 50}, {"x": 500, "y": 850, "w": 200, "h": 50}, {"x": 500, "y": 900, "w": 100, "h": 50}, {"x": 150, "y": 950, "w": 150, "h": 50}, {"x": 950, "y": 950, "w": 100, "h": 50}, {"x": 250, "y": 1000, "w": 50, "h": 50}, {"x": 1000, "y": 1000, "w": 50, "h": 50}],
    hazards: [{"x": 500, "y": 500, "w": 200, "h": 200}],
    destructibles: [{"id": "crate_U2", "x": 1000, "y": 50, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_V2", "x": 1050, "y": 50, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_C3", "x": 100, "y": 100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_H3", "x": 350, "y": 100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_I3", "x": 400, "y": 100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_U3", "x": 1000, "y": 100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_V3", "x": 1050, "y": 100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_J6", "x": 450, "y": 250, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_K6", "x": 500, "y": 250, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_L6", "x": 550, "y": 250, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_J10", "x": 450, "y": 450, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_K10", "x": 500, "y": 450, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_L10", "x": 550, "y": 450, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_M10", "x": 600, "y": 450, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_A11", "x": 0, "y": 500, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_B11", "x": 50, "y": 500, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_W14", "x": 1100, "y": 650, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_X14", "x": 1150, "y": 650, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_L15", "x": 550, "y": 700, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_M15", "x": 600, "y": 700, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_N15", "x": 650, "y": 700, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_O15", "x": 700, "y": 700, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_M19", "x": 600, "y": 900, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_N19", "x": 650, "y": 900, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_O19", "x": 700, "y": 900, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_C22", "x": 100, "y": 1050, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_D22", "x": 150, "y": 1050, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_P22", "x": 750, "y": 1050, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_Q22", "x": 800, "y": 1050, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_V22", "x": 1050, "y": 1050, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_C23", "x": 100, "y": 1100, "w": 50, "h": 50, "maxHp": 260}, {"id": "crate_D23", "x": 150, "y": 1100, "w": 50, "h": 50, "maxHp": 260}],
    spawns: {
      blue1v1: [{ x: 600, y: 1150 }],
      red1v1: [{ x: 600, y: 50 }],
      blue3v3: [{ x: 600, y: 1150 }, { x: 450, y: 1150 }, { x: 750, y: 1150 }],
      red3v3: [{ x: 450, y: 50 }, { x: 600, y: 50 }, { x: 750, y: 50 }]
    },
    ctfBases: {
      blue: { x: 600, y: 1150 },
      red: { x: 600, y: 50 }
    }
  }
};

let selectedMapId = 'stadium';
let ARENA_W = ARENA_MAPS.stadium.w;
let ARENA_H = ARENA_MAPS.stadium.h;
let ARENA_WALLS = ARENA_MAPS.stadium.walls;
let ARENA_BUSHES = ARENA_MAPS.stadium.bushes;
let ARENA_HAZARDS = [];
let ARENA_DESTRUCTIBLES = [];

function getActiveArenaMap() {
  return ARENA_MAPS[selectedMapId] || ARENA_MAPS.stadium;
}

function applyActiveArenaMap(mapId) {
  const m = ARENA_MAPS[mapId] || ARENA_MAPS.stadium;
  selectedMapId = m.id;
  ARENA_W = m.w;
  ARENA_H = m.h;
  ARENA_WALLS = m.walls;
  ARENA_BUSHES = m.bushes;
  ARENA_HAZARDS = m.hazards || [];
  ARENA_DESTRUCTIBLES = (m.destructibles || []).map(d => ({
    ...d,
    hp: d.maxHp || 260,
    destroyed: false,
    hitTimer: 0
  }));
  return m;
}
