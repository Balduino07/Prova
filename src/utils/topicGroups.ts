import {
  DEFAULT_CLASS_GRADE,
  DEFAULT_GRADE_BY_SUBJECT,
  DIDACTIC_PRESETS,
  PRESET_CLASS_GRADES,
  PRESET_SUBJECTS,
  presetMatchesSchoolGrade,
} from '../data/presets.ts';
import type {
  CustomTopicGroupsStore,
  PresetSubject,
  QuizDocument,
  QuizPreset,
  SavedPresetEntry,
  SchoolGrade,
} from '../types.ts';

export interface TopicGroupBucket {
  name: string;
  presets: QuizPreset[];
  isCustomEmpty: boolean;
}

export const GENERIC_FALLBACK_GROUPS = new Set([
  'Verifiche personalizzate',
  'Altri argomenti',
  'Verifiche recuperate',
  'Nuovo argomento',
  'Altro',
  'Verifiche',
]);

const IT_STOPWORDS = new Set([
  'il',
  'lo',
  'la',
  'i',
  'gli',
  'le',
  'un',
  'uno',
  'una',
  'di',
  'a',
  'da',
  'in',
  'con',
  'su',
  'per',
  'tra',
  'fra',
  'e',
  'ed',
  'o',
  'del',
  'dello',
  'della',
  'dei',
  'degli',
  'delle',
  'al',
  'allo',
  'alla',
  'ai',
  'agli',
  'alle',
  'nel',
  'nello',
  'nella',
  'nei',
  'negli',
  'nelle',
  'sul',
  'sullo',
  'sulla',
  'sui',
  'sugli',
  'sulle',
  'dal',
  'dallo',
  'dalla',
  'dai',
  'dagli',
  'dalle',
  'verifica',
  'verifiche',
  'prova',
  'prove',
  'test',
  'scheda',
  'schede',
  'domanda',
  'domande',
  'quesito',
  'quesiti',
  'esercizio',
  'esercizi',
  'scuola',
  'primaria',
  'classe',
  'copia',
  'nuova',
  'nuovo',
  'che',
  'chi',
  'cui',
  'come',
  'cosa',
  'sono',
  'quale',
  'quali',
  'quanti',
  'quante',
  'questo',
  'questa',
  'questi',
  'queste',
  'loro',
  'tutti',
  'tutte',
  'fino',
  'entro',
  'intorno',
  'prima',
  'primi',
  'prime',
  'principali',
  'base',
]);

export function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKeywords(text: string): string[] {
  const normalized = normalizeMatchText(text);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter((w) => w.length >= 3 && !IT_STOPWORDS.has(w));
}

function wordsMatch(a: string, b: string): 'exact' | 'stem' | null {
  if (a === b) return 'exact';
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen >= 5) {
    if (a.slice(0, 5) === b.slice(0, 5)) return 'stem';
  }
  if (minLen >= 4 && maxLen - minLen <= 4) {
    if (a.slice(0, 4) === b.slice(0, 4)) return 'stem';
  }
  return null;
}

const SEMANTIC_GROUP_KEYWORDS: Record<string, string[]> = {
  // SCIENZE
  [normalizeMatchText('Il corpo umano e i 5 sensi')]: [
    'sensi', 'senso', 'cinque sensi', '5 sensi', 'vista', 'occhio', 'occhi',
    'udito', 'orecchio', 'orecchie', 'olfatto', 'naso', 'gusto', 'lingua',
    'tatto', 'pelle', 'mani', 'parti del corpo', 'testa', 'tronco', 'arti',
    'igiene', 'denti', 'bisogni vitali',
  ],
  [normalizeMatchText('Esseri viventi e ciclo vitale')]: [
    'esseri viventi', 'non viventi', 'ciclo vitale', 'nasce', 'cresce',
    'riproduce', 'muore', 'nascita', 'crescita', 'riproduzione', 'viventi',
  ],
  [normalizeMatchText('Le piante e l’ambiente')]: [
    'pianta', 'piante', 'parti della pianta', 'albero', 'alberi', 'radici',
    'radice', 'fusto', 'tronco', 'foglia', 'foglie', 'fiore', 'fiori',
    'frutto', 'frutti', 'seme', 'semi', 'germinazione', 'germoglio',
    'stagioni', 'letargo', 'migrazione', 'fioritura', 'ambiente', 'natura',
  ],
  [normalizeMatchText('Gli animali')]: [
    'animali', 'animale', 'erbivori', 'carnivori', 'onnivori', 'domestici',
    'selvatici', 'alimentazione animali', 'mammiferi',
  ],
  [normalizeMatchText('Gli stati della materia')]: [
    'stati della materia', 'solido', 'liquido', 'gassoso', 'ghiaccio',
    'vapore', 'materia',
  ],
  [normalizeMatchText('Acqua, aria e suolo')]: [
    'ciclo dell acqua', 'acqua', 'evaporazione', 'condensazione',
    'precipitazioni', 'passaggi di stato', 'fusione', 'solidificazione',
    'suolo', 'terreno', 'strati del suolo', 'humus', 'argilla', 'sabbia',
    'ghiaia', 'lettiera', 'roccia madre', 'aria',
  ],
  [normalizeMatchText('Classificazione dei viventi')]: [
    'vertebrati', 'invertebrati', 'anfibi', 'rettili', 'pesci', 'uccelli',
    'insetti', 'molluschi', 'fotosintesi', 'clorofilliana', 'clorofilla',
    'linfa', 'ossigeno', 'anidride carbonica', 'classificazione',
  ],
  [normalizeMatchText('Regno animale, vegetale ed ecosistemi')]: [
    'ecosistema', 'ecosistemi', 'catena alimentare', 'catene alimentari',
    'produttori', 'consumatori', 'decompositori', 'impollinazione',
    'pistillo', 'stami', 'petali', 'angiosperme', 'gimnosperme', 'felci',
    'briofite', 'regno animale', 'regno vegetale',
  ],
  [normalizeMatchText('Materia, calore e fenomeni fisici')]: [
    'calore', 'temperatura', 'termometro', 'conduttori', 'isolanti',
    'dilatazione', 'atmosfera', 'pressione atmosferica', 'vento', 'venti',
    'azoto', 'gas', 'fenomeni fisici',
  ],
  [normalizeMatchText('Energia e forze')]: [
    'energia', 'forza', 'forze', 'rinnovabili', 'non rinnovabili',
    'gravita', 'attrito', 'leva', 'leve', 'cinetica', 'potenziale',
  ],
  [normalizeMatchText('Il corpo umano')]: [
    'corpo umano', 'apparato', 'apparati', 'digerente', 'respiratorio',
    'circolatorio', 'sistema nervoso', 'cervello', 'cuore', 'sangue',
    'polmoni', 'stomaco', 'scheletro', 'ossa', 'muscoli', 'cellula',
    'cellule', 'organi',
  ],
  [normalizeMatchText('Terra, Universo e Sistema Solare')]: [
    'sistema solare', 'pianeta', 'pianeti', 'sole', 'luna', 'stelle',
    'universo', 'galassia', 'terra', 'rotazione', 'rivoluzione', 'crosta',
    'mantello', 'nucleo', 'idrosfera', 'orbita', 'eclissi', 'vulcani',
    'vulcano', 'terremoti', 'terremoto',
  ],

  // MATEMATICA
  [normalizeMatchText('Numeri da 0 a 20 e prime operazioni')]: [
    'numeri fino a 20', 'entro il 20', 'precedente', 'successivo', 'maggiore',
    'minore', 'amici del 10', 'decina', 'decine', 'unita', 'linea dei numeri',
    'addizioni entro', 'sottrazioni entro',
  ],
  [normalizeMatchText('Spazio, forme e misure')]: [
    'forme geometriche', 'indicatori spaziali', 'sopra', 'sotto', 'dentro',
    'fuori', 'destra', 'sinistra', 'ritmi', 'sequenze', 'grandezza',
    'insiemi', 'cerchio quadrato triangolo',
  ],
  [normalizeMatchText('Numeri fino a 100 e tabelline')]: [
    'numeri fino a 100', 'entro il 100', 'pari', 'dispari', 'valore posizionale',
    'tabelline', 'tabellina', 'moltiplicazione', 'moltiplicazioni',
    'schieramenti', 'doppio', 'triplo',
  ],
  [normalizeMatchText('Divisione e problemi')]: [
    'divisione', 'divisioni', 'ripartizione', 'contenenza', 'meta', 'terzo',
    'resto zero', 'avvio alla divisione', 'problemi quattro operazioni',
  ],
  [normalizeMatchText('Geometria e simmetria')]: [
    'poligoni', 'lati', 'vertici', 'simmetria', 'asse di simmetria',
    'linee rette', 'spezzate', 'curve', 'figure piane',
  ],
  [normalizeMatchText('Calcolo e proprietà delle operazioni')]: [
    'proprieta', 'addizione', 'sottrazione', 'commutativa', 'associativa',
    'dissociativa', 'invariantiva', 'distributiva', 'elemento neutro',
    'moltiplicazioni per 10', 'divisioni a una cifra', 'calcolo mentale',
  ],
  [normalizeMatchText('Misure')]: [
    'misure', 'lunghezza', 'massa', 'capacita', 'metro', 'centimetro',
    'chilometro', 'chilogrammo', 'grammo', 'litro', 'millilitro',
    'equivalenze', 'unita di misura',
  ],
  [normalizeMatchText('Geometria e prime frazioni')]: [
    'rette', 'retta', 'parallele', 'perpendicolari', 'incidenti', 'angolo',
    'angoli', 'angolo retto', 'acuto', 'ottuso', 'piatto', 'unita frazionaria',
    'prime frazioni',
  ],
  [normalizeMatchText('Frazioni e numeri decimali')]: [
    'frazione', 'frazioni', 'proprie', 'improprie', 'apparenti',
    'numeratore', 'denominatore', 'frazioni decimali', 'frazioni equivalenti',
    'numeri decimali', 'decimali', 'decimi', 'centesimi', 'millesimi',
  ],
  [normalizeMatchText('Geometria piana e problemi')]: [
    'euro', 'compravendita', 'spesa', 'ricavo', 'guadagno', 'peso lordo',
    'peso netto', 'tara', 'triangoli', 'equilatero', 'isoscele', 'scaleno',
    'quadrilateri', 'rombo', 'trapezio', 'perimetro', 'perimetri',
  ],
  [normalizeMatchText('Percentuali, potenze e numeri')]: [
    'percentuale', 'percentuali', 'sconto', 'sconti', 'interesse', 'potenza',
    'potenze', 'esponente', 'multipli', 'divisori', 'divisibilita',
    'numeri primi', 'numeri relativi', 'espressioni',
  ],
  [normalizeMatchText('Aree, cerchio e solidi')]: [
    'area', 'aree', 'figure composte', 'circonferenza', 'cerchio', 'pi greco',
    'raggio', 'diametro', 'corda', 'solidi geometrici', 'poliedri', 'cubo',
    'prisma', 'cilindro', 'piramide', 'volume',
  ],

  // ARTE E IMMAGINE
  [normalizeMatchText('Colori, linee e segni')]: [
    'colori primari', 'punti', 'punto', 'linee curve', 'linee spezzate',
    'segni grafici', 'contorni',
  ],
  [normalizeMatchText('Osservare e rappresentare')]: [
    'ritratto', 'emozioni', 'espressioni viso', 'pastelli', 'tempere',
    'pennarelli', 'collage', 'disegno',
  ],
  [normalizeMatchText('Colore e linguaggio visivo')]: [
    'colori primari', 'colori secondari', 'caldi freddi', 'complementari',
    'cerchio di itten', 'sfumature', 'chiaro scuro', 'tinte',
    'mescolanze cromatiche', 'colore', 'colori',
  ],
  [normalizeMatchText('Composizione e tecniche artistiche')]: [
    'texture', 'frottage', 'collage creativo', 'motivi decorativi',
    'mosaico', 'greche', 'ritmi decorativi', 'tecniche artistiche',
  ],
  [normalizeMatchText('Spazio e piani nell’immagine')]: [
    'primo piano', 'secondo piano', 'sfondo', 'profondita', 'sovrapposizione',
    'paesaggio', 'piani nell immagine',
  ],
  [normalizeMatchText('Storia dell’arte: la Preistoria')]: [
    'preistoria', 'arte preistorica', 'pitture rupestri', 'graffiti',
    'pigmenti naturali', 'caverne', 'grotte',
  ],
  [normalizeMatchText('Linee, forme e prospettiva')]: [
    'prospettiva', 'punto di fuga', 'linea dell orizzonte', 'chiaroscuro',
    'luce e ombra', 'ombra propria', 'ombra portata', 'volume',
    'linguaggio visivo',
  ],
  [normalizeMatchText('Storia dell’arte e lettura dell’opera')]: [
    'antico egitto', 'grecia classica', 'piramidi', 'templi greci',
    'capitelli', 'dorico', 'ionico', 'corinzio', 'opera d arte',
    'lettura dell opera', 'natura morta',
  ],
  [normalizeMatchText('Arte italiana, moderna e tutela')]: [
    'rinascimento', 'romanico', 'giotto', 'brunelleschi', 'leonardo',
    'michelangelo', 'unesco', 'patrimonio artistico', 'impressionismo',
    'astrattismo', 'cubismo', 'fumetto', 'fotografia', 'arte moderna',
  ],

  // TECNOLOGIA
  [normalizeMatchText('Oggetti e materiali intorno a noi')]: [
    'oggetti scolastici', 'oggetti quotidiani', 'carta legno plastica',
    'vetro metallo', 'stoffa', 'materiali naturali artificiali',
  ],
  [normalizeMatchText('Sequenze logiche e primi strumenti digitali')]: [
    'azioni in sequenza', 'sequenza logica', 'computer', 'mouse',
    'tastiera', 'tablet', 'schermo', 'monitor', 'altoparlanti',
  ],
  [normalizeMatchText('Materiali e strumenti di misura')]: [
    'proprieta dei materiali', 'duro morbido', 'trasparente', 'flessibile',
    'impermeabile', 'strumenti di misura', 'righello', 'bilancia', 'metro',
  ],
  [normalizeMatchText('Raccolta differenziata')]: [
    'raccolta differenziata', 'differenziata', 'organico', 'indifferenziato',
    'rifiuti', 'riciclare', 'cassonetti',
  ],
  [normalizeMatchText('Coding e percorsi')]: [
    'coding', 'percorsi su griglia', 'reticolo', 'frecce direzionali',
    'avanti destra sinistra',
  ],
  [normalizeMatchText('Materiali, proprietà e riciclo')]: [
    'riciclo', 'riciclaggio', 'riuso', 'cellulosa', 'filiere produttive',
    'economia circolare', 'sostenibilita', 'tre r', 'legno carta vetro',
  ],
  [normalizeMatchText('Progettazione e coding')]: [
    'coding unplugged', 'algoritmi', 'algoritmo', 'debug', 'ripeti',
    'progettare oggetti', 'cartone', 'schizzo', 'collaudo', 'manufatto',
    'pensiero computazionale',
  ],
  [normalizeMatchText('Informatica, algoritmi e cittadinanza digitale')]: [
    'informatica', 'computer', 'hardware', 'software', 'input', 'output',
    'periferiche', 'sistema operativo', 'algoritmi', 'algoritmo',
    'sicurezza digitale', 'sicurezza in rete', 'internet', 'navigazione sicura',
    'privacy', 'password', 'fake news', 'netiquette', 'cittadinanza digitale',
  ],
  [normalizeMatchText('Energia, impianti e disegno tecnico')]: [
    'centrali elettriche', 'centrale idroelettrica', 'fotovoltaica', 'eolica',
    'circuito elettrico', 'pila lampadina interruttore', 'disegno tecnico',
    'squadre compasso', 'riduzione in scala', 'pianta in scala',
  ],

  // MUSICA
  [normalizeMatchText('Suoni e rumori dell’ambiente')]: [
    'suoni', 'suono', 'rumori', 'rumore', 'suoni naturali artificiali',
    'silenzio', 'forte e piano', 'ambiente sonoro',
  ],
  [normalizeMatchText('Ritmo, voce e corpo')]: [
    'voce', 'body percussion', 'percussioni corporee', 'suoni lunghi',
    'suoni corti', 'suoni brevi', 'durata',
  ],
  [normalizeMatchText('Le qualità del suono')]: [
    'qualita del suono', 'parametri del suono', 'altezza', 'intensita',
    'timbro', 'acuto', 'grave', 'scale ascendenti',
  ],
  [normalizeMatchText('Strumenti ritmici e melodici')]: [
    'strumentario orff', 'orff', 'piccole percussioni', 'legnetti',
    'triangolo', 'tamburello', 'maracas', 'metallofono', 'xilofono',
    'filastrocca', 'pulsazione musicale',
  ],
  [normalizeMatchText('Notazione, pentagramma e ritmo')]: [
    'pentagramma', 'note', 'sette note', 'chiave di violino', 'scala di do',
    'do re mi fa sol la si', 'semibreve', 'minima', 'semiminima',
    'tempi musicali', 'notazione', 'battuta', 'valori musicali',
  ],
  [normalizeMatchText('Lettura ritmica e canto corale')]: [
    'pause musicali', 'battute', 'stanghette', 'canto corale', 'coro',
    'respirazione diaframmatica', 'poliritmia', 'ostinato ritmico', 'intonazione',
  ],
  [normalizeMatchText('Strumenti musicali e orchestra')]: [
    'strumenti musicali', 'famiglie strumenti', 'archi', 'fiati', 'ottoni',
    'legni', 'percussioni', 'tastiera', 'violino', 'flauto', 'tromba',
    'pianoforte', 'orchestra', 'direttore d orchestra', 'compositori',
    'vivaldi', 'mozart', 'beethoven', 'musica popolare', 'tradizioni popolari',
  ],
  [normalizeMatchText('Musica, generi e linguaggio espressivo')]: [
    'colonne sonore', 'cinema', 'opera lirica', 'balletto', 'forme musicali',
    'strofa ritornello', 'canone', 'jazz', 'rock', 'musica elettronica',
    'generi musicali',
  ],
};

