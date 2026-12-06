// ─────────────────────────────────────────────────────────────
//  Lê uma agenda .ics (o "endereço secreto" do Google Agenda) e devolve
//  os compromissos de um período, já no fuso do aparelho.
//  Cobre o que o Google usa: dia inteiro, horário com fuso, eventos que
//  se repetem (diário, semanal, mensal, anual), exceções e cancelados.
// ─────────────────────────────────────────────────────────────

const pad = n => String(n).padStart(2, '0');
const DAY = 864e5;
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function validTz(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }
const fmtCache = {};
function parts(ms, tz) {
  const f = fmtCache[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {}; for (const p of f.formatToParts(ms)) o[p.type] = +p.value || 0;
  if (o.hour === 24) o.hour = 0;
  return o;
}
function offset(ms, tz) { const p = parts(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000; }
// relógio de parede (no fuso tz) → instante UTC
function wallToUtc(w, tz) {
  const guess = Date.UTC(w.y, w.m - 1, w.d, w.h || 0, w.mi || 0, w.s || 0);
  let t = guess - offset(guess, tz);
  const o2 = offset(t, tz); if (guess - o2 !== t) t = guess - o2;
  return t;
}
function utcToLocal(ms, tz) { const p = parts(ms, tz); return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` }; }
const ymdOf = w => `${w.y}-${pad(w.m)}-${pad(w.d)}`;
function addDays(w, n) { const t = new Date(Date.UTC(w.y, w.m - 1, w.d + n)); return { ...w, y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
const dow = w => new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function unfold(text) { return String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, ''); }
function unescape(v) { return String(v || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1'); }
function parseLine(line) {
  const i = line.indexOf(':'); if (i < 0) return null;
  const [name, ...ps] = line.slice(0, i).split(';');
  const params = {}; ps.forEach(p => { const [k, v] = p.split('='); params[k.toUpperCase()] = (v || '').replace(/^"|"$/g, ''); });
  return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
}
// lê DTSTART/DTEND/EXDATE/RECURRENCE-ID
function parseDT(p, tz) {
  const v = (p.value || '').trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const w = { y: +m[1], m: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), s: +(m[6] || 0) };
  if (!m[4] || p.params.VALUE === 'DATE') return { allDay: true, w, tz };
  if (m[7]) { const ms = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s); const p2 = parts(ms, tz); return { ms, w: { y: p2.year, m: p2.month, d: p2.day, h: p2.hour, mi: p2.minute, s: p2.second }, tz }; }
  const ztz = p.params.TZID && validTz(p.params.TZID) ? p.params.TZID : tz;
  return { ms: wallToUtc(w, ztz), w, tz: ztz };
}
function parseDur(v) {
  const m = String(v || '').match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  return (m[1] === '-' ? -1 : 1) * (((+m[2] || 0) * 7 + (+m[3] || 0)) * DAY + (+m[4] || 0) * 36e5 + (+m[5] || 0) * 6e4 + (+m[6] || 0) * 1e3);
}
function parseRule(v) { const r = {}; String(v || '').split(';').forEach(kv => { const [k, x] = kv.split('='); if (k) r[k.toUpperCase()] = x || ''; }); return r; }

// gera as datas (relógio de parede) de um evento que se repete
function expand(start, rule, tz, toMs, max = 800) {
  const freq = rule.FREQ, iv = Math.max(1, +rule.INTERVAL || 1), count = +rule.COUNT || 0;
  let until = Infinity;
  if (rule.UNTIL) { const u = parseDT({ value: rule.UNTIL, params: {} }, tz); if (u) until = u.allDay ? wallToUtc({ ...u.w, h: 23, mi: 59, s: 59 }, start.tz || tz) : u.ms; }
  const byday = (rule.BYDAY || '').split(',').filter(Boolean).map(s => { const m = s.match(/^([+-]?\d+)?([A-Z]{2})$/); return m ? { n: +(m[1] || 0), wd: WD[m[2]] } : null; }).filter(Boolean);
  const bymd = (rule.BYMONTHDAY || '').split(',').filter(Boolean).map(Number);
  const out = []; let n = 0;
  const msOf = w => start.allDay ? wallToUtc({ ...w, h: 12 }, tz) : wallToUtc(w, start.tz);
  const push = w => {
    const ms = msOf(w);
    if (ms < (start.allDay ? msOf(start.w) : start.ms) - 1000) return true;
    if (ms > until || (count && n >= count) || ms > toMs) return false;
    n++; out.push(w); return out.length < max;
  };
  const base = start.w;
  if (freq === 'DAILY') {
    for (let k = 0; ; k += iv) if (!push(addDays(base, k))) break;
  } else if (freq === 'WEEKLY') {
    const days = byday.length ? byday.map(b => b.wd) : [dow(base)];
    const weekStart = addDays(base, -((dow(base) + 6) % 7)); // segunda-feira
    outer: for (let k = 0; ; k += iv) {
      const ws = addDays(weekStart, k * 7);
      for (const wd of [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        const w = addDays(ws, (wd + 6) % 7);
        if (!push({ ...w, h: base.h, mi: base.mi, s: base.s })) break outer;
      }
      if (k > 5200) break;
    }
  } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
    const step = freq === 'MONTHLY' ? iv : iv * 12;
    for (let k = 0; k < 2400; k += step) {
      const mm = base.m - 1 + k, y = base.y + Math.floor(mm / 12), m = (mm % 12) + 1;
      if (freq === 'YEARLY' && rule.BYMONTH && !rule.BYMONTH.split(',').includes(String(m))) continue;
      let cands = [];
      if (byday.length) {
        for (const b of byday) {
          const all = []; for (let d = 1; d <= daysIn(y, m); d++) if (dow({ y, m, d }) === b.wd) all.push(d);
          if (b.n > 0 && all[b.n - 1]) cands.push(all[b.n - 1]); else if (b.n < 0 && all[all.length + b.n]) cands.push(all[all.length + b.n]); else if (!b.n) cands.push(...all);
        }
      } else if (bymd.length) cands = bymd.map(d => d < 0 ? daysIn(y, m) + d + 1 : d);
      else cands = [base.d];
      let stop = false;
      for (const d of [...new Set(cands)].sort((a, b) => a - b)) {
        if (d < 1 || d > daysIn(y, m)) continue;
        if (!push({ y, m, d, h: base.h, mi: base.mi, s: base.s })) { stop = true; break; }
      }
      if (stop) break;
    }
  } else out.push(base);
  return out;
}

export function parseIcs(text, tz, fromMs, toMs) {
  tz = validTz(tz) ? tz : 'America/New_York';
  const lines = unfold(text).split('\n');
  const vevents = []; let cur = null, depth = 0;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === 'BEGIN:VEVENT') { cur = { props: {}, ex: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (line.startsWith('BEGIN:')) { depth++; continue; }
    if (line.startsWith('END:') && depth) { depth--; continue; }
    if (line === 'END:VEVENT') { vevents.push(cur); cur = null; continue; }
    if (depth) continue; // ignora VALARM etc.
    const p = parseLine(line); if (!p) continue;
    if (p.name === 'EXDATE') p.value.split(',').forEach(v => cur.ex.push({ value: v, params: p.params }));
    else if (!cur.props[p.name]) cur.props[p.name] = p;
  }
  // exceções de eventos repetidos (RECURRENCE-ID)
  const overrides = {};
  for (const ve of vevents) {
    const rid = ve.props['RECURRENCE-ID']; if (!rid) continue;
    const uid = ve.props.UID?.value || '';
    const r = parseDT(rid, tz); if (!r) continue;
    (overrides[uid] ||= new Set()).add(r.allDay ? ymdOf(r.w) : r.ms);
  }
  const out = [];
  const emit = (ve, sms, ems, allDay, sw, ew) => {
    const title = unescape(ve.props.SUMMARY?.value || '(sem título)'), location = unescape(ve.props.LOCATION?.value || ''), notes = unescape(ve.props.DESCRIPTION?.value || '').slice(0, 600);
    const uid = ve.props.UID?.value || '';
    if (allDay) {
      let d = sw; const last = ew ? addDays(ew, -1) : sw;
      for (let i = 0; i < 31; i++) {
        const day = ymdOf(d); const ms = Date.UTC(d.y, d.m - 1, d.d);
        if (ms >= fromMs - DAY && ms <= toMs) out.push({ id: uid + '|' + day, uid, date: day, start: '', end: '', allDay: true, title, location, notes });
        if (day >= ymdOf(last)) break; d = addDays(d, 1);
      }
      return;
    }
    if (ems < fromMs || sms > toMs) return;
    const a = utcToLocal(sms, tz), b = utcToLocal(ems, tz);
    out.push({ id: uid + '|' + sms, uid, date: a.date, start: a.time, end: b.date === a.date || ems - sms < DAY ? b.time : '', endDate: b.date, allDay: false, title, location, notes });
  };
  for (const ve of vevents) {
    const P = ve.props;
    if ((P.STATUS?.value || '').toUpperCase() === 'CANCELLED') continue;
    const uid = P.UID?.value || '';
    if (/@sonata-strings$/.test(uid)) continue; // a agenda do próprio app, se ele também assinou lá
    const s = P.DTSTART && parseDT(P.DTSTART, tz); if (!s) continue;
    let dur;
    const e = P.DTEND && parseDT(P.DTEND, tz);
    if (s.allDay) dur = e ? Math.round((Date.UTC(e.w.y, e.w.m - 1, e.w.d) - Date.UTC(s.w.y, s.w.m - 1, s.w.d)) / DAY) : Math.max(1, Math.round((parseDur(P.DURATION?.value) || DAY) / DAY));
    else dur = e ? e.ms - s.ms : (parseDur(P.DURATION?.value) ?? 36e5);
    if (P['RECURRENCE-ID'] || !P.RRULE) {
      if (s.allDay) emit(ve, 0, 0, true, s.w, addDays(s.w, Math.max(1, dur)));
      else emit(ve, s.ms, s.ms + Math.max(0, dur), false);
      continue;
    }
    const exs = new Set(ve.ex.map(x => parseDT(x, tz)).filter(Boolean).map(x => x.allDay ? ymdOf(x.w) : x.ms));
    const ov = overrides[uid] || new Set();
    for (const w of expand(s, parseRule(P.RRULE.value), tz, toMs)) {
      if (s.allDay) {
        const k = ymdOf(w); if (exs.has(k) || ov.has(k)) continue;
        emit(ve, 0, 0, true, w, addDays(w, Math.max(1, dur)));
      } else {
        const ms = wallToUtc(w, s.tz);
        if (exs.has(ms) || ov.has(ms)) continue;
        if (ms + dur < fromMs) continue;
        emit(ve, ms, ms + Math.max(0, dur), false);
      }
    }
  }
  return out.sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
}
