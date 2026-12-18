// Camada de dados: Firebase de verdade, ou modo demonstração (localStorage)
import { CONFIG } from './config.js';

export const DEMO = !CONFIG.firebase.apiKey;

/* login por nome de usuário: "douglas" ⇄ "douglas@sonata.invalid" */
const LOGIN_DOMAIN = CONFIG.loginDomain || 'sonata.invalid';
export const cleanUser = u => String(u || '').trim().toLowerCase().replace(/\s+/g, '');
export const loginEmail = u => { const c = cleanUser(u); return c.includes('@') ? c : `${c}@${LOGIN_DOMAIN}`; };
export const userName = e => String(e || '').toLowerCase().replace('@' + LOGIN_DOMAIN, '');
export const validUser = u => /^[a-z0-9][a-z0-9._-]{1,29}$/.test(cleanUser(u));
CONFIG.adminEmail = CONFIG.ownerUser ? loginEmail(CONFIG.ownerUser) : (CONFIG.adminEmail || '');
const FBV = '10.12.2';
let fb = null;

async function loadFb() {
  if (fb) return fb;
  const [app, fs, au] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-firestore.js`),
    import(`https://www.gstatic.com/firebasejs/${FBV}/firebase-auth.js`)
  ]);
  const a = app.initializeApp(CONFIG.firebase);
  fb = { app, fs, au, db: fs.getFirestore(a), auth: au.getAuth(a) };
  return fb;
}

