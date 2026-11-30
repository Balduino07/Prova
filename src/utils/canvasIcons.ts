export type CanvasIconId =
  | 'flask'
  | 'leaf'
  | 'droplet'
  | 'sun'
  | 'globe'
  | 'bug'
  | 'calculator'
  | 'shapes'
  | 'pie'
  | 'ruler'
  | 'scale'
  | 'palette'
  | 'brush'
  | 'music'
  | 'mic'
  | 'cog'
  | 'lightbulb'
  | 'laptop'
  | 'recycle'
  | 'book'
  | 'graduation'
  | 'trophy'
  | 'star'
  | 'puzzle';

export type CanvasIconCategory =
  | 'Tutte'
  | 'Scienze'
  | 'Matematica'
  | 'Arte e Musica'
  | 'Tecnologia'
  | 'Scuola';

export interface CanvasIconItem {
  id: CanvasIconId;
  label: string;
  category: Exclude<CanvasIconCategory, 'Tutte'>;
  paths: string[];
}

export const CANVAS_ICON_CATEGORIES: CanvasIconCategory[] = [
  'Tutte',
  'Scienze',
  'Matematica',
  'Arte e Musica',
  'Tecnologia',
  'Scuola',
];

export const CANVAS_ICON_CATALOG: CanvasIconItem[] = [
  // Scienze
  {
    id: 'flask',
    label: 'Esperimento',
    category: 'Scienze',
    paths: [
      'M9 3h6',
      'M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3',
      'M7.5 14h9',
    ],
  },
  {
    id: 'leaf',
    label: 'Piante e Natura',
    category: 'Scienze',
    paths: [
      'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z',
      'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12',
    ],
  },
  {
    id: 'droplet',
    label: 'Acqua',
    category: 'Scienze',
    paths: ['M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z'],
  },
  {
    id: 'sun',
    label: 'Sole ed Energia',
    category: 'Scienze',
    paths: [
      'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
      'M12 2v2',
      'M12 20v2',
      'M4.93 4.93l1.41 1.41',
      'M17.66 17.66l1.41 1.41',
      'M2 12h2',
      'M20 12h2',
      'M6.34 17.66l-1.41 1.41',
      'M19.07 4.93l-1.41 1.41',
    ],
  },
  {
    id: 'globe',
    label: 'Pianeta Terra',
    category: 'Scienze',
    paths: [
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
      'M2 12h20',
      'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20',
    ],
  },
  {
    id: 'bug',
    label: 'Animali e Insetti',
    category: 'Scienze',
    paths: [
      'M8 2l1.88 1.88',
      'M14.12 3.88L16 2',
      'M9 7.13v-1a3.003 3.003 0 1 1 6 0v1',
      'M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6',
      'M12 20v-9',
      'M6.53 9C4.6 8.8 3 7.1 3 5',
      'M6 13H2',
      'M3 21c0-2.1 1.7-3.9 3.8-4',
      'M20.97 5c0 2.1-1.6 3.8-3.5 4',
      'M22 13h-4',
      'M17.2 17c2.1.1 3.8 1.9 3.8 4',
    ],
  },

  // Matematica
  {
    id: 'calculator',
    label: 'Calcoli',
    category: 'Matematica',
    paths: [
      'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z',
      'M8 6h8',
      'M8 10h2',
      'M12 10h4',
      'M8 14h2',
      'M12 14h4',
      'M8 18h2',
      'M12 18h4',
    ],
  },
  {
    id: 'shapes',
    label: 'Geometria',
    category: 'Matematica',
    paths: [
      'M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z',
      'M3 14h7v7H3z',
      'M17.5 21a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    ],
  },
  {
    id: 'pie',
    label: 'Frazioni',
    category: 'Matematica',
    paths: [
      'M21.21 15.89A10 10 0 1 1 8 2.83',
      'M22 12A10 10 0 0 0 12 2v10z',
    ],
  },
  {
    id: 'ruler',
    label: 'Misure',
    category: 'Matematica',
    paths: [
      'M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z',
      'M14.5 12.5l2-2',
      'M11.5 9.5l2-2',
      'M8.5 6.5l2-2',
      'M17.5 15.5l2-2',
    ],
  },
  {
    id: 'scale',
    label: 'Peso ed Equivalenze',
    category: 'Matematica',
    paths: [
      'M16 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
      'M2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
      'M7 21h10',
      'M12 3v18',
      'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2',
    ],
  },

  // Arte e Musica
  {
    id: 'palette',
    label: 'Colori e Pittura',
    category: 'Arte e Musica',
    paths: [
      'M12 2a10 10 0 0 0-1 19.95 1.9 1.9 0 0 0 1.9-1.9v-.6a1.9 1.9 0 0 1 1.9-1.9h1.7A4.5 4.5 0 0 0 22 13a10 10 0 0 0-10-11z',
      'M7.5 10.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
      'M12 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
      'M16.5 10.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
      'M8.5 15.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    ],
  },
  {
    id: 'brush',
    label: 'Pennello e Disegno',
    category: 'Arte e Musica',
    paths: [
      'M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08',
      'M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z',
    ],
  },
  {
    id: 'music',
    label: 'Musica e Note',
    category: 'Arte e Musica',
    paths: [
      'M9 18V5l12-2v13',
      'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    ],
  },
  {
    id: 'mic',
    label: 'Canto e Ascolto',
    category: 'Arte e Musica',
    paths: [
      'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z',
      'M19 10v2a7 7 0 0 1-14 0v-2',
      'M12 19v3',
      'M8 22h8',
    ],
  },

  // Tecnologia
  {
    id: 'cog',
    label: 'Meccanica',
    category: 'Tecnologia',
    paths: [
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09c-.658.003-1.25.396-1.51 1z',
    ],
  },
  {
    id: 'lightbulb',
    label: 'Idea e Ingegno',
    category: 'Tecnologia',
    paths: [
      'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5',
      'M9 18h6',
      'M10 22h4',
    ],
  },
  {
    id: 'laptop',
    label: 'Informatica e Coding',
    category: 'Tecnologia',
    paths: [
      'M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16',
    ],
  },
  {
    id: 'recycle',
    label: 'Materiali e Riciclo',
    category: 'Tecnologia',
    paths: [
      'M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5',
      'M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12',
      'M14 16l-3 3 3 3',
      'M8.293 13.596L7.196 9.5 3.1 10.598',
      'M9.344 5.811l1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843',
      'M13.378 9.633L17.474 10.731 18.572 6.635',
    ],
  },

  // Scuola
  {
    id: 'book',
    label: 'Studio e Letture',
    category: 'Scuola',
    paths: [
      'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20',
    ],
  },
  {
    id: 'graduation',
    label: 'Classe e Verifica',
    category: 'Scuola',
    paths: [
      'M22 10v6',
      'M2 10l10-5 10 5-10 5z',
      'M6 12v5c3 3 9 3 12 0v-5',
    ],
  },
  {
    id: 'trophy',
    label: 'Sfida e Trofeo',
    category: 'Scuola',
    paths: [
      'M6 9H4.5a2.5 2.5 0 0 1 0-5H6',
      'M18 9h1.5a2.5 2.5 0 0 0 0-5H18',
      'M4 22h16',
      'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22',
      'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22',
      'M18 2H6v7a6 6 0 0 0 12 0V2Z',
    ],
  },
  {
    id: 'star',
    label: 'Stella Merito',
    category: 'Scuola',
    paths: [
      'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
    ],
  },
  {
    id: 'puzzle',
    label: 'Logica e Gioco',
    category: 'Scuola',
    paths: [
      'M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 2c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z',
    ],
  },
];

export const CANVAS_ICON_MAP: Record<CanvasIconId, CanvasIconItem> =
  CANVAS_ICON_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<CanvasIconId, CanvasIconItem>
  );

export function getDefaultIconForSubject(subject?: string): CanvasIconId {
  switch (subject) {
    case 'Scienze':
      return 'flask';
    case 'Matematica':
      return 'calculator';
    case 'Arte e Immagine':
      return 'palette';
    case 'Musica':
      return 'music';
    case 'Tecnologia':
      return 'cog';
    default:
      return 'graduation';
  }
}

export function getSubjectIconPool(subject?: string): CanvasIconId[] {
  switch (subject) {
    case 'Scienze':
      return ['flask', 'leaf', 'droplet', 'sun', 'globe', 'bug'];
    case 'Matematica':
      return ['calculator', 'shapes', 'pie', 'ruler', 'scale'];
    case 'Arte e Immagine':
      return ['palette', 'brush', 'shapes', 'star'];
    case 'Musica':
      return ['music', 'mic', 'star', 'trophy'];
    case 'Tecnologia':
      return ['cog', 'lightbulb', 'laptop', 'recycle'];
    default:
      return ['graduation', 'book', 'puzzle', 'star', 'trophy'];
  }
}

export function drawCanvasIcon(
  ctx: CanvasRenderingContext2D,
  iconId: CanvasIconId | undefined,
  x: number,
  y: number,
  size: number,
  color: string,
  lineWidth = 2
): void {
  if (!iconId) return;
  const item = CANVAS_ICON_MAP[iconId];
  if (!item) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of item.paths) {
    ctx.stroke(new Path2D(d));
  }
  ctx.restore();
}
