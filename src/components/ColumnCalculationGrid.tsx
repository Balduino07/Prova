import React, { useEffect, useState } from 'react';
import type { ColumnCalculationSpec } from '../types.ts';
import { buildColumnGridLayout } from '../utils/columnMath.ts';

interface ColumnCalculationGridProps {
  spec: ColumnCalculationSpec;
  variant: 'teacher' | 'student' | 'print';
  showSolution?: boolean;
  studentAnswer?: string;
  submitted?: boolean;
  onAnswerChange?: (value: string) => void;
}

function getPlaceColorClass(label: string, isPrint: boolean): string {
  if (isPrint) return 'text-slate-800';
  switch (label) {
    case 'u':
      return 'text-blue-700';
    case 'da':
      return 'text-rose-700';
    case 'h':
      return 'text-emerald-700';
    case 'uk':
    case 'dak':
    case 'hk':
      return 'text-amber-700';
    case 'd':
    case 'c':
    case 'm':
      return 'text-violet-700';
    default:
      return 'text-slate-600';
  }
}

export const ColumnCalculationGrid: React.FC<ColumnCalculationGridProps> = ({
  spec,
  variant,
  showSolution = false,
  studentAnswer = '',
  submitted = false,
  onAnswerChange,
}) => {
  const layout = buildColumnGridLayout(spec);
  const isPrint = variant === 'print';
  const isInteractive = variant === 'student' && !submitted;
  const shouldRevealSolution =
    variant === 'teacher' || (variant === 'print' && showSolution) || (variant === 'student' && submitted && showSolution);

  const [carryCells, setCarryCells] = useState<string[]>(() =>
    Array(layout.totalCols).fill('')
  );
  const [workGrid, setWorkGrid] = useState<string[][]>(() =>
    Array.from({ length: Math.max(4, layout.extraBlankWorkRows) }, () =>
      Array(Math.max(4, layout.totalCols)).fill('')
    )
  );
  const [resultInputCells, setResultInputCells] = useState<string[]>(() =>
    Array(Math.max(2, layout.resultCells.length)).fill('')
  );
  const [divisionRemainderInput, setDivisionRemainderInput] = useState<string>('');
  const prevStudentAnswerRef = React.useRef<string>(studentAnswer);

  const specSignature = `${spec.operator}|${spec.operands.join(',')}|${spec.emptyGrid ? '1' : '0'}`;
  const commaColIdx =
    !layout.isDivision && layout.maxDecCols > 0 && !spec.emptyGrid
      ? layout.maxIntCols
      : -1;

  useEffect(() => {
    setCarryCells(Array(layout.totalCols).fill(''));
    setWorkGrid(
      Array.from({ length: Math.max(4, layout.extraBlankWorkRows) }, () =>
        Array(Math.max(4, layout.totalCols)).fill('')
      )
    );
    setResultInputCells(Array(Math.max(2, layout.resultCells.length)).fill(''));
    setDivisionRemainderInput('');
  }, [specSignature, layout.totalCols, layout.extraBlankWorkRows, layout.resultCells.length]);

  useEffect(() => {
    if (variant !== 'student') return;
    const prev = prevStudentAnswerRef.current;
    prevStudentAnswerRef.current = studentAnswer;

    if (!studentAnswer.trim()) {
      if (prev.trim()) {
        setCarryCells(Array(layout.totalCols).fill(''));
        setWorkGrid(
          Array.from({ length: Math.max(4, layout.extraBlankWorkRows) }, () =>
            Array(Math.max(4, layout.totalCols)).fill('')
          )
        );
        setResultInputCells(Array(Math.max(2, layout.resultCells.length)).fill(''));
        setDivisionRemainderInput('');
      }
      return;
    }

    const clean = studentAnswer.trim();
    const len = Math.max(2, layout.resultCells.length);
    if (layout.isDivision) {
      const remMatch = clean.match(/^(\S+?)\s*(?:\(|,?)\s*(?:resto|r\.?)\s*(\d+)\)?$/i);
      const quotPart = remMatch ? remMatch[1] : clean;
      const remPart = remMatch ? remMatch[2] : '';
      const next = Array(len).fill('');
      for (let i = 0; i < Math.min(quotPart.length, len); i++) {
        next[i] = quotPart[i];
      }
      setResultInputCells(next);
      setDivisionRemainderInput(remPart);
    }
  }, [variant, studentAnswer, layout.isDivision, layout.resultCells.length, layout.totalCols, layout.extraBlankWorkRows]);

  const cellSizeClass = isPrint
    ? 'h-7 w-7 text-xs'
    : 'h-8 w-8 sm:h-9 sm:w-9 text-sm';
  const carryHeightClass = isPrint ? 'h-5 w-7 text-[10px]' : 'h-6 w-8 sm:w-9 text-[11px]';
  const borderClass = isPrint ? 'border-slate-500' : 'border-slate-300';

  const assembleStandardResult = (cells: string[]): string => {
    return cells
      .map((val, idx) => (idx === commaColIdx ? ',' : val))
      .join('')
      .trim();
  };

  const handleResultCellChange = (idx: number, rawVal: string) => {
    const ch = rawVal.replace(/\s+/g, '').slice(-1);
    const next = [...resultInputCells];
    next[idx] = ch;
    setResultInputCells(next);

    if (layout.isDivision) {
      const quot = next.join('').trim();
      const rem = divisionRemainderInput.trim();
      onAnswerChange?.(rem ? `${quot} (resto ${rem})` : quot);
    } else {
      const assembled = assembleStandardResult(next);
      onAnswerChange?.(assembled);
    }
  };

  if (layout.isDivision) {
    const dividendStr = spec.emptyGrid ? '    ' : spec.operands[0] || '    ';
    const divisorStr = spec.emptyGrid ? '  ' : spec.operands[1] || '  ';
    const dividendChars = dividendStr.split('');
    const divisorChars = divisorStr.split('');
    const leftCols = Math.max(4, dividendChars.length);
    const rightCols = Math.max(3, divisorChars.length, layout.resultCells.length);
    const workRowsCount = Math.max(3, Math.min(5, leftCols));

    return (
      <div
        className={`mt-3 inline-block max-w-full overflow-x-auto rounded-lg border p-3 ${
          isPrint
            ? 'border-slate-400 bg-white'
            : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="inline-flex items-start font-mono tabular-nums normal-case">
          {/* Parte sinistra: Dividendo + quadretti per i resti parziali */}
          <div className="flex flex-col">
            <div className="flex">
              {Array.from({ length: leftCols }).map((_, cIdx) => (
                <div
                  key={`divd-${cIdx}`}
                  className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-white font-bold text-slate-900`}
                >
                  {dividendChars[cIdx] ?? ''}
                </div>
              ))}
            </div>

            {Array.from({ length: workRowsCount }).map((_, rIdx) => (
              <div key={`div-work-${rIdx}`} className="flex">
                {Array.from({ length: leftCols }).map((__, cIdx) => (
                  <div
                    key={`div-work-${rIdx}-${cIdx}`}
                    className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-white`}
                  >
                    {variant === 'student' ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        maxLength={1}
                        disabled={submitted}
                        aria-label={`Passaggio divisione riga ${rIdx + 1} colonna ${cIdx + 1}`}
                        value={workGrid[rIdx]?.[cIdx] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value.slice(-1);
                          setWorkGrid((prev) =>
                            prev.map((row, ri) =>
                              ri === rIdx
                                ? row.map((cell, ci) => (ci === cIdx ? val : cell))
                                : row
                            )
                          );
                        }}
                        className="h-full w-full bg-transparent text-center text-xs font-medium text-slate-700 focus:bg-blue-50 focus:outline-none disabled:text-slate-600"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Parte destra: Divisore / Quoziente */}
          <div className="flex flex-col border-l-2 border-slate-900">
            {/* Riga Divisore */}
            <div className="flex border-b-2 border-slate-900">
              {Array.from({ length: rightCols }).map((_, cIdx) => (
                <div
                  key={`divr-${cIdx}`}
                  className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-white font-bold text-slate-900`}
                >
                  {divisorChars[cIdx] ?? ''}
                </div>
              ))}
            </div>

            {/* Riga Quoziente */}
            <div className="flex">
              {Array.from({ length: rightCols }).map((_, cIdx) => {
                const solChar = layout.resultCells[cIdx] ?? '';
                if (variant === 'student') {
                  return (
                    <div
                      key={`quot-${cIdx}`}
                      className={`${cellSizeClass} flex items-center justify-center border ${borderClass} ${
                        submitted && showSolution && solChar
                          ? 'bg-emerald-50 font-bold text-emerald-900'
                          : 'bg-white'
                      }`}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        maxLength={1}
                        disabled={submitted}
                        aria-label={`Cifra quoziente ${cIdx + 1}`}
                        value={
                          submitted && showSolution
                            ? solChar
                            : resultInputCells[cIdx] ?? ''
                        }
                        onChange={(e) => handleResultCellChange(cIdx, e.target.value)}
                        className="h-full w-full bg-transparent text-center font-bold text-blue-900 focus:bg-blue-50 focus:outline-none disabled:text-slate-800"
                      />
                    </div>
                  );
                }

                return (
                  <div
                    key={`quot-${cIdx}`}
                    className={`${cellSizeClass} flex items-center justify-center border ${borderClass} ${
                      shouldRevealSolution && solChar
                        ? 'bg-emerald-50 font-bold text-emerald-900'
                        : 'bg-white'
                    }`}
                  >
                    {shouldRevealSolution ? solChar : ''}
                  </div>
                );
              })}
            </div>

            {variant === 'student' && (
              <div className="mt-2 flex items-center gap-1.5 px-1">
                <span className="font-sans text-[11px] font-semibold text-slate-600">
                  Resto:
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={submitted}
                  aria-label="Resto della divisione"
                  value={
                    submitted && showSolution
                      ? spec.remainder || '0'
                      : divisionRemainderInput
                  }
                  onChange={(e) => {
                    const rem = e.target.value.replace(/[^\d]/g, '').slice(0, 4);
                    setDivisionRemainderInput(rem);
                    const quot = resultInputCells.join('').trim();
                    onAnswerChange?.(rem ? `${quot} (resto ${rem})` : quot);
                  }}
                  placeholder="0"
                  className="h-7 w-14 rounded border border-slate-300 bg-white px-1.5 text-center font-mono text-xs font-bold text-blue-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            )}

            {shouldRevealSolution &&
              spec.remainder &&
              spec.remainder !== '0' && (
                <div className="mt-1.5 px-1.5 text-[11px] font-semibold text-emerald-800">
                  Resto esatto: {spec.remainder}
                </div>
              )}
          </div>
        </div>

        {variant === 'student' && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 normal-case">
            <label className="text-xs font-semibold text-slate-700">
              Risultato:
            </label>
            <input
              type="text"
              disabled={submitted}
              value={studentAnswer}
              onChange={(e) => onAnswerChange?.(e.target.value)}
              placeholder={
                spec.remainder && spec.remainder !== '0'
                  ? 'Es. 24 (resto 3)'
                  : 'Scrivi il quoziente...'
              }
              className="w-48 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-100"
            />
          </div>
        )}
      </div>
    );
  }

  const showHeaders = spec.showPlaceHeaders !== false;

  return (
    <div
      className={`mt-3 inline-block max-w-full overflow-x-auto rounded-lg border p-3 ${
        isPrint
          ? 'border-slate-400 bg-white'
          : 'border-slate-200 bg-slate-50/60'
      }`}
    >
      <div className="inline-flex flex-col font-mono tabular-nums normal-case">
        {/* Intestazione valore posizionale (uk, h, da, u, d, c...) */}
        {showHeaders && (
          <div className="flex">
            {layout.placeHeaders.map((label, cIdx) => (
              <div
                key={`hdr-${cIdx}`}
                className={`${carryHeightClass} flex items-center justify-center border ${borderClass} bg-slate-100/90 font-sans font-bold ${getPlaceColorClass(
                  label,
                  isPrint
                )}`}
              >
                {label}
              </div>
            ))}
            <div
              className={`${carryHeightClass} flex items-center justify-center border border-transparent`}
            />
          </div>
        )}

        {/* Riga riporti / prestiti */}
        <div className="flex">
          {Array.from({ length: layout.totalCols }).map((_, cIdx) => (
            <div
              key={`carry-${cIdx}`}
              className={`${carryHeightClass} flex items-center justify-center border border-dashed ${borderClass} bg-white/80`}
            >
              {variant === 'student' ? (
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  disabled={submitted}
                  aria-label={`Riporto colonna ${cIdx + 1}`}
                  value={carryCells[cIdx] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value.slice(-2);
                    setCarryCells((prev) =>
                      prev.map((c, idx) => (idx === cIdx ? val : c))
                    );
                  }}
                  className="h-full w-full bg-transparent text-center text-[10px] font-semibold text-blue-700 focus:bg-blue-50 focus:outline-none"
                />
              ) : null}
            </div>
          ))}
          <div
            className={`${carryHeightClass} flex items-center justify-center text-[10px] text-slate-400`}
            title="Riga riporti / prestiti"
          />
        </div>

        {/* Righe degli operandi */}
        {layout.operandRows.map((row, rIdx) => (
          <div
            key={`op-row-${rIdx}`}
            className={`flex ${
              row.isLastOperand ? 'border-b-2 border-slate-900' : ''
            }`}
          >
            {row.cells.map((cell, cIdx) => (
              <div
                key={`op-${rIdx}-${cIdx}`}
                className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-white font-bold text-slate-900`}
              >
                {cell}
              </div>
            ))}
            <div
              className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-slate-50 font-bold text-slate-800`}
            >
              {row.operatorLabel}
            </div>
          </div>
        ))}

        {/* Prodotti parziali per moltiplicazioni a >= 2 cifre */}
        {layout.partialRows.length >= 2 && (
          <div className="flex flex-col border-b-2 border-slate-900">
            {layout.partialRows.map((pRow, pIdx) => (
              <div key={`partial-${pIdx}`} className="flex">
                {pRow.map((cell, cIdx) => (
                  <div
                    key={`p-${pIdx}-${cIdx}`}
                    className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-white font-medium text-slate-800`}
                  >
                    {variant === 'student' ? (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        disabled={submitted}
                        aria-label={`Prodotto parziale ${pIdx + 1} colonna ${cIdx + 1}`}
                        value={
                          submitted && showSolution
                            ? cell
                            : workGrid[pIdx]?.[cIdx] ?? ''
                        }
                        onChange={(e) => {
                          const val = e.target.value.slice(-1);
                          setWorkGrid((prev) =>
                            prev.map((row, ri) =>
                              ri === pIdx
                                ? row.map((item, ci) => (ci === cIdx ? val : item))
                                : row
                            )
                          );
                        }}
                        className="h-full w-full bg-transparent text-center text-xs font-semibold text-slate-700 focus:bg-blue-50 focus:outline-none"
                      />
                    ) : shouldRevealSolution ? (
                      cell
                    ) : (
                      ''
                    )}
                  </div>
                ))}
                <div
                  className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-slate-50 text-xs font-bold text-slate-600`}
                >
                  {pIdx === 0 ? '+' : pIdx === layout.partialRows.length - 1 ? '=' : ''}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Riga risultato finale */}
        <div className="flex">
          {layout.resultCells.map((solChar, cIdx) => {
            if (variant === 'student') {
              if (cIdx === commaColIdx) {
                return (
                  <div
                    key={`res-${cIdx}`}
                    className={`${cellSizeClass} flex items-center justify-center border ${borderClass} bg-amber-50/70 font-bold text-amber-800`}
                  >
                    ,
                  </div>
                );
              }
              return (
                <div
                  key={`res-${cIdx}`}
                  className={`${cellSizeClass} flex items-center justify-center border ${borderClass} ${
                    submitted && showSolution && solChar
                      ? 'bg-emerald-50 font-bold text-emerald-900'
                      : 'bg-white'
                  }`}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    maxLength={1}
                    disabled={!isInteractive}
                    aria-label={`Risultato colonna ${cIdx + 1}`}
                    value={
                      submitted && showSolution
                        ? solChar
                        : resultInputCells[cIdx] ?? ''
                    }
                    onChange={(e) => handleResultCellChange(cIdx, e.target.value)}
                    className="h-full w-full bg-transparent text-center font-bold text-blue-900 focus:bg-blue-50 focus:outline-none disabled:text-slate-900"
                  />
                </div>
              );
            }

            return (
              <div
                key={`res-${cIdx}`}
                className={`${cellSizeClass} flex items-center justify-center border ${borderClass} ${
                  shouldRevealSolution && solChar
                    ? 'bg-emerald-50 font-bold text-emerald-900'
                    : 'bg-white'
                }`}
              >
                {shouldRevealSolution ? solChar : cIdx === commaColIdx ? ',' : ''}
              </div>
            );
          })}
          <div
            className={`${cellSizeClass} flex items-center justify-center border border-transparent`}
          />
        </div>
      </div>

      {variant === 'student' && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 normal-case">
          <label className="text-xs font-semibold text-slate-700">
            Risultato:
          </label>
          <input
            type="text"
            inputMode="decimal"
            disabled={submitted}
            value={studentAnswer}
            onChange={(e) => {
              const val = e.target.value;
              onAnswerChange?.(val);
              const trimmed = val.trim();
              const len = Math.max(2, layout.resultCells.length);
              const next = Array(len).fill('');
              if (trimmed) {
                if (commaColIdx >= 0) {
                  const [intPart = '', decPart = ''] = trimmed.replace('.', ',').split(',');
                  for (let i = 0; i < intPart.length; i++) {
                    const targetIdx = commaColIdx - 1 - i;
                    if (targetIdx >= 0) next[targetIdx] = intPart[intPart.length - 1 - i];
                  }
                  for (let d = 0; d < decPart.length; d++) {
                    const targetIdx = commaColIdx + 1 + d;
                    if (targetIdx < len) next[targetIdx] = decPart[d];
                  }
                } else {
                  const start = Math.max(0, len - trimmed.length);
                  for (let i = 0; i < Math.min(trimmed.length, len); i++) {
                    next[start + i] = trimmed[trimmed.length - Math.min(trimmed.length, len) + i];
                  }
                }
              }
              setResultInputCells(next);
            }}
            placeholder="Scrivi il risultato..."
            className="w-40 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-100"
          />
        </div>
      )}
    </div>
  );
};