interface CanonicalGroupIndexEntry {
  grade: SchoolGrade;
  subject: PresetSubject;
  topicGroup: string;
  normalizedGroup: string;
  groupWords: string[];
  corpusWords: string[];
  phrases: string[];
}

let cachedCanonicalIndex: CanonicalGroupIndexEntry[] | null = null;

function getCanonicalGroupIndex(): CanonicalGroupIndexEntry[] {
  if (cachedCanonicalIndex) return cachedCanonicalIndex;
  const map = new Map<
    string,
    {
      grade: SchoolGrade;
      subject: PresetSubject;
      topicGroup: string;
      textParts: string[];
      phrases: Set<string>;
    }
  >();

  for (const p of DIDACTIC_PRESETS) {
    const groupName = (p.topicGroup || p.label || '').trim();
    if (!groupName) continue;
    const grade = (p.config.grade || DEFAULT_CLASS_GRADE) as SchoolGrade;
    const subject = p.category;
    const key = `${grade}::${subject}::${groupName}`;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        grade,
        subject,
        topicGroup: groupName,
        textParts: [groupName],
        phrases: new Set([normalizeMatchText(groupName)]),
      };
      map.set(key, bucket);
    }
    bucket.textParts.push(p.label, p.config.topic || '', p.description || '');
    const labelNorm = normalizeMatchText(p.label);
    if (labelNorm.length >= 5) bucket.phrases.add(labelNorm);
    const topicNorm = normalizeMatchText(p.config.topic || '');
    if (topicNorm.length >= 5) bucket.phrases.add(topicNorm);
  }

  cachedCanonicalIndex = Array.from(map.values()).map((b) => {
    const normGroup = normalizeMatchText(b.topicGroup);
    const semanticExtras = SEMANTIC_GROUP_KEYWORDS[normGroup] || [];
    for (const extra of semanticExtras) {
      const extraNorm = normalizeMatchText(extra);
      if (extraNorm.includes(' ')) {
        b.phrases.add(extraNorm);
      }
    }
    const corpusText = [...b.textParts, ...semanticExtras].join(' ');
    return {
      grade: b.grade,
      subject: b.subject,
      topicGroup: b.topicGroup,
      normalizedGroup: normGroup,
      groupWords: Array.from(new Set(extractKeywords(b.topicGroup))),
      corpusWords: Array.from(new Set(extractKeywords(corpusText))),
      phrases: Array.from(b.phrases).filter(Boolean),
    };
  });
  return cachedCanonicalIndex;
}

function scoreQueryAgainstGroup(params: {
  primaryText: string;
  secondaryText?: string;
  groupName: string;
  corpusWords?: string[];
  phrases?: string[];
}): number {
  const {
    primaryText,
    secondaryText = '',
    groupName,
    corpusWords: providedCorpusWords,
    phrases: providedPhrases,
  } = params;
  const primaryNorm = normalizeMatchText(primaryText);
  const fullNorm = `${primaryNorm} ${normalizeMatchText(secondaryText)}`.trim();
  if (!primaryNorm && !fullNorm) return 0;

  const groupNorm = normalizeMatchText(groupName);
  if (!groupNorm) return 0;

  let score = 0;

  // Exact or containment match against group title
  if (primaryNorm === groupNorm) {
    score += 30;
  } else if (
    (groupNorm.length >= 5 && primaryNorm.includes(groupNorm)) ||
    (primaryNorm.length >= 5 && groupNorm.includes(primaryNorm))
  ) {
    score += 18;
  }

  // Known phrases (presets or semantic clusters)
  const semanticExtras = SEMANTIC_GROUP_KEYWORDS[groupNorm] || [];
  const allPhrases = Array.from(
    new Set([
      ...(providedPhrases || []),
      ...semanticExtras
        .map((e) => normalizeMatchText(e))
        .filter((e) => e.includes(' ')),
    ])
  );
  for (const phrase of allPhrases) {
    if (phrase.length >= 5 && primaryNorm.includes(phrase)) {
      score += 12;
      break;
    }
    if (phrase.length >= 6 && fullNorm.includes(phrase)) {
      score += 6;
      break;
    }
  }

  const primaryWords = Array.from(new Set(extractKeywords(primaryText)));
  const secondaryWords = Array.from(new Set(extractKeywords(secondaryText)));
  const groupWords = Array.from(new Set(extractKeywords(groupName)));
  const corpusWords = Array.from(
    new Set([
      ...groupWords,
      ...(providedCorpusWords || []),
      ...semanticExtras.flatMap((e) => extractKeywords(e)),
    ])
  );

  // Score against group name tokens (higher priority)
  for (const gw of groupWords) {
    let bestWordPts = 0;
    for (const pw of primaryWords) {
      const m = wordsMatch(pw, gw);
      if (m === 'exact') bestWordPts = Math.max(bestWordPts, 5);
      else if (m === 'stem') bestWordPts = Math.max(bestWordPts, 3.5);
    }
    if (bestWordPts === 0) {
      for (const sw of secondaryWords) {
        const m = wordsMatch(sw, gw);
        if (m === 'exact') bestWordPts = Math.max(bestWordPts, 2);
        else if (m === 'stem') bestWordPts = Math.max(bestWordPts, 1.5);
      }
    }
    score += bestWordPts;
  }

  // Score against corpus/semantic tokens (excluding tokens already counted in groupWords)
  const groupWordSet = new Set(groupWords);
  for (const cw of corpusWords) {
    if (groupWordSet.has(cw)) continue;
    let bestWordPts = 0;
    for (const pw of primaryWords) {
      const m = wordsMatch(pw, cw);
      if (m === 'exact') bestWordPts = Math.max(bestWordPts, 3);
      else if (m === 'stem') bestWordPts = Math.max(bestWordPts, 2);
    }
    if (bestWordPts === 0) {
      for (const sw of secondaryWords) {
        const m = wordsMatch(sw, cw);
        if (m === 'exact') bestWordPts = Math.max(bestWordPts, 1);
        else if (m === 'stem') bestWordPts = Math.max(bestWordPts, 0.5);
      }
    }
    score += bestWordPts;
  }

  return score;
}

