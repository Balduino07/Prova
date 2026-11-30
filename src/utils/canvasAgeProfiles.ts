import type {
  CanvasActivityMode,
  CanvasFontId,
  CanvasThemeId,
} from './canvasActivityExporter.ts';
import { getDefaultIconForSubject, getSubjectIconPool, type CanvasIconId } from './canvasIcons.ts';

export type AgeBandId =
  | 'infanzia'
  | 'primaria_1'
  | 'primaria_2'
  | 'primaria_3'
  | 'primaria_4'
  | 'primaria_5'
  | 'secondaria';

export interface CanvasAgeProfile {
  bandId: AgeBandId;
  shortGradeLabel: string;
  ageRangeLabel: string;
  audienceLabel: string;
  recommendedTheme: CanvasThemeId;
  recommendedFont: CanvasFontId;
  recommendedMode: CanvasActivityMode;
  visualStyleLabel: string;
  artDirectionPrompt: string;
  pedagogyPrompt: string;
  cardRadius: number;
  promptFontSize: number;
  optionFontSize: number;
  missionDefaultHook: string;
  praiseMessages: string[];
  retryMessages: string[];
  completionHeadline: string;
}

export function svgToDataUrl(svg: string): string {
  const clean = svg.trim();
  if (typeof Buffer !== 'undefined') {
    return `data:image/svg+xml;base64,${Buffer.from(clean, 'utf-8').toString('base64')}`;
  }
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function extractShortGrade(grade?: string): string {
  const raw = (grade || '').trim();
  if (!raw) return 'Scuola Primaria';
  const dotParts = raw.split('·').map((s) => s.trim()).filter(Boolean);
  if (dotParts.length > 1) return dotParts[dotParts.length - 1];
  return raw;
}

function detectAgeBand(grade?: string): AgeBandId {
  const g = (grade || '').toLowerCase();
  if (
    /\b(infanzia|materna|asilo)\b/.test(g) ||
    /\b[345]\s*anni\b/.test(g)
  ) {
    return 'infanzia';
  }
  if (
    /\b(secondaria|media|medie)\b/.test(g) ||
    g.includes('11-14') ||
    /\b(12|13)\s*anni\b/.test(g)
  ) {
    return 'secondaria';
  }
  if (/(?:^|[^a-z0-9])(5[ªa°]?|quinta)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_5';
  }
  if (/(?:^|[^a-z0-9])(4[ªa°]?|quarta)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_4';
  }
  if (/(?:^|[^a-z0-9])(3[ªa°]?|terza)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_3';
  }
  if (/(?:^|[^a-z0-9])(2[ªa°]?|seconda)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_2';
  }
  if (/(?:^|[^a-z0-9])(1[ªa°]?|prima)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_1';
  }
  return 'primaria_3';
}

function pickSubjectAwareTheme(
  _bandId: AgeBandId,
  _subject?: string
): CanvasThemeId {
  return 'classic_blue';
}

function pickSubjectAwareFont(
  _bandId: AgeBandId,
  _subject?: string
): CanvasFontId {
  return 'standard';
}

export function resolveCanvasAgeProfile(
  grade?: string,
  subject?: string,
  topic?: string
): CanvasAgeProfile {
  const bandId = detectAgeBand(grade);
  const shortGrade = extractShortGrade(grade);
  const cleanTopic = (topic || '').trim();
  const topicPhrase = cleanTopic ? `su "${cleanTopic}"` : 'di oggi';
  const theme = pickSubjectAwareTheme(bandId, subject);
  const font = pickSubjectAwareFont(bandId, subject);

  switch (bandId) {
    case 'infanzia':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '3–5 anni',
        audienceLabel: `Bambini di 3–5 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'matching_pairs',
        visualStyleLabel: 'Albo illustrato colorato · Forme grandi e morbide',
        artDirectionPrompt:
          'Stile albo illustrato per bambini 3-5 anni: forme grandi, morbide e tondeggianti con contorni gentili, personaggi o elementi del tema con espressioni amichevoli e riconoscibili a colpo d’occhio, colori pastello caldi e gioiosi (giallo miele, azzurro cielo, verde mela, corallo), sfondo morbido stratificato, ZERO testo scritto o scritte, composizione semplicissima con max 3 elementi centrali.',
        pedagogyPrompt:
          'Età 3-5 anni: frasi brevissime (massimo 5-7 parole), concetti concreti e visivi, tono affettuoso e giocoso, opzioni cortissime (1-2 parole), abbinamenti immediati.',
        cardRadius: 20,
        promptFontSize: 20,
        optionFontSize: 16,
        missionDefaultHook: `Scopriamo insieme il gioco ${topicPhrase}!`,
        praiseMessages: ['Evviva! Stella vinta!', 'Bravissimo! Proprio così!', 'Super! Avanti così!'],
        retryMessages: ['Quasi! Guardiamo insieme:', 'Riproviamo con calma:', 'Ci sei vicino!'],
        completionHeadline: 'Evviva! Hai conquistato tutte le stelle!',
      };

    case 'primaria_1':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '6–7 anni',
        audienceLabel: `Bambini di 6–7 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'matching_pairs',
        visualStyleLabel: 'Quaderno illustrato · Carattere Scolastico arrotondato',
        artDirectionPrompt:
          'Stile libro illustrato per primi lettori (6-7 anni, Classe 1ª): scena narrativa concreta e immediata legata all’argomento, tratto pulito e morbido, colori allegri e luminosi ad alto contrasto, 3-5 elementi chiari ben distanziati su sfondo leggero, nessuna frase lunga (al massimo 1 parola chiave in stampatello grande >= 24px solo se essenziale).',
        pedagogyPrompt:
          'Età 6-7 anni (Classe 1ª): frasi brevi e lineari (max 8-12 parole), lessico quotidiano e concreto senza subordinate complesse, tono caloroso e di gioco-scoperta, opzioni di risposta brevi (1-4 parole), feedback incoraggianti e semplici.',
        cardRadius: 18,
        promptFontSize: 19,
        optionFontSize: 15,
        missionDefaultHook: `Avventura in ${shortGrade}: giochiamo ${topicPhrase}!`,
        praiseMessages: ['Bravissimo! Stella guadagnata!', 'Esatto! Ottima risposta!', 'Fantastico! Continua così!'],
        retryMessages: ['Proviamo insieme:', 'Quasi! Ricorda:', 'Niente paura, scopriamo perché:'],
        completionHeadline: 'Evviva! Missione di Classe 1ª compiuta!',
      };

    case 'primaria_2':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '7–8 anni',
        audienceLabel: `Bambini di 7–8 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'quiz_arcade',
        visualStyleLabel: 'Illustrazione narrativa · Carattere Scolastico amichevole',
        artDirectionPrompt:
          'Stile enciclopedia illustrata per piccoli esploratori (7-8 anni, Classe 2ª): scena vivace e leggibile che raffigura concretamente il tema, colori armoniosi e naturali con gradienti morbidi, dettagli espressivi ma ordinati, etichette brevi solo se aiutano la comprensione.',
        pedagogyPrompt:
          'Età 7-8 anni (Classe 2ª): domande chiare e dirette (10-15 parole), esempi legati all’esperienza concreta, tono curioso e coinvolgente, 4 opzioni ben distinte e sintetiche, spiegazioni brevi e incoraggianti.',
        cardRadius: 16,
        promptFontSize: 18.5,
        optionFontSize: 14.5,
        missionDefaultHook: `Sfida degli Esploratori ${topicPhrase}!`,
        praiseMessages: ['Centro perfetto! Continua così!', 'Bravissimo! Risposta esatta!', 'Ottimo colpo d’occhio!'],
        retryMessages: ['Riproviamo insieme:', 'Osserva bene questo indizio:', 'Quasi! Ecco il segreto:'],
        completionHeadline: 'Grande lavoro! Sfida completata!',
      };

    case 'primaria_3':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '8–9 anni',
        audienceLabel: `Alunni di 8–9 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'wheel_challenge',
        visualStyleLabel: 'Laboratorio & Scoperta · Layout LIM interattivo',
        artDirectionPrompt:
          'Stile atlante e laboratorio scolastico per alunni di 8-9 anni (Classe 3ª): illustrazione vettoriale curata con oggetti, fenomeni o scene storiche/geografiche riconoscibili, palette brillante ma equilibrata, piccoli schemi visivi o sezioni chiare con 4-6 elementi significativi e brevi didascalie ordinate.',
        pedagogyPrompt:
          'Età 8-9 anni (Classe 3ª): linguaggio chiaro con primi termini disciplinari spiegati nel contesto, quesiti stimolanti di osservazione e collegamento causa-effetto, tono dinamico da laboratorio di classe.',
        cardRadius: 14,
        promptFontSize: 18,
        optionFontSize: 14,
        missionDefaultHook: `Laboratorio ${shortGrade}: sfida interattiva ${topicPhrase}!`,
        praiseMessages: ['Esatto! Ottimo ragionamento!', 'Perfetto! Punto conquistato!', 'Grande! Serie positiva!'],
        retryMessages: ['Attenzione al dettaglio:', 'Ripassiamo il concetto chiave:', 'Quasi! Ecco la spiegazione:'],
        completionHeadline: 'Ottimo lavoro! Attività completata!',
      };

    case 'primaria_4':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '9–10 anni',
        audienceLabel: `Ragazzi di 9–10 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'quiz_arcade',
        visualStyleLabel: 'Infografica & Sfida Smart · Contrasto netto',
        artDirectionPrompt:
          'Stile illustrazione editoriale da sussidiario moderno per ragazzi di 9-10 anni (Classe 4ª): composizione strutturata, proporzioni realistiche stilizzate, ZERO faccine o tratto infantile, palette nitida da infografica o tavola scientifica/storica con elementi chiave ben collegati e didascalie sintetiche.',
        pedagogyPrompt:
          'Età 9-10 anni (Classe 4ª): quesiti che allenano logica, confronto e lessico disciplinare appropriato, distrattori intelligenti e plausibili, tono sfidante da quiz-show educativo con spiegazioni precise.',
        cardRadius: 13,
        promptFontSize: 17.5,
        optionFontSize: 14,
        missionDefaultHook: `Sfida Esperti ${shortGrade} ${topicPhrase}`,
        praiseMessages: ['Risposta esatta! Ottima padronanza!', 'Perfetto! Analisi corretta!', 'Eccellente! Continua la serie!'],
        retryMessages: ['Analizziamo il passaggio:', 'Non proprio: considera che', 'Spunto di ripasso:'],
        completionHeadline: 'Sfida completata con successo!',
      };

    case 'primaria_5':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '10–11 anni',
        audienceLabel: `Ragazzi di 10–11 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'quiz_arcade',
        visualStyleLabel: 'Sfida Finale & Diagramma · Stile maturo per 5ª',
        artDirectionPrompt:
          'Stile tavola scientifica, storica o geografica da fine ciclo primario (10-11 anni, Classe 5ª): grafica editoriale matura e NON infantile, diagramma esplicativo o scena tematica dettagliata con proporzioni accurate, palette moderna ad alto contrasto ed etichette disciplinari precise e ben distanziate.',
        pedagogyPrompt:
          'Età 10-11 anni (Classe 5ª): linguaggio rigoroso e chiaro da fine ciclo primario, domande di ragionamento critico, deduzione e collegamenti interdisciplinari, distrattori accurati, feedback sintetici ma completi.',
        cardRadius: 12,
        promptFontSize: 17.5,
        optionFontSize: 14,
        missionDefaultHook: `Missione Finale ${shortGrade}: metti alla prova ciò che sai ${topicPhrase}`,
        praiseMessages: ['Esatto! Ottima deduzione!', 'Risposta centrata in pieno!', 'Precisione eccellente!'],
        retryMessages: ['Verifica questo aspetto:', 'Riflettiamo sul concetto:', 'Attenzione alla distinzione:'],
        completionHeadline: 'Missione completata! Ottimo risultato!',
      };

    case 'secondaria':
      return {
        bandId,
        shortGradeLabel: shortGrade,
        ageRangeLabel: '11–14 anni',
        audienceLabel: `Studenti di 11–14 anni (${shortGrade})`,
        recommendedTheme: theme,
        recommendedFont: font,
        recommendedMode: 'quiz_arcade',
        visualStyleLabel: 'Schema tecnico & Quiz LIM · Alto contrasto',
        artDirectionPrompt:
          'Stile infografica tecnica e schema concettuale per scuola secondaria (11-14 anni): grafica vettoriale nitida, rigorosa e sobria, zero stile infantile o fumettoso, diagrammi o modelli strutturati dell’argomento con etichette precise e contrasto elevato.',
        pedagogyPrompt:
          'Età 11-14 anni: linguaggio disciplinare preciso, quesiti analitici e applicativi, spiegazioni sintetiche con rigore metodologico.',
        cardRadius: 10,
        promptFontSize: 17,
        optionFontSize: 13.5,
        missionDefaultHook: `Sfida Interattiva ${shortGrade} ${topicPhrase}`,
        praiseMessages: ['Esatto! Ottima risposta!', 'Corretto! Analisi precisa!', 'Perfetto!'],
        retryMessages: ['Attenzione:', 'Nota bene:', 'Approfondimento rapido:'],
        completionHeadline: 'Attività completata!',
      };
  }
}

