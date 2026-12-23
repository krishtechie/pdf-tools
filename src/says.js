// What Moosie says at the top of the signed-in home: a different line each time it opens.
// Every line is short enough for two lines on a phone. None comes back until all of them have been seen on this device.
// Lines about the person use only what this browser already knows; nothing is sent anywhere.
// Each line: English, French, and 'p' or 'd' when it only makes sense on a phone or a computer.
import { fmtSize, savedBytes } from './core.js';

export const LINES = [
  // Moose
  ['Moose mostly live alone. Your PDFs don\'t have to.', 'L\'orignal vit seul. Vos PDF, pas forcément.'],
  ['Moose drop their antlers each winter. PDFs can slim too.', 'L\'orignal perd ses bois l\'hiver. Un PDF maigrit aussi.'],
  ['"Moose" likely means "he strips off". I strip metadata.', '« Moose » : « il arrache ». J\'arrache les métadonnées.'],
  ['Moose see badly. Big page numbers, please.', 'L\'orignal voit mal. De gros numéros de page, svp.'],
  ['A moose dives 5 metres for lunch. I dive into scans.', 'L\'orignal plonge à 5 mètres. Moi, dans vos scans.'],
  ['My antlers can span 1.8 metres. I know when to crop.', 'Mes bois font jusqu\'à 1,8 mètre. Je sais rogner.'],
  ['One moose, two moose. One PDF, two PDFs. English!', 'Un orignal, des orignaux. Un PDF, des PDF. Ah!'],
  ['The flap under my chin is called a bell. Ring me.', 'Le pli sous mon menton s\'appelle une cloche.'],
  ['Moose run 55 km/h. Paperwork still catches up.', 'L\'orignal court à 55 km/h. La paperasse aussi.'],
  ['Moose are the biggest deer on Earth. No small jobs.', 'Je suis le plus grand cerf du monde. Rien que ça.'],
  ['Moose have no top front teeth. I still bite file size.', 'Sans dents du haut à l\'avant, je croque les Mo.'],
  ['Moose are great swimmers. Paperwork, less so.', 'L\'orignal nage très bien. La paperasse, moins.'],
  ['Moose kneel to eat grass. I bow only to deadlines.', 'L\'orignal broute à genoux. Moi, devant l\'échéance.'],
  ['Moose hear very well. Say "smaller" and I compress.', 'J\'ai l\'ouïe fine. Dites « réduire », je compresse.'],
  ['A moose is born red-brown. I turned navy at work.', 'L\'orignal naît roux. Au travail, je suis marine.'],
  // Canada
  ['Canada has more lakes than any other country.', 'Le Canada a plus de lacs que tout autre pays.'],
  ['Canada has the longest coastline in the world.', 'Le Canada a le plus long littoral du monde.'],
  ['Hawaiian pizza was invented in Ontario. Really.', 'La pizza hawaïenne vient de l\'Ontario. Oui, oui.'],
  ['Basketball was invented by a Canadian in 1891.', 'Un Canadien a inventé le basket, avec des paniers.'],
  ['Insulin was discovered in Toronto in 1921.', 'L\'insuline a été découverte à Toronto en 1921.'],
  ['The maple leaf flag has flown only since 1965.', 'Le drapeau à la feuille d\'érable date de 1965.'],
  ['40 litres of sap make 1 of syrup. Best compression.', '40 litres de sève, 1 de sirop. Belle compression.'],
  ['Most of the world\'s maple syrup is Canadian.', 'Le sirop d\'érable du monde est surtout canadien.'],
  ['Most wild polar bears live in Canada. I keep away.', 'La plupart des ours polaires vivent au Canada.'],
  ['IMAX is Canadian. Big pages run in the family.', 'IMAX est canadien. On aime les grandes pages.'],
  ['A Canadian pushed for time zones. Blame him for 9 am.', 'Un Canadien a défendu les fuseaux horaires.'],
  // The odd history of paperwork
  ['"Red tape" was real: ribbon tied around documents.', 'En anglais, « red tape » était un vrai ruban rouge.'],
  ['The fax is older than the phone. Patented in 1843.', 'Le fax est plus vieux que le téléphone : 1843.'],
  ['CC means carbon copy. The carbon retired long ago.', 'Cc veut dire copie carbone. Le carbone a pris congé.'],
  ['Sticky notes began as a glue that didn\'t stick well.', 'Le papillon adhésif est né d\'une colle ratée.'],
  ['Capitals sat in the upper case. Hence uppercase.', 'Bas de casse : le tiroir du bas des imprimeurs.'],
  ['The & sign was once taught at the end of the alphabet.', 'Le signe & fermait autrefois l\'alphabet anglais.'],
  ['Paper is about 2,000 years old. Paper jams feel older.', 'Le papier a environ 2 000 ans. Les bourrages, plus.'],
  ['"Paper" comes from papyrus. No papyrus support yet.', '« Papier » vient de papyrus. Pas encore pris en charge.'],
  ['The first photocopy was made in 1938. It took a while.', 'La première photocopie date de 1938.'],
  ['The @ in email dates from 1971. Older than the PDF.', 'Le @ des courriels date de 1971. Avant le PDF.'],
  ['The PDF was born in 1993. It aged well, mostly.', 'Le PDF est né en 1993. Il vieillit plutôt bien.'],
  ['PDF became an open standard in 2008. Anyone can play.', 'Le PDF est une norme ouverte depuis 2008.'],
  ['Fold A4 in half and it keeps its shape. Neat trick.', 'Pliez une A4 en deux : même forme. Joli, non?'],
  ['Ink signatures are ancient. Printers just feel it.', 'Signer à l\'encre est très ancien. L\'imprimante aussi.'],
  // Useful things I do
  ['Signing on paper takes a printer. Here, a finger.', 'Sur papier : une imprimante. Ici : un doigt.'],
  ['Black marker hides words. My redaction removes them.', 'Le marqueur cache. Mon caviardage efface.'],
  ['Too big to email? I can usually fix that.', 'Trop lourd pour un courriel? Je m\'en occupe.'],
  ['No scanner? Your phone camera will do.', 'Pas de numériseur? La caméra suffit.', 'p'],
  ['Swipe a file left in Files to share or delete it.', 'Dans Fichiers, glissez à gauche pour agir vite.', 'p'],
  ['Drop a file anywhere on this page. I catch well.', 'Déposez un fichier n\'importe où. J\'attrape tout.', 'd'],
  ['Press / and start typing. I\'m listening.', 'Appuyez sur / et écrivez. Je vous écoute.', 'd'],
  ['Two versions of a contract? I spot the changes.', 'Deux versions d\'un contrat? Je vois les écarts.'],
  ['iPhone photos in HEIC? I make them a PDF.', 'Des photos iPhone en HEIC? J\'en fais un PDF.'],
  ['A scan is a picture. OCR lets you search the words.', 'Un scan est une image. L\'OCR rend les mots lisibles.'],
  ['Files can hold your name inside. I can take it out.', 'Un fichier peut contenir votre nom. Je l\'enlève.'],
  ['Wrong page order? Drag them until they behave.', 'Pages en désordre? Glissez-les à leur place.'],
  ['Reading late? The reader has a night mode.', 'Vous lisez tard? Le lecteur a un mode nuit.'],
  ['Sending something private? Add a password first.', 'Un envoi privé? Ajoutez d\'abord un mot de passe.'],
  ['A sideways scan isn\'t art. Rotate fixes it.', 'Un scan de travers n\'est pas de l\'art. Pivotez.'],
  ['Only need page 3? Extract it. Leave the rest.', 'Juste la page 3? Extrayez-la. Laissez le reste.'],
  ['Prefer Word files? I turn those into PDFs too.', 'Vous avez un fichier Word? J\'en fais un PDF.'],
  ['Your files stay on your device while I work.', 'Vos fichiers restent chez vous pendant que je bosse.'],
  ['Pick the sky you like in Settings. I like dusk.', 'Choisissez votre ciel dans Paramètres.', 'p'],
  // Just Moosie
  ['I do the paperwork, you get the credit.', 'Je fais la paperasse, vous récoltez les bravos.'],
  ['Forms fear me. Politely, because I am Canadian.', 'Les formulaires me craignent. Poliment.'],
  ['I never print. I have antlers, not patience.', 'Je n\'imprime jamais. J\'ai des bois, pas de patience.'],
  ['Final_v7_really_final.pdf. We have all been there.', 'Final_v7_vraiment_final.pdf. On connaît tous.'],
  ['Somewhere a printer is out of cyan. Not here.', 'Quelque part, il manque du cyan. Pas ici.'],
];

