import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithCustomToken, GoogleAuthProvider, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const appId = typeof __app_id !== 'undefined' ? __app_id : 'herobot-arena';
let firebaseConfig = {
  apiKey: "AIzaSyCORvtSQqz1yeRe1lyywPnCG1INmHC387U",
  authDomain: "herobot-arena.firebaseapp.com",
  projectId: "herobot-arena",
  storageBucket: "herobot-arena.firebasestorage.app",
  messagingSenderId: "1056261142664",
  appId: "1:1056261142664:web:3f62025cabffdcdc89473d"
};
try {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    firebaseConfig = typeof __firebase_config === 'string' ? JSON.parse(__firebase_config) : __firebase_config;
  }
} catch (e) {}
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

const SESSION_KEY = 'herobot_saved_account_v1';
let db = null;
let auth = null;
let currentUser = null;
let activeAccount = null;
let saveTimeout = null;

function saveLocalSession(acc) {
  try {
    if (acc && acc.type === 'credentials') {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        type: 'credentials',
        username: acc.username,
        docId: acc.docId
      }));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (e) {}
}

function loadLocalSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.type === 'credentials' && parsed.docId) return parsed;
  } catch (e) {}
  return null;
}

async function hashPassword(text) {
  try {
    const data = new TextEncoder().encode('herobot_v1_' + text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    let h = 0;
    for (let i = 0; i < text.length; i++) {
      h = ((h << 5) - h) + text.charCodeAt(i);
      h |= 0;
    }
    return 'fb_' + Math.abs(h).toString(16);
  }
}

function normalizeUsername(u) {
  return u.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
}

window.CloudStorage = {
  async init(onDataLoaded) {
    if (!firebaseConfig) return;
    try {
      const app = initializeApp(firebaseConfig);
      db = getFirestore(app);
      auth = getAuth(app);

      if (initialAuthToken) {
        await signInWithCustomToken(auth, initialAuthToken);
      } else if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }

      currentUser = auth.currentUser;

      if (currentUser && !currentUser.isAnonymous && currentUser.email) {
        activeAccount = {
          type: 'google',
          username: currentUser.displayName || currentUser.email.split('@')[0],
          email: currentUser.email
        };
        const profileRef = doc(db, 'artifacts', appId, 'users', currentUser.uid, 'saveData', 'profile');
        const snap = await getDoc(profileRef);
        if (typeof onDataLoaded === 'function') onDataLoaded(snap.exists() ? snap.data() : null);
        return;
      }

      const savedSession = loadLocalSession();
      if (savedSession) {
        const accRef = doc(db, 'artifacts', appId, 'public', 'data', 'herobot_accounts', savedSession.docId);
        const snap = await getDoc(accRef);
        if (snap.exists()) {
          const docData = snap.data();
          activeAccount = {
            type: 'credentials',
            username: docData.username || savedSession.username,
            docId: savedSession.docId
          };
          if (typeof onDataLoaded === 'function') onDataLoaded(docData.saveData || null);
          return;
        } else {
          saveLocalSession(null);
        }
      }
    } catch (err) {
      console.error('Errore inizializzazione salvataggio online:', err);
    }
  },

  getAccountInfo() { return activeAccount; },

  async registerAccount(username, password, currentState) {
    const clean = normalizeUsername(username);
    if (clean.length < 3) return { ok: false, error: 'Il nome utente deve avere almeno 3 caratteri (lettere o numeri).' };
    if (password.length < 4) return { ok: false, error: 'La password deve avere almeno 4 caratteri.' };
    if (!db) return { ok: false, error: 'Servizio cloud non disponibile su questo host.' };
    try {
      const accRef = doc(db, 'artifacts', appId, 'public', 'data', 'herobot_accounts', clean);
      const snap = await getDoc(accRef);
      if (snap.exists()) return { ok: false, error: 'Questo nome utente è già registrato. Prova ad accedere!' };
      const passwordHash = await hashPassword(password);
      await setDoc(accRef, { username: username.trim(), passwordHash, saveData: currentState, updatedAt: Date.now() });
      activeAccount = { type: 'credentials', username: username.trim(), docId: clean };
      saveLocalSession(activeAccount);
      return { ok: true, account: activeAccount };
    } catch (err) {
      console.error('Errore registrazione:', err);
      return { ok: false, error: 'Impossibile completare la registrazione. Riprova.' };
    }
  },

  async loginAccount(username, password) {
    const clean = normalizeUsername(username);
    if (!clean || !password) return { ok: false, error: 'Inserisci nome utente e password.' };
    if (!db) return { ok: false, error: 'Servizio cloud non disponibile su questo host.' };
    try {
      const accRef = doc(db, 'artifacts', appId, 'public', 'data', 'herobot_accounts', clean);
      const snap = await getDoc(accRef);
      if (!snap.exists()) return { ok: false, error: 'Account non trovato. Controlla il nome utente o registrati!' };
      const docData = snap.data();
      const passwordHash = await hashPassword(password);
      if (docData.passwordHash !== passwordHash) return { ok: false, error: 'Password errata!' };
      activeAccount = { type: 'credentials', username: docData.username || username.trim(), docId: clean };
      saveLocalSession(activeAccount);
      return { ok: true, account: activeAccount, data: docData.saveData || null };
    } catch (err) {
      console.error('Errore login:', err);
      return { ok: false, error: 'Errore durante l\'accesso. Riprova.' };
    }
  },

  async loginWithGoogle() {
    if (!auth || !db) return { ok: false, error: 'Servizio Google non disponibile su questo host.' };
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      currentUser = result.user;
      saveLocalSession(null);
      activeAccount = {
        type: 'google',
        username: currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Utente Google'),
        email: currentUser.email || ''
      };
      const profileRef = doc(db, 'artifacts', appId, 'users', currentUser.uid, 'saveData', 'profile');
      const snap = await getDoc(profileRef);
      return { ok: true, account: activeAccount, data: snap.exists() ? snap.data() : null };
    } catch (err) {
      console.error('Errore login Google:', err);
      if (err.code === 'auth/popup-closed-by-user') return { ok: false, error: 'Finestra Google chiusa prima di completare l\'accesso.' };
      if (err.code === 'auth/unauthorized-domain') return { ok: false, error: 'Dominio non autorizzato su Firebase: verifica Authorized domains.' };
      return { ok: false, error: 'Errore login Google (' + (err.code || 'sconosciuto') + '). Riprova o usa Nome Utente e Password!' };
    }
  },

  async logoutAccount() {
    const wasGoogle = activeAccount && activeAccount.type === 'google';
    activeAccount = null;
    saveLocalSession(null);
    if (wasGoogle && auth) {
      try { await signOut(auth); currentUser = null; } catch (err) { console.error('Errore logout Google:', err); }
    }
  },

  save(data) {
    if (!db) return;
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(async () => {
      if (!db) return;
      try {
        if (activeAccount && activeAccount.type === 'credentials') {
          const accRef = doc(db, 'artifacts', appId, 'public', 'data', 'herobot_accounts', activeAccount.docId);
          await setDoc(accRef, { saveData: data, updatedAt: Date.now() }, { merge: true });
        } else if (currentUser) {
          const profileRef = doc(db, 'artifacts', appId, 'users', currentUser.uid, 'saveData', 'profile');
          await setDoc(profileRef, { ...data, updatedAt: Date.now() }, { merge: true });
        }
      } catch (err) {
        console.error('Errore salvataggio online:', err);
      }
    }, 250);
  }
};

if (typeof window.onCloudStorageReady === 'function') window.onCloudStorageReady();