/* ───────────── modo demonstração ───────────── */
const DK = 'sonata_demo_v4';
const listeners = new Set();
let bc = null;
try { bc = new BroadcastChannel('sonata_demo'); bc.onmessage = () => fire(); } catch {}
try { addEventListener('storage', e => { if (e.key === DK) fire(); }); } catch {}
let mem = null;
function load() {
  try { const s = JSON.parse(localStorage.getItem(DK)); if (s) return s; } catch {}
  return mem || (mem = { c: {}, m: {}, e: {}, f: {}, t: {} });
}
function save(s) {
  mem = s;
  try { localStorage.setItem(DK, JSON.stringify(s)); } catch {}
  try { bc && bc.postMessage(1); } catch {}
  fire();
}
function fire() { listeners.forEach(f => f()); }
function watch(fn) { const run = () => fn(load()); listeners.add(run); run(); return () => listeners.delete(run); }
export const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export function seedDemo() {
  const s = load();
  if (s.seeded) return;
  s.seeded = true;
  const now = Date.now(), H = 3600e3, D = 24 * H;
  const iso = d => { const x = new Date(now + d * D); return x.toISOString().slice(0, 10); };
  s.c.demo1 = { id: 'demo1', name: 'Emily Carter', contact: 'emily.carter@example.com', lang: 'en', navLang: 'en',
    createdAt: now - 3 * H, updatedAt: now - 20 * 60e3, lastText: 'Seria uma cerimônia ao ar livre às 16h. Vocês tocam "Canon in D"?', lastFrom: 'visitor', unreadAdmin: true };
  s.m.demo1 = [
    { id: 'a', from: 'visitor', text: "Hi! I'd like a quote for a wedding.", lang: 'en', textPt: 'Oi! Gostaria de um orçamento para um casamento.', createdAt: now - 3 * H },
    { id: 'b', from: 'admin', text: 'Olá, Emily! Que alegria. Qual é a data e o local do casamento?', textVisitor: "Hi, Emily! How wonderful. What's the date and venue of the wedding?", visLang: 'en', createdAt: now - 2.5 * H },
    { id: 'c', from: 'visitor', text: 'It’s on March 14 at the Bella Collina in Montverde.', lang: 'en', textPt: 'É no dia 14 de março no Bella Collina, em Montverde.', createdAt: now - 25 * 60e3 },
    { id: 'd', from: 'visitor', text: 'It would be an outdoor ceremony at 4pm. Do you play "Canon in D"?', lang: 'en', textPt: 'Seria uma cerimônia ao ar livre às 16h. Vocês tocam "Canon in D"?', createdAt: now - 20 * 60e3 }
  ];
  s.c.demo2 = { id: 'demo2', name: 'Lucía Fernández', contact: '+1 407 555 0188', lang: 'es', navLang: 'es',
    createdAt: now - 2 * D, updatedAt: now - 30 * H, lastText: 'Perfeito! Te mando o contrato hoje.', lastFrom: 'admin', unreadAdmin: false };
  s.m.demo2 = [
    { id: 'a', from: 'visitor', text: 'Hola, ¿tocan en quinceañeras? Es el 20 de diciembre.', lang: 'es', textPt: 'Olá, vocês tocam em festas de 15 anos? É no dia 20 de dezembro.', createdAt: now - 2 * D },
    { id: 'b', from: 'admin', text: 'Perfeito! Te mando o contrato hoje.', textVisitor: '¡Perfecto! Te envío el contrato hoy.', visLang: 'es', createdAt: now - 30 * H }
  ];
  s.f = s.f || {}; s.t = s.t || {};
  const ev = (id, d, o) => { const { pub, fin } = splitEvent({ id, date: iso(d), ...o }); s.e[id] = pub; s.f[id] = fin; };
  s.t['ana@sonata.invalid'] = { email: 'ana@sonata.invalid', name: 'Ana (assistente)', role: 'viewer', active: true, createdAt: now };
  ev('e1', 2, { type: 'Casamento', title: 'Casamento Johnson & Reed', client: 'Sarah Johnson', start: '16:30', end: '18:00', location: 'Alfond Inn, Winter Park', fee: 950, payments: [{ label: 'Sinal', amount: 300, paid: true, date: iso(-21) }], status: 'confirmado', notes: 'Entrada da noiva: A Thousand Years. Cerimônia + coquetel.' });
  ev('e2', 15, { type: 'Aniversário', title: 'Quinceañera Lucía', client: 'Lucía Fernández', start: '19:00', end: '21:00', location: 'Orlando, FL', fee: 600, payments: [{ label: 'Sinal', amount: 200, paid: false, date: '' }], status: 'consulta', conversationId: 'demo2' });
  ev('e3', 9, { type: 'Corporativo', title: 'Jantar de gala — Rotary', client: 'Rotary Club', start: '18:00', end: '20:30', location: 'Ritz-Carlton Grande Lakes', fee: 1200, payments: [{ label: 'Sinal', amount: 400, paid: true, date: iso(-40) }, { label: 'Parcela 2', amount: 400, paid: true, date: iso(-10) }, { label: 'Parcela 3', amount: 400, paid: false, date: '' }], status: 'confirmado' });
  ev('e4', -6, { type: 'Casamento', title: 'Casamento Ana & Bruno', client: 'Ana Ribeiro', start: '15:00', end: '16:00', location: 'Celebration, FL', fee: 800, payments: [{ label: 'Sinal', amount: 300, paid: true, date: iso(-50) }, { label: 'Restante', amount: 500, paid: true, date: iso(-6) }], status: 'concluido' });
  save(s);
}

/* ───────────── celular = conta temporária do cliente ─────────────
   O número vira uma chave só de dígitos (com código do país).
   10 dígitos sem "+" = número dos EUA, então ganha o "1" na frente. */
export function phoneKey(p, cc = '1') {
  const raw = String(p || '').trim();
  let d = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return d.length >= 10 && d.length <= 15 ? d : '';
  if (d.startsWith('00')) d = d.slice(2);
  else {
    cc = String(cc || '1').replace(/\D/g, '') || '1';
    // já veio com o código do país (ex.: 5511912345678)? senão, tira o 0 de longa distância e põe o código
    if (!(d.startsWith(cc) && d.length >= cc.length + 10)) d = cc + d.replace(/^0+/, '');
  }
  return d.length >= 10 && d.length <= 15 ? d : '';
}

/* ───────────── visitante ───────────── */
export async function visitorSignIn() {
  if (DEMO) {
    let u; try { u = localStorage.getItem('sonata_demo_uid'); } catch {}
    if (!u) { u = 'v_' + newId(); try { localStorage.setItem('sonata_demo_uid', u); } catch {} }
    return u;
  }
  const { auth, au } = await loadFb();
  return new Promise((res, rej) => {
    const off = au.onAuthStateChanged(auth, async u => {
      off();
      if (u) return res(u.uid);
      try { res((await au.signInAnonymously(auth)).user.uid); } catch (e) { rej(e); }
    });
  });
}

