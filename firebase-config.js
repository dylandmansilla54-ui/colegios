// firebase-config.js — Firebase Auth + Firestore con fallback a localStorage para AulaClara
(function () {
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDhFcOiokpm4nKm8RwLSxw9G8PUyt685Ng',
    authDomain: 'aulaclara-demo.firebaseapp.com',
    projectId: 'aulaclara-demo',
    storageBucket: 'aulaclara-demo.firebasestorage.app',
    messagingSenderId: '3437925547',
    appId: '1:3437925547:web:fccc4eced8c1f21b5093ee'
  };

  const PANEL_STORAGE_KEY = 'aulaclara_panel_v1';
  const READS_STORAGE_KEY = 'aulaclara_family_reads_v1';

  const hasConfig =
    Boolean(FIREBASE_CONFIG.apiKey) &&
    !FIREBASE_CONFIG.apiKey.includes('TU_API_KEY') &&
    Boolean(FIREBASE_CONFIG.projectId) &&
    !FIREBASE_CONFIG.projectId.includes('TU-PROYECTO');

  let app = null;
  let auth = null;
  let db = null;

  if (hasConfig && window.firebase) {
    app = window.firebase.apps.length
      ? window.firebase.app()
      : window.firebase.initializeApp(FIREBASE_CONFIG);
    auth = window.firebase.auth();
    db = window.firebase.firestore();
  }

  function cloneFallback(fallbackData) {
    return JSON.parse(JSON.stringify(fallbackData));
  }

  function readLocalPanel(fallbackData) {
    try {
      const raw = localStorage.getItem(PANEL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : cloneFallback(fallbackData);
    } catch {
      return cloneFallback(fallbackData);
    }
  }

  function writeLocalPanel(data) {
    try {
      localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }

  function readLocalReads() {
    try {
      return JSON.parse(localStorage.getItem(READS_STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function writeLocalReads(reads) {
    try {
      localStorage.setItem(READS_STORAGE_KEY, JSON.stringify(reads));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }

  function waitForAuthUser() {
    if (!auth) return Promise.resolve(null);
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    return new Promise((resolve) => {
      const unsub = auth.onAuthStateChanged((user) => {
        unsub();
        resolve(user || null);
      });
    });
  }

  async function signInWithEmail(email, password) {
    if (!auth) {
      return { error: new Error('Configurá FIREBASE_CONFIG en firebase-config.js para usar cuenta real.') };
    }
    try {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      let profile = null;
      if (db && cred.user) {
        const snap = await db.collection('usuarios').doc(cred.user.uid).get();
        if (snap.exists) profile = snap.data();
      }
      return { user: cred.user, profile, error: null };
    } catch (error) {
      return { user: null, profile: null, error };
    }
  }

  async function signOut() {
    if (!auth) return;
    try {
      await auth.signOut();
    } catch {
      // Ignorar error de red al salir
    }
  }

  async function getActiveSession() {
    const user = await waitForAuthUser();
    if (!user || !db) return { user: null, profile: null };

    try {
      const snap = await db.collection('usuarios').doc(user.uid).get();
      return {
        user,
        profile: snap.exists ? snap.data() : null
      };
    } catch {
      return { user, profile: null };
    }
  }

  async function loadPanelState(fallbackData) {
    const localState = readLocalPanel(fallbackData);
    const { user } = await getActiveSession();
    if (!db || !user) {
      return { state: localState, source: 'local' };
    }

    try {
      const snap = await db.collection('cursos').get();
      if (snap.empty) {
        return { state: localState, source: 'local' };
      }

      const nextState = {};
      snap.forEach((docSnap) => {
        const data = docSnap.data() || {};
        nextState[docSnap.id] = {
          name: data.name || docSnap.id,
          students: Array.isArray(data.students) ? data.students : [],
          notices: Array.isArray(data.notices) ? data.notices : []
        };
      });

      writeLocalPanel(nextState);
      return { state: nextState, source: 'firebase' };
    } catch {
      return { state: localState, source: 'local' };
    }
  }

  async function saveCourseState(courseCode, courseData, fullState) {
    if (fullState) writeLocalPanel(fullState);
    const { user } = await getActiveSession();
    if (!db || !user || !courseCode || !courseData) {
      return { persisted: 'local' };
    }

    try {
      await db.collection('cursos').doc(courseCode).set(
        {
          name: courseData.name,
          students: courseData.students || [],
          notices: courseData.notices || [],
          updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: user.uid
        },
        { merge: true }
      );
      return { persisted: 'firebase' };
    } catch (error) {
      return { persisted: 'local', error };
    }
  }

  async function confirmFamilyRead({ courseCode, noticeKey, localKey }) {
    const localReads = readLocalReads();
    localReads[localKey] = Date.now();
    writeLocalReads(localReads);

    const { user } = await getActiveSession();
    if (!db || !user) {
      return { persisted: 'local' };
    }

    try {
      await db
        .collection('lecturas_familias')
        .doc(`${user.uid}_${courseCode || 'default'}`)
        .set(
          {
            uid: user.uid,
            reads: { [noticeKey]: Date.now() },
            updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      return { persisted: 'firebase' };
    } catch (error) {
      return { persisted: 'local', error };
    }
  }

  window.AulaClaraFB = {
    auth,
    db,
    signInWithEmail,
    signOut,
    getActiveSession,
    loadPanelState,
    saveCourseState,
    confirmFamilyRead,
    readLocalReads
  };
})();