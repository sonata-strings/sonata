// ─────────────────────────────────────────────────────────────
//  Cloudflare Worker "sonata-chat"
//  • /translate  → detecta o idioma e traduz (Workers AI)
//  • /transcribe → mensagem de voz do chat vira texto (Whisper, Workers AI)
//  • /notify     → manda push para o iPhone do músico
//  • /subscribe, /test, /badge → só quem está logado e faz parte da equipe
//  • /cal/sync, /cal/link → o app manda a agenda; /cal/<chave>.ics → agenda assinada (Google / iPhone)
//  • /gcal/set, /gcal/clear, /gcal/raw → o app lê a agenda do Google (endereço secreto iCal)
//  • /meta (público) e /meta/close (equipe) → API de Conversões do Meta (secret META_TOKEN)
//
//  Ligações (Settings ▸ Bindings):
//    AI    → Workers AI
//    SUBS  → KV namespace (guarda as inscrições de push e as chaves VAPID)
//  Variáveis (Settings ▸ Variables):
//    ADMIN_EMAIL       → login do dono no Firebase (ex.: sales@sonata.invalid)
//    FIREBASE_API_KEY  → apiKey do projeto Firebase
//    FIREBASE_PROJECT_ID → projectId do Firebase (para liberar a equipe)
//    ALLOWED_ORIGINS   → https://sonata-strings.github.io
// ─────────────────────────────────────────────────────────────