export function findCorrespondingGroupName(
  preset: QuizPreset,
  candidateGroupNames: string[],
  quiz?: QuizDocument | null
): string | null {
  const primaryText = [
    preset.config.topic,
    quiz?.topic,
    preset.label,
    quiz?.title,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!primaryText) return null;

  const secondaryText = [
    preset.description,
    quiz?.instructions,
    ...(quiz?.questions || []).slice(0, 6).map((q) => q.prompt),
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const canonicalIndex = getCanonicalGroupIndex();
  let bestGroup: string | null = null;
  let bestScore = 0;

  for (const gName of candidateGroupNames) {
    const cleanName = gName.trim();
    if (!cleanName || GENERIC_FALLBACK_GROUPS.has(cleanName)) continue;

    const normGroup = normalizeMatchText(cleanName);
    const canonicalMatches = canonicalIndex.filter(
      (entry) => entry.normalizedGroup === normGroup
    );
    const extraCorpusWords = canonicalMatches.flatMap((c) => c.corpusWords);
    const extraPhrases = canonicalMatches.flatMap((c) => c.phrases);

    const score = scoreQueryAgainstGroup({
      primaryText,
      secondaryText,
      groupName: cleanName,
      corpusWords: extraCorpusWords,
      phrases: extraPhrases,
    });

    if (score > bestScore) {
      bestScore = score;
      bestGroup = cleanName;
    }
  }

  return bestScore >= 2 ? bestGroup : null;
}

export interface BelongingClassification {
  grade: SchoolGrade;
  subject: PresetSubject;
  topicGroup: string;
  scopeKey: string;
  matchedExistingGroup: boolean;
  reason:
    | 'builtin'
    | 'exact_scope_group'
    | 'same_subject_grade_group'
    | 'cross_subject_group'
    | 'custom_topic_group';
  score: number;
}

export function resolveBelongingClassification(params: {
  preset?: QuizPreset | null;
  quiz?: QuizDocument | null;
  preferredGrade?: SchoolGrade;
  preferredSubject?: PresetSubject;
  groupsStore: CustomTopicGroupsStore;
  mode?: 'smart_auto' | 'respect_scope';
  defaultGrade?: SchoolGrade;
  ignoreCustomGroupName?: string;
}): BelongingClassification {
  const {
    preset,
    quiz,
    preferredGrade,
    preferredSubject,
    groupsStore,
    mode = 'smart_auto',
    defaultGrade = DEFAULT_CLASS_GRADE,
    ignoreCustomGroupName,
  } = params;

  const renamesSubj = groupsStore.renamedSubjects || {};
  const renamesGrade = groupsStore.renamedGrades || {};

  // 1. If built-in preset ID matches and mode allows canonical mapping
  const builtIn = preset?.id
    ? DIDACTIC_PRESETS.find((d) => d.id === preset.id)
    : quiz?.presetId
      ? DIDACTIC_PRESETS.find((d) => d.id === quiz.presetId)
      : undefined;

  if (builtIn && mode !== 'respect_scope') {
    const natSubject =
      renamesSubj[builtIn.category] || builtIn.category || PRESET_SUBJECTS[0];
    const natGradeRaw = (builtIn.config.grade || defaultGrade) as SchoolGrade;
    const natGrade = (renamesGrade[natGradeRaw] || natGradeRaw) as SchoolGrade;
    const scopeKey = getGroupScopeKey(natGrade, natSubject);
    const scopeRenames = groupsStore.renamedGroupsByScope[scopeKey] || {};
    const natGroup =
      scopeRenames[builtIn.topicGroup || builtIn.label] ||
      builtIn.topicGroup ||
      builtIn.label;
    return {
      grade: natGrade,
      subject: natSubject,
      topicGroup: natGroup,
      scopeKey,
      matchedExistingGroup: true,
      reason: 'builtin',
      score: 100,
    };
  }

  const primaryText = [
    quiz?.topic,
    preset?.config?.topic,
    quiz?.title,
    preset?.label,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const secondaryText = [
    preset?.description,
    quiz?.instructions,
    ...(quiz?.questions || []).slice(0, 8).map((q) => q.prompt),
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const rawPrefSubj = (
    preferredSubject ||
    quiz?.subject ||
    preset?.category ||
    PRESET_SUBJECTS[0]
  ).trim();
  const resolvedPrefSubject = renamesSubj[rawPrefSubj] || rawPrefSubj;

  const rawPrefGrade = (
    preferredGrade ||
    quiz?.grade ||
    preset?.config?.grade ||
    ''
  ).trim();
  const ordInText = `${rawPrefGrade} ${preset?.subject || ''} ${primaryText}`.match(
    /(\d)ª/
  );
  const concreteGradeFromRaw = (() => {
    if (rawPrefGrade && rawPrefGrade !== 'Scuola Primaria') {
      return renamesGrade[rawPrefGrade] || rawPrefGrade;
    }
    if (ordInText) {
      const candidate = `Scuola Primaria · Classe ${ordInText[1]}ª`;
      return renamesGrade[candidate] || candidate;
    }
    return '';
  })();

  const canonicalIndex = getCanonicalGroupIndex();
  const hiddenSubjectsSet = new Set(groupsStore.hiddenSubjects || []);
  const hiddenGradesSet = new Set(groupsStore.hiddenGrades || []);

  // Collect all candidate (grade, subject, groupName) entries across curriculum + custom groups
  interface CandidateScore {
    grade: SchoolGrade;
    subject: PresetSubject;
    topicGroup: string;
    score: number;
    isCanonical: boolean;
  }

  const candidateBuckets = new Map<string, CandidateScore>();

  const registerCandidate = (
    rawGrade: SchoolGrade,
    rawSubject: PresetSubject,
    rawGroup: string,
    corpusWords: string[],
    phrases: string[],
    isCanonical: boolean
  ) => {
    const cleanSubject = renamesSubj[rawSubject] || rawSubject;
    const cleanGrade = (renamesGrade[rawGrade] || rawGrade) as SchoolGrade;
    const scopeKey = getGroupScopeKey(cleanGrade, cleanSubject);
    const scopeRenames = groupsStore.renamedGroupsByScope[scopeKey] || {};
    const cleanGroup = (scopeRenames[rawGroup] || rawGroup).trim();
    if (!cleanGroup || GENERIC_FALLBACK_GROUPS.has(cleanGroup)) return;
    if (
      ignoreCustomGroupName &&
      !isCanonical &&
      cleanGroup.toLowerCase() === ignoreCustomGroupName.trim().toLowerCase()
    ) {
      return;
    }

    const score = scoreQueryAgainstGroup({
      primaryText,
      secondaryText,
      groupName: cleanGroup,
      corpusWords,
      phrases,
    });
    if (score <= 0) return;

    const bucketKey = `${scopeKey}::${cleanGroup.toLowerCase()}`;
    const existing = candidateBuckets.get(bucketKey);
    const adjustedScore = isCanonical ? score + 0.5 : score;
    if (!existing || adjustedScore > existing.score) {
      candidateBuckets.set(bucketKey, {
        grade: cleanGrade,
        subject: cleanSubject,
        topicGroup: cleanGroup,
        score: adjustedScore,
        isCanonical,
      });
    }
  };

  for (const c of canonicalIndex) {
    registerCandidate(
      c.grade,
      c.subject,
      c.topicGroup,
      c.corpusWords,
      c.phrases,
      true
    );
  }

  for (const [scopeKey, list] of Object.entries(
    groupsStore.customGroupsByScope || {}
  )) {
    const sepIdx = scopeKey.indexOf('::');
    if (sepIdx <= 0) continue;
    const scopeGrade = scopeKey.slice(0, sepIdx) as SchoolGrade;
    const scopeSubject = scopeKey.slice(sepIdx + 2) as PresetSubject;
    for (const gName of list || []) {
      registerCandidate(scopeGrade, scopeSubject, gName, [], [], false);
    }
  }

  const allScored = Array.from(candidateBuckets.values()).sort(
    (a, b) => b.score - a.score
  );

  const exactScopeMatches = concreteGradeFromRaw
    ? allScored.filter(
        (c) =>
          c.grade === concreteGradeFromRaw && c.subject === resolvedPrefSubject
      )
    : [];
  const sameSubjectMatches = allScored.filter(
    (c) => c.subject === resolvedPrefSubject
  );
  const visibleCanonicalMatches = allScored.filter(
    (c) =>
      !hiddenSubjectsSet.has(c.subject) && !hiddenGradesSet.has(c.grade)
  );

  const bestExact = exactScopeMatches[0] || null;
  const bestSameSubject = sameSubjectMatches[0] || null;
  const bestGlobal = visibleCanonicalMatches[0] || allScored[0] || null;

  if (mode === 'respect_scope') {
    const chosenGrade = (concreteGradeFromRaw ||
      DEFAULT_GRADE_BY_SUBJECT[resolvedPrefSubject] ||
      defaultGrade) as SchoolGrade;
    const scopeKey = getGroupScopeKey(chosenGrade, resolvedPrefSubject);
    if (bestExact && bestExact.score >= 2) {
      return {
        grade: chosenGrade,
        subject: resolvedPrefSubject,
        topicGroup: bestExact.topicGroup,
        scopeKey,
        matchedExistingGroup: true,
        reason: 'exact_scope_group',
        score: bestExact.score,
      };
    }
    const explicitExisting = preset?.topicGroup?.trim();
    const fallbackGroup =
      explicitExisting && !GENERIC_FALLBACK_GROUPS.has(explicitExisting)
        ? explicitExisting
        : quiz?.topic?.trim() ||
          preset?.config?.topic?.trim() ||
          quiz?.title?.trim() ||
          preset?.label?.trim() ||
          'Nuovo argomento';
    return {
      grade: chosenGrade,
      subject: resolvedPrefSubject,
      topicGroup: fallbackGroup,
      scopeKey,
      matchedExistingGroup: false,
      reason: 'custom_topic_group',
      score: 0,
    };
  }

  // SMART_AUTO mode
  // A) Strong match in exact (grade, subject) scope
  if (
    bestExact &&
    (bestExact.score >= 5 ||
      (bestExact.score >= 2 &&
        (!bestGlobal || bestGlobal.score < bestExact.score * 2)))
  ) {
    return {
      grade: bestExact.grade,
      subject: bestExact.subject,
      topicGroup: bestExact.topicGroup,
      scopeKey: getGroupScopeKey(bestExact.grade, bestExact.subject),
      matchedExistingGroup: true,
      reason: 'exact_scope_group',
      score: bestExact.score,
    };
  }

  // B) Strong match in same subject across another class grade (or when grade was generic)
  if (
    bestSameSubject &&
    bestSameSubject.score >= 4 &&
    (!bestGlobal || bestGlobal.score < bestSameSubject.score * 1.8)
  ) {
    return {
      grade: bestSameSubject.grade,
      subject: bestSameSubject.subject,
      topicGroup: bestSameSubject.topicGroup,
      scopeKey: getGroupScopeKey(
        bestSameSubject.grade,
        bestSameSubject.subject
      ),
      matchedExistingGroup: true,
      reason: 'same_subject_grade_group',
      score: bestSameSubject.score,
    };
  }

  // C) Strong cross-subject canonical match (e.g. generic Scienze default when topic is Frazioni -> Matematica)
  if (
    bestGlobal &&
    bestGlobal.score >= 6 &&
    (!bestSameSubject || bestGlobal.score > bestSameSubject.score * 1.8)
  ) {
    return {
      grade: bestGlobal.grade,
      subject: bestGlobal.subject,
      topicGroup: bestGlobal.topicGroup,
      scopeKey: getGroupScopeKey(bestGlobal.grade, bestGlobal.subject),
      matchedExistingGroup: true,
      reason: 'cross_subject_group',
      score: bestGlobal.score,
    };
  }

  // D) No strong existing group match -> create/keep meaningful topic group inside concrete grade + subject
  const fallbackGrade = (concreteGradeFromRaw ||
    DEFAULT_GRADE_BY_SUBJECT[resolvedPrefSubject] ||
    defaultGrade) as SchoolGrade;
  const fallbackScopeKey = getGroupScopeKey(fallbackGrade, resolvedPrefSubject);
  const scopeRenames = groupsStore.renamedGroupsByScope[fallbackScopeKey] || {};
  const existingNonGenericGroup = preset?.topicGroup?.trim();
  const cleanCustomGroup =
    existingNonGenericGroup &&
    !GENERIC_FALLBACK_GROUPS.has(existingNonGenericGroup)
      ? scopeRenames[existingNonGenericGroup] || existingNonGenericGroup
      : quiz?.topic?.trim() ||
        preset?.config?.topic?.trim() ||
        quiz?.title?.trim() ||
        preset?.label?.trim() ||
        'Nuovo argomento';

  return {
    grade: fallbackGrade,
    subject: resolvedPrefSubject,
    topicGroup: cleanCustomGroup,
    scopeKey: fallbackScopeKey,
    matchedExistingGroup: false,
    reason: 'custom_topic_group',
    score: 0,
  };
}

export function getGroupScopeKey(
  grade: SchoolGrade,
  subject: PresetSubject
): string {
  return `${grade}::${subject}`;
}

export function getPresetOverrideKey(
  scopeKey: string,
  presetId: string
): string {
  return `${scopeKey}::${presetId}`;
}

export function getBaseGroupName(preset: QuizPreset): string {
  const isBuiltIn = DIDACTIC_PRESETS.some((d) => d.id === preset.id);
  const explicitGroup = preset.topicGroup?.trim();
  if (explicitGroup && explicitGroup !== 'Verifiche personalizzate') {
    return explicitGroup;
  }
  if (isBuiltIn) {
    return preset.label;
  }
  return preset.config.topic?.trim() || preset.label.trim() || 'Nuovo argomento';
}

export function resolvePresetSubject(
  preset: QuizPreset,
  groupsStore: CustomTopicGroupsStore,
  savedEntry?: SavedPresetEntry
): PresetSubject {
  const renames = groupsStore.renamedSubjects || {};
  const override = groupsStore.presetSubjectOverrides?.[preset.id];
  if (override) {
    return renames[override] || override;
  }
  const base = (savedEntry?.preset.category || preset.category || '').trim();
  return renames[base] || base || PRESET_SUBJECTS[0];
}

export function resolveSubjectsList(params: {
  allPresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
}): {
  subjects: PresetSubject[];
  hasSubjectOverrides: boolean;
} {
  const { allPresets, savedPresets, groupsStore } = params;
  const renames = groupsStore.renamedSubjects || {};
  const hiddenSet = new Set(groupsStore.hiddenSubjects || []);
  const customSubjects = groupsStore.customSubjects || [];
  const order = groupsStore.subjectOrder || [];
  const overrides = groupsStore.presetSubjectOverrides || {};

  const pool: string[] = [];
  const addUnique = (name: string) => {
    const clean = name.trim();
    if (!clean || hiddenSet.has(clean)) return;
    if (!pool.includes(clean)) {
      pool.push(clean);
    }
  };

  for (const base of PRESET_SUBJECTS) {
    const mapped = (renames[base] || base).trim();
    if (hiddenSet.has(base) || hiddenSet.has(mapped)) continue;
    addUnique(mapped);
  }
  for (const custom of customSubjects) {
    const mapped = (renames[custom] || custom).trim();
    if (hiddenSet.has(custom) || hiddenSet.has(mapped)) continue;
    addUnique(mapped);
  }
  for (const preset of allPresets) {
    const resolved = resolvePresetSubject(
      preset,
      groupsStore,
      savedPresets[preset.id]
    );
    if (!hiddenSet.has(resolved)) {
      addUnique(resolved);
    }
  }

  let subjects = pool;
  if (order.length > 0) {
    const ordered: string[] = [];
    for (const item of order) {
      if (pool.includes(item) && !ordered.includes(item)) {
        ordered.push(item);
      }
    }
    for (const item of pool) {
      if (!ordered.includes(item)) {
        ordered.push(item);
      }
    }
    subjects = ordered;
  }

  const hasSubjectOverrides =
    customSubjects.length > 0 ||
    Object.keys(renames).length > 0 ||
    hiddenSet.size > 0 ||
    order.length > 0 ||
    Object.keys(overrides).length > 0;

  return {
    subjects,
    hasSubjectOverrides,
  };
}

export function formatGradeShortLabel(grade: SchoolGrade): string {
  const found = PRESET_CLASS_GRADES.find((g) => g.value === grade);
  if (found) return found.shortLabel;
  if (grade === 'Scuola Primaria') return 'Generico';
  return grade.replace(/^Scuola Primaria\s*·\s*/i, '').trim() || grade;
}

export function resolvePresetGrade(
  preset: QuizPreset,
  groupsStore: CustomTopicGroupsStore,
  savedEntry?: SavedPresetEntry
): SchoolGrade {
  const renames = groupsStore.renamedGrades || {};
  const override = groupsStore.presetGradeOverrides?.[preset.id];
  if (override) {
    return renames[override] || override;
  }
  const base = (savedEntry?.quiz.grade || preset.config.grade || '').trim();
  if (base) {
    return renames[base] || base;
  }
  const ordMatch = (preset.subject || '').match(/\d+ª/);
  if (ordMatch) {
    const canonical = `Scuola Primaria · Classe ${ordMatch[0]}`;
    return renames[canonical] || canonical;
  }
  return renames['Scuola Primaria'] || 'Scuola Primaria';
}

export interface GradeOptionItem {
  value: SchoolGrade;
  shortLabel: string;
}

export function resolveGradesList(params: {
  allPresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
}): {
  grades: GradeOptionItem[];
  hasGradeOverrides: boolean;
} {
  const { allPresets, savedPresets, groupsStore } = params;
  const renames = groupsStore.renamedGrades || {};
  const hiddenSet = new Set(groupsStore.hiddenGrades || []);
  const customGrades = groupsStore.customGrades || [];
  const order = groupsStore.gradeOrder || [];
  const overrides = groupsStore.presetGradeOverrides || {};

  const pool: string[] = [];
  const addUnique = (val: string) => {
    const clean = val.trim();
    if (!clean || hiddenSet.has(clean)) return;
    if (!pool.includes(clean)) {
      pool.push(clean);
    }
  };

  for (const base of PRESET_CLASS_GRADES) {
    const mapped = (renames[base.value] || base.value).trim();
    if (hiddenSet.has(base.value) || hiddenSet.has(mapped)) continue;
    addUnique(mapped);
  }
  for (const custom of customGrades) {
    const mapped = (renames[custom] || custom).trim();
    if (hiddenSet.has(custom) || hiddenSet.has(mapped)) continue;
    addUnique(mapped);
  }
  for (const preset of allPresets) {
    const resolved = resolvePresetGrade(
      preset,
      groupsStore,
      savedPresets[preset.id]
    );
    if (!hiddenSet.has(resolved)) {
      addUnique(resolved);
    }
  }

  let gradeValues = pool;
  if (order.length > 0) {
    const ordered: string[] = [];
    for (const item of order) {
      if (pool.includes(item) && !ordered.includes(item)) {
        ordered.push(item);
      }
    }
    for (const item of pool) {
      if (!ordered.includes(item)) {
        ordered.push(item);
      }
    }
    gradeValues = ordered;
  }

  const hasGradeOverrides =
    customGrades.length > 0 ||
    Object.keys(renames).length > 0 ||
    hiddenSet.size > 0 ||
    order.length > 0 ||
    Object.keys(overrides).length > 0;

  return {
    grades: gradeValues.map((value) => ({
      value,
      shortLabel: formatGradeShortLabel(value),
    })),
    hasGradeOverrides,
  };
}

export function resolveTopicGroupsForScope(params: {
  grade: SchoolGrade;
  subject: PresetSubject;
  allPresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
}): {
  scopeKey: string;
  items: QuizPreset[];
  groups: TopicGroupBucket[];
  groupNames: string[];
  hasCustomOverrides: boolean;
} {
  const { grade, subject, allPresets, savedPresets, groupsStore } = params;
  const scopeKey = getGroupScopeKey(grade, subject);
  const hiddenPresetSet = new Set(groupsStore.hiddenPresetIds || []);
  const permanentlyDeletedSet = new Set(
    groupsStore.permanentlyDeletedPresetIds || []
  );

  const allMatchingScope = allPresets.filter(
    (p) =>
      !permanentlyDeletedSet.has(p.id) &&
      resolvePresetSubject(p, groupsStore, savedPresets[p.id]) === subject &&
      resolvePresetGrade(p, groupsStore, savedPresets[p.id]) === grade
  );
  const hasHiddenScopePresets = allMatchingScope.some((p) =>
    hiddenPresetSet.has(p.id)
  );
  const items = allMatchingScope.filter((p) => !hiddenPresetSet.has(p.id));

  const renames = groupsStore.renamedGroupsByScope[scopeKey] || {};
  const customList = groupsStore.customGroupsByScope[scopeKey] || [];
  const hiddenSet = new Set(groupsStore.hiddenGroupsByScope[scopeKey] || []);

  const groups: TopicGroupBucket[] = [];
  const groupIndexMap = new Map<string, number>();

  const ensureGroup = (name: string, isCustomEmpty = false): number => {
    const clean = name.trim();
    const existing = groupIndexMap.get(clean);
    if (existing !== undefined) return existing;
    groupIndexMap.set(clean, groups.length);
    groups.push({ name: clean, presets: [], isCustomEmpty });
    return groups.length - 1;
  };

  // Pre-seed known group names (built-in + custom) for smart routing of ungrouped saved presets
  const knownCandidateNames: string[] = [];
  for (const preset of items) {
    const rawGroup = preset.topicGroup?.trim();
    if (rawGroup && !GENERIC_FALLBACK_GROUPS.has(rawGroup)) {
      const mapped = renames[rawGroup] || rawGroup;
      if (!knownCandidateNames.includes(mapped)) {
        knownCandidateNames.push(mapped);
      }
    }
  }
  for (const customName of customList) {
    const clean = customName.trim();
    if (
      clean &&
      !GENERIC_FALLBACK_GROUPS.has(clean) &&
      !hiddenSet.has(clean) &&
      !knownCandidateNames.includes(clean)
    ) {
      knownCandidateNames.push(clean);
    }
  }

  for (const preset of items) {
    const overrideKey = getPresetOverrideKey(scopeKey, preset.id);
    const overridden = groupsStore.presetGroupOverrides[overrideKey];

    let rawGroupName: string;
    if (overridden && !GENERIC_FALLBACK_GROUPS.has(overridden.trim())) {
      rawGroupName = renames[overridden] || overridden;
    } else if (
      preset.topicGroup?.trim() &&
      !GENERIC_FALLBACK_GROUPS.has(preset.topicGroup.trim())
    ) {
      const baseName = preset.topicGroup.trim();
      rawGroupName = renames[baseName] || baseName;
    } else {
      const matched = findCorrespondingGroupName(
        preset,
        knownCandidateNames,
        savedPresets[preset.id]?.quiz
      );
      rawGroupName = matched || getBaseGroupName(preset);
    }

    const groupName = rawGroupName.trim() || preset.label;
    if (!knownCandidateNames.includes(groupName)) {
      knownCandidateNames.push(groupName);
    }
    const idx = ensureGroup(groupName, false);
    groups[idx].presets.push(preset);
    groups[idx].isCustomEmpty = false;
  }

  for (const customName of customList) {
    const clean = customName.trim();
    if (!clean || GENERIC_FALLBACK_GROUPS.has(clean) || hiddenSet.has(clean)) {
      continue;
    }
    if (!groupIndexMap.has(clean)) {
      ensureGroup(clean, true);
    }
  }

  // Ordina alfabeticamente gli argomenti e le verifiche all'interno di ogni argomento
  for (const bucket of groups) {
    bucket.presets.sort((a, b) =>
      a.label.localeCompare(b.label, 'it-IT', { sensitivity: 'base' })
    );
  }
  groups.sort((a, b) =>
    a.name.localeCompare(b.name, 'it-IT', { sensitivity: 'base' })
  );

  const prefix = `${scopeKey}::`;
  const hasScopeOverrides = Object.keys(groupsStore.presetGroupOverrides).some(
    (k) => k.startsWith(prefix)
  );
  const hasCustomOverrides =
    customList.length > 0 ||
    Object.keys(renames).length > 0 ||
    hiddenSet.size > 0 ||
    hasScopeOverrides ||
    hasHiddenScopePresets;

  return {
    scopeKey,
    items,
    groups,
    groupNames: groups.map((g) => g.name),
    hasCustomOverrides,
  };
}

export function autoOrganizePresetsInScope(params: {
  grade: SchoolGrade;
  subject: PresetSubject;
  allPresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
}): {
  nextStore: CustomTopicGroupsStore;
  updatedSavedTopicGroups: Record<string, string>;
  createdGroups: string[];
} {
  const { grade, subject, allPresets, savedPresets, groupsStore } = params;
  const scopeKey = getGroupScopeKey(grade, subject);
  const hiddenPresetSet = new Set([
    ...(groupsStore.hiddenPresetIds || []),
    ...(groupsStore.permanentlyDeletedPresetIds || []),
  ]);
  const items = allPresets.filter(
    (p) =>
      !hiddenPresetSet.has(p.id) &&
      resolvePresetSubject(p, groupsStore, savedPresets[p.id]) === subject &&
      resolvePresetGrade(p, groupsStore, savedPresets[p.id]) === grade
  );

  // Reset overrides/hidden for this scope while keeping renamed or canonical names cleanly resolved
  const renames = groupsStore.renamedGroupsByScope[scopeKey] || {};
  const canonicalGroupsInScope = new Set<string>();
  const knownGroups: string[] = [];
  for (const p of items) {
    if (DIDACTIC_PRESETS.some((d) => d.id === p.id) && p.topicGroup?.trim()) {
      const name = renames[p.topicGroup.trim()] || p.topicGroup.trim();
      canonicalGroupsInScope.add(name);
      if (!knownGroups.includes(name)) knownGroups.push(name);
    }
  }
  for (const custom of groupsStore.customGroupsByScope[scopeKey] || []) {
    const clean = custom.trim();
    if (clean && !GENERIC_FALLBACK_GROUPS.has(clean) && !knownGroups.includes(clean)) {
      knownGroups.push(clean);
    }
  }

  let nextStore: CustomTopicGroupsStore = {
    ...groupsStore,
    hiddenGroupsByScope: {
      ...groupsStore.hiddenGroupsByScope,
      [scopeKey]: [],
    },
    presetGroupOverrides: { ...groupsStore.presetGroupOverrides },
  };

  // Remove old manual overrides in this scope so each verifica goes back to its natural corresponding Argomento
  const prefix = `${scopeKey}::`;
  for (const key of Object.keys(nextStore.presetGroupOverrides)) {
    if (key.startsWith(prefix)) {
      delete nextStore.presetGroupOverrides[key];
    }
  }

  const createdGroups: string[] = [];
  const updatedSavedTopicGroups: Record<string, string> = {};
  const migratedAwayFromGroups = new Set<string>();
  const activeTargetGroups = new Set<string>(canonicalGroupsInScope);

  for (const preset of items) {
    const isBuiltIn = DIDACTIC_PRESETS.some((d) => d.id === preset.id);
    if (isBuiltIn) continue;

    const oldGroup = preset.topicGroup?.trim() || '';
    const candidateGroupsWithoutSelfOrphan = knownGroups.filter((g) => {
      if (canonicalGroupsInScope.has(g)) return true;
      if (g === oldGroup) {
        const countWithGroup = items.filter(
          (other) => other.topicGroup?.trim() === g
        ).length;
        return countWithGroup > 1;
      }
      return true;
    });

    const savedEntry = savedPresets[preset.id];
    const matched = findCorrespondingGroupName(
      preset,
      candidateGroupsWithoutSelfOrphan,
      savedEntry?.quiz
    );
    const targetGroup =
      matched ||
      (oldGroup && !GENERIC_FALLBACK_GROUPS.has(oldGroup)
        ? renames[oldGroup] || oldGroup
        : preset.config.topic?.trim() || preset.label.trim());

    if (oldGroup && oldGroup !== targetGroup) {
      migratedAwayFromGroups.add(oldGroup);
    }
    activeTargetGroups.add(targetGroup);

    if (!knownGroups.includes(targetGroup)) {
      knownGroups.push(targetGroup);
      createdGroups.push(targetGroup);
      nextStore = addCustomTopicGroup(nextStore, scopeKey, targetGroup);
    }
    updatedSavedTopicGroups[preset.id] = targetGroup;
  }

  // Prune orphan custom groups that became empty because their presets moved to canonical/existing groups
  if (migratedAwayFromGroups.size > 0 && nextStore.customGroupsByScope[scopeKey]) {
    nextStore = {
      ...nextStore,
      customGroupsByScope: {
        ...nextStore.customGroupsByScope,
        [scopeKey]: nextStore.customGroupsByScope[scopeKey].filter(
          (g) => !migratedAwayFromGroups.has(g) || activeTargetGroups.has(g)
        ),
      },
    };
  }

  return {
    nextStore,
    updatedSavedTopicGroups,
    createdGroups,
  };
}

export function addCustomTopicGroup(
  store: CustomTopicGroupsStore,
  scopeKey: string,
  groupName: string
): CustomTopicGroupsStore {
  const clean = groupName.trim();
  if (!clean) return store;

  const currentCustom = store.customGroupsByScope[scopeKey] || [];
  const nextCustom = currentCustom.some(
    (g) => g.toLowerCase() === clean.toLowerCase()
  )
    ? currentCustom
    : [...currentCustom, clean];

  const currentHidden = store.hiddenGroupsByScope[scopeKey] || [];
  const nextHidden = currentHidden.filter(
    (g) => g.toLowerCase() !== clean.toLowerCase()
  );

  return {
    ...store,
    customGroupsByScope: {
      ...store.customGroupsByScope,
      [scopeKey]: nextCustom,
    },
    hiddenGroupsByScope: {
      ...store.hiddenGroupsByScope,
      [scopeKey]: nextHidden,
    },
  };
}

export function renameTopicGroupInStore(params: {
  store: CustomTopicGroupsStore;
  scopeKey: string;
  oldName: string;
  newName: string;
  presetsInScope: QuizPreset[];
}): CustomTopicGroupsStore {
  const { store, scopeKey, oldName, newName, presetsInScope } = params;
  const cleanOld = oldName.trim();
  const cleanNew = newName.trim();
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return store;

  const currentCustom = store.customGroupsByScope[scopeKey] || [];
  const replacedCustom = currentCustom.map((g) =>
    g === cleanOld ? cleanNew : g
  );
  const dedupedCustom = Array.from(new Set(replacedCustom));

  const currentRenames = { ...(store.renamedGroupsByScope[scopeKey] || {}) };
  for (const [orig, mapped] of Object.entries(currentRenames)) {
    if (mapped === cleanOld) {
      currentRenames[orig] = cleanNew;
    }
  }
  for (const preset of presetsInScope) {
    const base = getBaseGroupName(preset);
    if (base === cleanOld || currentRenames[base] === cleanOld) {
      currentRenames[base] = cleanNew;
    }
  }
  currentRenames[cleanOld] = cleanNew;

  const nextOverrides = { ...store.presetGroupOverrides };
  const prefix = `${scopeKey}::`;
  for (const [k, v] of Object.entries(nextOverrides)) {
    if (k.startsWith(prefix) && v === cleanOld) {
      nextOverrides[k] = cleanNew;
    }
  }

  const currentHidden = store.hiddenGroupsByScope[scopeKey] || [];
  const nextHidden = currentHidden.filter((g) => g !== cleanNew);

  return {
    ...store,
    customGroupsByScope: {
      ...store.customGroupsByScope,
      [scopeKey]: dedupedCustom,
    },
    renamedGroupsByScope: {
      ...store.renamedGroupsByScope,
      [scopeKey]: currentRenames,
    },
    hiddenGroupsByScope: {
      ...store.hiddenGroupsByScope,
      [scopeKey]: nextHidden,
    },
    presetGroupOverrides: nextOverrides,
  };
}

export function movePresetToTopicGroup(
  store: CustomTopicGroupsStore,
  scopeKey: string,
  presetId: string,
  targetGroupName: string
): CustomTopicGroupsStore {
  const cleanTarget = targetGroupName.trim();
  if (!cleanTarget) return store;

  const withGroup = addCustomTopicGroup(store, scopeKey, cleanTarget);
  const overrideKey = getPresetOverrideKey(scopeKey, presetId);
  return {
    ...withGroup,
    presetGroupOverrides: {
      ...withGroup.presetGroupOverrides,
      [overrideKey]: cleanTarget,
    },
  };
}

export function deleteTopicGroupFromStore(params: {
  store: CustomTopicGroupsStore;
  scopeKey: string;
  groupName: string;
  presetsToReassign: QuizPreset[];
  fallbackGroupName: string;
}): CustomTopicGroupsStore {
  const {
    store,
    scopeKey,
    groupName,
    presetsToReassign,
    fallbackGroupName,
  } = params;
  const cleanGroup = groupName.trim();
  if (!cleanGroup) return store;

  let nextStore: CustomTopicGroupsStore = {
    ...store,
    customGroupsByScope: {
      ...store.customGroupsByScope,
      [scopeKey]: (store.customGroupsByScope[scopeKey] || []).filter(
        (g) => g !== cleanGroup
      ),
    },
    hiddenGroupsByScope: {
      ...store.hiddenGroupsByScope,
      [scopeKey]: Array.from(
        new Set([...(store.hiddenGroupsByScope[scopeKey] || []), cleanGroup])
      ),
    },
  };

  if (presetsToReassign.length > 0 && fallbackGroupName.trim()) {
    for (const preset of presetsToReassign) {
      nextStore = movePresetToTopicGroup(
        nextStore,
        scopeKey,
        preset.id,
        fallbackGroupName
      );
    }
  }

  return nextStore;
}

export function hidePresetInStore(
  store: CustomTopicGroupsStore,
  presetId: string,
  trackAsHidden = true
): CustomTopicGroupsStore {
  const nextOverrides: Record<string, string> = {};
  const suffix = `::${presetId}`;
  for (const [k, v] of Object.entries(store.presetGroupOverrides)) {
    if (!k.endsWith(suffix)) {
      nextOverrides[k] = v;
    }
  }

  const prevHidden = store.hiddenPresetIds || [];
  const nextHidden =
    trackAsHidden && !prevHidden.includes(presetId)
      ? [...prevHidden, presetId]
      : prevHidden;

  return {
    ...store,
    presetGroupOverrides: nextOverrides,
    hiddenPresetIds: nextHidden,
  };
}

export function resetTopicGroupsForScope(
  store: CustomTopicGroupsStore,
  scopeKey: string,
  scopePresetIds?: string[]
): CustomTopicGroupsStore {
  const nextCustom = { ...store.customGroupsByScope };
  delete nextCustom[scopeKey];
  const nextRenames = { ...store.renamedGroupsByScope };
  delete nextRenames[scopeKey];
  const nextHidden = { ...store.hiddenGroupsByScope };
  delete nextHidden[scopeKey];

  const prefix = `${scopeKey}::`;
  const nextOverrides: Record<string, string> = {};
  for (const [k, v] of Object.entries(store.presetGroupOverrides)) {
    if (!k.startsWith(prefix)) {
      nextOverrides[k] = v;
    }
  }

  const scopeSet = scopePresetIds ? new Set(scopePresetIds) : null;
  const nextHiddenPresetIds = scopeSet
    ? (store.hiddenPresetIds || []).filter((id) => !scopeSet.has(id))
    : store.hiddenPresetIds || [];

  return {
    ...store,
    customGroupsByScope: nextCustom,
    renamedGroupsByScope: nextRenames,
    hiddenGroupsByScope: nextHidden,
    presetGroupOverrides: nextOverrides,
    hiddenPresetIds: nextHiddenPresetIds,
  };
}

export function addSubjectToStore(
  store: CustomTopicGroupsStore,
  subjectName: string
): CustomTopicGroupsStore {
  const clean = subjectName.trim();
  if (!clean) return store;

  const currentCustom = store.customSubjects || [];
  const nextCustom =
    PRESET_SUBJECTS.some((s) => s.toLowerCase() === clean.toLowerCase()) ||
    currentCustom.some((s) => s.toLowerCase() === clean.toLowerCase())
      ? currentCustom
      : [...currentCustom, clean];

  const nextHidden = (store.hiddenSubjects || []).filter(
    (s) => s.toLowerCase() !== clean.toLowerCase()
  );

  const currentOrder = store.subjectOrder || [];
  const nextOrder =
    currentOrder.length > 0 &&
    !currentOrder.some((s) => s.toLowerCase() === clean.toLowerCase())
      ? [...currentOrder, clean]
      : currentOrder;

  return {
    ...store,
    customSubjects: nextCustom,
    hiddenSubjects: nextHidden,
    subjectOrder: nextOrder,
  };
}

export function renameSubjectInStore(params: {
  store: CustomTopicGroupsStore;
  oldName: string;
  newName: string;
}): CustomTopicGroupsStore {
  const { store, oldName, newName } = params;
  const cleanOld = oldName.trim();
  const cleanNew = newName.trim();
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return store;

  const nextRenames = { ...(store.renamedSubjects || {}) };
  for (const [orig, mapped] of Object.entries(nextRenames)) {
    if (mapped === cleanOld) {
      nextRenames[orig] = cleanNew;
    }
  }
  if (PRESET_SUBJECTS.includes(cleanOld) || nextRenames[cleanOld]) {
    nextRenames[cleanOld] = cleanNew;
  }

  const nextCustom = Array.from(
    new Set(
      (store.customSubjects || []).map((s) => (s === cleanOld ? cleanNew : s))
    )
  );
  const nextHidden = (store.hiddenSubjects || []).filter(
    (s) => s !== cleanNew
  );
  const nextOrder = Array.from(
    new Set(
      (store.subjectOrder || []).map((s) => (s === cleanOld ? cleanNew : s))
    )
  );

  const nextSubjectOverrides = { ...(store.presetSubjectOverrides || {}) };
  for (const [pid, subj] of Object.entries(nextSubjectOverrides)) {
    if (subj === cleanOld) {
      nextSubjectOverrides[pid] = cleanNew;
    }
  }

  const oldSuffix = `::${cleanOld}`;
  const migrateScopeMap = <T,>(
    source: Record<string, T>,
    mergeValues: (a: T, b: T) => T
  ): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [key, val] of Object.entries(source)) {
      if (key.endsWith(oldSuffix)) {
        const gradePart = key.slice(0, -oldSuffix.length);
        const newKey = `${gradePart}::${cleanNew}`;
        out[newKey] = out[newKey] !== undefined ? mergeValues(out[newKey], val) : val;
      } else {
        out[key] = out[key] !== undefined ? mergeValues(out[key], val) : val;
      }
    }
    return out;
  };

  const nextCustomGroups = migrateScopeMap(
    store.customGroupsByScope,
    (a, b) => Array.from(new Set([...a, ...b]))
  );
  const nextRenamedGroups = migrateScopeMap(
    store.renamedGroupsByScope,
    (a, b) => ({ ...a, ...b })
  );
  const nextHiddenGroups = migrateScopeMap(
    store.hiddenGroupsByScope,
    (a, b) => Array.from(new Set([...a, ...b]))
  );

  const nextGroupOverrides: Record<string, string> = {};
  for (const [key, val] of Object.entries(store.presetGroupOverrides)) {
    const parts = key.split('::');
    if (parts.length >= 3 && parts[1] === cleanOld) {
      parts[1] = cleanNew;
      nextGroupOverrides[parts.join('::')] = val;
    } else {
      nextGroupOverrides[key] = val;
    }
  }

  return {
    ...store,
    customSubjects: nextCustom,
    renamedSubjects: nextRenames,
    hiddenSubjects: nextHidden,
    subjectOrder: nextOrder,
    presetSubjectOverrides: nextSubjectOverrides,
    customGroupsByScope: nextCustomGroups,
    renamedGroupsByScope: nextRenamedGroups,
    hiddenGroupsByScope: nextHiddenGroups,
    presetGroupOverrides: nextGroupOverrides,
  };
}

export function movePresetToSubjectInStore(
  store: CustomTopicGroupsStore,
  presetId: string,
  targetSubject: string
): CustomTopicGroupsStore {
  const cleanTarget = targetSubject.trim();
  if (!cleanTarget) return store;

  const withSubject = addSubjectToStore(store, cleanTarget);
  return {
    ...withSubject,
    presetSubjectOverrides: {
      ...(withSubject.presetSubjectOverrides || {}),
      [presetId]: cleanTarget,
    },
  };
}

export function deleteSubjectFromStore(params: {
  store: CustomTopicGroupsStore;
  subjectName: string;
  presetsToReassign: QuizPreset[];
  fallbackSubject: string;
}): CustomTopicGroupsStore {
  const { store, subjectName, presetsToReassign, fallbackSubject } = params;
  const cleanSubject = subjectName.trim();
  if (!cleanSubject) return store;

  const hiddenAdditions = [cleanSubject];
  for (const [orig, mapped] of Object.entries(store.renamedSubjects || {})) {
    if (mapped === cleanSubject && !hiddenAdditions.includes(orig)) {
      hiddenAdditions.push(orig);
    }
  }

  let nextStore: CustomTopicGroupsStore = {
    ...store,
    customSubjects: (store.customSubjects || []).filter(
      (s) => s !== cleanSubject
    ),
    subjectOrder: (store.subjectOrder || []).filter((s) => s !== cleanSubject),
    hiddenSubjects: Array.from(
      new Set([...(store.hiddenSubjects || []), ...hiddenAdditions])
    ),
  };

  if (presetsToReassign.length > 0 && fallbackSubject.trim()) {
    for (const preset of presetsToReassign) {
      nextStore = movePresetToSubjectInStore(
        nextStore,
        preset.id,
        fallbackSubject
      );
    }
  }

  return nextStore;
}

export function moveSubjectOrderInStore(
  store: CustomTopicGroupsStore,
  currentSubjects: string[],
  subjectName: string,
  direction: -1 | 1
): CustomTopicGroupsStore {
  const idx = currentSubjects.indexOf(subjectName);
  const targetIdx = idx + direction;
  if (idx < 0 || targetIdx < 0 || targetIdx >= currentSubjects.length) {
    return store;
  }
  const nextOrder = [...currentSubjects];
  const [item] = nextOrder.splice(idx, 1);
  nextOrder.splice(targetIdx, 0, item);
  return {
    ...store,
    subjectOrder: nextOrder,
  };
}

export function sortSubjectsAlphabeticallyInStore(
  store: CustomTopicGroupsStore,
  currentSubjects: string[]
): {
  nextStore: CustomTopicGroupsStore;
  sortedSubjects: string[];
} {
  const sortedSubjects = [...currentSubjects].sort((a, b) =>
    a.localeCompare(b, 'it-IT', { sensitivity: 'base' })
  );
  return {
    nextStore: {
      ...store,
      subjectOrder: sortedSubjects,
    },
    sortedSubjects,
  };
}

export function resetSubjectsInStore(
  store: CustomTopicGroupsStore
): CustomTopicGroupsStore {
  return {
    ...store,
    customSubjects: [],
    renamedSubjects: {},
    hiddenSubjects: [],
    subjectOrder: [],
    presetSubjectOverrides: {},
  };
}

export function addGradeToStore(
  store: CustomTopicGroupsStore,
  gradeName: string
): CustomTopicGroupsStore {
  const clean = gradeName.trim();
  if (!clean) return store;

  const currentCustom = store.customGrades || [];
  const nextCustom =
    PRESET_CLASS_GRADES.some(
      (g) =>
        g.value.toLowerCase() === clean.toLowerCase() ||
        g.shortLabel.toLowerCase() === clean.toLowerCase()
    ) ||
    currentCustom.some((g) => g.toLowerCase() === clean.toLowerCase())
      ? currentCustom
      : [...currentCustom, clean];

  const nextHidden = (store.hiddenGrades || []).filter(
    (g) => g.toLowerCase() !== clean.toLowerCase()
  );

  const currentOrder = store.gradeOrder || [];
  const nextOrder =
    currentOrder.length > 0 &&
    !currentOrder.some((g) => g.toLowerCase() === clean.toLowerCase())
      ? [...currentOrder, clean]
      : currentOrder;

  return {
    ...store,
    customGrades: nextCustom,
    hiddenGrades: nextHidden,
    gradeOrder: nextOrder,
  };
}

export function renameGradeInStore(params: {
  store: CustomTopicGroupsStore;
  oldValue: string;
  newLabel: string;
}): CustomTopicGroupsStore {
  const { store, oldValue, newLabel } = params;
  const cleanOld = oldValue.trim();
  const cleanNew = newLabel.trim();
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return store;

  const nextRenames = { ...(store.renamedGrades || {}) };
  for (const [orig, mapped] of Object.entries(nextRenames)) {
    if (mapped === cleanOld) {
      nextRenames[orig] = cleanNew;
    }
  }
  if (
    PRESET_CLASS_GRADES.some((g) => g.value === cleanOld) ||
    cleanOld === 'Scuola Primaria' ||
    nextRenames[cleanOld]
  ) {
    nextRenames[cleanOld] = cleanNew;
  }

  const nextCustom = Array.from(
    new Set((store.customGrades || []).map((g) => (g === cleanOld ? cleanNew : g)))
  );
  const nextHidden = (store.hiddenGrades || []).filter((g) => g !== cleanNew);
  const nextOrder = Array.from(
    new Set((store.gradeOrder || []).map((g) => (g === cleanOld ? cleanNew : g)))
  );

  const nextGradeOverrides = { ...(store.presetGradeOverrides || {}) };
  for (const [pid, gr] of Object.entries(nextGradeOverrides)) {
    if (gr === cleanOld) {
      nextGradeOverrides[pid] = cleanNew;
    }
  }

  const oldPrefix = `${cleanOld}::`;
  const migrateScopeMap = <T,>(
    source: Record<string, T>,
    mergeValues: (a: T, b: T) => T
  ): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [key, val] of Object.entries(source)) {
      if (key.startsWith(oldPrefix)) {
        const subjectPart = key.slice(oldPrefix.length);
        const newKey = `${cleanNew}::${subjectPart}`;
        out[newKey] = out[newKey] !== undefined ? mergeValues(out[newKey], val) : val;
      } else {
        out[key] = out[key] !== undefined ? mergeValues(out[key], val) : val;
      }
    }
    return out;
  };

  const nextCustomGroups = migrateScopeMap(
    store.customGroupsByScope,
    (a, b) => Array.from(new Set([...a, ...b]))
  );
  const nextRenamedGroups = migrateScopeMap(
    store.renamedGroupsByScope,
    (a, b) => ({ ...a, ...b })
  );
  const nextHiddenGroups = migrateScopeMap(
    store.hiddenGroupsByScope,
    (a, b) => Array.from(new Set([...a, ...b]))
  );

  const nextGroupOverrides: Record<string, string> = {};
  for (const [key, val] of Object.entries(store.presetGroupOverrides)) {
    const parts = key.split('::');
    if (parts.length >= 3 && parts[0] === cleanOld) {
      parts[0] = cleanNew;
      nextGroupOverrides[parts.join('::')] = val;
    } else {
      nextGroupOverrides[key] = val;
    }
  }

  return {
    ...store,
    customGrades: nextCustom,
    renamedGrades: nextRenames,
    hiddenGrades: nextHidden,
    gradeOrder: nextOrder,
    presetGradeOverrides: nextGradeOverrides,
    customGroupsByScope: nextCustomGroups,
    renamedGroupsByScope: nextRenamedGroups,
    hiddenGroupsByScope: nextHiddenGroups,
    presetGroupOverrides: nextGroupOverrides,
  };
}

