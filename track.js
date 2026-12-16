// ─────────────────────────────────────────────────────────────
//  Contador de acessos (site e chat).
//  Grava no Firebase só: página, origem, dia, idioma e, nos anúncios,
//  o nome da campanha/anúncio. Nada que
//  identifique a pessoa. Conta uma vez por navegador por dia.
// ─────────────────────────────────────────────────────────────
import { CONFIG } from './config.js';

export const SOURCES = { anuncio: 'Anúncio Meta', instagram: 'Instagram', facebook: 'Facebook', linktree: 'Linktree', site: 'Site', google: 'Google', whatsapp: 'WhatsApp', direto: 'Direto / outros' };

// De onde a pessoa veio, sem precisar mudar nenhum link já publicado
export function detectSource() {
  const q = (new URLSearchParams(location.search).get('src') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
  if (q) return q;
  // link de anúncio (o gestor de tráfego coloca UTM nos links dos anúncios)
  const sp = new URLSearchParams(location.search);
  if (sp.get('utm_campaign') || /paid|cpc|ads?|meta|facebook|fb|ig|instagram/i.test(sp.get('utm_source') || '') && sp.get('utm_medium')) return 'anuncio';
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

// Sinais claros de ferramenta: navegador automatizado ou robô conhecido
export function isBot() {
  const ua = navigator.userAgent || '';
  if (navigator.webdriver) return true;
  if (/bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|meta-externalagent|googlebot|google-inspectiontool|adsbot|mediapartners|bingbot|yandex|baidu|duckduck|headless|lighthouse|pagespeed|phantomjs|puppeteer|playwright|selenium|python|curl\/|wget|axios|node-fetch|go-http|preview|whatsapp\/|telegrambot|discordbot|slackbot|twitterbot|linkedinbot|pinterest|skypeuripreview|applebot/i.test(ua)) return true;
  if (!navigator.languages || navigator.languages.length === 0) return true;
  if (screen && (screen.width === 0 || screen.height === 0)) return true;
  return false;
}

function send(rec) {
  const f = CONFIG.firebase || {};
  if (!f.apiKey) { // modo demonstração
    try { const k = 'sonata_demo_visits'; const l = JSON.parse(localStorage.getItem(k) || '[]'); l.push(rec); localStorage.setItem(k, JSON.stringify(l)); } catch {}
    return;
  }
  const fields = {}; for (const [k, v] of Object.entries(rec)) fields[k] = k === 'at' ? { integerValue: String(v) } : { stringValue: String(v) };
  try {
    fetch(`https://firestore.googleapis.com/v1/projects/${f.projectId}/databases/(default)/documents/visits?key=${f.apiKey}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ fields })
    }).catch(() => {});
  } catch {}
}

// Cada abertura grava "open" (ou "bot"). Quando aparece um sinal de pessoa
// (tocar, rolar, digitar, ou ficar 4 s com a página aberta), grava "human".
// A pessoa conta uma vez por dia; robôs e quem fecha na hora ficam à parte.
export function logVisit(page) {
  const src = detectSource(), day = today();
  try { if (page === 'chat') { sessionStorage.setItem('ss_src', src); const c = campaign(); if (c.cmp || c.ad) sessionStorage.setItem('ss_cmp', JSON.stringify(c)); } } catch {}
  const key = `ss_human_${page}_${day}`;
  try { if (localStorage.getItem(key)) return; } catch {}
  const lang = (navigator.language || '').slice(0, 2).toLowerCase();
  const vid = Math.random().toString(36).slice(2, 12);
  const base = { page, src, day, lang, vid, ...campaign() };
  if (isBot()) { send({ ...base, at: Date.now(), stage: 'bot' }); return; }
  send({ ...base, at: Date.now(), stage: 'open' });
  let done = false, shown = 0, last = document.visibilityState === 'visible' ? Date.now() : 0;
  const evs = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'wheel', 'focusin'];
  const human = () => {
    if (done) return; done = true;
    evs.forEach(e => removeEventListener(e, human, true)); clearInterval(timer);
    try { localStorage.setItem(key, '1'); } catch {}
    send({ ...base, at: Date.now(), stage: 'human' });
  };
  evs.forEach(e => addEventListener(e, human, { capture: true, passive: true }));
  // 4 segundos com a página visível também contam como pessoa
  const timer = setInterval(() => {
    const now = Date.now();
    if (document.visibilityState === 'visible') { if (last) shown += now - last; last = now; } else last = 0;
    if (shown >= 4000) human();
  }, 500);
}

// Nome da campanha e do anúncio que vêm na UTM dos anúncios (utm_campaign / utm_content)
export function campaign() {
  const sp = new URLSearchParams(location.search), o = {};
  const clean = v => (v || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
  const c = clean(sp.get('utm_campaign')), a = clean(sp.get('utm_content'));
  if (c) o.cmp = c; if (a) o.ad = a;
  return o;
}
export function sessionCampaign() { try { return JSON.parse(sessionStorage.getItem('ss_cmp') || 'null') || campaign(); } catch { return campaign(); } }

export function sessionSource() { try { return sessionStorage.getItem('ss_src') || detectSource(); } catch { return detectSource(); } }
