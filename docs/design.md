# Design do Moodômetro: estado registrado

> Leia este arquivo antes de abrir o Figma. Só consulte o Figma para nós que mudaram.
> Última leitura do Figma: **2026-12-14** (metadata das 3 páginas, variáveis da tela Hoje, screenshot só do Perfil).

## Telas atuais no Figma (2026-12-16)

As seções **"App atual · …"** são geradas a partir do app em modo demo, por um plugin local, sem MCP e sem custo:

- Página iPhone 16: 12 telas em Lavanda, e 5 telas em cada um dos outros temas (Algodão, Brisa, Mocha).
- Página Moto Edge 60 Pro: 12 telas em Lavanda.
- Página Componentes: 20 componentes e as cores dos 4 temas (coleções de variáveis "Moodômetro · <tema>").
- Pra atualizar: rodar `~/OpenBot/Agents/agent-27a33149-83d9-45e8-a938-72598bf056b5/figma-sync/sync.sh` e, no Figma,
  Plugins > Desenvolvimento > "Moodômetro: atualizar telas".
- Cada atualização refaz as seções "App atual": não editar à mão dentro delas.
- As telas fora dessas seções são as antigas. A lista "Onde o Figma e o código divergem", mais abaixo, fala só das antigas.

## Limite do Figma MCP

A conta está no plano **Starter com assento View**. O limite de chamadas do MCP é muito baixo:
na leitura de 2026-12-14 ele estourou depois de ~6 chamadas. Por isso:

- Não pedir screenshot de todas as telas de uma vez. Pedir só o nó que mudou.
- `get_metadata` de uma página inteira custa 1 chamada e traz todos os nodeIds (já estão abaixo).
- Escrever no Figma (`use_figma`) não foi testado e provavelmente exige assento de edição.

## Arquivo

- Nome: Moodômetro — Telas mobile
- fileKey: `3qEnJxMkFS0WXE9DIeGNwD`
- URL: https://www.figma.com/design/3qEnJxMkFS0WXE9DIeGNwD/

| Página | nodeId | Conteúdo |
|---|---|---|
| Componentes | `0:1` | Biblioteca (carinhas, botão, chip, campo, barras, cards) |
| iPhone 16 | `2:2` | 7 telas, 393 de largura |
| Moto Edge 60 Pro | `2:3` | As mesmas 7 telas, 412 de largura |

## Telas

| Tela | iPhone (nodeId) | Android (nodeId) | Código |
|---|---|---|---|
| Entrar | `9:482` | `9:1218` | `src/app/pages/login.page.ts` (rota `/entrar`) |
| Hoje | `9:540` | `9:1271` | `src/app/pages/hoje.page.ts` (`/hoje`) |
| Pessoas | `9:686` | `9:1416` | `src/app/pages/pessoas.page.ts` (`/pessoas`) |
| Pessoa (com rolagem) | `9:815` | `9:1543` | `src/app/pages/pessoa.page.ts` (`/pessoas/:id`) |
| Convidar | `9:954` | `9:1680` | `src/app/pages/convidar.page.ts` (`/convidar`) |
| Aceitar convite | `9:1024` | `9:1749` | `src/app/pages/convite.page.ts` (`/convite/:code`) |
| Perfil (com rolagem) | `9:1079` | `9:1799` | `src/app/pages/perfil.page.ts` (`/perfil`) |

A casca com a barra de abas é `src/app/pages/shell.page.ts`.

Diferenças entre as plataformas no Figma: no Android o título fica numa "barra superior" de 56,
a tela Pessoas usa um FAB estendido "Adicionar pessoa" (`9:1539`) no lugar do botão no fim da lista,
e a barra inferior é a "Android / Barra de navegação" (104 de altura).

## Componentes

| Figma | nodeId | Variantes | Código |
|---|---|---|---|
| Carinha | `3:59` | Humor = alegre `3:24`, choroso `3:29`, cansado `3:35`, carente `3:40`, irritado `3:47`, animado `3:54` | `src/lib/ui/mood-icon/` |
| Botão | `3:72` | Tipo primary / secondary / ghost × Estado normal / desabilitado | `src/lib/ui/button/` |
| Chip | `3:77` | padrão `3:73`, selecionado `3:75` | `src/lib/ui/chip/` |
| Campo | `3:91` | padrão `3:78`, foco `3:82`, erro `3:86` | classe `.mm-input` em `src/styles.scss` |
| Card de humor | `5:16` | padrão `5:2`, selecionado `5:9` | `src/lib/ui/mood-card/` e `mood-picker/` |
| Card de pessoa | `5:47` | com humor `5:17`, sem humor `5:33`, convite pendente `5:40`; foto de perfil ao lado do nome quando tem | `src/lib/ui/person-card/` |
| Barrinha | `5:48` | | `src/lib/ui/want-slider/` |
| Pílula de vontade | `5:55` | | `.want-pill` em `pessoa.page.ts` |
| Seção íntima | (frame `9:899` na tela Pessoa) | | `src/lib/ui/private-section/` |
| iOS / Barra de abas | `4:141` | Ativa = Hoje / Pessoas / Convidar / Perfil | `src/lib/ui/tab-bar/` |
| Android / Barra de navegação | `4:266` | idem | `src/lib/ui/tab-bar/` |
| iOS / Barra de status, Indicador de início | `4:2`, `4:29` | | só moldura, sem código |
| Android / Barra de status, Barra de gestos | `4:18`, `4:31` | | só moldura, sem código |

## Tokens no Figma (variáveis lidas na tela Hoje; ainda no tema antigo, Latte)

