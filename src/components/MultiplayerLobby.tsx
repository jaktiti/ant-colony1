/**
 * Ant Colony - StarCraft II Arcade Sim
 * Centralized Firebase + Peer-to-Peer Multiplayer Lobby & Friends System
 * Configure: Attack Waves (Coop), PvP (Colony Wars), Capture The Flag (CTF)
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Users,
  Swords,
  Flag,
  Waves,
  Crown,
  Play,
  Send,
  Copy,
  Check,
  ArrowLeft,
  Settings,
  Sparkles,
  User,
  Radio,
  Flame,
  Link,
  Globe,
  Share2,
  RefreshCw,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  UserPlus,
  Mail,
  X,
} from 'lucide-react';
import {
  multiplayer,
  RoomData,
  RoomSummary,
  GameMode,
  NetworkStats,
  normalizeRoomCode,
  validateMultiplayerStart,
} from '../game/multiplayer';
import { MAX_PSEUDO_LENGTH, validatePseudo } from '../game/playerProfile';
import { QueenType } from '../game/types';
import { useFirebase } from '../firebase/FirebaseContext';
import {
  deleteLobbyRoom,
  FirebaseLobbyRecord,
  getLobbyRoom,
  heartbeatLobbyRoom,
  publishLobbyRoom,
  subscribeOpenLobbies,
  updateLobbyConfigInFirestore,
  updateLobbyStatusInFirestore,
} from '../firebase/lobbyService';
import {
  fetchFriendProfiles,
  FriendEntry,
  FriendPresenceProfile,
  FriendRequestRecord,
  respondToRoomInvite,
  RoomInviteRecord,
  sendRoomInvite,
  subscribeFriends,
  subscribeIncomingFriendRequests,
  subscribeIncomingRoomInvites,
  subscribeOutgoingFriendRequests,
} from '../firebase/friendsService';
import {
  formatPresenceDisplay,
  MAX_ROOM_PASSWORD_LENGTH,
  verifyRoomPassword,
} from '../firebase/socialUtils';
import { FantasyButton } from './FantasyButton';
import { FirebaseAuthPanel } from './FirebaseAuthPanel';
import { FriendsPanel } from './FriendsPanel';

interface MultiplayerLobbyProps {
  pseudo: string;
  onChangePseudo: (next: string) => void;
  onStartGame: (options: {
    gameMode: GameMode;
    isMultiplayer: boolean;
    roomId?: string;
    roomConfig?: any;
    playerTeam?: 'red' | 'blue' | 'green' | 'purple';
    queenType?: QueenType;
    pseudo: string;
  }) => void;
  onClose: () => void;
  onSoloStart: () => void;
}

interface PendingPasswordJoin {
  roomId: string;
  roomName: string;
  expectedHash?: string;
}

const TEAM_NAMES: Record<string, string> = {
  red: 'Colonie Rouge (Ouest)',
  blue: 'Colonie Bleue (Est)',
  green: 'Colonie Verte (Nord)',
  purple: 'Colonie Violette (Sud)',
};

const TEAM_BG: Record<string, string> = {
  red: 'bg-red-950/80 border-red-600 text-red-200',
  blue: 'bg-blue-950/80 border-blue-600 text-blue-200',
  green: 'bg-emerald-950/80 border-emerald-600 text-emerald-200',
  purple: 'bg-purple-950/80 border-purple-600 text-purple-200',
};

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  pseudo,
  onChangePseudo,
  onStartGame,
  onClose,
  onSoloStart,
}) => {
  const { user, authReady, isVerified, profile, syncProfilePseudo, updatePresence } = useFirebase();

  const [activeTab, setActiveTab] = useState<'browse' | 'create' | 'friends'>('browse');
  const [currentRoom, setCurrentRoom] = useState<RoomData | null>(multiplayer.currentRoom);
  const [wsRooms, setWsRooms] = useState<RoomSummary[]>(multiplayer.availableRooms);
  const [firebaseRooms, setFirebaseRooms] = useState<FirebaseLobbyRecord[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(
    multiplayer.isConnected || multiplayer.p2pConnected || multiplayer.transportType === 'p2p_ready'
  );
  const [transportType, setTransportType] = useState<string>(multiplayer.transportType);
  const [netStats, setNetStats] = useState<NetworkStats>(() => multiplayer.getNetworkStats());
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const autoJoinedRef = useRef<boolean>(false);

  // Create Room Form State
  const [createRoomName, setCreateRoomName] = useState<string>('');
  const [createMode, setCreateMode] = useState<GameMode>('waves');
  const [createWaveLimit, setCreateWaveLimit] = useState<number>(10);
  const [createFlagScore, setCreateFlagScore] = useState<number>(3);
  const [createRoomPassword, setCreateRoomPassword] = useState<string>('');
  const [showCreatePassword, setShowCreatePassword] = useState<boolean>(false);

  // Password Join Prompt Modal State
  const [pendingPasswordJoin, setPendingPasswordJoin] = useState<PendingPasswordJoin | null>(null);
  const [joinPasswordInput, setJoinPasswordInput] = useState<string>('');
  const [showJoinPassword, setShowJoinPassword] = useState<boolean>(false);
  const [joinPasswordError, setJoinPasswordError] = useState<string | null>(null);

  // Host inline password editor inside room
  const [editingRoomPassword, setEditingRoomPassword] = useState<boolean>(false);
  const [editPasswordInput, setEditPasswordInput] = useState<string>('');

  // Friends & Invites Live State
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, FriendPresenceProfile>>({});
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [roomInvites, setRoomInvites] = useState<RoomInviteRecord[]>([]);
  const [quickInvitedUids, setQuickInvitedUids] = useState<Record<string, boolean>>({});

  // Chat input
  const [chatInput, setChatInput] = useState<string>('');
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Refs for Firestore lobby host sync & cleanups
  const publishedRoomIdRef = useRef<string | null>(null);
  const lastRoomSyncSigRef = useRef<string>('');
  const gameStartedRef = useRef<boolean>(false);
  const pseudoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setInfoMessage(msg);
    setTimeout(() => {
      setInfoMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const showError = useCallback((msg: string) => {
    setErrorMessage(msg);
    setTimeout(() => {
      setErrorMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const handlePseudoChange = (val: string) => {
    onChangePseudo(val);
    const check = validatePseudo(val);
    if (check.valid && currentRoom) {
      multiplayer.updatePseudo(check.cleaned);
    }
    if (pseudoSyncTimerRef.current) clearTimeout(pseudoSyncTimerRef.current);
    if (check.valid && isVerified && profile) {
      pseudoSyncTimerRef.current = setTimeout(() => {
        void syncProfilePseudo(check.cleaned).catch(() => {});
      }, 1200);
    }
  };

  useEffect(() => {
    return () => {
      if (pseudoSyncTimerRef.current) clearTimeout(pseudoSyncTimerRef.current);
    };
  }, []);

  // Merge centralized Firebase rooms + optional local WS rooms (deduplicated by room ID)
  const availableRooms = useMemo<RoomSummary[]>(() => {
    const byId = new Map<string, RoomSummary>();
    for (const r of wsRooms) {
      byId.set(r.id.toUpperCase(), { ...r, source: 'ws' });
    }
    for (const fb of firebaseRooms) {
      byId.set(fb.roomId.toUpperCase(), {
        id: fb.roomId,
        name: fb.name,
        hostName: fb.hostName,
        playerCount: fb.playerCount,
        maxPlayers: fb.maxPlayers,
        mode: fb.mode,
        status: fb.status,
        hasPassword: fb.hasPassword,
        passwordHash: fb.passwordHash,
        hostUid: fb.hostUid,
        source: 'firebase',
      });
    }
    return Array.from(byId.values());
  }, [firebaseRooms, wsRooms]);

  const refreshFriendProfiles = useCallback(async (list: FriendEntry[] = friends) => {
    if (list.length === 0) {
      setFriendProfiles({});
      return;
    }
    const map = await fetchFriendProfiles(list.map((f) => f.friendUid));
    setFriendProfiles(map);
  }, [friends]);

  // 1. Firebase Live Subscriptions (strictly gated on authReady && user && isVerified)
  const uid = user?.uid || null;
  useEffect(() => {
    if (!authReady || !uid || !isVerified) {
      setFirebaseRooms([]);
      setFriends([]);
      setFriendProfiles({});
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setRoomInvites([]);
      return;
    }

    const unsubLobbies = subscribeOpenLobbies(
      (rooms) => setFirebaseRooms(rooms),
      (err) => console.warn('[Firebase] Lobby list listener error:', err)
    );
    const unsubFriends = subscribeFriends(
      uid,
      (list) => {
        setFriends(list);
        void fetchFriendProfiles(list.map((f) => f.friendUid)).then(setFriendProfiles);
      },
      (err) => console.warn('[Firebase] Friends listener error:', err)
    );
    const unsubInReq = subscribeIncomingFriendRequests(
      uid,
      setIncomingRequests,
      (err) => console.warn('[Firebase] Incoming friend requests error:', err)
    );
    const unsubOutReq = subscribeOutgoingFriendRequests(
      uid,
      setOutgoingRequests,
      (err) => console.warn('[Firebase] Outgoing friend requests error:', err)
    );
    const unsubInvites = subscribeIncomingRoomInvites(
      uid,
      setRoomInvites,
      (err) => console.warn('[Firebase] Room invites error:', err)
    );

    return () => {
      unsubLobbies();
      unsubFriends();
      unsubInReq();
      unsubOutReq();
      unsubInvites();
    };
  }, [authReady, uid, isVerified]);

  // Refresh friend presence when switching to the Friends tab
  useEffect(() => {
    if (activeTab === 'friends' && friends.length > 0 && isVerified) {
      void refreshFriendProfiles(friends);
    }
  }, [activeTab, friends, isVerified, refreshFriendProfiles]);

  // 2. Sync Host Room to Firestore (/lobbies/{roomId}) + 45s heartbeat + presence
  const myPlayer = currentRoom?.players.find((p) => p.id === multiplayer.myPlayerId);
  const isHost = myPlayer?.isHost ?? false;

  useEffect(() => {
    if (!isVerified || !profile) return;

    if (!currentRoom) {
      void updatePresence('online', null).catch(() => {});
      if (publishedRoomIdRef.current && !gameStartedRef.current) {
        const oldId = publishedRoomIdRef.current;
        publishedRoomIdRef.current = null;
        lastRoomSyncSigRef.current = '';
        void deleteLobbyRoom(oldId).catch(() => {});
      }
      return;
    }

    // Update live presence for both host and guests so friends can see & join
    void updatePresence(currentRoom.status === 'playing' ? 'in_game' : 'in_lobby', {
      roomId: currentRoom.id,
      roomName: currentRoom.name,
      hasPassword: Boolean(currentRoom.hasPassword),
    }).catch(() => {});

    if (!isHost) return;

    const activePlayersCount = Math.max(
      1,
      Math.min(4, currentRoom.players.filter((p) => p.isConnected !== false).length || 1)
    );
    const hostDisplay = myPlayer?.pseudo || profile.pseudo;
    const sig = [
      currentRoom.id,
      currentRoom.name,
      hostDisplay,
      currentRoom.config.mode,
      currentRoom.config.waveLimit,
      currentRoom.config.flagScoreLimit,
      activePlayersCount,
      currentRoom.status,
      Boolean(currentRoom.hasPassword),
      currentRoom.passwordHash || '',
    ].join('|');

    if (publishedRoomIdRef.current !== currentRoom.id) {
      // Delete previous room doc if roomId changed due to collision recovery
      if (publishedRoomIdRef.current) {
        void deleteLobbyRoom(publishedRoomIdRef.current).catch(() => {});
      }
      publishedRoomIdRef.current = currentRoom.id;
      lastRoomSyncSigRef.current = sig;
      void publishLobbyRoom({
        roomId: currentRoom.id,
        name: currentRoom.name,
        hostUid: profile.uid,
        hostName: hostDisplay,
        mode: currentRoom.config.mode,
        waveLimit: currentRoom.config.waveLimit,
        flagScoreLimit: currentRoom.config.flagScoreLimit,
        playerCount: activePlayersCount,
        maxPlayers: 4,
        passwordHash: currentRoom.passwordHash || '',
      }).catch((err) => {
        console.warn('[Firebase] Failed to publish lobby room:', err);
      });
    } else if (lastRoomSyncSigRef.current !== sig) {
      lastRoomSyncSigRef.current = sig;
      if (currentRoom.status === 'playing' || currentRoom.status === 'ended') {
        void updateLobbyStatusInFirestore(currentRoom.id, currentRoom.status, activePlayersCount).catch(() => {});
      } else {
        void updateLobbyConfigInFirestore(currentRoom.id, {
          name: currentRoom.name,
          hostName: hostDisplay,
          mode: currentRoom.config.mode,
          waveLimit: currentRoom.config.waveLimit,
          flagScoreLimit: currentRoom.config.flagScoreLimit,
          playerCount: activePlayersCount,
          hasPassword: Boolean(currentRoom.hasPassword),
          passwordHash: currentRoom.passwordHash || '',
        }).catch(() => {});
      }
    }
  }, [currentRoom, isHost, isVerified, myPlayer?.pseudo, profile, updatePresence]);

  // Host keepalive heartbeat every 45 seconds so open rooms stay fresh
  useEffect(() => {
    if (!isHost || !isVerified || !currentRoom || currentRoom.status !== 'lobby') return;
    const roomId = currentRoom.id;
    const timer = setInterval(() => {
      void heartbeatLobbyRoom(roomId).catch(() => {});
    }, 45000);
    return () => clearInterval(timer);
  }, [isHost, isVerified, currentRoom?.id, currentRoom?.status]);

  // Clean up Firestore lobby if host closes tab/unmounts without starting the game
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (publishedRoomIdRef.current && !gameStartedRef.current) {
        void deleteLobbyRoom(publishedRoomIdRef.current).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (publishedRoomIdRef.current && !gameStartedRef.current && !multiplayer.currentRoom) {
        void deleteLobbyRoom(publishedRoomIdRef.current).catch(() => {});
        publishedRoomIdRef.current = null;
      }
    };
  }, []);

  // Check URL query parameters for auto-join (?room=CODE or ?join=CODE)
  useEffect(() => {
    if (typeof window === 'undefined' || autoJoinedRef.current || currentRoom) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room') || params.get('join');
    if (roomParam) {
      const code = normalizeRoomCode(roomParam);
      if (!code) return;
      autoJoinedRef.current = true;
      setJoinCodeInput(code);
      const effectivePseudo = validatePseudo(pseudo).valid
        ? validatePseudo(pseudo).cleaned
        : `Fourmi-${Math.floor(100 + Math.random() * 900)}`;
      if (!validatePseudo(pseudo).valid) {
        onChangePseudo(effectivePseudo);
      }
      void multiplayer.joinRoom(code, effectivePseudo);
    }
  }, [pseudo, currentRoom, onChangePseudo]);

  // 3. Multiplayer P2P Client event bindings
  useEffect(() => {
    const unbindConn = multiplayer.on('connection_changed', (connected: boolean) => {
      setIsConnected(connected);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindNet = multiplayer.on('network_stats', (stats: NetworkStats) => {
      setNetStats(stats);
      setTransportType(stats.transport);
      setIsConnected(stats.quality !== 'offline');
    });

    const unbindRooms = multiplayer.on('rooms_updated', (rooms: RoomSummary[]) => {
      setWsRooms(rooms);
    });

    const unbindJoined = multiplayer.on('room_joined', (data: { room: RoomData }) => {
      setCurrentRoom(data.room);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
      setErrorMessage(null);
      setPendingPasswordJoin(null);
      setJoinPasswordInput('');
      setJoinPasswordError(null);
    });

    const unbindUpdated = multiplayer.on('room_updated', (room: RoomData) => {
      setCurrentRoom({ ...room });
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindLeft = multiplayer.on('room_left', () => {
      setCurrentRoom(null);
      setQuickInvitedUids({});
      setEditingRoomPassword(false);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindChat = multiplayer.on('chat_message', () => {
      if (multiplayer.currentRoom) {
        setCurrentRoom({ ...multiplayer.currentRoom });
      }
    });

    const unbindError = multiplayer.on('error', (msg: string) => {
      showError(msg);
    });

    const unbindGameStarted = multiplayer.on('game_started', (room: RoomData) => {
      gameStartedRef.current = true;
      if (publishedRoomIdRef.current === room.id && isVerified) {
        void updateLobbyStatusInFirestore(room.id, 'playing', room.players.length).catch(() => {});
      }
      const me = room.players.find((p) => p.id === multiplayer.myPlayerId);
      onStartGame({
        gameMode: room.config.mode,
        isMultiplayer: true,
        roomId: room.id,
        roomConfig: room.config,
        playerTeam: me?.team || 'red',
        queenType: me?.queenType || 'standard',
        pseudo,
      });
    });

    multiplayer.getRooms();
    const interval = setInterval(() => {
      multiplayer.getRooms();
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    }, 6000);

    return () => {
      unbindConn();
      unbindNet();
      unbindRooms();
      unbindJoined();
      unbindUpdated();
      unbindLeft();
      unbindChat();
      unbindError();
      unbindGameStarted();
      clearInterval(interval);
    };
  }, [onStartGame, pseudo, isVerified, showError]);

  useEffect(() => {
    const el = chatContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [currentRoom?.chat]);

  // 4. Room Creation & Joining (with Optional Password Flow)
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      showError(check.error || 'Veuillez choisir un pseudo valide.');
      return;
    }
    gameStartedRef.current = false;
    const rName = createRoomName.trim() || `Colonie de ${check.cleaned}`;
    await multiplayer.createRoom(
      check.cleaned,
      rName,
      createMode,
      createWaveLimit,
      createFlagScore,
      createRoomPassword
    );
  };

  const requestJoinRoom = useCallback(
    async (room: {
      id: string;
      name: string;
      hasPassword?: boolean;
      passwordHash?: string;
    }) => {
      const check = validatePseudo(pseudo);
      if (!check.valid) {
        showError(check.error || 'Veuillez choisir un pseudo valide.');
        return;
      }

      if (room.hasPassword) {
        setPendingPasswordJoin({
          roomId: room.id,
          roomName: room.name,
          expectedHash: room.passwordHash,
        });
        setJoinPasswordInput('');
        setJoinPasswordError(null);
        setShowJoinPassword(false);
        return;
      }

      await multiplayer.joinRoom(room.id, check.cleaned);
    },
    [pseudo, showError]
  );

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      showError(check.error || 'Veuillez choisir un pseudo valide.');
      return;
    }
    const cleanCode = normalizeRoomCode(joinCodeInput);
    if (!cleanCode) return;

    // Check centralized Firebase lobby metadata first to detect password protection cleanly
    const listed = availableRooms.find((r) => r.id.toUpperCase() === cleanCode);
    if (listed?.hasPassword) {
      await requestJoinRoom(listed);
      return;
    }

    if (isVerified) {
      try {
        const fbRoom = await getLobbyRoom(cleanCode);
        if (fbRoom?.hasPassword) {
          await requestJoinRoom({
            id: fbRoom.roomId,
            name: fbRoom.name,
            hasPassword: true,
            passwordHash: fbRoom.passwordHash,
          });
          return;
        }
      } catch {
        // Fall through to direct P2P join if Firestore lookup fails
      }
    }

    await multiplayer.joinRoom(cleanCode, check.cleaned);
  };

  const handleConfirmPasswordJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPasswordJoin) return;
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      setJoinPasswordError(check.error || 'Pseudo invalide.');
      return;
    }
    const candidate = joinPasswordInput.trim();
    if (!candidate) {
      setJoinPasswordError('Veuillez saisir le mot de passe du salon.');
      return;
    }

    if (pendingPasswordJoin.expectedHash) {
      const ok = await verifyRoomPassword(
        pendingPasswordJoin.roomId,
        candidate,
        pendingPasswordJoin.expectedHash
      );
      if (!ok) {
        setJoinPasswordError('Mot de passe incorrect.');
        return;
      }
    }

    const targetCode = pendingPasswordJoin.roomId;
    setPendingPasswordJoin(null);
    setJoinPasswordInput('');
    setJoinPasswordError(null);
    await multiplayer.joinRoom(targetCode, check.cleaned, false, false, { password: candidate });
  };

  const handleJoinFromFriend = async (room: {
    roomId: string;
    roomName: string;
    hasPassword: boolean;
    passwordHash?: string;
  }) => {
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      showError(check.error || 'Veuillez choisir un pseudo valide.');
      return;
    }
    // If invite already includes the room's passwordHash, join seamlessly in 1 click!
    if (room.passwordHash && /^[a-f0-9]{64}$/.test(room.passwordHash)) {
      await multiplayer.joinRoom(room.roomId, check.cleaned, false, false, {
        passwordHash: room.passwordHash,
      });
      return;
    }
    // Otherwise check if room requires a password
    let expectedHash: string | undefined;
    if (room.hasPassword && isVerified) {
      try {
        const fbRoom = await getLobbyRoom(room.roomId);
        expectedHash = fbRoom?.passwordHash;
      } catch {
        // ignore
      }
    }
    await requestJoinRoom({
      id: room.roomId,
      name: room.roomName,
      hasPassword: room.hasPassword,
      passwordHash: expectedHash,
    });
  };

  const handleQuickInviteFriend = async (friend: FriendEntry) => {
    if (!currentRoom || !profile) return;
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
      setQuickInvitedUids((prev) => ({ ...prev, [friend.friendUid]: true }));
      showNotice(`Invitation envoyée à ${friend.pseudo} !`);
    } catch {
      showError(`Impossible d’inviter ${friend.pseudo} (vérifiez que le salon est bien synchronisé).`);
    }
  };

  const handleSaveEditedPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    await multiplayer.setRoomPassword(editPasswordInput);
    setEditingRoomPassword(false);
    setEditPasswordInput('');
    showNotice(
      editPasswordInput.trim()
        ? 'Mot de passe du salon enregistré.'
        : 'Mot de passe retiré : le salon est désormais ouvert.'
    );
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    multiplayer.sendChat(chatInput);
    setChatInput('');
  };

  const copyRoomCode = () => {
    if (currentRoom) {
      navigator.clipboard?.writeText(currentRoom.id).then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      });
    }
  };

  const copyShareLink = () => {
    if (currentRoom && typeof window !== 'undefined') {
      const shareUrl = `${window.location.origin}${window.location.pathname}?room=${currentRoom.id}`;
      navigator.clipboard?.writeText(shareUrl).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 3000);
      });
    }
  };

  const handleLeaveRoom = () => {
    if (publishedRoomIdRef.current && isVerified) {
      const oldId = publishedRoomIdRef.current;
      publishedRoomIdRef.current = null;
      lastRoomSyncSigRef.current = '';
      void deleteLobbyRoom(oldId).catch(() => {});
    }
    multiplayer.leaveRoom();
  };

  const startValidation = validateMultiplayerStart(currentRoom);
  const canShareWebLink = netStats.canBrowsePublicRooms;
  const socialUnreadCount = incomingRequests.length + roomInvites.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 font-sans text-stone-100 animate-fadeIn">
      <div className="df-panel relative w-full max-w-4xl rounded-xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* ======================================================== */}
        {/* 1. LOBBY TOP BAR                                         */}
        {/* ======================================================== */}
        <div className="df-hud-header flex justify-between items-center px-4 py-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-gradient-to-b from-amber-950/90 to-[#140d09] border border-amber-500/60 shadow-[inset_0_1px_0_rgba(255,222,150,0.3)] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.14em] uppercase text-amber-200 truncate">
                Salons Multijoueur & Amis
              </h2>
              <p className="text-[10px] sm:text-[11px] text-stone-400 font-mono truncate">
                Salons centralisés Firebase, protection par mot de passe et jeu direct P2P (Win, Android & Web)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div
              data-testid="mp-network-status"
              className={`df-kbd flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono ${
                transportType === 'reconnecting' || transportType === 'connecting'
                  ? 'text-amber-300 border-amber-500/70'
                  : transportType === 'webrtc'
                  ? 'text-emerald-300 border-emerald-500/70'
                  : transportType === 'p2p_ready' || transportType === 'websocket' || isConnected
                  ? 'text-sky-300 border-sky-500/60'
                  : 'text-rose-300 border-rose-500/70'
              }`}
              title={
                transportType === 'webrtc'
                  ? `Connecté en P2P WebRTC (${netStats.usingTurn ? 'Relais TURN anti-NAT' : 'STUN Direct'})`
                  : 'Réseau P2P + Firebase prêt'
              }
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">
                {netStats.phase === 'ice_relay'
                  ? 'Relais TURN...'
                  : transportType === 'connecting'
                  ? 'Connexion P2P...'
                  : transportType === 'reconnecting'
                  ? `Reconnexion (#${netStats.reconnectAttempt})...`
                  : transportType === 'webrtc'
                  ? `${netStats.usingTurn ? 'P2P TURN' : 'P2P Direct'}${netStats.latencyMs !== null && netStats.latencyMs > 0 ? ` · ${netStats.latencyMs}ms` : ''}`
                  : isVerified
                  ? 'Firebase + P2P'
                  : 'P2P Prêt'}
              </span>
            </div>

            {(transportType === 'disconnected' || transportType === 'reconnecting' || netStats.phase === 'error') && (
              <button
                type="button"
                onClick={() => multiplayer.reconnectNow()}
                className="df-hud-btn df-hud-btn-gold px-2.5 py-1 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                title="Forcer une reconnexion P2P immédiate"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnecter</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="df-btn-icon p-2 cursor-pointer"
              title="Fermer"
              aria-label="Fermer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Pseudo Configuration Banner */}
        <div className="px-4 py-2.5 bg-[#120d0a] border-b border-amber-900/40 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-amber-300" />
            <label
              htmlFor="lobby-pseudo-input"
              className="font-display text-[11px] text-amber-200/85 font-bold uppercase tracking-wider"
            >
              Pseudo public :
            </label>
            <input
              id="lobby-pseudo-input"
              data-testid="lobby-pseudo-input"
              type="text"
              value={pseudo}
              onChange={(e) => handlePseudoChange(e.target.value)}
              placeholder="Pseudo de joueur"
              maxLength={MAX_PSEUDO_LENGTH}
              className="bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1 text-amber-200 font-bold text-xs focus:outline-none focus:border-amber-400 shadow-inner"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-stone-500 text-[11px]">Pas d’amis en ligne ?</span>
            <button
              type="button"
              onClick={onSoloStart}
              className="df-hud-btn px-3 py-1 text-amber-200 text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
            >
              Partie Solo
            </button>
          </div>
        </div>

        {/* Error & Info notifications */}
        {errorMessage && (
          <div role="alert" className="bg-rose-950/90 border-b border-rose-500/70 px-4 py-1.5 text-xs font-mono text-rose-100 text-center">
            {errorMessage}
          </div>
        )}
        {infoMessage && (
          <div role="status" className="bg-emerald-950/90 border-b border-emerald-500/60 px-4 py-1.5 text-xs font-mono text-emerald-100 text-center">
            {infoMessage}
          </div>
        )}

        {/* ======================================================== */}
        {/* 2. MAIN BODY: INSIDE ROOM OR BROWSER / CREATE / FRIENDS  */}
        {/* ======================================================== */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {currentRoom ? (
            /* ====================================================== */
            /* 2A. INSIDE ROOM LOBBY                                  */
            /* ====================================================== */
            <div className="flex flex-col gap-4 font-mono">
              {/* Room Banner & Mode Information */}
              <div className="df-option p-3.5 sm:p-4 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-lg font-bold tracking-wider text-amber-200">
                      {currentRoom.name}
                    </h3>
                    <span className="df-kbd px-2 py-0.5 rounded text-[10px] font-bold">
                      {currentRoom.players.length}/4 Joueurs
                    </span>
                    {currentRoom.hasPassword ? (
                      <span
                        data-testid="room-password-badge"
                        className="df-kbd px-2 py-0.5 rounded text-[10px] font-bold text-amber-300 border-amber-500/60 flex items-center gap-1"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Protégé par MDP</span>
                      </span>
                    ) : (
                      <span className="df-kbd px-2 py-0.5 rounded text-[10px] text-emerald-300 border-emerald-700/50 flex items-center gap-1">
                        <Unlock className="w-3 h-3" />
                        <span>Ouvert</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                    <span className="text-stone-400">Code salon :</span>
                    <button
                      type="button"
                      data-testid="mp-copy-room-code"
                      onClick={copyRoomCode}
                      className="df-hud-btn df-hud-btn-gold px-3 py-1 text-amber-100 font-bold tracking-[0.16em] flex items-center gap-1.5 cursor-pointer"
                      title="Copier le code court pour inviter un ami"
                    >
                      <span>{currentRoom.id}</span>
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    {copiedCode && <span className="text-emerald-400 text-[10px]">Code copié !</span>}

                    {canShareWebLink && (
                      <button
                        type="button"
                        onClick={copyShareLink}
                        className="df-hud-btn px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 cursor-pointer text-amber-200"
                        title="Copier le lien direct d’invitation web"
                      >
                        <Link className="w-3 h-3 text-amber-200" />
                        <span>{copiedLink ? 'Lien copié !' : 'Copier le lien'}</span>
                      </button>
                    )}

                    {isHost && (
                      <button
                        type="button"
                        data-testid="room-edit-password-btn"
                        onClick={() => {
                          setEditingRoomPassword((prev) => !prev);
                          setEditPasswordInput('');
                        }}
                        className="df-hud-btn px-2.5 py-1 text-xs text-stone-200 flex items-center gap-1 cursor-pointer"
                        title="Définir, changer ou retirer le mot de passe du salon"
                      >
                        <Lock className="w-3 h-3 text-amber-300" />
                        <span>{currentRoom.hasPassword ? 'Modifier MDP' : 'Ajouter MDP'}</span>
                      </button>
                    )}
                  </div>

                  {isHost && editingRoomPassword && (
                    <form onSubmit={handleSaveEditedPassword} className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        value={editPasswordInput}
                        onChange={(e) => setEditPasswordInput(e.target.value)}
                        maxLength={MAX_ROOM_PASSWORD_LENGTH}
                        placeholder="Nouveau MDP (vide = retirer)"
                        aria-label="Nouveau mot de passe du salon"
                        className="bg-[#090605] border border-amber-700/70 rounded px-2.5 py-1 text-xs text-amber-100 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        className="df-hud-btn df-hud-btn-gold px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        Valider
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRoomPassword(false)}
                        className="df-hud-btn px-2 py-1 text-[11px] text-stone-300 cursor-pointer"
                      >
                        Annuler
                      </button>
                    </form>
                  )}
                </div>

                {/* Mode Selector for Host / Display for joined */}
                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-[10px] text-stone-400 uppercase tracking-wider">
                    Mode configuré {isHost && '(Vous êtes hôte)'} :
                  </span>

                  {isHost ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => multiplayer.updateConfig({ mode: 'waves' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'waves' ? 'df-hud-btn-gold' : 'text-stone-300'
                        }`}
                      >
                        <Waves className="w-3.5 h-3.5" />
                        <span>Vagues</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => multiplayer.updateConfig({ mode: 'pvp' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'pvp' ? 'df-hud-btn-crimson' : 'text-stone-300'
                        }`}
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>PvP</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => multiplayer.updateConfig({ mode: 'ctf' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'ctf' ? 'df-hud-btn-sky' : 'text-stone-300'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Drapeau</span>
                      </button>
                    </div>
                  ) : (
                    <div className="df-kbd px-3 py-1 rounded text-amber-200 font-bold text-xs flex items-center gap-1.5">
                      {currentRoom.config.mode === 'waves' ? (
                        <>
                          <Waves className="w-4 h-4 text-amber-400" />
                          <span>Vagues d’Attaques (Coop)</span>
                        </>
                      ) : currentRoom.config.mode === 'pvp' ? (
                        <>
                          <Swords className="w-4 h-4 text-rose-400" />
                          <span>Match à Mort (PvP)</span>
                        </>
                      ) : (
                        <>
                          <Flag className="w-4 h-4 text-sky-400" />
                          <span>Capture de Drapeau (CTF)</span>
                        </>
                      )}
                    </div>
                  )}

                  {isHost && currentRoom.config.mode === 'waves' && (
                    <div className="flex items-center gap-1 text-[11px] text-stone-400 mt-1">
                      <span>Vagues :</span>
                      {[10, 20, 999].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => multiplayer.updateConfig({ waveLimit: w })}
                          className={`df-hud-btn px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.waveLimit === w ? 'df-hud-btn-gold' : 'text-stone-300'
                          }`}
                        >
                          {w === 999 ? 'Infini' : `${w} vagues`}
                        </button>
                      ))}
                    </div>
                  )}

                  {isHost && currentRoom.config.mode === 'ctf' && (
                    <div className="flex items-center gap-1 text-[11px] text-stone-400 mt-1">
                      <span>Points pour gagner :</span>
                      {[3, 5, 7].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => multiplayer.updateConfig({ flagScoreLimit: score })}
                          className={`df-hud-btn px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.flagScoreLimit === score ? 'df-hud-btn-sky' : 'text-stone-300'
                          }`}
                        >
                          {score} reliques
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Invite Friends Strip inside the active room */}
              {isVerified && friends.length > 0 && (
                <div className="df-option border-amber-700/50 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-amber-300" />
                      <span>Inviter des amis dans ce salon ({friends.length})</span>
                    </span>
                    <span className="text-[10px] text-stone-400">
                      {currentRoom.hasPassword
                        ? 'Les amis invités rejoignent directement sans ressaisir le mot de passe'
                        : 'Invitation instantanée en 1 clic'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {friends.map((friend) => {
                      const live = friendProfiles[friend.friendUid];
                      const status = live
                        ? formatPresenceDisplay(live.presence, live.updatedAtMs)
                        : { label: 'Hors ligne', tone: 'stone' as const, isOnline: false };
                      return (
                        <div
                          key={friend.friendUid}
                          className="bg-[#0c0806] border border-amber-900/50 rounded-md px-2.5 py-1.5 flex items-center gap-2 text-xs"
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              status.tone === 'emerald'
                                ? 'bg-emerald-400'
                                : status.tone === 'amber'
                                ? 'bg-amber-400'
                                : status.tone === 'sky'
                                ? 'bg-sky-400'
                                : 'bg-stone-600'
                            }`}
                          />
                          <span className="text-stone-200 font-bold">{live?.pseudo || friend.pseudo}</span>
                          <button
                            type="button"
                            onClick={() => void handleQuickInviteFriend(friend)}
                            className="df-hud-btn df-hud-btn-emerald px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                          >
                            {quickInvitedUids[friend.friendUid] ? 'Invité' : 'Inviter'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Worldwide P2P Direct Connect Helper Card */}
              <div className="df-option border-emerald-700/55 p-3 text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-emerald-950/70 border border-emerald-500/45 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div>
                    <span className="font-bold text-emerald-200 block text-[11px] sm:text-xs">
                      {isVerified
                        ? 'Salon publié en direct sur Firebase + connexion P2P directe :'
                        : 'Mode P2P local (créez ou restaurez votre ID pour publier le salon dans la liste publique) :'}
                    </span>
                    <p className="text-[10px] sm:text-[11px] text-emerald-200/75 mt-0.5">
                      Code <strong className="tracking-wider text-amber-200">{currentRoom.id}</strong> (PC Windows, Android & Web supportés).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={canShareWebLink ? copyShareLink : copyRoomCode}
                  className="df-hud-btn df-hud-btn-emerald px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-200" />
                  <span>
                    {canShareWebLink
                      ? copiedLink
                        ? 'Lien copié !'
                        : 'Partager le lien'
                      : copiedCode
                      ? 'Code copié !'
                      : 'Copier le code'}
                  </span>
                </button>
              </div>

              {/* Player Slots Grid & Room Chat in Two Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Player Slots */}
                <div className="flex flex-col gap-2">
                  <span className="font-display text-xs text-amber-200/85 font-bold uppercase tracking-[0.14em] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-300" />
                    Fourmis dans la partie ({currentRoom.players.length}/4)
                  </span>

                  <div className="flex flex-col gap-2">
                    {currentRoom.players.map((p) => {
                      const isMe = p.id === multiplayer.myPlayerId;
                      const currentQueen: QueenType = p.queenType || 'standard';
                      return (
                        <div
                          key={p.id}
                          data-testid={`player-card-${p.id}`}
                          className={`p-3 rounded-lg border flex flex-col gap-2.5 shadow ${
                            TEAM_BG[p.team] || 'bg-[#16100c] border-amber-900/50'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded bg-[#0c0806] border border-amber-800/55 flex items-center justify-center shrink-0">
                                {currentQueen === 'fire' ? (
                                  <Flame className="w-4 h-4 text-orange-400" />
                                ) : (
                                  <Crown className="w-4 h-4 text-amber-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-sm text-stone-100 truncate">{p.pseudo}</span>
                                  {p.isHost && (
                                    <span className="df-kbd px-1.5 py-0.2 text-amber-300 rounded text-[9px] font-bold flex items-center gap-0.5">
                                      <Crown className="w-2.5 h-2.5" /> HÔTE
                                    </span>
                                  )}
                                  {isMe && (
                                    <span className="df-kbd px-1.5 py-0.2 text-emerald-300 rounded text-[9px] font-bold">
                                      VOUS
                                    </span>
                                  )}
                                  {typeof p.pingMs === 'number' && p.pingMs > 0 && (
                                    <span className="df-kbd px-1.5 py-0.2 text-emerald-300 rounded text-[9px] font-mono tabular-nums">
                                      {p.pingMs}ms
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] opacity-80 block">{TEAM_NAMES[p.team]}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isMe && currentRoom.config.mode !== 'waves' && (
                                <select
                                  aria-label="Choisir votre équipe"
                                  value={p.team}
                                  onChange={(e) => multiplayer.setTeam(e.target.value as any)}
                                  className="bg-[#0b0806] border border-amber-800/60 rounded px-2 py-1 text-[11px] text-amber-200 font-bold focus:outline-none"
                                >
                                  <option value="red">Rouge</option>
                                  <option value="blue">Bleu</option>
                                  <option value="green">Vert</option>
                                  <option value="purple">Violet</option>
                                </select>
                              )}

                              <span
                                className={`df-kbd px-2 py-1 rounded text-xs font-bold ${
                                  p.isReady ? 'text-emerald-300 border-emerald-500/60' : 'text-stone-400'
                                }`}
                              >
                                {p.isReady ? 'Prêt' : 'En attente'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] uppercase tracking-wider text-stone-300/80 font-bold flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-300" />
                              Reine :
                            </span>

                            {isMe ? (
                              <div className="flex items-center gap-1.5 flex-1 justify-end" role="group" aria-label="Choix de la Reine">
                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'standard'}
                                  onClick={() => multiplayer.setQueenType('standard')}
                                  className={`df-hud-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    currentQueen === 'standard' ? 'df-hud-btn-gold' : 'text-stone-300'
                                  }`}
                                >
                                  <Crown className="w-3 h-3" />
                                  <span>Standard</span>
                                </button>

                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'fire'}
                                  onClick={() => multiplayer.setQueenType('fire')}
                                  className={`df-hud-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    currentQueen === 'fire' ? 'df-hud-btn-crimson' : 'text-stone-300'
                                  }`}
                                >
                                  <Flame className="w-3 h-3" />
                                  <span>Reine de Feu</span>
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`df-kbd px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                                  currentQueen === 'fire' ? 'text-orange-300' : 'text-amber-300'
                                }`}
                              >
                                {currentQueen === 'fire' ? (
                                  <>
                                    <Flame className="w-3 h-3 text-orange-400" />
                                    <span>Reine de Feu</span>
                                  </>
                                ) : (
                                  <>
                                    <Crown className="w-3 h-3 text-amber-300" />
                                    <span>Reine Standard</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {Array.from({ length: 4 - currentRoom.players.length }).map((_, idx) => (
                      <div
                        key={`empty_${idx}`}
                        className="p-3 rounded-lg border border-dashed border-amber-900/40 bg-[#0d0907]/60 flex items-center justify-center text-stone-500 text-xs gap-2"
                      >
                        <User className="w-4 h-4 opacity-50" />
                        <span>Emplacement libre ({currentRoom.id})</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Room Chat */}
                <div className="df-hud-panel flex flex-col overflow-hidden h-[260px] sm:h-[300px]">
                  <div className="df-hud-header px-3 py-1.5 text-[11px] font-display font-bold tracking-wider uppercase text-amber-200 flex items-center gap-1.5">
                    <Send className="w-3 h-3 text-amber-300" />
                    <span>Tchat du salon</span>
                  </div>

                  <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1.5 text-xs">
                    {currentRoom.chat.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-1.5 rounded text-[11px] ${
                          msg.system
                            ? 'bg-[#0b0806]/90 text-amber-300/80 italic text-center'
                            : 'bg-[#140e0a] border border-amber-900/35'
                        }`}
                      >
                        {!msg.system && <strong className="text-amber-300 mr-1.5">{msg.sender} :</strong>}
                        <span>{msg.text}</span>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="p-1.5 bg-[#0c0806] border-t border-amber-900/40 flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message aux membres du terrier..."
                      maxLength={180}
                      className="flex-1 bg-[#16100c] border border-amber-900/50 rounded px-2 py-1 text-xs text-stone-200 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="df-hud-btn df-hud-btn-gold px-3 py-1 text-xs font-bold cursor-pointer"
                    >
                      Envoyer
                    </button>
                  </form>
                </div>
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-amber-900/45">
                <FantasyButton variant="iron" size="sm" onClick={handleLeaveRoom}>
                  Quitter le Salon
                </FantasyButton>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  {!isHost && (
                    <FantasyButton
                      variant={myPlayer?.isReady ? 'emerald' : 'iron'}
                      size="sm"
                      onClick={() => multiplayer.toggleReady()}
                    >
                      {myPlayer?.isReady ? 'Vous êtes Prêt' : 'Se déclarer Prêt'}
                    </FantasyButton>
                  )}

                  {isHost ? (
                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                      {!startValidation.canStart && startValidation.reason && (
                        <span
                          data-testid="mp-start-guard-reason"
                          className="text-[11px] font-mono text-amber-300/90"
                        >
                          {startValidation.reason}
                        </span>
                      )}
                      <FantasyButton
                        variant="gold"
                        size="md"
                        data-testid="mp-start-game-btn"
                        disabled={!startValidation.canStart}
                        onClick={() => multiplayer.startGame()}
                        icon={<Play className="w-4 h-4 fill-current" />}
                      >
                        Lancer ({currentRoom.players.length}/4 jou.)
                      </FantasyButton>
                    </div>
                  ) : (
                    <div className="text-xs text-stone-400 italic">
                      En attente que l’hôte lance la partie...
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ====================================================== */
            /* 2B. ROOM BROWSER, CREATION & FRIENDS TABS              */
            /* ====================================================== */
            <div className="flex flex-col gap-4 font-mono">
              {/* Tab Selector */}
              <div className="flex flex-wrap items-center gap-2 border-b border-amber-900/40 pb-2.5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'browse'}
                  data-testid="mp-tab-browse"
                  onClick={() => setActiveTab('browse')}
                  className={`df-hud-btn px-3.5 py-2 font-display text-xs font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer ${
                    activeTab === 'browse' ? 'df-hud-btn-gold' : 'text-stone-300'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>Salons ({availableRooms.length})</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'create'}
                  data-testid="mp-tab-create"
                  onClick={() => setActiveTab('create')}
                  className={`df-hud-btn px-3.5 py-2 font-display text-xs font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer ${
                    activeTab === 'create' ? 'df-hud-btn-gold' : 'text-stone-300'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Créer un Salon</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'friends'}
                  data-testid="mp-tab-friends"
                  onClick={() => setActiveTab('friends')}
                  className={`df-hud-btn px-3.5 py-2 font-display text-xs font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer ${
                    activeTab === 'friends' ? 'df-hud-btn-gold' : 'text-stone-300'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Amis ({friends.length})</span>
                  {socialUnreadCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded bg-amber-500 text-[#120b06] text-[10px] font-black leading-tight">
                      {socialUnreadCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Firebase Account Bar (always visible on browse/create) */}
              {activeTab !== 'friends' && <FirebaseAuthPanel pseudo={pseudo} compact />}

              {/* Pending Room Invite Alert Banner when browsing */}
              {activeTab === 'browse' && roomInvites.length > 0 && (
                <div className="df-option border-amber-500/70 bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="text-xs text-amber-100 truncate">
                      <strong>{roomInvites[0].fromPseudo}</strong> vous invite dans le salon{' '}
                      <strong className="text-amber-300">{roomInvites[0].roomName}</strong> ({roomInvites[0].roomId})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const inv = roomInvites[0];
                        void respondToRoomInvite(inv.id, 'accepted').catch(() => {});
                        void handleJoinFromFriend({
                          roomId: inv.roomId,
                          roomName: inv.roomName,
                          hasPassword: inv.hasPassword,
                          passwordHash: inv.passwordHash,
                        });
                      }}
                      className="df-hud-btn df-hud-btn-emerald px-3 py-1 text-xs font-bold cursor-pointer"
                    >
                      Rejoindre
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondToRoomInvite(roomInvites[0].id, 'declined').catch(() => {})}
                      className="df-hud-btn px-2 py-1 text-xs text-stone-300 cursor-pointer"
                      aria-label="Ignorer l’invitation"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'browse' ? (
                /* Browse & Join by code */
                <div className="flex flex-col gap-4">
                  {/* Direct Code Join Form */}
                  <form
                    onSubmit={handleJoinByCode}
                    className="df-option p-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                      <Radio className="w-4 h-4 text-amber-300 shrink-0" />
                      <label
                        htmlFor="mp-join-code-input"
                        className="font-display text-[11px] text-amber-200 font-bold tracking-wider uppercase whitespace-nowrap"
                      >
                        Code Salon :
                      </label>
                      <input
                        id="mp-join-code-input"
                        type="text"
                        data-testid="mp-join-code-input"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="Ex: K7M9X"
                        className="bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1.5 text-xs text-amber-200 font-bold uppercase tracking-[0.14em] flex-1 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <FantasyButton
                      type="submit"
                      variant="gold"
                      size="sm"
                      disabled={!joinCodeInput.trim() || transportType === 'connecting'}
                    >
                      {transportType === 'connecting' ? 'Connexion...' : 'Rejoindre le Code'}
                    </FantasyButton>
                  </form>

                  {(transportType === 'connecting' || transportType === 'reconnecting') && (
                    <div className="df-option border-amber-500/60 p-2.5 text-xs text-amber-200 flex items-center justify-between gap-2">
                      <span>
                        {netStats.phase === 'ice_relay'
                          ? 'Connexion directe bloquée par la box/4G — bascule automatique sur relais TURN...'
                          : 'Recherche du salon et négociation P2P directe (STUN + TURN)...'}
                      </span>
                      <button
                        type="button"
                        onClick={handleLeaveRoom}
                        className="df-hud-btn px-2.5 py-1 text-[11px] text-stone-300 cursor-pointer shrink-0"
                      >
                        Annuler
                      </button>
                    </div>
                  )}

                  {/* Active Rooms List */}
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center text-xs text-stone-400">
                      <span className="font-display font-bold tracking-wider uppercase text-amber-200/85 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-amber-300" />
                        Salons actifs ({availableRooms.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => multiplayer.getRooms()}
                        className="df-hud-btn px-2.5 py-1 text-[11px] text-amber-200 flex items-center gap-1.5 cursor-pointer font-bold"
                        title="Actualiser la liste des salons"
                      >
                        <RefreshCw className="w-3 h-3 text-amber-300" />
                        <span>Actualiser</span>
                      </button>
                    </div>

                    {availableRooms.length === 0 ? (
                      <div className="df-option p-8 text-center border-dashed flex flex-col items-center gap-3">
                        <Users className="w-8 h-8 text-amber-700/60" />
                        <div>
                          <p className="font-display text-amber-200/90 text-xs font-bold uppercase tracking-wider">
                            {isVerified
                              ? 'Aucun salon ouvert en ce moment'
                              : 'Créez ou restaurez votre ID pour voir les salons centralisés'}
                          </p>
                          <p className="text-stone-400 text-[11px] mt-1">
                            {isVerified
                              ? 'Créez le premier salon (ouvert ou avec mot de passe) et invitez vos amis.'
                              : 'Vous pouvez aussi créer un salon ou rejoindre directement via un code de salon P2P.'}
                          </p>
                        </div>
                        <FantasyButton
                          variant="gold"
                          size="sm"
                          onClick={() => setActiveTab('create')}
                        >
                          Créer un salon
                        </FantasyButton>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {availableRooms.map((r) => (
                          <div
                            key={r.id}
                            data-testid={`lobby-card-${r.id}`}
                            className="df-option p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex justify-between items-start gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {r.hasPassword && (
                                    <Lock
                                      className="w-3.5 h-3.5 text-amber-400 shrink-0"
                                      aria-label="Salon protégé par mot de passe"
                                    />
                                  )}
                                  <h4 className="font-display text-sm font-bold text-amber-100 truncate">
                                    {r.name}
                                  </h4>
                                </div>
                                <span className="text-[11px] text-stone-400 block mt-0.5 truncate">
                                  Hôte : <strong className="text-amber-300">{r.hostName}</strong> · Code :{' '}
                                  <span className="text-amber-200 font-bold">{r.id}</span>
                                </span>
                              </div>
                              <span
                                className={`df-kbd px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  r.mode === 'waves'
                                    ? 'text-amber-300'
                                    : r.mode === 'pvp'
                                    ? 'text-rose-300'
                                    : 'text-sky-300'
                                }`}
                              >
                                {r.mode === 'waves' ? 'Vagues' : r.mode === 'pvp' ? 'PvP' : 'CTF'}
                              </span>
                            </div>

                            <div className="flex justify-between items-center border-t border-amber-900/35 pt-2">
                              <div className="flex items-center gap-2 text-[11px] text-stone-400">
                                <span>
                                  {r.playerCount}/{r.maxPlayers} joueurs
                                </span>
                                {r.hasPassword && (
                                  <span className="text-[10px] text-amber-300/90">· Mot de passe</span>
                                )}
                              </div>
                              <FantasyButton
                                variant="gold"
                                size="sm"
                                disabled={r.playerCount >= r.maxPlayers}
                                onClick={() => void requestJoinRoom(r)}
                              >
                                {r.playerCount >= r.maxPlayers
                                  ? 'Complet'
                                  : r.hasPassword
                                  ? 'Déverrouiller'
                                  : 'Rejoindre'}
                              </FantasyButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : activeTab === 'create' ? (
                /* Create Room Form */
                <form onSubmit={handleCreateRoom} className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="create-room-name-input"
                        className="font-display text-xs text-amber-200 font-bold tracking-wider uppercase"
                      >
                        Nom du Salon :
                      </label>
                      <input
                        id="create-room-name-input"
                        data-testid="create-room-name-input"
                        type="text"
                        value={createRoomName}
                        onChange={(e) => setCreateRoomName(e.target.value)}
                        placeholder={`Ex: Colonie de ${pseudo || 'Reine'}`}
                        maxLength={40}
                        className="bg-[#090605] border border-amber-800/60 rounded-md px-3 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400 font-mono shadow-inner"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="create-room-password-input"
                        className="font-display text-xs text-amber-200 font-bold tracking-wider uppercase flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-300" />
                        <span>Mot de passe (optionnel) :</span>
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="create-room-password-input"
                          data-testid="create-room-password-input"
                          type={showCreatePassword ? 'text' : 'password'}
                          value={createRoomPassword}
                          onChange={(e) => setCreateRoomPassword(e.target.value)}
                          placeholder="Laissez vide pour un salon ouvert"
                          maxLength={MAX_ROOM_PASSWORD_LENGTH}
                          autoComplete="new-password"
                          className="w-full bg-[#090605] border border-amber-800/60 rounded-md pl-3 pr-9 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400 font-mono shadow-inner"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCreatePassword((prev) => !prev)}
                          className="absolute right-2 text-stone-400 hover:text-amber-300 p-1 cursor-pointer"
                          aria-label={
                            showCreatePassword
                              ? 'Masquer le mot de passe du salon'
                              : 'Afficher le mot de passe du salon'
                          }
                        >
                          {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Mode Configuration Cards */}
                  <div className="flex flex-col gap-2">
                    <span className="font-display text-xs text-amber-200 font-bold tracking-wider uppercase flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 text-amber-300" />
                      Choix du Mode de Jeu
                    </span>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCreateMode('waves')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'waves' ? 'df-option-gold' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-amber-300 font-display font-bold text-sm mb-1">
                            <Waves className="w-4 h-4" />
                            <span>Vagues d’Attaques</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            Coopérez pour miner, vous étendre sur le mucus et repousser les invasions souterraines (Boss toutes les 5 vagues).
                          </p>
                        </div>

                        {createMode === 'waves' && (
                          <div className="mt-3 pt-2 border-t border-amber-800/50 flex items-center justify-between text-[10px]">
                            <span className="text-stone-400">Objectif :</span>
                            <div className="flex gap-1">
                              {[10, 20, 999].map((w) => (
                                <span
                                  key={w}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCreateWaveLimit(w);
                                  }}
                                  className={`df-hud-btn px-1.5 py-0.5 cursor-pointer font-bold ${
                                    createWaveLimit === w ? 'df-hud-btn-gold' : 'text-stone-400'
                                  }`}
                                >
                                  {w === 999 ? 'Infini' : `${w} v.`}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setCreateMode('pvp')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'pvp' ? 'df-option-crimson' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-rose-300 font-display font-bold text-sm mb-1">
                            <Swords className="w-4 h-4" />
                            <span>Match à Mort</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            Chaque joueur défend son terrier et sa Reine. Récoltez en zone neutre, levez votre armée et abattez les Reines adverses !
                          </p>
                        </div>

                        <div className="mt-3 pt-2 border-t border-amber-900/40 text-[10px] text-rose-300 font-display uppercase tracking-wider font-bold">
                          PvP Total
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCreateMode('ctf')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'ctf' ? 'border-sky-400 bg-sky-950/45' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-sky-300 font-display font-bold text-sm mb-1">
                            <Flag className="w-4 h-4" />
                            <span>Capture Drapeau</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            La Relique Sacrée de Nectar est au centre. Récupérez-la avec vos combattants et ramenez-la dans votre base !
                          </p>
                        </div>

                        {createMode === 'ctf' && (
                          <div className="mt-3 pt-2 border-t border-sky-800/50 flex items-center justify-between text-[10px]">
                            <span className="text-stone-400">Objectif :</span>
                            <div className="flex gap-1">
                              {[3, 5, 7].map((s) => (
                                <span
                                  key={s}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCreateFlagScore(s);
                                  }}
                                  className={`df-hud-btn px-1.5 py-0.5 cursor-pointer font-bold ${
                                    createFlagScore === s ? 'df-hud-btn-sky' : 'text-stone-400'
                                  }`}
                                >
                                  {s} rel.
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </button>
                    </div>
                  </div>

                  <FantasyButton
                    type="submit"
                    variant="gold"
                    size="lg"
                    data-testid="create-room-submit-btn"
                    icon={createRoomPassword.trim() ? <Lock className="w-4 h-4" /> : <Crown className="w-4 h-4" />}
                    className="w-full mt-2"
                  >
                    {createRoomPassword.trim()
                      ? 'Créer et ouvrir le salon protégé'
                      : 'Créer et ouvrir le salon'}
                  </FantasyButton>
                </form>
              ) : (
                /* Friends System Tab */
                <FriendsPanel
                  pseudo={pseudo}
                  friends={friends}
                  friendProfiles={friendProfiles}
                  incomingRequests={incomingRequests}
                  outgoingRequests={outgoingRequests}
                  roomInvites={roomInvites}
                  currentRoom={currentRoom}
                  onRefreshProfiles={() => void refreshFriendProfiles(friends)}
                  onJoinRoomFromFriend={(room) => void handleJoinFromFriend(room)}
                />
              )}
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* 3. PASSWORD VERIFICATION MODAL OVERLAY                   */}
        {/* ======================================================== */}
        {pendingPasswordJoin && (
          <div className="absolute inset-0 z-30 bg-black/80 flex items-center justify-center p-4">
            <form
              onSubmit={handleConfirmPasswordJoin}
              className="df-panel w-full max-w-sm rounded-xl p-5 flex flex-col gap-3.5 font-mono"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-200">
                  <Lock className="w-4 h-4 text-amber-400" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider">
                    Salon protégé
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPasswordJoin(null)}
                  className="text-stone-400 hover:text-amber-200 p-1 cursor-pointer"
                  aria-label="Fermer la fenêtre mot de passe"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-stone-300 leading-relaxed">
                Entrez le mot de passe pour rejoindre{' '}
                <strong className="text-amber-200">{pendingPasswordJoin.roomName}</strong> ({pendingPasswordJoin.roomId}).
              </p>

              <div className="relative flex items-center">
                <input
                  type={showJoinPassword ? 'text' : 'password'}
                  autoFocus
                  value={joinPasswordInput}
                  onChange={(e) => {
                    setJoinPasswordInput(e.target.value);
                    if (joinPasswordError) setJoinPasswordError(null);
                  }}
                  maxLength={MAX_ROOM_PASSWORD_LENGTH}
                  placeholder="Mot de passe du salon..."
                  aria-label="Mot de passe du salon"
                  className="w-full bg-[#090605] border border-amber-700/70 rounded-md pl-3 pr-9 py-2 text-xs text-amber-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowJoinPassword((prev) => !prev)}
                  className="absolute right-2 text-stone-400 hover:text-amber-300 p-1 cursor-pointer"
                  aria-label={showJoinPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showJoinPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {joinPasswordError && (
                <p role="alert" className="text-[11px] text-rose-300">
                  {joinPasswordError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingPasswordJoin(null)}
                  className="df-hud-btn px-3 py-1.5 text-xs text-stone-300 cursor-pointer"
                >
                  Annuler
                </button>
                <FantasyButton type="submit" variant="gold" size="sm">
                  Rejoindre
                </FantasyButton>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