export function movePresetToGradeInStore(
  store: CustomTopicGroupsStore,
  presetId: string,
  targetGrade: string
): CustomTopicGroupsStore {
  const cleanTarget = targetGrade.trim();
  if (!cleanTarget) return store;

  const withGrade = addGradeToStore(store, cleanTarget);
  return {
    ...withGrade,
    presetGradeOverrides: {
      ...(withGrade.presetGradeOverrides || {}),
      [presetId]: cleanTarget,
    },
  };
}

export function deleteGradeFromStore(params: {
  store: CustomTopicGroupsStore;
  gradeValue: string;
  presetsToReassign: QuizPreset[];
  fallbackGrade: string;
}): CustomTopicGroupsStore {
  const { store, gradeValue, presetsToReassign, fallbackGrade } = params;
  const cleanGrade = gradeValue.trim();
  if (!cleanGrade) return store;

  const hiddenAdditions = [cleanGrade];
  for (const [orig, mapped] of Object.entries(store.renamedGrades || {})) {
    if (mapped === cleanGrade && !hiddenAdditions.includes(orig)) {
      hiddenAdditions.push(orig);
    }
  }

  let nextStore: CustomTopicGroupsStore = {
    ...store,
    customGrades: (store.customGrades || []).filter((g) => g !== cleanGrade),
    gradeOrder: (store.gradeOrder || []).filter((g) => g !== cleanGrade),
    hiddenGrades: Array.from(
      new Set([...(store.hiddenGrades || []), ...hiddenAdditions])
    ),
  };

  if (presetsToReassign.length > 0 && fallbackGrade.trim()) {
    for (const preset of presetsToReassign) {
      nextStore = movePresetToGradeInStore(nextStore, preset.id, fallbackGrade);
    }
  }

  return nextStore;
}