| Variável | Valor | Token no código |
|---|---|---|
| `mm/bg` | `#eff1f5` | `--mm-bg` |
| `mm/surface` | `#e6e9ef` | `--mm-surface` |
| `mm/card` | `#fbfbfd` | `--mm-surface` |
| `mm/card-border`, `mm/border` | `#ccd0da` | `--mm-border` |
| `mm/border-strong` | `#acb0be` | `--mm-border-strong` |
| `mm/text` | `#4c4f69` | `--mm-text` |
| `mm/text-muted` | `#6c6f85` | `--mm-text-muted` |
| `mm/primary` | `#8839ef` | `--mm-primary` |
| `mm/primary-soft` | `#8839ef1f` | não existe no código |
| `mm/on-primary`, `mm/on-mood` | `#eff1f5` | `--mm-on-primary`, `--mm-on-mood` |
| `mm/mood/alegre` | `#df8e1d` | `--mm-mood-alegre` |
| `mm/mood/choroso` | `#1e66f5` | `--mm-mood-choroso` |
| `mm/mood/cansado` | `#8c8fa1` | `--mm-mood-cansado` |
| `mm/mood/carente` | `#ea76cb` | `--mm-mood-carente` |
| `mm/mood/irritado` | `#d20f39` | `--mm-mood-irritado` |
| `mm/mood/animado` | `#40a02b` | `--mm-mood-animado` |
| `radius/sm`, `radius/md`, `radius/pill` | 10, 16, 999 | `--mm-radius-*` |
| `space/20` | 20 | `--mm-space-5` |

Estilos de texto no Figma:

| Estilo | Fonte |
|---|---|
| Título grande | Fredoka SemiBold 32 / 38 |
| Corpo | Nunito Regular 16 / 22 |
| Rótulo | Nunito Bold 15 / 20 |
| Legenda | Nunito SemiBold 13 / 18 |
| Sobrelinha | Nunito ExtraBold 12 / 16 |

## Tokens no código

- Fonte da verdade: `src/lib/styles/_tokens.scss`, aplicado em `src/styles.scss`.
- Componentes só usam `--mm-*`. As cores cruas `--ctp-*` (Catppuccin) só existem no Mocha.
- Tema: `src/app/core/theme.service.ts` (lista `THEMES`) grava `data-theme` no `<html>` e atualiza
  a `meta[name=theme-color]`. Valores: `lavanda` (claro padrão), `algodao`, `brisa`, `mocha` (escuro).
  Quem tinha `latte` salvo cai em `lavanda`. O seletor fica no Perfil.
- Fontes: Fredoka (títulos, peso 500) e Nunito (corpo), via Google Fonts em `src/index.html`.
- Escalas: texto 13 / 14 / 16 / 22 / 30, espaço 4 a 32, página com margem e respiro de 24px,
  raio 14 / 22 / pill, toque 44px.
- Texto de campo (`.mm-input`) nunca abaixo de 16px: com menos, o iPhone amplia a tela ao tocar no campo e ela continua ampliada.

### Temas claros (implementados em 2026-12-14)

| Token | Algodão | Brisa | Lavanda |
|---|---|---|---|
| `--mm-bg` | `#FFF8F2` | `#F3FAF8` | `#F8F5FF` |
| `--mm-surface` (cards) | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--mm-surface-raised` (chips, botão secundário) | `#FCEDE3` | `#E2F3EF` | `#EEE8FB` |
| `--mm-border` | `#F0DDD0` | `#CFE6E0` | `#DFD6F3` |
| `--mm-border-strong` | `#E2C9BA` | `#B5D6CE` | `#C9BCE8` |
| `--mm-text` | `#4A4356` | `#34474D` | `#443F5C` |
| `--mm-text-muted` | `#6C6378` | `#5B7078` | `#686280` |
| `--mm-primary` (pastel) | `#FFD3C2` | `#BFE6DC` | `#DCCDFB` |
| `--mm-on-primary` | `#6B2F1B` | `#14493F` | `#40297A` |
| `--mm-accent` e `--mm-primary-strong` | `#A54A28` | `#1F7566` | `#6B46C1` |

Humores (iguais nos três claros): alegre `#FFE8A3`, choroso `#CFE3FF`, cansado `#E3E1EA`,
carente `#FFD5E8`, irritado `#FFCDC7`, animado `#CDF0D0`. Humor criado pelo usuário usa `--mm-primary`.

Regras do visual:

- A primária é pastel com texto escuro (`--mm-on-primary`). Traços e indicadores (barrinha, rádio,
  foco, links pequenos) usam `--mm-primary-strong`.
- Cards se separam do fundo por sombra (`--mm-shadow-sm`, `-md`, `-up`) e `--mm-card-border` é
  transparente. No Mocha as sombras são `none` e `--mm-card-border` volta a ser uma borda.
- Texto secundário (`--mm-text-muted`) nunca vai sobre pastel de humor: cai para até 3,6:1.
  Todo o resto do texto passa no AA (4,5:1) nos três temas.
- Botões são pílula. Chips têm fundo suave sem borda; selecionado usa a primária.

## Onde o Figma e o código divergem (2026-12-14)

1. **Carinhas.** O Figma usa carinhas desenhadas (círculo na cor do humor com rosto branco).
   O código já usa **emoji nativo do sistema** em `mm-mood-icon` (😊 😢 😴 🥺 😠 🤩), com foto do usuário
   no lugar quando existe. O Figma é que está desatualizado.
2. **Barra de abas.** Igual na ideia: ícone de linha com o rótulo pequeno embaixo. No código a aba ativa tem uma pílula na cor
   primária atrás do ícone, e Pessoas mostra o número de pedidos recebidos (o Figma não tem o contador).
3. **Tema no Perfil.** Figma tem três chips (Sistema, Latte, Mocha). O código tem dois botões (Latte, Mocha).
4. **Meus humores.** Figma mostra uma lista num card com "Renomear" e seta. O código mostra uma linha
   com campo de texto por humor.
5. **Cards.** Figma usa `mm/card` `#fbfbfd` (quase branco). O código usa `--mm-surface` `#e6e9ef`.
6. **Cores.** O Figma ainda está no Latte (Catppuccin). O código usa os temas Algodão, Brisa e Lavanda.

