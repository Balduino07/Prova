import type { QuizDocument } from '../types.ts';
import {
  buildColumnGridLayout,
  resolveColumnCalculationSpec,
} from './columnMath.ts';

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function keepStandaloneMediaUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('blob:')) return '';
  if (
    trimmed.startsWith('/api/') ||
    trimmed.includes('ais-dev-') ||
    trimmed.includes('localhost:') ||
    trimmed.includes('127.0.0.1:')
  ) {
    return '';
  }
  return trimmed;
}

export interface StandaloneHtmlOptions {
  landingFirst?: boolean;
  formId?: string;
  fallbackModuleUrl?: string;
  firestoreProjectId?: string;
  firestoreDatabaseId?: string;
}

function buildQuizPayloadForStandalone(
  quiz: QuizDocument,
  teacherEmail = ''
) {
  const preparedQuestions = quiz.questions.map((q) => {
    if (q.type !== 'column_calculation') {
      return {
        ...q,
        columnLayout: null,
      };
    }
    const spec = resolveColumnCalculationSpec(q);
    const layout = buildColumnGridLayout(spec);
    return {
      ...q,
      columnCalculation: spec,
      columnLayout: layout,
    };
  });

  return {
    title: quiz.title || 'Verifica Didattica',
    instructions:
      quiz.instructions ||
      'Leggi con attenzione ogni domanda. Tutte le domande (*) sono obbligatorie.',
    grade: quiz.grade || '',
    difficulty: quiz.difficulty || '',
    uppercaseMode: Boolean(quiz.uppercaseMode),
    coverImageUrl: keepStandaloneMediaUrl(quiz.coverImageUrl),
    teacherEmail: teacherEmail || 'Docente',
    questions: preparedQuestions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: Array.isArray(q.options) ? q.options : [],
      points: Math.max(0, Number(q.points) || 0),
      correctAnswerIndex:
        typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : null,
      correctAnswerText: q.correctAnswerText || '',
      explanation: q.explanation || '',
      required: q.required !== false,
      imageUrl: keepStandaloneMediaUrl(q.imageUrl),
      imageCaption: q.imageCaption || '',
      columnCalculation: q.columnCalculation || null,
      columnLayout: q.columnLayout || null,
    })),
  };
}

