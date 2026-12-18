/**
 * A chave que abre as denúncias. Só a parte pública vai pro app; a privada fica com quem modera, fora do banco.
 *
 *   node scripts/moderacao.mts criar <arquivo>            sorteia a chave, guarda a privada em <arquivo> e mostra a pública
 *   node scripts/moderacao.mts abrir <arquivo> < d.json   abre uma denúncia
 *   node scripts/moderacao.mts abrir --demo < d.json      idem, do staging ou dos emuladores
 *
 * d.json tem os campos do documento em `reports`, copiados do console: {"against", "sealed", "commit", "faceCommit", "postId"}.
 * <arquivo> fica fora da pasta do projeto, com cópia num gerenciador de senhas: se ele se perder, as denúncias
 * que já chegaram não abrem mais. Se vazar, quem tiver uma cópia do banco lê as denúncias.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { exportPublicKey, exportRoot, importRoot, newIdentity, openReport, ready } from '../src/app/core/e2e/e2e.ts';
import { DRAWING_INKS, DRAWING_PAPER, DRAWING_SIDE, DRAWING_WIDTHS, parseDrawing, strokePath } from '../src/lib/ui/drawing/drawing.ts';

/** Só zeros: a privada da DEMO_MODERATION_KEY. */
const DEMO_ROOT = 'A'.repeat(43);
const [action, where] = process.argv.slice(2);
if ((action !== 'criar' && action !== 'abrir') || !where) throw new Error('Use: moderacao.mts criar <arquivo> | abrir <arquivo ou --demo>');
await ready();

if (action === 'criar') {
  const file = resolve(where);
  const inside = relative(resolve(import.meta.dirname, '..'), file);
  if (!inside.startsWith('..')) throw new Error('Escolhe um lugar fora da pasta do projeto, que é pública.');
  const id = newIdentity('moderacao');
  // "wx": nunca grava por cima de uma chave que já existe. 0600: só o seu usuário lê.
  writeFileSync(file, exportRoot(id), { flag: 'wx', mode: 0o600 });
  console.log(`Guardei a chave privada em ${file}. Faz uma cópia no gerenciador de senhas.`);
  console.log(`Chave pública, pra moderationKey em src/environments/environment.ts:\n${exportPublicKey(id)}`);
} else {
  const id = importRoot('moderacao', where === '--demo' ? DEMO_ROOT : readFileSync(where, 'utf8').trim());
  const d = JSON.parse(readFileSync(0, 'utf8')) as { against: string; sealed: string; commit?: string; faceCommit?: string; postId?: string };
  const { value, place, againstName, reason, details, authentic, photo, photoMatches, face, faceAuthentic } = openReport(id, d.sealed, d.commit ?? '', d.faceCommit ?? '');
  // Tudo que está dentro foi escrito por quem denunciou. Só o compromisso, conferido pelas regras, prova de quem é o conteúdo.
  const samePost = !d.postId || place.path.endsWith(`/mural/${d.postId}`);
  const proven = authentic && place.author === d.against && samePost;
  console.log(`Contra: ${againstName} (${d.against})\nMotivo: ${reason}\nDetalhes: ${details || '(nada)'}`);
  if (value && typeof value === 'object') {
    const { photo: open, pic, drawing, ...rest } = value as { photo?: string; pic?: string; drawing?: string };
    console.log(`Conteúdo: ${JSON.stringify(rest)}`);
    // No formato antigo a foto ia no próprio recado. No atual o recado leva o hash dela, e quem denuncia manda a foto que recebeu.
    const picture = open ?? photo;
    if (picture?.startsWith('data:image/jpeg;base64,')) {
      const file = join(tmpdir(), `denuncia-${Date.now()}.jpg`);
      writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'), { flag: 'wx', mode: 0o600 });
      console.log(`Foto: ${file} (apaga depois de ver)`);
      if (photo && !photoMatches) console.log('NÃO CONFERE: esta foto não é a do recado. Não decide por ela.');
    } else if (pic) console.log('Foto: tinha, mas não veio. O aparelho de quem denunciou não tinha mais a foto.');
    // Só entram números já conferidos: nada que a pessoa escreveu vai direto pro arquivo.
    const strokes = parseDrawing(drawing);
    if (strokes) {
      const file = join(tmpdir(), `denuncia-${Date.now()}.svg`);
      const lines = strokes.map((s) => `<path d="${strokePath(s.points)}" stroke="${DRAWING_INKS[s.ink].color}" stroke-width="${DRAWING_WIDTHS[s.width].size}"/>`).join('');
      writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DRAWING_SIDE} ${DRAWING_SIDE}" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect width="100%" height="100%" fill="${DRAWING_PAPER}"/>${lines}</svg>`, { flag: 'wx', mode: 0o600 });
      console.log(`Desenho: ${file} (apaga depois de ver)`);
    } else if (drawing !== undefined) console.log('Desenho: veio com defeito, não dá pra mostrar.');
    console.log(proven ? 'Confere: foi essa pessoa que mandou isso.' : 'NÃO CONFERE: não dá pra provar que foi essa pessoa que mandou. Não decide só por isto.');
  }
  // Foto de perfil: as regras só aceitam a denúncia se o compromisso for o da foto que está no banco agora.
  const facePhoto = (face?.value as { photo?: string } | undefined)?.photo;
  if (facePhoto?.startsWith('data:image/jpeg;base64,')) {
    const file = join(tmpdir(), `denuncia-perfil-${Date.now()}.jpg`);
    writeFileSync(file, Buffer.from(facePhoto.slice(facePhoto.indexOf(',') + 1), 'base64'), { flag: 'wx', mode: 0o600 });
    const faceProven = faceAuthentic && face!.place.author === d.against;
    console.log(`Foto de perfil: ${file} (apaga depois de ver)`);
    console.log(faceProven ? 'Confere: essa é a foto de perfil que essa pessoa mandou.' : 'NÃO CONFERE: não dá pra provar que essa foto de perfil é dela. Não decide só por isto.');
  }
  console.log('Depois de decidir, apaga este documento de `reports` no console: a foto e o texto só existem nele.');
}
