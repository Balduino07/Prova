import { getActiveQuestionTypes } from '../data/presets.ts';
import type {
  ColumnCalculationSpec,
  QuestionType,
  QuizConfig,
  QuizDocument,
  QuizQuestion,
} from '../types.ts';
import { generateColumnMathSeeds } from '../utils/columnMath.ts';

interface SeedQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswerIndex: number | null;
  correctAnswerText: string;
  explanation: string;
  suggestedRubric: string;
  columnCalculation?: ColumnCalculationSpec;
}

type FallbackAgeBand =
  | 'infanzia'
  | 'primaria_1_2'
  | 'primaria_3'
  | 'primaria_4_5'
  | 'secondaria';

function detectFallbackAgeBand(grade?: string): FallbackAgeBand {
  const g = (grade || '').toLowerCase();
  if (/\b(infanzia|materna|asilo)\b/.test(g) || /\b[345]\s*anni\b/.test(g)) {
    return 'infanzia';
  }
  if (
    /\b(secondaria|media|medie)\b/.test(g) ||
    g.includes('11-14') ||
    /\b(12|13)\s*anni\b/.test(g)
  ) {
    return 'secondaria';
  }
  if (
    /(?:^|[^a-z0-9])(1[ªa°]?|2[ªa°]?|prima|seconda)(?=$|[^a-z0-9àèéìòù])/.test(g)
  ) {
    return 'primaria_1_2';
  }
  if (/(?:^|[^a-z0-9])(3[ªa°]?|terza)(?=$|[^a-z0-9àèéìòù])/.test(g)) {
    return 'primaria_3';
  }
  return 'primaria_4_5';
}

