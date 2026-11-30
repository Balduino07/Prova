import React, { useMemo, useState } from 'react';
import { Ban, Check, Search, X } from 'lucide-react';
import {
  CANVAS_ICON_CATALOG,
  CANVAS_ICON_CATEGORIES,
  CANVAS_ICON_MAP,
  type CanvasIconCategory,
  type CanvasIconId,
} from '../utils/canvasIcons.ts';

interface CanvasIconSvgProps {
  iconId?: CanvasIconId;
  className?: string;
}

export const CanvasIconSvg: React.FC<CanvasIconSvgProps> = ({
  iconId,
  className = 'h-4 w-4',
}) => {
  if (!iconId) return null;
  const item = CANVAS_ICON_MAP[iconId];
  if (!item) return null;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {item.paths.map((d, idx) => (
        <path key={idx} d={d} />
      ))}
    </svg>
  );
};

interface CanvasIconGalleryModalProps {
  isOpen: boolean;
  selectedIconId?: CanvasIconId;
  targetLabel: string;
  onSelect: (iconId: CanvasIconId | undefined) => void;
  onClose: () => void;
}

export const CanvasIconGalleryModal: React.FC<CanvasIconGalleryModalProps> = ({
  isOpen,
  selectedIconId,
  targetLabel,
  onSelect,
  onClose,
}) => {
  const [category, setCategory] = useState<CanvasIconCategory>('Tutte');
  const [query, setQuery] = useState('');

  const filteredIcons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CANVAS_ICON_CATALOG.filter((item) => {
      const catOk = category === 'Tutte' || item.category === category;
      const queryOk =
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [category, query]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="icon-gallery-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3
              id="icon-gallery-title"
              className="font-display text-base font-bold text-slate-900"
            >
              Galleria Icone Educative
            </h3>
            <p className="text-xs text-slate-500">
              Seleziona un’icona per: <span className="font-semibold text-slate-700">{targetLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi galleria icone"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca icona per nome o materia (es. acqua, geometria, musica)..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CANVAS_ICON_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {filteredIcons.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Nessuna icona trovata per questa ricerca.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onSelect(undefined);
                  onClose();
                }}
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-colors cursor-pointer ${
                  !selectedIconId
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                  <Ban className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold">Nessuna icona</span>
              </button>

              {filteredIcons.map((item) => {
                const isSelected = selectedIconId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onClose();
                    }}
                    className={`relative flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50 text-blue-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute right-2 top-2 text-blue-700">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      <CanvasIconSvg iconId={item.id} className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold leading-tight">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        {item.category}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
