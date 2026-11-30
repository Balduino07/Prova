import type {
  ColumnCalculationSpec,
  ColumnMathOperator,
  DifficultyLevel,
  QuizQuestion,
} from '../types.ts';

export function normalizeColumnOperator(raw: unknown): ColumnMathOperator {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === '-' || s === '−') return '-';
  if (s === '×' || s === 'x' || s === '*') return '×';
  if (s === ':' || s === '÷' || s === '/') return ':';
  return '+';
}

export function normalizeMathNumberText(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\./g, ',');
  // Keep only digits, leading '-', and at most one comma
  const match = cleaned.match(/^(-?)(\d+(?:,\d+)?)/);
  if (!match) return '';
  return `${match[1]}${match[2]}`;
}

export function formatItalianDecimalNumber(num: number, decimals?: number): string {
  if (!Number.isFinite(num)) return '';
  if (typeof decimals === 'number' && decimals > 0) {
    return num.toFixed(decimals).replace(/\.?0+$/, '').replace('.', ',');
  }
  const rounded = Math.round(num * 10000) / 10000;
  return String(rounded).replace('.', ',');
}

function splitParts(raw: string): { sign: string; intPart: string; decPart: string } {
  const norm = normalizeMathNumberText(raw);
  if (!norm) return { sign: '', intPart: '', decPart: '' };
  const sign = norm.startsWith('-') ? '-' : '';
  const unsigned = sign ? norm.slice(1) : norm;
  const [intPart = '0', decPart = ''] = unsigned.split(',');
  return { sign, intPart: intPart || '0', decPart };
}

function toScaledInt(raw: string, scale: number): number | null {
  const norm = normalizeMathNumberText(raw);
  if (!norm) return null;
  const { sign, intPart, decPart } = splitParts(norm);
  const paddedDec = decPart.padEnd(scale, '0').slice(0, scale);
  const val = Number(`${sign}${intPart}${paddedDec}`);
  return Number.isFinite(val) ? val : null;
}

function fromScaledInt(val: number, scale: number): string {
  if (!Number.isFinite(val)) return '';
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(Math.round(val));
  if (scale <= 0) return `${sign}${abs}`;
  const str = String(abs).padStart(scale + 1, '0');
  const intPart = str.slice(0, str.length - scale) || '0';
  const decPart = str.slice(str.length - scale);
  return `${sign}${intPart},${decPart}`;
}

export interface ComputedColumnCalculation {
  result: string;
  remainder?: string;
  partialProducts?: string[];
  correctAnswerText: string;
}