const SOLAR_SYSTEM_BANK: SeedQuestion[] = [
  {
    type: 'multiple_choice',
    prompt:
      'Qual è la stella al centro del Sistema Solare che fornisce luce e calore a tutti i pianeti?',
    options: ['Il Sole', 'La Stella Polare', 'Sirio', 'Giove'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Il Sole',
    explanation:
      'Il Sole è la stella situata al centro del Sistema Solare ed è l’unica fonte diretta di luce e calore per i pianeti che gli ruotano attorno.',
    suggestedRubric:
      'Verifica la conoscenza del ruolo centrale del Sole nel Sistema Solare.',
  },
  {
    type: 'multiple_choice',
    prompt: 'Qual è il pianeta più vicino al Sole?',
    options: ['Venere', 'Mercurio', 'Marte', 'Terra'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Mercurio',
    explanation:
      'L’ordine dei pianeti a partire dal Sole è: Mercurio, Venere, Terra, Marte, Giove, Saturno, Urano e Nettuno.',
    suggestedRubric: 'Accerta la memorizzazione della sequenza ordinata dei pianeti.',
  },
  {
    type: 'true_false',
    prompt:
      'La Terra compie un giro completo attorno al Sole in circa 365 giorni, dando origine alle stagioni.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'Questo movimento si chiama moto di rivoluzione e dura circa 365 giorni e 6 ore; insieme all’inclinazione dell’asse terrestre determina le stagioni.',
    suggestedRubric:
      'Distinzione tra moto di rivoluzione (stagioni) e moto di rotazione (giorno/notte).',
  },
  {
    type: 'multiple_choice',
    prompt: 'Qual è il pianeta più grande di tutto il Sistema Solare?',
    options: ['Saturno', 'Nettuno', 'Giove', 'Urano'],
    correctAnswerIndex: 2,
    correctAnswerText: 'Giove',
    explanation:
      'Giove è un gigante gassoso ed è il pianeta più grande e massiccio del Sistema Solare.',
    suggestedRubric: 'Identificazione dei giganti gassosi.',
  },
  {
    type: 'true_false',
    prompt:
      'Marte è soprannominato il "pianeta azzurro" perché è ricoperto quasi interamente da oceani d’acqua liquida.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Falso',
    explanation:
      'È la Terra a essere chiamata "pianeta azzurro"; Marte è invece noto come "pianeta rosso" per la presenza di ossido di ferro sulle sue rocce.',
    suggestedRubric:
      'Riconoscimento delle caratteristiche distintive di Terra e Marte.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Quale pianeta è famoso per il suo spettacolare sistema di anelli di ghiaccio e polvere facilmente visibile al telescopio?',
    options: ['Mercurio', 'Marte', 'Saturno', 'Venere'],
    correctAnswerIndex: 2,
    correctAnswerText: 'Saturno',
    explanation:
      'Saturno possiede il sistema di anelli più esteso e luminoso del Sistema Solare, formato da miliardi di frammenti di ghiaccio e roccia.',
    suggestedRubric: 'Conoscenza degli elementi caratteristici dei pianeti esterni.',
  },
  {
    type: 'multiple_choice',
    prompt: 'Come si chiama l’unico satellite naturale della Terra?',
    options: ['Titano', 'La Luna', 'Fobos', 'Europa'],
    correctAnswerIndex: 1,
    correctAnswerText: 'La Luna',
    explanation:
      'La Luna ruota attorno alla Terra e riflette la luce del Sole, mostrando diverse fasi lunari durante il mese.',
    suggestedRubric: 'Distinzione tra pianeta e satellite naturale.',
  },
  {
    type: 'true_false',
    prompt:
      'I pianeti rocciosi (Mercurio, Venere, Terra e Marte) sono quelli più vicini al Sole.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'I primi quattro pianeti del Sistema Solare hanno una superficie solida e rocciosa, mentre i quattro più esterni sono giganti gassosi o ghiacciati.',
    suggestedRubric:
      'Classificazione tra pianeti interni rocciosi e pianeti esterni gassosi.',
  },
  {
    type: 'open',
    prompt:
      'Spiega con parole tue la differenza tra il moto di rotazione e il moto di rivoluzione della Terra e quali fenomeni provocano.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'La rotazione è il giro della Terra su se stessa (24 ore) e causa il giorno e la notte; la rivoluzione è il giro attorno al Sole (365 giorni) e determina l’alternarsi delle stagioni.',
    explanation:
      'Ricorda: rotazione significa girare su se stessa come una trottola in 24 ore (giorno/notte); rivoluzione significa percorrere l’orbita attorno al Sole in un anno (stagioni).',
    suggestedRubric:
      '2 pt: cita entrambi i movimenti con durata corretta e fenomeni associati (giorno/notte e stagioni). 1 pt: risposta parziale. 0 pt: risposta errata.',
  },
  {
    type: 'multiple_choice',
    prompt: 'Quale tra questi pianeti è il più lontano dal Sole?',
    options: ['Urano', 'Saturno', 'Nettuno', 'Giove'],
    correctAnswerIndex: 2,
    correctAnswerText: 'Nettuno',
    explanation:
      'Nettuno è l’ottavo e ultimo pianeta del Sistema Solare in ordine di distanza dal Sole.',
    suggestedRubric: 'Verifica della posizione di Nettuno.',
  },
  {
    type: 'open',
    prompt:
      'Perché sulla Terra è possibile la vita mentre sugli altri pianeti del Sistema Solare no? Indica almeno due motivi.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'Grazie alla giusta distanza dal Sole (temperature adatte), alla presenza di acqua allo stato liquido e all’atmosfera ricca di ossigeno che ci protegge.',
    explanation:
      'La Terra si trova nella fascia abitabile: ha acqua liquida, un’atmosfera respirabile e una temperatura media mite.',
    suggestedRubric:
      'Criteri: presenza di acqua liquida, atmosfera/ossigeno, giusta distanza/temperatura dal Sole (almeno due motivazioni chiare).',
  },
];

const ADDITION_PROPERTIES_BANK: SeedQuestion[] = [
  {
    type: 'multiple_choice',
    prompt:
      'Quale proprietà dell’addizione afferma che "cambiando l’ordine degli addendi, il risultato non cambia"?',
    options: [
      'Proprietà commutativa',
      'Proprietà associativa',
      'Proprietà invariantiva',
      'Proprietà distributiva',
    ],
    correctAnswerIndex: 0,
    correctAnswerText: 'Proprietà commutativa',
    explanation:
      'La proprietà commutativa permette di scambiare l’ordine degli addendi ottenendo sempre la stessa somma: ad esempio 14 + 6 = 6 + 14 = 20.',
    suggestedRubric: 'Riconoscimento della definizione di proprietà commutativa.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Quale numero è chiamato "elemento neutro" dell’addizione perché sommato a qualsiasi numero non lo modifica?',
    options: ['1', '10', '0', '2'],
    correctAnswerIndex: 2,
    correctAnswerText: '0',
    explanation:
      'Lo zero (0) è l’elemento neutro dell’addizione: infatti 25 + 0 = 25 e 0 + 25 = 25.',
    suggestedRubric: 'Conoscenza del ruolo dello 0 nell’addizione.',
  },
  {
    type: 'true_false',
    prompt:
      'Nell’uguaglianza 12 + 8 + 5 = (12 + 8) + 5 = 20 + 5 = 25 è stata applicata la proprietà associativa.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'La proprietà associativa afferma che sostituendo a due o più addendi la loro somma, il risultato finale non cambia.',
    suggestedRubric: 'Identificazione pratica della proprietà associativa.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Osserva il calcolo: 36 + 24 = 30 + 6 + 20 + 4. Quale proprietà è stata utilizzata?',
    options: [
      'Proprietà commutativa',
      'Proprietà dissociativa',
      'Proprietà associativa',
      'Nessuna proprietà',
    ],
    correctAnswerIndex: 1,
    correctAnswerText: 'Proprietà dissociativa',
    explanation:
      'Con la proprietà dissociativa si sostituisce un addendo con due o più numeri la cui somma è uguale all’addendo stesso (36 = 30 + 6).',
    suggestedRubric: 'Distinzione tra proprietà associativa e dissociativa.',
  },
  {
    type: 'true_false',
    prompt:
      'La proprietà commutativa si usa spesso come prova dell’addizione per verificare se il calcolo in colonna è esatto.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'Per fare la prova dell’addizione si esegue di nuovo il calcolo scambiando l’ordine degli addendi grazie alla proprietà commutativa.',
    suggestedRubric: 'Collegamento tra proprietà commutativa e verifica del calcolo.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Quale raggruppamento rende più veloce il calcolo mentale di 17 + 25 + 3?',
    options: [
      '(17 + 25) + 3',
      '(17 + 3) + 25',
      '(25 + 3) + 17',
      '17 + 2 + 5 + 3',
    ],
    correctAnswerIndex: 1,
    correctAnswerText: '(17 + 3) + 25',
    explanation:
      'Unendo 17 + 3 si forma subito la decina intera 20; poi 20 + 25 = 45 risulta immediato!',
    suggestedRubric:
      'Uso strategico delle proprietà per formare numeri amici della decina.',
  },
  {
    type: 'true_false',
    prompt:
      'Se sommi 1 a qualsiasi numero naturale, ottieni sempre lo stesso numero di partenza.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Falso',
    explanation:
      'Sommando 1 si ottiene il numero successivo; solo sommando 0 (elemento neutro) si ottiene il numero di partenza.',
    suggestedRubric: 'Consolidamento del concetto di elemento neutro.',
  },
  {
    type: 'multiple_choice',
    prompt: 'Come si chiamano i numeri che vengono sommati in un’addizione?',
    options: ['Fattori', 'Addendi', 'Divisori', 'Quozienti'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Addendi',
    explanation:
      'I termini dell’addizione si chiamano addendi, mentre il risultato si chiama somma o totale.',
    suggestedRubric: 'Padronanza del lessico matematico specifico.',
  },
  {
    type: 'open',
    prompt:
      'Risolvi l’addizione 48 + 32 + 12 mostrando passo dopo passo come usi le proprietà dell’addizione per fare il calcolo a mente.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'Scambio l’ordine (commutativa): 48 + 12 + 32; poi associo (48 + 12) = 60 (associativa); infine 60 + 32 = 92.',
    explanation:
      'Combinando proprietà commutativa e associativa è facile formare 60 con 48 + 12 e aggiungere poi 32 ottenendo 92.',
    suggestedRubric:
      'Verifica che l’alunno indichi i passaggi corretti (es. 48 + 12 = 60, poi + 32 = 92) nominando almeno una proprietà.',
  },
  {
    type: 'open',
    prompt:
      'Scrivi un esempio numerico di proprietà dissociativa e spiega come hai scomposto uno degli addendi.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'Esempio: 27 + 13 = (20 + 7) + (10 + 3) = 30 + 10 = 40. Ho scomposto 27 in 20 + 7 e 13 in 10 + 3.',
    explanation:
      'Dissociare significa scomporre un addendo in altri addendi più semplici da sommare a mente.',
    suggestedRubric:
      'Correttezza della scomposizione additiva e risultato esatto dell’esempio proposto.',
  },
];

const LIFE_CYCLE_BANK: SeedQuestion[] = [
  {
    type: 'multiple_choice',
    prompt:
      'Qual è la sequenza corretta delle fasi del ciclo vitale di ogni essere vivente?',
    options: [
      'Nasce, cresce, si riproduce, muore',
      'Cresce, nasce, muore, si riproduce',
      'Nasce, si riproduce, cresce, muore',
      'Cresce, si nutre, dorme, cambia colore',
    ],
    correctAnswerIndex: 0,
    correctAnswerText: 'Nasce, cresce, si riproduce, muore',
    explanation:
      'Tutti gli esseri viventi (piante, animali e esseri umani) attraversano quattro tappe fondamentali: nascita, crescita, riproduzione e morte.',
    suggestedRubric: 'Sequenzialità logica delle fasi del ciclo vitale.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Quale tra questi elementi NON è un essere vivente perché non compie il ciclo vitale?',
    options: ['Una quercia', 'Un sasso di fiume', 'Una formica', 'Un fungo'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Un sasso di fiume',
    explanation:
      'Il sasso è un elemento non vivente: non nasce da altri sassi, non si nutre, non cresce autonomamente e non si riproduce.',
    suggestedRubric: 'Distinzione tra esseri viventi e non viventi.',
  },
  {
    type: 'true_false',
    prompt:
      'Anche le piante sono esseri viventi perché nascono da un seme, crescono, producono nuovi semi e poi muoiono.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'Le piante compiono un vero e proprio ciclo vitale e si nutrono producendo il proprio nutrimento tramite la fotosintesi.',
    suggestedRubric: 'Riconoscimento del regno vegetale come esseri viventi.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Come si chiama la straordinaria trasformazione che porta un bruco a diventare crisalide e poi farfalla?',
    options: ['Germinazione', 'Metamorfosi', 'Fotosintesi', 'Impollinazione'],
    correctAnswerIndex: 1,
    correctAnswerText: 'Metamorfosi',
    explanation:
      'La metamorfosi è il cambiamento profondo di forma e struttura che alcuni animali (come farfalle e rane) attraversano crescendo.',
    suggestedRubric: 'Uso del termine scientifico corretto (metamorfosi).',
  },
  {
    type: 'true_false',
    prompt:
      'Il girino respira nell’acqua con le branchie prima di trasformarsi in rana adulta capace di respirare anche sulla terraferma.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'Durante la metamorfosi degli anfibi, il girino vive in acqua respirando con le branchie e sviluppa poi zampe e polmoni.',
    suggestedRubric: 'Comprensione del ciclo vitale degli anfibi.',
  },
  {
    type: 'multiple_choice',
    prompt:
      'Cosa serve principalmente a un seme per iniziare la germinazione e far spuntare la piantina?',
    options: [
      'Buio assoluto e ghiaccio',
      'Acqua, calore adatto e aria',
      'Vento forte e sabbia asciutta',
      'Sola luce artificiale senza acqua',
    ],
    correctAnswerIndex: 1,
    correctAnswerText: 'Acqua, calore adatto e aria',
    explanation:
      'La germinazione inizia quando il seme assorbe acqua e trova la giusta temperatura e ossigeno per far crescere radichetta e fusticino.',
    suggestedRubric: 'Conoscenza dei bisogni fondamentali per la germinazione.',
  },
  {
    type: 'multiple_choice',
    prompt: 'In quale ordine avvengono gli stadi di sviluppo della farfalla?',
    options: [
      'Uovo ➔ Bruco ➔ Crisalide ➔ Farfalla',
      'Bruco ➔ Uovo ➔ Farfalla ➔ Crisalide',
      'Crisalide ➔ Uovo ➔ Bruco ➔ Farfalla',
      'Uovo ➔ Crisalide ➔ Bruco ➔ Farfalla',
    ],
    correctAnswerIndex: 0,
    correctAnswerText: 'Uovo ➔ Bruco ➔ Crisalide ➔ Farfalla',
    explanation:
      'Dall’uovo nasce la larva (bruco), che si nutre e si trasforma in pupa/crisalide prima di schiudersi come farfalla adulta.',
    suggestedRubric: 'Ordine esatto della metamorfosi completa.',
  },
  {
    type: 'true_false',
    prompt:
      'La fase di riproduzione è importante perché permette alla specie di continuare a esistere nel tempo.',
    options: ['Vero', 'Falso'],
    correctAnswerIndex: 0,
    correctAnswerText: 'Vero',
    explanation:
      'Generando nuovi individui della stessa specie, gli esseri viventi garantiscono la continuità della vita sulla Terra.',
    suggestedRubric: 'Comprensione della funzione biologica della riproduzione.',
  },
  {
    type: 'open',
    prompt:
      'Descrivi il ciclo vitale di una pianta partendo dal seme fino alla formazione del frutto.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'Il seme germoglia grazie ad acqua e calore; spuntano radici e fusto; la pianta cresce e mette foglie; fa i fiori che vengono impollinati e diventano frutti contenenti nuovi semi.',
    explanation:
      'Dal seme si sviluppa la piantina, che cresce fino a fiorire e produrre frutti con nuovi semi pronti a ricominciare il ciclo.',
    suggestedRubric:
      'Presenza di almeno 4 passaggi chiave nell’ordine giusto: seme, germoglio/radici, pianta adulta/fiore, frutto con nuovi semi.',
  },
  {
    type: 'open',
    prompt:
      'Fai un esempio di un essere vivente e di un elemento non vivente spiegando due differenze tra loro.',
    options: [],
    correctAnswerIndex: null,
    correctAnswerText:
      'Esempio: un cane (vivente) e una sedia o pietra (non vivente). Il cane nasce, cresce, respira, si nutre e può avere cuccioli; la pietra non cresce e non si riproduce.',
    explanation:
      'Gli esseri viventi svolgono funzioni vitali (nutrirsi, respirare, crescere, riprodursi), mentre i non viventi no.',
    suggestedRubric:
      'Esempi corretti e indicazione di almeno due caratteristiche proprie dei viventi.',
  },
];

function extractStrictSourceStatements(documentText: string): string[] {
  const cleanedRaw = documentText
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/---+\s*(?:INIZIO|FINE)[^-\n]*---+/gi, '\n');

  const isNoiseLine = (s: string): boolean => {
    const trimmed = s.trim();
    if (!trimmed || trimmed.length < 16) return true;
    if (/^https?:\/\//i.test(trimmed)) return true;
    if (/^(?:pag(?:ina)?\.?\s*\d+(?:\s*(?:di|\/)\s*\d+)?|\d+\s*\/\s*\d+)$/i.test(trimmed)) {
      return true;
    }
    const letterCount = (trimmed.match(/[a-zA-ZàèéìòùÀÈÉÌÒÙ]/g) || []).length;
    if (letterCount < 10 || letterCount / trimmed.length < 0.45) return true;
    return false;
  };

  const normalizedLines = cleanedRaw
    .split('\n')
    .map((line) => line.replace(/^[\s\-*•●◦▪▫➤►\d.)]+/, '').trim())
    .filter((line) => !isNoiseLine(line) && line.length <= 420);

  const paragraphBlocks = cleanedRaw
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 16);

  const sentenceCandidates: string[] = [];
  for (const block of paragraphBlocks) {
    const parts = block.split(/(?<=[.!?])\s+|;\s+/);
    for (const part of parts) {
      const s = part.trim();
      if (isNoiseLine(s)) continue;
      if (s.length <= 360) {
        sentenceCandidates.push(s);
      } else {
        // Spezza frasi molto lunghe alle virgole o congiunzioni senza perderne i concetti
        const subClauses = s
          .split(/,\s+(?=(?:mentre|inoltre|tuttavia|perch[eé]|poich[eé]|infatti|quindi|dove|quando|che\s))/i)
          .map((c) => c.trim())
          .filter((c) => !isNoiseLine(c) && c.length <= 360);
        if (subClauses.length > 0) {
          sentenceCandidates.push(...subClauses);
        } else {
          const clipped = s.slice(0, 340);
          const lastSpace = clipped.lastIndexOf(' ');
          sentenceCandidates.push(lastSpace > 120 ? `${clipped.slice(0, lastSpace)}...` : clipped);
        }
      }
    }
  }

  const combined: string[] = [];
  const seen = new Set<string>();
  for (const item of [...sentenceCandidates, ...normalizedLines]) {
    const clean = item.replace(/\s+/g, ' ').trim();
    if (isNoiseLine(clean) || clean.length > 380) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(clean);
  }
  return combined;
}

function buildFalseStatementVariant(fact: string): string | null {
  const clean = fact.trim().replace(/[.]+$/, '');
  const numberMatch = clean.match(/\b(\d+(?:[.,]\d+)?)\b/);
  if (numberMatch && numberMatch[1]) {
    const rawNum = numberMatch[1];
    const parsed = Number(rawNum.replace(',', '.'));
    if (Number.isFinite(parsed)) {
      const altered =
        parsed === 0
          ? 5
          : parsed < 10
            ? parsed + 3
            : parsed >= 1000
              ? parsed + 25
              : Math.round(parsed * 2);
      return `${clean.replace(rawNum, String(altered))}.`;
    }
  }

  const swapPairs: Array<[RegExp, string]> = [
    [/\bsempre\b/i, 'mai'],
    [/\bmai\b/i, 'sempre'],
    [/\bobbligatorio\b/i, 'vietato'],
    [/\bobbligatoria\b/i, 'vietata'],
    [/\bobbligatori\b/i, 'facoltativi'],
    [/\bvietato\b/i, 'sempre consentito'],
    [/\bconsentito\b/i, 'sempre vietato'],
    [/\bprima\b/i, 'soltanto dopo'],
    [/\bdopo\b/i, 'prima'],
    [/\btutti\b/i, 'nessuno di essi'],
    [/\btutte\b/i, 'nessuna di esse'],
    [/\baumenta\b/i, 'diminuisce sempre'],
    [/\bdiminuisce\b/i, 'aumenta sempre'],
    [/\bmaggiore\b/i, 'minore'],
    [/\bminore\b/i, 'maggiore'],
    [/\bvero\b/i, 'falso'],
    [/\binterno\b/i, 'esterno'],
    [/\besterno\b/i, 'interno'],
    [/\bè\b/i, 'non è'],
    [/\bsono\b/i, 'non sono'],
    [/\bnon\s+/i, ''],
  ];

  for (const [pattern, replacement] of swapPairs) {
    if (pattern.test(clean)) {
      const modified = clean.replace(pattern, replacement).replace(/\s+/g, ' ').trim();
      if (modified.toLowerCase() !== clean.toLowerCase() && modified.length >= 12) {
        return `${modified}.`;
      }
    }
  }

  return null;
}

const ITALIAN_STOPWORDS = new Set([
  'della', 'dello', 'delle', 'degli', 'nella', 'nello', 'nelle', 'negli',
  'sulla', 'sullo', 'sulle', 'sugli', 'alla', 'allo', 'alle', 'agli',
  'questo', 'questa', 'questi', 'queste', 'quello', 'quella', 'quelli', 'quelle',
  'come', 'quando', 'dove', 'perche', 'perché', 'mentre', 'inoltre', 'quindi',
  'tuttavia', 'infatti', 'anche', 'molto', 'tutto', 'tutti', 'tutte', 'ogni',
  'essere', 'avere', 'fare', 'sono', 'stato', 'stata', 'stati', 'state',
  'attraverso', 'secondo', 'primo', 'prima', 'dopo', 'tra', 'fra', 'con', 'per',
  'che', 'non', 'una', 'uno', 'gli', 'dei', 'dal', 'dalla', 'dalle', 'dagli',
]);

function splitFactForQuestion(fact: string): {
  prompt: string;
  answer: string;
  keyTerm: string;
} | null {
  const clean = fact.trim().replace(/[.]+$/, '');

  const colonIdx = clean.indexOf(':');
  if (colonIdx > 4 && colonIdx < clean.length - 6) {
    const left = clean.slice(0, colonIdx).trim();
    const right = clean.slice(colonIdx + 1).trim();
    if (left.length >= 4 && left.length <= 90 && right.length >= 4) {
      return {
        prompt: `Secondo il documento, che cosa riguarda "${left}"?`,
        answer: right.length > 160 ? `${right.slice(0, 157)}...` : right,
        keyTerm: left,
      };
    }
  }

  const defMatch = clean.match(
    /^(.{4,70}?)\s+(è|sono|indica|indicano|significa|serve a|servono a|permette di|permettono di|contiene|contengono|prevede|prevedono|comprende|comprendono|produce|producono|trasforma|trasformano|avviene|avvengono|consiste in|si trova|si trovano|si divide in|rappresenta|rappresentano|utilizza|utilizzano|ha|hanno)\s+(.{6,200})$/i
  );
  if (defMatch) {
    const subjectPart = defMatch[1].trim();
    const verbPart = defMatch[2].trim().toLowerCase();
    const predicatePart = defMatch[3].trim();
    const clippedPredicate =
      predicatePart.length > 150 ? `${predicatePart.slice(0, 147)}...` : predicatePart;
    if (verbPart === 'è' || verbPart === 'sono') {
      return {
        prompt: `Secondo il testo, che cosa ${verbPart} ${subjectPart.charAt(0).toLowerCase()}${subjectPart.slice(1)}?`,
        answer: clippedPredicate,
        keyTerm: subjectPart,
      };
    }
    return {
      prompt: `In base al documento, che cosa ${verbPart} "${subjectPart}"?`,
      answer: clippedPredicate,
      keyTerm: subjectPart,
    };
  }

  const numMatch = clean.match(
    /\b(\d+(?:[.,]\d+)?(?:\s*(?:%|minuti|ore|giorni|mesi|anni|metri|km|kg|g|cm|mm|ml|litri|euro|punti|gradi|°C|secolo))?)\b/i
  );
  if (numMatch && numMatch[1]) {
    const val = numMatch[1].trim();
    const masked = clean.replace(val, '_____');
    return {
      prompt: `Completa l’affermazione tratta dal documento con il dato corretto: "${masked}."`,
      answer: val,
      keyTerm: val,
    };
  }

  // Fallback cloze su parola chiave significativa estratta direttamente dal testo
  const words = clean.match(/[A-Za-zÀ-ÖØ-öø-ÿ]{5,}/g) || [];
  const candidates = words.filter((w) => !ITALIAN_STOPWORDS.has(w.toLowerCase()));
  if (candidates.length > 0) {
    const chosen = candidates.sort((a, b) => b.length - a.length)[0];
    const masked = clean.replace(new RegExp(`\\b${chosen}\\b`), '_____');
    if (masked !== clean) {
      return {
        prompt: `Completa con il termine esatto presente nel documento: "${masked}."`,
        answer: chosen,
        keyTerm: chosen,
      };
    }
  }

  return null;
}

function buildSourceBasedQuestions(
  cleanTopic: string,
  grade: string,
  documentText?: string
): SeedQuestion[] {
  const ageBand = detectFallbackAgeBand(grade);
  const statements = documentText ? extractStrictSourceStatements(documentText) : [];

  if (statements.length > 0) {
    const docSeeds: SeedQuestion[] = [];
    const maxFacts = Math.min(statements.length, 30);

    for (let i = 0; i < maxFacts; i++) {
      const fact = statements[i];
      const makeFalse = i % 2 === 1;
      const falseVariant = makeFalse ? buildFalseStatementVariant(fact) : null;
      const tfIsTrue = !(makeFalse && falseVariant);

      docSeeds.push({
        type: 'true_false',
        prompt: tfIsTrue ? fact : (falseVariant as string),
        options: ['Vero', 'Falso'],
        correctAnswerIndex: tfIsTrue ? 0 : 1,
        correctAnswerText: tfIsTrue ? 'Vero' : 'Falso',
        explanation: tfIsTrue
          ? `L’affermazione è vera secondo il testo: ${fact}`
          : `L’affermazione è falsa. Il testo indica invece: ${fact}`,
        suggestedRubric: 'Verifica puntuale della comprensione del testo.',
      });

      const structured = splitFactForQuestion(fact);
      const otherAnswers = statements
        .filter((_, idx) => idx !== i)
        .map((other) => {
          const parsedOther = splitFactForQuestion(other);
          return parsedOther ? parsedOther.answer : other;
        })
        .filter((ans) => ans && ans.length <= 160);

      if (structured) {
        const isSingleWordAnswer = !structured.answer.includes(' ');
        const wrongOptions: string[] = [];
        for (const cand of otherAnswers) {
          if (wrongOptions.length >= 3) break;
          if (isSingleWordAnswer && cand.split(/\s+/).length > 4) continue;
          if (
            cand.toLowerCase() !== structured.answer.toLowerCase() &&
            !wrongOptions.some((w) => w.toLowerCase() === cand.toLowerCase())
          ) {
            wrongOptions.push(cand);
          }
        }
        if (wrongOptions.length < 3 && isSingleWordAnswer) {
          // Estrai altre parole chiave dal documento come distrattori plausibili
          const docWords = (documentText || '').match(/[A-Za-zÀ-ÖØ-öø-ÿ]{5,}/g) || [];
          for (const w of docWords) {
            if (wrongOptions.length >= 3) break;
            if (
              !ITALIAN_STOPWORDS.has(w.toLowerCase()) &&
              w.toLowerCase() !== structured.answer.toLowerCase() &&
              !wrongOptions.some((x) => x.toLowerCase() === w.toLowerCase())
            ) {
              wrongOptions.push(w);
            }
          }
        }
        const alteredWrong = buildFalseStatementVariant(structured.answer);
        if (
          alteredWrong &&
          wrongOptions.length < 3 &&
          alteredWrong.toLowerCase() !== structured.answer.toLowerCase()
        ) {
          wrongOptions.push(alteredWrong.replace(/\.$/, ''));
        }
        const fillerDistractors = [
          'Nessuna delle altre alternative indicate',
          'Un dato non presente nel testo esaminato',
          'Il contrario rispetto a quanto descritto nel testo',
        ];
        for (const f of fillerDistractors) {
          if (wrongOptions.length >= 3) break;
          if (!wrongOptions.includes(f)) wrongOptions.push(f);
        }
        const pos = i % 4;
        const mcOpts = [...wrongOptions.slice(0, 3)];
        mcOpts.splice(pos, 0, structured.answer);

        docSeeds.push({
          type: 'multiple_choice',
          prompt: structured.prompt,
          options: mcOpts,
          correctAnswerIndex: pos,
          correctAnswerText: structured.answer,
          explanation: fact,
          suggestedRubric: 'Comprensione puntuale dell’informazione richiesta.',
        });

        docSeeds.push({
          type: 'open',
          prompt:
            ageBand === 'infanzia' || ageBand === 'primaria_1_2'
              ? `Racconta con parole semplici che cosa dice il testo su: ${structured.keyTerm}.`
              : `Spiega con parole tue quanto riportato nel documento riguardo a: ${structured.keyTerm}.`,
          options: [],
          correctAnswerIndex: null,
          correctAnswerText: fact,
          explanation: fact,
          suggestedRubric:
            'Correttezza delle informazioni riportate e chiarezza della frase.',
        });
      } else {
        const mcWrong: string[] = [];
        for (const cand of otherAnswers) {
          if (mcWrong.length >= 2) break;
          if (cand.toLowerCase() !== fact.toLowerCase()) {
            mcWrong.push(cand);
          }
        }
        const falseVar = buildFalseStatementVariant(fact);
        if (falseVar && mcWrong.length < 3) {
          mcWrong.push(falseVar);
        }
        while (mcWrong.length < 3) {
          mcWrong.push(
            mcWrong.length === 1
              ? 'Questa indicazione è contraria a quanto riportato nel testo'
              : 'Questo dettaglio non corrisponde al contenuto del documento'
          );
        }
        const pos = i % 4;
        const mcOpts = [...mcWrong.slice(0, 3)];
        mcOpts.splice(pos, 0, fact);

        docSeeds.push({
          type: 'multiple_choice',
          prompt:
            ageBand === 'primaria_1_2'
              ? 'Quale di queste frasi racconta una cosa vera del testo?'
              : 'Quale tra le seguenti affermazioni corrisponde correttamente al testo allegato?',
          options: mcOpts,
          correctAnswerIndex: pos,
          correctAnswerText: fact,
          explanation: fact,
          suggestedRubric: 'Riconoscimento dell’informazione esatta.',
        });
      }
    }

    docSeeds.push({
      type: 'open',
      prompt:
        ageBand === 'infanzia' || ageBand === 'primaria_1_2'
          ? `Scrivi con parole tue due cose importanti che hai letto su "${cleanTopic}".`
          : `Sintetizza in modo chiaro e ordinato gli aspetti principali del documento su "${cleanTopic}".`,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: statements.slice(0, 3).join(' '),
      explanation: `Sintesi dei contenuti principali su "${cleanTopic}".`,
      suggestedRubric: 'Completezza, precisione e chiarezza espositiva.',
    });

    return docSeeds;
  }

  return [
    {
      type: 'open',
      prompt:
        ageBand === 'primaria_1_2'
          ? `Scrivi con parole tue che cosa hai osservato o letto in "${cleanTopic}".`
          : `Descrivi gli aspetti principali e i dati essenziali trattati in "${cleanTopic}".`,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: `Esposizione chiara e ordinata degli elementi principali di "${cleanTopic}".`,
      explanation: `Domanda aperta centrata sui contenuti reali di "${cleanTopic}".`,
      suggestedRubric:
        'Pertinenza rispetto al contenuto presentato, precisione terminologica e chiarezza.',
    },
    {
      type: 'open',
      prompt: `Indica almeno due parole chiave o concetti fondamentali presenti in "${cleanTopic}" e spiegali brevemente.`,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: `Individuazione e spiegazione chiara di almeno due elementi chiave di "${cleanTopic}".`,
      explanation: 'L’individuazione dei termini essenziali dimostra comprensione diretta del testo.',
      suggestedRubric: 'Scelta appropriata dei concetti e correttezza della spiegazione.',
    },
  ];
}

function normalizeSubjectCategory(subject?: string): string {
  const s = (subject || '').toLowerCase();
  if (s.includes('scienz')) return 'scienze';
  if (s.includes('matem') || s.includes('geometr')) return 'matematica';
  if (s.includes('stor')) return 'storia';
  if (s.includes('geograf')) return 'geografia';
  if (s.includes('italian') || s.includes('grammat')) return 'italiano';
  if (s.includes('ingles')) return 'inglese';
  if (s.includes('tecnolog') || s.includes('informat')) return 'tecnologia';
  if (s.includes('arte')) return 'arte';
  if (s.includes('music')) return 'musica';
  if (s.includes('civica')) return 'ed_civica';
  return 'general';
}

function buildAdaptiveTopicQuestions(
  topic: string,
  grade: string,
  _difficulty: string,
  subject?: string,
  documentText?: string,
  hasAttachedDocuments = false
): SeedQuestion[] {
  const cleanTopic = topic.trim() || 'Argomento di classe';

  if (hasAttachedDocuments) {
    return buildSourceBasedQuestions(cleanTopic, grade, documentText);
  }

  const ageBand = detectFallbackAgeBand(grade);
  const subjCat = normalizeSubjectCategory(subject);
  const isYoung = ageBand === 'infanzia' || ageBand === 'primaria_1_2';

  if (subjCat === 'scienze') {
    return [
      {
        type: 'multiple_choice',
        prompt: isYoung
          ? `Quando osserviamo "${cleanTopic}" in natura o durante un esperimento, che cosa notiamo per prima cosa?`
          : `Quale caratteristica o trasformazione osservabile distingue maggiormente "${cleanTopic}"?`,
        options: [
          `I cambiamenti concreti, gli elementi e le proprietà che caratterizzano ${cleanTopic}`,
          'Solo il colore della copertina del quaderno',
          'Elementi casuali che non cambiano mai in nessuna condizione',
          'Oggetti che non hanno alcun rapporto con la natura o la materia',
        ],
        correctAnswerIndex: 0,
        correctAnswerText: `I cambiamenti concreti, gli elementi e le proprietà che caratterizzano ${cleanTopic}`,
        explanation: `In Scienze analizziamo le proprietà reali, le parti e le trasformazioni legate a "${cleanTopic}".`,
        suggestedRubric: `Riconoscimento delle caratteristiche scientifiche di ${cleanTopic}.`,
      },
      {
        type: 'true_false',
        prompt: `Per verificare un fenomeno legato a "${cleanTopic}", gli scienziati osservano con attenzione e raccolgono dati reali durante un esperimento.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 0,
        correctAnswerText: 'Vero',
        explanation:
          'Il metodo scientifico si basa sull’osservazione diretta, sulle ipotesi e sulla verifica sperimentale.',
        suggestedRubric: 'Comprensione dell’osservazione scientifica.',
      },
      {
        type: 'multiple_choice',
        prompt: `Durante un’indagine su "${cleanTopic}", che cosa permette di spiegare correttamente perché avviene un fenomeno?`,
        options: [
          'Collegare la causa osservata con l’effetto che si produce',
          'Tirare a indovinare senza fare alcuna prova',
          'Cambiare i risultati anche se l’esperimento mostra il contrario',
          'Ignorare completamente le condizioni dell’ambiente',
        ],
        correctAnswerIndex: 0,
        correctAnswerText:
          'Collegare la causa osservata con l’effetto che si produce',
        explanation: `Capire la relazione tra causa ed effetto aiuta a spiegare come funziona "${cleanTopic}".`,
        suggestedRubric: 'Individuazione del nesso causa-effetto.',
      },
      {
        type: 'true_false',
        prompt: `Le caratteristiche di "${cleanTopic}" restano identiche in qualunque ambiente, anche se cambiano temperatura, luce o acqua disponibile.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 1,
        correctAnswerText: 'Falso',
        explanation:
          'I fenomeni naturali ed ecologici dipendono spesso dalle condizioni ambientali come temperatura, acqua, aria e luce.',
        suggestedRubric: 'Valutazione dell’influenza dei fattori ambientali.',
      },
      {
        type: 'open',
        prompt: isYoung
          ? `Disegna a parole o racconta un esempio di "${cleanTopic}" che puoi vedere intorno a te.`
          : `Spiega con parole tue come funziona o da quali parti è formato "${cleanTopic}" e fai un esempio reale.`,
        options: [],
        correctAnswerIndex: null,
        correctAnswerText: `Descrizione precisa degli elementi principali di "${cleanTopic}" accompagnata da un esempio concreto osservabile.`,
        explanation: `Collegare "${cleanTopic}" a fenomeni concreti dimostra una comprensione scientifica autentica.`,
        suggestedRubric:
          'Correttezza scientifica, precisione dei termini ed esempio pertinente.',
      },
    ];
  }

  if (subjCat === 'matematica') {
    return [
      {
        type: 'multiple_choice',
        prompt: `Quando risolvi un esercizio su "${cleanTopic}", che cosa è indispensabile verificare per essere sicuro del risultato?`,
        options: [
          'La coerenza dei passaggi, l’ordine delle cifre e il controllo finale con l’operazione o regola inversa',
          'Solo che il numero sia scritto più grande degli altri',
          'Che i numeri siano stati sommati senza leggere il segno',
          'Che non ci sia nessuna unità di misura o valore posizionale',
        ],
        correctAnswerIndex: 0,
        correctAnswerText:
          'La coerenza dei passaggi, l’ordine delle cifre e il controllo finale con l’operazione o regola inversa',
        explanation: `In "${cleanTopic}" la precisione nei passaggi e la prova finale garantiscono l’esattezza del risultato.`,
        suggestedRubric: 'Controllo procedurale e calcolo.',
      },
      {
        type: 'true_false',
        prompt: `In un problema matematico riguardante "${cleanTopic}", individuare con precisione i dati numerici e la domanda finale è necessario prima di eseguire i calcoli.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 0,
        correctAnswerText: 'Vero',
        explanation:
          'Analizzare bene i dati utili e ciò che chiede il problema permette di scegliere la strategia risolutiva giusta.',
        suggestedRubric: 'Analisi dei dati del problema.',
      },
      {
        type: 'true_false',
        prompt: `Cambiando arbitrariamente le cifre o le unità di misura in un esercizio su "${cleanTopic}", il risultato finale resta sempre invariato.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 1,
        correctAnswerText: 'Falso',
        explanation:
          'Ogni cifra ha un preciso valore posizionale e le unità di misura cambiano il risultato se non vengono rispettate.',
        suggestedRubric: 'Valore posizionale e unità di misura.',
      },
      {
        type: 'open',
        prompt: `Inventa o risolvi un breve esempio numerico su "${cleanTopic}" spiegando i passaggi che hai eseguito.`,
        options: [],
        correctAnswerIndex: null,
        correctAnswerText: `Esempio svolto correttamente su "${cleanTopic}" con passaggi chiari e risultato esatto.`,
        explanation: `Saper costruire e spiegare un esempio mostra la piena padronanza della regola di "${cleanTopic}".`,
        suggestedRubric: 'Esattezza del calcolo e chiarezza del procedimento.',
      },
    ];
  }

  if (subjCat === 'storia') {
    return [
      {
        type: 'multiple_choice',
        prompt: `Quando ricostruiamo gli avvenimenti legati a "${cleanTopic}", quali fonti ci danno informazioni dirette sul passato?`,
        options: [
          'Fonti scritte, reperti materiali, immagini e testimonianze dell’epoca',
          'Storie inventate senza alcun riscontro storico',
          'Previsioni meteorologiche della prossima settimana',
          'Regole sportive inventate oggi',
        ],
        correctAnswerIndex: 0,
        correctAnswerText:
          'Fonti scritte, reperti materiali, immagini e testimonianze dell’epoca',
        explanation: `Gli storici ricostruiscono "${cleanTopic}" analizzando tracce e documenti autentici del passato.`,
        suggestedRubric: 'Uso e distinzione delle fonti storiche.',
      },
      {
        type: 'true_false',
        prompt: `Per comprendere "${cleanTopic}" è fondamentale collocare i fatti sulla linea del tempo distinguendo ciò che accade prima e ciò che accade dopo.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 0,
        correctAnswerText: 'Vero',
        explanation:
          'L’ordine cronologico permette di capire come un evento storico prepara o trasforma quelli successivi.',
        suggestedRubric: 'Successione cronologica degli eventi.',
      },
      {
        type: 'true_false',
        prompt: `Tutti gli aspetti della vita quotidiana legati a "${cleanTopic}" erano identici a quelli della nostra epoca attuale, senza alcuna differenza.`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 1,
        correctAnswerText: 'Falso',
        explanation:
          'Ogni epoca e civiltà presenta modi di vivere, tecnologie, lavori e organizzazioni sociali proprie.',
        suggestedRubric: 'Confronto tra passato e presente.',
      },
      {
        type: 'open',
        prompt: `Quali erano le caratteristiche principali della vita quotidiana o degli eventi più importanti legati a "${cleanTopic}"?`,
        options: [],
        correctAnswerIndex: null,
        correctAnswerText: `Esposizione chiara dei fatti, dei luoghi e degli elementi caratterizzanti di "${cleanTopic}".`,
        explanation: `Ricordare luoghi, protagonisti e bisogni aiuta a comprendere a fondo "${cleanTopic}".`,
        suggestedRubric: 'Precisione storica, ordine cronologico e lessico adeguato.',
      },
    ];
  }

  if (subjCat === 'geografia') {
    return [
      {
        type: 'multiple_choice',
        prompt: `Osservando un ambiente o territorio collegato a "${cleanTopic}", che cosa permette di descriverne la posizione con precisione?`,
        options: [
          'I punti cardinali, i confini fisici e gli elementi presenti sulla carta geografica',
          'Solo il giorno della settimana in cui si osserva la mappa',
          'Il numero di pagine del libro di lettura',
          'Il nome di un piatto tipico scelto a caso',
        ],
        correctAnswerIndex: 0,
        correctAnswerText:
          'I punti cardinali, i confini fisici e gli elementi presenti sulla carta geografica',
        explanation: `Punti cardinali, legenda e confini permettono di orientarsi e collocare "${cleanTopic}" nello spazio.`,
        suggestedRubric: 'Orientamento e lettura dello spazio geografico.',
      },
      {
        type: 'true_false',
        prompt: `Le caratteristiche naturali del territorio influenzano anche le attività umane, le abitazioni e le vie di comunicazione legate a "${cleanTopic}".`,
        options: ['Vero', 'Falso'],
        correctAnswerIndex: 0,
        correctAnswerText: 'Vero',
        explanation:
          'Clima, rilievi, corsi d’acqua e risorse locali determinano il modo in cui le persone vivono e lavorano su un territorio.',
        suggestedRubric: 'Relazione tra ambiente naturale e presenza umana.',
      },
      {
        type: 'open',
        prompt: `Descrivi gli elementi fisici principali e almeno un’attività dell’uomo legati a "${cleanTopic}".`,
        options: [],
        correctAnswerIndex: null,
        correctAnswerText: `Descrizione chiara di clima, forme del territorio ed esempi di attività umane coerenti con "${cleanTopic}".`,
        explanation: `In Geografia si analizzano sempre insieme gli elementi naturali e quelli antropici del paesaggio.`,
        suggestedRubric: 'Distinzione tra elementi fisici e antropici.',
      },
    ];
  }

  return [
    {
      type: 'multiple_choice',
      prompt: isYoung
        ? `Quale tra queste informazioni descrive meglio un aspetto vero di "${cleanTopic}"?`
        : `Quale affermazione identifica correttamente gli elementi essenziali di "${cleanTopic}"?`,
      options: [
        `Le caratteristiche reali, gli esempi concreti e le regole proprie di ${cleanTopic}`,
        'Dettagli inventati privi di collegamenti con l’argomento',
        'Indicazioni che appartengono a un tema opposto e scollegato',
        'Frasi incomplete prive di significato chiaro',
      ],
      correctAnswerIndex: 0,
      correctAnswerText: `Le caratteristiche reali, gli esempi concreti e le regole proprie di ${cleanTopic}`,
      explanation: `Per rispondere con sicurezza su "${cleanTopic}" occorre individuarne le caratteristiche autentiche e gli esempi corretti.`,
      suggestedRubric: `Individuazione delle caratteristiche principali di ${cleanTopic}.`,
    },
    {
      type: 'true_false',
      prompt: `Nell’analisi di "${cleanTopic}", saper fare un esempio reale aiuta a dimostrare di aver compreso il concetto oltre alla semplice definizione.`,
      options: ['Vero', 'Falso'],
      correctAnswerIndex: 0,
      correctAnswerText: 'Vero',
      explanation: `Gli esempi concreti mostrano come le caratteristiche di "${cleanTopic}" si applicano nella realtà.`,
      suggestedRubric: 'Capacità di applicazione con esempi concreti.',
    },
    {
      type: 'true_false',
      prompt: `Tutti gli elementi e i termini che riguardano "${cleanTopic}" possono essere scambiati tra loro senza modificare il significato.`,
      options: ['Vero', 'Falso'],
      correctAnswerIndex: 1,
      correctAnswerText: 'Falso',
      explanation: `Ogni elemento o termine specifico collegato a "${cleanTopic}" ha un significato preciso che va rispettato.`,
      suggestedRubric: 'Precisione concettuale e terminologica.',
    },
    {
      type: 'open',
      prompt: isYoung
        ? `Spiega con parole tue che cos’è "${cleanTopic}" e fai un esempio semplice.`
        : `Spiega con parole tue gli aspetti fondamentali di "${cleanTopic}" accompagnandoli con un esempio concreto.`,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: `Definizione chiara di "${cleanTopic}", indicazione di almeno due caratteristiche corrette e un esempio pertinente.`,
      explanation: `Una risposta completa unisce chiarezza espositiva, termini corretti ed esempi concreti.`,
      suggestedRubric:
        'Pertinenza dei contenuti, chiarezza della frase e presenza di un esempio corretto.',
    },
  ];
}

function selectBankForTopic(
  topic: string,
  grade: string,
  difficulty: string,
  subject?: string,
  documentText?: string,
  hasAttachedDocuments = false
): SeedQuestion[] {
  if (hasAttachedDocuments || (documentText && documentText.trim().length > 0)) {
    return buildAdaptiveTopicQuestions(
      topic,
      grade,
      difficulty,
      subject,
      documentText,
      true
    );
  }
  const normalized = topic.toLowerCase();
  if (
    normalized.includes('sistema solare') ||
    normalized.includes('pianet') ||
    normalized.includes('sole')
  ) {
    return SOLAR_SYSTEM_BANK;
  }
  if (
    normalized.includes('addizion') ||
    normalized.includes('commutativ') ||
    normalized.includes('associativ')
  ) {
    return ADDITION_PROPERTIES_BANK;
  }
  if (
    normalized.includes('ciclo vitale') ||
    normalized.includes('vivent') ||
    normalized.includes('metamorfosi')
  ) {
    return LIFE_CYCLE_BANK;
  }
  return buildAdaptiveTopicQuestions(
    topic,
    grade,
    difficulty,
    subject,
    undefined,
    false
  );
}

function pointsForType(type: QuestionType, config: QuizConfig): number {
  if (type === 'multiple_choice')
    return config.scoringGrid.multipleChoicePoints;
  if (type === 'true_false') return config.scoringGrid.trueFalsePoints;
  if (type === 'column_calculation')
    return Number(config.scoringGrid.columnCalculationPoints ?? 2);
  return config.scoringGrid.openQuestionPoints;
}

function convertSeedToType(
  seed: SeedQuestion,
  targetType: QuestionType,
  topic: string,
  index: number
): SeedQuestion {
  if (seed.type === targetType) return seed;

  if (targetType === 'true_false') {
    const cleanAns = seed.correctAnswerText.replace(/\.$/, '').trim();
    const falseCand = buildFalseStatementVariant(cleanAns);
    const makeTrue = index % 2 === 0 || !falseCand;
    return {
      type: 'true_false',
      prompt: makeTrue
        ? cleanAns.length >= 16
          ? `${cleanAns}.`
          : `Nell’ambito di "${topic}", ${cleanAns} è un elemento corretto.`
        : (falseCand as string),
      options: ['Vero', 'Falso'],
      correctAnswerIndex: makeTrue ? 0 : 1,
      correctAnswerText: makeTrue ? 'Vero' : 'Falso',
      explanation: seed.explanation,
      suggestedRubric: seed.suggestedRubric,
    };
  }

  if (targetType === 'open') {
    return {
      type: 'open',
      prompt: `Spiega con parole tue: ${seed.prompt.replace(/\?$/, '')}.`,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: seed.correctAnswerText,
      explanation: seed.explanation,
      suggestedRubric:
        seed.suggestedRubric ||
        'Valuta correttezza dei contenuti, chiarezza della frase e uso dei termini specifici.',
    };
  }

  if (targetType === 'column_calculation') {
    const mathSeeds = generateColumnMathSeeds('Primaria', 'Medio', topic, index + 1);
    const colSeed = mathSeeds[index % mathSeeds.length];
    return {
      type: 'column_calculation',
      prompt: colSeed.prompt,
      options: [],
      correctAnswerIndex: null,
      correctAnswerText: colSeed.correctAnswerText,
      explanation: colSeed.explanation,
      suggestedRubric: colSeed.suggestedRubric,
      columnCalculation: colSeed.columnCalculation,
    };
  }

  const distractors = [
    'Nessuna delle alternative precedenti',
    'Un concetto contrario a quello corretto',
    'Un elemento estraneo all’argomento',
  ];
  const pos = Math.abs(index) % 4;
  const options = [...distractors];
  const correctText = seed.correctAnswerText || 'Risposta corretta attesa';
  options.splice(pos, 0, correctText);

  return {
    type: 'multiple_choice',
    prompt: seed.prompt,
    options,
    correctAnswerIndex: pos,
    correctAnswerText: correctText,
    explanation: seed.explanation,
    suggestedRubric: seed.suggestedRubric,
  };
}

export function generateFallbackQuiz(config: QuizConfig): QuizDocument {
  const numQuestions = Math.max(
    1,
    Math.min(30, Math.round(config.numQuestions || 10))
  );
  const docs =
    config.sourceDocuments && config.sourceDocuments.length > 0
      ? config.sourceDocuments
      : config.sourceDocument
        ? [config.sourceDocument]
        : [];
  const docNameTopic = docs
    .map((d) =>
      d.fileName
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .slice(0, 2)
    .join(' e ');
  const combinedDocText = docs
    .map((d) => (d.textContent ? d.textContent.trim() : ''))
    .filter(Boolean)
    .join('\n\n');
  const cleanTopic =
    docs.length > 0
      ? docNameTopic ||
        config.topic.trim() ||
        (config.subject ? `${config.subject} - Fonti allegate` : 'Fonti allegate')
      : config.topic.trim() ||
        docNameTopic ||
        (config.subject
          ? `${config.subject} - Argomento di classe`
          : 'Argomento di Scuola Primaria');
  const bank = selectBankForTopic(
    cleanTopic,
    config.grade,
    config.difficulty,
    config.subject,
    combinedDocText || undefined,
    docs.length > 0
  );
  const now = new Date().toISOString();

  const activeTypes = getActiveQuestionTypes(config);
  const isDefaultMix =
    activeTypes.length === 3 &&
    activeTypes.includes('multiple_choice') &&
    activeTypes.includes('true_false') &&
    activeTypes.includes('open');
  const desiredSequence: QuestionType[] = [];
  for (let i = 0; i < numQuestions; i++) {
    if (activeTypes.length === 1) {
      desiredSequence.push(activeTypes[0]);
    } else if (isDefaultMix) {
      const mod = i % 5;
      if (mod === 0 || mod === 2) desiredSequence.push('multiple_choice');
      else if (mod === 1 || mod === 3) desiredSequence.push('true_false');
      else desiredSequence.push('open');
    } else {
      desiredSequence.push(activeTypes[i % activeTypes.length]);
    }
  }

  const columnSeeds = activeTypes.includes('column_calculation')
    ? generateColumnMathSeeds(config.grade, config.difficulty, cleanTopic, numQuestions)
    : [];
  let columnCursor = 0;

  const questions: QuizQuestion[] = desiredSequence.map((targetType, idx) => {
    if (targetType === 'column_calculation' && columnSeeds.length > 0) {
      const colSeed = columnSeeds[columnCursor % columnSeeds.length];
      columnCursor += 1;
      return {
        id: `q_${Date.now()}_${idx + 1}`,
        type: 'column_calculation',
        prompt: colSeed.prompt,
        required: true,
        points: pointsForType('column_calculation', config),
        options: [],
        correctAnswerIndex: null,
        correctAnswerText: colSeed.correctAnswerText,
        explanation: colSeed.explanation,
        suggestedRubric: colSeed.suggestedRubric,
        columnCalculation: colSeed.columnCalculation,
      };
    }

    const matchingSeeds = bank.filter((q) => q.type === targetType);
    const seedIndex =
      matchingSeeds.length > 0
        ? Math.floor(idx / Math.max(1, desiredSequence.length / matchingSeeds.length)) %
          matchingSeeds.length
        : idx % bank.length;
    const baseSeed =
      matchingSeeds.length > 0
        ? matchingSeeds[idx % matchingSeeds.length]
        : convertSeedToType(bank[seedIndex], targetType, cleanTopic, idx);

    return {
      id: `q_${Date.now()}_${idx + 1}`,
      type: targetType,
      prompt: baseSeed.prompt,
      required: true,
      points: pointsForType(targetType, config),
      options:
        targetType === 'open' || targetType === 'column_calculation'
          ? []
          : [...baseSeed.options],
      correctAnswerIndex:
        targetType === 'open' || targetType === 'column_calculation'
          ? null
          : baseSeed.correctAnswerIndex,
      correctAnswerText: baseSeed.correctAnswerText,
      explanation: baseSeed.explanation,
      suggestedRubric: baseSeed.suggestedRubric,
      ...(baseSeed.columnCalculation
        ? { columnCalculation: baseSeed.columnCalculation }
        : {}),
    };
  });

  const extraInstr = config.customInstructions?.trim()
    ? ` Focus didattico: ${config.customInstructions.trim()}.`
    : '';
  const subjectPrefix = config.subject ? `${config.subject} · ` : '';

  let lastMcCorrectSlot = -1;
  const balancedQuestions = questions.map((q) => {
    if (q.type !== 'multiple_choice' || q.options.length < 2) return q;
    const origIdx =
      typeof q.correctAnswerIndex === 'number' &&
      q.correctAnswerIndex >= 0 &&
      q.correctAnswerIndex < q.options.length
        ? q.correctAnswerIndex
        : 0;
    const tagged = q.options.map((text, i) => ({ text, ok: i === origIdx }));
    for (let i = tagged.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = tagged[i];
      tagged[i] = tagged[j];
      tagged[j] = tmp;
    }
    let nextIdx = tagged.findIndex((item) => item.ok);
    if (nextIdx === lastMcCorrectSlot && tagged.length > 1) {
      const alt = (nextIdx + 1 + Math.floor(Math.random() * (tagged.length - 1))) % tagged.length;
      const tmp = tagged[alt];
      tagged[alt] = tagged[nextIdx];
      tagged[nextIdx] = tmp;
      nextIdx = alt;
    }
    lastMcCorrectSlot = nextIdx;
    const nextOptions = tagged.map((item) => item.text);
    return {
      ...q,
      options: nextOptions,
      correctAnswerIndex: nextIdx,
      correctAnswerText: nextOptions[nextIdx] ?? q.correctAnswerText,
    };
  });

  return {
    id: `quiz_${Date.now()}`,
    subject: config.subject,
    title: `Verifica di ${subjectPrefix}${cleanTopic}`,
    instructions: `Leggi con molta attenzione ogni quesito prima di rispondere. Tutte le domande contrassegnate dall’asterisco (*) sono obbligatorie.${extraInstr}`,
    topic: cleanTopic,
    grade: config.grade,
    difficulty: config.difficulty,
    createdAt: now,
    updatedAt: now,
    source: 'fallback',
    uppercaseMode: Boolean(config.uppercaseMode),
    questions: balancedQuestions,
  };
}
