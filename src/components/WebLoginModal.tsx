import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { SourceDocumentPayload } from '../types.ts';

export interface WebLoginPendingState {
  url: string;
  loginUrl: string;
  siteName: string;
  authType?: 'basic' | 'form' | 'sso' | 'unknown';
  reason?: string;
  pendingAction: 'add' | 'quiz' | 'canvas';
}

export interface WebAccountSummary {
  id: string;
  name: string;
  email: string;
  badge: string;
  source: 'google' | 'teacher' | 'saved';
  hostname?: string;
}

interface SavedWebAccountEntry {
  id: string;
  name: string;
  email: string;
  hostname: string;
  savedAt: string;
}

const SAVED_WEB_ACCOUNTS_KEY = 'vg_saved_web_accounts_v1';

function loadSavedWebAccounts(): SavedWebAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_WEB_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedWebAccountEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedWebAccountEntry).email === 'string' &&
        typeof (item as SavedWebAccountEntry).id === 'string'
    );
  } catch {
    return [];
  }
}

function persistSavedWebAccounts(list: SavedWebAccountEntry[]): void {
  try {
    localStorage.setItem(SAVED_WEB_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}

function isGoogleServiceUrl(urlString: string): boolean {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return (
      host === 'google.com' ||
      host.endsWith('.google.com') ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function buildAccountAwareLoginUrl(baseUrl: string, email?: string | null): string {
  const cleanEmail = email?.trim();
  if (!cleanEmail || !isGoogleServiceUrl(baseUrl)) return baseUrl;
  try {
    const parsed = new URL(baseUrl);
    if (!parsed.searchParams.has('authuser')) {
      parsed.searchParams.set('authuser', cleanEmail);
    }
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

function getInitials(label: string): string {
  const parts = label
    .trim()
    .split(/[\s.@_-]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface WebLoginModalProps {
  pending: WebLoginPendingState | null;
  teacherAccount?: { name: string; email: string } | null;
  firebaseUserEmail?: string | null;
  firebaseUserName?: string | null;
  onPickGoogleAccount?: () => Promise<{
    email: string;
    displayName?: string | null;
  } | null>;
  onClose: () => void;
  onAuthenticatedDocument: (
    doc: SourceDocumentPayload,
    pendingAction: 'add' | 'quiz' | 'canvas'
  ) => void;
}

export const WebLoginModal: React.FC<WebLoginModalProps> = ({
  pending,
  teacherAccount = null,
  firebaseUserEmail = null,
  firebaseUserName = null,
  onPickGoogleAccount,
  onClose,
  onAuthenticatedDocument,
}) => {
  const [authTab, setAuthTab] = useState<'credentials' | 'browser'>('credentials');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedWebAccountEntry[]>([]);
  const [rememberAccount, setRememberAccount] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cookieHeader, setCookieHeader] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPickingGoogle, setIsPickingGoogle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pending) return;
    const loaded = loadSavedWebAccounts();
    setSavedAccounts(loaded);
    setAuthTab('credentials');
    setPassword('');
    setShowPassword(false);
    setCookieHeader('');
    setBearerToken('');
    setManualTitle('');
    setManualText('');
    setErrorMsg(null);
    setIsSubmitting(false);
    setIsPickingGoogle(false);
    setRememberAccount(true);

    const matchingSaved = loaded.find(
      (entry) =>
        entry.hostname.toLowerCase() === pending.siteName.toLowerCase()
    );
    const defaultEmail =
      matchingSaved?.email ||
      firebaseUserEmail ||
      teacherAccount?.email ||
      '';
    const defaultId = matchingSaved
      ? matchingSaved.id
      : firebaseUserEmail
        ? `google_${firebaseUserEmail.toLowerCase()}`
        : teacherAccount?.email
          ? `teacher_${teacherAccount.email.toLowerCase()}`
          : null;

    setSelectedAccountId(defaultId);
    setUsername(defaultEmail);
  }, [
    pending?.url,
    pending?.loginUrl,
    pending?.authType,
    pending?.siteName,
    firebaseUserEmail,
    teacherAccount?.email,
  ]);

  const accountOptions = useMemo<WebAccountSummary[]>(() => {
    if (!pending) return [];
    const list: WebAccountSummary[] = [];
    const seenEmails = new Set<string>();

    const pushIfNew = (item: WebAccountSummary) => {
      const key = item.email.trim().toLowerCase();
      if (!key || seenEmails.has(key)) return;
      seenEmails.add(key);
      list.push(item);
    };

    if (firebaseUserEmail) {
      pushIfNew({
        id: `google_${firebaseUserEmail.toLowerCase()}`,
        name: firebaseUserName || firebaseUserEmail.split('@')[0],
        email: firebaseUserEmail,
        badge: 'Account Google attivo',
        source: 'google',
      });
    }

    if (teacherAccount?.email) {
      pushIfNew({
        id: `teacher_${teacherAccount.email.toLowerCase()}`,
        name: teacherAccount.name || teacherAccount.email.split('@')[0],
        email: teacherAccount.email,
        badge: 'Profilo docente',
        source: 'teacher',
      });
    }

    const sortedSaved = [...savedAccounts].sort((a, b) => {
      const aMatch = a.hostname.toLowerCase() === pending.siteName.toLowerCase() ? 1 : 0;
      const bMatch = b.hostname.toLowerCase() === pending.siteName.toLowerCase() ? 1 : 0;
      return bMatch - aMatch;
    });

    for (const saved of sortedSaved) {
      pushIfNew({
        id: saved.id,
        name: saved.name || saved.email.split('@')[0],
        email: saved.email,
        badge:
          saved.hostname.toLowerCase() === pending.siteName.toLowerCase()
            ? `Salvato per ${saved.hostname}`
            : `Salvato (${saved.hostname})`,
        source: 'saved',
        hostname: saved.hostname,
      });
    }

    return list;
  }, [pending, firebaseUserEmail, firebaseUserName, teacherAccount, savedAccounts]);

  if (!pending) return null;

  const selectedAccount =
    accountOptions.find((acc) => acc.id === selectedAccountId) || null;
  const activeEmailForBrowser = selectedAccount?.email || username.trim() || null;
  const accountAwareLoginUrl = buildAccountAwareLoginUrl(
    pending.loginUrl,
    activeEmailForBrowser
  );
  const isGoogleOrSso =
    pending.authType === 'sso' || isGoogleServiceUrl(pending.loginUrl);

  const saveAccountIfRequested = (rawIdentifier: string, displayName?: string) => {
    const clean = rawIdentifier.trim();
    if (!rememberAccount || !clean) return;
    const isBuiltIn =
      clean.toLowerCase() === firebaseUserEmail?.toLowerCase() ||
      clean.toLowerCase() === teacherAccount?.email?.toLowerCase();
    if (isBuiltIn) return;

    const nextEntry: SavedWebAccountEntry = {
      id: `saved_${pending.siteName.toLowerCase()}_${clean.toLowerCase()}`,
      name: displayName?.trim() || clean.split('@')[0] || clean,
      email: clean,
      hostname: pending.siteName,
      savedAt: new Date().toISOString(),
    };
    const filtered = savedAccounts.filter(
      (entry) => entry.email.toLowerCase() !== clean.toLowerCase()
    );
    const updated = [nextEntry, ...filtered].slice(0, 12);
    setSavedAccounts(updated);
    persistSavedWebAccounts(updated);
  };

  const handleSelectAccountOption = (acc: WebAccountSummary) => {
    setSelectedAccountId(acc.id);
    setUsername(acc.email);
    setErrorMsg(null);
    if (!isGoogleOrSso) {
      window.setTimeout(() => passwordInputRef.current?.focus(), 40);
    }
  };

  const handleRemoveSavedAccount = (
    e: React.MouseEvent,
    accId: string
  ) => {
    e.stopPropagation();
    const updated = savedAccounts.filter((item) => item.id !== accId);
    setSavedAccounts(updated);
    persistSavedWebAccounts(updated);
    if (selectedAccountId === accId) {
      setSelectedAccountId(null);
      setUsername('');
    }
  };

  const handleChooseGoogleAccountClick = async () => {
    if (!onPickGoogleAccount || isPickingGoogle || isSubmitting) return;
    setErrorMsg(null);
    setIsPickingGoogle(true);
    try {
      const picked = await onPickGoogleAccount();
      if (!picked?.email) return;

      const googleId = `google_${picked.email.toLowerCase()}`;
      setSelectedAccountId(googleId);
      setUsername(picked.email);

      const entry: SavedWebAccountEntry = {
        id: `saved_google_${picked.email.toLowerCase()}`,
        name: picked.displayName || picked.email.split('@')[0],
        email: picked.email,
        hostname: pending.siteName,
        savedAt: new Date().toISOString(),
      };
      const updated = [
        entry,
        ...savedAccounts.filter(
          (item) => item.email.toLowerCase() !== picked.email.toLowerCase()
        ),
      ].slice(0, 12);
      setSavedAccounts(updated);
      persistSavedWebAccounts(updated);

      if (!isGoogleOrSso) {
        window.setTimeout(() => passwordInputRef.current?.focus(), 50);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (/popup-closed-by-user|cancelled-popup-request/i.test(rawMsg)) {
        setErrorMsg('Selezione dell’account Google annullata.');
      } else {
        setErrorMsg(
          rawMsg || 'Impossibile completare la selezione dell’account Google.'
        );
      }
    } finally {
      setIsPickingGoogle(false);
    }
  };

  const handleUseAnotherAccount = () => {
    setSelectedAccountId(null);
    setUsername('');
    setPassword('');
    setErrorMsg(null);
    window.setTimeout(() => usernameInputRef.current?.focus(), 40);
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const hasUserPass = Boolean(username.trim() && password);
    const hasTokenOrCookie = Boolean(cookieHeader.trim() || bearerToken.trim());
    if (!hasUserPass && !hasTokenOrCookie) {
      setErrorMsg(
        isGoogleOrSso
          ? 'Questo portale usa accesso Google/SSO: clicca "Apri con questo account nel browser" nella scheda "Accesso dal browser", oppure inserisci username e password se il portale li accetta.'
          : 'Inserisci username/email e password del portale, oppure espandi le opzioni avanzate.'
      );
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/source-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: pending.url,
          credentials: {
            username: username.trim() || undefined,
            password: password || undefined,
            cookieHeader: cookieHeader.trim() || undefined,
            bearerToken: bearerToken.trim() || undefined,
          },
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        document?: SourceDocumentPayload;
        error?: string;
        requiresLogin?: boolean;
      };
      if (!response.ok || !data.document) {
        throw new Error(
          data.error ||
            'Accesso non riuscito. Verifica le credenziali oppure usa la scheda "Accesso dal browser".'
        );
      }
      if (username.trim()) {
        saveAccountIfRequested(username.trim());
      }
      onAuthenticatedDocument(data.document, pending.pendingAction);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore durante l’accesso alla pagina web.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualBrowserImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanText = manualText.trim();
    if (cleanText.length < 40) {
      setErrorMsg(
        'Dopo aver effettuato l’accesso nel browser, copia e incolla almeno un paragrafo di testo della pagina (minimo 40 caratteri).'
      );
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/source-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: pending.url,
          manualContent: {
            title: manualTitle.trim() || undefined,
            text: cleanText,
          },
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        document?: SourceDocumentPayload;
        error?: string;
      };
      if (!response.ok || !data.document) {
        throw new Error(
          data.error || 'Impossibile importare il testo della pagina.'
        );
      }
      if (activeEmailForBrowser) {
        saveAccountIfRequested(activeEmailForBrowser);
      }
      onAuthenticatedDocument(data.document, pending.pendingAction);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore durante l’importazione del testo copiato.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const actionSummary =
    pending.pendingAction === 'quiz'
      ? 'Scegli un account o inserisci le credenziali per importare la pagina e generare la verifica.'
      : pending.pendingAction === 'canvas'
        ? 'Scegli un account o inserisci le credenziali per importare la pagina e creare l’attività.'
        : 'Scegli un account o inserisci le credenziali di accesso per importare questa pagina.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="web-login-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting && !isPickingGoogle) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="web-login-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Scegli un account o inserisci le credenziali
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{actionSummary}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting || isPickingGoogle}
            onClick={onClose}
            aria-label="Chiudi finestra di accesso"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Riepilogo URL protetto */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Globe className="h-3.5 w-3.5 text-blue-700 shrink-0" />
              <span className="truncate">{pending.siteName}</span>
            </div>
            <div className="mt-1 break-all font-mono text-[11px] text-slate-600">
              {pending.url}
            </div>
            {pending.reason && (
              <p className="mt-1.5 text-slate-700 leading-relaxed">
                {pending.reason}
              </p>
            )}
          </div>

          {/* Selettore metodo di accesso */}
          <div
            role="tablist"
            aria-label="Modalità di accesso alla pagina web"
            className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'credentials'}
              onClick={() => {
                setAuthTab('credentials');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authTab === 'credentials'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Account e credenziali</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'browser'}
              onClick={() => {
                setAuthTab('browser');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authTab === 'browser'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Accesso dal browser</span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
              <span>{errorMsg}</span>
            </div>
          )}

          {authTab === 'credentials' ? (
            <div className="space-y-4">
              {/* Sezione 1: Scegli un account */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <UserCheck className="h-3.5 w-3.5 text-blue-700" />
                    <span>Scegli un account</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleUseAnotherAccount}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    <UserPlus className="h-3 w-3" />
                    <span>Usa un altro account</span>
                  </button>
                </div>

                {accountOptions.length > 0 && (
                  <div className="space-y-1.5">
                    {accountOptions.map((acc) => {
                      const isSelected = selectedAccountId === acc.id;
                      return (
                        <div
                          key={acc.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelectAccountOption(acc)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectAccountOption(acc);
                            }
                          }}
                          className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-700 bg-blue-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                isSelected
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {getInitials(acc.name || acc.email)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-slate-900">
                                  {acc.name}
                                </span>
                                <span className="truncate text-[10px] font-medium text-slate-500">
                                  · {acc.badge}
                                </span>
                              </div>
                              <div className="truncate font-mono text-[11px] text-slate-600">
                                {acc.email}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {acc.source === 'saved' && (
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleRemoveSavedAccount(e, acc.id)
                                }
                                aria-label={`Rimuovi account ${acc.email}`}
                                title="Rimuovi dall'elenco"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isSelected && (
                              <CheckCircle2 className="h-4 w-4 text-blue-700" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {onPickGoogleAccount && (
                  <button
                    type="button"
                    disabled={isPickingGoogle || isSubmitting}
                    onClick={() => void handleChooseGoogleAccountClick()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {isPickingGoogle ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                        <span>Selezione account Google in corso...</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="h-3.5 w-3.5 text-blue-700" />
                        <span>Scegli un account Google</span>
                      </>
                    )}
                  </button>
                )}

                {isGoogleOrSso && activeEmailForBrowser && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
                    <span className="text-slate-700 min-w-0">
                      Portale SSO/Google rilevato per{' '}
                      <span className="font-semibold text-slate-900">
                        {activeEmailForBrowser}
                      </span>
                      :
                    </span>
                    <a
                      href={accountAwareLoginUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setAuthTab('browser')}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 shrink-0"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Apri con questo account</span>
                    </a>
                  </div>
                )}
              </div>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-500">
                  oppure inserisci le credenziali di accesso
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              {/* Sezione 2: Credenziali di accesso */}
              <form onSubmit={handleCredentialsSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="web-login-username"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Username o Email del portale
                  </label>
                  <input
                    ref={usernameInputRef}
                    id="web-login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (
                        selectedAccount &&
                        selectedAccount.email.toLowerCase() !==
                          e.target.value.trim().toLowerCase()
                      ) {
                        setSelectedAccountId(null);
                      }
                    }}
                    placeholder="nome.cognome o indirizzo email"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="web-login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      ref={passwordInputRef}
                      id="web-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Inserisci la password"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Nascondi password' : 'Mostra password'
                      }
                      className="absolute inset-y-0 right-2 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberAccount}
                    onChange={(e) => setRememberAccount(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                  />
                  <span>
                    Ricorda username/email nell&rsquo;elenco rapido (la password non viene salvata)
                  </span>
                </label>

                <details className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-semibold text-slate-700 select-none">
                    Opzioni avanzate (Cookie di sessione o Token Bearer)
                  </summary>
                  <div className="mt-2.5 space-y-2.5">
                    <div>
                      <label
                        htmlFor="web-login-cookie"
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Intestazione Cookie (opzionale)
                      </label>
                      <input
                        id="web-login-cookie"
                        type="text"
                        value={cookieHeader}
                        onChange={(e) => setCookieHeader(e.target.value)}
                        placeholder="sessionid=...; csrftoken=..."
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="web-login-bearer"
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Token Bearer (opzionale)
                      </label>
                      <input
                        id="web-login-bearer"
                        type="text"
                        value={bearerToken}
                        onChange={(e) => setBearerToken(e.target.value)}
                        placeholder="eyJ..."
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </details>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Le password non vengono mai salvate. Se il sito richiede Google, Microsoft, SPID o verifica in 2 passaggi, usa la scheda{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('browser');
                      setErrorMsg(null);
                    }}
                    className="font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Accesso dal browser
                  </button>
                  .
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    disabled={isSubmitting || isPickingGoogle}
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || isPickingGoogle}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Accesso in corso...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Accedi e importa pagina</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleManualBrowserImport} className="space-y-3.5">
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-slate-800 space-y-2.5">
                <p className="leading-relaxed">
                  <strong>1.</strong> Apri la pagina nel tuo browser ed effettua normalmente l’accesso
                  {activeEmailForBrowser ? (
                    <>
                      {' '}
                      con{' '}
                      <span className="font-semibold text-blue-950">
                        {activeEmailForBrowser}
                      </span>
                    </>
                  ) : (
                    ' (Google, Microsoft, SPID, registro elettronico o 2FA)'
                  )}
                  :
                </p>
                <a
                  href={accountAwareLoginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-700 bg-white px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>
                    {activeEmailForBrowser && isGoogleServiceUrl(pending.loginUrl)
                      ? `Apri pagina con ${activeEmailForBrowser}`
                      : 'Apri pagina di accesso in una nuova scheda'}
                  </span>
                </a>
                <p className="leading-relaxed">
                  <strong>2.</strong> Una volta dentro la pagina, seleziona e copia il testo che ti interessa (Ctrl+A ➔ Ctrl+C) e incollalo qui sotto:
                </p>
              </div>

              <div>
                <label
                  htmlFor="web-login-manual-title"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Titolo pagina (opzionale)
                </label>
                <input
                  id="web-login-manual-title"
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder={`Es. ${pending.siteName}`}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="web-login-manual-text"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Contenuto della pagina dopo l’accesso
                </label>
                <textarea
                  id="web-login-manual-text"
                  rows={5}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Incolla qui il testo della pagina web autenticata..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || manualText.trim().length < 40}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Importazione...</span>
                    </>
                  ) : (
                    <>
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      <span>Importa contenuto e continua</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