const LANGS = {
  pt: 'Brazilian Portuguese', en: 'English', es: 'Spanish', fr: 'French', it: 'Italian', de: 'German',
  nl: 'Dutch', ru: 'Russian', uk: 'Ukrainian', pl: 'Polish', ja: 'Japanese', ko: 'Korean', zh: 'Chinese',
  ar: 'Arabic', he: 'Hebrew', hi: 'Hindi', tr: 'Turkish', ht: 'Haitian Creole', vi: 'Vietnamese', tl: 'Tagalog', el: 'Greek'
};
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const FALLBACK = '@cf/meta/m2m100-1.2b';

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = !allowed.length || allowed.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin && origin ? origin : (allowed[0] || '*'),
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'content-type,authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin'
    };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'content-type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
      const p = url.pathname.replace(/\/+$/, '') || '/';
      if (p === '/') return json({ ok: true, service: 'sonata-chat' });
      if (p === '/vapid') return json({ publicKey: (await vapidKeys(env)).publicRaw });
      // agenda assinada: o Google e o iPhone buscam sem login, pela chave secreta no endereço
      const cal = p.match(/^\/cal\/([A-Za-z0-9_-]{20,})\.ics$/);
      if (cal && req.method === 'GET') {
        const key = await env.SUBS.get('cal:key');
        if (!key || cal[1] !== key) return new Response('not found', { status: 404 });
        const data = JSON.parse(await env.SUBS.get('cal:data') || '{}');
        return new Response(buildIcs(data), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'max-age=300' } });
      }
      if (!okOrigin) return json({ error: 'origin not allowed' }, 403);
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      // ── mensagem de voz: o chat manda o áudio (WAV 16 kHz) e recebe o texto ──
      if (p === '/transcribe') {
        if (!limit(req, 'ts', 12)) return json({ error: 'slow down' }, 429);
        const buf = new Uint8Array(await req.arrayBuffer());
        if (buf.length < 1000) return json({ text: '', lang: '' });
        if (buf.length > 9e6) return json({ error: 'áudio grande demais' }, 413);
        const hint = /^[a-z]{2}$/.test(url.searchParams.get('lang') || '') ? url.searchParams.get('lang') : '';
        return json(await transcribe(env, buf, hint));
      }
      const body = await req.json().catch(() => ({}));

      if (p === '/translate') {
        if (!limit(req, 'tr', 40)) return json({ error: 'slow down' }, 429);
        const text = String(body.text || '').slice(0, 2000);
        const target = /^[a-z]{2}$/.test(body.target) ? body.target : 'pt';
        const hint = /^[a-z]{2}$/.test(body.hint) ? body.hint : '';
        if (!text.trim()) return json({ lang: hint, translation: '' });
        return json(await translate(env, text, target, hint));
      }

      // ── Meta: eventos do chat (PageView, Lead, Contact) pela API de Conversões ──
      if (p === '/meta') {
        if (!limit(req, 'mt', 40)) return json({ error: 'slow down' }, 429);
        if (!['PageView', 'Lead', 'Contact'].includes(body.event)) return json({ error: 'evento' }, 400);
        return json(await sendMeta(env, req, body, 'website'));
      }
      if (p === '/notify') {
        if (!limit(req, 'nt', 20)) return json({ error: 'slow down' }, 429);
        const badge = await bumpBadge(env);
        const payload = {
          title: String(body.title || 'Nova mensagem').slice(0, 80),
          body: String(body.body || '').slice(0, 240),
          tag: String(body.tag || '').slice(0, 80),
          url: String(body.url || 'admin.html').slice(0, 200),
          badge
        };
        ctx.waitUntil(sendAll(env, payload));
        return json({ ok: true });
      }

      // ── rotas só do músico ──
      const who = await requireAdmin(req, env);
      if (p === '/subscribe') {
        const sub = body.subscription;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return json({ error: 'subscription inválida' }, 400);
        await env.SUBS.put('sub:' + await sha(sub.endpoint), JSON.stringify(sub));
        return json({ ok: true });
      }
      if (p === '/test') {
        const r = await sendAll(env, { title: 'Sonata Strings', body: 'Notificações funcionando! 🎻', tag: 'test', url: 'admin.html', badge: await getBadge(env) });
        return json({ ok: true, ...r });
      }
      if (p === '/badge') {
        await env.SUBS.put('badge', String(Math.max(0, parseInt(body.count) || 0)));
        return json({ ok: true });
      }
      // ── Meta: cliente fechado (Purchase), mandado pelo app do músico ──
      if (p === '/meta/close') {
        if (who.role !== 'admin') return json({ error: 'só administradores' }, 403);
        return json(await sendMeta(env, req, { ...body, event: 'Purchase' }, 'chat'));
      }
      if (p === '/cal/link') {
        let key = await env.SUBS.get('cal:key');
        if (!key || body.reset) { key = randKey(); await env.SUBS.put('cal:key', key); }
        return json({ url: url.origin + '/cal/' + key + '.ics' });
      }
      // ── agendas do Google → app (só administradores; quem é "só consulta" não vê a agenda pessoal) ──
      if (p.startsWith('/gcal/')) {
        if (who.role !== 'admin') return json({ error: 'só administradores' }, 403);
        const list = await gcalList(env);
        const save = l => env.SUBS.put('gcal:list', JSON.stringify(l));
        if (p === '/gcal/set') {
          const i = body.id ? list.findIndex(c => c.id === body.id) : -1;
          const color = /^#[0-9a-f]{6}$/i.test(body.color || '') ? body.color : '';
          if (i >= 0 && !body.url) { // só renomear / trocar a cor
            if (body.name) list[i].name = String(body.name).slice(0, 40);
            if (color) list[i].color = color;
            await save(list); return json({ ok: true, cals: list.map(pub) });
          }
          const u = String(body.url || '').trim().replace(/^webcal:/i, 'https:');
          if (!/^https:\/\/[^\s]+$/i.test(u) || u.length > 600) return json({ error: 'Link inválido' }, 400);
          if (list.some((c, k) => c.url === u && k !== i)) return json({ error: 'Essa agenda já está conectada' }, 400);
          if (i < 0 && list.length >= 8) return json({ error: 'Máximo de 8 agendas' }, 400);
          const r = await fetch(u, { headers: { 'user-agent': 'SonataStrings/1.0' } });
          const t = r.ok ? await r.text() : '';
          if (!t.includes('BEGIN:VCALENDAR')) return json({ error: 'Esse link não é de uma agenda (.ics). Copie o "Endereço secreto no formato iCal".' }, 400);
          const calName = (t.match(/^X-WR-CALNAME:(.*)$/m) || [])[1]?.trim().replace(/\\([,;\\])/g, '$1') || 'Google Agenda';
          const item = { id: i >= 0 ? list[i].id : randKey().slice(0, 10), url: u, name: String(body.name || calName).slice(0, 40), color: color || (i >= 0 ? list[i].color : '') };
          if (i >= 0) list[i] = item; else list.push(item);
          await save(list); return json({ ok: true, cals: list.map(pub) });
        }
        if (p === '/gcal/clear') {
          const l = body.id ? list.filter(c => c.id !== body.id) : [];
          await save(l); await env.SUBS.delete('gcal:url'); return json({ ok: true, cals: l.map(pub) });
        }
        if (p === '/gcal/raw') {
          const cals = await Promise.all(list.map(async c => {
            try {
              const r = await fetch(c.url, { headers: { 'user-agent': 'SonataStrings/1.0' }, cf: { cacheTtl: 120, cacheEverything: true } });
              if (!r.ok) return { ...pub(c), error: 'O Google não respondeu (' + r.status + '). Se o endereço secreto foi trocado, cole o novo.' };
              return { ...pub(c), ics: await r.text() };
            } catch (e) { return { ...pub(c), error: 'Não foi possível ler esta agenda' }; }
          }));
          return json({ connected: cals.length > 0, cals });
        }
      }
      if (p === '/cal/sync') {
        if (who.role !== 'admin') return json({ error: 'só administradores' }, 403);
        const evs = (Array.isArray(body.events) ? body.events : []).slice(0, 2000).map(cleanEv).filter(Boolean);
        const tz = /^[A-Za-z_]+\/[A-Za-z_\/-]+$/.test(body.tz || '') ? body.tz : 'America/New_York';
        await env.SUBS.put('cal:data', JSON.stringify({ tz, name: String(body.name || 'Agenda').slice(0, 60), events: evs, at: Date.now() }));
        return json({ ok: true, count: evs.length });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, e.status || 500);
    }
  }
};

