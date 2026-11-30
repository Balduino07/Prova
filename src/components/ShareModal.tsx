import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  GraduationCap,
  Loader2,
  Lock,
  QrCode,
  Share2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { ExportedFormRecord, QuizDocument } from '../types.ts';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  googleFormsSignIn,
} from '../lib/googleAuth.ts';
import {
  loadHostedFormFromFirestore,
  publishHostedFormToFirestore,
} from '../lib/firestoreQuizzes.ts';
import { QrCodePanel, type QrLinkOption } from './QrCodePanel.tsx';
import {
  PUBLIC_ORIGIN_CHANGED_EVENT,
  buildDeterministicFormId,
  buildFallbackLandingUrl,
  buildGoogleClassroomShareUrl,
  buildHostedModuloShareLink,
  buildShareLink,
  copyTextToClipboard,
  downloadTextFile,
  extractSharedLinkInfo,
  hasOversizedInlineMediaForShare,
  loadSavedPublicOrigin,
  rewriteUrlOrigin,
  saveHostedFormBackup,
  savePublicOrigin,
  slugifyFilename,
} from '../utils/exporters.ts';
import { prepareQuizImagesForForms } from '../utils/media.ts';
import {
  buildStandaloneInteractiveHtml,
  buildStandaloneLandingHtml,
} from '../utils/standaloneHtmlExporter.ts';