## Mural do casal (implementado em 2026-12-14)

- Só existe em relação "namoro" confirmada pelos dois; usa a mesma trava da parte íntima.
- Tela: `mm-mural` (`src/lib/ui/mural/`) dentro de `pessoa.page.ts`, logo abaixo do card da pessoa.
  Sem namoro confirmado aparece só um aviso.
- Conteúdo: texto de até 280 caracteres (emoji vai no próprio texto), uma foto, ou os dois.
  Recado não se edita: posta ou apaga. Só o autor apaga.
- Foto: JPEG quadrado de 360px em data URL de até 32.000 caracteres (`MURAL_PHOTO_*` em `types.ts`),
  guardada dentro do próprio documento, sem Storage. `fileToPhoto` baixa a qualidade até caber.
- Dados: `connections/{a_b}/mural/{postId}` com `author`, `text`, `photo` (opcional), `createdAt`. O app escuta os 30
  mais novos (`MURAL_PAGE`). No modo demo fica em `murals` no localStorage.
- Regras em `firestore.rules` (bloco `mural`), com 10 testes em `tests/firestore.rules.test.ts`.
  Para rodar: `JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=$JAVA_HOME/bin:$PATH npm run test:rules`.
- Ao desfazer a conexão o app apaga os recados de quem desfez. Os da outra pessoa ficam no banco,
  ilegíveis, e voltariam a aparecer se os dois se reconectassem como namoro.
- Emoji em destaque: opcional, escolhido numa fileira de 6 no compositor, aparece grande no recado.
  Campo `emoji` (até 16 caracteres). Um recado pode ser só o emoji.
- Reação: quem recebeu o recado toca em "Amei" (💜) pra pôr ou tirar; quem escreveu vê "Fulano reagiu".
  Campo `reaction` no próprio recado. É a única edição que as regras deixam, só pra outra pessoa e só
  com o mural aberto. O protótipo guardava as reações num mapa à parte; aqui o recado é um documento
  por recado, então a reação mora nele.

## Mural da amizade (implementado em 2026-12-17)

- Cada amizade confirmada pelos dois tem o seu mural, só entre aquelas duas pessoas, com o mesmo que o do casal: texto, foto,
  emoji, desenho, reação, apagar o seu e denunciar. Mesmo componente (`mm-mural`) e mesma tela.
- Dados: `connections/{a_b}/friendship/wall/mural/{postId}`, separado do mural do casal. Recado antigo é do casal sem precisar
  de marca, e a busca por autor que apaga a conta (`collectionGroup('mural')`) já acha os dois.
- Quem garante é a regra do banco, não a tela:

| Relação | Recados do namoro | Recados da amizade |
| --- | --- | --- |
| Amizade confirmada | fechados | lê, escreve, reage |
| Namoro confirmado | lê, escreve, reage | lê e reage; recado novo vai pro do casal |
| Mudança esperando o outro confirmar | fechados | fechados |

- Widget, tela de bloqueio, sininho e modo janela continuam só do casal. Recado da amizade (`friend`) nunca vai pra lá, nem
  depois de virar namoro.
- Leituras: um listener a mais por pessoa confirmada. Até a tela da pessoa abrir, ele traz só os recados da última semana (o que as
  Novidades mostram). Abriu a tela, troca pelos 30 mais novos (`Backend.openMural`).
- Desenho vence em 30 dias nos dois murais: some da tela, e o primeiro app dos dois que o encontrar apaga do banco.

## Novidades na tela Pessoas (implementado em 2026-12-16)

- `mm-feed` (`src/lib/ui/feed/`): cards de 232px lado a lado, que rolam na horizontal até as bordas da tela. Fica
  depois dos pedidos recebidos. Tocar num card abre a pessoa.
- Conteúdo: o último humor de cada pessoa e os recados que o par e os amigos deixaram no mural, do mais novo pro mais antigo.
  Entra só o que tem até 7 dias, no máximo 12 cards. Os meus recados não aparecem.
- Sai de `DataService.feed`, com o que já está carregado: nenhuma leitura nova no banco e nenhuma regra nova.
- Reação não entra: o banco não guarda a hora dela.
- Também entram os avisos do último Salvar de cada pessoa (seção abaixo).

## Botão Salvar e avisos (implementado em 2026-12-16)

- Na tela Pessoa nada é enviado enquanto a pessoa mexe. A mudança fica num rascunho e aparece uma barra fixa
  "Descartar / Salvar" acima das abas. Voltar ao valor de antes esconde a barra. Sair sem salvar pede confirmação.
- Cada Salvar grava, junto com os valores, a lista `changed` (o que mudou agora). É dela que saem os avisos:
  - barrinhas: "Mudou o que quer hoje", com os nomes e as setas;
  - parte íntima: só "Abre pra ver, é só de vocês dois". O card nunca diz o que mudou;
  - coisinhas: "Contou uma coisinha". Apagar uma coisinha não gera aviso.
- Fica guardado só o último Salvar de cada tipo: não existe histórico.
- Sem internet, o Salvar guarda no aparelho e envia depois. Com rede ruim, espera 6 segundos e faz o mesmo.
  Se o banco recusar, o rascunho continua na tela.
- O aviso aparece dentro do app. Aviso com o app fechado (push) precisa de Cloud Functions (plano Blaze).

## Coisinhas do casal (implementado em 2026-12-16)

- `mm-couple-facts` (`src/lib/ui/couple-facts/`), na tela Pessoa, abaixo do modo janela. Só em namoro confirmado pelos dois.
- Oito campos (`FACTS` em `types.ts`): cor, série, filme, música, comida, doce, roupa e calçado, presente. Até 80 caracteres.
  Cada pessoa preenche as suas; a outra só lê. Usa o mesmo Salvar.
