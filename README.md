# Sonata Strings: chat e agenda

- **`index.html`**: o site (inglês, português e espanhol). O botão "Reserve sua data" abre o chat.
- **`chat.html`**: o chat público. O cliente escreve no idioma dele e recebe as respostas traduzidas.
- **`admin.html`**: o app do músico (instalar na Tela de Início do iPhone), com Conversas, Agenda e Ajustes.
- **`worker/worker.js`**: o Worker do Cloudflare que faz a tradução e manda as notificações push.
- **`config.js`**: todas as chaves e dados do músico.
- **`theme.css`**: as cores e as fontes. Para trocar o tema, mexa só nesse arquivo.

Enquanto o `config.js` estiver sem as chaves do Firebase, o app roda em **modo demonstração**.

---

## 1. GitHub (site no ar)
1. github.com ▸ **+** ▸ *New organization* ▸ plano Free ▸ nome **sonata-strings**.
2. Dentro da organização, crie o repositório **sonata-strings.github.io** (público).
3. Suba todos os arquivos desta pasta, **menos a pasta `worker/`**.
4. *Settings ▸ Pages ▸ Branch: main / root ▸ Save.*
5. O chat fica em `https://sonata-strings.github.io/` e o app em `https://sonata-strings.github.io/admin.html`.

## 2. Firebase (banco de dados e login)
1. console.firebase.google.com ▸ *Adicionar projeto* ▸ **sonata-strings** (o Analytics pode ficar desligado).
2. **Build ▸ Firestore Database** ▸ Criar ▸ modo produção ▸ região `us-east1`.
3. Na aba **Regras**, cole o conteúdo de `firestore.rules` e clique em **Publicar**. O dono já vem como `sales@sonata.invalid`.
4. **Build ▸ Authentication** ▸ Começar ▸ ative **Anônimo** e **E-mail/senha**.
5. **Login por nome de usuário:** o app não usa e-mail. O usuário `sales` vira, por dentro, `sales@sonata.invalid`. Esse domínio não existe de propósito, e nenhum e-mail é enviado.
6. *Authentication ▸ Settings ▸ Domínios autorizados*: adicione `sonata-strings.github.io`.
7. *Configurações do projeto ▸ Seus apps ▸ Web (`</>`)*: copie `apiKey`, `authDomain`, `projectId` e `appId` para o `config.js`.

## 3. Cloudflare (tradução + push)
1. dash.cloudflare.com ▸ **Workers & Pages ▸ Create ▸ Worker** ▸ nome **sonata-chat** ▸ Deploy.
2. *Edit code*: apague tudo, cole `worker/worker.js` e clique em **Deploy**.
3. **Storage & Databases ▸ KV ▸ Create**: crie o namespace `sonata-subs`.
4. No Worker, em *Settings ▸ Bindings*:
   - **Workers AI** com o nome `AI`
   - **KV namespace** com o nome `SUBS`, apontando para `sonata-subs`
5. *Settings ▸ Variables and Secrets*:
   - `ADMIN_EMAIL`: `sales@sonata.invalid` (o login do dono)
   - `FIREBASE_API_KEY`: a mesma apiKey do Firebase
   - `ALLOWED_ORIGINS`: `https://sonata-strings.github.io`
   - `FIREBASE_PROJECT_ID`: `sonata-strings` (o projectId do Firebase)
6. Copie a URL do Worker (`https://sonata-chat.flydroneprojects.workers.dev`) para `workerUrl` no `config.js`.

As chaves de push (VAPID) são criadas sozinhas na primeira vez. A tradução usa o Workers AI, que tem uma cota grátis diária.

## 4. EmailJS (opcional)
Pode ser a mesma conta da Pie·Fection (o limite grátis é dividido) ou uma nova.
1. Crie um template com **To Email** = `{{to_email}}` e **Subject** = `{{subject}}`.
2. Corpo do template:
   ```
   {{message}}

   {{cta}} {{link}}
   ```
