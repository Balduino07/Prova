import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  Loader2,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { TeacherAccount } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  currentAccount: TeacherAccount;
  firebaseUser?: User | null;
  onClose: () => void;
  onSwitchAccount: (next: TeacherAccount) => void;
  onGoogleCloudSignIn?: () => Promise<void>;
  onGoogleCloudSignOut?: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  currentAccount,
  firebaseUser = null,
  onClose,
  onSwitchAccount,
  onGoogleCloudSignIn,
  onGoogleCloudSignOut,
}) => {
  const [name, setName] = useState(currentAccount.name);
  const [email, setEmail] = useState(currentAccount.email);
  const [school, setSchool] = useState(currentAccount.school);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignInClick = async () => {
    if (!onGoogleCloudSignIn) return;
    setCloudError(null);
    setCloudLoading(true);
    try {
      await onGoogleCloudSignIn();
      onClose();
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : 'Accesso Google annullato o non completato.'
      );
    } finally {
      setCloudLoading(false);
    }
  };

  const handleGoogleSignOutClick = async () => {
    if (!onGoogleCloudSignOut) return;
    setCloudError(null);
    setCloudLoading(true);
    try {
      await onGoogleCloudSignOut();
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Errore durante la disconnessione.'
      );
    } finally {
      setCloudLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) return;

    const isInstitutional =
      trimmedEmail.endsWith('.edu.it') ||
      trimmedEmail.includes('icsmontale');

    onSwitchAccount({
      email: trimmedEmail,
      name: name.trim() || trimmedEmail.split('@')[0],
      school: school.trim() || (isInstitutional ? 'I.C.S. Montale' : 'Account Personale'),
      provider: isInstitutional ? 'google-institutional' : 'google-personal',
      signedInAt: new Date().toISOString(),
    });
    onClose();
  };

  const selectQuickAccount = (
    presetEmail: string,
    presetName: string,
    presetSchool: string,
    provider: 'google-institutional' | 'google-personal'
  ) => {
    onSwitchAccount({
      email: presetEmail,
      name: presetName,
      school: presetSchool,
      provider,
      signedInAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2
            id="auth-modal-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            Account Docente Google
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra account"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Salvataggio Cloud permanente con Google / Firestore */}
          {onGoogleCloudSignIn && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5 text-xs text-slate-800">
                <Cloud className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">
                    {firebaseUser
                      ? 'Sincronizzazione Cloud attiva'
                      : 'Salvataggio Cloud permanente (consigliato)'}
                  </div>
                  <p className="mt-0.5 text-slate-600 leading-relaxed">
                    {firebaseUser
                      ? `Le tue verifiche vengono salvate automaticamente su Firestore per ${firebaseUser.email || currentAccount.email} e restano al sicuro anche dopo ogni aggiornamento.`
                      : 'Accedi con il tuo account Google per salvare automaticamente tutte le verifiche create nel cloud, senza perderle mai dopo gli aggiornamenti.'}
                  </p>
                </div>
              </div>

              {cloudError && (
                <p className="text-[11px] font-medium text-rose-700">
                  {cloudError}
                </p>
              )}

              {firebaseUser ? (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="truncate">{firebaseUser.email}</span>
                  </span>
                  {onGoogleCloudSignOut && (
                    <button
                      type="button"
                      disabled={cloudLoading}
                      onClick={() => void handleGoogleSignOutClick()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Disconnetti</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={cloudLoading}
                  onClick={() => void handleGoogleSignInClick()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {cloudLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Accesso con Google in corso...</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="h-3.5 w-3.5" />
                      <span>Accedi con Google per salvataggio Cloud</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <div>
              <div className="font-semibold text-slate-900">
                Sessione protetta e personale
              </div>
              <p className="mt-0.5 leading-relaxed">
                Ogni docente lavora nel proprio spazio isolato: verifiche e
                moduli Google sono separati per profilo.
              </p>
            </div>
          </div>

          {/* Accesso rapido locale */}
          <div>
            <div className="text-xs font-semibold text-slate-700">
              Profilo locale rapido
            </div>
            <div className="mt-2 space-y-2">
              <button
                type="button"
                onClick={() =>
                  selectQuickAccount(
                    'balduino.montoneri@icsmontale.edu.it',
                    'Balduino Montoneri',
                    'I.C.S. Montale',
                    'google-institutional'
                  )
                }
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Balduino Montoneri
                  </div>
                  <div className="font-mono text-xs text-slate-600">
                    balduino.montoneri@icsmontale.edu.it
                  </div>
                </div>
                {currentAccount.email === 'balduino.montoneri@icsmontale.edu.it' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  selectQuickAccount(
                    'collega.primaria@icsmontale.edu.it',
                    'Collega Scuola Primaria',
                    'I.C.S. Montale',
                    'google-institutional'
                  )
                }
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Collega Scuola Primaria
                  </div>
                  <div className="font-mono text-xs text-slate-600">
                    collega.primaria@icsmontale.edu.it
                  </div>
                </div>
                {currentAccount.email === 'collega.primaria@icsmontale.edu.it' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                )}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-4">
            <div className="text-xs font-semibold text-slate-700">
              Oppure imposta un altro profilo docente
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Nome e Cognome
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Email Google (@icsmontale.edu.it o @gmail.com)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Istituto Scolastico
              </label>
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Chiudi
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Attiva sessione docente
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