export function computeColumnCalculation(
  operator: ColumnMathOperator,
  rawOperands: string[]
): ComputedColumnCalculation {
  const operands = rawOperands.map(normalizeMathNumberText).filter(Boolean);
  if (operands.length < 2) {
    return { result: '', correctAnswerText: '' };
  }

  const parsedParts = operands.map(splitParts);
  const maxDec = parsedParts.reduce((m, p) => Math.max(m, p.decPart.length), 0);

  if (operator === '+') {
    let sum = 0;
    for (const op of operands) {
      const scaled = toScaledInt(op, maxDec);
      if (scaled === null) return { result: '', correctAnswerText: '' };
      sum += scaled;
    }
    const result = fromScaledInt(sum, maxDec);
    return { result, correctAnswerText: result };
  }

  if (operator === '-') {
    const a = toScaledInt(operands[0], maxDec);
    const b = toScaledInt(operands[1], maxDec);
    if (a === null || b === null) return { result: '', correctAnswerText: '' };
    const result = fromScaledInt(a - b, maxDec);
    return { result, correctAnswerText: result };
  }

  if (operator === '×') {
    const p0 = parsedParts[0];
    const p1 = parsedParts[1];
    const a = Number(`${p0.sign}${p0.intPart}${p0.decPart}`);
    const b = Number(`${p1.sign}${p1.intPart}${p1.decPart}`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return { result: '', correctAnswerText: '' };
    }
    const totalDec = p0.decPart.length + p1.decPart.length;
    const prod = a * b;
    const result = fromScaledInt(prod, totalDec);

    // Partial products when multiplier has >= 2 digits
    const multiplierDigits = `${p1.intPart}${p1.decPart}`.replace(/^0+(?=\d)/, '');
    const partialProducts: string[] = [];
    if (multiplierDigits.length >= 2) {
      const revDigits = multiplierDigits.split('').reverse();
      revDigits.forEach((digitChar, shift) => {
        const d = Number(digitChar);
        const partialVal = Math.abs(a) * d;
        const partialStr = `${partialVal}${'0'.repeat(shift)}`;
        partialProducts.push(partialStr);
      });
    }

    return {
      result,
      partialProducts: partialProducts.length >= 2 ? partialProducts : undefined,
      correctAnswerText: result,
    };
  }

  // Division ':'
  const n0 = Number(operands[0].replace(',', '.'));
  const n1 = Number(operands[1].replace(',', '.'));
  if (!Number.isFinite(n0) || !Number.isFinite(n1) || n1 === 0) {
    return { result: '', correctAnswerText: '' };
  }

  const isIntegerDivision =
    parsedParts[0].decPart.length === 0 && parsedParts[1].decPart.length === 0;

  if (isIntegerDivision) {
    const dividend = Math.trunc(n0);
    const divisor = Math.trunc(n1);
    const quotient = Math.trunc(dividend / divisor);
    const remainder = dividend % divisor;
    const result = String(quotient);
    const remainderStr = remainder > 0 ? String(remainder) : '0';
    return {
      result,
      remainder: remainderStr,
      correctAnswerText:
        remainder > 0 ? `${result} (resto ${remainderStr})` : result,
    };
  }

  const ratio = Math.round((n0 / n1) * 100) / 100;
  const result = formatItalianDecimalNumber(ratio, 2);
  return { result, correctAnswerText: result };
}

export function parseColumnCalculationFromPrompt(
  prompt: string
): ColumnCalculationSpec | null {
  const clean = (prompt || '').trim();
  if (!clean) return null;
  const match = clean.match(
    /(\d+(?:[.,]\d+)?)\s*([+\-−×x*:÷/])\s*(\d+(?:[.,]\d+)?)(?:\s*([+\-−])\s*(\d+(?:[.,]\d+)?))?/i
  );
  if (!match) return null;
  const op = normalizeColumnOperator(match[2]);
  const operands = [
    normalizeMathNumberText(match[1]),
    normalizeMathNumberText(match[3]),
  ];
  if (match[5] && op === '+') {
    operands.push(normalizeMathNumberText(match[5]));
  }
  const computed = computeColumnCalculation(op, operands);
  return {
    operator: op,
    operands,
    result: computed.result,
    remainder: computed.remainder,
    showPlaceHeaders: true,
    emptyGrid: false,
  };
}

export function resolveColumnCalculationSpec(
  q: { prompt?: string; correctAnswerText?: string; columnCalculation?: ColumnCalculationSpec }
): ColumnCalculationSpec {
  if (q.columnCalculation) {
    const op = normalizeColumnOperator(q.columnCalculation.operator);
    const operands = Array.isArray(q.columnCalculation.operands)
      ? q.columnCalculation.operands.map((o) => String(o || '').trim()).filter(Boolean)
      : [];
    const emptyGrid = Boolean(q.columnCalculation.emptyGrid) || operands.length === 0;
    const computed = !emptyGrid
      ? computeColumnCalculation(op, operands)
      : { result: '', remainder: undefined };

    return {
      operator: op,
      operands: emptyGrid ? ['', ''] : operands,
      result:
        q.columnCalculation.result?.trim() ||
        computed.result ||
        q.correctAnswerText?.trim() ||
        '',
      remainder: q.columnCalculation.remainder ?? computed.remainder,
      showPlaceHeaders: q.columnCalculation.showPlaceHeaders !== false,
      emptyGrid,
    };
  }

  const parsed = parseColumnCalculationFromPrompt(q.prompt || '');
  if (parsed) return parsed;

  return {
    operator: '+',
    operands: ['', ''],
    result: q.correctAnswerText?.trim() || '',
    showPlaceHeaders: true,
    emptyGrid: true,
  };
}