3. Copie o Service ID, o Template ID e a Public Key para o `config.js`, e coloque em `notifyEmail` o e-mail que deve receber os avisos.

Quem recebe e-mail:
- **O músico** recebe na primeira mensagem de cada conversa e, depois, no máximo um a cada 15 minutos por conversa.
- **O cliente** (se deixou e-mail) recebe quando o músico responde e ele não está com o chat aberto. É no máximo um a cada 10 minutos, já traduzido.

## 4b. Chat sem formulário e cliente que volta depois
- O chat abre direto na caixa de mensagem: nada para preencher antes de escrever.
- Depois da primeira mensagem aparece um cartão opcional: "Para não perder a resposta, deixe seu telefone" (no idioma do cliente), com **Salvar** e **Agora não**.
- No mesmo aparelho e navegador, a conversa continua sozinha. Em outro aparelho, quem salvou o telefone pode tocar em "Continuar conversa" e digitar o mesmo número; as conversas com o mesmo número aparecem juntas no app.
- No app do músico: **busca** em Conversas (nome, telefone ou mensagem) e, no menu ⋯ da conversa, **Dar nome ao cliente**, **Juntar com outra conversa** (para a mesma pessoa que voltou sem deixar número) e **Desfazer junção**.
- Por privacidade, o cliente não vê mensagens antigas num aparelho novo. O histórico completo fica só no app.

## 4c. Aba Clientes (lista estilo Todoist)
- Fica entre Conversas e Agenda, com quatro grupos: **Primeiro contato, Negociando, Fechado e Cancelado**.
- Cada conversa vira um cliente. Se ninguém mexeu, o app deduz a etapa: sem resposta = primeiro contato; já respondido ou com evento em negociação = negociando; evento confirmado = fechado.
- Tocar no círculo passa o cliente para a próxima etapa. Tocar no nome abre etapa, data de retorno e anotação.
- O **＋** adiciona cliente que chegou por telefone ou indicação. Se ele depois escrever no chat com o mesmo celular, junta tudo.
- O número vermelho na aba mostra quem está em primeiro contato ou com retorno vencido.

## 4c-2. Captação (aba)
- Aba **Captação**, entre Agenda e Ajustes. Períodos: Hoje, 7 dias, 30 dias, Tudo.
- **Funil:** abriram o chat → interagiram → mandaram mensagem → deixaram telefone → fecharam. Também mostra quantos saíram em menos de 4 s e quantos robôs foram filtrados.
- **Conversão** (interagiu → mensagem), **horário de pico**, tabela **por origem** (Anúncio Meta, Instagram, Facebook, Linktree, Site, Outros), **por anúncio** (nome da campanha e do anúncio vindos da UTM), gráfico **por dia** (ou por horário, em Hoje) e **idioma do celular**.
- O site e o chat gravam registros mínimos na coleção `visits` (página, origem, dia, idioma, etapa e, em anúncios, `cmp`/`ad` = utm_campaign/utm_content), sem dado pessoal. Código em `track.js`. A conversa também guarda `cmp`/`ad`.
- **Filtro de robôs:** cada abertura grava `open` (ou `bot`). Quando a pessoa toca, rola, digita ou fica 4 s na página, grava `human`. "Interagiram" = `human`; registros antigos, sem etapa, contam como interagiram.
- A origem é descoberta sozinha: UTM de anúncio, navegador do Instagram/Facebook, Linktree, site (`src=site`) ou direto. `?src=nome` força a origem.
- As regras do Firestore deixam qualquer um só **criar** esse registro (campos limitados) e só a equipe ler.
- Modelo de UTM para os anúncios (campo Parâmetros de URL do Meta): `utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}`

## 4c-3. Microsoft Clarity (gravações)
- `clarityId` no `config.js` liga o Clarity no chat (projeto "Sonata Chat"). Ele grava sessões e mapas de toque; o botão **Ver gravações no Clarity** fica no fim da aba Captação.
- As mensagens e a caixa de texto têm `data-clarity-mask`, então o conteúdo das conversas nunca aparece nas gravações. Cada sessão leva as etiquetas `origem`, `campanha` e `anuncio` para filtrar no Clarity.