/* ───────────── tradução ───────────── */
async function translate(env, text, target, hint) {
  const tName = LANGS[target] || target;
  const sys = `You translate chat messages between a professional violinist (who speaks Brazilian Portuguese) and clients booking live music for weddings and events.
Tasks:
1. Detect the language of the user's message. Use an ISO 639-1 code (e.g. "en", "es", "pt").
2. Translate the message into ${tName}. Keep the tone, names, places, numbers, dates, prices and emojis. Translate naturally, like a native speaker would write in a chat. Do not add explanations.
If the message is already in ${tName}, copy it unchanged.
Reply with ONLY a JSON object: {"lang":"xx","translation":"..."}`;
  try {
    const r = await env.AI.run(MODEL, {
      messages: [{ role: 'system', content: sys }, { role: 'user', content: text }],
      max_tokens: 1200, temperature: 0.1
    });
    let out = r.response;
    if (typeof out === 'string') {
      const m = out.match(/\{[\s\S]*\}/);
      out = JSON.parse(m ? m[0] : out);
    }
    const lang = /^[a-z]{2}$/i.test(out?.lang || '') ? out.lang.toLowerCase() : (hint || '');
    if (typeof out?.translation !== 'string' || !out.translation.trim()) throw new Error('vazio');
    return { lang, translation: out.translation.trim() };
  } catch (e) {
    // plano B: modelo de tradução simples (precisa do idioma de origem)
    const source = hint && hint !== target ? hint : (target === 'pt' ? 'en' : 'pt');
    const r = await env.AI.run(FALLBACK, { text, source_lang: source, target_lang: target });
    return { lang: hint || source, translation: r.translated_text || text, fallback: true };
  }
}

/* ───────────── limite simples por IP (memória do isolate) ───────────── */
const hits = new Map();
/* ───────────── voz → texto (Whisper, Workers AI) ───────────── */
function b64(u8) {
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
async function transcribe(env, u8, hint) {
  try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b64(u8), task: 'transcribe', vad_filter: true });
    const text = String(r?.text || '').trim();
    return { text, lang: (r?.transcription_info?.language || hint || '').slice(0, 2), model: 'turbo' };
  } catch (e) {
    console.warn('whisper turbo', e?.message);
    try {
      const r = await env.AI.run('@cf/openai/whisper', { audio: [...u8] });
      return { text: String(r?.text || '').trim(), lang: hint, model: 'whisper' };
    } catch (e2) { console.warn('whisper', e2?.message); return { text: '', lang: hint, error: 'transcribe' }; }
  }
}