function renderStandaloneDocumentHtml(
  initialQuizPayload: ReturnType<typeof buildQuizPayloadForStandalone> | null,
  options: StandaloneHtmlOptions = {}
): string {
  const landingFirst = Boolean(options.landingFirst);
  const titleEsc = escapeHtml(
    initialQuizPayload?.title || 'Verifica Interattiva'
  );
  const configPayload = {
    landingFirst,
    formId: options.formId || '',
    fallbackModuleUrl: options.fallbackModuleUrl || '',
    firestoreProjectId: options.firestoreProjectId || '',
    firestoreDatabaseId: options.firestoreDatabaseId || '(default)',
  };

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titleEsc} — Verifica Interattiva</title>
  <style>
    :root {
      --bg: #f1f5f9;
      --card: #ffffff;
      --border: #cbd5e1;
      --text: #0f172a;
      --muted: #475569;
      --blue: #1d4ed8;
      --blue-soft: #eff6ff;
      --green: #15803d;
      --green-soft: #f0fdf4;
      --red: #b91c1c;
      --red-soft: #fef2f2;
      --amber: #92400e;
      --amber-soft: #fffbeb;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 24px 12px 56px;
    }
    .container { max-width: 740px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .uppercase { text-transform: uppercase; }
    .card {
      background: var(--card);
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .top-bar { height: 10px; background: var(--blue); }
    .top-bar-green { height: 10px; background: var(--green); }
    .pad { padding: 20px 22px; }
    .landing-pad { padding: 28px 26px; }
    h1 { margin: 0; font-size: 1.45rem; line-height: 1.25; }
    .badge {
      display: inline-flex; align-items: center; gap: 6px;
      background: var(--green-soft); color: #166534; border: 1px solid #bbf7d0;
      border-radius: 8px; padding: 5px 10px; font-size: 0.76rem; font-weight: 700;
      margin-bottom: 14px;
    }
    .stats-row {
      display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px;
      font-size: 0.8rem; color: var(--muted);
    }
    .stat-box {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
      padding: 7px 12px; font-weight: 600; color: var(--text);
    }
    .landing-actions {
      margin-top: 22px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
    }
    .btn-launch {
      background: var(--blue); color: #fff; border: 0; border-radius: 12px;
      padding: 14px 24px; font-size: 1rem; font-weight: 700; cursor: pointer;
      display: inline-flex; align-items: center; gap: 8px;
      box-shadow: 0 2px 6px rgba(29, 78, 216, 0.24);
    }
    .btn-launch:hover { background: #1e40af; }
    .meta { font-size: 0.78rem; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .req-note { margin-top: 14px; padding-top: 10px; border-top: 1px solid #f1f5f9; font-size: 0.78rem; font-weight: 600; color: var(--red); }
    .field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; }
    label.field-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
    input.text-input, textarea.text-input {
      width: 100%;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 0.92rem;
      font-family: inherit;
    }
    input.text-input:focus, textarea.text-input:focus {
      outline: none;
      border-color: var(--blue);
      box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.14);
    }
    .q-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .q-title { font-size: 0.96rem; font-weight: 600; }
    .q-pts { font-size: 0.75rem; font-weight: 600; color: var(--muted); white-space: nowrap; }
    .options { margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
    .opt-row {
      display: flex; align-items: center; gap: 10px;
      border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px;
      cursor: pointer; font-size: 0.9rem; transition: background 0.12s;
    }
    .opt-row:hover { background: #f8fafc; }
    .opt-row.correct { border-color: #16a34a; background: var(--green-soft); color: #14532d; font-weight: 600; }
    .opt-row.wrong { border-color: #ef4444; background: var(--red-soft); color: #7f1d1d; }
    .grid-wrap {
      margin-top: 12px;
      display: inline-block;
      max-width: 100%;
      overflow-x: auto;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px;
      background: #f8fafc;
      text-transform: none;
    }
    .grid-table { display: inline-flex; flex-direction: column; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .grid-row { display: flex; align-items: center; }
    .cell {
      width: 36px; height: 36px;
      border: 1px solid var(--border);
      background: #fff;
      display: flex; align-items: center; justify-content: center;
      font-weight: 700; font-size: 0.95rem;
    }
    .cell-sm {
      width: 36px; height: 24px;
      border: 1px solid #cbd5e1;
      background: #fff;
      display: flex; align-items: center; justify-content: center;
      font-size: 0.72rem; font-weight: 700;
    }
    .cell-header { background: #f1f5f9; border-color: #cbd5e1; font-family: sans-serif; }
    .cell-carry { border-style: dashed; background: rgba(255,255,255,0.85); }
    .cell-op {
      width: 36px; height: 36px;
      border: 1px solid var(--border);
      background: #f8fafc;
      display: flex; align-items: center; justify-content: center;
      font-weight: 800; color: #1e293b;
    }
    .cell-op-empty { width: 36px; height: 36px; border: 1px solid transparent; }
    .cell-op-sm { width: 36px; height: 24px; border: 1px solid transparent; }
    .cell-comma { background: var(--amber-soft); color: var(--amber); border-color: #fcd34d; }
    .cell-sol { background: var(--green-soft); color: #14532d; border-color: #86efac; }
    .cell input, .cell-sm input {
      width: 100%; height: 100%; border: 0; background: transparent;
      text-align: center; font-family: inherit; font-weight: 700; font-size: 0.95rem;
      color: #1e3a8a; padding: 0;
    }
    .cell-sm input { font-size: 0.72rem; color: var(--blue); }
    .cell input:focus, .cell-sm input:focus { outline: 2px solid var(--blue); outline-offset: -2px; background: #eff6ff; }
    .row-border-bottom { border-bottom: 2px solid #0f172a; }
    .div-wrap { display: inline-flex; align-items: flex-start; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .div-right { border-left: 2px solid #0f172a; display: flex; flex-direction: column; }
    .div-divisor { border-bottom: 2px solid #0f172a; display: flex; }
    .resto-box { margin-top: 8px; padding: 0 4px; display: flex; align-items: center; gap: 6px; font-size: 0.75rem; font-weight: 700; color: var(--muted); font-family: sans-serif; }
    .resto-box input { width: 56px; height: 28px; border: 1px solid var(--border); border-radius: 6px; background: #fff; text-align: center; font-family: ui-monospace, monospace; font-weight: 700; color: #1e3a8a; }
    .place-u { color: #1d4ed8; } .place-da { color: #be123c; } .place-h { color: #047857; }
    .place-uk, .place-dak, .place-hk { color: #b45309; }
    .place-d, .place-c, .place-m { color: #6d28d9; }
    .feedback { margin-top: 12px; border-radius: 8px; padding: 10px 12px; font-size: 0.82rem; border: 1px solid #e2e8f0; background: #f8fafc; }
    .feedback.ok { border-color: #bbf7d0; background: var(--green-soft); color: #14532d; }
    .feedback.bad { border-color: #fecaca; background: var(--red-soft); color: #7f1d1d; }
    .actions { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
    .actions-group { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .btn {
      border: 0; border-radius: 10px; padding: 11px 20px; font-size: 0.9rem; font-weight: 700;
      cursor: pointer; display: inline-flex; align-items: center; gap: 8px; text-decoration: none;
    }
    .btn-primary { background: var(--blue); color: #fff; }
    .btn-primary:hover { background: #1e40af; }
    .btn-green { background: var(--green); color: #fff; }
    .btn-green:hover { background: #166534; }
    .btn-ghost { background: #fff; color: var(--muted); border: 1px solid var(--border); font-weight: 600; font-size: 0.82rem; padding: 8px 14px; }
    .score-banner {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
      border-color: #86efac;
    }
    .score-pill { background: var(--green-soft); color: #14532d; font-family: ui-monospace, monospace; font-size: 1.4rem; font-weight: 800; padding: 8px 16px; border-radius: 10px; }
    .error-box { background: var(--red-soft); border: 1px solid #fca5a5; color: #7f1d1d; padding: 10px 14px; border-radius: 10px; font-size: 0.85rem; }
    .media-img { margin-top: 12px; max-height: 260px; max-width: 100%; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; display: block; }
    @media print {
      body { background: #fff; padding: 0; }
      .actions, .btn-launch, .no-print { display: none !important; }
      .card { box-shadow: none; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div id="app" class="container">
    <div class="card">
      <div class="top-bar-green"></div>
      <div class="pad">
        <div class="badge">Verifica interattiva offline (&lt;18 OK)</div>
        <h1>${titleEsc}</h1>
        <p style="margin: 12px 0 8px; color: var(--muted);">
          Se vedi questa schermata dentro l’anteprima di Google Drive o Google Classroom, i file HTML interattivi non possono avviare le griglie dentro l’anteprima:
        </p>
        <ol style="margin: 8px 0 0; padding-left: 20px; font-size: 0.92rem;">
          <li>Tocca <strong>Scarica</strong> (icona in alto o menu ⋮).</li>
          <li>Apri il file scaricato con <strong>Chrome, Safari o Edge</strong> per svolgere subito la verifica con griglie a quadretti compilabili.</li>
        </ol>
      </div>
    </div>
  </div>
  <noscript></noscript>
  <script>
    const BOOT_CFG = ${safeJsonForScript(configPayload)};
    let QUIZ = ${safeJsonForScript(initialQuizPayload)};
    const state = {
      started: !BOOT_CFG.landingFirst,
      loading: !QUIZ,
      loadError: '',
      studentName: '',
      studentClass: '',
      answers: {},
      carryCells: {},
      workCells: {},
      remAnswers: {},
      resultCells: {},
      submitted: false,
      copiedSummary: false,
      errorMsg: ''
    };

    function esc(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function decodeFirestoreVal(val) {
      if (!val || typeof val !== 'object') return null;
      if ('stringValue' in val) return val.stringValue;
      if ('integerValue' in val) return Number(val.integerValue);
      if ('doubleValue' in val) return Number(val.doubleValue);
      if ('booleanValue' in val) return Boolean(val.booleanValue);
      if ('nullValue' in val) return null;
      if ('timestampValue' in val) return val.timestampValue;
      if ('arrayValue' in val) {
        const vals = (val.arrayValue && val.arrayValue.values) || [];
        return vals.map(decodeFirestoreVal);
      }
      if ('mapValue' in val) {
        const f = (val.mapValue && val.mapValue.fields) || {};
        const out = {};
        Object.keys(f).forEach((k) => { out[k] = decodeFirestoreVal(f[k]); });
        return out;
      }
      return null;
    }

    function decodeBase64UrlJson(encoded) {
      try {
        const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
        const bin = atob(padded);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return null;
      }
    }

    function buildFallbackColumnLayout(spec) {
      if (!spec) return null;
      const op = spec.operator || '+';
      const isDivision = op === ':';
      const operands = spec.emptyGrid ? ['', ''] : (Array.isArray(spec.operands) ? spec.operands : ['', '']);
      if (isDivision) {
        const res = String(spec.result || '');
        return {
          isDivision: true,
          resultCells: res ? res.split('') : ['', '', ''],
          totalCols: 4,
          extraBlankWorkRows: 4,
          placeHeaders: [],
          operandRows: [],
          partialRows: [],
          maxIntCols: 4,
          maxDecCols: 0
        };
      }
      const splitNum = (s) => {
        const clean = String(s || '').replace(/\\./g, ',').trim();
        const parts = clean.split(',');
        return { intP: parts[0] || '', decP: parts[1] || '' };
      };
      const allNums = operands.concat(spec.result ? [spec.result] : []);
      let maxIntCols = spec.emptyGrid ? 4 : 3;
      let maxDecCols = 0;
      allNums.forEach((n) => {
        const p = splitNum(n);
        if (p.intP.length > maxIntCols) maxIntCols = p.intP.length;
        if (p.decP.length > maxDecCols) maxDecCols = p.decP.length;
      });
      maxIntCols = Math.min(7, Math.max(spec.emptyGrid ? 4 : 2, maxIntCols));
      const intLabels = ['uM', 'hk', 'dak', 'uk', 'h', 'da', 'u'];
      const decLabels = ['d', 'c', 'm'];
      const placeHeaders = intLabels.slice(Math.max(0, intLabels.length - maxIntCols));
      if (maxDecCols > 0) {
        placeHeaders.push(',');
        for (let d = 0; d < maxDecCols; d++) placeHeaders.push(decLabels[d] || '');
      }
      const totalCols = placeHeaders.length;
      const alignCells = (numStr) => {
        const cells = Array(totalCols).fill('');
        if (spec.emptyGrid) return cells;
        const p = splitNum(numStr);
        for (let i = 0; i < p.intP.length; i++) {
          const idx = maxIntCols - 1 - i;
          if (idx >= 0) cells[idx] = p.intP[p.intP.length - 1 - i];
        }
        if (maxDecCols > 0) {
          cells[maxIntCols] = ',';
          for (let d = 0; d < p.decP.length; d++) {
            const idx = maxIntCols + 1 + d;
            if (idx < totalCols) cells[idx] = p.decP[d];
          }
        }
        return cells;
      };
      const operandRows = operands.map((opVal, idx) => ({
        cells: alignCells(opVal),
        operatorLabel: spec.emptyGrid && idx < operands.length - 1 ? '?' : (idx < operands.length - 1 ? op : '='),
        isLastOperand: idx === operands.length - 1
      }));
      const partialRows = [];
      if (!spec.emptyGrid && op === '×' && operands.length >= 2) {
        const op1Digits = String(operands[0] || '').replace(/[^\\d]/g, '');
        const op2Digits = String(operands[1] || '').replace(/[^\\d]/g, '');
        if (op2Digits.length >= 2 && op1Digits) {
          const n1 = Number(op1Digits);
          if (Number.isFinite(n1)) {
            for (let s = 0; s < op2Digits.length; s++) {
              const d = Number(op2Digits[op2Digits.length - 1 - s]);
              const prod = String(n1 * d);
              const cells = Array(totalCols).fill('');
              for (let k = 0; k < prod.length; k++) {
                const targetIdx = maxIntCols - 1 - s - k;
                if (targetIdx >= 0) cells[targetIdx] = prod[prod.length - 1 - k];
              }
              partialRows.push(cells);
            }
          }
        }
      }
      return {
        isDivision: false,
        totalCols,
        maxIntCols,
        maxDecCols,
        placeHeaders,
        operandRows,
        partialRows,
        resultCells: alignCells(spec.result || ''),
        extraBlankWorkRows: partialRows.length >= 2 ? partialRows.length : 4
      };
    }

    function hydrateDynamicQuiz(rawQuiz, teacherLabel) {
      if (!rawQuiz || !Array.isArray(rawQuiz.questions)) return null;
      return {
        title: rawQuiz.title || 'Verifica Didattica',
        instructions: rawQuiz.instructions || 'Leggi con attenzione ogni domanda. Tutte le domande (*) sono obbligatorie.',
        grade: rawQuiz.grade || '',
        difficulty: rawQuiz.difficulty || '',
        uppercaseMode: Boolean(rawQuiz.uppercaseMode),
        coverImageUrl: rawQuiz.coverImageUrl || '',
        teacherEmail: teacherLabel || rawQuiz.teacherEmail || 'Docente',
        questions: rawQuiz.questions.map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          options: Array.isArray(q.options) ? q.options : [],
          points: Math.max(0, Number(q.points) || 0),
          correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : null,
          correctAnswerText: q.correctAnswerText || '',
          explanation: q.explanation || '',
          required: q.required !== false,
          imageUrl: q.imageUrl || '',
          imageCaption: q.imageCaption || '',
          columnCalculation: q.columnCalculation || null,
          columnLayout: q.columnLayout || (q.type === 'column_calculation' ? buildFallbackColumnLayout(q.columnCalculation) : null)
        }))
      };
    }

    async function loadQuizIfMissing() {
      if (QUIZ) return;
      const hash = window.location.hash || '';
      if (hash.startsWith('#m=')) {
        const decoded = decodeBase64UrlJson(hash.slice(3));
        if (decoded) {
          QUIZ = hydrateDynamicQuiz(decoded, decoded.teacherEmail);
          if (QUIZ) { state.loading = false; render(); return; }
        }
      }
      if (BOOT_CFG.formId) {
        try {
          const apiRes = await fetch('/api/forms/' + encodeURIComponent(BOOT_CFG.formId), { credentials: 'omit' });
          if (apiRes.ok) {
            const data = await apiRes.json();
            const hydrated = hydrateDynamicQuiz(data.quiz, data.teacherEmail);
            if (hydrated) { QUIZ = hydrated; state.loading = false; render(); return; }
          }
        } catch {}
        if (BOOT_CFG.firestoreProjectId) {
          try {
            const dbId = encodeURIComponent(BOOT_CFG.firestoreDatabaseId || '(default)');
            const fsUrl = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(BOOT_CFG.firestoreProjectId) + '/databases/' + dbId + '/documents/hostedForms/' + encodeURIComponent(BOOT_CFG.formId);
            const fsRes = await fetch(fsUrl, { credentials: 'omit' });
            if (fsRes.ok) {
              const docJson = await fsRes.json();
              const fields = docJson && docJson.fields;
              if (fields && fields.quiz) {
                const quizObj = decodeFirestoreVal(fields.quiz);
                const teacherLbl = fields.teacherLabel ? decodeFirestoreVal(fields.teacherLabel) : '';
                const hydrated = hydrateDynamicQuiz(quizObj, teacherLbl);
                if (hydrated) { QUIZ = hydrated; state.loading = false; render(); return; }
              }
            }
          } catch {}
        }
      }
      state.loading = false;
      state.loadError = 'Impossibile caricare la verifica in questa sessione.';
      render();
    }

    function normalizeMathAnswer(raw) {
      let s = String(raw ?? '').trim().toLowerCase();
      if (!s) return '';
      s = s.replace(/[()]/g, ' ');
      const remMatch = s.match(/^([\\d.,-]+)\\s*(?:,|;)?\\s*(?:resto|r\\.?)\\s*(\\d+)$/i);
      if (remMatch) {
        const q = remMatch[1].replace(/\\./g, ',').replace(/^(-?)0+(?=\\d)/, '$1');
        const r = String(Number(remMatch[2]));
        return r === '0' ? q : q + ' r ' + r;
      }
      s = s.replace(/\\./g, ',').replace(/\\s+/g, '');
      const numMatch = s.match(/^(-?)(\\d+(?:,\\d+)?)$/);
      if (numMatch) {
        let intP = numMatch[2].split(',')[0].replace(/^0+(?=\\d)/, '');
        let decP = numMatch[2].split(',')[1] || '';
        decP = decP.replace(/0+$/, '');
        return numMatch[1] + intP + (decP ? ',' + decP : '');
      }
      return s;
    }

    function isColumnCorrect(q) {
      const spec = q.columnCalculation || {};
      const expectedFull = normalizeMathAnswer(q.correctAnswerText);
      const expectedOnly = normalizeMathAnswer(spec.result || q.correctAnswerText);
      const actual = normalizeMathAnswer(state.answers[q.id] || '');
      if (!actual) return false;
      if (expectedFull && actual === expectedFull) return true;
      if (expectedOnly && actual === expectedOnly) return true;
      if (spec.operator === ':' && spec.remainder === '0') {
        return actual === normalizeMathAnswer(spec.result || '');
      }
      return false;
    }

    function placeClass(label) {
      return 'place-' + String(label || '').toLowerCase();
    }

    function renderColumnGrid(q) {
      const spec = q.columnCalculation;
      const layout = q.columnLayout;
      if (!spec || !layout) return '';
      const qid = q.id;
      const disabledAttr = state.submitted ? 'disabled' : '';

      if (layout.isDivision) {
        const divd = spec.emptyGrid ? '    ' : (spec.operands[0] || '    ');
        const divs = spec.emptyGrid ? '  ' : (spec.operands[1] || '  ');
        const leftCols = Math.max(4, divd.length);
        const rightCols = Math.max(3, divs.length, (layout.resultCells || []).length);
        const workRows = Math.max(3, Math.min(5, leftCols));
        const cells = state.resultCells[qid] || Array(rightCols).fill('');
        const workRowsData = state.workCells[qid] || [];
        const remVal = state.submitted
          ? (spec.remainder || state.remAnswers[qid] || '0')
          : (state.remAnswers[qid] || '');

        let html = '<div class="grid-wrap"><div class="div-wrap">';
        html += '<div>';
        html += '<div class="grid-row">';
        for (let c = 0; c < leftCols; c++) {
          html += '<div class="cell">' + esc(divd[c] || '') + '</div>';
        }
        html += '</div>';
        for (let r = 0; r < workRows; r++) {
          html += '<div class="grid-row">';
          for (let c = 0; c < leftCols; c++) {
            const wVal = (workRowsData[r] && workRowsData[r][c]) || '';
            html += '<div class="cell"><input maxlength="1" inputmode="decimal" data-work="' + qid + '" data-row="' + r + '" data-col="' + c + '" value="' + esc(wVal) + '" ' + disabledAttr + ' aria-label="Svolgimento divisione riga ' + (r + 1) + '" /></div>';
          }
          html += '</div>';
        }
        html += '</div>';

        html += '<div class="div-right">';
        html += '<div class="div-divisor">';
        for (let c = 0; c < rightCols; c++) {
          html += '<div class="cell">' + esc(divs[c] || '') + '</div>';
        }
        html += '</div>';
        html += '<div class="grid-row">';
        for (let c = 0; c < rightCols; c++) {
          const solChar = (layout.resultCells && layout.resultCells[c]) || '';
          const val = state.submitted && solChar ? solChar : (cells[c] || '');
          const cellCls = state.submitted && solChar ? 'cell cell-sol' : 'cell';
          html += '<div class="' + cellCls + '"><input maxlength="1" inputmode="decimal" data-div-res="' + qid + '" data-col="' + c + '" value="' + esc(val) + '" ' + disabledAttr + ' aria-label="Cifra quoziente ' + (c + 1) + '" /></div>';
        }
        html += '</div>';
        html += '<div class="resto-box"><span>Resto:</span><input maxlength="4" inputmode="numeric" data-div-rem="' + qid + '" value="' + esc(remVal) + '" ' + disabledAttr + ' placeholder="0" aria-label="Resto divisione" /></div>';
        html += '</div></div></div>';
        return html;
      }

      const totalCols = layout.totalCols || 4;
      const commaIdx = layout.maxDecCols > 0 && !spec.emptyGrid ? layout.maxIntCols : -1;
      const headers = Array.isArray(layout.placeHeaders) ? layout.placeHeaders : [];
      const cells = state.resultCells[qid] || Array(totalCols).fill('');
      const carries = state.carryCells[qid] || Array(totalCols).fill('');
      const workRowsData = state.workCells[qid] || [];

      let html = '<div class="grid-wrap"><div class="grid-table">';

      if (spec.showPlaceHeaders !== false && headers.length > 0) {
        html += '<div class="grid-row">';
        headers.forEach((lbl) => {
          html += '<div class="cell-sm cell-header ' + placeClass(lbl) + '">' + esc(lbl) + '</div>';
        });
        html += '<div class="cell-op-sm"></div></div>';
      }

      html += '<div class="grid-row">';
      for (let c = 0; c < totalCols; c++) {
        html += '<div class="cell-sm cell-carry"><input maxlength="2" inputmode="numeric" data-carry="' + qid + '" data-col="' + c + '" value="' + esc(carries[c] || '') + '" ' + disabledAttr + ' aria-label="Riporto colonna ' + (c + 1) + '" /></div>';
      }
      html += '<div class="cell-op-sm" title="Riga riporti / prestiti"></div></div>';

      (layout.operandRows || []).forEach((row) => {
        const rowCls = row.isLastOperand ? 'grid-row row-border-bottom' : 'grid-row';
        const opLbl = spec.emptyGrid && !row.isLastOperand ? '?' : (row.operatorLabel || '');
        html += '<div class="' + rowCls + '">';
        (row.cells || []).forEach((ch) => {
          html += '<div class="cell">' + esc(ch || '') + '</div>';
        });
        html += '<div class="cell-op">' + esc(opLbl) + '</div>';
        html += '</div>';
      });

      if (Array.isArray(layout.partialRows) && layout.partialRows.length >= 2) {
        layout.partialRows.forEach((pRow, pIdx) => {
          const isLastPartial = pIdx === layout.partialRows.length - 1;
          html += '<div class="' + (isLastPartial ? 'grid-row row-border-bottom' : 'grid-row') + '">';
          for (let c = 0; c < totalCols; c++) {
            const pSol = pRow[c] || '';
            const wVal = state.submitted ? pSol : ((workRowsData[pIdx] && workRowsData[pIdx][c]) || '');
            html += '<div class="cell"><input maxlength="1" inputmode="numeric" data-work="' + qid + '" data-row="' + pIdx + '" data-col="' + c + '" value="' + esc(wVal) + '" ' + disabledAttr + ' aria-label="Prodotto parziale ' + (pIdx + 1) + '" /></div>';
          }
          const opLbl = pIdx === 0 ? '+' : isLastPartial ? '=' : '';
          html += '<div class="cell-op" style="font-size:12px">' + opLbl + '</div></div>';
        });
      }

      html += '<div class="grid-row">';
      for (let c = 0; c < totalCols; c++) {
        if (c === commaIdx) {
          html += '<div class="cell cell-comma">,</div>';
        } else {
          const solChar = (layout.resultCells && layout.resultCells[c]) || '';
          const val = state.submitted && solChar ? solChar : (cells[c] || '');
          const cellCls = state.submitted && solChar ? 'cell cell-sol' : 'cell';
          html += '<div class="' + cellCls + '"><input maxlength="1" inputmode="decimal" data-std-res="' + qid + '" data-col="' + c + '" data-comma="' + commaIdx + '" value="' + esc(val) + '" ' + disabledAttr + ' aria-label="Cifra risultato colonna ' + (c + 1) + '" /></div>';
        }
      }
      html += '<div class="cell-op-empty"></div></div>';
      html += '</div></div>';
      return html;
    }

    function computeScore() {
      let max = 0, earned = 0;
      QUIZ.questions.forEach((q) => {
        const isAuto = q.type !== 'open' && !(q.type === 'column_calculation' && !q.correctAnswerText.trim());
        if (!isAuto) return;
        max += q.points;
        if (q.type === 'column_calculation') {
          if (isColumnCorrect(q)) earned += q.points;
        } else if (state.answers[q.id] === q.correctAnswerIndex) {
          earned += q.points;
        }
      });
      return { earned, max };
    }

    function buildSummaryText() {
      const score = computeScore();
      const lines = [
        QUIZ.title,
        'Alunno: ' + (state.studentName || '-') + (state.studentClass ? ' (' + state.studentClass + ')' : ''),
        'Punteggio: ' + score.earned + ' / ' + score.max + ' pt',
        '',
      ];
      QUIZ.questions.forEach((q, idx) => {
        let ans = '';
        if (q.type === 'column_calculation' || q.type === 'open') {
          ans = String(state.answers[q.id] || '-');
        } else {
          const optIdx = state.answers[q.id];
          ans = typeof optIdx === 'number' && q.options[optIdx] ? q.options[optIdx] : '-';
        }
        lines.push((idx + 1) + '. ' + q.prompt + ' -> Risposta: ' + ans);
      });
      return lines.join('\\n');
    }

    function renderLanding() {
      const app = document.getElementById('app');
      const upperClass = QUIZ.uppercaseMode ? 'uppercase' : '';
      const totalPts = QUIZ.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0);
      const gridCount = QUIZ.questions.filter((q) => q.type === 'column_calculation').length;

      let html = '<div class="meta"><span>Veri App · Pagina di Avvio Diretto</span><span>Docente: ' + esc(QUIZ.teacherEmail) + '</span></div>';
      html += '<div class="card ' + upperClass + '"><div class="top-bar-green"></div><div class="landing-pad">';
      html += '<div class="badge">Accesso diretto senza cookie né parametri URL</div>';
      html += '<h1>' + esc(QUIZ.title) + '</h1>';
      html += '<p style="margin:10px 0 0;color:#334155;font-size:0.95rem;">' + esc(QUIZ.instructions) + '</p>';
      html += '<div class="stats-row">';
      if (QUIZ.grade) html += '<div class="stat-box">' + esc(QUIZ.grade) + '</div>';
      html += '<div class="stat-box">' + QUIZ.questions.length + ' quesiti</div>';
      html += '<div class="stat-box">' + totalPts + ' punti totali</div>';
      if (gridCount > 0) html += '<div class="stat-box">' + gridCount + ' griglie a quadretti compilabili</div>';
      html += '</div>';
      html += '<div class="landing-actions">';
      html += '<button id="btn-start-quiz" class="btn-launch" type="button">Avvia Verifica Interattiva →</button>';
      if (BOOT_CFG.fallbackModuleUrl) {
        html += '<a class="btn btn-ghost" href="' + esc(BOOT_CFG.fallbackModuleUrl) + '">Apri modulo completo</a>';
      }
      html += '</div>';
      html += '</div></div>';
      app.innerHTML = html;

      const btnStart = document.getElementById('btn-start-quiz');
      if (btnStart) {
        btnStart.addEventListener('click', () => {
          state.started = true;
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }
    }

    function render() {
      const app = document.getElementById('app');
      if (state.loading) {
        app.innerHTML = '<div class="card pad"><div style="font-weight:700">Caricamento verifica in corso...</div><p style="margin:6px 0 0;color:#475569;font-size:0.9rem;">Preparazione della pagina autonoma senza dipendenze da cookie o URL complessi.</p></div>';
        return;
      }
      if (!QUIZ || state.loadError) {
        app.innerHTML = '<div class="card pad"><strong>Verifica non disponibile</strong><p style="margin:8px 0 0;color:#475569;font-size:0.9rem;">' + esc(state.loadError || 'Verifica non trovata.') + '</p></div>';
        return;
      }
      if (!state.started) {
        renderLanding();
        return;
      }

      const upperClass = QUIZ.uppercaseMode ? 'uppercase' : '';
      const score = computeScore();

      let html = '<div class="meta"><span>Veri App · Verifica Interattiva</span><span>Docente: ' + esc(QUIZ.teacherEmail) + '</span></div>';

      html += '<div class="card ' + upperClass + '"><div class="top-bar"></div><div class="pad">';
      html += '<h1>' + esc(QUIZ.title) + '</h1>';
      html += '<p style="margin:8px 0 0;color:#334155;font-size:0.92rem;">' + esc(QUIZ.instructions) + '</p>';
      if (QUIZ.coverImageUrl) {
        html += '<img class="media-img" src="' + esc(QUIZ.coverImageUrl) + '" alt="Illustrazione" />';
      }
      html += '<div class="req-note">* Indica una domanda obbligatoria</div>';
      html += '</div></div>';

      if (state.submitted) {
        html += '<div class="card pad score-banner"><div><div style="font-size:0.75rem;font-weight:700;color:#15803d;">Verifica completata</div><div style="font-size:1.15rem;font-weight:700;">Punteggio di ' + esc(state.studentName) + (state.studentClass ? ' (' + esc(state.studentClass) + ')' : '') + '</div></div><div class="score-pill">' + score.earned + ' / ' + score.max + ' pt</div></div>';
      }

      html += '<div class="card pad ' + upperClass + '"><div class="field-grid">';
      html += '<div><label class="field-label">Nome e Cognome <span style="color:#b91c1c">*</span></label><input id="inp-name" class="text-input" type="text" value="' + esc(state.studentName) + '" ' + (state.submitted ? 'disabled' : '') + ' placeholder="Es. Marco Rossi" /></div>';
      html += '<div><label class="field-label">Classe</label><input id="inp-class" class="text-input" type="text" value="' + esc(state.studentClass) + '" ' + (state.submitted ? 'disabled' : '') + ' placeholder="Es. Classe 5A" /></div>';
      html += '</div></div>';

      QUIZ.questions.forEach((q, idx) => {
        const isAuto = q.type !== 'open' && !(q.type === 'column_calculation' && !q.correctAnswerText.trim());
        html += '<div class="card pad ' + upperClass + '">';
        html += '<div class="q-header"><div class="q-title">' + (idx + 1) + '. ' + esc(q.prompt) + (q.required ? ' <span style="color:#b91c1c">*</span>' : '') + '</div><div class="q-pts">' + q.points + ' pt</div></div>';
        if (q.imageUrl) {
          html += '<img class="media-img" src="' + esc(q.imageUrl) + '" alt="' + esc(q.imageCaption || 'Immagine quesito') + '" />';
        }

        if (q.type === 'column_calculation') {
          html += renderColumnGrid(q);
          html += '<div style="margin-top:10px;"><label style="display:block;font-size:0.78rem;font-weight:600;color:#475569;margin-bottom:4px;">Risultato (compilato dai quadretti o scrivibile qui)</label>';
          html += '<input class="text-input" data-col-text="' + q.id + '" value="' + esc(state.answers[q.id] || '') + '" ' + (state.submitted ? 'disabled' : '') + ' placeholder="Scrivi nei quadretti o qui..." /></div>';
        } else if (q.type === 'open') {
          html += '<div style="margin-top:12px;"><textarea class="text-input" rows="3" data-open="' + q.id + '" ' + (state.submitted ? 'disabled' : '') + ' placeholder="Scrivi la tua risposta...">' + esc(state.answers[q.id] || '') + '</textarea></div>';
        } else {
          const opts = q.type === 'true_false' && (!q.options || !q.options.length) ? ['Vero', 'Falso'] : q.options;
          html += '<div class="options">';
          opts.forEach((opt, oIdx) => {
            const checked = state.answers[q.id] === oIdx;
            let cls = 'opt-row';
            if (state.submitted && isAuto) {
              if (oIdx === q.correctAnswerIndex) cls += ' correct';
              else if (checked) cls += ' wrong';
            }
            html += '<label class="' + cls + '"><input type="radio" name="q_' + q.id + '" data-mc="' + q.id + '" value="' + oIdx + '" ' + (checked ? 'checked' : '') + ' ' + (state.submitted ? 'disabled' : '') + ' /><span>' + esc(opt) + '</span></label>';
          });
          html += '</div>';
        }

        if (state.submitted) {
          if (q.type === 'column_calculation' && isAuto) {
            const ok = isColumnCorrect(q);
            html += '<div class="feedback ' + (ok ? 'ok' : 'bad') + '"><strong>' + (ok ? 'Calcolo esatto!' : 'La tua risposta: ' + esc(state.answers[q.id] || '-') + ' · Risultato atteso: ' + esc(q.correctAnswerText)) + '</strong>' + (q.explanation ? '<div style="margin-top:4px">' + esc(q.explanation) + '</div>' : '') + '</div>';
          } else if (q.type === 'open' && q.correctAnswerText) {
            html += '<div class="feedback"><strong>Risposta attesa:</strong> ' + esc(q.correctAnswerText) + (q.explanation ? '<div style="margin-top:4px">' + esc(q.explanation) + '</div>' : '') + '</div>';
          } else if (q.explanation) {
            const ok = state.answers[q.id] === q.correctAnswerIndex;
            html += '<div class="feedback ' + (ok ? 'ok' : 'bad') + '">' + esc(q.explanation) + '</div>';
          }
        }
        html += '</div>';
      });

      if (state.errorMsg) {
        html += '<div class="error-box">' + esc(state.errorMsg) + '</div>';
      }

      html += '<div class="actions">';
      if (!state.submitted) {
        html += '<button id="btn-submit" class="btn btn-primary" type="button">Invia e correggi verifica</button>';
        html += '<button id="btn-reset" class="btn btn-ghost" type="button">Cancella modulo</button>';
      } else {
        html += '<div class="actions-group">';
        html += '<button id="btn-print" class="btn btn-green" type="button">Stampa / Salva PDF</button>';
        html += '<button id="btn-copy-summary" class="btn btn-ghost" type="button">' + (state.copiedSummary ? 'Riepilogo copiato!' : 'Copia riepilogo per Classroom') + '</button>';
        html += '</div>';
        html += '<button id="btn-reset" class="btn btn-primary" type="button">Riprova verifica</button>';
      }
      html += '</div>';

      app.innerHTML = html;
      bindEvents();
    }

    function bindEvents() {
      const nameEl = document.getElementById('inp-name');
      if (nameEl) nameEl.addEventListener('input', (e) => { state.studentName = e.target.value; });
      const classEl = document.getElementById('inp-class');
      if (classEl) classEl.addEventListener('input', (e) => { state.studentClass = e.target.value; });

      document.querySelectorAll('[data-mc]').forEach((el) => {
        el.addEventListener('change', (e) => {
          state.answers[e.target.dataset.mc] = Number(e.target.value);
        });
      });

      document.querySelectorAll('[data-open]').forEach((el) => {
        el.addEventListener('input', (e) => {
          state.answers[e.target.dataset.open] = e.target.value;
        });
      });

      document.querySelectorAll('[data-carry]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.carry;
          const col = Number(e.target.dataset.col);
          if (!state.carryCells[qid]) state.carryCells[qid] = [];
          const val = String(e.target.value || '').slice(-2);
          e.target.value = val;
          state.carryCells[qid][col] = val;
        });
      });

      document.querySelectorAll('[data-work]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.work;
          const row = Number(e.target.dataset.row);
          const col = Number(e.target.dataset.col);
          if (!state.workCells[qid]) state.workCells[qid] = [];
          if (!state.workCells[qid][row]) state.workCells[qid][row] = [];
          const val = String(e.target.value || '').slice(-1);
          e.target.value = val;
          state.workCells[qid][row][col] = val;
        });
      });

      document.querySelectorAll('[data-col-text]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.colText;
          const val = e.target.value;
          state.answers[qid] = val;
          const q = QUIZ.questions.find((x) => x.id === qid);
          if (!q || !q.columnLayout) return;
          const layout = q.columnLayout;
          const trimmed = val.trim();
          if (layout.isDivision) {
            const remMatch = trimmed.match(/^(\\S+?)\\s*(?:\\(|,?\\s*)(?:resto|r\\.?)\\s*(\\d+)\\)?$/i);
            const quot = remMatch ? remMatch[1] : trimmed;
            const rem = remMatch ? remMatch[2] : '';
            const rightCols = Math.max(3, (layout.resultCells || []).length);
            const next = Array(rightCols).fill('');
            for (let i = 0; i < Math.min(quot.length, rightCols); i++) next[i] = quot[i];
            state.resultCells[qid] = next;
            state.remAnswers[qid] = rem;
            document.querySelectorAll('[data-div-res="' + qid + '"]').forEach((inp) => {
              inp.value = next[Number(inp.dataset.col)] || '';
            });
            const remInp = document.querySelector('[data-div-rem="' + qid + '"]');
            if (remInp) remInp.value = rem;
          } else {
            const total = layout.totalCols || 4;
            const commaIdx = layout.maxDecCols > 0 && q.columnCalculation && !q.columnCalculation.emptyGrid ? layout.maxIntCols : -1;
            const next = Array(total).fill('');
            if (trimmed) {
              if (commaIdx >= 0) {
                const parts = trimmed.replace('.', ',').split(',');
                const intP = parts[0] || '';
                const decP = parts[1] || '';
                for (let i = 0; i < intP.length; i++) {
                  const tIdx = commaIdx - 1 - i;
                  if (tIdx >= 0) next[tIdx] = intP[intP.length - 1 - i];
                }
                for (let d = 0; d < decP.length; d++) {
                  const tIdx = commaIdx + 1 + d;
                  if (tIdx < total) next[tIdx] = decP[d];
                }
              } else {
                const start = Math.max(0, total - trimmed.length);
                for (let i = 0; i < Math.min(trimmed.length, total); i++) {
                  next[start + i] = trimmed[trimmed.length - Math.min(trimmed.length, total) + i];
                }
              }
            }
            state.resultCells[qid] = next;
            document.querySelectorAll('[data-std-res="' + qid + '"]').forEach((inp) => {
              inp.value = next[Number(inp.dataset.col)] || '';
            });
          }
        });
      });

      document.querySelectorAll('[data-std-res]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.stdRes;
          const col = Number(e.target.dataset.col);
          const comma = Number(e.target.dataset.comma);
          const q = QUIZ.questions.find((x) => x.id === qid);
          const total = (q && q.columnLayout && q.columnLayout.totalCols) || 6;
          if (!state.resultCells[qid]) state.resultCells[qid] = Array(total).fill('');
          const ch = String(e.target.value || '').replace(/\\s+/g, '').slice(-1);
          e.target.value = ch;
          state.resultCells[qid][col] = ch;
          const assembled = state.resultCells[qid].map((v, i) => (i === comma ? ',' : v)).join('').trim();
          state.answers[qid] = assembled;
          const textInput = document.querySelector('[data-col-text="' + qid + '"]');
          if (textInput) textInput.value = assembled;
        });
      });

      document.querySelectorAll('[data-div-res]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.divRes;
          const col = Number(e.target.dataset.col);
          const q = QUIZ.questions.find((x) => x.id === qid);
          const rightCols = Math.max(3, (q && q.columnLayout && q.columnLayout.resultCells && q.columnLayout.resultCells.length) || 4);
          if (!state.resultCells[qid]) state.resultCells[qid] = Array(rightCols).fill('');
          const ch = String(e.target.value || '').replace(/\\s+/g, '').slice(-1);
          e.target.value = ch;
          state.resultCells[qid][col] = ch;
          const quot = state.resultCells[qid].join('').trim();
          const rem = (state.remAnswers[qid] || '').trim();
          const full = rem ? quot + ' (resto ' + rem + ')' : quot;
          state.answers[qid] = full;
          const textInput = document.querySelector('[data-col-text="' + qid + '"]');
          if (textInput) textInput.value = full;
        });
      });

      document.querySelectorAll('[data-div-rem]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const qid = e.target.dataset.divRem;
          const rem = String(e.target.value || '').replace(/[^\\d]/g, '');
          e.target.value = rem;
          state.remAnswers[qid] = rem;
          const quot = (state.resultCells[qid] || []).join('').trim();
          const full = rem ? quot + ' (resto ' + rem + ')' : quot;
          state.answers[qid] = full;
          const textInput = document.querySelector('[data-col-text="' + qid + '"]');
          if (textInput) textInput.value = full;
        });
      });

      const btnSubmit = document.getElementById('btn-submit');
      if (btnSubmit) {
        btnSubmit.addEventListener('click', () => {
          if (!state.studentName.trim()) {
            state.errorMsg = 'Inserisci Nome e Cognome prima di inviare la verifica.';
            render();
            return;
          }
          const missing = QUIZ.questions.filter((q) => {
            if (!q.required) return false;
            const v = state.answers[q.id];
            if (q.type === 'open' || q.type === 'column_calculation') {
              return typeof v !== 'string' || !v.trim();
            }
            return typeof v !== 'number';
          });
          if (missing.length > 0) {
            state.errorMsg = 'Completa tutte le domande obbligatorie (*): mancano ' + missing.length + ' risposte.';
            render();
            return;
          }
          state.errorMsg = '';
          state.submitted = true;
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }

      const btnReset = document.getElementById('btn-reset');
      if (btnReset) {
        btnReset.addEventListener('click', () => {
          state.answers = {};
          state.carryCells = {};
          state.workCells = {};
          state.remAnswers = {};
          state.resultCells = {};
          state.submitted = false;
          state.copiedSummary = false;
          state.errorMsg = '';
          render();
        });
      }

      const btnPrint = document.getElementById('btn-print');
      if (btnPrint) {
        btnPrint.addEventListener('click', () => window.print());
      }

      const btnCopySummary = document.getElementById('btn-copy-summary');
      if (btnCopySummary) {
        btnCopySummary.addEventListener('click', async () => {
          const text = buildSummaryText();
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(text);
            } else {
              const ta = document.createElement('textarea');
              ta.value = text;
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              document.body.removeChild(ta);
            }
            state.copiedSummary = true;
            render();
          } catch {
            // ignore
          }
        });
      }
    }

    render();
    if (!QUIZ) {
      loadQuizIfMissing();
    }
  </script>
</body>
</html>`;
}

export function buildStandaloneInteractiveHtml(
  quiz: QuizDocument,
  teacherEmail = ''
): string {
  const payload = buildQuizPayloadForStandalone(quiz, teacherEmail);
  return renderStandaloneDocumentHtml(payload, { landingFirst: false });
}

export function buildStandaloneLandingHtml(
  quiz: QuizDocument,
  teacherEmail = '',
  options: Omit<StandaloneHtmlOptions, 'landingFirst'> = {}
): string {
  const payload = buildQuizPayloadForStandalone(quiz, teacherEmail);
  return renderStandaloneDocumentHtml(payload, {
    ...options,
    landingFirst: true,
  });
}

export function buildStandaloneLandingShellHtml(
  formId: string,
  firestoreProjectId: string,
  firestoreDatabaseId: string,
  fallbackModuleUrl = ''
): string {
  return renderStandaloneDocumentHtml(null, {
    landingFirst: true,
    formId,
    fallbackModuleUrl,
    firestoreProjectId,
    firestoreDatabaseId,
  });
}