export interface ColumnGridLayout {
  isDivision: boolean;
  operator: ColumnMathOperator;
  maxIntCols: number;
  maxDecCols: number;
  totalCols: number;
  placeHeaders: string[];
  operandRows: {
    cells: string[];
    operatorLabel: string;
    isLastOperand: boolean;
  }[];
  partialRows: string[][];
  resultCells: string[];
  extraBlankWorkRows: number;
}

const INT_PLACE_LABELS = ['u', 'da', 'h', 'uk', 'dak', 'hk', 'uM'];
const DEC_PLACE_LABELS = ['d', 'c', 'm'];

function alignNumberToGrid(
  raw: string,
  maxIntCols: number,
  maxDecCols: number
): string[] {
  const norm = normalizeMathNumberText(raw);
  const total = maxIntCols + (maxDecCols > 0 ? 1 + maxDecCols : 0);
  if (!norm) return Array(total).fill('');
  const { sign, intPart, decPart } = splitParts(norm);
  const intChars = `${sign}${intPart}`.split('');
  const cells = Array(total).fill('');

  for (let i = 0; i < intChars.length; i++) {
    const targetIdx = maxIntCols - 1 - i;
    if (targetIdx >= 0) {
      cells[targetIdx] = intChars[intChars.length - 1 - i];
    }
  }

  if (maxDecCols > 0) {
    cells[maxIntCols] = decPart.length > 0 ? ',' : '';
    for (let d = 0; d < decPart.length && d < maxDecCols; d++) {
      cells[maxIntCols + 1 + d] = decPart[d];
    }
  }

  return cells;
}

export function buildColumnGridLayout(
  spec: ColumnCalculationSpec
): ColumnGridLayout {
  const operator = normalizeColumnOperator(spec.operator);
  if (operator === ':') {
    const dividend = normalizeMathNumberText(spec.operands[0] || '') || '    ';
    const divisor = normalizeMathNumberText(spec.operands[1] || '') || '  ';
    const resultStr = normalizeMathNumberText(spec.result || '');
    const cols = Math.max(4, dividend.length + 1);
    return {
      isDivision: true,
      operator,
      maxIntCols: cols,
      maxDecCols: 0,
      totalCols: cols,
      placeHeaders: [],
      operandRows: [
        {
          cells: dividend.split(''),
          operatorLabel: ':',
          isLastOperand: false,
        },
        {
          cells: divisor.split(''),
          operatorLabel: '=',
          isLastOperand: true,
        },
      ],
      partialRows: [],
      resultCells: resultStr ? resultStr.split('') : Array(Math.max(2, cols - 1)).fill(''),
      extraBlankWorkRows: Math.max(3, Math.min(5, dividend.length)),
    };
  }

  const operands = spec.emptyGrid ? ['', ''] : spec.operands;
  const computed = !spec.emptyGrid
    ? computeColumnCalculation(operator, operands)
    : { result: '', partialProducts: undefined };
  const resolvedResult = spec.result?.trim() || computed.result || '';

  const allValues = [...operands, resolvedResult, ...(computed.partialProducts || [])]
    .map(normalizeMathNumberText)
    .filter(Boolean);

  let maxIntCols = spec.emptyGrid ? 4 : 3;
  let maxDecCols = 0;

  for (const val of allValues) {
    const { sign, intPart, decPart } = splitParts(val);
    maxIntCols = Math.max(maxIntCols, (sign ? 1 : 0) + intPart.length);
    maxDecCols = Math.max(maxDecCols, decPart.length);
  }
  maxIntCols = Math.min(7, Math.max(spec.emptyGrid ? 4 : 2, maxIntCols));
  maxDecCols = Math.min(3, maxDecCols);

  const totalCols = maxIntCols + (maxDecCols > 0 ? 1 + maxDecCols : 0);

  const placeHeaders: string[] = [];
  for (let i = maxIntCols - 1; i >= 0; i--) {
    placeHeaders.push(INT_PLACE_LABELS[i] || '');
  }
  if (maxDecCols > 0) {
    placeHeaders.push(',');
    for (let d = 0; d < maxDecCols; d++) {
      placeHeaders.push(DEC_PLACE_LABELS[d] || '');
    }
  }

  const operandRows = (operands.length >= 2 ? operands : ['', '']).map(
    (opVal, idx, arr) => ({
      cells: alignNumberToGrid(opVal, maxIntCols, maxDecCols),
      operatorLabel: idx === 0 ? operator : idx === arr.length - 1 ? '=' : '+',
      isLastOperand: idx === arr.length - 1,
    })
  );

  const partialRows: string[][] = [];
  if (
    operator === '×' &&
    computed.partialProducts &&
    computed.partialProducts.length >= 2
  ) {
    for (const part of computed.partialProducts) {
      partialRows.push(alignNumberToGrid(part, maxIntCols, 0));
    }
  }

  const resultCells = resolvedResult
    ? alignNumberToGrid(resolvedResult, maxIntCols, maxDecCols)
    : Array(totalCols).fill('');

  return {
    isDivision: false,
    operator,
    maxIntCols,
    maxDecCols,
    totalCols,
    placeHeaders,
    operandRows,
    partialRows,
    resultCells,
    extraBlankWorkRows: partialRows.length > 0 ? partialRows.length : 0,
  };
}

