import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { AvatarId, AVATAR_OPTIONS } from '../components/AvatarBadge';
import { db, handleFirestoreError, OperationType } from '../firebase';

export const ORGANIZER_EMAIL = 'nurelasilbekov64@gmail.com';
export const DEFAULT_CLASS_ROOMS = ['CLASS7', 'CLASS8', 'CLASS9'] as const;

export function isOrganizerUser(user: User | null): boolean {
  if (!user || user.isAnonymous) return false;
  return (
    Boolean(user.emailVerified) &&
    (user.email ?? '').trim().toLowerCase() === ORGANIZER_EMAIL
  );
}

export interface RoomPlayerRecord {
  uid: string;
  roomCode: string;
  fullName: string;
  avatarId: AvatarId;
  solvedCount: number;
  solvedIds: number[];
  questCompleted: boolean;
  bonusSolved: boolean;
  score: number;
  elapsedSeconds: number;
  updatedAtMs?: number;
}

export const MAX_QUEST_SECONDS = 1800;

export function clampElapsedSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0;
  return Math.max(0, Math.min(MAX_QUEST_SECONDS, Math.round(seconds)));
}

export function formatElapsedTime(seconds?: number): string {
  const safe = clampElapsedSeconds(seconds ?? 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function comparePlayersByScoreAndTime(
  a: {
    score: number;
    elapsedSeconds?: number;
    updatedAtMs?: number;
    solvedCount?: number;
    fullName?: string;
  },
  b: {
    score: number;
    elapsedSeconds?: number;
    updatedAtMs?: number;
    solvedCount?: number;
    fullName?: string;
  }
): number {
  // 1. Больше баллов -> выше
  if (b.score !== a.score) return b.score - a.score;

  // 2. При равных баллах: кто сдал быстрее (меньше затраченных секунд), тот выше; кто работал дольше — после него
  const aTime = a.elapsedSeconds ?? Number.MAX_SAFE_INTEGER;
  const bTime = b.elapsedSeconds ?? Number.MAX_SAFE_INTEGER;
  if (aTime !== bTime) return aTime - bTime;

  // 3. При точном совпадении секунд: кто завершил раньше по серверному времени
  const aUpdated = a.updatedAtMs ?? Number.MAX_SAFE_INTEGER;
  const bUpdated = b.updatedAtMs ?? Number.MAX_SAFE_INTEGER;
  if (aUpdated !== bUpdated) return aUpdated - bUpdated;

  const aSolved = a.solvedCount ?? 0;
  const bSolved = b.solvedCount ?? 0;
  if (bSolved !== aSolved) return bSolved - aSolved;

  return (a.fullName ?? '').localeCompare(b.fullName ?? '', 'ru');
}

export function sanitizeRoomCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return cleaned;
}

export function sanitizeFullName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 64);
  return trimmed.length >= 3 ? trimmed : 'Ученик';
}

export function sanitizeAvatarId(raw: string): AvatarId {
  const valid = AVATAR_OPTIONS.some((a) => a.id === raw);
  return valid ? (raw as AvatarId) : 'bolt';
}

export function computeScore(
  solvedCount: number,
  questCompleted: boolean,
  bonusSolved: boolean
): number {
  return (
    solvedCount * 100 + (questCompleted ? 500 : 0) + (bonusSolved ? 200 : 0)
  );
}