export function moveGradeOrderInStore(
  store: CustomTopicGroupsStore,
  currentGradeValues: string[],
  gradeValue: string,
  direction: -1 | 1
): CustomTopicGroupsStore {
  const idx = currentGradeValues.indexOf(gradeValue);
  const targetIdx = idx + direction;
  if (idx < 0 || targetIdx < 0 || targetIdx >= currentGradeValues.length) {
    return store;
  }
  const nextOrder = [...currentGradeValues];
  const [item] = nextOrder.splice(idx, 1);
  nextOrder.splice(targetIdx, 0, item);
  return {
    ...store,
    gradeOrder: nextOrder,
  };
}

export function sortGradesInStore(
  store: CustomTopicGroupsStore,
  currentGrades: GradeOptionItem[]
): {
  nextStore: CustomTopicGroupsStore;
  sortedGrades: GradeOptionItem[];
} {
  const sortedGrades = [...currentGrades].sort((a, b) =>
    a.shortLabel.localeCompare(b.shortLabel, 'it-IT', {
      numeric: true,
      sensitivity: 'base',
    })
  );
  return {
    nextStore: {
      ...store,
      gradeOrder: sortedGrades.map((g) => g.value),
    },
    sortedGrades,
  };
}

export function resetGradesInStore(
  store: CustomTopicGroupsStore
): CustomTopicGroupsStore {
  return {
    ...store,
    customGrades: [],
    renamedGrades: {},
    hiddenGrades: [],
    gradeOrder: [],
    presetGradeOverrides: {},
  };
}

