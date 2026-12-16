// ─────────────────────────────────────────────────────────────
//  Sonata Strings — configuração
//  Tudo que muda de um cliente para outro fica AQUI.
//  Enquanto firebase.apiKey estiver vazio, o app roda em
//  MODO DEMONSTRAÇÃO (dados só neste navegador).
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  artistName: 'Sonata Strings',
  tagline: 'Violino para casamentos e eventos',

  // Login do app é por NOME DE USUÁRIO (sem e-mail).
  // Usuário do dono (o músico). Ninguém consegue tirar o acesso dele pelo app.
  ownerUser: 'sales',
  // Por dentro, o Firebase guarda o usuário como "usuario@sonata.invalid"
  // (domínio que não existe de propósito; nenhum e-mail é enviado).
  loginDomain: 'sonata.invalid',
  // E-mail que recebe aviso de mensagem nova
  notifyEmail: '',
  // WhatsApp do músico, só números com código do país (ex.: 14075551234)
  whatsapp: '',
  website: 'https://salesviolinista.com',
  instagram: 'sonatastrings_',
  city: 'Orlando, FL',

  // Carrossel do Instagram no site (behold.so ▸ crie um feed ▸ copie o Feed ID)
  beholdFeedId: '',
  // Foto do músico na seção "Sobre" do site (ex.: 'img/retrato.jpg')
  portraitPhoto: '',

  // Pixel do Meta (anúncios). O token da API de Conversões fica só no Cloudflare (secret META_TOKEN).
  metaPixel: '1983392706404253',

  // Microsoft Clarity (gravações de sessão e mapa de toques no chat). clarity.microsoft.com ▸ projeto ▸ Settings ▸ Overview ▸ Project ID
  clarityId: 'zu4tjkq58c',

  // Moeda da agenda
  currency: 'USD',

  // Worker do Cloudflare (tradução + push), sem barra no final
  // Worker sonata-chat (conta Cloudflare: flydroneprojects)
  workerUrl: 'https://sonata-chat.flydroneprojects.workers.dev',

  // Firebase ▸ Configurações do projeto ▸ Seus apps ▸ Web
  firebase: {
    apiKey: 'AIzaSyC8vaqCwA9LTt8oHSnKijzlkGrFMhYoVGQ',
    authDomain: 'sonata-strings.firebaseapp.com',
    projectId: 'sonata-strings',
    appId: '1:782869769878:web:57554ad502e1d309259cb7'
  },

  // EmailJS (opcional)
  emailjs: {
    serviceId: '',
    templateId: '',
    publicKey: ''
  }
};