- Dados: `connections/{a_b}/facts/{uid}`. Desfazer a conexão, bloquear ou excluir a conta apaga as dos dois.
- **Ordem pra publicar:** primeiro as regras (`npm run deploy:rules`), depois o app. Com as regras antigas o app novo não
  consegue salvar nem desfazer conexão. As regras novas continuam aceitando o app antigo.

## Abertura animada (implementada em 2026-12-16)

- O rosto do ícone é o botão de um medidor: os seis humores saem de trás dele e o ponteiro para no "alegre".
- HTML e CSS ficam em `src/index.html`, pra pintar antes do app carregar. `src/app/core/splash.ts` decide a saída:
  no mínimo 1,15 s, e nunca mais de 5 s depois que o app carregou (12 s se ele nem chegar).
- Segue o tema salvo. Com movimento reduzido mostra só o quadro final, por 0,4 s.
- Cor e rosto estão repetidos no Android (`values/splash.xml`, `values-night/splash.xml`, `drawable/splash_icon.xml`):
  mudou num lugar, muda no outro. A parte nativa segue o claro/escuro do aparelho, não o tema salvo no app.

## Puxar para recarregar (2026-12-17, pedido do Ruan)

- Hoje, Pessoas e a página de cada pessoa (com o mural). Puxar do topo faz descer um cartão com o medidor da abertura em 0,4 do tamanho (`mm-pull-refresh`, em `src/lib/ui/pull-refresh/`, ligado no `shell.page.ts`).
- Puxando, o ponteiro sai do "choroso" e anda até o "alegre". A carinha que fica embaixo dele acende. No "alegre" (80 px de puxada, já com a resistência), o 😊 cresce um pouco: soltar ali recarrega. Soltar antes, o cartão só volta.
- Recarregando, o ponteiro varre as carinhas (900 ms em cada sentido). Quando chega, ele para no "alegre" por 0,3 s e o cartão sai em 180 ms (encolhe para 0,9 e some). Se falhar ou passar de 8 s, o cartão sai e aparece o aviso "Não deu para atualizar agora. Tenta de novo daqui a pouco.".
- A tela não desce junto: o cartão passa por cima. Assim a barra de Salvar presa embaixo não pula.
- O gesto só começa com a página no topo, de cima para baixo. Não conta quando o toque começa no desenho, nas barrinhas, num campo de texto ou num diálogo, nem quando o dedo vai mais para o lado (novidades). Com teclado aberto, fica desligado.
- O "puxar" do próprio Chrome no Android (que recarregaria a página toda) fica desligado nessas telas (`overscroll-behavior-y: contain`).
- Movimento reduzido: o cartão aparece e some no lugar, sem deslizar, com o ponteiro parado no "alegre".
- O que recarrega: `DataService.refresh()`, do Moodômetro Dev. Até ela existir, `core/refresh.ts` espera 0,6 s e resolve (os dados já chegam sozinhos pelo banco).

## Carinha diz "sim" ou "não" ao escolher o humor (2026-12-17, pedido do Ruan)

- No `mm-mood-card`, no lugar da reboladinha: humor bom (alegre, animado, carente) balança a cabeça para cima e para baixo; humor ruim (choroso, cansado, irritado), de um lado para o outro. A lista é `MOOD_NOD` em `src/lib/ui/mood.ts`. Humor criado pelo usuário continua com a reboladinha.
- 560 ms, giro em 3D (`perspective`, `rotateX` ou `rotateY`) com o eixo no "pescoço" (75% da altura), um leve crescer no começo e uma inclinação pequena no "não": parece cabeça, não a carinha deslizando.
- Só no toque, nunca ao abrir a tela. Movimento reduzido: sem balanço.

## Motions aprovados na página de motions (2026-12-17, "Perfeito gostei tudo e assim")

- Token novo `--mm-spring` (mola que passa um pouco do ponto e volta). Usar só no que a pessoa segura e solta.
- Barrinha (`mm-want-slider`):
  - Ao segurar, a bolinha cresce 1,22× com mola e um balão escuro mostra a palavra (Bem menos, No meio, Mais…) em cima dela. O balão é `aria-hidden`, porque o leitor de tela já lê o `aria-valuetext`.
  - O preenchimento vai de 55% a 100% da `--mm-primary-strong`, conforme o valor. Começa em 55% e não no pastel puro, que some na trilha.
  - Num toque que pula, a barrinha desliza em 320 ms (`@property --mm-v`, em `styles.scss`).
  - Segurar (`held`) é diferente de arrastar (`drag`): só ao arrastar o preenchimento segue o dedo sem atraso. Sem isso, o toque simples pulava.
  - Movimento reduzido: a regra geral não alcança a bolinha nativa (`::-webkit-slider-thumb`). O componente desliga a transição dela à parte, com uma regra para cada navegador.
- Desenho que se desenha (`mm-drawing [draw]`): só para quem recebeu, e só na primeira vez que vê.
  - Traço por traço, cada um pelo seu tamanho, no máximo 1,5 s no total.
  - A lista do que já foi visto guarda só uma impressão curta de cada desenho (`mm-drawings-seen`, últimos 60).
- Recado no mural (`post-space.ts`): o novo abre o lugar dele em 240 ms e o apagado fecha em 180 ms. A primeira leva da lista aparece parada.
  - É feito em JS, porque o balão não tem altura fixa. Por isso checa o movimento reduzido na mão: a regra global de CSS não alcança.
- Bolinhas ao escolher o humor (`mm-mood-card`): 8 bolinhas saem da carinha junto com o "sim"/"não", em 420 ms.
  - Uma sim, uma não, na `--mm-primary-strong` e num tom escuro do humor, porque o humor puro é pastel.
- Tema em círculo (`ThemeService.pick`, `data-mm-vt` em `styles.scss`): o tema novo se espalha a partir da bolinha tocada, em 460 ms.
  - A barra de abas entra no círculo junto.
  - Sem View Transitions ou com movimento reduzido, troca na hora.