export function restoreAllHiddenInStore(
  store: CustomTopicGroupsStore,
  options?: {
    includePermanentlyDeleted?: boolean;
    onlyBuiltInPermanentlyDeleted?: boolean;
  }
): {
  nextStore: CustomTopicGroupsStore;
  restoredPresetsCount: number;
  restoredGroupsCount: number;
  restoredSubjectsCount: number;
  restoredGradesCount: number;
  restoredPermanentlyDeletedCount: number;
} {
  const restoredPresetsCount = (store.hiddenPresetIds || []).length;
  const restoredSubjectsCount = (store.hiddenSubjects || []).length;
  const restoredGradesCount = (store.hiddenGrades || []).length;
  const restoredGroupsCount = Object.values(
    store.hiddenGroupsByScope || {}
  ).reduce((acc, list) => acc + (Array.isArray(list) ? list.length : 0), 0);

  const prevPermDeleted = store.permanentlyDeletedPresetIds || [];
  let nextPermDeleted = prevPermDeleted;
  let restoredPermanentlyDeletedCount = 0;

  if (options?.includePermanentlyDeleted) {
    if (options.onlyBuiltInPermanentlyDeleted) {
      const builtInIdSet = new Set(DIDACTIC_PRESETS.map((p) => p.id));
      nextPermDeleted = prevPermDeleted.filter((id) => !builtInIdSet.has(id));
      restoredPermanentlyDeletedCount =
        prevPermDeleted.length - nextPermDeleted.length;
    } else {
      nextPermDeleted = [];
      restoredPermanentlyDeletedCount = prevPermDeleted.length;
    }
  }

  return {
    nextStore: {
      ...store,
      hiddenPresetIds: [],
      hiddenGroupsByScope: {},
      hiddenSubjects: [],
      hiddenGrades: [],
      permanentlyDeletedPresetIds: nextPermDeleted,
    },
    restoredPresetsCount,
    restoredGroupsCount,
    restoredSubjectsCount,
    restoredGradesCount,
    restoredPermanentlyDeletedCount,
  };
}

export function autoOrganizeAllScopes(params: {
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
  defaultGrade: SchoolGrade;
  preservePermanentlyDeleted?: boolean;
}): {
  nextStore: CustomTopicGroupsStore;
  nextSavedPresets: Record<string, SavedPresetEntry>;
  reorganizedCount: number;
  createdGroups: string[];
} {
  const {
    savedPresets,
    groupsStore,
    defaultGrade,
    preservePermanentlyDeleted = true,
  } = params;
  const { nextStore: unhiddenStore } = restoreAllHiddenInStore(groupsStore, {
    includePermanentlyDeleted: !preservePermanentlyDeleted,
  });

  const cleanedCustomGroups: Record<string, string[]> = {};
  for (const [scopeKey, list] of Object.entries(
    unhiddenStore.customGroupsByScope || {}
  )) {
    const filtered = (list || []).filter(
      (name) => name.trim() && !GENERIC_FALLBACK_GROUPS.has(name.trim())
    );
    if (filtered.length > 0) {
      cleanedCustomGroups[scopeKey] = filtered;
    }
  }

  // Clear presetGradeOverrides & presetSubjectOverrides only if stale, and always recompute group belonging
  let nextStore: CustomTopicGroupsStore = {
    ...unhiddenStore,
    customGroupsByScope: cleanedCustomGroups,
    presetGroupOverrides: {},
  };

  const nextSavedPresets: Record<string, SavedPresetEntry> = { ...savedPresets };
  const createdGroups: string[] = [];
  let reorganizedCount = Object.keys(
    groupsStore.presetGroupOverrides || {}
  ).length;

  const permanentlyDeletedSet = new Set(
    nextStore.permanentlyDeletedPresetIds || []
  );

  // Track orphan custom groups migrated away from so we prune empty orphan 1-item groups
  const migratedFromByScope = new Map<string, Set<string>>();
  const usedTargetsByScope = new Map<string, Set<string>>();

  for (const [presetId, entry] of Object.entries(nextSavedPresets)) {
    if (permanentlyDeletedSet.has(presetId)) continue;

    const currentGrade = (entry.quiz.grade ||
      entry.preset.config.grade ||
      defaultGrade) as SchoolGrade;
    const currentSubject = resolvePresetSubject(entry.preset, nextStore, entry);
    const oldScopeKey = getGroupScopeKey(currentGrade, currentSubject);
    const oldGroup = entry.preset.topicGroup?.trim() || '';

    const classification = resolveBelongingClassification({
      preset: entry.preset,
      quiz: entry.quiz,
      preferredGrade: currentGrade,
      preferredSubject: currentSubject,
      groupsStore: nextStore,
      mode: 'smart_auto',
      defaultGrade,
      ignoreCustomGroupName: oldGroup,
    });

    const targetGrade = classification.grade;
    const targetSubject = classification.subject;
    const targetGroup = classification.topicGroup;
    const targetScopeKey = classification.scopeKey;
    const shortGrade = formatGradeShortLabel(targetGrade);

    nextStore = addSubjectToStore(nextStore, targetSubject);
    if (!usedTargetsByScope.has(targetScopeKey)) {
      usedTargetsByScope.set(targetScopeKey, new Set());
    }
    usedTargetsByScope.get(targetScopeKey)!.add(targetGroup);

    const isBuiltInGroupInScope = DIDACTIC_PRESETS.some(
      (p) =>
        resolvePresetSubject(p, nextStore) === targetSubject &&
        presetMatchesSchoolGrade(p, targetGrade) &&
        p.topicGroup &&
        (p.topicGroup === targetGroup ||
          (nextStore.renamedGroupsByScope[targetScopeKey] || {})[p.topicGroup] ===
            targetGroup)
    );

    if (!isBuiltInGroupInScope) {
      const existingCustom = nextStore.customGroupsByScope[targetScopeKey] || [];
      const alreadyExists = existingCustom.some(
        (g) => g.toLowerCase() === targetGroup.toLowerCase()
      );
      nextStore = addCustomTopicGroup(nextStore, targetScopeKey, targetGroup);
      if (!alreadyExists && !createdGroups.includes(targetGroup)) {
        createdGroups.push(targetGroup);
      }
    }

    if (
      oldGroup &&
      (oldScopeKey !== targetScopeKey ||
        oldGroup.toLowerCase() !== targetGroup.toLowerCase())
    ) {
      if (!migratedFromByScope.has(oldScopeKey)) {
        migratedFromByScope.set(oldScopeKey, new Set());
      }
      migratedFromByScope.get(oldScopeKey)!.add(oldGroup);
    }

    const gradeOrSubjChanged =
      entry.preset.category !== targetSubject ||
      entry.quiz.subject !== targetSubject ||
      entry.quiz.grade !== targetGrade ||
      entry.preset.config.grade !== targetGrade;

    if (entry.preset.topicGroup !== targetGroup || gradeOrSubjChanged) {
      reorganizedCount += 1;
      if (nextStore.presetSubjectOverrides?.[presetId]) {
        const nextSubjOv = { ...nextStore.presetSubjectOverrides };
        delete nextSubjOv[presetId];
        nextStore.presetSubjectOverrides = nextSubjOv;
      }
      if (nextStore.presetGradeOverrides?.[presetId]) {
        const nextGradeOv = { ...nextStore.presetGradeOverrides };
        delete nextGradeOv[presetId];
        nextStore.presetGradeOverrides = nextGradeOv;
      }
      nextSavedPresets[presetId] = {
        ...entry,
        preset: {
          ...entry.preset,
          category: targetSubject,
          subject: shortGrade,
          topicGroup: targetGroup,
          config: {
            ...entry.preset.config,
            subject: targetSubject,
            grade: targetGrade,
          },
        },
        quiz: {
          ...entry.quiz,
          subject: targetSubject,
          grade: targetGrade,
        },
      };
    }
  }

  // Prune obsolete custom groups that became empty after merging presets into belonging groups
  if (migratedFromByScope.size > 0) {
    const nextCustomGroupsByScope = { ...nextStore.customGroupsByScope };
    for (const [scopeKey, migratedSet] of migratedFromByScope.entries()) {
      const currentList = nextCustomGroupsByScope[scopeKey];
      if (!currentList) continue;
      const usedSet = usedTargetsByScope.get(scopeKey) || new Set<string>();
      const filtered = currentList.filter(
        (g) => !migratedSet.has(g) || usedSet.has(g)
      );
      if (filtered.length > 0) {
        nextCustomGroupsByScope[scopeKey] = filtered;
      } else {
        delete nextCustomGroupsByScope[scopeKey];
      }
    }
    nextStore = {
      ...nextStore,
      customGroupsByScope: nextCustomGroupsByScope,
    };
  }

  return {
    nextStore,
    nextSavedPresets,
    reorganizedCount,
    createdGroups,
  };
}

export type RecoverableQuizStatus =
  | 'hidden'
  | 'deleted'
  | 'backup'
  | 'history'
  | 'saved'
  | 'builtin';

export interface RecoverableQuizItem {
  uid: string;
  presetId: string;
  status: RecoverableQuizStatus;
  statusLabel: string;
  title: string;
  topic: string;
  questionCount: number;
  dateIso: string;
  preset: QuizPreset;
  quiz: QuizDocument | null;
  suggestedGrade: SchoolGrade;
  suggestedSubject: PresetSubject;
  suggestedGroup: string;
  currentGrade?: SchoolGrade;
  currentSubject?: PresetSubject;
  currentGroup?: string;
  needsRecovery: boolean;
  isPermanentlyDeleted?: boolean;
}

function normalizeGradeFromPresetOrQuiz(
  preset: QuizPreset,
  quiz: QuizDocument | null | undefined,
  defaultGrade: SchoolGrade
): SchoolGrade {
  const raw = (quiz?.grade || preset.config.grade || '').trim();
  if (
    raw === 'Scuola Primaria · Classe 1ª' ||
    raw === 'Scuola Primaria · Classe 2ª' ||
    raw === 'Scuola Primaria · Classe 3ª' ||
    raw === 'Scuola Primaria · Classe 4ª' ||
    raw === 'Scuola Primaria · Classe 5ª' ||
    raw === 'Scuola Primaria'
  ) {
    return raw;
  }
  const match = `${raw} ${preset.subject || ''}`.match(/(\d)ª/);
  if (match) {
    const candidate = `Scuola Primaria · Classe ${match[1]}ª` as SchoolGrade;
    return candidate;
  }
  return defaultGrade;
}

export function suggestCorrespondingTopicGroup(params: {
  preset: QuizPreset;
  quiz?: QuizDocument | null;
  grade: SchoolGrade;
  subject: PresetSubject;
  groupsStore: CustomTopicGroupsStore;
}): string {
  const { preset, quiz, grade, subject, groupsStore } = params;
  const classification = resolveBelongingClassification({
    preset,
    quiz,
    preferredGrade: grade,
    preferredSubject: subject,
    groupsStore,
    mode: 'respect_scope',
  });
  return classification.topicGroup;
}