export async function loadUserProfile(
  uid: string
): Promise<{ lastRoomCode?: string } | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      lastRoomCode:
        typeof data.lastRoomCode === 'string' ? data.lastRoomCode : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: User,
  roomCode: string
): Promise<void> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const validRoom = sanitizeRoomCode(roomCode);
  const email = (user.email || `${uid}@student.local`).slice(0, 254);
  const displayName = (user.displayName || 'Ученик').trim().slice(0, 80) || 'Ученик';

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email,
        displayName,
        lastRoomCode: validRoom,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        lastRoomCode: validRoom,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function joinOrLoadRoomPlayer(
  user: User,
  roomCode: string,
  fullName: string,
  avatarId: AvatarId
): Promise<RoomPlayerRecord> {
  const validRoom = sanitizeRoomCode(roomCode);
  const validFullName = sanitizeFullName(fullName);
  const validAvatar = sanitizeAvatarId(avatarId);
  const path = `rooms/${validRoom}/players/${user.uid}`;

  try {
    const ref = doc(db, 'rooms', validRoom, 'players', user.uid);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const initialRecord: RoomPlayerRecord = {
        uid: user.uid,
        roomCode: validRoom,
        fullName: validFullName,
        avatarId: validAvatar,
        solvedCount: 0,
        solvedIds: [],
        questCompleted: false,
        bonusSolved: false,
        score: 0,
        elapsedSeconds: 0,
      };
      await setDoc(ref, {
        ...initialRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return initialRecord;
    }

    const existing = snap.data();
    const existingIds = Array.isArray(existing.solvedIds)
      ? existing.solvedIds
          .filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 19)
          .slice(0, 19)
      : [];
    const solvedCount = existingIds.length;
    const questCompleted = Boolean(existing.questCompleted);
    const bonusSolved = Boolean(existing.bonusSolved);
    const score =
      typeof existing.score === 'number'
        ? Math.max(
            existing.score,
            computeScore(solvedCount, questCompleted, bonusSolved)
          )
        : computeScore(solvedCount, questCompleted, bonusSolved);
    const hasElapsed = typeof existing.elapsedSeconds === 'number';
    const elapsedSeconds = hasElapsed
      ? clampElapsedSeconds(existing.elapsedSeconds)
      : 0;

    await updateDoc(
      ref,
      hasElapsed
        ? {
            fullName: validFullName,
            avatarId: validAvatar,
            updatedAt: serverTimestamp(),
          }
        : {
            fullName: validFullName,
            avatarId: validAvatar,
            elapsedSeconds,
            updatedAt: serverTimestamp(),
          }
    );

    return {
      uid: user.uid,
      roomCode: validRoom,
      fullName: validFullName,
      avatarId: validAvatar,
      solvedCount,
      solvedIds: existingIds,
      questCompleted,
      bonusSolved,
      score,
      elapsedSeconds,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncRoomProgress(
  uid: string,
  roomCode: string,
  solvedIds: number[],
  questCompleted: boolean,
  bonusSolved: boolean,
  elapsedSeconds: number
): Promise<void> {
  const validRoom = sanitizeRoomCode(roomCode);
  const boundedIds = Array.from(
    new Set(solvedIds.filter((n) => Number.isInteger(n) && n >= 1 && n <= 19))
  )
    .sort((a, b) => a - b)
    .slice(0, 19);
  const solvedCount = boundedIds.length;
  const safeBonus = Boolean(bonusSolved);
  const score = computeScore(solvedCount, questCompleted, safeBonus);
  const safeElapsed = clampElapsedSeconds(elapsedSeconds);
  const path = `rooms/${validRoom}/players/${uid}`;

  try {
    await updateDoc(doc(db, 'rooms', validRoom, 'players', uid), {
      solvedCount,
      solvedIds: boundedIds,
      questCompleted,
      bonusSolved: safeBonus,
      score,
      elapsedSeconds: safeElapsed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRoomPlayer(
  roomCode: string,
  uid: string
): Promise<void> {
  const validRoom = sanitizeRoomCode(roomCode);
  const path = `rooms/${validRoom}/players/${uid}`;
  try {
    await deleteDoc(doc(db, 'rooms', validRoom, 'players', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeRoomLeaderboard(
  roomCode: string,
  onPlayers: (players: RoomPlayerRecord[]) => void
): Unsubscribe {
  const validRoom = sanitizeRoomCode(roomCode);
  const path = `rooms/${validRoom}/players`;
  const q = query(
    collection(db, 'rooms', validRoom, 'players'),
    where('roomCode', '==', validRoom),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoomPlayerRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const solvedIds = Array.isArray(data.solvedIds)
          ? data.solvedIds.filter((n): n is number => typeof n === 'number')
          : [];
        const createdAtMs =
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? data.createdAt.toMillis()
            : undefined;
        const updatedAtMs =
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : undefined;
        const elapsedSeconds =
          typeof data.elapsedSeconds === 'number'
            ? clampElapsedSeconds(data.elapsedSeconds)
            : createdAtMs !== undefined && updatedAtMs !== undefined
              ? clampElapsedSeconds(Math.round((updatedAtMs - createdAtMs) / 1000))
              : 0;
        return {
          uid: String(data.uid || d.id),
          roomCode: String(data.roomCode || validRoom),
          fullName: String(data.fullName || data.nickname || 'Ученик'),
          avatarId: sanitizeAvatarId(String(data.avatarId || 'bolt')),
          solvedCount:
            typeof data.solvedCount === 'number'
              ? data.solvedCount
              : solvedIds.length,
          solvedIds,
          questCompleted: Boolean(data.questCompleted),
          bonusSolved: Boolean(data.bonusSolved),
          score: typeof data.score === 'number' ? data.score : 0,
          elapsedSeconds,
          updatedAtMs,
        };
      });

      list.sort(comparePlayersByScoreAndTime);

      onPlayers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllRoomsLeaderboard(
  roomCodes: string[],
  onPlayers: (players: RoomPlayerRecord[]) => void
): Unsubscribe {
  const normalizedRooms = Array.from(
    new Set(roomCodes.map(sanitizeRoomCode).filter((r) => r.length >= 3))
  );
  const byRoom: Record<string, RoomPlayerRecord[]> = {};

  const emitMerged = () => {
    const merged = Object.values(byRoom).flat();
    merged.sort(comparePlayersByScoreAndTime);
    onPlayers(merged);
  };

  const unsubs = normalizedRooms.map((room) =>
    subscribeRoomLeaderboard(room, (roomPlayers) => {
      byRoom[room] = roomPlayers;
      emitMerged();
    })
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
