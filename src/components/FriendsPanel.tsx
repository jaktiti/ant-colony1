import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Lock,
  Mail,
  Play,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useFirebase } from '../firebase/FirebaseContext';
import {
  acceptFriendRequest,
  cancelOrDeleteFriendRequest,
  declineFriendRequest,
  FriendCodeCard,
  FriendEntry,
  FriendPresenceProfile,
  FriendRequestRecord,
  lookupFriendByCode,
  removeFriend,
  respondToRoomInvite,
  RoomInviteRecord,
  sendFriendRequest,
  sendRoomInvite,
} from '../firebase/friendsService';
import { formatPresenceDisplay, isValidFriendCode, normalizeFriendCode } from '../firebase/socialUtils';
import type { RoomData } from '../game/multiplayer';
import { FirebaseAuthPanel } from './FirebaseAuthPanel';

interface FriendsPanelProps {
  pseudo: string;
  friends: FriendEntry[];
  friendProfiles: Record<string, FriendPresenceProfile>;
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  roomInvites: RoomInviteRecord[];
  currentRoom: RoomData | null;
  onRefreshProfiles: () => void;
  onJoinRoomFromFriend: (room: {
    roomId: string;
    roomName: string;
    hasPassword: boolean;
    passwordHash?: string;
  }) => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  pseudo,
  friends,
  friendProfiles,
  incomingRequests,
  outgoingRequests,
  roomInvites,
  currentRoom,
  onRefreshProfiles,
  onJoinRoomFromFriend,
}) => {
  const { user, isVerified, profile } = useFirebase();

  const [codeInput, setCodeInput] = useState('');
  const [searchResult, setSearchResult] = useState<FriendCodeCard | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});

  const showFeedback = (type: 'ok' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  if (!user || !isVerified || !profile) {
    return (
      <div className="flex flex-col gap-4 font-mono">
        <FirebaseAuthPanel pseudo={pseudo} />
        <div className="df-option border-dashed p-6 text-center flex flex-col items-center gap-2.5">
          <Users className="w-8 h-8 text-amber-600/70" />
          <p className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
            Système d’amis centralisé
          </p>
          <p className="text-[11px] text-stone-400 max-w-md leading-relaxed">
            Ajoutez vos amis par code ami unique, voyez qui est en ligne ou en salon, et invitez-les en un clic dans vos parties — même protégées par mot de passe.
          </p>
        </div>
      </div>
    );
  }

  const handleCopyMyCode = () => {
    navigator.clipboard?.writeText(profile.friendCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  const handleLookupFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeFriendCode(codeInput);
    if (!isValidFriendCode(normalized)) {
      setSearchResult(null);
      showFeedback('error', 'Format invalide. Exemple attendu : ANT-7K9P2M');
      return;
    }
    if (normalized === profile.friendCode) {
      setSearchResult(null);
      showFeedback('error', 'C’est votre propre code ami !');
      return;
    }

    setSearchBusy(true);
    setSearchResult(null);
    try {
      const found = await lookupFriendByCode(normalized);
      if (!found) {
        showFeedback('error', `Aucun joueur trouvé avec le code ${normalized}.`);
      } else {
        setSearchResult(found);
      }
    } catch {
      showFeedback('error', 'Impossible de rechercher ce code ami pour le moment.');
    } finally {
      setSearchBusy(false);
    }
  };

  const handleSendRequest = async (target: FriendCodeCard) => {
    setActionBusyId(`req_${target.uid}`);
    try {
      const res = await sendFriendRequest(
        { uid: profile.uid, pseudo: profile.pseudo, friendCode: profile.friendCode },
        target
      );
      showFeedback(res.ok ? 'ok' : 'error', res.message);
      if (res.ok) {
        setSearchResult(null);
        setCodeInput('');
      }
    } catch {
      showFeedback('error', 'Erreur lors de l’envoi de la demande d’ami.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAcceptRequest = async (req: FriendRequestRecord) => {
    setActionBusyId(req.id);
    try {
      await acceptFriendRequest(req, {
        uid: profile.uid,
        pseudo: profile.pseudo,
        friendCode: profile.friendCode,
      });
      showFeedback('ok', `${req.fromPseudo} a été ajouté à votre liste d’amis !`);
    } catch {
      showFeedback('error', 'Impossible d’accepter cette demande d’ami.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeclineRequest = async (req: FriendRequestRecord) => {
    setActionBusyId(req.id);
    try {
      await declineFriendRequest(req.id);
      showFeedback('ok', `Demande de ${req.fromPseudo} refusée.`);
    } catch {
      showFeedback('error', 'Impossible de refuser cette demande.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelRequest = async (req: FriendRequestRecord) => {
    setActionBusyId(req.id);
    try {
      await cancelOrDeleteFriendRequest(req.id);
      showFeedback('ok', `Demande envoyée à ${req.toPseudo} annulée.`);
    } catch {
      showFeedback('error', 'Impossible d’annuler cette demande.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRemoveFriend = async (friend: FriendEntry) => {
    setActionBusyId(`rm_${friend.friendUid}`);
    try {
      await removeFriend(profile.uid, friend.friendUid);
      setConfirmRemoveUid(null);
      showFeedback('ok', `${friend.pseudo} a été retiré de vos amis.`);
    } catch {
      showFeedback('error', 'Impossible de retirer cet ami.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleInviteFriend = async (friend: FriendEntry) => {
    if (!currentRoom) return;
    setActionBusyId(`inv_${friend.friendUid}`);
    try {
      await sendRoomInvite(
        { uid: profile.uid, pseudo: profile.pseudo },
        friend.friendUid,
        {
          roomId: currentRoom.id,
          roomName: currentRoom.name,
          mode: currentRoom.config.mode,
          hasPassword: Boolean(currentRoom.hasPassword),
          passwordHash: currentRoom.passwordHash || '',
        }
      );
      setInvitedUids((prev) => ({ ...prev, [friend.friendUid]: true }));
      showFeedback('ok', `Invitation envoyée à ${friend.pseudo} !`);
    } catch {
      showFeedback('error', 'Impossible d’inviter cet ami dans ce salon.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAcceptInvite = async (invite: RoomInviteRecord) => {
    setActionBusyId(invite.id);
    try {
      await respondToRoomInvite(invite.id, 'accepted');
      onJoinRoomFromFriend({
        roomId: invite.roomId,
        roomName: invite.roomName,
        hasPassword: invite.hasPassword,
        passwordHash: invite.passwordHash,
      });
    } catch {
      showFeedback('error', 'Impossible d’accepter l’invitation.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeclineInvite = async (invite: RoomInviteRecord) => {
    setActionBusyId(invite.id);
    try {
      await respondToRoomInvite(invite.id, 'declined');
    } catch {
      showFeedback('error', 'Impossible de refuser l’invitation.');
    } finally {
      setActionBusyId(null);
    }
  };

  const onlineFriendsCount = friends.filter((f) => {
    const p = friendProfiles[f.friendUid];
    return p ? formatPresenceDisplay(p.presence, p.updatedAtMs).isOnline : false;
  }).length;

  return (
    <div className="flex flex-col gap-4 font-mono">
      {/* Feedback banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-3 py-2 text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/75 border-emerald-500/60 text-emerald-200'
              : 'bg-rose-950/75 border-rose-500/60 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. My Friend Code & Add Friend Search */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="df-option p-3.5 flex flex-col justify-between gap-2.5">
          <div>
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-200 block">
              Mon Code Ami
            </span>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Donnez ce code à vos amis sur PC Windows, Android ou Web pour qu’ils vous ajoutent.
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[#090605] border border-amber-700/60 rounded-md px-3 py-2">
            <span
              data-testid="my-friend-code-value"
              className="text-sm font-bold tracking-[0.16em] text-amber-200"
            >
              {profile.friendCode}
            </span>
            <button
              type="button"
              onClick={handleCopyMyCode}
              className="df-hud-btn df-hud-btn-gold px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
        </div>

        <div className="df-option p-3.5 flex flex-col justify-between gap-2.5">
          <div>
            <span className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-amber-300" />
              <span>Ajouter un ami par code</span>
            </span>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Saisissez le code ami (ex. <span className="text-amber-200">ANT-7K9P2M</span>).
            </p>
          </div>

          <form onSubmit={handleLookupFriend} className="flex items-center gap-2">
            <input
              type="text"
              data-testid="friend-code-search-input"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="ANT-XXXXXX"
              maxLength={12}
              aria-label="Code ami à rechercher"
              className="flex-1 bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1.5 text-xs text-amber-100 font-bold uppercase tracking-wider focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={searchBusy || !codeInput.trim()}
              className="df-hud-btn df-hud-btn-gold px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{searchBusy ? '...' : 'Chercher'}</span>
            </button>
          </form>

          {searchResult && (
            <div className="mt-1 p-2.5 rounded bg-emerald-950/40 border border-emerald-600/50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-bold text-xs text-emerald-200 block truncate">
                  {searchResult.pseudo}
                </span>
                <span className="text-[10px] text-stone-400">{searchResult.friendCode}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleSendRequest(searchResult)}
                disabled={actionBusyId === `req_${searchResult.uid}`}
                className="df-hud-btn df-hud-btn-emerald px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Send className="w-3 h-3" />
                <span>Ajouter</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Incoming Room Invitations */}
      {roomInvites.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>Invitations de salon ({roomInvites.length})</span>
          </span>
          <div className="flex flex-col gap-2">
            {roomInvites.map((inv) => (
              <div
                key={inv.id}
                className="df-option border-amber-500/70 bg-amber-950/25 p-3 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-amber-100">
                      {inv.fromPseudo} vous invite dans « {inv.roomName} »
                    </span>
                    {inv.hasPassword && (
                      <span className="df-kbd px-1.5 py-0.5 text-[10px] text-amber-300 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Accès invité
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-stone-400">
                    Code : <strong className="text-amber-200">{inv.roomId}</strong> · Mode :{' '}
                    {inv.mode === 'waves' ? 'Vagues' : inv.mode === 'pvp' ? 'PvP' : 'CTF'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleAcceptInvite(inv)}
                    disabled={actionBusyId === inv.id}
                    className="df-hud-btn df-hud-btn-emerald px-3 py-1 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Rejoindre</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeclineInvite(inv)}
                    disabled={actionBusyId === inv.id}
                    className="df-hud-btn px-2 py-1 text-xs text-stone-300 hover:text-rose-300 cursor-pointer"
                    aria-label={`Refuser l’invitation de ${inv.fromPseudo}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Pending Friend Requests (Incoming & Outgoing) */}
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {incomingRequests.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Demandes reçues ({incomingRequests.length})</span>
              </span>
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="df-option border-emerald-700/50 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-xs text-stone-100 block truncate">
                      {req.fromPseudo}
                    </span>
                    <span className="text-[10px] text-stone-400">{req.fromFriendCode}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleAcceptRequest(req)}
                      disabled={actionBusyId === req.id}
                      className="df-hud-btn df-hud-btn-emerald px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeclineRequest(req)}
                      disabled={actionBusyId === req.id}
                      className="df-hud-btn px-2 py-1 text-[11px] text-stone-300 hover:text-rose-300 cursor-pointer"
                      aria-label={`Refuser ${req.fromPseudo}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {outgoingRequests.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider text-stone-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-300" />
                <span>Demandes envoyées ({outgoingRequests.length})</span>
              </span>
              {outgoingRequests.map((req) => (
                <div
                  key={req.id}
                  className="df-option p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-xs text-stone-200 block truncate">
                      {req.toPseudo}
                    </span>
                    <span className="text-[10px] text-stone-400">{req.toFriendCode} · En attente</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCancelRequest(req)}
                    disabled={actionBusyId === req.id}
                    className="df-hud-btn px-2.5 py-1 text-[11px] text-stone-300 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    Annuler
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Confirmed Friends List */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-200/90 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-300" />
            <span>
              Mes Amis ({friends.length}) · {onlineFriendsCount} en ligne
            </span>
          </span>
          <button
            type="button"
            onClick={onRefreshProfiles}
            className="df-hud-btn px-2.5 py-1 text-[11px] text-amber-200 flex items-center gap-1 cursor-pointer font-bold"
            title="Actualiser les statuts en ligne"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Actualiser</span>
          </button>
        </div>

        {friends.length === 0 ? (
          <div className="df-option border-dashed p-6 text-center text-stone-400 text-xs">
            Aucun ami pour l’instant. Partagez votre code{' '}
            <strong className="text-amber-200">{profile.friendCode}</strong> ou ajoutez un joueur ci-dessus !
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {friends.map((friend) => {
              const live = friendProfiles[friend.friendUid];
              const displayName = live?.pseudo || friend.pseudo;
              const status = live
                ? formatPresenceDisplay(live.presence, live.updatedAtMs)
                : { label: 'Hors ligne', tone: 'stone' as const, isOnline: false };
              const canJoinFriendRoom =
                Boolean(live?.currentRoomId) &&
                live?.presence === 'in_lobby' &&
                status.isOnline &&
                currentRoom?.id !== live?.currentRoomId;

              const dotColor =
                status.tone === 'emerald'
                  ? 'bg-emerald-400'
                  : status.tone === 'amber'
                  ? 'bg-amber-400'
                  : status.tone === 'sky'
                  ? 'bg-sky-400'
                  : 'bg-stone-600';

              return (
                <div
                  key={friend.friendUid}
                  className="df-option p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                        <span className="font-bold text-sm text-amber-100 truncate">
                          {displayName}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400 block mt-0.5">
                        {friend.friendCode} ·{' '}
                        <span
                          className={
                            status.tone === 'emerald'
                              ? 'text-emerald-300'
                              : status.tone === 'amber'
                              ? 'text-amber-300'
                              : status.tone === 'sky'
                              ? 'text-sky-300'
                              : 'text-stone-500'
                          }
                        >
                          {status.label}
                        </span>
                      </span>
                      {live?.currentRoomId && status.isOnline && (
                        <span className="text-[10px] text-amber-200/85 flex items-center gap-1 mt-1 truncate">
                          {live.currentRoomHasPassword && <Lock className="w-2.5 h-2.5 shrink-0" />}
                          <span className="truncate">
                            Salon : {live.currentRoomName || live.currentRoomId}
                          </span>
                        </span>
                      )}
                    </div>

                    {confirmRemoveUid === friend.friendUid ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRemoveFriend(friend)}
                          disabled={actionBusyId === `rm_${friend.friendUid}`}
                          className="df-hud-btn df-hud-btn-crimson px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUid(null)}
                          className="df-hud-btn px-1.5 py-0.5 text-[10px] text-stone-300 cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(friend.friendUid)}
                        className="text-stone-500 hover:text-rose-400 p-1 cursor-pointer transition-colors"
                        title={`Retirer ${displayName} de vos amis`}
                        aria-label={`Retirer ${displayName} de vos amis`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-amber-900/35">
                    {canJoinFriendRoom && live && (
                      <button
                        type="button"
                        onClick={() =>
                          onJoinRoomFromFriend({
                            roomId: live.currentRoomId,
                            roomName: live.currentRoomName || `Salon ${live.currentRoomId}`,
                            hasPassword: live.currentRoomHasPassword,
                          })
                        }
                        className="df-hud-btn df-hud-btn-gold px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {live.currentRoomHasPassword ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        <span>Rejoindre son salon</span>
                      </button>
                    )}

                    {currentRoom && (
                      <button
                        type="button"
                        onClick={() => void handleInviteFriend(friend)}
                        disabled={actionBusyId === `inv_${friend.friendUid}`}
                        className="df-hud-btn df-hud-btn-emerald px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>{invitedUids[friend.friendUid] ? 'Réinviter' : 'Inviter'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