/* ───────────── conversas e mensagens ───────────── */
export async function watchConversation(cid, cb) {
  if (DEMO) return watch(s => cb(s.c[cid] || null));
  const { fs, db } = await loadFb();
  return fs.onSnapshot(fs.doc(db, 'conversations', cid), d => cb(d.exists() ? { id: d.id, ...d.data() } : null), e => console.warn(e));
}
export async function watchMessages(cid, cb) {
  if (DEMO) return watch(s => cb((s.m[cid] || []).slice().sort((a, b) => a.createdAt - b.createdAt)));
  const { fs, db } = await loadFb();
  const q = fs.query(fs.collection(db, 'conversations', cid, 'messages'), fs.orderBy('createdAt'));
  return fs.onSnapshot(q, qs => cb(qs.docs.map(d => ({ id: d.id, ...d.data() }))), e => console.warn(e));
}
export async function watchConversations(cb) {
  if (DEMO) return watch(s => cb(Object.values(s.c).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))));
  const { fs, db } = await loadFb();
  const q = fs.query(fs.collection(db, 'conversations'), fs.orderBy('updatedAt', 'desc'));
  return fs.onSnapshot(q, qs => cb(qs.docs.map(d => ({ id: d.id, ...d.data() }))), e => console.warn(e));
}
// Acessos ao site e ao chat a partir de um dia (AAAA-MM-DD). Só a equipe lê.
export async function loadVisits(fromDay) {
  if (DEMO) {
    let l = []; try { l = JSON.parse(localStorage.getItem('sonata_demo_visits') || '[]'); } catch {}
    // alguns acessos de exemplo para a prévia
    const ex = [], srcs = ['anuncio', 'anuncio', 'anuncio', 'facebook', 'instagram', 'direto', 'linktree'], ln = ['en', 'en', 'es', 'en', 'es', 'pt'];
    const ads = [['Casamento Orlando', 'video 1'], ['Casamento Orlando', 'carrossel'], ['Casamento Orlando', 'video 2']];
    for (let i = 0; i < 90; i++) {
      const d = new Date(); d.setDate(d.getDate() - (i % 9)); d.setHours([20, 21, 13, 19, 22, 10, 21][i % 7], (i * 7) % 60);
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const src = srcs[i % srcs.length], vid = 'd' + i, base = { page: 'chat', src, day, lang: ln[i % ln.length], vid, at: d.getTime(), ...(src === 'anuncio' ? { cmp: ads[i % 3][0], ad: ads[i % 3][1] } : {}) };
      ex.push({ ...base, stage: i % 11 === 0 ? 'bot' : 'open' });
      if (i % 11 && i % 3) ex.push({ ...base, stage: 'human' });
    }
    return [...ex, ...l].filter(v => v.day >= fromDay);
  }
  const { fs, db } = await loadFb();
  const qs = await fs.getDocs(fs.query(fs.collection(db, 'visits'), fs.where('day', '>=', fromDay)));
  return qs.docs.map(d => d.data());
}
export async function saveConversation(cid, fields) {
  if (DEMO) { const s = load(); s.c[cid] = { ...(s.c[cid] || {}), ...fields, id: cid }; return save(s); }
  const { fs, db } = await loadFb();
  return fs.setDoc(fs.doc(db, 'conversations', cid), fields, { merge: true });
}
export async function deleteConversation(cid) {
  if (DEMO) { const s = load(); delete s.c[cid]; delete s.m[cid]; return save(s); }
  const { fs, db } = await loadFb();
  for (const sub of ['messages', 'audio']) {
    const qs = await fs.getDocs(fs.collection(db, 'conversations', cid, sub)).catch(() => null);
    if (qs) await Promise.all(qs.docs.map(d => fs.deleteDoc(d.ref)));
  }
  return fs.deleteDoc(fs.doc(db, 'conversations', cid));
}
export async function addMessage(cid, msg) {
  if (DEMO) { const s = load(); const m = { id: newId(), ...msg }; s.m[cid] = [...(s.m[cid] || []), m]; save(s); return m.id; }
  const { fs, db } = await loadFb();
  return (await fs.addDoc(fs.collection(db, 'conversations', cid, 'messages'), msg)).id;
}
/* ───────────── mensagens de voz ─────────────
   O áudio fica no próprio Firestore, em pedaços de até 700 KB
   (conversations/{cid}/audio/{mid}_{n}), para caber no plano grátis. */