export function normalizeStudentMathAnswer(raw: string | number | undefined): string {
  if (typeof raw === 'number') {
    return String(raw).replace('.', ',');
  }
  const text = String(raw || '').trim();
  if (!text) return '';
  const compact = text.toLowerCase().replace(/\s+/g, '');
  const divRemMatch = compact.match(
    /^(\d+)(?:[(),;]*(?:resto|r\.?)[():,]*)(\d+)\)?$/
  );
  if (divRemMatch) {
    return `${divRemMatch[1]}r${divRemMatch[2]}`;
  }
  return compact.replace(/\./g, ',');
}

export function isStudentColumnAnswerCorrect(
  studentAnswer: string | number | undefined,
  q: { prompt?: string; correctAnswerText?: string; columnCalculation?: ColumnCalculationSpec }
): boolean {
  const spec = resolveColumnCalculationSpec(q);
  if (spec.emptyGrid && !q.correctAnswerText?.trim()) return false;
  const studentNorm = normalizeStudentMathAnswer(studentAnswer);
  if (!studentNorm) return false;

  const expectedRaw = (spec.result || q.correctAnswerText || '').trim();
  const expectedFullNorm = normalizeStudentMathAnswer(q.correctAnswerText || expectedRaw);
  const expectedResultOnlyNorm = normalizeStudentMathAnswer(expectedRaw);

  if (studentNorm === expectedFullNorm || studentNorm === expectedResultOnlyNorm) {
    return true;
  }
  // If division has remainder, allow answering just quotient when remainder is 0
  if (spec.operator === ':' && spec.remainder === '0') {
    return studentNorm === normalizeStudentMathAnswer(spec.result || '');
  }
  return false;
}

export function formatColumnCalculationAscii(
  spec: ColumnCalculationSpec,
  includeSolutions: boolean
): string[] {
  if (spec.emptyGrid) {
    return [
      '   [Griglia per calcolo in colonna: | uk | h | da | u |]',
      '   [   ] [   ] [   ] [   ]',
      '   [   ] [   ] [   ] [   ]',
      '   -----------------------',
      '   [   ] [   ] [   ] [   ]',
    ];
  }

  if (spec.operator === ':') {
    const dividend = spec.operands[0] || '';
    const divisor = spec.operands[1] || '';
    const line1 = `   ${dividend} | ${divisor}`;
    const line2 = `   ${' '.repeat(dividend.length)} |${'-'.repeat(Math.max(4, divisor.length + 2))}`;
    const line3 = `   ${' '.repeat(dividend.length)} | ${
      includeSolutions ? spec.result || '' : '______'
    }${
      includeSolutions && spec.remainder && spec.remainder !== '0'
        ? ` (resto ${spec.remainder})`
        : ''
    }`;
    return [line1, line2, line3];
  }

  const maxLen = Math.max(
    4,
    ...spec.operands.map((o) => o.length),
    (spec.result || '').length
  );
  const lines = spec.operands.map((op, idx) => {
    const sym = idx === spec.operands.length - 1 ? '=' : idx === 0 ? spec.operator : '+';
    return `   ${op.padStart(maxLen, ' ')} ${sym}`;
  });
  lines.push(`   ${'-'.repeat(maxLen + 2)}`);
  lines.push(
    `   ${(includeSolutions ? spec.result || '' : '').padStart(maxLen, ' ')}`
  );
  return lines;
}