interface ShareModalProps {
  isOpen: boolean;
  quiz: QuizDocument | null;
  teacherEmail?: string;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  quiz,
  teacherEmail = '',
  onClose,
}) => {
  const [shareTab, setShareTab] = useState<
    'students' | 'qr' | 'colleagues' | 'convert'
  >('students');
  const [qrSourceOption, setQrSourceOption] =
    useState<QrLinkOption['id']>('short');
  const [copiedStudent, setCopiedStudent] = useState(false);
  const [copiedFallback, setCopiedFallback] = useState(false);
  const [copiedTeacher, setCopiedTeacher] = useState(false);
  const [downloadedLanding, setDownloadedLanding] = useState(false);
  const [showManualStudentUrl, setShowManualStudentUrl] = useState(false);
  const [publicOriginState, setPublicOriginState] = useState<{
    origin: string;
    candidatePublicOrigin: string;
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
      candidatePublicOrigin: origin.replace('://ais-dev-', '://ais-pre-'),
      isDevHost,
      isPublicOriginLive: Boolean(saved) || (!isDevHost && origin.startsWith('https://')),
    };
  });

  // Converter tab state
  const [aisDevInput, setAisDevInput] = useState('');
  const lastAutoInputRef = React.useRef('');
  const [customOriginInput, setCustomOriginInput] = useState(() =>
    loadSavedPublicOrigin()
  );
  const [originProbeState, setOriginProbeState] = useState<{
    checking: boolean;
    ok?: boolean;
    message?: string;
  }>({ checking: false });
  const [resolvedFromRemote, setResolvedFromRemote] = useState<{
    formId: string;
    quiz: QuizDocument;
    teacherEmail: string;
  } | null>(null);
  const [isLoadingShortLink, setIsLoadingShortLink] = useState(false);
  const [isConvertingToGoogleForm, setIsConvertingToGoogleForm] = useState(false);
  const [convertedGoogleForm, setConvertedGoogleForm] =
    useState<ExportedFormRecord | null>(null);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [copiedConvertedUrl, setCopiedConvertedUrl] = useState(false);
  const [copiedGoogleFormUrl, setCopiedGoogleFormUrl] = useState(false);
  const [copiedAppsScript, setCopiedAppsScript] = useState(false);
  const [manualCopyNotice, setManualCopyNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const refreshOrigin = () => {
      const saved = loadSavedPublicOrigin();
      if (saved) {
        if (active) {
          setPublicOriginState((prev) => ({
            ...prev,
            origin: saved,
            isDevHost: false,
            isPublicOriginLive: true,
          }));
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
            candidatePublicOrigin:
              data.candidatePublicOrigin ||
              fallbackOrigin.replace('://ais-dev-', '://ais-pre-'),
            isDevHost: Boolean(data.isDevHost),
            isPublicOriginLive: Boolean(data.isPublicOriginLive),
          });
        })
        .catch(() => {
          // keep current defaults
        });
    };

    refreshOrigin();
    window.addEventListener(PUBLIC_ORIGIN_CHANGED_EVENT, refreshOrigin);
    return () => {
      active = false;
      window.removeEventListener(PUBLIC_ORIGIN_CHANGED_EVENT, refreshOrigin);
    };
  }, []);

  const studentFormId = useMemo(
    () => (quiz ? buildDeterministicFormId(quiz) : 'gm_verifica'),
    [quiz]
  );

  const resolvedOrigin =
    publicOriginState.origin ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  const studentShareUrl = useMemo(() => {
    if (!quiz) return '';
    return buildHostedModuloShareLink(
      resolvedOrigin,
      studentFormId,
      quiz,
      teacherEmail
    );
  }, [quiz, resolvedOrigin, studentFormId, teacherEmail]);

  const fallbackLandingUrl = useMemo(() => {
    if (!quiz) return '';
    return buildFallbackLandingUrl(resolvedOrigin, studentFormId);
  }, [quiz, resolvedOrigin, studentFormId]);

  const classroomShareUrl = useMemo(() => {
    if (!quiz || !fallbackLandingUrl) return '';
    return buildGoogleClassroomShareUrl(fallbackLandingUrl, quiz.title);
  }, [quiz, fallbackLandingUrl]);

  const teacherShareUrl = useMemo(() => {
    if (!quiz) return '';
    return buildShareLink(quiz);
  }, [quiz]);

  const hasOmittedInlineMedia = useMemo(() => {
    if (!quiz) return false;
    return hasOversizedInlineMediaForShare(quiz);
  }, [quiz]);

  useEffect(() => {
    if (!isOpen) {
      lastAutoInputRef.current = '';
      return;
    }
    if (!studentShareUrl) return;
    setAisDevInput((prev) => {
      if (!prev || prev === lastAutoInputRef.current) {
        lastAutoInputRef.current = studentShareUrl;
        return studentShareUrl;
      }
      return prev;
    });
  }, [isOpen, studentShareUrl]);

  useEffect(() => {
    if (!customOriginInput && publicOriginState.candidatePublicOrigin) {
      setCustomOriginInput(publicOriginState.candidatePublicOrigin);
    }
  }, [customOriginInput, publicOriginState.candidatePublicOrigin]);

  const parsedInputInfo = useMemo(
    () => extractSharedLinkInfo(aisDevInput),
    [aisDevInput]
  );

  useEffect(() => {
    setConvertedGoogleForm(null);
    setConvertError(null);
    setResolvedFromRemote(null);

    if (
      parsedInputInfo.quiz ||
      !parsedInputInfo.formId ||
      shareTab !== 'convert'
    ) {
      return;
    }

    let cancelled = false;
    setIsLoadingShortLink(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/forms/${encodeURIComponent(parsedInputInfo.formId)}`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            quiz?: QuizDocument;
            teacherEmail?: string;
          };
          if (!cancelled && data?.quiz && Array.isArray(data.quiz.questions)) {
            setResolvedFromRemote({
              formId: parsedInputInfo.formId,
              quiz: data.quiz,
              teacherEmail: data.teacherEmail || teacherEmail,
            });
            setIsLoadingShortLink(false);
            return;
          }
        }
      } catch {
        // try Firestore fallback
      }
      try {
        const cloud = await loadHostedFormFromFirestore(parsedInputInfo.formId);
        if (!cancelled && cloud?.quiz) {
          setResolvedFromRemote({
            formId: parsedInputInfo.formId,
            quiz: cloud.quiz,
            teacherEmail: cloud.teacherLabel || teacherEmail,
          });
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setIsLoadingShortLink(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [parsedInputInfo.formId, parsedInputInfo.quiz, shareTab, teacherEmail]);

  const ensureStudentBackupSaved = useCallback(() => {
    if (!quiz) return;
    saveHostedFormBackup(studentFormId, quiz, teacherEmail);
    void publishHostedFormToFirestore(
      studentFormId,
      quiz,
      teacherEmail || 'Docente'
    ).catch(() => {
      // ignore if user is not signed in with Firebase Auth
    });
    void fetch('/api/forms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quiz,
        teacherEmail,
        mode: 'local',
        includeInteractiveDigitGrid: true,
        requestedFormId: studentFormId,
      }),
    }).catch(() => {
      // #m= and standalone landing HTML work independently
    });
  }, [quiz, studentFormId, teacherEmail]);

  if (!isOpen || !quiz) return null;

  const isDevPreviewHost =
    publicOriginState.isDevHost && !publicOriginState.isPublicOriginLive;

  const convertedTargetQuiz: QuizDocument | null =
    parsedInputInfo.quiz ||
    (resolvedFromRemote?.formId === parsedInputInfo.formId
      ? resolvedFromRemote.quiz
      : null) ||
    (!aisDevInput.trim() ? quiz : null);

  const convertedTargetTeacherEmail =
    parsedInputInfo.teacherEmail ||
    resolvedFromRemote?.teacherEmail ||
    teacherEmail;

  const activeSavedPublicOrigin = loadSavedPublicOrigin();
  const verifiedPublicBase =
    activeSavedPublicOrigin ||
    (publicOriginState.isPublicOriginLive ? publicOriginState.origin : '');

  const rewrittenPublicUrl =
    verifiedPublicBase && aisDevInput.trim()
      ? parsedInputInfo.validUrl
        ? rewriteUrlOrigin(aisDevInput, verifiedPublicBase)
        : convertedTargetQuiz
          ? buildHostedModuloShareLink(
              verifiedPublicBase,
              parsedInputInfo.formId || studentFormId,
              convertedTargetQuiz,
              convertedTargetTeacherEmail
            )
          : ''
      : '';

  const handleCopyStudent = async () => {
    if (!studentShareUrl) return;
    ensureStudentBackupSaved();
    const ok = await copyTextToClipboard(studentShareUrl);
    if (ok) {
      setCopiedStudent(true);
      setShowManualStudentUrl(false);
      setTimeout(() => setCopiedStudent(false), 2500);
    } else {
      setShowManualStudentUrl(true);
    }
  };

  const handleCopyFallback = async () => {
    if (!fallbackLandingUrl) return;
    ensureStudentBackupSaved();
    const ok = await copyTextToClipboard(fallbackLandingUrl);
    if (ok) {
      setCopiedFallback(true);
      setTimeout(() => setCopiedFallback(false), 2500);
    }
  };

  const handleDownloadLandingHtml = () => {
    const html = buildStandaloneLandingHtml(quiz, teacherEmail, {
      formId: studentFormId,
    });
    const filename = `${slugifyFilename(quiz.topic || quiz.title, 'verifica')}_avvio_classroom.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
    setDownloadedLanding(true);
  };

  const handleCopyTeacher = async () => {
    const ok = await copyTextToClipboard(teacherShareUrl);
    if (ok) {
      setCopiedTeacher(true);
      setTimeout(() => setCopiedTeacher(false), 2500);
    }
  };

  const handleVerifyAndSavePublicOrigin = async () => {
    const candidate = customOriginInput.trim();
    if (!candidate) {
      setOriginProbeState({
        checking: false,
        ok: false,
        message: 'Incolla l’indirizzo pubblico HTTPS dell’app pubblicata.',
      });
      return;
    }
    setOriginProbeState({ checking: true });
    try {
      const res = await fetch(
        `/api/public-share-origin?customOrigin=${encodeURIComponent(candidate)}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        isPublicOriginLive?: boolean;
        publicOrigin?: string;
        error?: string;
      };
      if (!res.ok || !data.isPublicOriginLive || !data.publicOrigin) {
        setOriginProbeState({
          checking: false,
          ok: false,
          message:
            data.error ||
            'Questo indirizzo non risulta ancora accessibile pubblicamente.',
        });
        return;
      }
      const saved = savePublicOrigin(data.publicOrigin);
      setCustomOriginInput(saved);
      setPublicOriginState({
        origin: saved,
        candidatePublicOrigin: saved,
        isDevHost: false,
        isPublicOriginLive: true,
      });
      setOriginProbeState({
        checking: false,
        ok: true,
        message: `Dominio pubblico verificato e attivato: tutti i link ora usano ${saved}`,
      });
    } catch {
      setOriginProbeState({
        checking: false,
        ok: false,
        message: 'Errore di rete durante la verifica del dominio.',
      });
    }
  };

  const handleClearSavedPublicOrigin = () => {
    savePublicOrigin('');
    setOriginProbeState({ checking: false });
    setCustomOriginInput(publicOriginState.candidatePublicOrigin || '');
  };

  const handleDownloadConvertedHtml = () => {
    const targetQuiz = convertedTargetQuiz || quiz;
    const html = buildStandaloneInteractiveHtml(
      targetQuiz,
      convertedTargetTeacherEmail
    );
    const filename = `${slugifyFilename(targetQuiz.topic || targetQuiz.title, 'verifica')}_apribile.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
  };

  const handleConvertToGoogleForm = async () => {
    const targetQuiz = convertedTargetQuiz || quiz;
    setIsConvertingToGoogleForm(true);
    setConvertError(null);
    try {
      let token = getGoogleAccessToken();
      let activeEmail = convertedTargetTeacherEmail;
      if (!token) {
        const auth = await googleFormsSignIn();
        token = auth.accessToken;
        activeEmail = auth.user.email || activeEmail;
      }
      const preparedQuiz = await prepareQuizImagesForForms(targetQuiz);
      const res = await fetch('/api/forms/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          quiz: preparedQuiz,
          teacherEmail: activeEmail,
          mode: 'google',
          includeInteractiveDigitGrid: true,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {
          error?: string;
          requiresReauth?: boolean;
        };
        if (res.status === 401 || err.requiresReauth) {
          clearGoogleAccessToken();
        }
        throw new Error(
          err.error || 'Impossibile generare il Google Modulo Quiz.'
        );
      }
      const created = (await res.json()) as ExportedFormRecord;
      setConvertedGoogleForm(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        setConvertError('Accesso con Google annullato. Riprova per creare il modulo.');
      } else {
        setConvertError(
          msg || 'Errore nella conversione del link in Google Moduli.'
        );
      }
    } finally {
      setIsConvertingToGoogleForm(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-blue-700" />
            <h2
              id="share-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Condividi verifica
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi condivisione"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-5 pt-2.5 flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShareTab('students')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              shareTab === 'students'
                ? 'border-emerald-700 bg-white text-emerald-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Studenti &amp; Classroom</span>
          </button>
          <button
            type="button"
            onClick={() => {
              ensureStudentBackupSaved();
              setShareTab('qr');
            }}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              shareTab === 'qr'
                ? 'border-blue-700 bg-white text-blue-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Codice QR Aula</span>
          </button>
          <button
            type="button"
            onClick={() => setShareTab('convert')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              shareTab === 'convert'
                ? 'border-amber-700 bg-white text-amber-950'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Trasforma link ais-dev</span>
          </button>
          <button
            type="button"
            onClick={() => setShareTab('colleagues')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              shareTab === 'colleagues'
                ? 'border-blue-700 bg-white text-blue-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Colleghi Docenti</span>
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {shareTab === 'students' ? (
            <>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                <div className="font-semibold">
                  Modulo Web interattivo per gli studenti (dati in ancora #m=)
                </div>
                <p className="mt-1 leading-relaxed text-emerald-900">
                  I dati sono incorporati nell’ancora <span className="font-mono">#m=</span> per evitare errori su URL lunghi: gli alunni svolgono il modulo con griglie a quadretti compilabili, decimali e Resto.
                </p>
              </div>

              <div>
                <label
                  htmlFor="student-share-link-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Collegamento diretto per gli studenti (#m=)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="student-share-link-input"
                    type="text"
                    readOnly
                    value={studentShareUrl}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyStudent}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedStudent ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Copiato!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copia link</span>
                      </>
                    )}
                  </button>
                </div>
                {showManualStudentUrl && (
                  <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                    Seleziona il collegamento qui sopra e premi Ctrl+C (o Cmd+C).
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      ensureStudentBackupSaved();
                      setQrSourceOption('short');
                      setShareTab('qr');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Mostra QR Code per tablet</span>
                  </button>
                  <a
                    href={studentShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={ensureStudentBackupSaved}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                  >
                    <span>Apri in un’altra scheda</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {isDevPreviewHost && (
                    <button
                      type="button"
                      onClick={() => setShareTab('convert')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      <span>Trasforma link ais-dev in apribile</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Meccanismo di Fallback Classroom: Pagina di Avvio Autonoma senza parametri URL né cookie */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Fallback Google Classroom (Pagina di Avvio Autonoma senza parametri URL)
                    </div>
                    <p className="mt-1 text-[11px] text-slate-700 leading-relaxed">
                      Classroom e i browser senza cookie possono troncare i parametri <span className="font-mono">#m=</span>. Questo indirizzo breve (<span className="font-mono">/apri/...</span>) serve una pagina autonoma con pulsante diretto <strong>Avvia Verifica Interattiva</strong> priva di parametri complessi.
                      {isDevPreviewHost && (
                        <>
                          {' '}
                          <strong>Nota alunni &lt;18:</strong> su dominio di sviluppo (<span className="font-mono">ais-dev</span>) Google Workspace blocca i minori di 18 anni; per bypassarlo al 100% allega su Classroom il file <strong>Pagina di Avvio (.html)</strong> qui sotto oppure usa <strong>Trasforma link ais-dev</strong>.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={fallbackLandingUrl}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px] text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleCopyFallback}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedFallback ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Copiato</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copia breve</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadLandingHtml}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {downloadedLanding
                        ? 'Pagina di Avvio scaricata!'
                        : 'Scarica Pagina di Avvio (.html · <18 OK)'}
                    </span>
                  </button>
                  <a
                    href={fallbackLandingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={ensureStudentBackupSaved}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                  >
                    <span>Apri Pagina di Avvio</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={classroomShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={ensureStudentBackupSaved}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <GraduationCap className="h-3.5 w-3.5" />
                    <span>Pubblica su Classroom</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </>
          ) : shareTab === 'qr' ? (
            <QrCodePanel
              quizTitle={quiz.title}
              quizMeta={[
                quiz.grade,
                quiz.topic,
                `${quiz.questions.length} ${quiz.questions.length === 1 ? 'quesito' : 'quesiti'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
              options={[
                ...(fallbackLandingUrl
                  ? [
                      {
                        id: 'short' as const,
                        label: 'Link breve (/apri/...)',
                        description:
                          'Consigliato per la LIM: codice QR grande e immediato per la fotocamera dei tablet.',
                        url: fallbackLandingUrl,
                      },
                    ]
                  : []),
                ...(studentShareUrl
                  ? [
                      {
                        id: 'full' as const,
                        label: 'Link diretto (#m=)',
                        description:
                          'Contiene tutti i dati della verifica nell’ancora URL (disponibile quando il testo non supera il limite QR).',
                        url: studentShareUrl,
                      },
                    ]
                  : []),
                ...(convertedGoogleForm?.responderUrl || rewrittenPublicUrl
                  ? [
                      {
                        id: 'converted' as const,
                        label: convertedGoogleForm?.responderUrl
                          ? 'Link Google Moduli'
                          : 'Link URL Pubblico',
                        description:
                          'Collegamento generato nella scheda Trasforma link ais-dev, apribile anche da alunni <18.',
                        url:
                          convertedGoogleForm?.responderUrl ||
                          rewrittenPublicUrl,
                      },
                    ]
                  : []),
              ]}
              selectedOptionId={qrSourceOption}
              onSelectOption={setQrSourceOption}
              isDevPreviewHost={isDevPreviewHost}
              onEnsureBackedUp={ensureStudentBackupSaved}
            />
          ) : shareTab === 'convert' ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950">
                <div className="font-bold">
                  Convertitore collegamenti ais-dev → apribili per tutti (anche &lt;18)
                </div>
                <p className="mt-1 leading-relaxed text-amber-900">
                  I link che iniziano con <span className="font-mono">ais-dev</span> sono riservati all’anteprima sviluppatore di Google AI Studio e vengono bloccati da Google Workspace per gli alunni. Incolla qui un qualsiasi collegamento <span className="font-mono">ais-dev</span> per trasformarlo subito in una risorsa apribile.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ais-dev-converter-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Collegamento ais-dev da trasformare
                  </label>
                  {studentShareUrl && (
                    <button
                      type="button"
                      onClick={() => setAisDevInput(studentShareUrl)}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Usa collegamento della verifica attuale
                    </button>
                  )}
                </div>
                <textarea
                  id="ais-dev-converter-input"
                  rows={2}
                  value={aisDevInput}
                  onChange={(e) => setAisDevInput(e.target.value)}
                  placeholder="Incolla qui un link https://ais-dev-.../modulo/...#m=..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800 focus:border-blue-700 focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                  {isLoadingShortLink ? (
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Recupero dati verifica dal link breve...</span>
                    </span>
                  ) : convertedTargetQuiz ? (
                    <span className="font-semibold text-emerald-700">
                      Verifica riconosciuta: “{convertedTargetQuiz.title}” ({convertedTargetQuiz.questions.length} quesiti)
                    </span>
                  ) : (
                    <span className="text-rose-700">
                      Incolla un link completo #m= o un link breve /modulo/ /apri/ valido.
                    </span>
                  )}
                </div>
              </div>

              {/* Opzione 1: Google Moduli (<18 OK) + File HTML autonomo (<18 OK) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-emerald-950">
                    1. Trasforma in Link Google Moduli (&lt;18 OK)
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    Crea un link ufficiale <span className="font-mono">docs.google.com/forms/...</span> mai bloccato in Classroom. Nota: su <span className="font-mono">ais-dev</span> Google Moduli non può scaricare le immagini delle griglie a quadretti (usa le griglie 0–9 oppure l’opzione .html / URL pubblico).
                  </p>
                  <button
                    type="button"
                    disabled={isConvertingToGoogleForm || !convertedTargetQuiz}
                    onClick={() => void handleConvertToGoogleForm()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    {isConvertingToGoogleForm ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Generazione in corso...</span>
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="h-3.5 w-3.5" />
                        <span>Genera link Google Moduli apribile</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-blue-950">
                    2. Trasforma in Verifica Web .html (&lt;18 OK)
                  </div>
                  <p className="text-[11px] text-blue-900 leading-relaxed">
                    Converte il link in una pagina autonoma con tutte le griglie a quadretti compilabili, senza dipendere da alcun server.
                  </p>
                  <button
                    type="button"
                    disabled={!convertedTargetQuiz}
                    onClick={handleDownloadConvertedHtml}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Scarica Verifica Apribile (.html)</span>
                  </button>
                </div>
              </div>

              {convertError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                  {convertError}
                </div>
              )}

              {convertedGoogleForm && (
                <div className="rounded-xl border border-emerald-300 bg-white p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-emerald-900">
                    Link Google Moduli pronto (apribile da tutti gli alunni):
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={convertedGoogleForm.responderUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setManualCopyNotice(null);
                        const ok = await copyTextToClipboard(
                          convertedGoogleForm.responderUrl
                        );
                        if (ok) {
                          setCopiedGoogleFormUrl(true);
                          setTimeout(() => setCopiedGoogleFormUrl(false), 2500);
                        } else {
                          setManualCopyNotice('Seleziona il link Google Moduli sopra e premi Ctrl+C (o Cmd+C).');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      {copiedGoogleFormUrl ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Copiato!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copia</span>
                        </>
                      )}
                    </button>
                  </div>
                  {convertedGoogleForm.warning && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 space-y-2">
                      <p>{convertedGoogleForm.warning}</p>
                      {convertedGoogleForm.appsScriptCode && (
                        <button
                          type="button"
                          onClick={async () => {
                            setManualCopyNotice(null);
                            const ok = await copyTextToClipboard(
                              convertedGoogleForm.appsScriptCode
                            );
                            if (ok) {
                              setCopiedAppsScript(true);
                              setTimeout(() => setCopiedAppsScript(false), 2500);
                            } else {
                              setManualCopyNotice('Copia automatica bloccata dal browser: apri la sezione Apps Script (.edu.it) nella pagina per copiare o scaricare il file .gs.');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-900 cursor-pointer"
                        >
                          {copiedAppsScript ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Apps Script copiato! Incollalo su script.google.com</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copia Apps Script (con griglie PNG al 100%)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                  {manualCopyNotice && (
                    <p className="text-[11px] font-medium text-amber-800">
                      {manualCopyNotice}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={convertedGoogleForm.responderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                    >
                      <span>Apri modulo studenti</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={buildGoogleClassroomShareUrl(
                        convertedGoogleForm.responderUrl,
                        convertedGoogleForm.title
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <GraduationCap className="h-3.5 w-3.5" />
                      <span>Pubblica su Classroom</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setQrSourceOption('converted');
                        setShareTab('qr');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>QR Code</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Opzione 3: Dominio pubblico pubblicato (Cloud Run / Share App) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Globe className="h-3.5 w-3.5 text-blue-700" />
                    <span>3. Riscrivi su URL Pubblico (Cloud Run / App Pubblicata)</span>
                  </div>
                  {activeSavedPublicOrigin && (
                    <button
                      type="button"
                      onClick={handleClearSavedPublicOrigin}
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      Ripristina predefinito
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Dopo aver cliccato <strong>Deploy / Share App</strong> in AI Studio, incolla qui l’indirizzo pubblico HTTPS dell’app (non <span className="font-mono">ais-dev</span>): tutti i link del Modulo Web verranno convertiti automaticamente.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={customOriginInput}
                    onChange={(e) => setCustomOriginInput(e.target.value)}
                    placeholder="https://tua-app-pubblica.run.app"
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px] text-slate-800 focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={originProbeState.checking}
                    onClick={() => void handleVerifyAndSavePublicOrigin()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {originProbeState.checking ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Verifica...</span>
                      </>
                    ) : (
                      <span>Verifica e Applica</span>
                    )}
                  </button>
                </div>

                {originProbeState.message && (
                  <p
                    className={`text-[11px] font-medium ${
                      originProbeState.ok ? 'text-emerald-700' : 'text-amber-800'
                    }`}
                  >
                    {originProbeState.message}
                  </p>
                )}

                {rewrittenPublicUrl && (
                  <div className="rounded-lg border border-emerald-200 bg-white p-2.5 space-y-2">
                    <div className="text-[11px] font-semibold text-emerald-900">
                      Link Web convertito su dominio pubblico:
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={rewrittenPublicUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(rewrittenPublicUrl);
                          if (ok) {
                            setCopiedConvertedUrl(true);
                            setTimeout(() => setCopiedConvertedUrl(false), 2500);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        {copiedConvertedUrl ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Copiato!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copia</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={rewrittenPublicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-blue-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                      >
                        <span>Testa apertura</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={buildGoogleClassroomShareUrl(
                          rewrittenPublicUrl,
                          convertedTargetQuiz?.title || quiz.title
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <GraduationCap className="h-3 w-3" />
                        <span>Pubblica su Classroom</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setQrSourceOption('converted');
                          setShareTab('qr');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <QrCode className="h-3 w-3" />
                        <span>QR Code</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    Sessione personale protetta per colleghi docenti
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    Quando un collega docente apre questo link, riceve una copia personale della verifica per modificarla ed esportarla nel proprio Google Drive senza accedere ai tuoi dati.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="share-link-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Link diretto alla verifica condivisibile (solo docenti)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="share-link-input"
                    type="text"
                    readOnly
                    value={teacherShareUrl}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyTeacher}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedTeacher ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Copiato!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copia link</span>
                      </>
                    )}
                  </button>
                </div>
                {hasOmittedInlineMedia && (
                  <p className="mt-2 text-[11px] text-amber-800">
                    Nota: le immagini/video caricati localmente in formato pesante non sono inclusi nel link breve per garantirne il funzionamento; per mantenerli usa l’esportazione backup (.json) o Google Moduli.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end pt-1 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