export function collectRecoverableQuizItems(params: {
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
  groupsStore: CustomTopicGroupsStore;
  defaultGrade: SchoolGrade;
  defaultSubject: PresetSubject;
  localStorageData: {
    presetEntries: SavedPresetEntry[];
    deletedPresetEntries: SavedPresetEntry[];
    historyQuizzes: QuizDocument[];
  };
}): RecoverableQuizItem[] {
  const {
    savedPresets,
    history,
    groupsStore,
    defaultGrade,
    defaultSubject,
    localStorageData,
  } = params;

  const items: RecoverableQuizItem[] = [];
  const seenPresetIds = new Set<string>();
  const seenQuizIds = new Set<string>();
  const seenSignatures = new Set<string>();

  const norm = (val: string) =>
    val.trim().toLowerCase().replace(/\s+/g, ' ');
  const buildSig = (
    title: string,
    grade: string,
    count: number,
    firstPrompt?: string
  ) =>
    `${norm(title)}::${grade}::${count}::${norm(firstPrompt || '').slice(0, 60)}`;

  const hiddenPresetIds = groupsStore.hiddenPresetIds || [];
  const hiddenSet = new Set(hiddenPresetIds);
  const permanentlyDeletedSet = new Set(
    groupsStore.permanentlyDeletedPresetIds || []
  );

  const savedQuizIds = new Set<string>();
  const savedSignatures = new Set<string>();
  for (const entry of Object.values(savedPresets)) {
    if (permanentlyDeletedSet.has(entry.presetId)) continue;
    savedQuizIds.add(entry.quiz.id);
    savedSignatures.add(
      buildSig(
        entry.quiz.title,
        entry.quiz.grade,
        entry.quiz.questions.length,
        entry.quiz.questions[0]?.prompt
      )
    );
  }

  const buildItemFromEntry = (
    entry: SavedPresetEntry,
    status: RecoverableQuizStatus,
    statusLabel: string,
    needsRecovery: boolean,
    isPermanentlyDeleted = false
  ): RecoverableQuizItem => {
    const resolvedGrade = resolvePresetGrade(entry.preset, groupsStore, entry);
    const rawGrade =
      resolvedGrade === 'Scuola Primaria'
        ? normalizeGradeFromPresetOrQuiz(entry.preset, entry.quiz, defaultGrade)
        : resolvedGrade;
    const rawSubject = resolvePresetSubject(entry.preset, groupsStore, entry);
    const scopeKey = getGroupScopeKey(rawGrade, rawSubject);
    const overrideKey = getPresetOverrideKey(scopeKey, entry.presetId);
    const currentGroup =
      groupsStore.presetGroupOverrides[overrideKey] ||
      entry.preset.topicGroup ||
      undefined;

    const hasMeaningfulGroup = Boolean(
      currentGroup && !GENERIC_FALLBACK_GROUPS.has(currentGroup.trim())
    );
    const classification = resolveBelongingClassification({
      preset: entry.preset,
      quiz: entry.quiz,
      preferredGrade: rawGrade,
      preferredSubject: rawSubject,
      groupsStore,
      mode: 'respect_scope',
      defaultGrade,
    });

    return {
      uid: `${status}:${entry.presetId}:${entry.quiz.id}`,
      presetId: entry.presetId,
      status,
      statusLabel,
      title: entry.preset.label || entry.quiz.title || 'Verifica senza titolo',
      topic:
        entry.preset.config.topic || entry.quiz.topic || entry.preset.label,
      questionCount: entry.quiz.questions.length,
      dateIso: entry.quiz.updatedAt || entry.savedAt || entry.quiz.createdAt || '',
      preset: entry.preset,
      quiz: entry.quiz,
      suggestedGrade: rawGrade,
      suggestedSubject: rawSubject,
      suggestedGroup: hasMeaningfulGroup
        ? currentGroup!.trim()
        : classification.topicGroup,
      currentGrade: rawGrade,
      currentSubject: rawSubject,
      currentGroup,
      needsRecovery,
      isPermanentlyDeleted,
    };
  };

  // 1. Verifiche nascoste (hiddenPresetIds)
  for (const pid of hiddenPresetIds) {
    if (seenPresetIds.has(pid) || permanentlyDeletedSet.has(pid)) continue;
    const savedOrBackup =
      savedPresets[pid] ||
      localStorageData.deletedPresetEntries.find((e) => e.presetId === pid) ||
      localStorageData.presetEntries.find((e) => e.presetId === pid);
    if (savedOrBackup) {
      seenPresetIds.add(pid);
      seenQuizIds.add(savedOrBackup.quiz.id);
      seenSignatures.add(
        buildSig(
          savedOrBackup.quiz.title,
          savedOrBackup.quiz.grade,
          savedOrBackup.quiz.questions.length,
          savedOrBackup.quiz.questions[0]?.prompt
        )
      );
      items.push(
        buildItemFromEntry(savedOrBackup, 'hidden', 'Nascosta', true)
      );
      continue;
    }

    const builtIn = DIDACTIC_PRESETS.find((d) => d.id === pid);
    if (builtIn) {
      seenPresetIds.add(pid);
      const suggestedGrade = normalizeGradeFromPresetOrQuiz(
        builtIn,
        null,
        defaultGrade
      );
      const suggestedSubject = resolvePresetSubject(builtIn, groupsStore);
      const suggestedGroup = suggestCorrespondingTopicGroup({
        preset: builtIn,
        quiz: null,
        grade: suggestedGrade,
        subject: suggestedSubject,
        groupsStore,
      });
      items.push({
        uid: `hidden:${builtIn.id}`,
        presetId: builtIn.id,
        status: 'hidden',
        statusLabel: 'Nascosta',
        title: builtIn.label,
        topic: builtIn.config.topic || builtIn.label,
        questionCount: builtIn.config.numQuestions || 10,
        dateIso: '',
        preset: builtIn,
        quiz: null,
        suggestedGrade,
        suggestedSubject,
        suggestedGroup,
        currentGrade: suggestedGrade,
        currentSubject: suggestedSubject,
        currentGroup: builtIn.topicGroup,
        needsRecovery: true,
      });
    }
  }

  // 2. Verifiche eliminate in archivio (vg_moduli_deleted_presets_*)
  for (const entry of localStorageData.deletedPresetEntries) {
    if (seenPresetIds.has(entry.presetId)) continue;
    if (permanentlyDeletedSet.has(entry.presetId)) continue;
    if (savedPresets[entry.presetId]) continue;
    const sig = buildSig(
      entry.quiz.title,
      entry.quiz.grade,
      entry.quiz.questions.length,
      entry.quiz.questions[0]?.prompt
    );
    if (savedQuizIds.has(entry.quiz.id) || savedSignatures.has(sig)) continue;
    seenPresetIds.add(entry.presetId);
    seenQuizIds.add(entry.quiz.id);
    seenSignatures.add(sig);
    items.push(
      buildItemFromEntry(entry, 'deleted', 'Eliminata', true, false)
    );
  }

  // 3. Verifiche salvate in altri profili/backup localStorage non ancora presenti
  for (const entry of localStorageData.presetEntries) {
    if (seenPresetIds.has(entry.presetId)) continue;
    if (permanentlyDeletedSet.has(entry.presetId)) continue;
    if (savedPresets[entry.presetId]) continue;
    const sig = buildSig(
      entry.quiz.title,
      entry.quiz.grade,
      entry.quiz.questions.length,
      entry.quiz.questions[0]?.prompt
    );
    if (savedQuizIds.has(entry.quiz.id) || savedSignatures.has(sig)) continue;
    seenPresetIds.add(entry.presetId);
    seenQuizIds.add(entry.quiz.id);
    seenSignatures.add(sig);
    items.push(
      buildItemFromEntry(entry, 'backup', 'Backup locale', true, false)
    );
  }

  // 4. Verifiche già salvate in savedPresets (personali o personalizzate)
  for (const entry of Object.values(savedPresets)) {
    if (seenPresetIds.has(entry.presetId)) continue;
    if (permanentlyDeletedSet.has(entry.presetId)) continue;
    seenPresetIds.add(entry.presetId);
    seenQuizIds.add(entry.quiz.id);
    seenSignatures.add(
      buildSig(
        entry.quiz.title,
        entry.quiz.grade,
        entry.quiz.questions.length,
        entry.quiz.questions[0]?.prompt
      )
    );

    const resolvedGrade = resolvePresetGrade(entry.preset, groupsStore, entry);
    const suggestedGrade =
      resolvedGrade === 'Scuola Primaria'
        ? normalizeGradeFromPresetOrQuiz(entry.preset, entry.quiz, defaultGrade)
        : resolvedGrade;
    const suggestedSubject = resolvePresetSubject(
      entry.preset,
      groupsStore,
      entry
    );
    const scopeKey = getGroupScopeKey(suggestedGrade, suggestedSubject);
    const overrideKey = getPresetOverrideKey(scopeKey, entry.presetId);
    const currentGroup =
      groupsStore.presetGroupOverrides[overrideKey] ||
      entry.preset.topicGroup ||
      '';
    const hiddenGroupsInScope = new Set(
      groupsStore.hiddenGroupsByScope[scopeKey] || []
    );
    const hiddenSubjectsSet = new Set(groupsStore.hiddenSubjects || []);
    const hiddenGradesSet = new Set(groupsStore.hiddenGrades || []);

    const isMisplacedOrHiddenGroup =
      !currentGroup ||
      GENERIC_FALLBACK_GROUPS.has(currentGroup) ||
      hiddenGroupsInScope.has(currentGroup) ||
      hiddenSubjectsSet.has(suggestedSubject) ||
      hiddenGradesSet.has(suggestedGrade);

    items.push(
      buildItemFromEntry(
        entry,
        'saved',
        isMisplacedOrHiddenGroup ? 'Da collocare nell’argomento' : 'Salvata',
        isMisplacedOrHiddenGroup,
        false
      )
    );
  }

  // 5. Verifiche dalla cronologia (history + localStorage history/form) non ancora salvate in Verifiche di Balduino
  const currentHistoryIds = new Set(history.map((h) => h.id));
  const combinedHistory = [...history, ...localStorageData.historyQuizzes];
  for (const q of combinedHistory) {
    if (seenQuizIds.has(q.id)) continue;
    if (q.presetId && seenPresetIds.has(q.presetId)) continue;
    if (q.presetId && permanentlyDeletedSet.has(q.presetId)) continue;

    const cleanQId = q.id.replace(/[^a-z0-9_-]/gi, '');
    const builtInMatch = q.presetId
      ? DIDACTIC_PRESETS.find((p) => p.id === q.presetId)
      : undefined;
    const targetPresetId = builtInMatch
      ? builtInMatch.id
      : q.presetId || `recovered_${cleanQId}`;

    if (
      permanentlyDeletedSet.has(targetPresetId) ||
      permanentlyDeletedSet.has(`custom_${cleanQId}`) ||
      permanentlyDeletedSet.has(`recovered_${cleanQId}`)
    ) {
      continue;
    }

    const sig = buildSig(
      q.title,
      q.grade,
      q.questions.length,
      q.questions[0]?.prompt
    );
    if (seenSignatures.has(sig)) continue;

    if (seenPresetIds.has(targetPresetId)) continue;

    seenQuizIds.add(q.id);
    seenSignatures.add(sig);
    seenPresetIds.add(targetPresetId);

    const rawSubject = (
      q.subject ||
      builtInMatch?.category ||
      defaultSubject ||
      'Scienze'
    ).trim();
    const rawGrade = normalizeGradeFromPresetOrQuiz(
      builtInMatch || {
        id: targetPresetId,
        label: q.title,
        category: rawSubject,
        subject: 'Primaria',
        description: q.title,
        config: { grade: q.grade },
      },
      q,
      defaultGrade
    );
    const classification = resolveBelongingClassification({
      preset: builtInMatch || null,
      quiz: {
        ...q,
        subject: rawSubject,
        grade: rawGrade,
      },
      preferredGrade: rawGrade,
      preferredSubject: rawSubject,
      groupsStore,
      mode: 'respect_scope',
      defaultGrade,
    });
    const targetSubject = classification.subject;
    const targetGrade = classification.grade;
    const suggestedGroup =
      q.topic?.trim() && !GENERIC_FALLBACK_GROUPS.has(q.topic.trim())
        ? q.topic.trim()
        : classification.topicGroup;
    const shortGrade = formatGradeShortLabel(targetGrade);

    const syntheticPreset: QuizPreset = builtInMatch || {
      id: targetPresetId,
      label: q.title.trim() || q.topic.trim() || 'Verifica recuperata',
      category: targetSubject,
      subject: shortGrade,
      topicGroup: suggestedGroup,
      description: q.title.trim() || 'Verifica dalla cronologia',
      config: {
        topic: q.topic.trim() || q.title.trim() || 'Nuovo argomento',
        numQuestions: q.questions.length,
        grade: targetGrade,
        difficulty: q.difficulty,
        uppercaseMode: Boolean(q.uppercaseMode),
        customInstructions: '',
      },
    };

    const isCurrentHistory = currentHistoryIds.has(q.id);
    items.push({
      uid: `${isCurrentHistory ? 'history' : 'backup'}:${targetPresetId}:${q.id}`,
      presetId: targetPresetId,
      status: isCurrentHistory ? 'history' : 'backup',
      statusLabel: isCurrentHistory ? 'In cronologia' : 'Backup modulo',
      title: syntheticPreset.label,
      topic: q.topic || syntheticPreset.label,
      questionCount: q.questions.length,
      dateIso: q.updatedAt || q.createdAt || '',
      preset: syntheticPreset,
      quiz: {
        ...q,
        subject: targetSubject,
        grade: targetGrade,
        presetId: targetPresetId,
      },
      suggestedGrade: targetGrade,
      suggestedSubject: targetSubject,
      suggestedGroup,
      currentGrade: targetGrade,
      currentSubject: targetSubject,
      needsRecovery: true,
      isPermanentlyDeleted: false,
    });
  }

  // 6. Verifiche predefinite (solo quelle non eliminate definitivamente)
  for (const builtIn of DIDACTIC_PRESETS) {
    if (
      seenPresetIds.has(builtIn.id) ||
      hiddenSet.has(builtIn.id) ||
      permanentlyDeletedSet.has(builtIn.id)
    ) {
      continue;
    }
    seenPresetIds.add(builtIn.id);
    const resolvedGrade = resolvePresetGrade(builtIn, groupsStore);
    const suggestedGrade =
      resolvedGrade === 'Scuola Primaria'
        ? normalizeGradeFromPresetOrQuiz(builtIn, null, defaultGrade)
        : resolvedGrade;
    const suggestedSubject = resolvePresetSubject(builtIn, groupsStore);
    const suggestedGroup = suggestCorrespondingTopicGroup({
      preset: builtIn,
      quiz: null,
      grade: suggestedGrade,
      subject: suggestedSubject,
      groupsStore,
    });
    const scopeKey = getGroupScopeKey(suggestedGrade, suggestedSubject);
    const overrideKey = getPresetOverrideKey(scopeKey, builtIn.id);
    const currentGroup =
      groupsStore.presetGroupOverrides[overrideKey] ||
      builtIn.topicGroup ||
      undefined;

    items.push({
      uid: `builtin:${builtIn.id}`,
      presetId: builtIn.id,
      status: 'builtin',
      statusLabel: 'Predefinita',
      title: builtIn.label,
      topic: builtIn.config.topic || builtIn.label,
      questionCount: builtIn.config.numQuestions || 10,
      dateIso: '',
      preset: builtIn,
      quiz: null,
      suggestedGrade,
      suggestedSubject,
      suggestedGroup,
      currentGrade: suggestedGrade,
      currentSubject: suggestedSubject,
      currentGroup,
      needsRecovery: false,
      isPermanentlyDeleted: false,
    });
  }

  const priority: Record<RecoverableQuizStatus, number> = {
    hidden: 0,
    deleted: 1,
    backup: 2,
    history: 3,
    saved: 4,
    builtin: 5,
  };

  return items.sort((a, b) => {
    if (a.needsRecovery !== b.needsRecovery) {
      return a.needsRecovery ? -1 : 1;
    }
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    if (a.dateIso && b.dateIso && a.dateIso !== b.dateIso) {
      return b.dateIso.localeCompare(a.dateIso);
    }
    return a.title.localeCompare(b.title, 'it-IT', { sensitivity: 'base' });
  });
}

