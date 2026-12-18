// Guides: step-by-step help for everyday document jobs. Plain data, read by the app (guides.js) and by the
// page generator (tools/seo-pages.mjs), so the page people see and the page search engines read are the same.
// Each guide links to the one tool that does the job. Pictures live in assets/guides/.

export const GUIDES = [
  {
    key: 'govform', slug: 'fill-in-a-government-pdf-form', cat: 'Forms', date: '2026-12-18', tool: 'forms',
    title: 'How to fill in a CRA or government PDF form',
    desc: 'Fill in a CRA or other government PDF form on your computer for free, without uploading your details, and know when you still need Adobe Reader.',
    intro: 'Government forms ask for your social insurance number, your address and your income, so you want to be careful where you open them. Many of these forms also refuse to work in the browser, and show only a page that says "Please wait". Here is how to fill one in on your own computer, check it, and send it in.',
    sections: [
      { h: 'Download the form first', p: ['Open the form page on the government site and download the PDF to your computer. Do not fill it in inside the browser tab: the browser\'s own viewer often cannot handle these forms, and your answers may not be saved.', 'If the form page says the form must be printed, or offers only a paper version, print it and fill it in by hand.'] },
      { h: 'Open it in Fill and sign', steps: ['Go to pdfmoosie.com and open Fill and sign.', 'Choose the form you downloaded. It opens on your own device, so your details are not uploaded.', 'If your browser showed "Please wait" for this form, PDFMoosie shows the real pages and boxes instead.'] },
      { h: 'Fill in the boxes', p: ['Click a box and type. Tick boxes, choices and lists work the way the form was designed.', 'Some boxes are split into small squares, like a social insurance number or a postal code. Type the number without spaces, then check in the saved copy that each digit sits in its own square.'], tip: 'Press Tab to move to the next box. It is faster than clicking and keeps you from skipping one.' },
      { h: 'Check the parts that work out by themselves', p: ['Some forms add up totals, fill in dates or update a barcode for you when they are opened in Adobe Reader. PDFMoosie fills in what you type, but it may not run those automatic steps.'], list: ['Add up any totals yourself and type them in.', 'If the form has a large barcode box that is meant to update as you type, fill that form in Adobe Reader instead, so the barcode matches your answers.', 'If the form says it must be opened in Adobe Reader to be accepted, follow that instruction.'] },
      { h: 'Sign it, if the form allows', p: ['Some forms accept a signature added on the computer, and some must be signed by hand on paper. Read the signature section or the form\'s instructions before you sign.', 'If a typed or drawn signature is allowed, choose Sign, make your signature and place it on the line. Add the date with the Date tool.'] },
      { h: 'Save and send it', p: ['Press Save PDF, then Download. Your answers become part of the file.', 'Open the saved copy and read every page once more before you send it. Then upload it where the form says, for example through your online account, or print it and mail it.', 'If the upload page says the file is too big, use Compress PDF first.'] },
    ],
    faq: [['Is it safe to fill in a form with my SIN on a website?', 'With PDFMoosie the form is opened and filled on your own device, and it is not uploaded to us. Still, only download government forms from the official government site, and keep the filled copy somewhere private.'], ['Why does the form only show "Please wait" in my browser?', 'Some government forms are built as Adobe dynamic forms. Browsers cannot show them, so they show that message instead. Fill and sign in PDFMoosie can show and fill most of them.'], ['Will the government accept a form filled in this way?', 'Your answers are saved into the PDF itself, so they show in any PDF reader. If the form or its instructions say it must be completed in Adobe Reader, or printed and signed by hand, follow those instructions.']],
    related: ['fill-and-sign-a-lease-pdf', 'compress-a-pdf-under-1-mb'],
  },
  {
    key: 'lease', slug: 'fill-and-sign-a-lease-pdf', cat: 'Forms', date: '2026-12-16', tool: 'forms',
    title: 'How to fill and sign a lease PDF on your phone',
    desc: 'Fill in and sign a rental lease or any PDF form on your phone or computer, for free, without printing it and without uploading it anywhere.',
    intro: 'Your landlord emailed the lease as a PDF and wants it back signed today. You do not need a printer, a scanner or a paid app. Here is how to fill it in and sign it on your phone in a few minutes, without sending your personal details to a website you do not know.',
    sections: [
      { h: 'Before you start', p: ['Save the lease to your phone or computer first. On a phone, open the email, tap the attachment and choose Save to Files (iPhone) or Download (Android).', 'Read the whole lease once before you fill anything in. It is much easier to spot a wrong date or a missing clause before your signature is on it.'] },
      { h: 'Open the lease in Fill and sign', steps: ['Go to pdfmoosie.com and open Fill and sign.', 'Tap Choose file and pick the lease you saved.', 'The pages appear in a few seconds. The file is opened on your own device, so nothing is uploaded.'] },
      { h: 'Fill in the boxes', p: ['If the lease has form boxes, tap a box and type. Tick boxes and choices work the way the form was designed.', 'If it is a plain PDF with lines instead of boxes, choose Add text, tap where the line is and type. Drag the text to line it up, and change the text size if it looks too big.'], tip: 'Use the Date tool for dates. It fills in today\'s date in a clean format, and you can change it with one tap.' },
      { h: 'Add your signature', steps: ['Choose Sign.', 'Draw your signature with your finger, type your name and pick one of twelve handwriting styles, or upload a photo of your signature.', 'Tap the page where it belongs, then drag the corner to resize it.', 'If the lease asks for initials on every page, add them once, then copy and paste them onto the other pages.'] },
      { h: 'Save and send it back', p: ['Press Save PDF, then Download. On a phone you can also press Share and send it straight back by email or a messaging app.', 'Your answers become part of the PDF, so your landlord sees exactly what you typed, in any PDF reader.'] },
      { h: 'Keep a copy', p: ['Keep the signed lease somewhere safe, because you will need it when you move out. If you have a free PDFMoosie account, press Save to my account to keep it for 30 days on every device.'] },
    ],
    faq: [['Is a signature added this way legally valid?', 'In Canada and many other places, an electronic signature is generally accepted for a residential lease when both sides agree to sign electronically. If you are unsure, ask your landlord or check your province\'s rules.'], ['Can my landlord see my other files?', 'No. PDFMoosie opens only the file you choose, on your own device. Nothing is uploaded.']],
    related: ['sign-a-pdf-without-printing', 'compress-a-pdf-under-1-mb'],
  },
  {
    key: 'compress', slug: 'compress-a-pdf-under-1-mb', cat: 'Edit', date: '2026-12-16', tool: 'compress',
    title: 'How to compress a PDF under 1 MB for job applications',
    desc: 'Job portals often limit uploads to 1 or 2 MB. Make your résumé, cover letter or certificates smaller for free, without losing sharp text.',
    intro: 'Many job portals, government sites and school applications only accept files up to 1 or 2 MB. A scanned certificate or a résumé with a photo can easily be 5 MB or more. Here is how to shrink it without making the text blurry.',
    sections: [
      { h: 'Why is my PDF so big?', p: ['Text takes almost no space. What makes a PDF big is pictures: scans, photos, logos and pages saved as images. A résumé with one large photo can be ten times bigger than the same résumé without it.', 'That is why compressing works best on scans and photos, and why a plain text PDF may already be as small as it can get.'] },
      { h: 'Compress it in three steps', steps: ['Open Compress PDF on pdfmoosie.com and choose your file.', 'Keep the level on Recommended: good quality, smaller file.', 'Press Compress PDF. You will see how much smaller it got, for example 4.8 MB down to 620 KB.'] },
      { h: 'Still too big?', p: ['Try Strong. It lowers the quality of pictures a little more, but text stays sharp.', 'For scans only, Maximum turns every page into an image. It gives the smallest file, but the text can no longer be selected or searched, so use it only when the portal just needs to see the page.'], tip: 'If you have several documents, compress each one, then use Merge PDF to put them in one file in the order the portal asks for.' },
      { h: 'Check it before you upload', p: ['Open the smaller file and zoom in on your name, dates and any fine print. If something looks blurry, go back one level.', 'Name the file clearly, for example Firstname-Lastname-Resume.pdf. Recruiters see the name before they open it.'] },
    ],
    faq: [['Will compressing remove anything from my document?', 'No. Pages, text and links stay. Only the pictures inside are stored more efficiently.'], ['Is my résumé uploaded to compress it?', 'No. It is compressed on your own device, so your personal details never leave it.']],
    related: ['fill-and-sign-a-lease-pdf', 'sign-a-pdf-without-printing'],
  },
  {
    key: 'sign', slug: 'sign-a-pdf-without-printing', cat: 'Sign', date: '2026-12-16', tool: 'sign',
    title: 'How to sign a PDF without printing it',
    desc: 'Sign any PDF on your computer or phone without printing and scanning: draw, type or upload your signature, place it, and save. Free and private.',
    intro: 'Printing a document just to sign it and scan it again wastes paper and time, and the scan usually looks crooked. You can sign a PDF directly on your computer or phone in about a minute.',
    sections: [
      { h: 'Choose how to make your signature', p: ['There are three ways, and you only have to do it once on each device:'], list: ['Draw it with your mouse, trackpad, finger or a stylus. The line gets thinner when you move quickly, like real ink, and a stylus uses your pressure.', 'Type your name and pick one of twelve handwriting styles.', 'Upload a picture of your signature. A PNG with a transparent background looks best; a clear photo on white paper also works.'] },
      { h: 'Place it on the document', steps: ['Open Sign PDF on pdfmoosie.com and choose your file.', 'Make or pick your signature.', 'Tap or click where it should go, then drag the corner to resize it and drag the middle to move it.', 'Add the date next to it with the Date tool if the document asks for one.'] },
      { h: 'Save the signed copy', p: ['Press Save PDF and download it. The signature becomes part of the page, so it shows the same way in every PDF reader.'], tip: 'Signed in? Your signatures are kept with your account, so they are ready on your phone and computer next time.' },
      { h: 'A note on safety', p: ['Only sign documents you have read and agree with. If a signed PDF should not be changed afterwards, use Flatten PDF to make the signature and any form answers a fixed part of the page, or Protect PDF to add a password.'] },
    ],
    faq: [['Is a drawn or typed signature the same as a digital certificate signature?', 'No. This adds a picture of your signature to the page, which is what most everyday documents ask for. Some legal or government forms need a certificate-based digital signature from a specific provider.'], ['Does it work on an iPhone or Android phone?', 'Yes. Open the site in your phone\'s browser and draw with your finger.']],
    related: ['fill-and-sign-a-lease-pdf', 'compress-a-pdf-under-1-mb'],
  },
];

export const GUIDES_INFO = {
  title: 'PDF guides: step-by-step help for everyday documents',
  desc: 'Free, step-by-step guides to filling, signing, compressing and converting PDFs on your phone or computer, without uploading your files.',
};

const words = (g) => [g.intro, ...g.sections.flatMap((s) => [...(s.p || []), ...(s.steps || []), ...(s.list || []), s.tip || '']), ...g.faq.flat()].join(' ').split(/\s+/).length;
export const readMinutes = (g) => Math.max(2, Math.round(words(g) / 200));
export const guideBySlug = (slug) => GUIDES.find((g) => g.slug === slug);
export const prettyDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
