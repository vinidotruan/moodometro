// Único lugar para trocar os dados do APK.
// Enquanto "url" estiver vazio, a página mostra o botão como "em breve".
// Um endereço com "staging" no nome é ignorado de propósito: o APK de teste nunca vai para o botão.
//
// Exemplo preenchido:
//   apk: { url: 'https://github.com/vinidotruan/moodometro/releases/download/v1.0/moodometro.apk', versao: '1.0', tamanho: '12 MB' }
window.MOODOMETRO_SITE = {
  apk: {
    url: 'https://github.com/vinidotruan/moodometro/releases/latest/download/moodometro.apk',
    versao: '1.0-alpha10',
    tamanho: '1,9 MB',
  },
};