export function restoreCreatedQuizzesToStores(params: {
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
  groupsStore: CustomTopicGroupsStore;
  localStorageData: {
    presetEntries: SavedPresetEntry[];
    deletedPresetEntries: SavedPresetEntry[];
    historyQuizzes: QuizDocument[];
  };
  serverBackup?: {
    savedPresets?: Record<string, SavedPresetEntry>;
    history?: QuizDocument[];
  } | null;
  options?: {
    includeBuiltInHidden?: boolean;
    includePermanentlyDeletedBuiltIns?: boolean;
    includePermanentlyDeletedCustom?: boolean;
    defaultGrade?: SchoolGrade;
    defaultSubject?: PresetSubject;
  };
}): {
  nextSavedPresets: Record<string, SavedPresetEntry>;
  nextHistory: QuizDocument[];
  nextGroupsStore: CustomTopicGroupsStore;
  restoredCustomCount: number;
  restoredBuiltInCount: number;
  changed: boolean;
} {
  const {
    savedPresets,
    history,
    groupsStore,
    localStorageData,
    serverBackup,
    options,
  } = params;
  const defaultGrade = options?.defaultGrade || DEFAULT_CLASS_GRADE;
  const defaultSubject = options?.defaultSubject || PRESET_SUBJECTS[0];
  const includePermanentlyDeletedCustom =
    options?.includePermanentlyDeletedCustom !== false;
  const includePermanentlyDeletedBuiltIns = Boolean(
    options?.includePermanentlyDeletedBuiltIns
  );
  const includeBuiltInHidden = options?.includeBuiltInHidden !== false;

  const builtInIds = new Set(DIDACTIC_PRESETS.map((p) => p.id));

  let nextStore: CustomTopicGroupsStore = {
    ...groupsStore,
    hiddenPresetIds: [...(groupsStore.hiddenPresetIds || [])],
    permanentlyDeletedPresetIds: [
      ...(groupsStore.permanentlyDeletedPresetIds || []),
    ],
    hiddenGroupsByScope: { ...(groupsStore.hiddenGroupsByScope || {}) },
    hiddenSubjects: [...(groupsStore.hiddenSubjects || [])],
    hiddenGrades: [...(groupsStore.hiddenGrades || [])],
    customGroupsByScope: { ...(groupsStore.customGroupsByScope || {}) },
    customSubjects: [...(groupsStore.customSubjects || [])],
    customGrades: [...(groupsStore.customGrades || [])],
  };

  let restoredBuiltInCount = 0;
  let restoredCustomCount = 0;
  let storeChanged = false;

  if (includeBuiltInHidden) {
    const unhidden = restoreAllHiddenInStore(nextStore, {
      includePermanentlyDeleted: includePermanentlyDeletedBuiltIns,
      onlyBuiltInPermanentlyDeleted: !includePermanentlyDeletedCustom,
    });
    if (
      unhidden.restoredPresetsCount > 0 ||
      unhidden.restoredGroupsCount > 0 ||
      unhidden.restoredSubjectsCount > 0 ||
      unhidden.restoredGradesCount > 0 ||
      unhidden.restoredPermanentlyDeletedCount > 0
    ) {
      storeChanged = true;
      restoredBuiltInCount +=
        unhidden.restoredPresetsCount + unhidden.restoredPermanentlyDeletedCount;
    }
    nextStore = unhidden.nextStore;
  }

  const nextSaved: Record<string, SavedPresetEntry> = { ...savedPresets };
  let savedChanged = false;

  const norm = (val: string) =>
    val.trim().toLowerCase().replace(/\s+/g, ' ');
  const buildSig = (
    title: string,
    grade: string,
    count: number,
    firstPrompt?: string
  ) =>
    `${norm(title)}::${grade}::${count}::${norm(firstPrompt || '').slice(0, 60)}`;

  const seenQuizIds = new Set<string>();
  const seenSigs = new Set<string>();

  for (const entry of Object.values(nextSaved)) {
    if (!entry?.quiz) continue;
    seenQuizIds.add(entry.quiz.id);
    seenSigs.add(
      buildSig(
        entry.quiz.title,
        entry.quiz.grade,
        entry.quiz.questions.length,
        entry.quiz.questions[0]?.prompt
      )
    );
  }

  const blockedIds = new Set(nextStore.permanentlyDeletedPresetIds || []);

  const ensureScopeVisibleInStore = (
    grade: SchoolGrade,
    subject: PresetSubject,
    topicGroup: string
  ) => {
    const cleanSubj = subject.trim() || defaultSubject;
    const beforeSubjLen = (nextStore.customSubjects || []).length;
    const beforeHiddenSubjLen = (nextStore.hiddenSubjects || []).length;
    nextStore = addSubjectToStore(nextStore, cleanSubj);
    if (
      (nextStore.customSubjects || []).length !== beforeSubjLen ||
      (nextStore.hiddenSubjects || []).length !== beforeHiddenSubjLen
    ) {
      storeChanged = true;
    }

    const isKnownGrade =
      PRESET_CLASS_GRADES.some((g) => g.value === grade) ||
      grade === 'Scuola Primaria';
    if (!isKnownGrade && grade.trim()) {
      const beforeGrades = (nextStore.customGrades || []).length;
      nextStore = addGradeToStore(nextStore, grade);
      if ((nextStore.customGrades || []).length !== beforeGrades) {
        storeChanged = true;
      }
    } else if ((nextStore.hiddenGrades || []).includes(grade)) {
      nextStore = {
        ...nextStore,
        hiddenGrades: (nextStore.hiddenGrades || []).filter((g) => g !== grade),
      };
      storeChanged = true;
    }

    const cleanGroup = topicGroup.trim();
    if (cleanGroup && !GENERIC_FALLBACK_GROUPS.has(cleanGroup)) {
      const scopeKey = getGroupScopeKey(grade, cleanSubj);
      const isBuiltInGroup = DIDACTIC_PRESETS.some(
        (p) =>
          resolvePresetSubject(p, nextStore) === cleanSubj &&
          resolvePresetGrade(p, nextStore) === grade &&
          (p.topicGroup === cleanGroup ||
            (nextStore.renamedGroupsByScope[scopeKey] || {})[p.topicGroup || ''] ===
              cleanGroup)
      );
      if (!isBuiltInGroup) {
        const beforeList = nextStore.customGroupsByScope[scopeKey] || [];
        nextStore = addCustomTopicGroup(nextStore, scopeKey, cleanGroup);
        if ((nextStore.customGroupsByScope[scopeKey] || []).length !== beforeList.length) {
          storeChanged = true;
        }
      }
      if ((nextStore.hiddenGroupsByScope[scopeKey] || []).length > 0) {
        const prevHidden = nextStore.hiddenGroupsByScope[scopeKey] || [];
        const filtered = prevHidden.filter(
          (g) => g.toLowerCase() !== cleanGroup.toLowerCase()
        );
        if (filtered.length !== prevHidden.length) {
          nextStore = {
            ...nextStore,
            hiddenGroupsByScope: {
              ...nextStore.hiddenGroupsByScope,
              [scopeKey]: filtered,
            },
          };
          storeChanged = true;
        }
      }
    }
  };

  const unblockPresetId = (pid: string) => {
    const curHidden = nextStore.hiddenPresetIds || [];
    if (curHidden.includes(pid)) {
      nextStore = {
        ...nextStore,
        hiddenPresetIds: curHidden.filter((id) => id !== pid),
      };
      storeChanged = true;
    }
    const curPerm = nextStore.permanentlyDeletedPresetIds || [];
    if (curPerm.includes(pid)) {
      nextStore = {
        ...nextStore,
        permanentlyDeletedPresetIds: curPerm.filter((id) => id !== pid),
      };
      blockedIds.delete(pid);
      storeChanged = true;
    }
  };

  // Unblock any custom quizzes already present in savedPresets if they had a stale block/hide flag
  for (const entry of Object.values(nextSaved)) {
    if (!entry) continue;
    const isBuiltIn = builtInIds.has(entry.presetId);
    if (!isBuiltIn && includePermanentlyDeletedCustom) {
      unblockPresetId(entry.presetId);
    }
    const g = normalizeGradeFromPresetOrQuiz(entry.preset, entry.quiz, defaultGrade);
    const s = resolvePresetSubject(entry.preset, nextStore, entry);
    const grp =
      entry.preset.topicGroup?.trim() ||
      entry.quiz.topic?.trim() ||
      entry.preset.label;
    ensureScopeVisibleInStore(g, s, grp);
  }

  // Merge presetEntries (from localStorage, deleted archives, and serverBackup)
  const serverEntries = Object.values(serverBackup?.savedPresets || {});
  const candidateEntries: SavedPresetEntry[] = [
    ...localStorageData.presetEntries,
    ...localStorageData.deletedPresetEntries,
    ...serverEntries,
  ];

  for (const entry of candidateEntries) {
    if (!entry || !entry.presetId || !entry.preset || !entry.quiz) continue;
    if (!Array.isArray(entry.quiz.questions)) continue;

    const isBuiltIn = builtInIds.has(entry.presetId);
    if (isBuiltIn && blockedIds.has(entry.presetId) && !includePermanentlyDeletedBuiltIns) {
      continue;
    }
    if (!isBuiltIn && blockedIds.has(entry.presetId) && !includePermanentlyDeletedCustom) {
      continue;
    }

    const sig = buildSig(
      entry.quiz.title,
      entry.quiz.grade,
      entry.quiz.questions.length,
      entry.quiz.questions[0]?.prompt
    );

    if (!nextSaved[entry.presetId]) {
      if (!isBuiltIn && (seenQuizIds.has(entry.quiz.id) || seenSigs.has(sig))) {
        continue;
      }

      const resolvedGrade = normalizeGradeFromPresetOrQuiz(
        entry.preset,
        entry.quiz,
        defaultGrade
      );
      const resolvedSubject = resolvePresetSubject(entry.preset, nextStore, entry);
      const rawGroup = entry.preset.topicGroup?.trim();
      const targetGroup =
        rawGroup && !GENERIC_FALLBACK_GROUPS.has(rawGroup)
          ? rawGroup
          : entry.quiz.topic?.trim() ||
            entry.preset.config.topic?.trim() ||
            entry.preset.label ||
            'Le mie verifiche';
      const shortGrade = formatGradeShortLabel(resolvedGrade);

      nextSaved[entry.presetId] = {
        ...entry,
        preset: {
          ...entry.preset,
          category: resolvedSubject,
          subject: shortGrade,
          topicGroup: targetGroup,
          config: {
            ...entry.preset.config,
            subject: resolvedSubject,
            grade: resolvedGrade,
          },
        },
        quiz: {
          ...entry.quiz,
          subject: resolvedSubject,
          grade: resolvedGrade,
          presetId: entry.presetId,
        },
      };
      seenQuizIds.add(entry.quiz.id);
      seenSigs.add(sig);
      savedChanged = true;
      if (isBuiltIn) {
        restoredBuiltInCount += 1;
      } else {
        restoredCustomCount += 1;
      }
      unblockPresetId(entry.presetId);
      ensureScopeVisibleInStore(resolvedGrade, resolvedSubject, targetGroup);
    }
  }

  // Merge history from current state, localStorage, and serverBackup
  const mergedHistoryMap = new Map<string, QuizDocument>();
  for (const q of [
    ...history,
    ...localStorageData.historyQuizzes,
    ...(serverBackup?.history || []),
  ]) {
    if (!q || !q.id || !Array.isArray(q.questions)) continue;
    if (!mergedHistoryMap.has(q.id)) {
      mergedHistoryMap.set(q.id, q);
    }
  }

  // Convert any history/form/legacy quizzes not yet in savedPresets into visible created presets
  for (const q of mergedHistoryMap.values()) {
    if (seenQuizIds.has(q.id)) continue;
    if (q.presetId && nextSaved[q.presetId]) continue;

    const sig = buildSig(
      q.title,
      q.grade,
      q.questions.length,
      q.questions[0]?.prompt
    );
    if (seenSigs.has(sig)) continue;

    const builtInMatch = q.presetId
      ? DIDACTIC_PRESETS.find((p) => p.id === q.presetId)
      : undefined;
    const isBuiltIn = Boolean(builtInMatch);
    const targetPresetId = builtInMatch
      ? builtInMatch.id
      : q.presetId || `custom_${q.id.replace(/[^a-z0-9_-]/gi, '')}`;

    if (isBuiltIn && blockedIds.has(targetPresetId) && !includePermanentlyDeletedBuiltIns) {
      continue;
    }
    if (!isBuiltIn && blockedIds.has(targetPresetId) && !includePermanentlyDeletedCustom) {
      continue;
    }

    const rawSubject = (
      q.subject ||
      builtInMatch?.category ||
      defaultSubject ||
      'Scienze'
    ).trim();
    const rawGrade = normalizeGradeFromPresetOrQuiz(
      builtInMatch || {
        id: targetPresetId,
        label: q.title,
        category: rawSubject,
        subject: 'Primaria',
        description: q.title,
        config: { grade: q.grade },
      },
      q,
      defaultGrade
    );
    const targetGroup =
      builtInMatch?.topicGroup ||
      (q.topic?.trim() && !GENERIC_FALLBACK_GROUPS.has(q.topic.trim())
        ? q.topic.trim()
        : q.title?.trim() || 'Le mie verifiche');
    const shortGrade = formatGradeShortLabel(rawGrade);

    const finalPreset: QuizPreset = builtInMatch
      ? {
          ...builtInMatch,
          category: rawSubject,
          subject: shortGrade,
          topicGroup: targetGroup,
          config: {
            ...builtInMatch.config,
            subject: rawSubject,
            grade: rawGrade,
            topic: q.topic.trim() || builtInMatch.config.topic,
            numQuestions: q.questions.length,
            difficulty: q.difficulty,
            uppercaseMode: Boolean(q.uppercaseMode),
          },
        }
      : {
          id: targetPresetId,
          label: q.title.trim() || q.topic.trim() || 'Verifica personalizzata',
          category: rawSubject,
          subject: shortGrade,
          topicGroup: targetGroup,
          description: q.title.trim() || 'Verifica creata',
          config: {
            subject: rawSubject,
            topic: q.topic.trim() || q.title.trim() || targetGroup,
            numQuestions: q.questions.length,
            grade: rawGrade,
            difficulty: q.difficulty,
            uppercaseMode: Boolean(q.uppercaseMode),
            customInstructions: '',
          },
        };

    nextSaved[targetPresetId] = {
      presetId: targetPresetId,
      preset: finalPreset,
      quiz: {
        ...q,
        subject: rawSubject,
        grade: rawGrade,
        presetId: targetPresetId,
      },
      savedAt: q.updatedAt || q.createdAt || new Date().toISOString(),
    };

    seenQuizIds.add(q.id);
    seenSigs.add(sig);
    savedChanged = true;
    if (isBuiltIn) {
      restoredBuiltInCount += 1;
    } else {
      restoredCustomCount += 1;
    }
    unblockPresetId(targetPresetId);
    ensureScopeVisibleInStore(rawGrade, rawSubject, targetGroup);
  }

  const nextHistory = Array.from(mergedHistoryMap.values())
    .sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(
        a.updatedAt || a.createdAt || ''
      )
    )
    .slice(0, 60);

  const historyChanged =
    nextHistory.length !== history.length ||
    nextHistory.some((q, idx) => history[idx]?.id !== q.id);

  return {
    nextSavedPresets: nextSaved,
    nextHistory,
    nextGroupsStore: nextStore,
    restoredCustomCount,
    restoredBuiltInCount,
    changed: savedChanged || storeChanged || historyChanged,
  };
}