export function buildAgeAndTopicImagePrompt(params: {
  grade?: string;
  subject?: string;
  topic?: string;
  title?: string;
  questionPrompts?: string[];
}): string {
  const profile = resolveCanvasAgeProfile(
    params.grade,
    params.subject,
    params.topic || params.title
  );
  const subjectLabel = (params.subject || 'Didattica').trim();
  const topicLabel = (params.topic || params.title || subjectLabel).trim();
  const hints = (params.questionPrompts || [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 4);

  const parts = [
    `Crea un'illustrazione didattica tematica per ${profile.audienceLabel}.`,
    `Materia: ${subjectLabel}. Argomento specifico: "${topicLabel}".`,
    hints.length > 0
      ? `Elementi e concetti chiave trattati nell'attività da rappresentare visivamente: ${hints.join(' | ')}.`
      : '',
    `Direzione artistica obbligatoria per la fascia d'età (${profile.ageRangeLabel}): ${profile.artDirectionPrompt}`,
    'L’illustrazione deve rappresentare in modo concreto e immediato il contenuto dell’argomento (non un libro generico né forme astratte scollegate) ed essere ben leggibile sia in miniatura (162×104px) sia ingrandita alla LIM.',
  ].filter(Boolean);

  return parts.join('\n');
}

export function selectIconsForTopicAndSubject(
  subject?: string,
  topic?: string
): CanvasIconId[] {
  const basePool = getSubjectIconPool(subject);
  const text = `${subject || ''} ${topic || ''}`.toLowerCase();
  const preferred: CanvasIconId[] = [];

  const addIf = (cond: boolean, id: CanvasIconId) => {
    if (cond && !preferred.includes(id)) preferred.push(id);
  };

  addIf(/acqua|piogg|mare|fiume|stati|ciclo/.test(text), 'droplet');
  addIf(/piant|fior|alber|bosco|fogl|fotosint|natura/.test(text), 'leaf');
  addIf(/animal|insett|farfall|ape|fattoria|vivent/.test(text), 'bug');
  addIf(/sol|pianet|spazio|luna|stella|energia|calor|stagion/.test(text), 'sun');
  addIf(/terra|mondo|geograf|continent|clima|ambiente/.test(text), 'globe');
  addIf(/esperiment|materi|chimic|corpo|scienz|laborat/.test(text), 'flask');
  addIf(/addiz|sottraz|moltiplic|division|tabellin|numer|calcol/.test(text), 'calculator');
  addIf(/geometr|triang|quadrat|angol|perimetr|area|figur/.test(text), 'shapes');
  addIf(/frazion|percent|parte|intero/.test(text), 'pie');
  addIf(/misur|lunghezz|metro|centimetr/.test(text), 'ruler');
  addIf(/peso|gramm|chilo|equival|massa/.test(text), 'scale');
  addIf(/color|pittur|primari|arte|quadr/.test(text), 'palette');
  addIf(/disegn|line|punt|pennell|ritratt/.test(text), 'brush');
  addIf(/music|not|ritm|pentagr|strument|melod/.test(text), 'music');
  addIf(/cant|voc|suon|ascolt/.test(text), 'mic');
  addIf(/ingran|macchin|meccan|forz|leva/.test(text), 'cog');
  addIf(/luce|elettr|ide|invenz/.test(text), 'lightbulb');
  addIf(/coding|computer|digital|robot|algoritm/.test(text), 'laptop');
  addIf(/ricicl|rifiut|carta|plastica|ecolog/.test(text), 'recycle');
  addIf(/storia|italian|lettur|fiab|grammat|verbi|libro/.test(text), 'book');
  addIf(/logic|enigm|gioc|puzzle/.test(text), 'puzzle');

  for (const id of basePool) {
    if (!preferred.includes(id)) preferred.push(id);
  }
  const def = getDefaultIconForSubject(subject);
  if (!preferred.includes(def)) preferred.unshift(def);
  return preferred;
}

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildFallbackTopicSceneSvg(params: {
  title?: string;
  topic?: string;
  subject?: string;
  grade?: string;
  profile?: CanvasAgeProfile;
}): string {
  const profile =
    params.profile ||
    resolveCanvasAgeProfile(params.grade, params.subject, params.topic);
  const text = `${params.subject || ''} ${params.topic || ''} ${params.title || ''}`.toLowerCase();
  const isYoung =
    profile.bandId === 'infanzia' ||
    profile.bandId === 'primaria_1' ||
    profile.bandId === 'primaria_2';

  const skyTop = isYoung ? '#e0f2fe' : '#eff6ff';
  const skyBot = isYoung ? '#fef3c7' : '#dbeafe';
  const accentA = isYoung ? '#f59e0b' : '#1d4ed8';
  const accentB = isYoung ? '#10b981' : '#0284c7';

  let motif = '';

  if (/pianet|spazio|sol|luna|stell|astronom/.test(text)) {
    motif = `
      <rect width="800" height="600" fill="#0f172a"/>
      <circle cx="110" cy="100" r="3" fill="#fde047"/>
      <circle cx="240" cy="70" r="2.5" fill="#ffffff"/>
      <circle cx="660" cy="95" r="3.5" fill="#fde047"/>
      <circle cx="710" cy="210" r="2.5" fill="#e2e8f0"/>
      <circle cx="140" cy="430" r="3" fill="#93c5fd"/>
      <circle cx="620" cy="450" r="3" fill="#fde047"/>
      <circle cx="230" cy="290" r="88" fill="#f59e0b"/>
      <circle cx="230" cy="290" r="108" fill="none" stroke="#fbbf24" stroke-width="5" stroke-dasharray="12 10" opacity="0.65"/>
      <ellipse cx="470" cy="290" rx="185" ry="72" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="8 8" opacity="0.55"/>
      <circle cx="470" cy="220" r="34" fill="#3b82f6"/>
      <path d="M454 210 Q475 198 490 222 Q470 238 452 225 Z" fill="#10b981"/>
      <circle cx="625" cy="310" r="46" fill="#fb7185"/>
      <ellipse cx="625" cy="310" rx="74" ry="18" fill="none" stroke="#fde68a" stroke-width="7" transform="rotate(-18 625 310)"/>
      ${isYoung ? '<circle cx="212" cy="274" r="6" fill="#1e293b"/><circle cx="248" cy="274" r="6" fill="#1e293b"/><path d="M214 304 Q230 320 246 304" fill="none" stroke="#1e293b" stroke-width="5" stroke-linecap="round"/>' : ''}
    `;
  } else if (/piant|fior|alber|bosco|animal|natur|fogl|ecosist|acqua|mare|ciclo/.test(text)) {
    motif = `
      <defs>
        <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#bae6fd"/>
          <stop offset="100%" stop-color="#ecfeff"/>
        </linearGradient>
        <linearGradient id="gHill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gSky)"/>
      <circle cx="660" cy="115" r="56" fill="#fbbf24"/>
      <circle cx="660" cy="115" r="74" fill="#fde047" opacity="0.3"/>
      <ellipse cx="220" cy="125" rx="72" ry="30" fill="#ffffff" opacity="0.92"/>
      <ellipse cx="268" cy="118" rx="52" ry="26" fill="#ffffff" opacity="0.95"/>
      <path d="M0 430 Q220 350 440 415 T800 390 L800 600 L0 600 Z" fill="url(#gHill)"/>
      <rect x="210" y="265" width="36" height="150" rx="14" fill="#92400e"/>
      <circle cx="228" cy="225" r="76" fill="#10b981"/>
      <circle cx="176" cy="255" r="54" fill="#34d399"/>
      <circle cx="282" cy="255" r="54" fill="#059669"/>
      <path d="M520 435 L520 315" stroke="#047857" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="496" cy="370" rx="26" ry="12" fill="#34d399" transform="rotate(-25 496 370)"/>
      <ellipse cx="546" cy="350" rx="26" ry="12" fill="#34d399" transform="rotate(25 546 350)"/>
      <circle cx="520" cy="290" r="24" fill="#fb7185"/>
      <circle cx="496" cy="304" r="20" fill="#f43f5e"/>
      <circle cx="544" cy="304" r="20" fill="#f43f5e"/>
      <circle cx="520" cy="306" r="16" fill="#fde047"/>
      <path d="M405 180 Q430 140 455 180 Q442 205 430 205 Q418 205 405 180 Z" fill="#0284c7" opacity="0.85"/>
    `;
  } else if (/matem|geometr|frazion|numer|calcol|misur|addiz|moltiplic/.test(text)) {
    motif = `
      <defs>
        <linearGradient id="gMath" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${skyTop}"/>
          <stop offset="100%" stop-color="${skyBot}"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gMath)"/>
      <polygon points="210,130 330,350 90,350" fill="#3b82f6" stroke="#1d4ed8" stroke-width="6"/>
      <rect x="370" y="150" width="165" height="165" rx="22" fill="#10b981" stroke="#047857" stroke-width="6"/>
      <circle cx="640" cy="245" r="95" fill="#f59e0b" stroke="#b45309" stroke-width="6"/>
      <path d="M640 245 L640 150 A95 95 0 0 1 735 245 Z" fill="#fde047"/>
      <rect x="130" y="405" width="540" height="68" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="4"/>
      <rect x="165" y="424" width="110" height="30" rx="10" fill="#dbeafe"/>
      <rect x="305" y="424" width="110" height="30" rx="10" fill="#dcfce7"/>
      <rect x="445" y="424" width="110" height="30" rx="10" fill="#fef3c7"/>
      <circle cx="605" cy="439" r="16" fill="#ef4444"/>
    `;
  } else if (/music|arte|color|pittur|suon|note/.test(text)) {
    motif = `
      <rect width="800" height="600" fill="#fffbeb"/>
      <circle cx="400" cy="300" r="215" fill="#fef3c7"/>
      <path d="M210 380 C160 320 175 200 285 160 C395 120 560 150 600 250 C630 325 560 390 485 370 C445 360 445 415 390 435 C315 460 245 425 210 380 Z" fill="#ffffff" stroke="#d97706" stroke-width="8"/>
      <circle cx="275" cy="240" r="28" fill="#ef4444"/>
      <circle cx="365" cy="205" r="28" fill="#3b82f6"/>
      <circle cx="465" cy="215" r="28" fill="#10b981"/>
      <circle cx="535" cy="285" r="28" fill="#f59e0b"/>
      <circle cx="275" cy="340" r="26" fill="#8b5cf6"/>
      <path d="M585 120 L585 265" stroke="#1e293b" stroke-width="10" stroke-linecap="round"/>
      <path d="M585 120 L665 98 L665 240" stroke="#1e293b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <ellipse cx="562" cy="272" rx="28" ry="20" fill="#1e293b" transform="rotate(-15 562 272)"/>
      <ellipse cx="642" cy="248" rx="28" ry="20" fill="#1e293b" transform="rotate(-15 642 248)"/>
    `;
  } else if (/stori|egiz|roman|greci|medioev|castell|piramid|preistor|antic/.test(text)) {
    motif = `
      <defs>
        <linearGradient id="gHistSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isYoung ? '#fde68a' : '#fef3c7'}"/>
          <stop offset="100%" stop-color="#fde047" stop-opacity="0.35"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gHistSky)"/>
      <circle cx="640" cy="120" r="56" fill="#f59e0b" opacity="0.88"/>
      <path d="M0 440 Q240 410 480 435 T800 420 L800 600 L0 600 Z" fill="#d97706" opacity="0.35"/>
      <polygon points="120,440 285,180 450,440" fill="#d97706"/>
      <polygon points="285,180 450,440 355,440" fill="#b45309"/>
      <polygon points="390,440 520,245 650,440" fill="#f59e0b"/>
      <polygon points="520,245 650,440 570,440" fill="#d97706"/>
      <rect x="145" y="455" width="510" height="24" rx="10" fill="#92400e" opacity="0.8"/>
    `;
  } else if (/geograf|montagn|fium|vulcan|mapp|continent|itali|europa|regioni|clima/.test(text)) {
    motif = `
      <defs>
        <linearGradient id="gGeoSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#bae6fd"/>
          <stop offset="100%" stop-color="#e0f2fe"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gGeoSky)"/>
      <polygon points="80,430 250,170 420,430" fill="#64748b"/>
      <polygon points="250,170 296,240 264,254 242,238 205,244" fill="#ffffff"/>
      <polygon points="310,430 490,145 670,430" fill="#475569"/>
      <polygon points="490,145 544,230 508,246 478,228 438,236" fill="#ffffff"/>
      <path d="M0 430 Q220 390 420 435 T800 410 L800 600 L0 600 Z" fill="#10b981"/>
      <path d="M360 432 Q415 475 340 520 T390 600 L470 600 Q415 535 460 490 T425 432 Z" fill="#0284c7"/>
      <circle cx="655" cy="110" r="46" fill="#fbbf24"/>
    `;
  } else if (/corp|uman|cuor|scheletr|cellul|biolog|sangue|digest|respir/.test(text)) {
    motif = `
      <rect width="800" height="600" fill="${isYoung ? '#fff1f2' : '#f8fafc'}"/>
      <circle cx="400" cy="285" r="195" fill="#ffe4e6" stroke="#fda4af" stroke-width="5"/>
      <circle cx="400" cy="285" r="120" fill="#ffffff" stroke="#fb7185" stroke-width="4"/>
      <path d="M400 352 C320 295 292 225 342 192 C374 172 400 202 400 220 C400 202 426 172 458 192 C508 225 480 295 400 352 Z" fill="#e11d48"/>
      <polyline points="200,430 300,430 330,385 360,465 395,360 425,445 455,410 485,430 600,430" fill="none" stroke="#0284c7" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  } else if (/italian|grammat|verb|nom|legg|scriv|fiab|raccont|poes|inglese|lingua/.test(text)) {
    motif = `
      <defs>
        <linearGradient id="gLit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${skyTop}"/>
          <stop offset="100%" stop-color="${skyBot}"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gLit)"/>
      <rect x="145" y="160" width="255" height="275" rx="18" fill="#ffffff" stroke="${accentA}" stroke-width="6"/>
      <rect x="400" y="160" width="255" height="275" rx="18" fill="#ffffff" stroke="${accentA}" stroke-width="6"/>
      <line x1="185" y1="225" x2="355" y2="225" stroke="${accentA}" stroke-width="10" stroke-linecap="round"/>
      <line x1="185" y1="270" x2="340" y2="270" stroke="#94a3b8" stroke-width="9" stroke-linecap="round"/>
      <line x1="185" y1="315" x2="325" y2="315" stroke="#cbd5e1" stroke-width="9" stroke-linecap="round"/>
      <circle cx="528" cy="265" r="56" fill="${accentB}" opacity="0.16"/>
      <path d="M472 372 L568 232 L592 248 L496 388 L462 396 Z" fill="#f59e0b" stroke="#b45309" stroke-width="4"/>
    `;
  } else if (/tecnolog|coding|robot|macchin|ingran|invenz/.test(text)) {
    motif = `
      <rect width="800" height="600" fill="#0f172a"/>
      <circle cx="290" cy="295" r="95" fill="none" stroke="#38bdf8" stroke-width="26" stroke-dasharray="34 22"/>
      <circle cx="290" cy="295" r="56" fill="#1e293b" stroke="#38bdf8" stroke-width="8"/>
      <circle cx="290" cy="295" r="22" fill="#fbbf24"/>
      <circle cx="495" cy="255" r="76" fill="none" stroke="#10b981" stroke-width="22" stroke-dasharray="28 18"/>
      <circle cx="495" cy="255" r="44" fill="#1e293b" stroke="#10b981" stroke-width="7"/>
      <circle cx="495" cy="255" r="18" fill="#f8fafc"/>
      <rect x="470" y="365" width="180" height="110" rx="20" fill="#1e293b" stroke="#60a5fa" stroke-width="6"/>
      <circle cx="525" cy="410" r="14" fill="#38bdf8"/>
      <circle cx="595" cy="410" r="14" fill="#38bdf8"/>
      <rect x="520" y="440" width="80" height="12" rx="6" fill="#fbbf24"/>
    `;
  } else {
    motif = `
      <defs>
        <linearGradient id="gEdu" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${skyTop}"/>
          <stop offset="100%" stop-color="${skyBot}"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#gEdu)"/>
      <circle cx="400" cy="285" r="190" fill="#ffffff" opacity="0.72"/>
      <rect x="190" y="210" width="210" height="220" rx="18" fill="${accentA}" opacity="0.92"/>
      <rect x="400" y="210" width="210" height="220" rx="18" fill="#ffffff" stroke="${accentA}" stroke-width="6"/>
      <line x1="435" y1="265" x2="570" y2="265" stroke="#94a3b8" stroke-width="10" stroke-linecap="round"/>
      <line x1="435" y1="305" x2="555" y2="305" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round"/>
      <line x1="435" y1="345" x2="540" y2="345" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round"/>
      <circle cx="295" cy="300" r="52" fill="#ffffff" opacity="0.24"/>
      <circle cx="590" cy="160" r="46" fill="${accentB}"/>
      <polygon points="590,126 600,150 626,152 606,168 612,194 590,180 568,194 574,168 554,152 580,150" fill="#fde047"/>
    `;
  }

  const badgeLabel = escapeXml(
    `${profile.shortGradeLabel} · ${profile.ageRangeLabel}`
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  ${motif}
  <rect x="32" y="516" width="320" height="52" rx="26" fill="rgba(15, 23, 42, 0.78)"/>
  <text x="192" y="549" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="#ffffff">${badgeLabel}</text>
</svg>`;
  return svgToDataUrl(svg);
}
