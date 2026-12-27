/**
 * Ant Colony — Fenêtre de notification des nouveautés au démarrage
 * S'affiche automatiquement une fois après chaque nouvelle mise à jour
 * définie dans `src/game/changelog.ts`, et reste consultable depuis l'écran titre.
 */

import React, { useState } from 'react';
import { ScrollText, X, Check } from 'lucide-react';
import {
  CHANGELOG_CATEGORY_LABELS,
  CHANGELOG_ENTRIES,
  ReleaseNoteEntry,
} from '../game/changelog';
import { FantasyButton } from './FantasyButton';

interface ReleaseNotesModalProps {
  entries?: ReleaseNoteEntry[];
  initialVersion?: string;
  onClose: () => void;
}

export const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({
  entries = CHANGELOG_ENTRIES,
  initialVersion,
  onClose,
}) => {
  const initialIndex = Math.max(
    0,
    initialVersion
      ? entries.findIndex((e) => e.version === initialVersion)
      : 0
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(initialIndex);
  const activeEntry = entries[selectedIndex] ?? entries[0];

  if (!activeEntry) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/82 p-3 sm:p-5 select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="release-notes-title"
      data-testid="release-notes-modal"
      onClick={onClose}
    >
      <div
        className="df-panel w-full max-w-2xl max-h-[90vh] rounded-xl flex flex-col overflow-hidden text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête forgé */}
        <div className="df-hud-header flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScrollText className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="release-notes-title"
                className="font-display text-sm sm:text-lg font-black tracking-[0.06em] sm:tracking-[0.1em] uppercase text-amber-200 truncate"
              >
                Nouveautés · v{activeEntry.version}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="df-btn-icon w-9 h-9 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Fermer les nouveautés"
            title="Fermer [Échap]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sélecteur de version (affiché uniquement quand plusieurs versions existent) */}
        {entries.length > 1 && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-amber-900/40 bg-[#0d0907]/75 flex items-center gap-2 overflow-x-auto shrink-0">
            {entries.map((entry, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={entry.version}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`px-3 py-1.5 rounded-md text-xs font-mono font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                    active
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/60'
                      : 'text-stone-400 hover:text-amber-100 border border-transparent'
                  }`}
                >
                  v{entry.version}
                </button>
              );
            })}
          </div>
        )}

        {/* Contenu principal scrollable */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 select-text">
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-amber-300/85 tabular-nums">
              <span>{activeEntry.date}</span>
              <span aria-hidden="true" className="mx-2 text-stone-600">·</span>
              <span>Journal des changements</span>
            </p>
            <h3 className="font-display text-lg sm:text-xl font-bold text-amber-50 leading-snug text-balance">
              {activeEntry.headline}
            </h3>
            <p className="text-sm text-stone-300 leading-relaxed">
              {activeEntry.intro}
            </p>
          </div>

          <div className="divide-y divide-amber-900/35 border-t border-amber-900/35">
            {activeEntry.items.map((item, idx) => (
              <article key={`${activeEntry.version}-${item.title}`} className="py-4 first:pt-4 last:pb-1 space-y-2.5">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-amber-300/80">
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    <span aria-hidden="true" className="mx-1.5 text-stone-600">·</span>
                    <span>{CHANGELOG_CATEGORY_LABELS[item.category]}</span>
                  </div>
                  <h4 className="font-display text-base font-bold text-amber-100 leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-[13px] text-stone-200 leading-relaxed">
                    {item.summary}
                  </p>
                </div>

                {item.details.length > 0 && (
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-amber-500/75 text-[13px] text-stone-300 leading-relaxed">
                    {item.details.map((detail, detailIdx) => (
                      <li key={detailIdx} className="pl-0.5">
                        {detail}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </div>

        {/* Pied de page avec action principale */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-amber-900/45 bg-[#0b0705]/90 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <p className="text-xs font-mono text-stone-400 text-center sm:text-left">
            Cliquez sur le numéro de version en bas pour réouvrir
          </p>
          <FantasyButton
            variant="gold"
            size="md"
            icon={<Check className="w-4 h-4" />}
            onClick={onClose}
            data-testid="release-notes-ack-btn"
            className="w-full sm:w-auto"
          >
            J’ai compris
          </FantasyButton>
        </div>
      </div>
    </div>
  );
};
