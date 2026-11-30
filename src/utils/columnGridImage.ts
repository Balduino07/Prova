import type { QuizQuestion } from '../types.ts';
import {
  buildColumnGridLayout,
  resolveColumnCalculationSpec,
} from './columnMath.ts';

function getPlaceStyle(label: string): { bg: string; fg: string } {
  switch (label) {
    case 'uk':
    case 'dak':
    case 'hk':
    case 'uM':
      return { bg: '#f3e8ff', fg: '#6b21a8' };
    case 'h':
      return { bg: '#d1fae5', fg: '#047857' };
    case 'da':
      return { bg: '#ffe4e6', fg: '#be123c' };
    case 'u':
      return { bg: '#dbeafe', fg: '#1d4ed8' };
    case ',':
      return { bg: '#fef3c7', fg: '#b45309' };
    case 'd':
    case 'c':
    case 'm':
      return { bg: '#e0f2fe', fg: '#0369a1' };
    default:
      return { bg: '#f1f5f9', fg: '#475569' };
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderColumnGridPngDataUrl(
  q: Pick<QuizQuestion, 'prompt' | 'correctAnswerText' | 'columnCalculation'>,
  questionNumber?: number
): string | undefined {
  if (typeof document === 'undefined') return undefined;

  try {
    const spec = resolveColumnCalculationSpec(q);
    const layout = buildColumnGridLayout(spec);
    const cellW = 42;
    const cellH = 42;
    const headerH = 26;
    const carryH = 24;
    const padX = 28;
    const padTop = 52;
    const padBottom = 24;
    const dpr = 1.5;

    if (layout.isDivision) {
      const dividendChars = (spec.operands[0] || '').split('');
      const divisorChars = (spec.operands[1] || '').split('');
      const leftCols = Math.max(4, dividendChars.length);
      const rightCols = Math.max(3, divisorChars.length, layout.resultCells.length);
      const workRows = Math.max(3, layout.extraBlankWorkRows);

      const gridW = (leftCols + rightCols) * cellW + 16;
      const gridH = (1 + workRows) * cellH + 14;
      const width = Math.max(360, gridW + padX * 2);
      const height = padTop + gridH + 34 + padBottom;

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;

      ctx.scale(dpr, dpr);

      // Card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      roundRectPath(ctx, 4, 4, width - 8, height - 8, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      // Header strip
      ctx.fillStyle = '#f8fafc';
      roundRectPath(ctx, 5, 5, width - 10, 34, 10);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 12px Inter, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(
        questionNumber
          ? `DOMANDA ${questionNumber} · GRIGLIA DIVISIONE IN COLONNA`
          : 'GRIGLIA DIVISIONE IN COLONNA',
        18,
        22
      );

      const startX = Math.round((width - (leftCols + rightCols) * cellW) / 2);
      const startY = padTop;

      // Draw all squared cells
      const totalRows = 1 + workRows;
      for (let r = 0; r < totalRows; r++) {
        for (let c = 0; c < leftCols + rightCols; c++) {
          const cx = startX + c * cellW;
          const cy = startY + r * cellH;
          ctx.fillStyle = r === 1 && c >= leftCols ? '#ecfeff' : '#ffffff';
          ctx.fillRect(cx, cy, cellW, cellH);
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#93c5fd';
          ctx.strokeRect(cx, cy, cellW, cellH);
        }
      }

      // Dividend digits
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 20px "Courier New", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      dividendChars.forEach((ch, idx) => {
        const cx = startX + idx * cellW + cellW / 2;
        const cy = startY + cellH / 2;
        ctx.fillText(ch, cx, cy);
      });

      // Divisor digits
      divisorChars.forEach((ch, idx) => {
        const cx = startX + (leftCols + idx) * cellW + cellW / 2;
        const cy = startY + cellH / 2;
        ctx.fillText(ch, cx, cy);
      });

      // Thick Italian T-bar
      const tX = startX + leftCols * cellW;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tX, startY);
      ctx.lineTo(tX, startY + totalRows * cellH);
      ctx.moveTo(tX, startY + cellH);
      ctx.lineTo(startX + (leftCols + rightCols) * cellW, startY + cellH);
      ctx.stroke();

      // Quotient label under T-bar
      ctx.fillStyle = '#0369a1';
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('QUOZIENTE', tX + 6, startY + cellH * 2 + 12);

      // Remainder box at bottom
      const footerY = startY + totalRows * cellH + 16;
      ctx.fillStyle = '#475569';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillText('Resto:', startX, footerY + 11);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(startX + 46, footerY, 56, 22);

      return canvas.toDataURL('image/png');
    }

    // Standard +, -, × grid
    const showHeaders = spec.showPlaceHeaders !== false;
    const totalDigitCols = layout.totalCols;
    const opColW = 36;
    const gridW = totalDigitCols * cellW + opColW;
    const partialRowsCount = layout.partialRows.length >= 2 ? layout.partialRows.length : 0;

    let gridH = 0;
    if (showHeaders) gridH += headerH;
    gridH += carryH; // carry row
    gridH += layout.operandRows.length * cellH;
    if (partialRowsCount > 0) {
      gridH += partialRowsCount * cellH + 4;
    }
    gridH += cellH + 4; // result row

    const width = Math.max(360, gridW + padX * 2);
    const height = padTop + gridH + padBottom;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    ctx.scale(dpr, dpr);

    // Background card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    roundRectPath(ctx, 4, 4, width - 8, height - 8, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    // Header strip
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, 5, 5, width - 10, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 12px Inter, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(
      questionNumber
        ? `DOMANDA ${questionNumber} · CALCOLO IN COLONNA`
        : 'GRIGLIA PER CALCOLO IN COLONNA',
      18,
      22
    );

    const startX = Math.round((width - gridW) / 2);
    let curY = padTop;

    // Place headers (uk, h, da, u, ...)
    if (showHeaders) {
      layout.placeHeaders.forEach((lbl, idx) => {
        const cx = startX + idx * cellW;
        const style = getPlaceStyle(lbl);
        ctx.fillStyle = style.bg;
        ctx.fillRect(cx, curY, cellW, headerH);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#93c5fd';
        ctx.strokeRect(cx, curY, cellW, headerH);

        ctx.fillStyle = style.fg;
        ctx.font = '800 13px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, cx + cellW / 2, curY + headerH / 2);
      });
      // Operator header corner
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(startX + totalDigitCols * cellW, curY, opColW, headerH);
      ctx.strokeStyle = '#93c5fd';
      ctx.strokeRect(startX + totalDigitCols * cellW, curY, opColW, headerH);
      curY += headerH;
    }

    // Carry / borrow scratch row
    for (let c = 0; c < totalDigitCols; c++) {
      const cx = startX + c * cellW;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx, curY, cellW, carryH);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#bae6fd';
      ctx.strokeRect(cx, curY, cellW, carryH);

      // Small subtle scratch dot/guide
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('·', cx + cellW / 2, curY + carryH / 2);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(startX + totalDigitCols * cellW, curY, opColW, carryH);
    ctx.strokeStyle = '#bae6fd';
    ctx.strokeRect(startX + totalDigitCols * cellW, curY, opColW, carryH);
    curY += carryH;

    // Operand rows
    layout.operandRows.forEach((row) => {
      row.cells.forEach((digit, idx) => {
        const cx = startX + idx * cellW;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx, curY, cellW, cellH);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#7dd3fc';
        ctx.strokeRect(cx, curY, cellW, cellH);

        if (digit) {
          ctx.fillStyle = digit === ',' ? '#b45309' : '#0f172a';
          ctx.font = '700 20px "Courier New", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(digit, cx + cellW / 2, curY + cellH / 2);
        }
      });

      // Operator cell on right
      const opX = startX + totalDigitCols * cellW;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(opX, curY, opColW, cellH);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#7dd3fc';
      ctx.strokeRect(opX, curY, opColW, cellH);

      ctx.fillStyle = '#1d4ed8';
      ctx.font = '800 18px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        spec.emptyGrid && !row.isLastOperand ? '○' : row.operatorLabel,
        opX + opColW / 2,
        curY + cellH / 2
      );

      curY += cellH;
    });

    // Horizontal equals line
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, curY);
    ctx.lineTo(startX + gridW, curY);
    ctx.stroke();
    curY += 3;

    // Blank partial product rows if multi-digit multiplication
    if (partialRowsCount > 0) {
      for (let pr = 0; pr < partialRowsCount; pr++) {
        for (let c = 0; c < totalDigitCols; c++) {
          const cx = startX + c * cellW;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx, curY, cellW, cellH);
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#bae6fd';
          ctx.strokeRect(cx, curY, cellW, cellH);
        }
        const opX = startX + totalDigitCols * cellW;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(opX, curY, opColW, cellH);
        ctx.strokeStyle = '#bae6fd';
        ctx.strokeRect(opX, curY, opColW, cellH);
        ctx.fillStyle = '#64748b';
        ctx.font = '700 16px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          pr === partialRowsCount - 1 ? '=' : '+',
          opX + opColW / 2,
          curY + cellH / 2
        );
        curY += cellH;
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, curY);
      ctx.lineTo(startX + gridW, curY);
      ctx.stroke();
      curY += 3;
    }

    // Result blank row (with decimal comma pre-marked if needed)
    for (let c = 0; c < totalDigitCols; c++) {
      const cx = startX + c * cellW;
      const isCommaCol = layout.maxDecCols > 0 && c === layout.maxIntCols;
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(cx, curY, cellW, cellH);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(cx, curY, cellW, cellH);

      if (isCommaCol && !spec.emptyGrid) {
        ctx.fillStyle = '#b45309';
        ctx.font = '700 20px "Courier New", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(',', cx + cellW / 2, curY + cellH / 2);
      }
    }
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(startX + totalDigitCols * cellW, curY, opColW, cellH);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(startX + totalDigitCols * cellW, curY, opColW, cellH);

    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}