- ✓ do "Compartilhado" (Hoje): o ✓ se desenha em 320 ms em vez de só aparecer.
- Segurar para confirmar (`mm-hold-button`), em "Desfazer conexão". Antes, era um toque só, sem pergunta nenhuma.
  - Encher leva 1,5 s. Toque curto avisa "Segure até encher".
  - Teclado e leitor de tela confirmam pela janela de sempre.
  - Movimento reduzido: enche em 3 degraus.
  - "Excluir conta" ficou como está, porque já pede a senha.
- Recados antigos sobem ao rolar (`animation-timeline: view()`). Navegador sem suporte mostra como sempre.
- Foto de perfil nova entra com desfoque (`mm-avatar`), só quando a foto troca com a tela aberta, inclusive a primeira (de só a inicial para foto). A classe `fresh` fica no próprio `mm-avatar`.
- Cartão do convite vira e mostra o link (Pessoa, convite pendente), uma vez ao abrir, com mola.
  - Não esconde o link atrás de um toque, como na página de motions: ali seria um passo a mais para copiar.

## Movimento

- O que a pessoa toca o tempo todo (abas, botões, chips) anima em até 200 ms; a pílula da aba leva 240 ms.
- Entrada e saída começam rápido e terminam devagar (`--mm-ease`), nunca o contrário.
- Nada nasce do tamanho zero: começa em 0,9 e transparente. Exceção: a abertura animada.
- `:hover` só dentro de `@media (hover: hover)`, senão a cor fica presa depois do toque no celular.
- Movimento reduzido desliga tudo.
- Toque: peça pequena (botão, chip, carinha, reação) encolhe pra `--mm-press` (0,96); peça da largura da tela (cartão, botão inteiro) pra `--mm-press-wide` (0,98). Exceção: o ícone da aba encolhe pra 0,88, porque só ele se mexe.
- O que entra animado também sai animado, e a saída é mais curta (`--mm-duration`) que a entrada (200 ms): aviso, barra de salvar, campo "Seu nome", diálogo de denúncia.
- Botão principal preso acima das abas usa `.mm-action-bar`. Enquanto ele está na tela, o aviso sobe (`--mm-toast-lift`) e nunca cobre o botão.
- Abrir uma tela de dentro (Pessoas → Pessoa, Pessoa → modo janela, Perfil → Excluir conta) desliza ela inteira por cima, da direita, em 320 ms; a tela de fora recua 25% e esmaece. Voltar é o contrário, em 260 ms. As telas que deslizam (esta e a troca de aba) são a exceção ao teto de 200 ms: atravessam a tela toda. As abas ficam paradas; só quando um dos lados não tem barra (modo janela, Excluir conta) ela desliza junto com a tela dela (lista `NO_TABS`). O sentido é decidido em `core/nav-transition.ts` (lista `PARENT`).
- Trocar de aba desliza a tela nova por cima da atual, que fica parada embaixo, em 280 ms: mais curto que abrir uma tela de dentro, porque se troca de aba o tempo todo, mas dá pra ver a tela chegando. Ela vem do lado em que a aba está na barra: Hoje → Pessoas entra da direita, Pessoas → Hoje entra da esquerda. A página de uma pessoa conta como aba Pessoas. A barra de abas não desliza nem pisca, e aceita toque durante o movimento: tocar em outra aba no meio troca na hora pra ela. A ordem das abas está em `core/nav-transition.ts` (lista `TABS`) e tem que ser a mesma de `shell.page.ts`. Pedido do Ruan em 16/12/2026; antes a troca de aba era seca.
- O movimento é o mesmo no site, no Android e no iPhone porque é feito em CSS (View Transitions), não pela animação do sistema. O gesto de voltar do Safari já anima sozinho, e aí o app não anima por cima. Onde o WebView não tem View Transitions (iPhone abaixo do iOS 18), a tela troca seca.
- Quem tem nome próprio na transição (`view-transition-name`, hoje a barra de abas e o aviso) não pode ter sombra saindo da própria caixa: no WebKit do iPhone a imagem dele sai cortada durante o deslize (a barra ficava uns 28 px mais curta à direita e embaixo). Por isso a sombra de cima da barra de abas é o degradê `--mm-shadow-up-fade`, desenhado dentro da caixa `.tabs` do `shell.page.ts` (26 px a mais no topo, sem pegar toque), e o `box-shadow` do `mm-tab-bar` fica desligado ali. Visualmente é a mesma sombra. Conferido no Safari do simulador (iOS 27.3) em 16/12/2026.
- Confirmação acontece onde a pessoa tocou: "Compartilhado" aparece no próprio botão, o coração do "Amei" pula uma vez. Aviso solto fica pra erro e pra o que não tem botão por perto.

## Carregando: blocos no lugar do conteúdo (implementado em 2026-12-16)

Pedido do Ruan: as coisas "apareciam" na tela. Agora o que depende do banco tem um bloco cinza no lugar, do mesmo tamanho, até chegar.