export function formatColumnCalculationFormsText(
  spec: ColumnCalculationSpec
): string {
  const layout = buildColumnGridLayout(spec);
  if (layout.isDivision) {
    const dividend = spec.operands[0] || '____';
    const divisor = spec.operands[1] || '__';
    return [
      'Schema divisione in colonna:',
      `${dividend}  │  ${divisor}`,
      `Quoziente: [ __ ][ __ ]   (Resto: [ __ ])`,
    ].join('\n');
  }

  const headers = layout.placeHeaders;
  const formatLabeledRow = (
    cells: string[],
    opSuffix?: string,
    blankPlaceholder = '__'
  ) => {
    const parts = cells.map((val, idx) => {
      const lbl = headers[idx] || '';
      const trimmed = val.trim();
      if (lbl === ',') {
        return trimmed === ',' || (!spec.emptyGrid && layout.maxDecCols > 0)
          ? ','
          : '';
      }
      const cellVal = trimmed || blankPlaceholder;
      return lbl ? `${lbl}: [${cellVal}]` : `[${cellVal}]`;
    });
    const base = parts.filter(Boolean).join(' ');
    return opSuffix ? `${base}  (${opSuffix})` : base;
  };

  const lines: string[] = [];
  if (spec.showPlaceHeaders !== false && headers.length > 0) {
    lines.push(`Colonne posizionali: ${headers.join(' | ')}`);
  }

  layout.operandRows.forEach((row) => {
    const opStr =
      spec.emptyGrid && !row.isLastOperand ? '?' : row.operatorLabel;
    lines.push(formatLabeledRow(row.cells, opStr));
  });

  lines.push('────────────────────────────');
  lines.push(
    formatLabeledRow(
      layout.resultCells.map((_, idx) =>
        layout.maxDecCols > 0 && idx === layout.maxIntCols && !spec.emptyGrid
          ? ','
          : ''
      ),
      '=',
      '__'
    )
  );
  return lines.join('\n');
}

export interface ColumnMathSeedItem {
  prompt: string;
  columnCalculation: ColumnCalculationSpec;
  correctAnswerText: string;
  explanation: string;
  suggestedRubric: string;
}