const PART = 700000;
export const audioParts = size => Math.max(1, Math.ceil(size / PART));
export async function saveAudio(cid, mid, blob) {
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const n = audioParts(u8.length);
  if (DEMO) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); try { localStorage.setItem('sonata_demo_audio_' + mid, btoa(s)); } catch {} return n; }
  const { fs, db } = await loadFb();
  for (let i = 0; i < n; i++) await fs.setDoc(fs.doc(db, 'conversations', cid, 'audio', `${mid}_${i}`), { mid, i, data: fs.Bytes.fromUint8Array(u8.subarray(i * PART, (i + 1) * PART)) });
  return n;
}
const audioCache = new Map();
export async function loadAudio(cid, mid, parts, mime) {
  if (audioCache.has(mid)) return audioCache.get(mid);
  let blob;
  if (DEMO) {
    const b = localStorage.getItem('sonata_demo_audio_' + mid); if (!b) throw new Error('sem áudio');
    const bin = atob(b), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    blob = new Blob([u8], { type: mime || 'audio/webm' });
  } else {
    const { fs, db } = await loadFb();
    const docs = await Promise.all(Array.from({ length: parts || 1 }, (_, i) => fs.getDoc(fs.doc(db, 'conversations', cid, 'audio', `${mid}_${i}`))));
    if (docs.some(d => !d.exists())) throw new Error('áudio incompleto');
    blob = new Blob(docs.map(d => d.data().data.toUint8Array()), { type: mime || 'audio/webm' });
  }
  const url = URL.createObjectURL(blob); audioCache.set(mid, url); return url;
}
export function cacheAudio(mid, url) { audioCache.set(mid, url); }

// Converte para WAV 16 kHz mono (formato que a transcrição sempre entende, de iPhone ou Android)
export async function wav16k(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ab = await blob.arrayBuffer();
  const ctx = new AC();
  const decoded = await new Promise((res, rej) => { const r = ctx.decodeAudioData(ab, res, rej); if (r && r.then) r.then(res, rej); });
  try { ctx.close(); } catch {}
  const rate = 16000, len = Math.ceil(decoded.duration * rate);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, len, rate);
  const s = off.createBufferSource(); s.buffer = decoded; s.connect(off.destination); s.start();
  const out = await new Promise((res, rej) => { off.oncomplete = e => res(e.renderedBuffer); const r = off.startRendering(); if (r && r.then) r.then(res, rej); });
  const pcm = out.getChannelData(0), n = pcm.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