- Peça: `mm-skeleton` (`src/lib/ui/skeleton`), formas `line` (linha de texto, ocupa a altura da linha em volta), `pill`, `block`, `circle`. Cor `--mm-skeleton`, brilho `--mm-skeleton-shine` (os 4 temas). `mm-skeleton-group` avisa o leitor de tela uma vez só ("Carregando…"); os blocos ficam escondidos dele.
- Só aparece se demorar: o bloco fica invisível por 150 ms (`SKELETON_DELAY_MS`) e aí surge em 120 ms. O espaço já está guardado desde o primeiro quadro. O que chega antes disso entra direto, sem animação nenhuma.
- Quando o bloco chegou a aparecer, o conteúdo entra em 180 ms (`.mm-arrive`, só opacidade). Quem cuida disso é `pending()`.
- Chegadas próximas entram juntas: depois que a lista chega, a tela espera até 400 ms (`ARRIVE_TOGETHER_MS`) por nomes, humor e novidades, pra mostrar tudo de uma vez em vez de um pedaço por vez empurrando o resto. Passou disso, mostra o que tem e o resto fica em bloco. Quem cuida é `together()`. Os dois tempos foram ajustados só na rede lenta de mentira; falta medir com rede de verdade.
- O que não depende do banco aparece na hora: título, opções de humor, campo do recado, barra de abas, botão de voltar, campo de escrever no mural.
- Seção que pode nem existir (pedidos, Novidades, "O que fulano quer hoje", o aviso de pedido em Hoje) não guarda lugar. Se chega depois de a tela já estar à vista, abre o espaço em 240 ms (`.mm-grow-in`) em vez de pular.
- Tamanhos: o cartão de pessoa em bloco tem 104 px, igual ao cartão com humor e hora. Cartão com assunto tem 125 px e sem humor 94 px: esse resto de diferença fica.
- Privacidade: enquanto o humor não chega, o cartão não diz "Ainda não marcou". E "não marcou" e "não me deixou ver" são idênticos na tela, em bloco e depois dele.
- Barrinhas e coisinhas não dão pra editar enquanto não chegam (escolha de clareza; o salvamento já é seguro sem isso).
- Num deslize de tela o bloco aparece na hora, sem a espera: a tela nunca entra vazia pra encher no meio.
- Movimento reduzido: o bloco fica parado, sem o brilho; a espera de 150 ms continua.
- Pra ver: no modo demo em desenvolvimento, `localStorage.setItem('mm.dev.atrasos', '{"me":1500,"name":2500,"status":4000,"wants":3000,"facts":3500,"mural":5000,"requests":3000}')` e recarregar; `removeItem` pra desligar. Histórias em "UI/Skeleton" no Storybook.

## Foto no lugar do emoji do humor (implementado em 2026-12-16)

Pedido do Ruan: usar uma foto minha em cada humor, e a outra pessoa ver essa foto.

- Onde escolhe: Perfil, "Meus humores". Tocar na carinha abre a galeria (ou a câmera, no celular); "Remover foto" volta pro emoji. A carinha tem 44 px de toque e um selinho de câmera no canto pra mostrar que dá pra tocar.
- Onde aparece: opções de humor em Hoje, cartão da pessoa (Pessoas e Pessoa), Novidades, modo janela e Perfil. Sempre a mesma peça, `mm-mood-icon`, que mostra a foto de `def.photo` quando tem e o emoji quando não tem.
- Forma: a foto é sempre redonda, com um contorno interno de 1 px (texto a 12%) pra foto clara não sumir em fundo claro.
- Onde o emoji fica num círculo da cor do humor, a foto é maior que o emoji (`photoSize`) e a cor vira um anel em volta: cartão 52 em 60 px (anel de 4), Novidades 34 em 40 (anel de 3), janela 148 em 168 (anel de 10). Em Hoje a opção não tem círculo, então o anel da cor do humor é desenhado em volta da foto (2 px de respiro + 2 px de cor; só os 2 px de cor quando a opção está escolhida).
- Foto dos outros: chega junto com o humor, então usa o mesmo bloco do humor (`person.ready.status`). Nada novo pra esperar.
- Fotos minhas: sem bloco. O emoji aparece na hora e, se a foto chegar depois, troca no mesmo lugar em 180 ms (só opacidade, classe `swap`), sem mexer no tamanho de nada. Foto que já veio junto entra direto.
- Privacidade: sem humor não tem foto. "Não marcou" e "não me deixou ver" continuam idênticos na tela.
- Novidades: quando um cartão mais novo entra na frente e a pessoa está no começo da faixa, a faixa volta pro começo (o navegador segurava no cartão antigo e o mais novo nascia fora da tela). Se a pessoa já rolou pro lado, não mexe.
- Movimento reduzido: a troca é instantânea (regra geral do `styles.scss`).
- Pra ver: no modo demo, Dany (cachorrinho) e Ana (girassol) já têm foto de humor, e Dany tem foto de perfil (gato). Foto atrasada: `localStorage.setItem('mm.dev.atrasos', '{"status":4000,"photos":3000}')` e recarregar (`status` = humor e foto dos outros, `photos` = as minhas).

## Foto de perfil (implementada em 2026-12-17)

Pedido do Ruan: poder pôr uma foto minha no perfil. Não é a foto do humor: aquela troca o emoji, esta acompanha o nome.

- Onde escolhe: no topo do Perfil. Tocar no círculo abre a galeria; com foto, tocar de novo troca e "Remover foto" volta pra inicial.
- Onde aparece: Perfil, lista de Pessoas e topo da tela da pessoa. Sempre a mesma peça, `mm-avatar`, redonda. Sem foto, mostra a inicial do nome.
- Quem vê: só quem está conectado comigo. Desfazer a conexão ou bloquear corta na hora. Dá pra denunciar a foto.
- A foto é cortada em quadrado e reduzida no aparelho antes de subir. Vai sem os dados da câmera (lugar, hora, modelo).
- Guardar e ler mora num arquivo só, `src/app/core/backend/profile-photo.ts`: é o ponto que muda quando a foto passar a ser cifrada.

## Convite de um toque (implementado em 2026-12-17)

- Dois botões grandes em `/convidar` e na lista vazia de Pessoas: "Convidar namorado(a)" e "Convidar amigo(a)" (`mm-invite-buttons`). Um toque cria o convite e
  abre o compartilhar do aparelho; onde não existe, copia o link e avisa. O apelido é opcional e o @ ficou embaixo.
- O link abre no cadastro, com o aviso do convite em cima e "Já tenho conta" do lado.
- Conta que nasceu daquele link conecta sozinha e cai na tela de quem convidou. Conta que já existia precisa de um toque em Aceitar.
- Antes de entrar, a tela não diz quem convidou: as regras não deixam ler o convite sem login.
- Compartilhar cancelado: o mesmo convite serve pro próximo toque. Convite mandado não se repete, porque cada link vale pra uma pessoa.
- Código: `src/app/core/invite.service.ts`, `src/app/pages/convite.page.ts`.