function ownLines({ used, total, now }) {
  const own = [], saved = savedBytes(), photos = Math.round(saved / 3e6), h = now.getHours(), day = now.getDay();
  if (saved >= 1e6) own.push([`You trimmed ${fmtSize(saved)} here.${photos >= 2 ? ` About ${photos} phone photos.` : ' Nicely done.'}`, `${fmtSize(saved).replace('.', ',').replace('MB', 'Mo')} en moins ici.${photos >= 2 ? ` Environ ${photos} photos.` : ' Bravo.'}`]);
  if (used && used < total) own.push([`${used} ${used === 1 ? 'tool' : 'tools'} tried, ${total - used} still wild. Where next?`, `${used} ${used === 1 ? 'outil essayé' : 'outils essayés'}, ${total - used} encore sauvages.`]);
  if (used >= total) own.push(['You have used every tool. Officially Full Moose.', 'Vous avez tout essayé. Officiellement orignal.']);
  if (h < 5) own.push(['It is very late. Let\'s finish this one quickly.', 'Il est très tard. Finissons celui-ci en vite.']);
  if (day === 5 && h >= 14) own.push(['Friday afternoon. One last PDF, then freedom.', 'Vendredi après-midi. Un dernier PDF et c\'est fini.']);
  if (day === 1 && h >= 5 && h < 12) own.push(['Monday. Let\'s make paperwork the easy part.', 'Lundi. Faisons de la paperasse la partie facile.']);
  return own;
}

const KEY = 'pdfmoosie.lines';
const mix = (n, seed) => { const a = Array.from({ length: n }, (_, i) => i); let s = seed >>> 0 || 1; for (let i = n - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// The next line for this opening. Every sixth one is about the person, when there is something true and new to say.
export function nextLine({ used, total, phone, first, now = new Date() }) {
  if (first) return { en: 'I\'m Moosie. I do the paperwork, you get the credit.', fr: 'Moi, c\'est Moosie. La paperasse, je m\'en charge.' };
  const pool = LINES.filter((x) => !x[2] || x[2] === (phone ? 'p' : 'd')); let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* storage unavailable */ }
  let { seed = Math.floor(Math.random() * 1e9), at = 0, turn = 0, told = [] } = st; const own = ownLines({ used, total, now }).filter((x) => !told.includes(x[0])); let pick;
  if (turn % 6 === 5 && own.length) { pick = own[0]; told = [...told, pick[0]].slice(-12); }
  else { if (at >= pool.length) { at = 0; seed = Math.floor(Math.random() * 1e9); } pick = pool[mix(pool.length, seed)[at]]; at++; }
  try { localStorage.setItem(KEY, JSON.stringify({ seed, at, turn: turn + 1, told })); } catch { /* storage unavailable */ }
  return { en: pick[0], fr: pick[1] };
}