export function generateColumnMathSeeds(
  grade: string,
  difficulty: DifficultyLevel,
  topic: string,
  count: number
): ColumnMathSeedItem[] {
  const lowerGrade = (grade || '').toLowerCase();
  const lowerTopic = (topic || '').toLowerCase();

  let allowedOps: ColumnMathOperator[] = ['+', '-', '×', ':'];
  if (lowerTopic.includes('addizion') || lowerTopic.includes('somm')) {
    allowedOps = ['+'];
  } else if (lowerTopic.includes('sottrazion') || lowerTopic.includes('differenz')) {
    allowedOps = ['-'];
  } else if (lowerTopic.includes('moltiplicazion') || lowerTopic.includes('prodott')) {
    allowedOps = ['×'];
  } else if (lowerTopic.includes('division') || lowerTopic.includes('quozient')) {
    allowedOps = [':'];
  } else if (lowerGrade.includes('1ª') || lowerGrade.includes('prima')) {
    allowedOps = ['+', '-'];
  } else if (lowerGrade.includes('2ª') || lowerGrade.includes('seconda')) {
    allowedOps = ['+', '-', '×'];
  }

  const isGrade1 = lowerGrade.includes('1ª') || lowerGrade.includes('prima');
  const isGrade2 = lowerGrade.includes('2ª') || lowerGrade.includes('seconda');
  const isGrade3 = lowerGrade.includes('3ª') || lowerGrade.includes('terza');
  const isMiddle =
    lowerGrade.includes('secondaria') || lowerGrade.includes('media');
  const useDecimals =
    lowerTopic.includes('decimal') ||
    lowerTopic.includes('virgol') ||
    (!isGrade1 && !isGrade2 && !isGrade3 && difficulty !== 'Facile' && (lowerGrade.includes('4ª') || lowerGrade.includes('5ª') || isMiddle));

  const items: ColumnMathSeedItem[] = [];

  for (let i = 0; i < count; i++) {
    const op = allowedOps[i % allowedOps.length];
    let operands: string[] = [];

    if (op === '+') {
      if (isGrade1) {
        const a = 11 + ((i * 7) % 18);
        const b = 10 + ((i * 5) % 19);
        operands = [String(a), String(b)];
      } else if (isGrade2) {
        const a = 24 + ((i * 19) % 65);
        const b = 15 + ((i * 17) % 54);
        operands = [String(a), String(b)];
      } else if (useDecimals && i % 2 === 1) {
        const a = ((125 + i * 37) / 10).toFixed(1).replace('.', ',');
        const b = ((48 + i * 29) / 100).toFixed(2).replace('.', ',');
        operands = [a, b];
      } else {
        const base = difficulty === 'Difficile' || isMiddle ? 1245 : 238;
        const a = base + i * 137;
        const b = (difficulty === 'Facile' ? 112 : 469) + i * 84;
        operands = [String(a), String(b)];
      }
    } else if (op === '-') {
      if (isGrade1) {
        const b = 11 + ((i * 3) % 14);
        const a = b + 12 + ((i * 5) % 15);
        operands = [String(a), String(b)];
      } else if (isGrade2) {
        const b = 18 + ((i * 11) % 39);
        const a = b + 24 + ((i * 13) % 45);
        operands = [String(a), String(b)];
      } else if (useDecimals && i % 2 === 1) {
        const bVal = 1425 + i * 115;
        const aVal = bVal + 2340 + i * 210;
        operands = [
          (aVal / 100).toFixed(2).replace('.', ','),
          (bVal / 100).toFixed(2).replace('.', ','),
        ];
      } else {
        const b = (difficulty === 'Facile' ? 124 : 378) + i * 67;
        const a = b + (difficulty === 'Difficile' ? 1485 : 356) + i * 119;
        operands = [String(a), String(b)];
      }
    } else if (op === '×') {
      if (isGrade2 || (isGrade3 && difficulty === 'Facile')) {
        const a = 23 + ((i * 13) % 64);
        const b = 2 + (i % 7);
        operands = [String(a), String(b)];
      } else if (difficulty === 'Facile' || isGrade3) {
        const a = 124 + i * 37;
        const b = 3 + (i % 6);
        operands = [String(a), String(b)];
      } else if (useDecimals && i % 2 === 1) {
        const a = ((145 + i * 23) / 10).toFixed(1).replace('.', ',');
        const b = String(12 + (i % 7));
        operands = [a, b];
      } else {
        const a = 136 + i * 43;
        const b = 14 + (i % 15);
        operands = [String(a), String(b)];
      }
    } else {
      // Division ':'
      const divisor =
        difficulty === 'Difficile' || isMiddle
          ? 12 + (i % 7)
          : 3 + (i % 6);
      const quotient = (isGrade3 ? 24 : 46) + i * 13;
      const remainder = difficulty === 'Difficile' && i % 2 === 1 ? (i % (divisor - 1)) + 1 : 0;
      const dividend = divisor * quotient + remainder;
      operands = [String(dividend), String(divisor)];
    }

    const computed = computeColumnCalculation(op, operands);
    const opName =
      op === '+'
        ? 'addizione'
        : op === '-'
          ? 'sottrazione'
          : op === '×'
            ? 'moltiplicazione'
            : 'divisione';

    items.push({
      prompt: `Esegui in colonna la seguente ${opName}: ${operands.join(` ${op} `)} =`,
      columnCalculation: {
        operator: op,
        operands,
        result: computed.result,
        remainder: computed.remainder,
        showPlaceHeaders: true,
        emptyGrid: false,
      },
      correctAnswerText: computed.correctAnswerText,
      explanation: `Incolonna con cura le cifre rispettando il valore posizionale (uk, h, da, u${operands.some((o) => o.includes(',')) ? ' e parte decimale' : ''}). Risultato: ${computed.correctAnswerText}.`,
      suggestedRubric:
        'Valuta il corretto incolonnamento delle cifre, la gestione di riporti/prestiti o prodotti parziali e l’esattezza del risultato finale.',
    });
  }

  return items;
}
