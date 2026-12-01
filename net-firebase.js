// Capa de red sobre Firebase Realtime Database (inicio de sesión anónimo).
// Todo el juego habla con esta interfaz, así que se puede probar con una base de datos falsa.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, set, update, remove, get, onValue, runTransaction, onDisconnect } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig, configured } from "./firebase-config.js";

export default async function createNet() {
  if (!configured) throw new Error("NOT_CONFIGURED");
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getDatabase(app);
  let uid = null;
  const ready = new Promise((res) => { const off = onAuthStateChanged(auth, () => { off(); res(); }); });
  const r = (p) => ref(db, p);
  const arm = (path, action) => {
    const od = onDisconnect(r(path));
    (action === "remove" ? od.remove() : od.set(action)).catch(() => {});
    return () => od.cancel().catch(() => {});
  };
  return {
    get uid() { return uid; },
    // Sesión: si ya entró con Google se reutiliza; si no, se entra sin cuenta (anónimo).
    async init() {
      if (uid) return uid;
      await ready;
      if (auth.currentUser) { uid = auth.currentUser.uid; return uid; }
      const cred = await signInAnonymously(auth);
      uid = cred.user.uid;
      return uid;
    },
    async signInGoogle() {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      uid = cred.user.uid;
      return { name: cred.user.displayName || "", google: true };
    },
    async user() {
      await ready;
      const u = auth.currentUser;
      return u ? { name: u.displayName || "", google: !u.isAnonymous } : null;
    },
    async signOut() { uid = null; await signOut(auth); },
    async createRoom(code, name, reyes) {
      await set(r(`rooms/${code}/hostUid`), uid);
      await set(r(`rooms/${code}/lobby`), { state: "lobby", t: Date.now(), reyes: reyes === 4 ? 4 : 8, seats: { 0: { uid, name, by: uid } } });
    },
    watchLobby(code, cb) { return onValue(r(`rooms/${code}/lobby`), (s) => cb(s.val())); },
    async getLobby(code) { return (await get(r(`rooms/${code}/lobby`))).val(); },
    async claimSeat(code, seat, info) {
      const res = await runTransaction(r(`rooms/${code}/lobby/seats/${seat}`), (cur) => (cur === null ? info : undefined));
      return res.committed;
    },
    freeSeat(code, seat) { return remove(r(`rooms/${code}/lobby/seats/${seat}`)); },
    setLobby(code, patch) { return update(r(`rooms/${code}/lobby`), patch); },
    setOpen(code, info) { return info ? set(r(`open/${code}`), info) : remove(r(`open/${code}`)); },
    watchOpen(cb) { return onValue(r("open"), (s) => cb(s.val() || {})); },
    async getOpen() { return (await get(r("open"))).val() || {}; },
    putView(code, seat, str) { return set(r(`rooms/${code}/views/${seat}`), str); },
    watchView(code, seat, cb) { return onValue(r(`rooms/${code}/views/${seat}`), (s) => cb(s.val())); },
    putAnswer(code, seat, obj) { return update(r(`rooms/${code}/answers/${seat}`), obj); },
    putSign(code, seat, obj) { return set(r(`rooms/${code}/answers/${seat}/sign`), obj); },
    watchAnswers(code, cb) { return onValue(r(`rooms/${code}/answers`), (s) => cb(s.val())); },
    async removeRoom(code) {
      try { await remove(r(`open/${code}`)); } catch (e) {}
      await remove(r(`rooms/${code}`));
    },
    onHostDisconnect(code) {
      const a = arm(`rooms/${code}/lobby/state`, "ended");
      const b = arm(`open/${code}`, "remove");
      return () => { a(); b(); };
    },
    onSeatDisconnect(code, seat) { return arm(`rooms/${code}/lobby/seats/${seat}`, "remove"); },
  };
}

