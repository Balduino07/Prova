import type {
  PresetSubject,
  QuestionType,
  QuizConfig,
  QuizPreset,
  QuizQuestionTypeMode,
  SavedPresetEntry,
  SchoolGrade,
} from '../types.ts';

export const ALL_QUESTION_TYPES: QuestionType[] = [
  'multiple_choice',
  'true_false',
  'open',
];

export function getActiveQuestionTypes(
  config: Pick<QuizConfig, 'questionTypeMode' | 'selectedQuestionTypes'>
): QuestionType[] {
  if (
    Array.isArray(config.selectedQuestionTypes) &&
    config.selectedQuestionTypes.length > 0
  ) {
    const valid = config.selectedQuestionTypes.filter((t): t is QuestionType =>
      ALL_QUESTION_TYPES.includes(t)
    );
    const unique = Array.from(new Set(valid));
    if (unique.length > 0) return unique;
  }
  if (config.questionTypeMode === 'multiple_choice') return ['multiple_choice'];
  if (config.questionTypeMode === 'true_false') return ['true_false'];
  if (config.questionTypeMode === 'open') return ['open'];
  return ['multiple_choice', 'true_false', 'open'];
}

export function deriveQuestionTypeMode(
  types: QuestionType[]
): QuizQuestionTypeMode {
  if (types.length === 1) return types[0];
  return 'mista';
}

export const DEFAULT_QUIZ_CONFIG: QuizConfig = {
  subject: 'Scienze',
  topic: '',
  numQuestions: 10,
  grade: 'Scuola Primaria',
  difficulty: 'Medio',
  questionTypeMode: 'mista',
  selectedQuestionTypes: ['multiple_choice', 'true_false', 'open'],
  uppercaseMode: false,
  customInstructions: '',
  scoringGrid: {
    multipleChoicePoints: 1,
    trueFalsePoints: 1,
    openQuestionPoints: 0,
  },
};

export const PRESET_SUBJECTS: PresetSubject[] = [
  'Scienze',
  'Matematica',
  'Arte e Immagine',
  'Tecnologia',
  'Musica',
];

export const PRESET_CLASS_GRADES: {
  value: SchoolGrade;
  shortLabel: string;
}[] = [
  { value: 'Scuola Primaria · Classe 1ª', shortLabel: 'Classe 1ª' },
  { value: 'Scuola Primaria · Classe 2ª', shortLabel: 'Classe 2ª' },
  { value: 'Scuola Primaria · Classe 3ª', shortLabel: 'Classe 3ª' },
  { value: 'Scuola Primaria · Classe 4ª', shortLabel: 'Classe 4ª' },
  { value: 'Scuola Primaria · Classe 5ª', shortLabel: 'Classe 5ª' },
];

export const DEFAULT_CLASS_GRADE: SchoolGrade = 'Scuola Primaria · Classe 1ª';

export const DEFAULT_GRADE_BY_SUBJECT: Record<PresetSubject, SchoolGrade> = {
  Scienze: 'Scuola Primaria · Classe 1ª',
  Matematica: 'Scuola Primaria · Classe 3ª',
  'Arte e Immagine': 'Scuola Primaria · Classe 2ª',
  Tecnologia: 'Scuola Primaria · Classe 3ª',
  Musica: 'Scuola Primaria · Classe 3ª',
};

const STANDARD_GRADE_VALUES = new Set<string>([
  'Scuola Primaria',
  ...PRESET_CLASS_GRADES.map((g) => g.value),
]);

export function presetMatchesSchoolGrade(
  preset: QuizPreset,
  grade: SchoolGrade,
  savedEntry?: SavedPresetEntry
): boolean {
  if (!STANDARD_GRADE_VALUES.has(grade)) {
    if (savedEntry) {
      return savedEntry.quiz.grade === grade;
    }
    return preset.config.grade === grade;
  }

  const gradeOrdinal = grade.match(/\d+ª/)?.[0] || null;
  if (savedEntry) {
    if (grade === 'Scuola Primaria') {
      return savedEntry.quiz.grade === 'Scuola Primaria';
    }
    return gradeOrdinal
      ? savedEntry.quiz.grade.includes(gradeOrdinal)
      : savedEntry.quiz.grade === grade;
  }

  if (grade === 'Scuola Primaria') {
    return (
      preset.config.grade === 'Scuola Primaria' &&
      !/\d+ª/.test(preset.subject)
    );
  }

  return Boolean(
    gradeOrdinal &&
      (preset.subject.includes(gradeOrdinal) ||
        (preset.config.grade || '').includes(gradeOrdinal))
  );
}

