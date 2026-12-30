import React, { useState } from 'react';
import {
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useFirebase } from '../firebase/FirebaseContext';
import { normalizeAccountId } from '../firebase/socialUtils';

interface FirebaseAuthPanelProps {
  pseudo: string;
  compact?: boolean;
}

/**
 * Compact Account ID bar & 1-click onboarding panel for Multiplayer & Friends.
 * Strictly NEVER displays the Friend Code (`ANT-XXXXXX`) or the secret Account ID in game lobbies.
 */
export const FirebaseAuthPanel: React.FC<FirebaseAuthPanelProps> = ({ pseudo, compact = false }) => {
  const {
    user,
    authReady,
    profile,
    profileLoading,
    authBusy,
    authError,
    authNotice,
    clearAuthMessages,
    createGeneratedAccountId,
    restoreAccountById,
    signOutUser,
  } = useFirebase();

  const [showRestoreForm, setShowRestoreForm] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await restoreAccountById(restoreInput);
    if (ok) {
      setRestoreInput('');
      setShowRestoreForm(false);
    }
  };

  if (!authReady) {
    return (
      <div className="df-option p-2.5 text-xs font-mono text-stone-400 flex items-center gap-2">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
        <span>Initialisation du compte en ligne...</span>
      </div>
    );
  }

  // Signed in: show ONLY connection badge + pseudo + subtle settings hint (NO Friend Code, NO secret ID!)
  if (user) {
    return (
      <div
        data-testid="firebase-account-bar"
        className="df-option border-emerald-700/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {profileLoading ? 'Synchronisation...' : profile?.pseudo || user.displayName || 'Connecté'}
            </span>
          </span>
          <span className="text-[11px] text-stone-400 hidden sm:inline">
            · ID de sauvegarde dans Paramètres → Compte
          </span>
        </div>

        <button
          type="button"
          onClick={() => void signOutUser()}
          disabled={authBusy}
          className="df-hud-btn px-2.5 py-1 text-[11px] text-stone-300 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
          title="Se déconnecter de cet appareil"
        >
          <LogOut className="w-3 h-3" />
          <span>Déconnexion</span>
        </button>
      </div>
    );
  }

  // Signed out state: 1-click Generate ID + optional Restore ID form
  return (
    <div
      data-testid="firebase-auth-panel"
      className={`df-option border-amber-700/55 ${compact ? 'p-3' : 'p-4'} flex flex-col gap-3 text-xs font-mono`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-200 block">
            Compte par ID unique (Salons & Amis)
          </span>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Créez votre ID en 1 clic pour voir les salons en direct et gérer vos amis, ou restaurez votre ID existant (PC, Android, Web).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            data-testid="firebase-create-id-btn"
            onClick={() => void createGeneratedAccountId(pseudo)}
            disabled={authBusy}
            className="df-hud-btn df-hud-btn-gold px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{authBusy ? 'Création...' : 'Créer mon ID'}</span>
          </button>

          <button
            type="button"
            data-testid="firebase-toggle-restore-btn"
            onClick={() => {
              clearAuthMessages();
              setShowRestoreForm((prev) => !prev);
            }}
            className={`df-hud-btn px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              showRestoreForm ? 'border-amber-400/80 text-amber-200' : 'text-stone-300'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>J’ai déjà un ID</span>
          </button>
        </div>
      </div>

      {showRestoreForm && (
        <form
          onSubmit={handleRestoreSubmit}
          className="pt-2.5 border-t border-amber-900/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <input
            type="text"
            data-testid="firebase-restore-id-input"
            value={restoreInput}
            onChange={(e) => setRestoreInput(normalizeAccountId(e.target.value))}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxLength={19}
            autoComplete="off"
            spellCheck={false}
            aria-label="ID de compte à restaurer"
            className="flex-1 bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1.5 text-xs text-amber-100 font-bold uppercase tracking-[0.14em] focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            data-testid="firebase-restore-id-submit"
            disabled={authBusy || !restoreInput.trim()}
            className="df-hud-btn df-hud-btn-emerald px-3.5 py-1.5 text-xs font-bold cursor-pointer shrink-0"
          >
            {authBusy ? 'Connexion...' : 'Restaurer mon ID'}
          </button>
        </form>
      )}

      {authError && (
        <p role="alert" className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-700/50 rounded px-2.5 py-1.5">
          {authError}
        </p>
      )}
      {authNotice && (
        <p className="text-[11px] text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded px-2.5 py-1.5">
          {authNotice}
        </p>
      )}
    </div>
  );
};
