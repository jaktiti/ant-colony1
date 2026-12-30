import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import {
  clampPseudoForFirestore,
  clearSavedAccountId,
  deriveAccountCredentials,
  generateAccountId,
  generateFriendCode,
  isValidAccountId,
  loadSavedAccountId,
  mapFirebaseAuthError,
  normalizeAccountId,
  PresenceStatus,
  saveAccountId,
} from './socialUtils';

export interface MyFirebaseProfile {
  uid: string;
  email: string;
  pseudo: string;
  friendCode: string;
  presence: PresenceStatus;
  currentRoomId: string;
  currentRoomName: string;
  currentRoomHasPassword: boolean;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  /** True whenever an authenticated Account ID session is active */
  isVerified: boolean;
  /** Locally stored secret Account ID (XXXX-XXXX-XXXX-XXXX) for backup/restore in Settings */
  accountId: string | null;
  profile: MyFirebaseProfile | null;
  profileLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthMessages: () => void;
  createGeneratedAccountId: (rawPseudo?: string) => Promise<{ ok: boolean; accountId?: string }>;
  restoreAccountById: (rawAccountId: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  syncProfilePseudo: (nextPseudo: string) => Promise<void>;
  updatePresence: (
    presence: PresenceStatus,
    room?: { roomId: string; roomName: string; hasPassword: boolean } | null
  ) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Erreur inattendue dans le module réseau.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 text-amber-100 font-mono">
          <div className="df-panel max-w-md w-full rounded-xl p-5 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-rose-300">
              Incident de synchronisation Firebase
            </h2>
            <p className="text-xs text-stone-300 leading-relaxed break-words">
              Une erreur de droits ou de connexion est survenue. Rechargez ou réessayez pour continuer.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="df-hud-btn df-hud-btn-gold px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer self-end"
            >
              Réessayer
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const FirebaseProvider: React.FC<{
  pseudo: string;
  onSyncLocalPseudo?: (pseudo: string) => void;
  children: React.ReactNode;
}> = ({ pseudo, onSyncLocalPseudo, children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(() => loadSavedAccountId());
  const [profile, setProfile] = useState<MyFirebaseProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const pseudoRef = useRef(pseudo);
  pseudoRef.current = pseudo;
  const onSyncLocalPseudoRef = useRef(onSyncLocalPseudo);
  onSyncLocalPseudoRef.current = onSyncLocalPseudo;
  const lastPresenceKeyRef = useRef<string>('');

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const ensureAccountDocuments = useCallback(async (firebaseUser: User) => {
    setProfileLoading(true);
    const uid = firebaseUser.uid;
    const userRef = doc(db, 'users', uid);

    try {
      const existingSnap = await getDoc(userRef);
      if (existingSnap.exists()) {
        const data = existingSnap.data() as Record<string, unknown>;
        const storedPseudo = clampPseudoForFirestore(
          String(data.pseudo || pseudoRef.current || firebaseUser.displayName || 'Fourmi')
        );
        const friendCode = String(data.friendCode || '');

        const loaded: MyFirebaseProfile = {
          uid,
          email: String(data.email || firebaseUser.email || ''),
          pseudo: storedPseudo,
          friendCode,
          presence: 'online',
          currentRoomId: '',
          currentRoomName: '',
          currentRoomHasPassword: false,
        };
        setProfile(loaded);

        if (!pseudoRef.current.trim() && storedPseudo) {
          onSyncLocalPseudoRef.current?.(storedPseudo);
        }

        // Ensure profile doc exists and mark online once
        const profileRef = doc(db, 'profiles', uid);
        const profSnap = await getDoc(profileRef);
        if (profSnap.exists()) {
          await updateDoc(profileRef, {
            presence: 'online',
            currentRoomId: '',
            currentRoomName: '',
            currentRoomHasPassword: false,
            updatedAt: serverTimestamp(),
          });
          lastPresenceKeyRef.current = 'online|||false';
        }
        return;
      }

      // First-time bootstrap: reserve a unique friendCode and create users + profiles + friendCodes atomically
      const initialPseudo = clampPseudoForFirestore(
        pseudoRef.current || firebaseUser.displayName || 'Fourmi'
      );
      const email = String(firebaseUser.email || `id-${uid.slice(0, 16)}@antcolony.id`).slice(0, 254);

      let chosenCode = generateFriendCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const codeSnap = await getDoc(doc(db, 'friendCodes', chosenCode));
        if (!codeSnap.exists()) break;
        chosenCode = generateFriendCode();
      }

      const batch = writeBatch(db);
      batch.set(userRef, {
        uid,
        email,
        pseudo: initialPseudo,
        friendCode: chosenCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'profiles', uid), {
        uid,
        pseudo: initialPseudo,
        friendCode: chosenCode,
        presence: 'online',
        currentRoomId: '',
        currentRoomName: '',
        currentRoomHasPassword: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'friendCodes', chosenCode), {
        uid,
        pseudo: initialPseudo,
        friendCode: chosenCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      lastPresenceKeyRef.current = 'online|||false';
      setProfile({
        uid,
        email,
        pseudo: initialPseudo,
        friendCode: chosenCode,
        presence: 'online',
        currentRoomId: '',
        currentRoomName: '',
        currentRoomHasPassword: false,
      });

      if (!pseudoRef.current.trim()) {
        onSyncLocalPseudoRef.current?.(initialPseudo);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        lastPresenceKeyRef.current = '';
        return;
      }
      setAccountId(loadSavedAccountId());
      void ensureAccountDocuments(nextUser).catch((err) => {
        console.error('[Firebase] Failed to load profile:', err);
        setAuthError('Impossible de charger votre profil Firebase.');
      });
    });
    return unsubscribe;
  }, [ensureAccountDocuments]);

  const createGeneratedAccountId = useCallback(
    async (rawPseudo?: string): Promise<{ ok: boolean; accountId?: string }> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        if (profile && auth.currentUser) {
          await updateDoc(doc(db, 'profiles', profile.uid), {
            presence: 'offline',
            currentRoomId: '',
            currentRoomName: '',
            currentRoomHasPassword: false,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        const freshId = generateAccountId();
        const { email, password } = await deriveAccountCredentials(freshId);
        const cleanPseudo = clampPseudoForFirestore(rawPseudo || pseudoRef.current || 'Fourmi');

        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: cleanPseudo }).catch(() => {});

        saveAccountId(freshId);
        setAccountId(freshId);
        setAuthNotice(
          'ID de compte créé et connecté ! Retrouvez-le à tout moment dans Paramètres → Compte pour le sauvegarder.'
        );
        return { ok: true, accountId: freshId };
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return { ok: false };
      } finally {
        setAuthBusy(false);
      }
    },
    [profile]
  );

  const restoreAccountById = useCallback(
    async (rawAccountId: string): Promise<boolean> => {
      const normalized = normalizeAccountId(rawAccountId);
      if (!isValidAccountId(normalized)) {
        setAuthError('Format d’ID invalide. Saisissez les 16 caractères (ex. A7K9-M2P4-X8B3-N5Q6).');
        return false;
      }

      setAuthBusy(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        if (profile && auth.currentUser) {
          await updateDoc(doc(db, 'profiles', profile.uid), {
            presence: 'offline',
            currentRoomId: '',
            currentRoomName: '',
            currentRoomHasPassword: false,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        const { email, password } = await deriveAccountCredentials(normalized);
        await signInWithEmailAndPassword(auth, email, password);

        saveAccountId(normalized);
        setAccountId(normalized);
        setAuthNotice('Compte restauré avec succès ! Vos amis et votre profil ont été récupérés.');
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [profile]
  );

  const updatePresence = useCallback(
    async (
      presence: PresenceStatus,
      room?: { roomId: string; roomName: string; hasPassword: boolean } | null
    ) => {
      if (!auth.currentUser || !profile) return;
      const roomId = room?.roomId ? room.roomId.trim().toUpperCase().slice(0, 20) : '';
      const roomName = room?.roomName ? room.roomName.trim().slice(0, 40) : '';
      const hasPassword = Boolean(room?.hasPassword);
      const key = `${presence}|${roomId}|${roomName}|${hasPassword}`;
      if (key === lastPresenceKeyRef.current) return;
      lastPresenceKeyRef.current = key;

      const path = `profiles/${profile.uid}`;
      try {
        await updateDoc(doc(db, 'profiles', profile.uid), {
          presence,
          currentRoomId: roomId,
          currentRoomName: roomName,
          currentRoomHasPassword: hasPassword,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                presence,
                currentRoomId: roomId,
                currentRoomName: roomName,
                currentRoomHasPassword: hasPassword,
              }
            : prev
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [profile]
  );

  const syncProfilePseudo = useCallback(
    async (nextPseudo: string) => {
      if (!auth.currentUser || !profile) return;
      const clean = clampPseudoForFirestore(nextPseudo, profile.pseudo);
      if (clean === profile.pseudo) return;

      const path = `profiles/${profile.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', profile.uid), {
          pseudo: clean,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'profiles', profile.uid), {
          pseudo: clean,
          updatedAt: serverTimestamp(),
        });
        if (profile.friendCode) {
          batch.update(doc(db, 'friendCodes', profile.friendCode), {
            pseudo: clean,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        setProfile((prev) => (prev ? { ...prev, pseudo: clean } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [profile]
  );

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      if (profile && auth.currentUser) {
        await updateDoc(doc(db, 'profiles', profile.uid), {
          presence: 'offline',
          currentRoomId: '',
          currentRoomName: '',
          currentRoomHasPassword: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await signOut(auth);
      clearSavedAccountId();
      setAccountId(null);
      setProfile(null);
      lastPresenceKeyRef.current = '';
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, [profile]);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isVerified: Boolean(user),
        accountId,
        profile,
        profileLoading,
        authBusy,
        authError,
        authNotice,
        clearAuthMessages,
        createGeneratedAccountId,
        restoreAccountById,
        signOutUser,
        syncProfilePseudo,
        updatePresence,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside <FirebaseProvider>');
  }
  return ctx;
}