export const DIDACTIC_PRESETS: QuizPreset[] = [
  // =========================================================================
  // SCIENZE (Classe 1ª -> Classe 5ª)
  // =========================================================================
  {
    id: 'cinque-sensi',
    label: 'I 5 sensi',
    category: 'Scienze',
    subject: 'Classe 1ª',
    topicGroup: 'Il corpo umano e i 5 sensi',
    description: 'Vista, udito, olfatto, gusto e tatto con gli organi corrispondenti.',
    config: {
      topic: 'I 5 sensi',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Usa frasi brevissime e parole semplici adatte alla Classe 1ª primaria: collega ciascuno dei 5 sensi (vista, udito, olfatto, gusto, tatto) al proprio organo ed esempio quotidiano.',
    },
  },
  {
    id: 'scienze-1-parti-corpo',
    label: 'Le parti del corpo e i bisogni vitali',
    category: 'Scienze',
    subject: 'Classe 1ª',
    topicGroup: 'Il corpo umano e i 5 sensi',
    description: 'Testa, tronco, arti, igiene personale e abitudini sane.',
    config: {
      topic: 'Le parti del corpo umano e i bisogni fondamentali',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Frasi brevissime per Classe 1ª: riconoscimento delle parti principali del corpo, igiene quotidiana, riposo e alimentazione equilibrata.',
    },
  },
  {
    id: 'esseri-viventi',
    label: 'Gli esseri viventi',
    category: 'Scienze',
    subject: 'Classe 1ª',
    topicGroup: 'Esseri viventi e ciclo vitale',
    description: 'Distinzione tra esseri viventi (piante, animali) e non viventi.',
    config: {
      topic: 'Gli esseri viventi',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Linguaggio molto semplice per la Classe 1ª primaria: riconoscere esseri viventi e non viventi e i bisogni fondamentali (acqua, aria, cibo, luce).',
    },
  },
  {
    id: 'ciclo-vitale',
    label: 'Il ciclo vitale',
    category: 'Scienze',
    subject: 'Classe 1ª',
    topicGroup: 'Esseri viventi e ciclo vitale',
    description: 'Le fasi della vita: nasce, cresce, si riproduce e muore.',
    config: {
      topic: 'Il ciclo vitale',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Frasi corte e chiare per la Classe 1ª primaria: ordine delle tappe del ciclo vitale (nascita, crescita, riproduzione, morte) in piante e animali.',
    },
  },
  {
    id: 'scienze-2-parti-pianta',
    label: 'Le parti della pianta e il seme',
    category: 'Scienze',
    subject: 'Classe 2ª',
    topicGroup: 'Le piante e l’ambiente',
    description: 'Radici, fusto, foglie, fiori, frutti e germinazione.',
    config: {
      topic: 'Le parti della pianta e la nascita dal seme',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: funzione di radici, fusto, foglie, fiori e frutti e condizioni necessarie alla germinazione.',
    },
  },
  {
    id: 'scienze-2-stagioni-natura',
    label: 'Le stagioni e i cambiamenti della natura',
    category: 'Scienze',
    subject: 'Classe 2ª',
    topicGroup: 'Le piante e l’ambiente',
    description: 'Adattamenti di piante e animali al variare delle stagioni.',
    config: {
      topic: 'I cambiamenti di piante e animali nelle quattro stagioni',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: letargo, migrazione, caduta delle foglie e fioritura primaverile.',
    },
  },
  {
    id: 'scienze-2-animali-nutrizione',
    label: 'Erbivori, carnivori e onnivori',
    category: 'Scienze',
    subject: 'Classe 2ª',
    topicGroup: 'Gli animali',
    description: 'Classificazione degli animali in base all’alimentazione.',
    config: {
      topic: 'Gli animali: erbivori, carnivori e onnivori',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: esempi chiari di animali erbivori, carnivori e onnivori e differenze tra domestici e selvatici.',
    },
  },
  {
    id: 'scienze-2-stati-materia',
    label: 'Solido, liquido e gassoso',
    category: 'Scienze',
    subject: 'Classe 2ª',
    topicGroup: 'Gli stati della materia',
    description: 'Prime osservazioni sugli stati della materia e sull’acqua.',
    config: {
      topic: 'Gli stati della materia: solido, liquido e gassoso',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: riconoscere materiali solidi, liquidi e gassosi tramite esperienze quotidiane con acqua, ghiaccio e vapore.',
    },
  },
  {
    id: 'scienze-3-ciclo-acqua',
    label: 'Il ciclo dell’acqua e i passaggi di stato',
    category: 'Scienze',
    subject: 'Classe 3ª',
    topicGroup: 'Acqua, aria e suolo',
    description: 'Evaporazione, condensazione, precipitazioni e stati dell’acqua.',
    config: {
      topic: 'Il ciclo dell’acqua e i passaggi di stato',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: spiegazione ordinata di evaporazione, condensazione, precipitazioni, fusione e solidificazione.',
    },
  },
  {
    id: 'scienze-3-suolo-aria',
    label: 'Il suolo, i suoi strati e l’aria',
    category: 'Scienze',
    subject: 'Classe 3ª',
    topicGroup: 'Acqua, aria e suolo',
    description: 'Humus, argilla, sabbia, ghiaia e proprietà dell’aria.',
    config: {
      topic: 'Composizione del suolo e caratteristiche dell’aria',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: strati del terreno (lettiera, humus, argilla, roccia madre) e composizione base dell’aria.',
    },
  },
  {
    id: 'scienze-3-vertebrati-invertebrati',
    label: 'Vertebrati e invertebrati',
    category: 'Scienze',
    subject: 'Classe 3ª',
    topicGroup: 'Classificazione dei viventi',
    description: 'Le 5 classi dei vertebrati e i principali gruppi di invertebrati.',
    config: {
      topic: 'Animali vertebrati e invertebrati',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: distinzione tra mammiferi, uccelli, rettili, anfibi, pesci e principali invertebrati (insetti, molluschi).',
    },
  },
  {
    id: 'scienze-3-fotosintesi-ecosistemi',
    label: 'La fotosintesi clorofilliana',
    category: 'Scienze',
    subject: 'Classe 3ª',
    topicGroup: 'Classificazione dei viventi',
    description: 'Come le piante producono nutrimento e ossigeno grazie alla luce.',
    config: {
      topic: 'La fotosintesi clorofilliana e la respirazione delle piante',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: linfa grezza, linfa elaborata, ruolo della clorofilla, anidride carbonica e liberazione di ossigeno.',
    },
  },
  {
    id: 'scienze-4-ecosistemi-catene',
    label: 'Ecosistemi e catene alimentari',
    category: 'Scienze',
    subject: 'Classe 4ª',
    topicGroup: 'Regno animale, vegetale ed ecosistemi',
    description: 'Produttori, consumatori, decompositori ed equilibrio ambientale.',
    config: {
      topic: 'Gli ecosistemi e le catene alimentari',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: ruoli di produttori, consumatori primari/secondari e decompositori negli ecosistemi terrestri e acquatici.',
    },
  },
  {
    id: 'scienze-4-piante-riproduzione',
    label: 'Piante semplici, complesse e impollinazione',
    category: 'Scienze',
    subject: 'Classe 4ª',
    topicGroup: 'Regno animale, vegetale ed ecosistemi',
    description: 'Briofite, felci, gimnosperme, angiosperme e riproduzione del fiore.',
    config: {
      topic: 'Classificazione delle piante e riproduzione tramite il fiore',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: parti del fiore (pistillo, stami, petali), impollinazione e differenza tra piante con e senza semi.',
    },
  },
  {
    id: 'scienze-4-calore-temperatura',
    label: 'Il calore, la temperatura e i materiali',
    category: 'Scienze',
    subject: 'Classe 4ª',
    topicGroup: 'Materia, calore e fenomeni fisici',
    description: 'Conduttori e isolanti termici, dilatazione e termometro.',
    config: {
      topic: 'Calore, temperatura, conduttori e isolanti termici',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: differenza tra calore e temperatura, materiali conduttori e isolanti, propagazione del calore.',
    },
  },
  {
    id: 'scienze-4-aria-pressione',
    label: 'L’atmosfera, la pressione e la respirazione',
    category: 'Scienze',
    subject: 'Classe 4ª',
    topicGroup: 'Materia, calore e fenomeni fisici',
    description: 'Strati dell’atmosfera, vento, pressione atmosferica e gas.',
    config: {
      topic: 'I gas dell’aria, la pressione atmosferica e i venti',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: azoto, ossigeno, anidride carbonica, dimostrazione che l’aria occupa spazio e ha un peso.',
    },
  },
  {
    id: 'energia-forza',
    label: 'Energia e Forza',
    category: 'Scienze',
    subject: 'Classe 5ª',
    topicGroup: 'Energia e forze',
    description: 'Forme e fonti di energia rinnovabili/non rinnovabili, forze e leve.',
    config: {
      topic: 'Energia e Forza',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: includi le diverse forme di energia (termica, elettrica, luminosa, cinetica), fonti rinnovabili e non rinnovabili, forza di gravità, attrito e leve semplici.',
    },
  },
  {
    id: 'scienze-5-corpo-umano',
    label: 'Gli apparati del corpo umano',
    category: 'Scienze',
    subject: 'Classe 5ª',
    topicGroup: 'Il corpo umano',
    description: 'Apparato digerente, respiratorio, circolatorio e sistema nervoso.',
    config: {
      topic: 'I principali apparati del corpo umano e la cellula',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: struttura di base della cellula e funzionamento coordinato di apparato digerente, respiratorio e circolatorio.',
    },
  },
  {
    id: 'sistema-solare',
    label: 'Il Sistema Solare',
    category: 'Scienze',
    subject: 'Classe 5ª',
    topicGroup: 'Terra, Universo e Sistema Solare',
    description: 'Sole, pianeti rocciosi e gassosi, satelliti e orbite.',
    config: {
      topic: 'Il Sistema Solare',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: includi domande sull’ordine dei pianeti dal Sole, distinzione tra pianeti rocciosi e gassosi, satelliti naturali e corpi celesti.',
    },
  },
  {
    id: 'la-terra',
    label: 'La Terra',
    category: 'Scienze',
    subject: 'Classe 5ª',
    topicGroup: 'Terra, Universo e Sistema Solare',
    description: 'Struttura interna, atmosfera, moti di rotazione e rivoluzione.',
    config: {
      topic: 'La Terra: struttura, moti e caratteristiche',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: crosta, mantello e nucleo; atmosfera e idrosfera; moto di rotazione (giorno/notte) e moto di rivoluzione (stagioni).',
    },
  },

  // =========================================================================
  // MATEMATICA (Classe 1ª -> Classe 5ª)
  // =========================================================================
  {
    id: 'mat-1-numeri-20',
    label: 'I numeri fino a 20: ordine e confronto',
    category: 'Matematica',
    subject: 'Classe 1ª',
    topicGroup: 'Numeri da 0 a 20 e prime operazioni',
    description: 'Precedente, successivo, maggiore, minore, decine e unità.',
    config: {
      topic: 'I numeri da 0 a 20: confronto, ordine crescente e decrescente',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Quesiti brevi per Classe 1ª: numero precedente e successivo, simboli >, <, = e scomposizione in decina e unità entro il 20.',
    },
  },
  {
    id: 'mat-1-addizioni-sottrazioni',
    label: 'Addizioni e sottrazioni entro il 20',
    category: 'Matematica',
    subject: 'Classe 1ª',
    topicGroup: 'Numeri da 0 a 20 e prime operazioni',
    description: 'Calcoli rapidi sulla linea dei numeri e amici del 10.',
    config: {
      topic: 'Addizioni, sottrazioni e amici del 10 entro il 20',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: piccoli calcoli mentali entro il 20, coppie amiche del 10 e micro-problemi illustrati con parole semplici.',
    },
  },
  {
    id: 'mat-1-forme-spazio',
    label: 'Le forme geometriche e gli indicatori spaziali',
    category: 'Matematica',
    subject: 'Classe 1ª',
    topicGroup: 'Spazio, forme e misure',
    description: 'Cerchio, quadrato, rettangolo, triangolo e concetti topologici.',
    config: {
      topic: 'Figure geometriche di base e relazioni spaziali',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: riconoscere quadrato, rettangolo, triangolo, cerchio e indicatori sopra/sotto, dentro/fuori, destra/sinistra.',
    },
  },
  {
    id: 'mat-1-classificazioni-misure',
    label: 'Classificazioni, ritmi e prime misure',
    category: 'Matematica',
    subject: 'Classe 1ª',
    topicGroup: 'Spazio, forme e misure',
    description: 'Confronto più lungo/più corto, più pesante/più leggero, sequenze.',
    config: {
      topic: 'Confronti di grandezza, insiemi e sequenze logiche',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: ordinare oggetti per lunghezza o peso e completare sequenze logiche semplici.',
    },
  },
  {
    id: 'mat-2-numeri-100',
    label: 'Decine, unità e numeri fino a 100',
    category: 'Matematica',
    subject: 'Classe 2ª',
    topicGroup: 'Numeri fino a 100 e tabelline',
    description: 'Valore posizionale delle cifre, pari/dispari e ordinamenti.',
    config: {
      topic: 'I numeri fino a 100: valore posizionale, pari e dispari',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: scomposizione in decine e unità, numeri pari e dispari, addizioni e sottrazioni in colonna senza e con cambio.',
    },
  },
  {
    id: 'mat-2-tabelline',
    label: 'Le tabelline e la moltiplicazione',
    category: 'Matematica',
    subject: 'Classe 2ª',
    topicGroup: 'Numeri fino a 100 e tabelline',
    description: 'Moltiplicazione come addizione ripetuta, doppio, triplo e tabelline.',
    config: {
      topic: 'La moltiplicazione e le tabelline da 1 a 10',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: collegamento tra schieramenti, addizione ripetuta e tabelline con semplici problemi quotidiani.',
    },
  },
  {
    id: 'mat-2-divisione-problemi',
    label: 'La divisione come ripartizione e contenenza',
    category: 'Matematica',
    subject: 'Classe 2ª',
    topicGroup: 'Divisione e problemi',
    description: 'Dividere in parti uguali, metà, terzo e operazione inversa.',
    config: {
      topic: 'Avvio alla divisione e problemi con le quattro operazioni',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: divisioni esatte con il resto zero, calcolo della metà e riconoscimento dell’operazione adatta nel problema.',
    },
  },
  {
    id: 'mat-2-poligoni-simmetria',
    label: 'Linee, poligoni e simmetria',
    category: 'Matematica',
    subject: 'Classe 2ª',
    topicGroup: 'Geometria e simmetria',
    description: 'Lati, vertici, figure piane e solidi principali.',
    config: {
      topic: 'Linee, poligoni, lati, vertici e asse di simmetria',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: distinzione tra linee rette, spezzate e curve, conteggio di lati e vertici nei poligoni e concetto di simmetria.',
    },
  },
  {
    id: 'proprieta-addizione',
    label: "Le proprietà dell'addizione",
    category: 'Matematica',
    subject: 'Classe 3ª/4ª',
    topicGroup: 'Calcolo e proprietà delle operazioni',
    description: 'Commutativa, associativa, dissociativa ed elemento neutro zero.',
    config: {
      topic: "Le proprietà dell'addizione",
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Inserisci piccoli calcoli mentali con numeri amici della decina ed esempi numerici chiari sulle proprietà commutativa, associativa e dissociativa.',
    },
  },
  {
    id: 'mat-3-moltiplicazioni-divisioni',
    label: 'Moltiplicazioni e divisioni con le proprietà',
    category: 'Matematica',
    subject: 'Classe 3ª',
    topicGroup: 'Calcolo e proprietà delle operazioni',
    description: 'Moltiplicazioni per 10, 100, 1000, proprietà invariantiva e divisore a una cifra.',
    config: {
      topic: 'Moltiplicazioni per 10, 100, 1000 e divisioni a una cifra',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: moltiplicazioni e divisioni per 10/100/1000, termini delle operazioni e verifica della divisione con il resto.',
    },
  },
  {
    id: 'mat-3-misure-equivalenze',
    label: 'Misure di lunghezza, massa e capacità',
    category: 'Matematica',
    subject: 'Classe 3ª',
    topicGroup: 'Misure',
    description: 'Metro, chilogrammo, litro e prime equivalenze con multipli e sottomultipli.',
    config: {
      topic: 'Unità di misura di lunghezza, massa e capacità',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: scelta dell’unità di misura corretta (m, cm, km, kg, g, l, ml) e semplici equivalenze.',
    },
  },
  {
    id: 'mat-3-angoli-frazioni',
    label: 'Rette, angoli e prime frazioni',
    category: 'Matematica',
    subject: 'Classe 3ª',
    topicGroup: 'Geometria e prime frazioni',
    description: 'Rette parallele/perpendicolari, angolo retto/acuto/ottuso e unità frazionarie.',
    config: {
      topic: 'Rette, angoli e avvio alle frazioni',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: riconoscere angolo retto, acuto, ottuso, piatto e frazionare un intero in parti uguali.',
    },
  },
  {
    id: 'frazioni-decimali',
    label: 'Le frazioni e i numeri decimali',
    category: 'Matematica',
    subject: 'Classe 4ª',
    topicGroup: 'Frazioni e numeri decimali',
    description: 'Numeratore, denominatore, frazioni decimali e confronti.',
    config: {
      topic: 'Le frazioni e i numeri decimali',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Chiedi di riconoscere numeratore, denominatore, frazioni equivalenti semplici e corrispondenza con i decimi.',
    },
  },
  {
    id: 'mat-4-euro-compravendita',
    label: 'Euro, peso lordo/netto/tara e compravendita',
    category: 'Matematica',
    subject: 'Classe 4ª',
    topicGroup: 'Geometria piana e problemi',
    description: 'Spesa, guadagno, ricavo, tara e problemi con numeri decimali.',
    config: {
      topic: 'Problemi su compravendita, peso lordo, peso netto e tara',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: formule e problemi pratici su spesa, ricavo, guadagno, peso lordo, netto e tara.',
    },
  },
  {
    id: 'mat-4-perimetri-poligoni',
    label: 'Triangoli, quadrilateri e perimetro',
    category: 'Matematica',
    subject: 'Classe 4ª',
    topicGroup: 'Geometria piana e problemi',
    description: 'Classificazione dei triangoli e calcolo del perimetro dei poligoni.',
    config: {
      topic: 'Triangoli, quadrilateri e calcolo del perimetro',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: triangoli equilatero, isoscele e scaleno; proprietà di quadrato, rettangolo, rombo, trapezio e formule del perimetro.',
    },
  },
  {
    id: 'mat-5-percentuali-sconti',
    label: 'Percentuali, sconti e frazioni',
    category: 'Matematica',
    subject: 'Classe 5ª',
    topicGroup: 'Percentuali, potenze e numeri',
    description: 'Calcolo della percentuale, sconto, interesse e passaggio frazione-percentuale.',
    config: {
      topic: 'Le percentuali, lo sconto e la frazione di un numero',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: trasformazione di frazioni decimali in percentuali e problemi concreti su sconti e aumenti.',
    },
  },
  {
    id: 'mat-5-potenze-multipli',
    label: 'Multipli, divisori, numeri primi e potenze',
    category: 'Matematica',
    subject: 'Classe 5ª',
    topicGroup: 'Percentuali, potenze e numeri',
    description: 'Criteri di divisibilità, numeri primi/composti, potenze e numeri relativi.',
    config: {
      topic: 'Multipli, divisori, criteri di divisibilità e potenze',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Difficile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: criteri di divisibilità per 2, 3, 5, 10, base ed esponente nelle potenze e lettura dei numeri relativi.',
    },
  },
  {
    id: 'mat-5-aree-poligoni',
    label: 'L’area dei poligoni e le figure composte',
    category: 'Matematica',
    subject: 'Classe 5ª',
    topicGroup: 'Aree, cerchio e solidi',
    description: 'Formule dirette e inverse di triangoli, quadrilateri e poligoni regolari.',
    config: {
      topic: 'Calcolo dell’area di quadrato, rettangolo, triangolo, rombo e trapezio',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: confronto tra perimetro e area, unità quadrate e applicazione delle formule di area.',
    },
  },
  {
    id: 'mat-5-cerchio-solidi',
    label: 'Circonferenza, cerchio e solidi geometrici',
    category: 'Matematica',
    subject: 'Classe 5ª',
    topicGroup: 'Aree, cerchio e solidi',
    description: 'Raggio, diametro, pi greco, poliedri e solidi di rotazione.',
    config: {
      topic: 'Il cerchio, la circonferenza e i principali solidi geometrici',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: elementi del cerchio (centro, raggio, diametro, corda), lunghezza della circonferenza e caratteristiche di cubo, prisma e cilindro.',
    },
  },

  // =========================================================================
  // ARTE E IMMAGINE (Classe 1ª -> Classe 5ª)
  // =========================================================================
  {
    id: 'arte-1-colori-primari',
    label: 'I colori primari e il mondo intorno a noi',
    category: 'Arte e Immagine',
    subject: 'Classe 1ª',
    topicGroup: 'Colori, linee e segni',
    description: 'Rosso magenta, giallo e blu ciano nelle osservazioni quotidiane.',
    config: {
      topic: 'I tre colori primari e i primi segni grafici',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: frasi semplicissime per riconoscere i colori primari e le linee aperte/chiuse nel disegno.',
    },
  },
  {
    id: 'arte-1-linee-forme',
    label: 'Linee curve, spezzate e forme semplici',
    category: 'Arte e Immagine',
    subject: 'Classe 1ª',
    topicGroup: 'Colori, linee e segni',
    description: 'Il punto, la linea e i contorni delle figure.',
    config: {
      topic: 'Il punto, le linee e i contorni nel disegno',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: riconoscere linee dritte, curve, ondulate e spezzate e associarle a oggetti reali.',
    },
  },
  {
    id: 'arte-1-ritratto-stagioni',
    label: 'Il ritratto e le espressioni del viso',
    category: 'Arte e Immagine',
    subject: 'Classe 1ª',
    topicGroup: 'Osservare e rappresentare',
    description: 'Emozioni nel volto e rappresentazione di sé e della natura.',
    config: {
      topic: 'Rappresentare le emozioni e il ritratto',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: come occhi, bocca e colori aiutano a esprimere gioia, sorpresa, tristezza o calma in un disegno.',
    },
  },
  {
    id: 'arte-1-tecniche-base',
    label: 'Pastelli, tempere e collage',
    category: 'Arte e Immagine',
    subject: 'Classe 1ª',
    topicGroup: 'Osservare e rappresentare',
    description: 'Strumenti artistici, materiali da ritaglio e colori delle stagioni.',
    config: {
      topic: 'Strumenti del disegno: pastelli, pennarelli, tempere e collage',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: distinguere strumenti asciutti e umidi e associare i colori principali alle stagioni.',
    },
  },
  {
    id: 'colori-primari-secondari',
    label: 'I colori primari, secondari e caldi/freddi',
    category: 'Arte e Immagine',
    subject: 'Classe 2ª/3ª',
    topicGroup: 'Colore e linguaggio visivo',
    description: 'Mescolanze cromatiche, colori complementari ed espressività.',
    config: {
      topic: 'I colori primari, secondari e caldi/freddi',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Chiedi quali sono i tre colori primari, come si ottengono verde, arancione e viola e la differenza tra colori caldi e freddi.',
    },
  },
  {
    id: 'arte-2-luce-sfumature',
    label: 'Sfumature, chiaro e scuro nei colori',
    category: 'Arte e Immagine',
    subject: 'Classe 2ª',
    topicGroup: 'Colore e linguaggio visivo',
    description: 'Uso del bianco e del nero per schiarire e scurire le tinte.',
    config: {
      topic: 'Tinte chiare, scure e mescolanze cromatiche',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: come creare azzurro, rosa o toni più scuri e come trasmettere sensazioni di caldo e freddo.',
    },
  },
  {
    id: 'arte-2-texture-frottage',
    label: 'Texture, frottage e collage creativo',
    category: 'Arte e Immagine',
    subject: 'Classe 2ª',
    topicGroup: 'Composizione e tecniche artistiche',
    description: 'Superfici lisce/ruvide, impronte e composizione con carte diverse.',
    config: {
      topic: 'Le superfici, il frottage e il collage artistico',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: cosa sono le texture tattili/visive, come funziona la tecnica del frottage e come si progetta un collage.',
    },
  },
  {
    id: 'arte-2-ritmi-decorazioni',
    label: 'Simmetrie e motivi decorativi',
    category: 'Arte e Immagine',
    subject: 'Classe 2ª',
    topicGroup: 'Composizione e tecniche artistiche',
    description: 'Ripetizione ritmica di forme, cornici e mosaici semplici.',
    config: {
      topic: 'Simmetria e ritmo decorativo nelle immagini',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: completamento simmetrico di figure e creazione di greche e motivi decorativi ordinati.',
    },
  },
  {
    id: 'arte-3-complementari',
    label: 'Il cerchio di Itten e i colori complementari',
    category: 'Arte e Immagine',
    subject: 'Classe 3ª',
    topicGroup: 'Colore e linguaggio visivo',
    description: 'Coppie di colori complementari e contrasto cromatico.',
    config: {
      topic: 'Il cerchio cromatico e le coppie di colori complementari',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: abbinamenti complementari (rosso-verde, giallo-viola, blu-arancione) ed effetto visivo del contrasto.',
    },
  },
  {
    id: 'arte-3-piani-spazio',
    label: 'Primo piano, secondo piano e sfondo',
    category: 'Arte e Immagine',
    subject: 'Classe 3ª',
    topicGroup: 'Spazio e piani nell’immagine',
    description: 'Sovrapposizione, dimensioni e organizzazione dello spazio nel paesaggio.',
    config: {
      topic: 'I piani di profondità nell’immagine: primo piano e sfondo',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: come la grandezza degli oggetti e la sovrapposizione creano il senso di profondità in un dipinto.',
    },
  },
  {
    id: 'arte-3-preistoria',
    label: 'L’arte preistorica e le pitture rupestri',
    category: 'Arte e Immagine',
    subject: 'Classe 3ª',
    topicGroup: 'Storia dell’arte: la Preistoria',
    description: 'Graffiti sulle rocce, pigmenti naturali e grotte preistoriche.',
    config: {
      topic: 'Le pitture rupestri e i pigmenti naturali nella Preistoria',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: soggetti raffigurati nelle caverne (animali, scene di caccia, impronte) e terre naturali usate per dipingere.',
    },
  },
  {
    id: 'linee-forme-arte',
    label: 'Linee, forme, simmetria e spazio nell’arte',
    category: 'Arte e Immagine',
    subject: 'Classe 4ª/5ª',
    topicGroup: 'Linee, forme e prospettiva',
    description: 'Linguaggio visivo, primo piano e sfondo, composizioni geometriche.',
    config: {
      topic: 'Il linguaggio visivo: linee, forme, simmetria e piani',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Includi quesiti su simmetria assiale, contrasto luce/ombra, primo piano e sfondo nei dipinti.',
    },
  },
  {
    id: 'arte-4-luce-ombra',
    label: 'Volume, luce, ombra e chiaroscuro',
    category: 'Arte e Immagine',
    subject: 'Classe 4ª',
    topicGroup: 'Linee, forme e prospettiva',
    description: 'Ombra propria, ombra portata e resa tridimensionale degli oggetti.',
    config: {
      topic: 'Luce, ombra propria, ombra portata e chiaroscuro',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: come la direzione della luce determina zone illuminate, ombra propria e ombra portata.',
    },
  },
  {
    id: 'arte-4-egitto-grecia',
    label: 'L’arte nell’antico Egitto e nella Grecia classica',
    category: 'Arte e Immagine',
    subject: 'Classe 4ª',
    topicGroup: 'Storia dell’arte e lettura dell’opera',
    description: 'Piramidi, pittura egizia, templi greci, capitelli e vasi.',
    config: {
      topic: 'Architettura, scultura e pittura nell’antico Egitto e in Grecia',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: regole della rappresentazione egizia, ordini dei templi greci (dorico, ionico, corinzio) e ceramica greca.',
    },
  },
  {
    id: 'arte-4-lettura-opera',
    label: 'Come si legge un’opera d’arte',
    category: 'Arte e Immagine',
    subject: 'Classe 4ª',
    topicGroup: 'Storia dell’arte e lettura dell’opera',
    description: 'Autore, soggetto, tecnica, composizione e messaggio espressivo.',
    config: {
      topic: 'Analisi di un dipinto: soggetto, tecnica, colori e inquadratura',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: guidare lo studente a osservare tecnica, linee di forza, atmosfera cromatica e genere (paesaggio, natura morta, ritratto).',
    },
  },
  {
    id: 'arte-5-prospettiva',
    label: 'La prospettiva lineare e il punto di fuga',
    category: 'Arte e Immagine',
    subject: 'Classe 5ª',
    topicGroup: 'Linee, forme e prospettiva',
    description: 'Linea dell’orizzonte, punto di fuga e profondità architettonica.',
    config: {
      topic: 'La prospettiva centrale, la linea dell’orizzonte e il punto di fuga',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: elementi della prospettiva centrale (linea dell’orizzonte, punto di fuga, linee convergenti) e invenzione nel Rinascimento.',
    },
  },
  {
    id: 'arte-5-rinascimento',
    label: 'Dal Romanico al Rinascimento: i grandi maestri',
    category: 'Arte e Immagine',
    subject: 'Classe 5ª',
    topicGroup: 'Arte italiana, moderna e tutela',
    description: 'Giotto, Brunelleschi, Leonardo da Vinci, Michelangelo e patrimonio UNESCO.',
    config: {
      topic: 'Il Rinascimento italiano e la tutela del patrimonio artistico',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: opere e innovazioni di Giotto, Leonardo, Michelangelo e importanza della tutela dei beni culturali.',
    },
  },
  {
    id: 'arte-5-arte-moderna',
    label: 'Impressionismo, astrattismo e messaggio visivo',
    category: 'Arte e Immagine',
    subject: 'Classe 5ª',
    topicGroup: 'Arte italiana, moderna e tutela',
    description: 'Pittura en plein air, arte astratta, fumetto e fotografia.',
    config: {
      topic: 'Dall’Impressionismo all’arte contemporanea e al fumetto',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: caratteristiche di Impressionismo, Cubismo/Astrattismo e codici visivi di fotografia e fumetto.',
    },
  },

  // =========================================================================
  // TECNOLOGIA (Classe 1ª -> Classe 5ª)
  // =========================================================================
  {
    id: 'tec-1-oggetti-uso',
    label: 'Oggetti scolastici e loro funzioni',
    category: 'Tecnologia',
    subject: 'Classe 1ª',
    topicGroup: 'Oggetti e materiali intorno a noi',
    description: 'A cosa servono gli strumenti della classe e da cosa sono fatti.',
    config: {
      topic: 'Gli oggetti di uso quotidiano: forma, materiale e funzione',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: collegare oggetti comuni (forbici, gomma, righello, matita, zaino) alla loro funzione e al materiale principale.',
    },
  },
  {
    id: 'tec-1-materiali-base',
    label: 'Carta, legno, plastica e stoffa',
    category: 'Tecnologia',
    subject: 'Classe 1ª',
    topicGroup: 'Oggetti e materiali intorno a noi',
    description: 'Riconoscere i materiali più comuni al tatto e alla vista.',
    config: {
      topic: 'Riconoscere i materiali naturali e artificiali più comuni',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Frasi brevissime per Classe 1ª: distinguere legno, carta, plastica, vetro e metallo attraverso esempi di casa e scuola.',
    },
  },
  {
    id: 'tec-1-sequenze-azioni',
    label: 'Azioni in sequenza: prima, dopo, infine',
    category: 'Tecnologia',
    subject: 'Classe 1ª',
    topicGroup: 'Sequenze logiche e primi strumenti digitali',
    description: 'Ordinare i passaggi per svolgere un’attività quotidiana o un lavoretto.',
    config: {
      topic: 'Ordinare istruzioni e procedure in sequenza logica',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: piccoli esercizi di ordinamento sequenziale (preparare lo zaino, lavare le mani, piantare un seme).',
    },
  },
  {
    id: 'tec-1-computer-tablet',
    label: 'Scoprire il computer, il mouse e il tablet',
    category: 'Tecnologia',
    subject: 'Classe 1ª',
    topicGroup: 'Sequenze logiche e primi strumenti digitali',
    description: 'Schermo, tastiera, mouse e uso responsabile dei dispositivi.',
    config: {
      topic: 'Le parti principali del computer e del tablet',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: riconoscere monitor, tastiera, mouse, altoparlanti e regole di postura e attenzione davanti allo schermo.',
    },
  },
  {
    id: 'tec-2-materiali-proprieta',
    label: 'Proprietà dei materiali: duro, morbido, trasparente',
    category: 'Tecnologia',
    subject: 'Classe 2ª',
    topicGroup: 'Materiali e strumenti di misura',
    description: 'Osservare trasparenza, flessibilità, impermeabilità e resistenza.',
    config: {
      topic: 'Proprietà sensoriali e pratiche dei materiali',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: perché la finestra è di vetro, l’ombrello è impermeabile e la gomma è elastica.',
    },
  },
  {
    id: 'tec-2-strumenti-lavoro',
    label: 'Strumenti di misura e piccoli attrezzi',
    category: 'Tecnologia',
    subject: 'Classe 2ª',
    topicGroup: 'Materiali e strumenti di misura',
    description: 'Righello, metro, bilancia, orologio e sicurezza nell’uso.',
    config: {
      topic: 'Strumenti di misura e attrezzi per costruire',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: associare ciascuno strumento (metro, bilancia, termometro, orologio) a ciò che misura.',
    },
  },
  {
    id: 'tec-2-differenziata',
    label: 'La raccolta differenziata a scuola e a casa',
    category: 'Tecnologia',
    subject: 'Classe 2ª',
    topicGroup: 'Raccolta differenziata',
    description: 'Separare correttamente carta, plastica, vetro, organico e indifferenziato.',
    config: {
      topic: 'La raccolta differenziata e il rispetto dell’ambiente',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: dove buttare bottiglie di plastica, giornali, vasetti di vetro e bucce di frutta.',
    },
  },
  {
    id: 'tec-2-percorsi-codici',
    label: 'Percorsi su griglia e primi codici',
    category: 'Tecnologia',
    subject: 'Classe 2ª',
    topicGroup: 'Coding e percorsi',
    description: 'Frecce direzionali (avanti, gira a destra/sinistra) e istruzioni precise.',
    config: {
      topic: 'Avvio al coding: percorsi su reticolo e frecce di comando',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: leggere sequenze di spostamenti (avanti, destra, sinistra) su una griglia per raggiungere un obiettivo.',
    },
  },
  {
    id: 'materiali-riciclo',
    label: 'I materiali: legno, carta, vetro e plastica',
    category: 'Tecnologia',
    subject: 'Classe 3ª/4ª',
    topicGroup: 'Materiali, proprietà e riciclo',
    description: 'Origine naturale o artificiale, proprietà dei materiali e riciclo.',
    config: {
      topic: 'I materiali e il riciclo: legno, carta, vetro, metalli e plastica',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Focus sulla distinzione tra materiali naturali e artificiali, proprietà (fragilità, trasparenza, conducibilità) e raccolta differenziata.',
    },
  },
  {
    id: 'tec-3-riuso-carta',
    label: 'Come nasce la carta e il ciclo del riciclo',
    category: 'Tecnologia',
    subject: 'Classe 3ª',
    topicGroup: 'Materiali, proprietà e riciclo',
    description: 'Dalla cellulosa del legno alla carta riciclata, risparmio delle risorse.',
    config: {
      topic: 'Produzione della carta, ciclo del riciclo e riduzione degli sprechi',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: materie prime della carta, regola delle 3 R (Riduci, Riusa, Ricicla) e vantaggi ambientali.',
    },
  },
  {
    id: 'tec-3-coding-unplugged',
    label: 'Coding unplugged e istruzioni condizionali',
    category: 'Tecnologia',
    subject: 'Classe 3ª',
    topicGroup: 'Progettazione e coding',
    description: 'Algoritmi quotidiani, cicli ripeti e correzione degli errori (debug).',
    config: {
      topic: 'Pensiero computazionale: sequenze, ripetizioni e debug',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: significato di algoritmo, istruzione di ripetizione e individuazione di un errore in un percorso.',
    },
  },
  {
    id: 'tec-3-costruire-cartone',
    label: 'Progettare oggetti con carta, cartone e leve',
    category: 'Tecnologia',
    subject: 'Classe 3ª',
    topicGroup: 'Progettazione e coding',
    description: 'Fasi della progettazione, piegatura, incastri e macchine semplici.',
    config: {
      topic: 'Fasi di progettazione di un manufatto e strumenti semplici',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: ideazione, schizzo, scelta dei materiali, costruzione, collaudo e sicurezza con forbici e colla.',
    },
  },
  {
    id: 'tec-4-sostenibilita',
    label: 'Filiere produttive ed economia circolare',
    category: 'Tecnologia',
    subject: 'Classe 4ª',
    topicGroup: 'Materiali, proprietà e riciclo',
    description: 'Dalla materia prima al prodotto finito, riuso creativo e sostenibilità.',
    config: {
      topic: 'Filiere produttive, impronta ecologica ed economia circolare',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: passaggi da materia prima a semilavorato e prodotto finito, imballaggi sostenibili e riuso.',
    },
  },
  {
    id: 'informatica-sicurezza',
    label: 'Computer, algoritmi e sicurezza digitale',
    category: 'Tecnologia',
    subject: 'Classe 4ª/5ª',
    topicGroup: 'Informatica, algoritmi e cittadinanza digitale',
    description: 'Hardware e software, pensiero computazionale e uso sicuro della rete.',
    config: {
      topic: 'Strumenti digitali, pensiero computazionale e sicurezza in rete',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Includi domande semplici su hardware vs software, istruzioni in sequenza (algoritmi) e regole base di cittadinanza digitale.',
    },
  },
  {
    id: 'tec-4-hardware-software',
    label: 'Hardware, software, input e output',
    category: 'Tecnologia',
    subject: 'Classe 4ª',
    topicGroup: 'Informatica, algoritmi e cittadinanza digitale',
    description: 'Periferiche di ingresso e uscita, sistema operativo e file.',
    config: {
      topic: 'Architettura di base del computer: hardware, software e periferiche',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: distinguere periferiche di input (tastiera, microfono, scanner) e output (monitor, stampante, casse) e tipi di file.',
    },
  },
  {
    id: 'tec-5-privacy-internet',
    label: 'Navigazione sicura, password e fake news',
    category: 'Tecnologia',
    subject: 'Classe 5ª',
    topicGroup: 'Informatica, algoritmi e cittadinanza digitale',
    description: 'Protezione dei dati personali, verifica delle fonti e netiquette.',
    config: {
      topic: 'Sicurezza online, privacy, password robuste e verifica delle fonti',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: regole per password sicure, tutela dei dati personali, netiquette e riconoscimento di notizie false.',
    },
  },
  {
    id: 'tec-5-energia-centrali',
    label: 'Fonti di energia e centrali elettriche',
    category: 'Tecnologia',
    subject: 'Classe 5ª',
    topicGroup: 'Energia, impianti e disegno tecnico',
    description: 'Solare, eolica, idroelettrica, termoelettrica e circuito elettrico.',
    config: {
      topic: 'Centrali elettriche, energie rinnovabili e circuito elettrico semplice',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: funzionamento di centrale idroelettrica, fotovoltaica ed eolica, più gli elementi di un circuito elettrico (pila, fili, interruttore, lampadina).',
    },
  },
  {
    id: 'tec-5-disegno-tecnico',
    label: 'Disegno geometrico, scale e progettazione',
    category: 'Tecnologia',
    subject: 'Classe 5ª',
    topicGroup: 'Energia, impianti e disegno tecnico',
    description: 'Uso di squadre e compasso, riduzione/ingrandimento in scala.',
    config: {
      topic: 'Strumenti del disegno tecnico e riduzione in scala',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: lettura di una pianta in scala (es. 1:100), uso di squadra e compasso, norme di precisione.',
    },
  },

  // =========================================================================
  // MUSICA (Classe 1ª -> Classe 5ª)
  // =========================================================================
  {
    id: 'mus-1-suoni-rumori',
    label: 'Suoni naturali, artificiali e rumori',
    category: 'Musica',
    subject: 'Classe 1ª',
    topicGroup: 'Suoni e rumori dell’ambiente',
    description: 'Ascolto dell’ambiente sonoro di casa, scuola e natura.',
    config: {
      topic: 'Distinguere suoni naturali, artificiali e rumori',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: frasi semplicissime per riconoscere suoni della natura (pioggia, uccelli), della città e degli strumenti.',
    },
  },
  {
    id: 'mus-1-forte-piano',
    label: 'Silenzio, suono forte e suono piano',
    category: 'Musica',
    subject: 'Classe 1ª',
    topicGroup: 'Suoni e rumori dell’ambiente',
    description: 'L’intensità sonora e l’importanza del silenzio per ascoltare.',
    config: {
      topic: 'Il silenzio e l’intensità del suono: forte e piano',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: differenza tra suono forte, suono piano e pausa di silenzio con esempi vicini ai bambini.',
    },
  },
  {
    id: 'mus-1-voce-corpo',
    label: 'La voce che canta e la body percussion',
    category: 'Musica',
    subject: 'Classe 1ª',
    topicGroup: 'Ritmo, voce e corpo',
    description: 'Produrre ritmi con mani, piedi e voce.',
    config: {
      topic: 'La voce e le percussioni corporee (mani, piedi, schiocco)',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: come il corpo e la voce diventano strumenti musicali naturali seguendo un ritmo regolare.',
    },
  },
  {
    id: 'mus-1-lunghi-corti',
    label: 'Suoni lunghi e suoni corti',
    category: 'Musica',
    subject: 'Classe 1ª',
    topicGroup: 'Ritmo, voce e corpo',
    description: 'Prime esperienze sulla durata dei suoni nel tempo.',
    config: {
      topic: 'La durata dei suoni: suoni lunghi e suoni brevi',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 1ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 1ª primaria: distinguere un suono prolungato da un suono breve e associarlo a semplici segni grafici.',
    },
  },
  {
    id: 'mus-2-parametri-suono',
    label: 'Altezza, intensità, durata e timbro',
    category: 'Musica',
    subject: 'Classe 2ª',
    topicGroup: 'Le qualità del suono',
    description: 'I quattro parametri fondamentali che descrivono ogni suono.',
    config: {
      topic: 'Le caratteristiche del suono: altezza, intensità, durata e timbro',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: associare altezza (acuto/grave), intensità (forte/piano), durata (lungo/corto) e timbro (voce/strumento).',
    },
  },
  {
    id: 'mus-2-acuto-grave',
    label: 'Suoni acuti e suoni gravi',
    category: 'Musica',
    subject: 'Classe 2ª',
    topicGroup: 'Le qualità del suono',
    description: 'Riconoscere l’altezza dei suoni ascendenti e discendenti.',
    config: {
      topic: 'L’altezza musicale: suoni acuti, gravi e scale ascendenti',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: esempi quotidiani e musicali di suoni acuti (uccellino, flauto) e gravi (tuono, contrabbasso).',
    },
  },
  {
    id: 'mus-2-piccole-percussioni',
    label: 'Lo strumentario Orff e le piccole percussioni',
    category: 'Musica',
    subject: 'Classe 2ª',
    topicGroup: 'Strumenti ritmici e melodici',
    description: 'Legnetti, triangolo, tamburello, maracas e metallofono.',
    config: {
      topic: 'Le piccole percussioni a scuola: legno, metallo e pelle',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: classificare triangolo, legnetti, maracas, tamburello e xilofono in base al materiale e al suono.',
    },
  },
  {
    id: 'mus-2-filastrocca-ritmo',
    label: 'Accompagnare una filastrocca a tempo',
    category: 'Musica',
    subject: 'Classe 2ª',
    topicGroup: 'Strumenti ritmici e melodici',
    description: 'Pulsazione regolare, accento forte e gioco ritmico.',
    config: {
      topic: 'La pulsazione musicale e l’accompagnamento ritmico',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 2ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 2ª primaria: cos’è la pulsazione regolare (come il battito del cuore) e come tenere il tempo in gruppo.',
    },
  },
  {
    id: 'pentagramma-note-ritmo',
    label: 'Il pentagramma, le note e i valori musicali',
    category: 'Musica',
    subject: 'Classe 3ª/4ª',
    topicGroup: 'Notazione, pentagramma e ritmo',
    description: 'Chiave di violino, nomi delle note, durata e pause principali.',
    config: {
      topic: 'Il pentagramma, le sette note e il ritmo musicale',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Verifica la conoscenza delle cinque righe e quattro spazi del pentagramma, della chiave di violino e della durata di semibreve, minima e semiminima.',
    },
  },
  {
    id: 'mus-3-scala-chiave',
    label: 'La scala di Do e la chiave di violino',
    category: 'Musica',
    subject: 'Classe 3ª',
    topicGroup: 'Notazione, pentagramma e ritmo',
    description: 'Posizione delle note sui righe e negli spazi del pentagramma.',
    config: {
      topic: 'Le sette note musicali sul pentagramma in chiave di violino',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: sequenza Do-Re-Mi-Fa-Sol-La-Si, funzione della chiave di violino sul secondo rigo e lettura base.',
    },
  },
  {
    id: 'mus-3-pause-battute',
    label: 'Le pause musicali e la divisione in battute',
    category: 'Musica',
    subject: 'Classe 3ª',
    topicGroup: 'Lettura ritmica e canto corale',
    description: 'Corrispondenza tra figure di valore e pause di uguale durata.',
    config: {
      topic: 'Valori delle note, pause musicali e stanghette di battuta',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: durata in battiti di semibreve (4), minima (2), semiminima (1) e relative pause.',
    },
  },
  {
    id: 'mus-3-canto-corale',
    label: 'Canto corale, respirazione e poliritmia',
    category: 'Musica',
    subject: 'Classe 3ª',
    topicGroup: 'Lettura ritmica e canto corale',
    description: 'Postura, respirazione diaframmatica, intonazione e ascolto reciproco.',
    config: {
      topic: 'Il canto in coro: respirazione, intonazione e gioco poliritmico',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 3ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 3ª primaria: buone pratiche del canto corale e significato di ostinato ritmico.',
    },
  },
  {
    id: 'mus-4-tempi-musicali',
    label: 'I tempi musicali: 2/4, 3/4 e 4/4',
    category: 'Musica',
    subject: 'Classe 4ª',
    topicGroup: 'Notazione, pentagramma e ritmo',
    description: 'Indicazioni di tempo, accenti forti e deboli nella battuta.',
    config: {
      topic: 'Le misure binarie, ternarie e quaternarie (2/4, 3/4, 4/4)',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: interpretare la frazione iniziale (numeratore/denominatore), completare battute con note e pause e riconoscere il tempo della marcia o del valzer.',
    },
  },
  {
    id: 'strumenti-musicali',
    label: 'Le famiglie degli strumenti musicali',
    category: 'Musica',
    subject: 'Classe 4ª/5ª',
    topicGroup: 'Strumenti musicali e orchestra',
    description: 'Archi, fiati, percussioni e strumenti a tastiera nell’orchestra.',
    config: {
      topic: 'Le famiglie degli strumenti musicali: archi, fiati e percussioni',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Chiedi di classificare gli strumenti più comuni (violino, flauto, tromba, tamburo, pianoforte) in base al modo in cui producono il suono.',
    },
  },
  {
    id: 'mus-4-storia-culture',
    label: 'La musica nelle tradizioni popolari e nel mondo',
    category: 'Musica',
    subject: 'Classe 4ª',
    topicGroup: 'Strumenti musicali e orchestra',
    description: 'Canti popolari, danze tradizionali e strumenti tipici delle culture.',
    config: {
      topic: 'Musica popolare italiana e strumenti tradizionali dal mondo',
      numQuestions: 8,
      grade: 'Scuola Primaria · Classe 4ª',
      difficulty: 'Facile',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 4ª primaria: funzioni sociali della musica popolare, danze tradizionali e confronto tra strumenti di diversi continenti.',
    },
  },
  {
    id: 'mus-5-orchestra-compositori',
    label: 'L’orchestra sinfonica e i grandi compositori',
    category: 'Musica',
    subject: 'Classe 5ª',
    topicGroup: 'Strumenti musicali e orchestra',
    description: 'Disposizione dell’orchestra, direttore e brani celebri di Vivaldi, Mozart e Beethoven.',
    config: {
      topic: 'L’orchestra sinfonica, il direttore d’orchestra e i grandi compositori',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: ruolo del direttore d’orchestra e della partitura, sezioni orchestrali (legni, ottoni, archi, percussioni) e opere celebri.',
    },
  },
  {
    id: 'mus-5-colonne-sonore',
    label: 'Musica per immagini, cinema e teatro',
    category: 'Musica',
    subject: 'Classe 5ª',
    topicGroup: 'Musica, generi e linguaggio espressivo',
    description: 'Colonne sonore, opera lirica, balletto e funzione narrativa della musica.',
    config: {
      topic: 'La musica nei film, nel teatro musicale e nella danza',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: come una colonna sonora crea suspense, allegria o emozione e differenze tra opera lirica e balletto.',
    },
  },
  {
    id: 'mus-5-generi-forme',
    label: 'Forme musicali e generi del Novecento',
    category: 'Musica',
    subject: 'Classe 5ª',
    topicGroup: 'Musica, generi e linguaggio espressivo',
    description: 'Strofa e ritornello, canone, jazz, rock e musica elettronica.',
    config: {
      topic: 'Strutture musicali (strofa/ritornello, canone) e generi moderni',
      numQuestions: 10,
      grade: 'Scuola Primaria · Classe 5ª',
      difficulty: 'Medio',
      questionTypeMode: 'mista',
      customInstructions:
        'Per Classe 5ª primaria: riconoscere la forma AB / ABA, il canone e le caratteristiche principali di musica classica, jazz, pop e rock.',
    },
  },
];
