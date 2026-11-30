import type { QuizDocument, QuizQuestion } from '../types.ts';
import {
  buildColumnGridLayout,
  formatColumnCalculationFormsText,
  resolveColumnCalculationSpec,
} from '../utils/columnMath.ts';
import { parseVideoUrl } from '../utils/media.ts';

const PLACE_VALUE_NAMES: Record<string, string> = {
  uM: 'Unità di milioni (uM)',
  hk: 'Centinaia di migliaia (hk)',
  dak: 'Decine di migliaia (dak)',
  uk: 'Migliaia (uk)',
  h: 'Centinaia (h)',
  da: 'Decine (da)',
  u: 'Unità (u)',
  d: 'Decimi (d)',
  c: 'Centesimi (c)',
  m: 'Millesimi (m)',
};

function buildInteractiveGridRowsForQuestion(q: QuizQuestion): string[] {
  const spec = resolveColumnCalculationSpec(q);
  const layout = buildColumnGridLayout(spec);

  if (layout.isDivision) {
    const cleanQuotient = (spec.result || '').split(',')[0].replace(/\D/g, '');
    const qLen = Math.max(2, Math.min(4, cleanQuotient.length || 2));
    const labels = ['uk', 'h', 'da', 'u'].slice(4 - qLen);
    const rows = labels.map(
      (lbl) => `Quoziente — ${PLACE_VALUE_NAMES[lbl] || lbl}`
    );
    if (spec.remainder && spec.remainder !== '0') {
      rows.push('Resto');
    }
    return rows;
  }

  const rows = layout.placeHeaders
    .filter((h) => h && h !== ',')
    .map((h) => PLACE_VALUE_NAMES[h] || h);
  return rows.length > 0
    ? rows
    : ['Migliaia (uk)', 'Centinaia (h)', 'Decine (da)', 'Unità (u)'];
}

