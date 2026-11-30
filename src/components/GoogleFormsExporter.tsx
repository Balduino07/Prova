import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  GraduationCap,
  Loader2,
  LogOut,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  googleFormsLogout,
  googleFormsSignIn,
  initGoogleAuth,
} from '../lib/googleAuth.ts';
import { publishHostedFormToFirestore } from '../lib/firestoreQuizzes.ts';
import type { ExportedFormRecord, QuizDocument, TeacherAccount } from '../types.ts';
import {
  PUBLIC_ORIGIN_CHANGED_EVENT,
  buildDeterministicFormId,
  buildFallbackLandingUrl,
  buildGoogleClassroomShareUrl,
  buildHostedModuloShareLink,
  copyTextToClipboard,
  downloadTextFile,
  loadSavedPublicOrigin,
  saveHostedFormBackup,
  slugifyFilename,
} from '../utils/exporters.ts';
import { prepareQuizImagesForForms } from '../utils/media.ts';
import { buildStandaloneLandingHtml } from '../utils/standaloneHtmlExporter.ts';
import { HostedGoogleFormPage } from './HostedGoogleFormPage.tsx';

interface GoogleFormsExporterProps {
  quiz: QuizDocument;
  account: TeacherAccount;
}

export const GoogleFormsExporter: React.FC<GoogleFormsExporterProps> = ({
  quiz,
  account,
}) => {
  const [activeTab, setActiveTab] = useState<'auto' | 'script'>('auto');
  const [isCreating, setIsCreating] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() =>
    Boolean(getGoogleAccessToken())
  );
  const [exportedForm, setExportedForm] = useState<ExportedFormRecord | null>(null);
  const [appsScriptCode, setAppsScriptCode] = useState<string>('');
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showManualCopyUrl, setShowManualCopyUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const includeInteractiveDigitGrid = true;
  const [embeddedLocalForm, setEmbeddedLocalForm] = useState<{
    formId: string;
    quiz: QuizDocument;
    teacherEmail: string;
  } | null>(null);
  const [publicOriginState, setPublicOriginState] = useState<{
    origin: string;
    isDevHost: boolean;
    isPublicOriginLive: boolean;
  }>(() => {
    const saved = loadSavedPublicOrigin();
    const origin =
      saved || (typeof window !== 'undefined' ? window.location.origin : '');
    const hostname =
      typeof window !== 'undefined' ? window.location.hostname : '';
    const isDevHost =
      !saved &&
      (hostname.startsWith('ais-dev-') ||
        hostname === 'localhost' ||
        hostname === '127.0.0.1');
    return {
      origin,
      isDevHost,
      isPublicOriginLive: Boolean(saved) || (!isDevHost && origin.startsWith('https://')),
    };
  });

  useEffect(() => {
    let active = true;
    const refreshOrigin = () => {
      const saved = loadSavedPublicOrigin();
      if (saved) {
        if (active) {
          setPublicOriginState({
            origin: saved,
            isDevHost: false,
            isPublicOriginLive: true,
          });
        }
        return;
      }
      fetch('/api/public-share-origin')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          const fallbackOrigin =
            typeof window !== 'undefined' ? window.location.origin : '';
          setPublicOriginState({
            origin:
              data.isPublicOriginLive && data.publicOrigin
                ? data.publicOrigin
                : fallbackOrigin,
            isDevHost: Boolean(data.isDevHost),
            isPublicOriginLive: Boolean(data.isPublicOriginLive),
          });
        })
        .catch(() => {
          // keep defaults
        });
    };

    refreshOrigin();
    window.addEventListener(PUBLIC_ORIGIN_CHANGED_EVENT, refreshOrigin);
    return () => {
      active = false;
      window.removeEventListener(PUBLIC_ORIGIN_CHANGED_EVENT, refreshOrigin);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(true);
      },
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(getGoogleAccessToken()));
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    setExportedForm(null);
    let cancelled = false;
    prepareQuizImagesForForms(quiz)
      .then((preparedQuiz) =>
        fetch('/api/forms/script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            quiz: preparedQuiz,
            teacherEmail: googleUser?.email || account.email,
            includeInteractiveDigitGrid,
          }),
        })
      )
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.appsScriptCode) {
          setAppsScriptCode(data.appsScriptCode);
        }
      })
      .catch(() => {
        // silent fallback
      });
    return () => {
      cancelled = true;
    };
  }, [quiz, account.email, googleUser?.email, includeInteractiveDigitGrid]);

  const handleGoogleSignIn = async () => {
    setIsConnectingGoogle(true);
    setErrorMsg(null);
    try {
      const { user } = await googleFormsSignIn();
      setGoogleUser(user);
      setHasGoogleToken(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setErrorMsg('Accesso con Google annullato. Riprova per collegare il tuo account.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg(
          'Il browser ha bloccato la finestra di accesso Google. Consenti i popup per questo sito e riprova.'
        );
      } else {
        setErrorMsg(
          msg || 'Impossibile completare l’accesso con Google al momento.'
        );
      }
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleFormsLogout();
    setGoogleUser(null);
    setHasGoogleToken(false);
    setExportedForm(null);
  };

  const deterministicFormId = React.useMemo(
    () => buildDeterministicFormId(quiz),
    [quiz]
  );

  const destinationEmail = googleUser?.email || account.email;
  const resolvedOrigin =
    publicOriginState.origin ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  const instantWebUrl = React.useMemo(
    () =>
      buildHostedModuloShareLink(
        resolvedOrigin,
        deterministicFormId,
        quiz,
        destinationEmail
      ),
    [resolvedOrigin, deterministicFormId, quiz, destinationEmail]
  );

  const fallbackLandingUrl = React.useMemo(
    () => buildFallbackLandingUrl(resolvedOrigin, deterministicFormId),
    [resolvedOrigin, deterministicFormId]
  );

  const classroomShareUrl = React.useMemo(() => {
    const target =
      exportedForm && !exportedForm.isSimulatedLocal
        ? exportedForm.responderUrl
        : fallbackLandingUrl;
    return buildGoogleClassroomShareUrl(target, quiz.title);
  }, [exportedForm, fallbackLandingUrl, quiz.title]);

  useEffect(() => {
    saveHostedFormBackup(deterministicFormId, quiz, destinationEmail);
    void publishHostedFormToFirestore(
      deterministicFormId,
      quiz,
      destinationEmail || 'Docente'
    ).catch(() => {
      // ignore if user is not signed in with Firebase Auth
    });
    void fetch('/api/forms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quiz,
        teacherEmail: destinationEmail,
        mode: 'local',
        includeInteractiveDigitGrid,
        requestedFormId: deterministicFormId,
      }),
    }).catch(() => {
      // #m= hash link works independently
    });
  }, [deterministicFormId, quiz, destinationEmail, includeInteractiveDigitGrid]);

  const handleCreateGoogleForm = async () => {
    setIsCreating(true);
    setErrorMsg(null);
    try {
      let token = getGoogleAccessToken();
      let activeEmail = googleUser?.email || account.email;

      if (!token) {
        const authResult = await googleFormsSignIn();
        token = authResult.accessToken;
        activeEmail = authResult.user.email || activeEmail;
        setGoogleUser(authResult.user);
        setHasGoogleToken(true);
      }

      const preparedQuiz = await prepareQuizImagesForForms(quiz);

      const response = await fetch('/api/forms/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          quiz: preparedQuiz,
          teacherEmail: activeEmail,
          mode: 'google',
          includeInteractiveDigitGrid,
        }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          error?: string;
          requiresReauth?: boolean;
        };
        if (response.status === 401 || err.requiresReauth) {
          clearGoogleAccessToken();
          setHasGoogleToken(false);
        }
        throw new Error(err.error || 'Errore nella creazione del modulo Google.');
      }

      const data = (await response.json()) as ExportedFormRecord;
      setExportedForm(data);
      if (data.appsScriptCode) {
        setAppsScriptCode(data.appsScriptCode);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setErrorMsg('Accesso con Google annullato. Accedi con Google per creare il modulo.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg(
          'Il browser ha bloccato la finestra di accesso Google. Consenti i popup per questo sito oppure clicca prima su "Accedi con Google".'
        );
      } else {
        setErrorMsg(
          msg || 'Impossibile generare il modulo Google al momento.'
        );
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateLocalPreview = async (openModalImmediately = true) => {
    const activeEmail = googleUser?.email || account.email;
    const immediateUrl = buildHostedModuloShareLink(
      resolvedOrigin,
      deterministicFormId,
      quiz,
      activeEmail
    );
    saveHostedFormBackup(deterministicFormId, quiz, activeEmail);

    if (openModalImmediately) {
      setEmbeddedLocalForm({
        formId: deterministicFormId,
        quiz,
        teacherEmail: activeEmail,
      });
    }

    setErrorMsg(null);
    setShowManualCopyUrl(false);

    try {
      const preparedQuiz = await prepareQuizImagesForForms(quiz);
      const response = await fetch('/api/forms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quiz: preparedQuiz,
          teacherEmail: activeEmail,
          mode: 'local',
          includeInteractiveDigitGrid,
          requestedFormId: deterministicFormId,
        }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || 'Errore nella preparazione del modulo web.');
      }
      const data = (await response.json()) as ExportedFormRecord;
      saveHostedFormBackup(data.formId, preparedQuiz, activeEmail);
      void publishHostedFormToFirestore(
        data.formId,
        preparedQuiz,
        activeEmail || 'Docente'
      ).catch(() => {
        // ignore if user is not signed in with Firebase Auth
      });
      const selfContainedUrl = buildHostedModuloShareLink(
        resolvedOrigin,
        data.formId,
        preparedQuiz,
        activeEmail
      );
      setExportedForm({
        ...data,
        editUrl: selfContainedUrl,
        responderUrl: selfContainedUrl,
      });
      if (data.appsScriptCode) {
        setAppsScriptCode(data.appsScriptCode);
      }
      if (openModalImmediately) {
        setEmbeddedLocalForm({
          formId: data.formId,
          quiz: preparedQuiz,
          teacherEmail: activeEmail,
        });
      }
    } catch {
      setExportedForm({
        formId: deterministicFormId,
        title: quiz.title,
        editUrl: immediateUrl,
        responderUrl: immediateUrl,
        isSimulatedLocal: true,
        createdAt: new Date().toISOString(),
        appsScriptCode,
        apiPayloadPreview: {},
      });
    }
  };

  const handleCopyScript = async () => {
    if (!appsScriptCode) return;
    const ok = await copyTextToClipboard(appsScriptCode);
    if (ok) {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    }
  };

  const activeShareUrl = exportedForm?.responderUrl || instantWebUrl;

  const handleCopyLink = async () => {
    const targetUrl = activeShareUrl;
    if (!targetUrl) return;
    saveHostedFormBackup(deterministicFormId, quiz, destinationEmail);
    const ok = await copyTextToClipboard(targetUrl);
    if (ok) {
      setCopiedLink(true);
      setShowManualCopyUrl(false);
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      setShowManualCopyUrl(true);
    }
  };

  const handleDownloadStandaloneLandingHtml = () => {
    const html = buildStandaloneLandingHtml(quiz, destinationEmail, {
      formId: deterministicFormId,
    });
    const filename = `${slugifyFilename(quiz.topic || quiz.title, 'verifica')}_avvio_classroom.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
  };

  const totalAutoPoints = quiz.questions.reduce((acc, q) => acc + q.points, 0);

  const questionPhotosCount = quiz.questions.filter((q) =>
    Boolean(q.imageUrl?.trim())
  ).length;
  const totalPhotosCount =
    (quiz.coverImageUrl?.trim() ? 1 : 0) + questionPhotosCount;
  const columnGridsCount = quiz.questions.filter(
    (q) => q.type === 'column_calculation'
  ).length;

  const handleOpenAppsScriptWithCopy = async () => {
    setActiveTab('script');
    if (appsScriptCode) {
      const ok = await copyTextToClipboard(appsScriptCode);
      if (ok) {
        setCopiedScript(true);
        setTimeout(() => setCopiedScript(false), 3000);
      }
    }
  };

  return (
    <section
      id="esporta-moduli"
      aria-labelledby="export-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2
            id="export-heading"
            className="font-display text-xl font-bold text-slate-900"
          >
            Esportazione automatica in Google Moduli
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Modulo Quiz autovalutante con domande obbligatorie (*), chiavi di
            risposta e spiegazioni integrate.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('auto')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'auto'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Modulo Autovalutante
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('script')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'script'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alternativa Apps Script (.edu.it)
          </button>
        </div>
      </div>

      {activeTab === 'auto' ? (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-xs font-medium text-slate-500">
                Modalità Quiz
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                Autovalutazione attiva
              </div>
              <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                {totalAutoPoints} pt automatici configurati
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-xs font-medium text-slate-500">
                Vincolo risposte
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                Tutte obbligatorie (*)
              </div>
              <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                {quiz.questions.length} quesiti · Nome in Sezione 1
                {totalPhotosCount > 0 && (
                  <span className="font-semibold text-blue-700">
                    {' '}
                    · {totalPhotosCount}{' '}
                    {totalPhotosCount === 1 ? 'foto inclusa' : 'foto incluse'}
                  </span>
                )}
                {columnGridsCount > 0 && (
                  <span className="font-semibold text-sky-700">
                    {' '}
                    · {columnGridsCount}{' '}
                    {columnGridsCount === 1 ? 'griglia a quadretti' : 'griglie a quadretti'}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Account Google Moduli
                </span>
                {hasGoogleToken && (
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    title="Disconnetti account Google"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <LogOut className="h-3 w-3" />
                    <span>Cambia</span>
                  </button>
                )}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
                {destinationEmail}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                {hasGoogleToken ? (
                  <span className="font-medium text-emerald-700">
                    Collegato a Google Moduli
                  </span>
                ) : (
                  <span>Accesso Google richiesto alla creazione</span>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              {errorMsg}
            </div>
          )}

          {!exportedForm ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="max-w-xl">
                  <h3 className="text-base font-semibold text-slate-900">
                    Pronto per creare il modulo autovalutante su Google Moduli
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {hasGoogleToken
                      ? 'Il tuo account Google è collegato: clicca per generare il Google Modulo Quiz con domande, punteggi e spiegazioni.'
                      : 'Accedi con Google per creare il vero Google Modulo Quiz direttamente nel tuo account, oppure apri il Modulo Web interattivo.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!hasGoogleToken && (
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isConnectingGoogle || isCreating}
                      className="inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isConnectingGoogle ? (
                        <Loader2 className="h-4 w-4 animate-spin text-slate-600" />
                      ) : (
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                        </svg>
                      )}
                      <span>Accedi con Google</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCreateGoogleForm}
                    disabled={isCreating || isConnectingGoogle}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creazione modulo in corso...</span>
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="h-4 w-4" />
                        <span>Genera Google Modulo Quiz</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">
                    Modulo Web interattivo pronto da aprire sullo schermo o condividere:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCreateLocalPreview(true)}
                      disabled={isCreating}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>
                        {columnGridsCount > 0
                          ? 'Apri Modulo Web con griglie a quadretti compilabili'
                          : 'Apri Modulo Web'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Link copiato</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copia link</span>
                        </>
                      )}
                    </button>
                    <a
                      href={instantWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                    >
                      <span>Apri in un’altra scheda</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                {showManualCopyUrl && (
                  <input
                    type="text"
                    readOnly
                    value={activeShareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-700/30 bg-emerald-50/60 p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {exportedForm.isSimulatedLocal
                        ? 'Modulo Web con griglie a quadretti compilabili pronto'
                        : 'Verifica creata su Google Moduli'}
                    </h3>
                    <p className="mt-1 text-sm text-slate-700">
                      Il modulo autovalutante <strong>{exportedForm.title}</strong> è
                      stato configurato con chiavi di risposta, punteggi e spiegazioni
                      didattiche.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExportedForm(null)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Rigenera
                </button>
              </div>

              {exportedForm.warning && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 space-y-2">
                  <p>{exportedForm.warning}</p>
                  <button
                    type="button"
                    onClick={handleOpenAppsScriptWithCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-900 cursor-pointer"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Copia Apps Script con le griglie a quadretti incorporate →</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {exportedForm.isSimulatedLocal ? (
                  <button
                    type="button"
                    onClick={() =>
                      setEmbeddedLocalForm({
                        formId: exportedForm.formId,
                        quiz,
                        teacherEmail: destinationEmail,
                      })
                    }
                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Globe className="h-4 w-4" />
                    <span>Apri Modulo Web con griglie a quadretti compilabili</span>
                  </button>
                ) : (
                  <a
                    href={exportedForm.editUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Modifica in Google Moduli</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

                <a
                  href={exportedForm.responderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-white px-5 py-3.5 text-sm font-bold text-emerald-900 hover:bg-emerald-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {exportedForm.isSimulatedLocal
                      ? 'Apri in un’altra scheda'
                      : 'Link per gli Studenti'}
                  </span>
                  <ExternalLink className="h-4 w-4" />
                </a>

                {!exportedForm.isSimulatedLocal && (
                  <a
                    href={classroomShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <GraduationCap className="h-4 w-4" />
                    <span>Pubblica su Classroom (&lt;18 OK)</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" />
                      <span>Link copiato!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copia link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadStandaloneLandingHtml}
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-700 bg-white px-4 py-3.5 text-sm font-semibold text-blue-900 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Pagina di Avvio (.html &lt;18 OK)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('script')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Code2 className="h-4 w-4 text-blue-700" />
                  <span>Apps Script (.edu.it)</span>
                </button>
              </div>

              {showManualCopyUrl && exportedForm.responderUrl && (
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs space-y-1">
                  <div className="font-semibold text-slate-700">
                    Copia manualmente il collegamento:
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={exportedForm.responderUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <h3 className="font-semibold text-slate-900">
              Creazione diretta nel tuo Google Drive (zero restrizioni d’Istituto)
            </h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Se la console Google Workspace del tuo istituto (es.{' '}
              <span className="font-mono">@icsmontale.edu.it</span>) limita le app
              esterne, usa questo script ufficiale Google Apps Script: genera il
              vero Google Modulo autovalutante direttamente nel tuo Drive in 10
              secondi.
            </p>
            <ol className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <li className="rounded-md border border-slate-200 bg-white p-2.5">
                <span className="font-semibold text-slate-900">1. Copia il codice</span>
                <p className="mt-0.5 text-slate-600">
                  Premi &ldquo;Copia codice Apps Script&rdquo; qui sotto.
                </p>
              </li>
              <li className="rounded-md border border-slate-200 bg-white p-2.5">
                <span className="font-semibold text-slate-900">2. Apri Apps Script</span>
                <p className="mt-0.5 text-slate-600">
                  Accedi a script.google.com con il tuo account scuola.
                </p>
              </li>
              <li className="rounded-md border border-slate-200 bg-white p-2.5">
                <span className="font-semibold text-slate-900">3. Incolla e salva</span>
                <p className="mt-0.5 text-slate-600">
                  Sostituisci il testo in Codice.gs e salva (Ctrl+S).
                </p>
              </li>
              <li className="rounded-md border border-slate-200 bg-white p-2.5">
                <span className="font-semibold text-slate-900">4. Premi Esegui</span>
                <p className="mt-0.5 text-slate-600">
                  Il nuovo modulo appare subito nel tuo Google Drive.
                </p>
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedScript ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Codice copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copia codice Apps Script</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!appsScriptCode}
                onClick={() =>
                  downloadTextFile(
                    `${slugifyFilename(quiz.topic || quiz.title, 'verifica')}_moduli.gs`,
                    appsScriptCode,
                    'text/plain;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Scarica .gs</span>
              </button>
              <a
                href="https://script.google.com/home/projects/create"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!appsScriptCode) {
                    e.preventDefault();
                    return;
                  }
                  void handleCopyScript();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer ${
                  !appsScriptCode ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Copia codice e apri Apps Script</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <a
              href="https://script.google.com/home/projects/create"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              <span>Apri Google Apps Script</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <pre className="max-h-80 overflow-auto rounded-lg border border-slate-800 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{appsScriptCode || '// Caricamento script...'}</code>
          </pre>
        </div>
      )}
      {embeddedLocalForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modulo Web con griglie a quadretti compilabili"
          className="fixed inset-0 z-50 flex flex-col bg-slate-100"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Globe className="h-4 w-4 text-blue-700" />
              <span>Modulo Web Compilabile (griglie a quadretti interattive)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Link copiato</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copia link</span>
                  </>
                )}
              </button>
              <a
                href={activeShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
              >
                <span>Apri in un’altra scheda</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={handleDownloadStandaloneLandingHtml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Pagina di Avvio (.html · &lt;18 OK)</span>
              </button>
              <button
                type="button"
                onClick={() => setEmbeddedLocalForm(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Chiudi</span>
              </button>
            </div>
          </div>
          {showManualCopyUrl && (
            <div className="border-b border-slate-200 bg-amber-50 px-4 py-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-800">
                Seleziona e copia il link:
              </span>
              <input
                type="text"
                readOnly
                value={activeShareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-[220px] rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-800"
              />
            </div>
          )}
          <div className="flex-1 overflow-hidden">
            <HostedGoogleFormPage
              formId={embeddedLocalForm.formId}
              initialQuiz={embeddedLocalForm.quiz}
              initialTeacherEmail={embeddedLocalForm.teacherEmail}
              onCloseEmbedded={() => setEmbeddedLocalForm(null)}
            />
          </div>
        </div>
      )}
    </section>
  );
};