## 4c-4. Mensagem de voz e idiomas do chat
- No chat, com a caixa de texto vazia, aparece o **microfone**. O cliente toca, fala até **3 minutos** e envia (ou toca na lixeira para cancelar). Ao chegar em 3:00, o áudio é enviado sozinho.
- O áudio fica no Firestore em pedaços de até 700 KB (`conversations/{id}/audio/{mensagem}_{n}`), sem precisar do Storage pago. Gravado em ~32 kbps (3 min ≈ 0,8 MB).
- O chat converte o áudio para WAV 16 kHz e manda ao Worker (`/transcribe`, Whisper do Workers AI). O texto é traduzido para português como as mensagens escritas. No app, o Sales vê o player, a transcrição em português e pode tocar em "ver original".
- O primeiro áudio conta como **Lead** no Meta, igual à primeira mensagem.
- Só o cliente manda áudio; as respostas do app continuam em texto, traduzidas.
- **Idiomas do chat (11):** inglês, espanhol, português, chinês, vietnamita, coreano, russo, crioulo haitiano, francês, italiano e alemão. O botão com o globo, no topo do chat, deixa o cliente escolher; a escolha fica salva no aparelho e as respostas passam a chegar nesse idioma.

## 4d. Google Agenda e iPhone
- Em *Ajustes ▸ Google Agenda e iPhone*, o músico toca em **＋ Google** (ou **＋ iPhone**) e confirma. A agenda do app aparece lá e se atualiza sozinha.
- O app manda os eventos para o Worker (rota `/cal/sync`), que publica um link secreto `.ics` (`/cal/<chave>.ics`). Valores não vão para lá.
- O Google atualiza agendas assinadas a cada algumas horas, podendo chegar a 24h (limite do Google); o iPhone, em minutos.
- **Do Google para o app:** no mesmo cartão, toque em ＋ Conectar agenda e cole o "Endereço secreto no formato iCal" (no computador: Configurações e compartilhamento ▸ Integrar agenda). Dá para conectar até 8 agendas (pessoal, família…), cada uma com nome e cor. Os compromissos aparecem na Agenda do app na cor de cada agenda, só para consulta, e entram no aviso de "dia ocupado". **Trazer para o app** transforma um deles em evento completo.
- O Worker guarda os endereços (`/gcal/set`, `/gcal/clear`; o link secreto nunca volta para o app) e entrega a agenda ao app (`/gcal/raw`); quem lê e entende o .ics é o `gcal.js`, no próprio app. Só administradores veem a agenda do Google.
- O código do Worker também fica no repositório como `worker.js`, só como cópia de segurança.

## 4e. Puxar para atualizar
- No app, com a tela no topo, puxe para baixo e solte: aparece um círculo dourado girando e o app recarrega já com a versão mais nova, na mesma aba. Não funciona com uma conversa ou uma janela aberta.

## 4f. Meta (anúncios): Pixel + API de Conversões
- `metaPixel` no `config.js` liga o Pixel no chat. Eventos: **PageView** (abriu), **Lead** (primeira mensagem), **Contact** (deixou o telefone). Cada um vai pelo navegador e pelo Worker (`/meta`) com o mesmo `event_id`, sem contar em dobro.
- Quando o cliente vira **Fechado** (pela aba Clientes ou por evento confirmado ligado à conversa), o app manda **Purchase** pelo Worker (`/meta/close`), uma vez por cliente, com o valor do evento se houver.
- O token da API de Conversões fica **só** no Cloudflare, como secret `META_TOKEN` (Worker ▸ Settings ▸ Variables and Secrets). Opcional: `META_TEST_CODE` para a tela de teste do Gerenciador de Eventos.
- Telefone e id do cliente vão criptografados (SHA-256). O chat mostra um aviso curto sobre cookies e medição do Meta.
- Links de anúncio com UTM (`utm_campaign`…) aparecem na Captação como **Anúncio Meta**.