export async function transcribe(blob, hint) {
  if (!CONFIG.workerUrl || DEMO) return new Promise(r => setTimeout(() => r({ text: '(transcrição de exemplo do áudio)', lang: hint || 'en', demo: true }), 800));
  try {
    const wav = await wav16k(blob);
    const r = await fetch(CONFIG.workerUrl + '/transcribe?lang=' + encodeURIComponent(hint || ''), { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) { console.warn('transcrição falhou', e); return { text: '', lang: hint || '', failed: true }; }
}

export async function updateMessage(cid, mid, fields) {
  if (DEMO) { const s = load(); const m = (s.m[cid] || []).find(x => x.id === mid); if (m) Object.assign(m, fields); return save(s); }
  const { fs, db } = await loadFb();
  return fs.updateDoc(fs.doc(db, 'conversations', cid, 'messages', mid), fields);
}

/* ───────────── agenda ─────────────
   Os valores (total e parcelas) ficam numa coleção separada, "finance",
   que só administradores conseguem ler. O evento guarda apenas a
   situação do pagamento (payState), que todo mundo da equipe vê. */
export function splitEvent(ev) {
  const { fee, payments, depositPaid, ...pub } = ev;
  const pays = Array.isArray(payments) ? payments : [];
  const total = +fee || 0;
  const paid = pays.filter(p => p.paid).reduce((t, p) => t + (+p.amount || 0), 0);
  pub.payState = {
    hasFee: total > 0,
    pct: total ? Math.min(100, Math.round(paid / total * 100)) : 0,
    full: total > 0 && paid >= total,
    rows: pays.map(p => ({ label: p.label || '', paid: !!p.paid, date: p.paid ? (p.date || '') : '' }))
  };
  return { pub, fin: { fee: fee ?? null, payments: pays } };
}
export async function watchEvents(cb, withFinance) {
  if (DEMO) return watch(s => cb(Object.values(s.e).map(e => withFinance ? { ...e, ...(s.f?.[e.id] || {}) } : e)));
  const { fs, db } = await loadFb();
  let evs = [], fin = {};
  const emit = () => cb(evs.map(e => withFinance ? { ...e, ...(fin[e.id] || {}) } : e));
  const u1 = fs.onSnapshot(fs.collection(db, 'events'), qs => { evs = qs.docs.map(d => ({ id: d.id, ...d.data() })); emit(); }, e => console.warn(e));
  const u2 = withFinance ? fs.onSnapshot(fs.collection(db, 'finance'), qs => { fin = {}; qs.docs.forEach(d => fin[d.id] = d.data()); emit(); }, e => console.warn(e)) : () => {};
  return () => { u1(); u2(); };
}
export async function saveEvent(ev) {
  const id = ev.id || newId();
  const { pub, fin } = splitEvent({ ...ev, id });
  pub.updatedAt = Date.now();
  if (DEMO) { const s = load(); s.e[id] = pub; (s.f ||= {})[id] = fin; save(s); return id; }
  const { fs, db } = await loadFb();
  await Promise.all([fs.setDoc(fs.doc(db, 'events', id), pub), fs.setDoc(fs.doc(db, 'finance', id), fin)]);
  return id;
}
export async function deleteEvent(id) {
  if (DEMO) { const s = load(); delete s.e[id]; delete s.f?.[id]; return save(s); }
  const { fs, db } = await loadFb();
  await fs.deleteDoc(fs.doc(db, 'finance', id)).catch(() => {});
  return fs.deleteDoc(fs.doc(db, 'events', id));
}

/* ───────────── equipe ─────────────
   team/{email}: { email, name, role: 'admin' | 'viewer', active } */
const emailKey = e => loginEmail(e);
export async function watchTeam(cb) {
  if (DEMO) return watch(s => cb(Object.values(s.t || {}).sort((a, b) => (a.name || '').localeCompare(b.name || ''))));
  const { fs, db } = await loadFb();
  return fs.onSnapshot(fs.collection(db, 'team'), qs => cb(qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || ''))), e => console.warn(e));
}
export async function saveMember(m) {
  const id = emailKey(m.email);
  const data = { ...m, email: id, updatedAt: Date.now() };
  if (DEMO) { const s = load(); (s.t ||= {})[id] = { ...(s.t[id] || {}), ...data }; return save(s); }
  const { fs, db } = await loadFb();
  return fs.setDoc(fs.doc(db, 'team', id), data, { merge: true });
}
export async function removeMember(email) {
  const id = emailKey(email);
  if (DEMO) { const s = load(); delete s.t?.[id]; return save(s); }
  const { fs, db } = await loadFb();
  return fs.deleteDoc(fs.doc(db, 'team', id));
}
// Descobre o perfil de quem entrou: 'owner' | 'admin' | 'viewer' | null (sem acesso)
export async function myRole(user) {
  if (DEMO) { try { return localStorage.getItem('sonata_demo_role') || 'owner'; } catch { return 'owner'; } }
  const email = emailKey(user?.email);
  if (!email) return null;
  if (email === emailKey(CONFIG.adminEmail)) return 'owner';
  const { fs, db } = await loadFb();
  try {
    const d = await fs.getDoc(fs.doc(db, 'team', email));
    const m = d.exists() ? d.data() : null;
    return m && m.active !== false ? (m.role === 'admin' ? 'admin' : 'viewer') : null;
  } catch { return null; }
}
// Cria o login de outra pessoa sem desconectar quem está usando o app
export async function createLogin(email, pass) {
  if (DEMO) return 'created';
  const { app, au } = await loadFb();
  const sec = app.getApps().find(a => a.name === 'equipe') || app.initializeApp(CONFIG.firebase, 'equipe');
  const sauth = au.getAuth(sec);
  await au.setPersistence(sauth, au.inMemoryPersistence);
  try {
    await au.createUserWithEmailAndPassword(sauth, loginEmail(email), pass);
    await au.signOut(sauth);
    return 'created';
  } catch (e) {
    if (e.code === 'auth/email-already-in-use') return 'exists';
    throw e;
  }
}