## Vibração (implementada em 2026-12-16)

Vibração é pra sentir que uma escolha mudou, não pra confirmar todo toque. Botão novo nasce sem
vibração; quem precisa leva `data-haptic` no HTML. Código: `src/app/core/haptics.service.ts`.

| Evento | Vibração | iPhone | App Android |
|---|---|---|---|
| Trocar de aba (a aba já aberta não vibra) | leve | seleção do sistema | `SEGMENT_TICK` (antes do Android 14, `CLOCK_TICK`) |
| Escolher humor, chip, tema, rádio, checkbox, emoji do mural, "Amei", Entrar/Criar conta | leve | igual | igual |
| Barrinha, a cada passo, com 45 ms no mínimo entre um e outro | a mais leve | igual | `SEGMENT_FREQUENT_TICK` (antes do Android 14, `CLOCK_TICK`) |
| Deu certo (humor compartilhado, pedido enviado, conexão aceita, Salvar) | a única mais forte | aviso de sucesso | aviso de sucesso |
| Botão comum, link, voltar, abrir tela | nenhuma | | |

- Na escolha única (aba, humor, tema), o item já marcado fica sem `data-haptic`: tocar nele não muda nada.
- Site: no Chrome do Android só o "deu certo" vibra, porque `navigator.vibrate` não controla a força. O Safari não vibra.
- No app Android não usar `selectionChanged` nem `impact` do `@capacitor/haptics`: são mais longos e ignoram o ajuste do aparelho.
- A chave "Vibrar ao tocar" do Perfil desliga tudo.
- Guias: [Apple, Playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics) e
  [Android, Haptics design principles](https://developer.android.com/develop/ui/views/haptics/haptics-principles).

## Modo janela (no site, no lugar do widget)

Um app web não coloca widget na tela inicial do iPhone nem do Android. No site, o que existe é o modo janela:

- Tela `/janela` (`src/app/pages/janela.page.ts`), fora do shell, sem barra de abas e só leitura: humor do
  par em destaque, assunto, há quanto tempo, e os 3 últimos recados do mural (com foto, se tiver).
- Só mostra quem está em namoro confirmado pelos dois. Com mais de um, aparecem chips com os nomes
  (`?com=<id>` escolhe). Sem nenhum, a tela explica e oferece "Abrir o app".
- `public/manifest.webmanifest` com `start_url: ./#/janela` e `display: standalone`: o ícone da tela inicial
  abre direto na janela, sem a barra do navegador. Ícones em `public/icons/` (192, 512, maskable e
  apple-touch-icon), gerados por script a partir das cores do Lavanda.
- O ícone é o rosto da abertura ocupando o espaço todo, igual no site, no Android, no iPhone e na página. Redondo onde a
  borda é nossa (aba do navegador, `icon.svg`), fundo lilás cheio onde o sistema recorta (Android, iPhone, maskable).
- Também dá pra entrar pela tela Pessoa, no link "Abrir o modo janela" abaixo do mural.
- Não lê nada novo do banco: usa os mesmos listeners de pessoas e mural.

## Desenho (site, Android e iPhone, 2026-12-17)

Tela `/desenho` (ou `/desenho/:id`): papel quadrado, 6 cores, 3 traços, desfazer, limpar (dá pra desfazer o limpar) e mandar. Vira um
recado do mural, do casal ou da amizade, com a mesma regra de quem vê. Aparece no mural e em Novidades; o do casal, também no modo janela e no widget.

- **Formato:** um texto só, `1;<cor><traço>,x,y,…;…`, num papel de 1000 por 1000, até 32 mil letras (`src/lib/ui/drawing/drawing.ts`).
  São pontos, não imagem: fica nítido em qualquer tamanho. O papel tem a mesma cor em todos os temas, pra quem manda e quem recebe verem igual.
- **Ligado em todos os ambientes** desde o alpha4, sem criptografia de ponta a ponta. Com ela, o rodapé "No app, só vocês dois veem." passa a
  ser "Só vocês dois veem".
- **Sem internet:** depois de 8 segundos a tela avisa e manda quando a conexão voltar. Sair antes disso pede confirmação.

## Widgets da tela inicial (Android e iPhone, 2026-12-17)

Só nos apps instalados. Todos abrem `/janela` ao tocar (o de desenho, vazio, abre o papel em `/desenho`) e só mostram namoro confirmado pelos dois.

| Widget | Tamanho | Mostra |
| --- | --- | --- |
| Humor do par | pequeno | emoji, nome do humor, assunto, hora |
| Humor e recado | médio | o mesmo, mais o último recado do mural |
| Último desenho | quadrado (no iPhone, também grande) | o último desenho recebido, em traços |

- **De onde vem:** o app grava um retrato no próprio aparelho (`src/app/core/widget-snapshot.ts`, `widget.service.ts`) com o que já
  estava lendo, e o widget lê esse arquivo. Nenhuma leitura nova no banco. Só muda quando o app abre, por isso a hora é sempre
  a do dado ("hoje, 14:20"), nunca "há 5 min".
- **Estados:** sem login, sem par, sem humor, humor de outro dia (fundo neutro, cor em volta do emoji), e dado com mais de 7 dias
  (recado, assunto e desenho saem). Se a chave do par mudar, "Confira seu par", sem dado nenhum.
- **Privacidade:** nome, foto, id e parte íntima não entram no retrato. Foto do humor vira o emoji; recado com foto vira
  "📷 Uma foto no mural". Sair da conta apaga o retrato. Fica fora do backup. A chave "Mostrar recado e assunto no widget" (Perfil, ligada)
  tira os dois. Se o par desfizer a conexão, o retrato só some quando o app abrir de novo.
- **Android:** `MoodWidget.java` e `Widget*.java` (RemoteViews, do Android 8 em diante). O conteúdo se ajusta ao espaço e à letra grande.
- **iPhone:** extensão `ios/App/MoodWidget` (WidgetKit, iOS 16 em diante) e App Group `group.com.moodometro.app`. Na tela inicial tingida
  ou transparente o sistema usa só a transparência: `keepingEmoji` evita que o emoji vire um borrão branco.
- Folha visual aprovada em 17/12/2026. Aviso na hora em que o par posta pediria servidor (Cloud Functions, plano Blaze): fora do custo zero.

## Tela de bloqueio (Android e iPhone, 2026-12-17)

Só nos apps instalados. Qualquer pessoa que pegar o celular vê, então o padrão é só o humor. Recado e desenho começam desligados e
ligar passa por um aviso (Perfil, "Tela de bloqueio"). O assunto nunca aparece aqui. Sair da conta desliga tudo.

| Onde | O que existe |
| --- | --- |
| iPhone (iOS 16 em diante) | 3 widgets: redondo (rostinho em linha), retangular (humor, ou recado/desenho se ligado) e uma linha ao lado da data |
| Android 16 em diante, se o fabricante oferecer | widget "Humor na tela de bloqueio" (`WidgetBloqueio.java`, `xml/widget_bloqueio.xml`) |
| Android 8 em diante | cartão: um aviso fixo e sem som com o humor de hoje, que a pessoa liga no Perfil |
| Android, com desenho recebido | botão que põe o último desenho como papel de parede só da tela de bloqueio |

- **De onde vem:** do mesmo retrato dos widgets da tela inicial (bloco `bloqueio`). Só muda quando o app abre; nunca escrever "na hora".
- **Recado ou desenho:** com os dois ligados, aparece o mais novo. Com mais de 7 dias, os dois somem.
- **Cartão:** o canal `tela_bloqueio` tem importância normal, sem som nem vibração, porque o Android 17 esconde da tela de bloqueio os
  avisos de importância baixa. É fixo (`setOngoing`) e some à meia-noite. Quem manda o Android esconder conteúdo na tela bloqueada vê
  "Humor do seu par" e "Desbloqueie pra ver."
- **Papel de parede:** o app não consegue ler nem guardar o atual, por isso o aviso diz que o antigo não volta sozinho. Não troca sozinho.
- **Android 16 em diante:** todo widget vale na tela de bloqueio por padrão. Os 3 da tela inicial ficam fora com `not_keyguard`
  (`res/xml-v36`), porque mostram recado e assunto. O de bloqueio também aparece na lista da tela inicial: o Android exige.
- **iPhone:** os widgets da tela inicial também podem ser vistos com o aparelho bloqueado, na Visualização Hoje e no modo StandBy, se a pessoa
  os puser lá. O sistema desenha a tela de bloqueio em uma cor só: rosto em linha e desenho em traço, sem cor.

## Convite pra tela de início e easter egg (implementados em 2026-12-17)

- `mm-install-balloon`, no topo da tela Hoje: o sorrisinho ensina a pôr o webapp na tela de início. Só no navegador do celular
  ou tablet. Não aparece no computador, no APK, no app do iPhone nem quando já abriu pela tela de início.
- Passos por aparelho (`src/app/core/install.service.ts`): iPhone pelo Compartilhar, Android por um botão (quando o navegador deixa)
  ou pelo menu, e "abre no Safari/Chrome" quando a página está dentro do Instagram e parecidos. Fechou: volta depois de 30 dias.
- Conferido no Safari do iOS 27: o Compartilhar fica no menu de três linhas, do lado do endereço, e a opção fica em "Ver Mais".
- Easter egg pra devs: recado no console (F12) e balão no F11, com o GitHub do autor. Webapp em `src/app/core/easter-egg.ts`,
  página em `site/ovo.js`. Os dois são iguais: mudou um, muda o outro. Fora dos apps nativos.

## Contato sem a versão cifrada (2026-12-17, pedido do Orquestrador)
- Contato sem a versão cifrada: nome 'Contato', cartão 'Ainda não atualizou o app'. Na página dele, o aviso "{nome} precisa atualizar o app" explica que nada vai até lá enquanto isso.
- Sem movimento novo: o texto entra com o fade de 180 ms que já existe. "Contato aguardando atualização do app" ficou de fora: quebra o chip de "Quem vê", o título e o widget (20 letras).

## Histórico

- 2026-12-14: redesign "leveza". O Latte saiu; entraram Algodão, Brisa e Lavanda, com mais respiro,
  cards com sombra e botões em pílula. A comparação com o visual antigo está no artefato
  "Moodômetro redesign leveza".
- 2026-12-14: mural de recados entre parceiros de namoro confirmado.
- 2026-12-14: recado do mural aceita foto.
- 2026-12-15: modo janela (tela `/janela`, manifest e ícones).
- 2026-12-15: reação e emoji em destaque no mural.
- 2026-12-15: service worker (app abre sem internet e avisa de versão nova).
- 2026-12-16: excluir conta, bloquear e denunciar.
- 2026-12-16: novidades em cards horizontais na tela Pessoas.
- 2026-12-16: ambientes de staging e emuladores, com contas demo.
- 2026-12-16: barra de abas com ícones e contador de pedidos, vibração ao tocar (desliga no Perfil).
- 2026-12-16: botão Salvar com avisos por tipo de mudança, coisinhas do casal e abertura animada.
- 2026-12-16: vibração mais sutil, só quando uma escolha muda.
- 2026-12-17: o rosto vira o ícone inteiro em todas as plataformas e substitui o logo do Angular na aba do navegador.
- 2026-12-17: convite pra pôr o webapp na tela de início e easter egg (F12 e F11) pra devs.
- 2026-12-17: mural da amizade, e desenho vencido apagado do banco.
- 2026-12-17: foto de perfil.
- 2026-12-17: convite de um toque, que abre no cadastro e conecta a conta nova sozinho.
- 2026-12-17: a pessoa de exemplo passa a se chamar Dany.