## 5. Equipe e perfis
- **Dono** (o músico, o e-mail do `adminEmail`): vê e edita tudo e nunca pode ser removido.
- **Administrador**: vê e edita tudo, inclusive valores e equipe.
- **Só consulta**: vê a agenda e as conversas, mas não edita nem responde. Os valores aparecem como ••••. Ele continua vendo se está pago ou se o sinal está pendente.

Os valores ficam numa coleção separada (`finance`), que o Firestore só entrega para administradores. Quem é "só consulta" nem recebe esses números no celular.

**Os dois logins já criados (o do músico e o seu):**
1. *Authentication ▸ Users ▸ Adicionar usuário*:
   - Dono: e-mail `sales@sonata.invalid` + a senha dele (no app ele entra com o usuário **sales**)
   - Você: e-mail `douglas@sonata.invalid` + a sua senha (no app você entra com **douglas**)
2. *Firestore ▸ Iniciar coleção* `team` ▸ ID do documento = `douglas@sonata.invalid`, com os campos:
   - `email` (string) = `douglas@sonata.invalid`
   - `name` (string) = Douglas
   - `role` (string) = `admin`
   - `active` (boolean) = `true`

O músico não precisa de documento: ele é o dono pelas regras.
Quando terminar os ajustes, ele vai em *Ajustes ▸ Equipe*, toca no seu nome e muda para **Só consulta** (ou **Desativar acesso**). A partir daí, a sua senha não vê mais nenhum valor.
Observação: as contas do GitHub, do Firebase e do Cloudflare continuam no seu nome. Se ele quiser controle total, depois dá para adicionar o e-mail dele como proprietário do projeto no Firebase.

**Esqueceu a senha?** Como não tem e-mail, não existe "link de recuperação".
- Se a pessoa lembra a senha atual, ela troca sozinha em *Ajustes ▸ Minha conta ▸ Trocar minha senha*.
- Se esqueceu: no Firebase, *Authentication ▸ Users*, apague o login dela e crie de novo com o mesmo `usuario@sonata.invalid` e uma senha nova. O perfil dela na equipe continua igual.

## 6. Site e domínio (salesviolinista.com)
O site é o `index.html`, em inglês, português e espanhol, com botão pra trocar o idioma. Todos os botões "Reserve sua data" abrem o `chat.html` já no idioma escolhido.
1. **Domínio:** no GitHub, em *Settings ▸ Pages ▸ Custom domain*, coloque `salesviolinista.com` e salve.
2. No site onde o domínio foi registrado, crie os registros DNS:
   - 4 registros **A** para `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - 1 registro **CNAME** para `www` → `sonata-strings.github.io`
3. Depois que o DNS propagar (pode levar algumas horas), marque **Enforce HTTPS** no GitHub Pages.
4. No Firebase, em *Authentication ▸ Domínios autorizados*, adicione `salesviolinista.com`.
5. No Cloudflare, acrescente `https://salesviolinista.com` em `ALLOWED_ORIGINS`, separado por vírgula.
6. **Carrossel do Instagram:** em behold.so, conecte o Instagram dele. A conta precisa ser profissional (criador ou empresa). Crie um feed com o layout de carrossel e cole o Feed ID em `beholdFeedId` no `config.js`. Enquanto estiver vazio, o site mostra cartões que levam pro Instagram.
7. **Foto do músico:** coloque uma foto em `img/` e o caminho em `portraitPhoto` no `config.js` (ex.: `'img/retrato.jpg'`).
8. Os textos do site são um rascunho. Revise com ele, principalmente a parte "Sobre" e o repertório.

## 7. No iPhone do músico
1. Abra `https://sonata-strings.github.io/admin.html` no **Safari** e faça login.
2. Toque em **Compartilhar ▸ Adicionar à Tela de Início**.
3. Abra pelo ícone ▸ **Ajustes ▸ Ativar notificações**, depois **Enviar teste**.
4. Em *Ajustes ▸ Seu link de atendimento*, use **Copiar** e cole no Linktree ou na bio do Instagram.