/* ───────────── login do músico ───────────── */
export async function adminOnAuth(cb) {
  if (DEMO) { cb({ email: 'demo' }); return () => {}; }
  const { auth, au } = await loadFb();
  return au.onAuthStateChanged(auth, u => cb(u && !u.isAnonymous ? u : null));
}
export async function adminSignIn(user, pass) {
  const { auth, au } = await loadFb();
  await au.setPersistence(auth, au.browserLocalPersistence);
  return au.signInWithEmailAndPassword(auth, loginEmail(user), pass);
}
// Troca a própria senha (pede a senha atual por segurança)
export async function changePassword(current, next) {
  if (DEMO) return;
  const { auth, au } = await loadFb();
  const u = auth.currentUser;
  await au.reauthenticateWithCredential(u, au.EmailAuthProvider.credential(u.email, current));
  return au.updatePassword(u, next);
}
export async function adminSignOut() { if (DEMO) return; const { auth, au } = await loadFb(); return au.signOut(auth); }
export async function adminResetPassword(email) { if (DEMO) return; const { auth, au } = await loadFb(); return au.sendPasswordResetEmail(auth, emailKey(email)); }
export async function idToken() { if (DEMO) return ''; const { auth } = await loadFb(); return auth.currentUser ? auth.currentUser.getIdToken() : ''; }

/* ───────────── tradução, push e e-mail ───────────── */
// Retorna { lang, translation }
export async function translate(text, target, hint) {
  if (!CONFIG.workerUrl) return demoTranslate(text, target, hint);
  try {
    const r = await fetch(CONFIG.workerUrl + '/translate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, target, hint })
    });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('tradução falhou', e);
    return { lang: hint || '', translation: text, failed: true };
  }
}
function demoTranslate(text, target, hint) {
  // Sem Worker: não traduz de verdade, só simula para a prévia.
  return new Promise(r => setTimeout(() => r({ lang: hint || 'en', translation: text, demo: true }), 500));
}

/* ───────────── Meta (anúncios) ───────────── */
const cookie = n => (document.cookie.match('(?:^|; )' + n + '=([^;]*)') || [])[1] || '';
// identificadores do Meta deste navegador (para o anúncio reconhecer a pessoa)
export function metaIds() {
  let fbc = cookie('_fbc');
  const clid = new URLSearchParams(location.search).get('fbclid');
  if (!fbc && clid) fbc = `fb.1.${Date.now()}.${clid}`;
  return { fbp: cookie('_fbp'), fbc };
}
export function metaEvent(event, { eventId, ph, xid } = {}) {
  if (!CONFIG.metaPixel || !CONFIG.workerUrl || DEMO) return;
  try {
    fetch(CONFIG.workerUrl + '/meta', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ event, eventId, ph, xid, pixel: CONFIG.metaPixel, url: location.href, ...metaIds() }) }).catch(() => {});
  } catch {}
}
export function notifyAdmin(payload) {
  if (!CONFIG.workerUrl) return;
  fetch(CONFIG.workerUrl + '/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), keepalive: true
  }).catch(() => {});
}

export async function workerAdmin(path, body) {
  if (!CONFIG.workerUrl) throw new Error('Worker não configurado');
  const r = await fetch(CONFIG.workerUrl + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await idToken()) },
    body: JSON.stringify(body || {})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}

export async function sendEmail(params) {
  const e = CONFIG.emailjs;
  if (!e.publicKey || !e.serviceId || !e.templateId || !params.to_email) return false;
  try {
    const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ service_id: e.serviceId, template_id: e.templateId, user_id: e.publicKey, template_params: params })
    });
    return r.ok;
  } catch { return false; }
}

/* ───────────── utilidades ───────────── */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function langName(code, ui = 'pt-BR') {
  if (!code) return '';
  try { const n = new Intl.DisplayNames([ui], { type: 'language' }).of(code); return n ? n[0].toLocaleLowerCase(ui) + n.slice(1) : code; } catch { return code; }
}