function limit(req, key, perMin) {
  const ip = req.headers.get('CF-Connecting-IP') || 'x';
  const k = key + ip, now = Date.now();
  const arr = (hits.get(k) || []).filter(t => now - t < 60e3);
  arr.push(now); hits.set(k, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length <= perMin;
}

/* ───────────── autenticação do músico ───────────── */
async function requireAdmin(req, env) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const fail = msg => { const e = new Error(msg); e.status = 401; throw e; };
  if (!token) fail('login necessário');
  if (!env.FIREBASE_API_KEY || !env.ADMIN_EMAIL) fail('Worker sem ADMIN_EMAIL/FIREBASE_API_KEY');
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + env.FIREBASE_API_KEY, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token })
  });
  const j = await r.json().catch(() => ({}));
  const email = j.users?.[0]?.email?.toLowerCase();
  if (!r.ok || !email) fail('não autorizado');
  if (email === env.ADMIN_EMAIL.toLowerCase()) return { email, role: 'admin' };
  // Membro da equipe: lê team/{email} com o próprio token (as regras do Firestore valem)
  if (!env.FIREBASE_PROJECT_ID) fail('não autorizado');
  const t = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/team/${encodeURIComponent(email)}`,
    { headers: { authorization: 'Bearer ' + token } });
  const doc = await t.json().catch(() => ({}));
  if (!t.ok || doc.fields?.active?.booleanValue !== true) fail('não autorizado');
  return { email, role: doc.fields?.role?.stringValue === 'admin' ? 'admin' : 'viewer' };
}

/* ───────────── Meta: API de Conversões ───────────── */
async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function sendMeta(env, req, b, source) {
  if (!env.META_TOKEN) return { ok: false, reason: 'META_TOKEN não configurado' };
  const pixel = String(b.pixel || env.META_PIXEL || '').replace(/\D/g, '');
  if (!/^\d{10,20}$/.test(pixel)) return { ok: false, reason: 'pixel' };
  const s = (v, n = 300) => String(v ?? '').slice(0, n);
  const user = {};
  if (source === 'website') {
    user.client_ip_address = req.headers.get('CF-Connecting-IP') || undefined;
    user.client_user_agent = s(req.headers.get('user-agent'), 400) || undefined;
  }
  if (b.fbp) user.fbp = s(b.fbp, 120);
  if (b.fbc) user.fbc = s(b.fbc, 400);
  const ph = String(b.ph || '').replace(/\D/g, '');
  if (ph.length >= 10 && ph.length <= 15) user.ph = [await sha256hex(ph)];
  if (b.xid) user.external_id = [await sha256hex(s(b.xid, 80))];
  const ev = { event_name: b.event, event_time: Math.floor(Date.now() / 1000), action_source: source, user_data: user };
  if (b.eventId) ev.event_id = s(b.eventId, 80);
  if (source === 'website' && /^https:\/\//.test(b.url || '')) ev.event_source_url = s(b.url, 500);
  if (b.event === 'Purchase') ev.custom_data = { currency: s(b.currency || 'USD', 3), value: Math.max(0, +b.value || 0) };
  const payload = { data: [ev] };
  if (env.META_TEST_CODE) payload.test_event_code = env.META_TEST_CODE;
  const r = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(env.META_TOKEN)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
  });
  const out = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, received: out.events_received } : { ok: false, reason: out.error?.message || r.status };
}

/* ───────────── agendas do Google conectadas ───────────── */
async function gcalList(env) {
  let l = JSON.parse(await env.SUBS.get('gcal:list') || 'null');
  if (!Array.isArray(l)) { // versão antiga guardava um link só
    const u = await env.SUBS.get('gcal:url');
    l = u ? [{ id: 'g1', url: u, name: 'Google Agenda', color: '' }] : [];
  }
  return l;
}
const pub = c => ({ id: c.id, name: c.name, color: c.color }); // o link secreto nunca volta para o app

/* ───────────── agenda assinada (.ics) ───────────── */
function randKey() { const a = new Uint8Array(18); crypto.getRandomValues(a); return b64u(a); }
const str = (v, n) => String(v ?? '').slice(0, n);
function cleanEv(e) {
  if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) return null;
  const hm = v => /^\d{2}:\d{2}$/.test(v || '') ? v : '';
  return { id: str(e.id, 80).replace(/[^\w-]/g, ''), date: e.date, start: hm(e.start), end: hm(e.end), title: str(e.title, 200), status: str(e.status, 20),
    location: str(e.location, 300), description: str(e.description, 3000), updated: +e.updated || 0 };
}
function buildIcs({ tz = 'America/New_York', name = 'Agenda', events = [], at = Date.now() }) {
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const fold = l => { const out = []; let x = l; while (x.length > 74) { out.push(x.slice(0, 74)); x = ' ' + x.slice(74); } out.push(x); return out.join('\r\n'); };
  const d8 = d => d.replace(/-/g, '');
  const stamp = t => new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const nextDay = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sonata Strings//Agenda//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + esc(name), 'X-WR-TIMEZONE:' + tz, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of events) {
    L.push('BEGIN:VEVENT', 'UID:' + e.id + '@sonata-strings', 'DTSTAMP:' + stamp(e.updated || at), 'SEQUENCE:' + Math.floor((e.updated || at) / 1000 % 2147483647));
    if (e.start) {
      let end = e.end || (String((+e.start.slice(0, 2) + 1) % 24).padStart(2, '0') + e.start.slice(2));
      const endDate = end <= e.start ? nextDay(e.date) : e.date;
      L.push(`DTSTART;TZID=${tz}:${d8(e.date)}T${e.start.replace(':', '')}00`, `DTEND;TZID=${tz}:${d8(endDate)}T${end.replace(':', '')}00`);
    } else L.push('DTSTART;VALUE=DATE:' + d8(e.date), 'DTEND;VALUE=DATE:' + d8(nextDay(e.date)));
    L.push('SUMMARY:' + esc(e.title), 'STATUS:' + (e.status === 'consulta' ? 'TENTATIVE' : 'CONFIRMED'));
    if (e.location) L.push('LOCATION:' + esc(e.location));
    if (e.description) L.push('DESCRIPTION:' + esc(e.description));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

/* ───────────── contador do ícone ───────────── */
async function getBadge(env) { return parseInt(await env.SUBS.get('badge')) || 0; }
async function bumpBadge(env) { const n = (await getBadge(env)) + 1; await env.SUBS.put('badge', String(n)); return n; }

/* ───────────── Web Push (VAPID + aes128gcm, RFC 8291/8292) ───────────── */
const te = new TextEncoder();
const b64u = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
async function sha(s) { return b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)))).slice(0, 32); }
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

// As chaves VAPID são criadas sozinhas na primeira vez e guardadas no KV.
async function vapidKeys(env) {
  const saved = await env.SUBS.get('vapid', 'json');
  if (saved) return saved;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const k = {
    privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
    publicRaw: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)))
  };
  await env.SUBS.put('vapid', JSON.stringify(k));
  return k;
}

async function vapidHeader(endpoint, env) {
  const k = await vapidKeys(env);
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    // contato do remetente do push: o endereço do site (o login não usa e-mail real)
    sub: (env.ALLOWED_ORIGINS || 'https://sonata-strings.github.io').split(',')[0].trim()
  })));
  const key = await crypto.subtle.importKey('jwk', k.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head + '.' + claims)));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${k.publicRaw}`;
}

export async function encryptPayload(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), authSecret = unb64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(authSecret, shared);
  const ikm = (await hmac(prkKey, concat(te.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])))).slice(0, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(te.encode(payload), new Uint8Array([2]))));
  const header = new Uint8Array(86);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = 65;
  header.set(asPub, 21);
  return concat(header, ct);
}

async function sendPush(env, sub, payload) {
  const body = await encryptPayload(sub, JSON.stringify(payload));
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(sub.endpoint, env),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high'
    },
    body
  });
}

async function sendAll(env, payload) {
  const { keys } = await env.SUBS.list({ prefix: 'sub:' });
  let sent = 0, removed = 0, failed = 0;
  await Promise.all(keys.map(async ({ name }) => {
    const sub = await env.SUBS.get(name, 'json');
    if (!sub) return;
    try {
      const r = await sendPush(env, sub, payload);
      if (r.status === 404 || r.status === 410) { await env.SUBS.delete(name); removed++; }
      else if (r.ok) sent++;
      else failed++;
    } catch { failed++; }
  }));
  return { sent, removed, failed };
}
