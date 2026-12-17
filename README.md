# Página do Moodômetro

Landing page estática (HTML, CSS e JS puros, sem build e sem dependência).
Todos os caminhos são relativos, então funciona em `/moodometro/` no GitHub Pages
ou em qualquer outra pasta.

## Abrir no computador

```sh
cd site
python3 -m http.server 8080
```

Depois abra `http://localhost:8080/`.

## Ligar o botão do APK

Tudo fica em `config.js`:

```js
window.MOODOMETRO_SITE = {
  apk: {
    url: 'https://github.com/vinidotruan/moodometro/releases/download/v0.1.0/moodometro.apk', // exemplo
    versao: '0.1.0', // exemplo
    tamanho: '8 MB', // exemplo
  },
};
```

- `url` vazio: o botão fica como "em breve" e não leva a lugar nenhum.
- Um link com "staging" no endereço ou em `http:` é ignorado de propósito.
- `versao` e `tamanho` aparecem ao lado do botão.

## Endereço público

`index.html` tem 3 linhas com o endereço final (`canonical`, `og:url`, `og:image`),
marcadas com um comentário. Hoje apontam para `https://vinidotruan.github.io/moodometro/`.
Se a hospedagem mudar, troque só essas 3.

## Telas do app

- Ficam em `img/telas/`, com o nome `{tema}-{tela}.webp`.
- Temas: `lavanda`, `algodao`, `brisa`, `mocha`. Telas: `hoje`, `pessoas`, `quero`, `mural`, `perfil`.
- Tamanho: 786×1704 (2x de 393×852).
- Foram tiradas no modo demo do app (conta Mari, pessoas de mentira). Para refazer, use só o modo demo.
- `img/og.png` (1200×630) é a imagem de compartilhamento.
- `img/humor/`: as fotos de exemplo da seção "Troca o emoji pela sua foto". As mesmas aparecem na tela `perfil`.

## Arquivos

| Arquivo | Para quê |
| --- | --- |
| `index.html` | Conteúdo e metadados |
| `privacidade.html` | Segurança e privacidade. Só afirme o que já está no ar; mude a data ao editar |
| `styles.css` | Visual, 4 temas e animações |
| `app.js` | Botão do APK, troca de tema, entrada das seções |
| `ovo.js` | Easter egg pra devs (F11 e console), com o link do GitHub |
| `config.js` | Link, versão e tamanho do APK |

Sem JavaScript a página continua legível, com as telas do tema Lavanda.
Com "reduzir movimento" ligado no sistema, as animações ficam desligadas.
