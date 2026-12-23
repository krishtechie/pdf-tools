// What Moosie says at the top of the signed-in home: a different line each time it opens.
// Lines about the person come first in the mix and use only what this browser already knows; nothing is sent anywhere.
// Each line: English, French.
import { fmtSize, savedBytes } from './core.js';

const FACTS = [
  ['Moose mostly live alone. Your PDFs don\'t have to.', 'L\'orignal vit surtout en solitaire. Vos PDF, rien ne les y oblige.'],
  ['Moose drop their antlers every winter. Your PDF could lose some weight too.', 'L\'orignal perd ses bois chaque hiver. Votre PDF pourrait s\'alléger aussi.'],
  ['"Moose" likely means "he strips off". So I strip hidden details off files.', '« Moose » voudrait dire « il arrache ». J\'arrache donc les détails cachés.'],
  ['Moose have terrible eyesight. Big page numbers would really help me.', 'L\'orignal voit très mal. De gros numéros de page m\'aideraient beaucoup.'],
  ['A moose can dive 5 metres for a snack. I dive into scans for the text.', 'L\'orignal plonge à 5 mètres pour manger. Moi, dans vos numérisations pour le texte.'],
  ['Moose antlers can span 1.8 metres. Believe me, I know when it is time to crop.', 'Mes bois peuvent atteindre 1,8 mètre. Je sais quand il faut rogner.'],
  ['Signing on paper takes a printer, a pen and a scanner. Here, a finger.', 'Sur papier : imprimante, stylo, numériseur. Ici, un doigt suffit pour signer.'],
  ['Black marker shows through paper. My redaction removes the words for good.', 'Sous le marqueur noir, on lit encore. Mon caviardage efface pour de bon.'],
  ['I can hold my breath for 30 seconds. A weak password may not last that long.', 'Je retiens mon souffle 30 secondes. Un mot de passe faible tient parfois moins.'],
];

export function sayings({ used, total, files, now = new Date() }) {
  const own = [], saved = savedBytes(), photos = Math.round(saved / 3e6), h = now.getHours(), day = now.getDay(), age = now.getFullYear() - 1993;
  if (!files && !used) own.push(['I\'m Moosie. I do the paperwork, you get the credit.', 'Moi, c\'est Moosie. Je fais la paperasse, vous récoltez les bravos.']);
  if (saved >= 1e6) own.push([`You have trimmed ${fmtSize(saved)} off your files here.${photos >= 2 ? ` About ${photos} phone photos.` : ''}`, `Vos fichiers ont perdu ${fmtSize(saved).replace('.', ',').replace('MB', 'Mo')} ici.${photos >= 2 ? ` Environ ${photos} photos de téléphone.` : ''}`]);
  if (used && used < total) own.push([`${used} ${used === 1 ? 'tool' : 'tools'} down, ${total - used} still wild. Next stop on your trail?`, `${used} ${used === 1 ? 'outil apprivoisé' : 'outils apprivoisés'}, ${total - used} encore sauvages. Prochaine étape ?`]);
  if (used >= total) own.push(['You have used every single tool. You are officially Full Moose.', 'Vous avez utilisé tous les outils, sans exception. Respect, version orignal.']);
  if (h < 5) own.push(['It is very late. I\'m awake too. Let\'s finish this one quickly.', 'Il est très tard. Je ne dors pas non plus. Finissons-en vite.']);
  if (day === 5 && h >= 14) own.push(['Friday afternoon. One last PDF and the weekend is yours.', 'Vendredi après-midi. Un dernier PDF et la fin de semaine est à vous.']);
  if (day === 1 && h >= 5 && h < 12) own.push(['Monday. Let\'s make the paperwork the easy part.', 'Lundi. Faisons de la paperasse la partie facile.']);
  const facts = [...FACTS, [`The PDF was born in 1993. At ${age}, it still can't be edited without a friend like me.`, `Né en 1993, le PDF a ${age} ans. Il a encore besoin de moi pour changer.`]];
  // Lines about the person and facts take turns.
  const out = []; for (let i = 0; i < Math.max(own.length, facts.length); i++) out.push(...[own[i], facts[i]].filter(Boolean));
  return out.map(([en, fr]) => ({ en, fr }));
}
