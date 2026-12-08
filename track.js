// ─────────────────────────────────────────────────────────────
//  Contador de acessos (site e chat).
//  Grava no Firebase só: página, origem, dia e idioma. Nada que
//  identifique a pessoa. Conta uma vez por navegador por dia.
// ─────────────────────────────────────────────────────────────
import { CONFIG } from './config.js';

export const SOURCES = { instagram: 'Instagram', facebook: 'Facebook', linktree: 'Linktree', site: 'Site', google: 'Google', whatsapp: 'WhatsApp', direto: 'Direto / outros' };

// De onde a pessoa veio, sem precisar mudar nenhum link já publicado
export function detectSource() {
  const q = (new URLSearchParams(location.search).get('src') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
  if (q) return q;
  const ua = navigator.userAgent || '', ref = document.referrer || '';
  if (/linktr\.ee|linktree/i.test(ref)) return 'linktree';
  if (/Instagram/i.test(ua) || /instagram\.com/i.test(ref)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua) || /facebook\.com|fb\.me|m\.me/i.test(ref)) return 'facebook';
  if (/WhatsApp/i.test(ua) || /whatsapp\.com|wa\.me/i.test(ref)) return 'whatsapp';
  try { if (ref && new URL(ref).host === location.host) return 'site'; } catch {}
  if (/google\./i.test(ref)) return 'google';
  return 'direto';
}

const pad = n => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export async function logVisit(page) {
  const src = detectSource(), day = today();
  // guarda a origem da visita para a conversa que começar depois
  try { if (page === 'chat') sessionStorage.setItem('ss_src', src); } catch {}
  const key = `ss_visit_${page}_${day}`;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch {}
  const lang = (navigator.language || '').slice(0, 2).toLowerCase();
  const rec = { page, src, day, at: Date.now(), lang };
  const f = CONFIG.firebase || {};
  if (!f.apiKey) { // modo demonstração
    try { const k = 'sonata_demo_visits'; const l = JSON.parse(localStorage.getItem(k) || '[]'); l.push(rec); localStorage.setItem(k, JSON.stringify(l)); } catch {}
    return;
  }
  try {
    await fetch(`https://firestore.googleapis.com/v1/projects/${f.projectId}/databases/(default)/documents/visits?key=${f.apiKey}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ fields: { page: { stringValue: page }, src: { stringValue: src }, day: { stringValue: day }, at: { integerValue: String(rec.at) }, lang: { stringValue: lang } } })
    });
  } catch {}
}

export function sessionSource() { try { return sessionStorage.getItem('ss_src') || detectSource(); } catch { return detectSource(); } }
