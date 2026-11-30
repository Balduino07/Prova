import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatModelId,
  ChatRoleId,
  QuizDocument,
} from '../types.ts';

interface ChatbotDrawerProps {
  isOpen: boolean;
  currentQuiz: QuizDocument | null;
  topicDraft: string;
  onClose: () => void;
  onUsageChanged?: () => void;
}

const CHAT_ROLES: Array<{
  id: ChatRoleId;
  label: string;
  desc: string;
}> = [
  {
    id: 'designer',
    label: 'Progettista Verifiche',
    desc: 'Quesiti, distrattori e rubriche di valutazione',
  },
  {
    id: 'bes_dsa',
    label: 'Esperto BES / DSA',
    desc: 'Adattamenti ad alta leggibilità e mappe',
  },
  {
    id: 'tutor',
    label: 'Tutor Spiegazioni',
    desc: 'Esempi semplici e analogie per la Primaria',
  },
];

const CHAT_MODELS: Array<{
  id: ChatModelId;
  label: string;
  taskHint: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Generale · gemini-4-hydrogen',
    taskHint: 'Compiti didattici generali',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Veloce · gemini-3.1-flash-lite',
    taskHint: 'Riformulazioni e risposte rapide',
  },
  {
    id: 'gemini-4-argon',
    label: 'Complesso · gemini-4-argon',
    taskHint: 'Attività interattive complesse',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Ragionamento · gemini-4-carbon',
    taskHint: 'Ragionamento profondo e analisi',
  },
];

export const ChatbotDrawer: React.FC<ChatbotDrawerProps> = ({
  isOpen,
  currentQuiz,
  topicDraft,
  onClose,
  onUsageChanged,
}) => {
  const [roleId, setRoleId] = useState<ChatRoleId>('designer');
  const [modelId, setModelId] = useState<ChatModelId>('gemini-4-hydrogen');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paidKeyNotice, setPaidKeyNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isOpen]);

  if (!isOpen) return null;

  const activeTopic = currentQuiz?.topic || topicDraft.trim() || 'Scuola Primaria';

  const quickPrompts = currentQuiz
    ? [
        `Suggerisci 2 domande extra di livello facile su "${currentQuiz.topic}".`,
        `Come posso semplificare la consegna di questa verifica per un alunno con DSA?`,
        `Prepara una griglia di valutazione sintetica in decimi per questi ${currentQuiz.questions.length} quesiti.`,
      ]
    : [
        `Proponi una scaletta di obiettivi didattici su "${activeTopic}".`,
        `Suggerisci 3 attività introduttive coinvolgenti per la classe su "${activeTopic}".`,
        `Quali errori comuni fanno i bambini della Primaria su "${activeTopic}"?`,
      ];

  const buildQuizContextSummary = (): string => {
    if (!currentQuiz) {
      return topicDraft.trim()
        ? `Il docente sta configurando una nuova verifica sull’argomento: "${topicDraft.trim()}".`
        : '';
    }
    const previewQuestions = currentQuiz.questions
      .slice(0, 6)
      .map((q, idx) => `${idx + 1}. [${q.type}] ${q.prompt}`)
      .join('\n');
    return [
      `Titolo verifica: ${currentQuiz.title}`,
      `Argomento: ${currentQuiz.topic}`,
      `Grado: ${currentQuiz.grade} | Difficoltà: ${currentQuiz.difficulty}`,
      `Totale quesiti: ${currentQuiz.questions.length}`,
      `Prime domande:\n${previewQuestions}`,
    ].join('\n');
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const previousHistory = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);
    setErrorMsg(null);
    setPaidKeyNotice(false);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: previousHistory,
          roleId,
          modelId,
          quizContext: buildQuizContextSummary(),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        modelUsed?: string;
        error?: string;
        paidKeyRequired?: boolean;
      };

      if (!response.ok) {
        if (data.paidKeyRequired) {
          setPaidKeyNotice(true);
        }
        throw new Error(
          data.error || 'Impossibile ottenere una risposta dall’assistente Gemini.'
        );
      }

      const botMsg: ChatMessage = {
        id: `msg_m_${Date.now()}`,
        role: 'model',
        text: data.reply || '',
        modelUsed: data.modelUsed || modelId,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore di comunicazione con il servizio chat.'
      );
    } finally {
      setIsSending(false);
      onUsageChanged?.();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chatbot-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bot className="h-5 w-5 shrink-0 text-blue-700" />
            <div className="min-w-0">
              <h2
                id="chatbot-drawer-title"
                className="font-display text-lg font-bold text-slate-900 truncate"
              >
                Assistente Chat Gemini
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Conversazione multi-turno per progettazione didattica
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                  setPaidKeyNotice(false);
                }}
                title="Nuova conversazione"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>Nuova chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi assistente chat"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Configurazione Ruolo & Modello */}
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 space-y-3">
          <div>
            <span className="block text-[11px] font-semibold text-slate-600">
              Ruolo dell’assistente (System Instruction)
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {CHAT_ROLES.map((r) => {
                const active = roleId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRoleId(r.id)}
                    title={r.desc}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors truncate cursor-pointer ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="chat-model-select"
              className="text-[11px] font-semibold text-slate-600"
            >
              Modello per complessità attività
            </label>
            <select
              id="chat-model-select"
              value={modelId}
              onChange={(e) => setModelId(e.target.value as ChatModelId)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              {CHAT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.taskHint}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Thread messaggi scrollabile */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-700">
                <div className="font-semibold text-slate-900">
                  Come posso aiutarti oggi?
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Mantiene la memoria dell’intera conversazione: puoi chiedere di
                  creare nuovi quesiti, semplificare il linguaggio per BES/DSA o
                  costruire griglie di valutazione coerenti con la tua classe.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  Suggerimenti rapidi:
                </div>
                {quickPrompts.map((qp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(qp)}
                    className="flex w-full items-start gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-blue-600 hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span>{qp}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <div
                  key={m.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="whitespace-pre-wrap break-words">{m.text}</div>
                    {!isUser && (
                      <div className="mt-2 flex items-center justify-between gap-3 border-t border-slate-200/80 pt-1.5 text-[11px] text-slate-500">
                        <span className="font-mono">{m.modelUsed}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.text)}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" />
                              <span>Copiato</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copia</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
              <span>Elaborazione risposta con {modelId}...</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>{errorMsg}</span>
              </div>
              {paidKeyNotice && (
                <button
                  type="button"
                  onClick={() => {
                    setModelId('gemini-4-hydrogen');
                    setErrorMsg(null);
                    setPaidKeyNotice(false);
                  }}
                  className="rounded-md bg-white border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
                >
                  Passa a gemini-4-hydrogen (compiti generali)
                </button>
              )}
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Input messaggio */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 bg-white p-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder="Scrivi una richiesta all’assistente docente..."
              className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Invia messaggio"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Invia</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