function escapeGsString(value: string): string {
  return JSON.stringify(value ?? '')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function applyFormCase(value: string, uppercaseMode?: boolean): string {
  const safe = value ?? '';
  return uppercaseMode ? safe.toLocaleUpperCase('it-IT') : safe;
}

function isHttpUrl(url?: string): url is string {
  const trimmed = (url || '').trim();
  return /^https?:\/\//i.test(trimmed);
}

interface ParsedDataImage {
  mimeType: string;
  base64Data: string;
  ext: string;
}

function parseRasterDataImageUrl(url?: string): ParsedDataImage | null {
  const trimmed = (url || '').trim();
  const match = trimmed.match(
    /^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([a-z0-9+/=\s]+)$/i
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext =
    mimeType === 'image/jpeg'
      ? 'jpg'
      : mimeType === 'image/gif'
        ? 'gif'
        : mimeType === 'image/webp'
          ? 'webp'
          : 'png';
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;
  return { mimeType, base64Data, ext };
}

function appendAppsScriptImageBlock(
  lines: string[],
  varName: string,
  imageUrl: string | undefined,
  title: string,
  commentLabel: string
): boolean {
  const trimmed = (imageUrl || '').trim();
  if (!trimmed) return false;
  const safeTitle = sanitizeSingleLine(title, 'Immagine');

  const dataImg = parseRasterDataImageUrl(trimmed);
  if (dataImg) {
    if (dataImg.mimeType === 'image/webp') {
      lines.push(
        `  // ${commentLabel}: immagine WebP ignorata (Google Apps Script supporta PNG, JPEG e GIF)`
      );
      lines.push('');
      return false;
    }
    lines.push(`  // ${commentLabel} (immagine incorporata)`);
    lines.push('  try {');
    lines.push(
      `    var ${varName}Bytes = Utilities.base64Decode(${escapeGsString(dataImg.base64Data)});`
    );
    lines.push(
      `    var ${varName}Blob = Utilities.newBlob(${varName}Bytes, ${escapeGsString(dataImg.mimeType)}, ${escapeGsString(`${varName}.${dataImg.ext}`)});`
    );
    lines.push(`    var ${varName} = form.addImageItem();`);
    lines.push(`    ${varName}.setTitle(${escapeGsString(safeTitle)});`);
    lines.push(`    ${varName}.setImage(${varName}Blob);`);
    lines.push('  } catch (errImg) {');
    lines.push(`    Logger.log("Avviso immagine (${varName}): " + errImg);`);
    lines.push('  }');
    lines.push('');
    return true;
  }

  if (isHttpUrl(trimmed)) {
    lines.push(`  // ${commentLabel}`);
    lines.push('  try {');
    lines.push(
      `    var ${varName}Blob = UrlFetchApp.fetch(${escapeGsString(trimmed)}).getBlob();`
    );
    lines.push(`    var ${varName} = form.addImageItem();`);
    lines.push(`    ${varName}.setTitle(${escapeGsString(safeTitle)});`);
    lines.push(`    ${varName}.setImage(${varName}Blob);`);
    lines.push('  } catch (errImg) {');
    lines.push(`    Logger.log("Avviso immagine (${varName}): " + errImg);`);
    lines.push('  }');
    lines.push('');
    return true;
  }

  return false;
}

function sanitizeSingleLine(value: string, fallback = ''): string {
  const cleaned = (value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

function makeUniqueOptions(rawOptions: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawOptions) {
    const base = sanitizeSingleLine(raw, `Opzione ${result.length + 1}`);
    let candidate = base;
    let suffix = 2;
    while (seen.has(candidate)) {
      candidate = `${base} (${suffix})`;
      suffix += 1;
    }
    seen.add(candidate);
    result.push(candidate);
  }
  return result;
}

function resolveRawChoiceOptions(q: QuizQuestion): string[] {
  if (q.type === 'true_false') {
    return ['Vero', 'Falso'];
  }
  const source = Array.isArray(q.options) ? q.options : [];
  if (source.length >= 2) {
    return source;
  }
  if (source.length === 1) {
    return [source[0], 'Nessuna delle precedenti'];
  }
  return ['Opzione A', 'Opzione B', 'Opzione C', 'Opzione D'];
}

function resolveCorrectOptionIndex(
  q: QuizQuestion,
  rawOptions: string[],
  formattedOptions: string[]
): number {
  if (
    typeof q.correctAnswerIndex === 'number' &&
    Number.isInteger(q.correctAnswerIndex) &&
    q.correctAnswerIndex >= 0 &&
    q.correctAnswerIndex < formattedOptions.length
  ) {
    return q.correctAnswerIndex;
  }
  const target = (q.correctAnswerText || '').trim().toLocaleLowerCase('it-IT');
  if (target) {
    const rawMatch = rawOptions.findIndex(
      (opt) => (opt || '').trim().toLocaleLowerCase('it-IT') === target
    );
    if (rawMatch >= 0 && rawMatch < formattedOptions.length) {
      return rawMatch;
    }
    const fmtMatch = formattedOptions.findIndex(
      (opt) => opt.trim().toLocaleLowerCase('it-IT') === target
    );
    if (fmtMatch >= 0) {
      return fmtMatch;
    }
  }
  return 0;
}

function safePoints(points: number | undefined): number {
  const num = Number(points);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.round(num));
}

export function buildGoogleFormsApiPayload(
  quiz: QuizDocument,
  options?: { includeImages?: boolean; includeInteractiveDigitGrid?: boolean }
): {
  createBody: Record<string, unknown>;
  batchUpdateBody: Record<string, unknown>;
} {
  const includeImages = options?.includeImages !== false;
  const includeInteractiveDigitGrid =
    options?.includeInteractiveDigitGrid !== false;
  const c = (value: string) => applyFormCase(value, quiz.uppercaseMode);
  const titleText = sanitizeSingleLine(c(quiz.title), 'Verifica Didattica');

  const createBody = {
    info: {
      title: titleText,
      documentTitle: titleText,
    },
  };

  const requests: Record<string, unknown>[] = [
    {
      updateFormInfo: {
        info: {
          title: titleText,
          description: c(
            quiz.instructions ||
              'Leggi con attenzione ogni domanda prima di rispondere. Tutte le domande (*) sono obbligatorie.'
          ).trim(),
        },
        updateMask: 'title,description',
      },
    },
    {
      updateSettings: {
        settings: {
          quizSettings: {
            isQuiz: true,
          },
        },
        updateMask: 'quizSettings.isQuiz',
      },
    },
    {
      createItem: {
        item: {
          title: sanitizeSingleLine(
            c('Inserimento del proprio nome (Nome e Cognome)'),
            'Inserimento del proprio nome (Nome e Cognome)'
          ),
          questionItem: {
            question: {
              required: true,
              textQuestion: {
                paragraph: false,
              },
            },
          },
        },
        location: { index: 0 },
      },
    },
    {
      createItem: {
        item: {
          title: sanitizeSingleLine(
            c('Domande della verifica'),
            'Domande della verifica'
          ),
          pageBreakItem: {},
        },
        location: { index: 1 },
      },
    },
  ];

  let nextLocationIndex = 2;

  if (includeImages && isHttpUrl(quiz.coverImageUrl)) {
    requests.push({
      createItem: {
        item: {
          title: sanitizeSingleLine(
            c(`Illustrazione didattica: ${quiz.title}`),
            'Illustrazione della verifica'
          ),
          imageItem: {
            image: {
              sourceUri: quiz.coverImageUrl.trim(),
            },
          },
        },
        location: { index: nextLocationIndex++ },
      },
    });
  }

  quiz.questions.forEach((q: QuizQuestion, idx: number) => {
    if (includeImages && isHttpUrl(q.imageUrl)) {
      requests.push({
        createItem: {
          item: {
            title: sanitizeSingleLine(
              c(q.imageCaption?.trim() || `Immagine per la domanda ${idx + 1}`),
              `Immagine ${idx + 1}`
            ),
            imageItem: {
              image: {
                sourceUri: q.imageUrl.trim(),
              },
            },
          },
          location: { index: nextLocationIndex++ },
        },
      });
    }

    if (
      includeImages &&
      q.type === 'column_calculation' &&
      isHttpUrl(q.columnGridImageUrl)
    ) {
      requests.push({
        createItem: {
          item: {
            title: sanitizeSingleLine(
              c(`Griglia per il calcolo in colonna — Domanda ${idx + 1}`),
              `Griglia domanda ${idx + 1}`
            ),
            imageItem: {
              image: {
                sourceUri: q.columnGridImageUrl.trim(),
              },
            },
          },
          location: { index: nextLocationIndex++ },
        },
      });
    }

    const videoHint =
      q.videoUrl && isHttpUrl(q.videoUrl)
        ? `Video di riferimento${q.videoCaption ? ` (${q.videoCaption.trim()})` : ''}: ${q.videoUrl.trim()}`
        : undefined;

    const questionTitle = sanitizeSingleLine(
      c(`${idx + 1}. ${q.prompt}`),
      `Domanda ${idx + 1}`
    );

    if (q.type === 'open' || q.type === 'column_calculation') {
      const colSpec =
        q.type === 'column_calculation'
          ? resolveColumnCalculationSpec(q)
          : null;
      const columnGridText = colSpec
        ? formatColumnCalculationFormsText(colSpec)
        : '';

      if (q.type === 'column_calculation' && includeInteractiveDigitGrid) {
        const gridRows = buildInteractiveGridRowsForQuestion(q);
        const gridDescParts = [
          c('Seleziona la cifra (0–9) per ciascuna colonna posizionale del risultato:'),
          columnGridText,
        ].filter(Boolean);

        requests.push({
          createItem: {
            item: {
              title: sanitizeSingleLine(
                c(`${idx + 1}a. Griglia posizionale cifre — ${q.prompt}`),
                `Griglia domanda ${idx + 1}`
              ),
              ...(gridDescParts.length > 0
                ? { description: gridDescParts.join('\n') }
                : {}),
              questionGroupItem: {
                grid: {
                  columns: {
                    type: 'RADIO',
                    options: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map(
                      (val) => ({ value: val })
                    ),
                  },
                },
                questions: gridRows.map((rowTitle) => ({
                  rowQuestion: {
                    title: sanitizeSingleLine(c(rowTitle), rowTitle),
                  },
                })),
              },
            },
            location: { index: nextLocationIndex++ },
          },
        });
      }

      const descParts = [
        q.type === 'column_calculation'
          ? includeInteractiveDigitGrid
            ? c('Trascrivi qui il risultato completo calcolato nella griglia sopra per l’autovalutazione automatica:')
            : c('Esegui il calcolo in colonna sul quaderno o osserva lo schema qui sotto, poi scrivi il risultato finale:')
          : '',
        q.type === 'column_calculation' && !includeInteractiveDigitGrid
          ? columnGridText
          : '',
        q.type !== 'column_calculation' && q.suggestedRubric?.trim()
          ? c(`Criteri di valutazione (docente): ${q.suggestedRubric.trim()}`)
          : '',
        videoHint || '',
      ].filter(Boolean);

      const feedbackText = sanitizeSingleLine(
        c(
          q.type === 'column_calculation' && q.correctAnswerText?.trim()
            ? `Risultato atteso: ${q.correctAnswerText.trim()}. ${q.explanation || ''}`
            : q.explanation || q.correctAnswerText || ''
        ),
        'Risposta registrata per la valutazione del docente.'
      );

      const shortAnswerKeys: string[] = [];
      if (q.type === 'column_calculation' && colSpec && !colSpec.emptyGrid) {
        const baseAns = (colSpec.result || q.correctAnswerText || '').trim();
        if (baseAns) {
          shortAnswerKeys.push(baseAns);
          if (baseAns.includes(',')) {
            shortAnswerKeys.push(baseAns.replace(/,/g, '.'));
          }
          if (
            colSpec.operator === ':' &&
            colSpec.remainder &&
            colSpec.remainder !== '0'
          ) {
            shortAnswerKeys.push(`${baseAns} (resto ${colSpec.remainder})`);
            shortAnswerKeys.push(`${baseAns} resto ${colSpec.remainder}`);
            shortAnswerKeys.push(`${baseAns} r ${colSpec.remainder}`);
          }
        }
      }
      const uniqueShortAnswerKeys = Array.from(new Set(shortAnswerKeys)).slice(0, 5);

      const finalQuestionTitle =
        q.type === 'column_calculation' && includeInteractiveDigitGrid
          ? sanitizeSingleLine(
              c(`${idx + 1}b. Risultato finale: ${q.prompt}`),
              `Risultato domanda ${idx + 1}`
            )
          : questionTitle;

      requests.push({
        createItem: {
          item: {
            title: finalQuestionTitle,
            ...(descParts.length > 0 ? { description: descParts.join('\n') } : {}),
            questionItem: {
              question: {
                required: q.required !== false,
                grading: {
                  pointValue: safePoints(q.points),
                  ...(uniqueShortAnswerKeys.length > 0
                    ? {
                        correctAnswers: {
                          answers: uniqueShortAnswerKeys.map((val) => ({ value: val })),
                        },
                      }
                    : {}),
                  generalFeedback: {
                    text: feedbackText,
                  },
                },
                textQuestion: {
                  paragraph: q.type === 'open',
                },
              },
            },
          },
          location: { index: nextLocationIndex++ },
        },
      });
    } else {
      const rawOptions = resolveRawChoiceOptions(q);
      const formattedOptions = makeUniqueOptions(rawOptions.map((opt) => c(opt)));
      const correctIdx = resolveCorrectOptionIndex(q, rawOptions, formattedOptions);
      const correctValue = formattedOptions[correctIdx];
      const explanationSafe = (q.explanation || '').trim();
      const whenRightText = sanitizeSingleLine(
        c(explanationSafe ? `Esatto! ${explanationSafe}` : 'Esatto!'),
        'Esatto!'
      );
      const whenWrongText = sanitizeSingleLine(
        c(
          explanationSafe
            ? `Risposta corretta: ${correctValue}. ${explanationSafe}`
            : `Risposta corretta: ${correctValue}.`
        ),
        `Risposta corretta: ${correctValue}.`
      );

      requests.push({
        createItem: {
          item: {
            title: questionTitle,
            ...(videoHint ? { description: videoHint } : {}),
            questionItem: {
              question: {
                required: q.required !== false,
                grading: {
                  pointValue: safePoints(q.points),
                  correctAnswers: {
                    answers: [{ value: correctValue }],
                  },
                  whenRight: {
                    text: whenRightText,
                  },
                  whenWrong: {
                    text: whenWrongText,
                  },
                },
                choiceQuestion: {
                  type: 'RADIO',
                  options: formattedOptions.map((opt) => ({ value: opt })),
                  shuffle: false,
                },
              },
            },
          },
          location: { index: nextLocationIndex++ },
        },
      });
    }
  });

  return {
    createBody,
    batchUpdateBody: { requests },
  };
}

export function buildGoogleAppsScript(
  quiz: QuizDocument,
  _teacherEmail?: string,
  options?: { includeInteractiveDigitGrid?: boolean }
): string {
  const includeInteractiveDigitGrid =
    options?.includeInteractiveDigitGrid !== false;
  const c = (value: string) => applyFormCase(value, quiz.uppercaseMode);
  const lines: string[] = [];
  const formTitle = sanitizeSingleLine(c(quiz.title), 'Verifica Didattica');
  const instructionsSafe =
    (quiz.instructions || '').trim() ||
    'Leggi con attenzione ogni domanda prima di rispondere. Tutte le domande (*) sono obbligatorie.';
  const fullDesc = c(instructionsSafe).trim();

  lines.push('/**');
  lines.push(` * Veri App (di Balduino Montoneri)`);
  lines.push(
    ` * Script generato automaticamente per: ${formTitle.replace(/\*\//g, '* /')}`
  );
  lines.push(' * Istruzioni: incolla questo codice su https://script.google.com,');
  lines.push(' * salva il progetto ed esegui la funzione creaVerificaGoogleModuli().');
  lines.push(' */');
  lines.push('function creaVerificaGoogleModuli() {');
  lines.push(`  var form = FormApp.create(${escapeGsString(formTitle)});`);
  lines.push(`  form.setTitle(${escapeGsString(formTitle)});`);
  lines.push(`  form.setDescription(${escapeGsString(fullDesc)});`);
  lines.push('  form.setIsQuiz(true);');
  lines.push('  form.setShowLinkToRespondAgain(false);');
  lines.push('  form.setProgressBar(true);');
  lines.push('');
  lines.push('  // Inserimento attivo del proprio nome (Nome e Cognome) nella Sezione 1');
  lines.push('  form.addTextItem()');
  lines.push(
    `    .setTitle(${escapeGsString(sanitizeSingleLine(c('Inserimento del proprio nome (Nome e Cognome)'), 'Inserimento del proprio nome (Nome e Cognome)'))})`
  );
  lines.push('    .setRequired(true);');
  lines.push('');
  lines.push('  // Sezione 2: domande della verifica (mantiene fisso il nome in Sezione 1 anche con ordine casuale)');
  lines.push('  form.addPageBreakItem()');
  lines.push(
    `    .setTitle(${escapeGsString(sanitizeSingleLine(c('Domande della verifica'), 'Domande della verifica'))});`
  );
  lines.push('');

  if (quiz.coverImageUrl) {
    appendAppsScriptImageBlock(
      lines,
      'coverImgItem',
      quiz.coverImageUrl,
      c(`Illustrazione didattica: ${formTitle}`),
      'Illustrazione di copertina della verifica'
    );
  }

  quiz.questions.forEach((q: QuizQuestion, idx: number) => {
    const varName = `item${idx + 1}`;
    const qTitle = sanitizeSingleLine(c(`${idx + 1}. ${q.prompt}`), `Domanda ${idx + 1}`);
    const pts = safePoints(q.points);
    const isRequired = q.required !== false;

    if (q.imageUrl) {
      appendAppsScriptImageBlock(
        lines,
        `imgItem${idx + 1}`,
        q.imageUrl,
        c(q.imageCaption?.trim() || `Immagine domanda ${idx + 1}`),
        `Immagine allegata alla domanda ${idx + 1}`
      );
    }

    if (q.type === 'column_calculation' && q.columnGridImageUrl) {
      appendAppsScriptImageBlock(
        lines,
        `gridImgItem${idx + 1}`,
        q.columnGridImageUrl,
        c(`Griglia per il calcolo in colonna — Domanda ${idx + 1}`),
        `Griglia a quadretti per la domanda ${idx + 1}`
      );
    }

    const parsedVid = q.videoUrl ? parseVideoUrl(q.videoUrl) : null;
    let extraVideoHelp = '';
    if (parsedVid?.kind === 'youtube') {
      const vidVar = `vidItem${idx + 1}`;
      const vidTitle = sanitizeSingleLine(
        c(q.videoCaption?.trim() || `Video domanda ${idx + 1}`),
        `Video ${idx + 1}`
      );
      lines.push(`  // Video YouTube allegato alla domanda ${idx + 1}`);
      lines.push(`  var ${vidVar} = form.addVideoItem();`);
      lines.push(`  ${vidVar}.setTitle(${escapeGsString(vidTitle)});`);
      lines.push(`  ${vidVar}.setVideoUrl(${escapeGsString(parsedVid.watchUrl)});`);
    } else if (q.videoUrl && isHttpUrl(q.videoUrl)) {
      extraVideoHelp = `Video di riferimento: ${q.videoUrl.trim()}`;
    }

    if (q.type === 'open' || q.type === 'column_calculation') {
      const isColumn = q.type === 'column_calculation';
      const columnGridText = isColumn
        ? formatColumnCalculationFormsText(resolveColumnCalculationSpec(q))
        : '';

      if (isColumn && includeInteractiveDigitGrid) {
        const gridVar = `gridItem${idx + 1}`;
        const gridRows = buildInteractiveGridRowsForQuestion(q).map((r) => c(r));
        const gridTitle = sanitizeSingleLine(
          c(`${idx + 1}a. Griglia posizionale cifre — ${q.prompt}`),
          `Griglia domanda ${idx + 1}`
        );
        const gridHelp = [
          c('Seleziona la cifra (0–9) per ciascuna colonna posizionale del risultato:'),
          columnGridText,
        ]
          .filter(Boolean)
          .join('\n');
        lines.push(`  // Griglia interattiva posizionale (0–9) domanda ${idx + 1}`);
        lines.push(`  var ${gridVar} = form.addGridItem();`);
        lines.push(`  ${gridVar}.setTitle(${escapeGsString(gridTitle)});`);
        lines.push(`  ${gridVar}.setHelpText(${escapeGsString(gridHelp)});`);
        lines.push(
          `  ${gridVar}.setRows(${JSON.stringify(gridRows)});`
        );
        lines.push(
          `  ${gridVar}.setColumns(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);`
        );
        lines.push('');
      }

      const finalTitle =
        isColumn && includeInteractiveDigitGrid
          ? sanitizeSingleLine(
              c(`${idx + 1}b. Risultato finale: ${q.prompt}`),
              `Risultato domanda ${idx + 1}`
            )
          : qTitle;

      lines.push(
        `  // Domanda ${idx + 1}: ${isColumn ? 'Calcolo in colonna' : 'Risposta Aperta'}`
      );
      lines.push(
        `  var ${varName} = form.${isColumn ? 'addTextItem' : 'addParagraphTextItem'}();`
      );
      lines.push(`  ${varName}.setTitle(${escapeGsString(finalTitle)});`);
      const helpParts = [
        isColumn
          ? includeInteractiveDigitGrid
            ? c('Trascrivi qui il risultato completo calcolato nella griglia sopra:')
            : [
                c('Esegui il calcolo in colonna sul quaderno o osserva la griglia qui sotto, poi scrivi il risultato:'),
                columnGridText,
              ].join('\n')
          : q.suggestedRubric?.trim()
            ? c(`Spazio per risposta estesa. Criterio guida: ${q.suggestedRubric.trim()}`)
            : '',
        extraVideoHelp,
      ].filter(Boolean);
      if (helpParts.length > 0) {
        lines.push(
          `  ${varName}.setHelpText(${escapeGsString(helpParts.join('\n'))});`
        );
      }
      lines.push(`  ${varName}.setRequired(${isRequired});`);
      lines.push(`  ${varName}.setPoints(${pts});`);
      const openFeedback = isColumn
        ? [
            q.correctAnswerText?.trim()
              ? `Risultato atteso: ${q.correctAnswerText.trim()}`
              : '',
            q.explanation?.trim() || '',
          ]
            .filter(Boolean)
            .join(' — ')
        : (q.explanation || q.correctAnswerText || '').trim();
      if (openFeedback) {
        const feedbackTxt = sanitizeSingleLine(
          c(openFeedback),
          'Risposta registrata per la valutazione del docente.'
        );
        lines.push(
          `  ${varName}.setGeneralFeedback(FormApp.createFeedback().setText(${escapeGsString(feedbackTxt)}).build());`
        );
      }
      lines.push('');
    } else {
      const rawOptions = resolveRawChoiceOptions(q);
      const options = makeUniqueOptions(rawOptions.map((opt) => c(opt)));
      const correctIdx = resolveCorrectOptionIndex(q, rawOptions, options);
      const correctValue = options[correctIdx];
      const explanationSafe = (q.explanation || '').trim();
      const rightText = sanitizeSingleLine(
        c(explanationSafe ? `Esatto! ${explanationSafe}` : 'Esatto!'),
        'Esatto!'
      );
      const wrongText = sanitizeSingleLine(
        c(
          explanationSafe
            ? `Risposta esatta: ${correctValue}. ${explanationSafe}`
            : `Risposta esatta: ${correctValue}.`
        ),
        `Risposta esatta: ${correctValue}.`
      );

      lines.push(
        `  // Domanda ${idx + 1}: ${q.type === 'true_false' ? 'Vero/Falso' : 'Scelta Multipla'}`
      );
      lines.push(`  var ${varName} = form.addMultipleChoiceItem();`);
      lines.push(`  ${varName}.setTitle(${escapeGsString(qTitle)});`);
      if (extraVideoHelp) {
        lines.push(`  ${varName}.setHelpText(${escapeGsString(extraVideoHelp)});`);
      }
      lines.push(`  ${varName}.setRequired(${isRequired});`);
      lines.push(`  ${varName}.setPoints(${pts});`);
      lines.push(`  ${varName}.setChoices([`);
      options.forEach((opt, optIdx) => {
        const isCorrect = optIdx === correctIdx;
        const comma = optIdx < options.length - 1 ? ',' : '';
        lines.push(`    ${varName}.createChoice(${escapeGsString(opt)}, ${isCorrect})${comma}`);
      });
      lines.push('  ]);');
      lines.push(
        `  ${varName}.setFeedbackForCorrect(FormApp.createFeedback().setText(${escapeGsString(rightText)}).build());`
      );
      lines.push(
        `  ${varName}.setFeedbackForIncorrect(FormApp.createFeedback().setText(${escapeGsString(wrongText)}).build());`
      );
      lines.push('');
    }
  });

  lines.push('  Logger.log("Modulo creato con successo!");');
  lines.push('  Logger.log("Link Modifica (Docente): " + form.getEditUrl());');
  lines.push('  Logger.log("Link Compilazione (Studenti): " + form.getPublishedUrl());');
  lines.push('}');

  return lines.join('\n');
}
