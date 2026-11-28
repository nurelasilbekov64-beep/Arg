import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BONUS_ANSWER,
  BONUS_QUESTION_NUMBER,
  BONUS_QUESTION_TEXT,
  FINAL_PHRASE,
  FINAL_PHRASE_WORDS,
  FINAL_QUESTION_NUMBER,
  PUZZLES,
} from './data/puzzles';
import { audioManager } from './utils/audioManager';
import NeonConfetti from './components/NeonConfetti';
import KahootLobby from './components/KahootLobby';
import LeaderboardPanel from './components/LeaderboardPanel';
import OrganizerDashboard from './components/OrganizerDashboard';
import FinalResultsPanel from './components/FinalResultsPanel';
import PuzzleVisualCanvas from './components/PuzzleVisualCanvas';
import { AvatarBadge, AvatarId } from './components/AvatarBadge';
import { auth, googleProvider } from './firebase';
import {
  computeScore,
  isOrganizerUser,
  joinOrLoadRoomPlayer,
  ORGANIZER_EMAIL,
  RoomPlayerRecord,
  subscribeRoomLeaderboard,
  syncRoomProgress,
} from './services/questSync';

interface PuzzleFeedback {
  type: 'success' | 'error';
  message: string;
}

const NEON_TOKEN_THEMES = [
  'border-[#00e5ff]/75 bg-[#00e5ff]/15 text-[#7ef3ff] shadow-[0_0_12px_rgba(0,229,255,0.28)]',
  'border-[#ff2e63]/75 bg-[#ff2e63]/15 text-[#ff8aa8] shadow-[0_0_12px_rgba(255,46,99,0.28)]',
  'border-[#ffb800]/75 bg-[#ffb800]/15 text-[#ffe17d] shadow-[0_0_12px_rgba(255,184,0,0.25)]',
  'border-[#00e676]/75 bg-[#00e676]/15 text-[#7dffb3] shadow-[0_0_12px_rgba(0,230,118,0.25)]',
  'border-[#a855f7]/75 bg-[#a855f7]/18 text-[#dbb4fe] shadow-[0_0_12px_rgba(168,85,247,0.28)]',
];

function getTierAccent(puzzleId: number): { bar: string; text: string } {
  if (puzzleId <= 5) {
    return { bar: 'from-[#00e5ff] to-[#0284c7]', text: 'text-[#38bdf8]' };
  }
  if (puzzleId <= 10) {
    return { bar: 'from-[#ff2e63] to-[#db2777]', text: 'text-[#ff7597]' };
  }
  if (puzzleId <= 15) {
    return { bar: 'from-[#ffb800] to-[#ea580c]', text: 'text-[#ffd154]' };
  }
  return { bar: 'from-[#00e676] to-[#7c3aed]', text: 'text-[#5eead4]' };
}

function normalizeInput(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

function normalizeFinalPhrase(value: string): string {
  return value
    .trim()
    .replace(/[?!.,«»"']/g, '')
    .replace(/\s+/g, ' ')
    .replace(/Ё/g, 'Е')
    .toUpperCase();
}

const QUEST_DURATION_SECONDS = 30 * 60;

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  // Session & role state (participant vs organizer)
  const [user, setUser] = useState<User | null>(null);
  const [joining, setJoining] = useState<boolean>(false);
  const [organizerSigningIn, setOrganizerSigningIn] = useState<boolean>(false);
  const [organizerAuthError, setOrganizerAuthError] = useState<string | null>(null);
  const [organizerToken, setOrganizerToken] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'lobby' | 'participant' | 'organizer'>(
    'lobby'
  );
  const [isCloudMode, setIsCloudMode] = useState<boolean>(false);
  const [roomCode, setRoomCode] = useState<string>('CLASS7');
  const [fullName, setFullName] = useState<string>('');
  const [avatarId, setAvatarId] = useState<AvatarId>('bolt');
  const [leaderboard, setLeaderboard] = useState<RoomPlayerRecord[]>([]);

  // Quest puzzle state
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [solvedMap, setSolvedMap] = useState<Record<number, boolean>>({});
  const [hintOpenMap, setHintOpenMap] = useState<Record<number, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<number, PuzzleFeedback | null>>({});

  // Финальный этап
  const [finalInput, setFinalInput] = useState<string>('');
  const [finalHintOpen, setFinalHintOpen] = useState<boolean>(false);
  const [finalFeedback, setFinalFeedback] = useState<PuzzleFeedback | null>(null);
  const [questCompleted, setQuestCompleted] = useState<boolean>(false);

  // Бонусный вопрос №21
  const [bonusInput, setBonusInput] = useState<string>('');
  const [bonusFeedback, setBonusFeedback] = useState<PuzzleFeedback | null>(null);
  const [bonusSolved, setBonusSolved] = useState<boolean>(false);

  // Интерактивная вставка/ввод 19 букв в 25-буквенное предложение (вопрос 20)
  const [slotEntries, setSlotEntries] = useState<
    { char: string; puzzleId: number | null }[]
  >(() => Array.from({ length: 19 }, () => ({ char: '', puzzleId: null })));
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    QUEST_DURATION_SECONDS
  );
  const [timeExpired, setTimeExpired] = useState<boolean>(false);
  const [copyBlockedNotice, setCopyBlockedNotice] = useState<boolean>(false);

  const puzzleInputRef = useRef<HTMLInputElement | null>(null);
  const puzzleSectionRef = useRef<HTMLElement | null>(null);
  const finalSectionRef = useRef<HTMLElement | null>(null);
  const bonusSectionRef = useRef<HTMLElement | null>(null);
  const resultsSectionRef = useRef<HTMLElement | null>(null);
  const shouldScrollToResultsRef = useRef<boolean>(false);
  const copyNoticeTimerRef = useRef<number | null>(null);
  const slotInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  function triggerCopyBlockedNotice() {
    setCopyBlockedNotice(true);
    if (copyNoticeTimerRef.current !== null) {
      window.clearTimeout(copyNoticeTimerRef.current);
    }
    copyNoticeTimerRef.current = window.setTimeout(() => {
      setCopyBlockedNotice(false);
    }, 2400);
  }

  useEffect(() => {
    return () => {
      if (copyNoticeTimerRef.current !== null) {
        window.clearTimeout(copyNoticeTimerRef.current);
      }
    };
  }, []);

  // Anti-copy keyboard shortcut protection during participant session
  useEffect(() => {
    if (viewMode !== 'participant') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement;

      if (key === 'u' || key === 's' || key === 'p') {
        e.preventDefault();
        triggerCopyBlockedNotice();
        return;
      }
      if (!isInput && (key === 'c' || key === 'x' || key === 'a')) {
        e.preventDefault();
        triggerCopyBlockedNotice();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode]);

  // 30-minute wall-clock accurate countdown during active participant session
  useEffect(() => {
    if (viewMode !== 'participant' || bonusSolved || timeExpired) {
      return;
    }
    const endAtMs = Date.now() + remainingSeconds * 1000;
    const intervalId = window.setInterval(() => {
      const nextLeft = Math.max(0, Math.ceil((endAtMs - Date.now()) / 1000));
      setRemainingSeconds(nextLeft);
      if (nextLeft === 0) {
        window.clearInterval(intervalId);
        shouldScrollToResultsRef.current = true;
        setTimeExpired(true);
        audioManager.playError();
        if (isCloudMode && user) {
          void syncRoomProgress(
            user.uid,
            roomCode,
            solvedIds,
            questCompleted,
            bonusSolved,
            QUEST_DURATION_SECONDS
          );
        }
      }
    }, 250);
    return () => window.clearInterval(intervalId);
    // Intentionally re-arm from current remainingSeconds only when mode or completion state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, bonusSolved, timeExpired]);

  useEffect(() => {
    if ((bonusSolved || timeExpired) && shouldScrollToResultsRef.current) {
      shouldScrollToResultsRef.current = false;
      requestAnimationFrame(() => {
        resultsSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  }, [bonusSolved, timeExpired]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsub();
  }, []);

  // Subscribe to live classroom leaderboard when participant cloud session is active
  useEffect(() => {
    if (viewMode !== 'participant' || !isCloudMode || !user || !roomCode) {
      return;
    }
    const unsub = subscribeRoomLeaderboard(roomCode, (players) => {
      setLeaderboard(players);
    });
    return () => unsub();
  }, [viewMode, isCloudMode, user, roomCode]);

  const activePuzzle = PUZZLES[activeIndex];
  const solvedIds = useMemo(
    () => PUZZLES.filter((p) => solvedMap[p.id]).map((p) => p.id),
    [solvedMap]
  );
  const solvedCount = solvedIds.length;
  const allMainSolved = solvedCount === PUZZLES.length;
  const currentScore = computeScore(solvedCount, questCompleted, bonusSolved);

  const recoveredTokens = useMemo(
    () =>
      PUZZLES.filter((puzzle) => solvedMap[puzzle.id]).map((puzzle) => ({
        puzzleId: puzzle.id,
        letter: puzzle.rewardLetter,
      })),
    [solvedMap]
  );

  const puzzleLetterMap = useMemo(() => {
    const map: Record<number, string> = {};
    for (const p of PUZZLES) {
      map[p.id] = p.rewardLetter;
    }
    return map;
  }, []);

  const insertedPuzzleIds = useMemo(
    () =>
      new Set(
        slotEntries
          .map((entry) => entry.puzzleId)
          .filter((id): id is number => id !== null)
      ),
    [slotEntries]
  );

  const filledSlotsCount = useMemo(
    () => slotEntries.filter((entry) => entry.char !== '').length,
    [slotEntries]
  );

  const assembledFromSlots = useMemo(() => {
    return FINAL_PHRASE_WORDS.map((word) =>
      word.cells
        .map((cell) => {
          if (cell.fixed) return cell.targetChar;
          if (cell.blankIndex === null) return '';
          const entry = slotEntries[cell.blankIndex];
          return entry && entry.char ? entry.char : '_';
        })
        .join('')
    ).join(' ');
  }, [slotEntries]);

  async function handleJoinGame(
    targetRoom: string,
    targetFullName: string,
    targetAvatar: AvatarId
  ) {
    setJoining(true);
    setRoomCode(targetRoom);
    setFullName(targetFullName);
    setAvatarId(targetAvatar);

    try {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        const cred = await signInAnonymously(auth);
        activeUser = cred.user;
      }

      const record = await joinOrLoadRoomPlayer(
        activeUser,
        targetRoom,
        targetFullName,
        targetAvatar
      );

      const mergedSolved: Record<number, boolean> = { ...solvedMap };
      for (const id of record.solvedIds) {
        mergedSolved[id] = true;
      }
      const mergedIds = PUZZLES.filter((p) => mergedSolved[p.id]).map((p) => p.id);
      const mergedCompleted = questCompleted || record.questCompleted;
      const mergedBonus = bonusSolved || record.bonusSolved;
      const localElapsed = QUEST_DURATION_SECONDS - remainingSeconds;
      const mergedElapsed = Math.max(localElapsed, record.elapsedSeconds ?? 0);

      setSolvedMap(mergedSolved);
      setQuestCompleted(mergedCompleted);
      setBonusSolved(mergedBonus);
      if (mergedElapsed > localElapsed) {
        setRemainingSeconds(Math.max(0, QUEST_DURATION_SECONDS - mergedElapsed));
        if (mergedElapsed >= QUEST_DURATION_SECONDS && !mergedBonus) {
          setTimeExpired(true);
        }
      }

      if (
        mergedIds.length > record.solvedCount ||
        (mergedCompleted && !record.questCompleted) ||
        (mergedBonus && !record.bonusSolved)
      ) {
        await syncRoomProgress(
          activeUser.uid,
          targetRoom,
          mergedIds,
          mergedCompleted,
          mergedBonus,
          mergedElapsed
        );
      }

      setUser(activeUser);
      setIsCloudMode(true);
      setViewMode('participant');
    } catch {
      // If Anonymous Auth is not enabled yet in Firebase Console, seamlessly allow local Kahoot play
      setIsCloudMode(false);
      setViewMode('participant');
    } finally {
      setJoining(false);
    }
  }

  async function handleOrganizerSignIn() {
    audioManager.playClick();
    setOrganizerSigningIn(true);
    setOrganizerAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      if (isOrganizerUser(cred.user)) {
        audioManager.playSolved();
        setViewMode('organizer');
      } else {
        audioManager.playError();
        setOrganizerAuthError(
          `Доступ организатора разрешён только для аккаунта ${ORGANIZER_EMAIL} (вы вошли как ${cred.user.email ?? 'неизвестный аккаунт'}).`
        );
      }
    } catch (err) {
      audioManager.playError();
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setOrganizerAuthError(
          'Вход отменён. Нажмите «Войти через Google», чтобы открыть таблицу результатов.'
        );
      } else {
        setOrganizerAuthError(
          'Не удалось выполнить вход через Google. Проверьте всплывающие окна и попробуйте снова.'
        );
      }
    } finally {
      setOrganizerSigningIn(false);
    }
  }

  async function handleOrganizerCodeVerified(token: string) {
    setOrganizerToken(token);
    setOrganizerAuthError(null);
    try {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        const cred = await signInAnonymously(auth);
        activeUser = cred.user;
      }
      setUser(activeUser);
    } catch {
      // Allow opening OrganizerDashboard even if Firebase Anonymous Auth is disabled
    }
    setViewMode('organizer');
  }

  async function handleOrganizerSignOut() {
    audioManager.playClick();
    setOrganizerToken(null);
    try {
      await signOut(auth);
    } finally {
      setUser(null);
      setOrganizerAuthError(null);
      setViewMode('lobby');
    }
  }

  function persistIfCloud(
    nextSolvedIds: number[],
    nextCompleted: boolean,
    nextBonus: boolean
  ) {
    if (!isCloudMode || !user) return;
    const elapsedSeconds = Math.max(0, QUEST_DURATION_SECONDS - remainingSeconds);
    void syncRoomProgress(
      user.uid,
      roomCode,
      nextSolvedIds,
      nextCompleted,
      nextBonus,
      elapsedSeconds
    );
  }

  function handleToggleSound() {
    const nextEnabled = !soundEnabled;
    audioManager.setMuted(!nextEnabled);
    setSoundEnabled(nextEnabled);
    if (nextEnabled) {
      audioManager.playClick();
    }
  }

  function handleSelectPuzzle(index: number) {
    audioManager.playClick();
    setActiveIndex(index);
    requestAnimationFrame(() => {
      puzzleInputRef.current?.focus();
    });
  }

  function handlePuzzleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (timeExpired && !bonusSolved) {
      audioManager.playError();
      setFeedbackMap((prev) => ({
        ...prev,
        [activePuzzle.id]: {
          type: 'error',
          message: 'Время квеста (30:00) вышло. Итоговые результаты открыты ниже.',
        },
      }));
      return;
    }
    const puzzle = activePuzzle;
    const raw = answers[puzzle.id] ?? '';
    const cleaned = normalizeInput(raw);

    if (!cleaned) {
      audioManager.playError();
      setFeedbackMap((prev) => ({
        ...prev,
        [puzzle.id]: {
          type: 'error',
          message: 'Введите ответ перед отправкой.',
        },
      }));
      return;
    }

    if (puzzle.acceptedAnswers.includes(cleaned)) {
      audioManager.playSolved();
      const alreadySolved = Boolean(solvedMap[puzzle.id]);
      if (!alreadySolved) {
        const nextSolvedMap = { ...solvedMap, [puzzle.id]: true };
        setSolvedMap(nextSolvedMap);
        const nextIds = PUZZLES.filter((p) => nextSolvedMap[p.id]).map((p) => p.id);
        persistIfCloud(nextIds, questCompleted, bonusSolved);
      }
      setFeedbackMap((prev) => ({
        ...prev,
        [puzzle.id]: {
          type: 'success',
          message: alreadySolved
            ? `Задание №${puzzle.id} уже засчитано. Полученная буква №${puzzle.id}: ${puzzle.rewardLetter} (выдаётся один раз).`
            : `Верно! +100 очков и буква №${puzzle.id} из 19: ${puzzle.rewardLetter}`,
        },
      }));
    } else {
      audioManager.playError();
      setFeedbackMap((prev) => ({
        ...prev,
        [puzzle.id]: {
          type: 'error',
          message: 'Ответ не подходит. Перепроверьте условие и попробуйте ещё раз.',
        },
      }));
    }
  }

  function handleToggleHint(puzzleId: number) {
    audioManager.playClick();
    setHintOpenMap((prev) => ({ ...prev, [puzzleId]: !prev[puzzleId] }));
  }

  function syncFinalInputFromSlots(
    nextSlots: { char: string; puzzleId: number | null }[]
  ) {
    if (nextSlots.every((entry) => entry.char !== '')) {
      const sentence = FINAL_PHRASE_WORDS.map((word) =>
        word.cells
          .map((cell) => {
            if (cell.fixed) return cell.targetChar;
            if (cell.blankIndex === null) return '';
            return nextSlots[cell.blankIndex]?.char ?? '';
          })
          .join('')
      ).join(' ');
      setFinalInput(sentence);
    }
  }

  function focusSlot(idx: number) {
    setActiveSlotIdx(idx);
    requestAnimationFrame(() => {
      slotInputRefs.current[idx]?.focus();
    });
  }

  function handleInsertToken(puzzleId: number) {
    audioManager.playClick();
    const existingSlot = slotEntries.findIndex((e) => e.puzzleId === puzzleId);
    if (existingSlot !== -1) {
      const nextSlots = [...slotEntries];
      nextSlots[existingSlot] = { char: '', puzzleId: null };
      setSlotEntries(nextSlots);
      focusSlot(existingSlot);
      return;
    }

    let targetSlot = activeSlotIdx;
    if (slotEntries[targetSlot]?.char !== '') {
      const firstEmpty = slotEntries.findIndex((e) => e.char === '');
      if (firstEmpty !== -1) {
        targetSlot = firstEmpty;
      }
    }

    const nextSlots = [...slotEntries];
    nextSlots[targetSlot] = {
      char: puzzleLetterMap[puzzleId] ?? '',
      puzzleId,
    };
    setSlotEntries(nextSlots);
    syncFinalInputFromSlots(nextSlots);

    let nextEmpty = -1;
    for (let offset = 1; offset <= 19; offset++) {
      const candidate = (targetSlot + offset) % 19;
      if (nextSlots[candidate]?.char === '') {
        nextEmpty = candidate;
        break;
      }
    }
    if (nextEmpty !== -1) {
      focusSlot(nextEmpty);
    }
  }

  function handleSlotInputChange(blankIdx: number, rawValue: string) {
    const cleaned = rawValue
      .replace(/[^а-яА-ЯёЁa-zA-Z]/g, '')
      .slice(-1)
      .toUpperCase()
      .replace('Ё', 'Е');

    const nextSlots = [...slotEntries];
    nextSlots[blankIdx] = { char: cleaned, puzzleId: null };
    setSlotEntries(nextSlots);
    syncFinalInputFromSlots(nextSlots);

    if (cleaned) {
      audioManager.playClick();
      if (blankIdx < 18) {
        focusSlot(blankIdx + 1);
      }
    }
  }

  function handleSlotKeyDown(
    blankIdx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key === 'Backspace') {
      if (slotEntries[blankIdx]?.char) {
        e.preventDefault();
        const nextSlots = [...slotEntries];
        nextSlots[blankIdx] = { char: '', puzzleId: null };
        setSlotEntries(nextSlots);
      } else if (blankIdx > 0) {
        e.preventDefault();
        const nextSlots = [...slotEntries];
        nextSlots[blankIdx - 1] = { char: '', puzzleId: null };
        setSlotEntries(nextSlots);
        focusSlot(blankIdx - 1);
      }
    } else if (e.key === 'ArrowLeft' && blankIdx > 0) {
      e.preventDefault();
      focusSlot(blankIdx - 1);
    } else if (e.key === 'ArrowRight' && blankIdx < 18) {
      e.preventDefault();
      focusSlot(blankIdx + 1);
    }
  }

  function handleClearSlots() {
    audioManager.playClick();
    setSlotEntries(
      Array.from({ length: 19 }, () => ({ char: '', puzzleId: null }))
    );
    focusSlot(0);
    setFinalInput('');
    setFinalFeedback(null);
  }

  function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (timeExpired && !bonusSolved) {
      audioManager.playError();
      setFinalFeedback({
        type: 'error',
        message: 'Время квеста (30:00) вышло. Итоговые результаты открыты ниже.',
      });
      return;
    }
    const slotCandidate =
      filledSlotsCount === 19 ? normalizeFinalPhrase(assembledFromSlots) : '';
    const textCandidate = normalizeFinalPhrase(finalInput);

    if (!slotCandidate && !textCandidate) {
      audioManager.playError();
      setFinalFeedback({
        type: 'error',
        message:
          'Вставьте все 19 букв в пропуски 25-буквенного предложения (или введите предложение целиком).',
      });
      return;
    }

    if (slotCandidate === FINAL_PHRASE || textCandidate === FINAL_PHRASE) {
      audioManager.playVictory();
      setQuestCompleted(true);
      persistIfCloud(solvedIds, true, bonusSolved);
      setFinalFeedback({
        type: 'success',
        message:
          'Предложение подтверждено: СКОЛЬКО КАБИНЕТОВ В АКЫЛМАНЕ (+500 очков). Теперь ниже открыт финальный вопрос №21!',
      });
      requestAnimationFrame(() => {
        bonusSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    } else {
      audioManager.playError();
      setFinalFeedback({
        type: 'error',
        message:
          filledSlotsCount < 19 && !textCandidate.includes(' ')
            ? `Заполнено ${filledSlotsCount} из 19 пропусков. Вставьте все 19 букв или введите предложение целиком.`
            : 'Предложение не совпадает с ключом. Проверьте порядок букв в 25-буквенном предложении и попробуйте снова.',
      });
    }
  }

  function handleBonusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (timeExpired && !bonusSolved) {
      audioManager.playError();
      setBonusFeedback({
        type: 'error',
        message: 'Время квеста (30:00) вышло. Итоговые результаты открыты ниже.',
      });
      return;
    }
    const cleaned = normalizeInput(bonusInput);

    if (!cleaned) {
      audioManager.playError();
      setBonusFeedback({
        type: 'error',
        message: 'Введите число перед проверкой.',
      });
      return;
    }

    if (cleaned === BONUS_ANSWER) {
      audioManager.playVictory();
      shouldScrollToResultsRef.current = true;
      setBonusSolved(true);
      persistIfCloud(solvedIds, questCompleted, true);
      setBonusFeedback({
        type: 'success',
        message:
          'Финал пройден! Правильный ответ: 55 (+200 очков) — ниже появились итоговые результаты!',
      });
    } else {
      audioManager.playError();
      setBonusFeedback({
        type: 'error',
        message: 'Пока неверно. Проверьте число и попробуйте ещё раз.',
      });
    }
  }

  function handleJumpToFinal() {
    audioManager.playClick();
    finalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleJumpToBonus() {
    audioManager.playClick();
    bonusSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleJumpToResults() {
    audioManager.playClick();
    resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleProtectedCopy(e: React.ClipboardEvent<HTMLElement>) {
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    e.preventDefault();
    triggerCopyBlockedNotice();
  }

  function handleProtectedContextMenu(e: React.MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    e.preventDefault();
    triggerCopyBlockedNotice();
  }

  function handleProtectedDragStart(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
  }

  const isOrganizerAuthenticated = isOrganizerUser(user);
  const isOrganizerViaCode = Boolean(organizerToken);
  const hasOrganizerAccess = isOrganizerAuthenticated || isOrganizerViaCode;
  const signedInEmail = user && !user.isAnonymous ? user.email : null;
  const organizerLabel = isOrganizerAuthenticated
    ? user?.email ?? ORGANIZER_EMAIL
    : 'Вход по коду';
  const currentFeedback = feedbackMap[activePuzzle.id];
  const isCurrentSolved = Boolean(solvedMap[activePuzzle.id]);
  const isHintOpen = Boolean(hintOpenMap[activePuzzle.id]);
  const progressPercent = Math.round((solvedCount / PUZZLES.length) * 100);
  const tierAccent = getTierAccent(activePuzzle.id);

  return (
    <div className="min-h-screen text-[#f6f8ff]">
      <NeonConfetti active={viewMode === 'participant' && bonusSolved} />

      {/* Верхняя панель */}
      <header className="border-b border-[#8b9ff5]/25 bg-[#0c1028]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <svg
              aria-hidden="true"
              className="h-7 w-7 shrink-0 text-[#00e5ff] drop-shadow-[0_0_8px_rgba(0,229,255,0.7)]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2L4 6v6c0 5.25 3.4 10.15 8 11.4 4.6-1.25 8-6.15 8-11.4V6l-8-4z" />
              <circle cx="12" cy="11" r="2.2" />
              <path d="M12 13.2V16" />
            </svg>
            <h1 className="font-editorial neon-text-gradient text-xl font-bold tracking-tight sm:text-2xl">
              Неоновый Архив · Досье 19
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-[#d4def7] tabular-nums">
            {viewMode === 'organizer' && hasOrganizerAccess && (
              <span className="flex min-h-[40px] items-center gap-2 rounded-lg border border-[#ff3df0]/50 bg-[#ff3df0]/14 px-3 py-1.5 text-xs font-semibold text-[#ff99f8]">
                <span>Организатор</span>
                <span aria-hidden="true" className="text-[#8b9ff5]/60">
                  ·
                </span>
                <span className="font-code max-w-[200px] truncate text-[#f6f8ff]">
                  {organizerLabel}
                </span>
              </span>
            )}

            {viewMode === 'participant' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playClick();
                    setViewMode('lobby');
                  }}
                  title="Сменить имя или класс"
                  className="flex min-h-[40px] items-center gap-2 rounded-lg border border-[#00e5ff]/45 bg-[#161d38] px-3 py-1.5 text-xs font-semibold text-[#f6f8ff] transition-colors hover:border-[#ff3df0]"
                >
                  <AvatarBadge avatarId={avatarId} size="sm" />
                  <span className="max-w-[170px] truncate">{fullName}</span>
                  <span aria-hidden="true" className="text-[#8b9ff5]/60">
                    ·
                  </span>
                  <span className="font-code text-[#ffd154]">{currentScore} очк.</span>
                </button>
                <span
                  aria-live="off"
                  title="Оставшееся время на прохождение квеста (30 минут)"
                  className={`font-code flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold ${
                    bonusSolved
                      ? 'border-[#00e676]/65 bg-[#00e676]/15 text-[#80ffc4]'
                      : timeExpired || remainingSeconds <= 60
                        ? 'animate-pulse border-[#ff2e63] bg-[#ff2e63]/20 text-[#ff8aa8] shadow-[0_0_12px_rgba(255,46,99,0.35)]'
                        : remainingSeconds <= 300
                          ? 'border-[#ffb800]/75 bg-[#ffb800]/15 text-[#ffd154]'
                          : 'border-[#00e5ff]/55 bg-[#00e5ff]/12 text-[#7ef3ff]'
                  }`}
                >
                  <span>{timeExpired ? 'Время вышло:' : 'Время:'}</span>
                  <span>{formatTimer(remainingSeconds)}</span>
                </span>
                <span>
                  Решено: <strong className="text-[#00e5ff]">{solvedCount} / 19</strong>
                </span>
                <span aria-hidden="true" className="text-[#8b9ff5]/40">
                  ·
                </span>
                <span>
                  Буквы:{' '}
                  <strong className="text-[#ff6beb]">{solvedCount} / 19</strong>
                </span>
              </>
            )}

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              className="min-h-[40px] whitespace-nowrap rounded-lg border border-[#8b9ff5]/40 bg-[#192047] px-3 py-1.5 text-xs font-semibold text-[#d4def7] transition-colors hover:border-[#00e5ff] hover:text-[#7ef3ff]"
            >
              {soundEnabled ? 'Звук: Вкл' : 'Звук: Выкл'}
            </button>

            {viewMode === 'participant' && (
              <>
                <button
                  type="button"
                  onClick={handleJumpToFinal}
                  className="neon-btn-primary min-h-[40px] whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-all"
                >
                  {questCompleted ? 'Вопрос 20 ✓' : 'Вопрос 20'}
                </button>
                <button
                  type="button"
                  onClick={handleJumpToBonus}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg border px-4 py-2 text-sm font-semibold transition-all ${
                    bonusSolved
                      ? 'border-[#00e676]/65 bg-[#00e676]/15 text-[#80ffc4]'
                      : questCompleted
                        ? 'border-[#ffd154] bg-[#ffd154]/18 text-[#ffd154] shadow-[0_0_12px_rgba(255,209,84,0.25)]'
                        : 'border-[#ffd154]/45 bg-[#192047] text-[#ffe494] hover:border-[#ffd154]'
                  }`}
                >
                  {bonusSolved ? 'Вопрос 21 ✓' : 'Вопрос 21'}
                </button>
                {(bonusSolved || timeExpired) && (
                  <button
                    type="button"
                    onClick={handleJumpToResults}
                    className="min-h-[40px] whitespace-nowrap rounded-lg border border-[#00e676] bg-[#00e676]/20 px-4 py-2 text-sm font-bold text-[#80ffc4] shadow-[0_0_14px_rgba(0,230,118,0.28)] transition-all hover:bg-[#00e676]/30"
                  >
                    Результаты
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Разноцветная неоновая шкала прогресса участника */}
        {viewMode === 'participant' && (
          <div
            className="h-1.5 w-full bg-[#192047]"
            role="progressbar"
            aria-valuenow={solvedCount}
            aria-valuemin={0}
            aria-valuemax={19}
            aria-label="Прогресс расследования"
          >
            <div
              className="neon-progress-fill h-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </header>

      {/* Основная рабочая область */}
      <main className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6 lg:py-8">
        {viewMode === 'organizer' && hasOrganizerAccess ? (
          <OrganizerDashboard
            organizerLabel={organizerLabel}
            canDeletePlayers={isOrganizerAuthenticated}
            onExitToLobby={() => {
              audioManager.playClick();
              setViewMode('lobby');
            }}
            onSignOut={handleOrganizerSignOut}
          />
        ) : viewMode !== 'participant' ? (
          <KahootLobby
            joining={joining}
            organizerSigningIn={organizerSigningIn}
            isOrganizerAuthenticated={isOrganizerAuthenticated}
            isOrganizerViaCode={isOrganizerViaCode}
            signedInEmail={signedInEmail}
            organizerAuthError={organizerAuthError}
            initialRoomCode={roomCode}
            initialFullName={fullName}
            initialAvatar={avatarId}
            onJoinGame={handleJoinGame}
            onOpenOrganizer={() => {
              audioManager.playClick();
              setViewMode('organizer');
            }}
            onOrganizerCodeVerified={handleOrganizerCodeVerified}
            onOrganizerSignIn={handleOrganizerSignIn}
            onOrganizerSignOut={handleOrganizerSignOut}
          />
        ) : (
          <>
            {/* Вводный блок */}
            <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#8b9ff5]/25 pb-5">
              <p className="max-w-3xl text-[15px] text-[#d4def7]">
                Из закрытого хранилища перехвачены девятнадцать зашифрованных файлов. Решите
                каждую логическую головоломку, чтобы извлечь по одной русской букве по
                очереди и набрать очки для рейтинга класса (время: 30 минут).
              </p>
              <div className="font-code text-xs text-[#9eb0db]">
                {isCloudMode
                  ? `Живая комната · ${roomCode}`
                  : `Игровая комната · ${roomCode}`}
              </div>
            </section>

            {timeExpired && !bonusSolved && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ff2e63]/70 bg-[#ff2e63]/14 px-5 py-4 text-sm text-[#ff9fb4]"
              >
                <div>
                  <strong className="text-[#ffd4df]">Время вышло (30:00)!</strong>{' '}
                  Приём ответов завершён — ваши итоговые результаты сформированы
                  внизу страницы.
                </div>
                <button
                  type="button"
                  onClick={handleJumpToResults}
                  className="min-h-[38px] rounded-lg border border-[#ff2e63] bg-[#ff2e63]/25 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#ff2e63]/40"
                >
                  К результатам ↓
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Левая колонка: активное задание + финал + бонус */}
              <div className="space-y-6 lg:col-span-8">
                {/* Карточка задания */}
                <section
                  ref={puzzleSectionRef}
                  aria-labelledby="active-puzzle-title"
                  onCopy={handleProtectedCopy}
                  onCut={handleProtectedCopy}
                  onContextMenu={handleProtectedContextMenu}
                  onDragStart={handleProtectedDragStart}
                  className="neon-card no-copy overflow-hidden rounded-2xl"
                >
                  <div
                    className={`h-2 w-full bg-gradient-to-r ${tierAccent.bar}`}
                    aria-hidden="true"
                  />

                  <div className="p-5 sm:p-7">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#8b9ff5]/25 pb-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wide text-[#9eb0db]">
                        <span className="font-code font-bold text-[#00e5ff]">
                          Файл {String(activePuzzle.id).padStart(2, '0')} из 19
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${tierAccent.text}`}>
                          {activePuzzle.tier}
                        </span>
                      </div>

                      {isCurrentSolved ? (
                        <span className="font-code text-xs font-semibold text-[#22ff99]">
                          [Подтверждено · Буква {activePuzzle.rewardLetter}]
                        </span>
                      ) : (
                        <span className="font-code text-xs text-[#9eb0db]">
                          [Ожидает расшифровки]
                        </span>
                      )}
                    </div>

                    {copyBlockedNotice && (
                      <div
                        role="status"
                        className="mb-4 rounded-xl border border-[#ffb800]/65 bg-[#ffb800]/14 px-4 py-2.5 text-xs font-semibold text-[#ffe494]"
                      >
                        Копирование текста заданий отключено — решайте задачу прямо на экране.
                      </div>
                    )}

                    <h2
                      id="active-puzzle-title"
                      className="font-editorial mb-3 text-2xl font-bold text-[#f6f8ff]"
                    >
                      {activePuzzle.id}. {activePuzzle.title}
                    </h2>

                    <p className="mb-4 text-[15px] text-[#d4def7]">
                      {activePuzzle.briefing}
                    </p>

                    <p className="mb-3 text-[16px] font-semibold text-[#f6f8ff]">
                      {activePuzzle.question}
                    </p>

                    <PuzzleVisualCanvas
                      puzzleId={activePuzzle.id}
                      visualKind={activePuzzle.visualKind}
                    />

                    <p className="mb-5 text-sm text-[#9eb0db]">
                      {activePuzzle.formatNote}
                    </p>

                    <form onSubmit={handlePuzzleSubmit} className="space-y-4">
                      <div>
                        <label
                          htmlFor={`puzzle-input-${activePuzzle.id}`}
                          className="mb-2 block text-sm font-semibold text-[#d4def7]"
                        >
                          Ваш ответ
                        </label>
                        <div className="flex flex-col gap-3 sm:flex-row">
                          <input
                            ref={puzzleInputRef}
                            id={`puzzle-input-${activePuzzle.id}`}
                            type="text"
                            disabled={timeExpired && !bonusSolved}
                            value={answers[activePuzzle.id] ?? ''}
                            onChange={(e) =>
                              setAnswers((prev) => ({
                                ...prev,
                                [activePuzzle.id]: e.target.value,
                              }))
                            }
                            placeholder="Введите ответ..."
                            autoComplete="off"
                            className="font-code min-h-[46px] w-full flex-1 rounded-xl border border-[#8b9ff5]/45 bg-[#070914] px-4 py-2.5 text-base text-[#f6f8ff] placeholder-[#7280a6] focus:border-[#00e5ff] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                          />
                          <button
                            type="submit"
                            disabled={timeExpired && !bonusSolved}
                            className="neon-btn-primary min-h-[46px] whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Проверить
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleHint(activePuzzle.id)}
                            aria-expanded={isHintOpen}
                            className="min-h-[46px] whitespace-nowrap rounded-xl border border-[#ffb800]/55 bg-[#192047] px-4 py-2.5 text-sm font-semibold text-[#ffe494] transition-colors hover:border-[#ffb800] hover:bg-[#ffb800]/15"
                          >
                            {isHintOpen ? 'Скрыть подсказку' : 'Подсказка'}
                          </button>
                        </div>
                      </div>
                    </form>

                    {isHintOpen && (
                      <div
                        role="note"
                        className="mt-4 rounded-xl border border-[#ffb800]/55 bg-[#ffb800]/12 px-4 py-3 text-sm text-[#f6f8ff]"
                      >
                        <strong className="text-[#ffd154]">Подсказка: </strong>
                        <span className="text-[#e7ecf8]">{activePuzzle.hint}</span>
                      </div>
                    )}

                    {currentFeedback && (
                      <div
                        role="status"
                        aria-live="polite"
                        className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
                          currentFeedback.type === 'success'
                            ? 'border-[#00e676]/65 bg-[#00e676]/14 text-[#80ffc4]'
                            : 'border-[#ff2e63]/65 bg-[#ff2e63]/14 text-[#ff9fb4]'
                        }`}
                      >
                        {currentFeedback.type === 'success' ? 'Успех: ' : 'Ошибка: '}
                        {currentFeedback.message}
                      </div>
                    )}

                    <div className="mt-6 flex items-center justify-between border-t border-[#8b9ff5]/25 pt-4">
                      <button
                        type="button"
                        onClick={() => handleSelectPuzzle(Math.max(0, activeIndex - 1))}
                        disabled={activeIndex === 0}
                        className="min-h-[44px] rounded-xl border border-[#8b9ff5]/35 bg-[#192047] px-4 py-2 text-sm font-medium text-[#f6f8ff] transition-colors hover:border-[#00e5ff] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Предыдущее
                      </button>

                      <span className="font-code text-xs text-[#9eb0db]">
                        {activeIndex + 1} / {PUZZLES.length}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          handleSelectPuzzle(Math.min(PUZZLES.length - 1, activeIndex + 1))
                        }
                        disabled={activeIndex === PUZZLES.length - 1}
                        className="min-h-[44px] rounded-xl border border-[#8b9ff5]/35 bg-[#192047] px-4 py-2 text-sm font-medium text-[#f6f8ff] transition-colors hover:border-[#00e5ff] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Следующее
                      </button>
                    </div>
                  </div>
                </section>

                {/* Вопрос 20 (всегда доступен, можно собирать по буквам или написать сразу) */}
                <section
                  ref={finalSectionRef}
                  aria-labelledby="final-stage-title"
                  onCopy={handleProtectedCopy}
                  onCut={handleProtectedCopy}
                  onContextMenu={handleProtectedContextMenu}
                  onDragStart={handleProtectedDragStart}
                  className="neon-card-highlight no-copy overflow-hidden rounded-2xl"
                >
                  <div className="grid h-2 grid-cols-4" aria-hidden="true">
                    <div className="bg-[#ff2e63]" />
                    <div className="bg-[#00b4ff]" />
                    <div className="bg-[#ffb800]" />
                    <div className="bg-[#00e676]" />
                  </div>

                  <div className="p-5 sm:p-7">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-code text-xs font-semibold tracking-wide text-[#00e5ff]">
                        Вопрос {FINAL_QUESTION_NUMBER} · Доступен в любой момент
                      </span>
                      {questCompleted ? (
                        <span className="font-code text-xs font-semibold text-[#22ff99]">
                          [Вопрос 20 выполнен]
                        </span>
                      ) : (
                        <span className="font-code text-xs font-semibold text-[#ffd154]">
                          Открыто: {solvedCount} / 19 · Вставлено: {filledSlotsCount} / 19
                        </span>
                      )}
                    </div>

                    <h2
                      id="final-stage-title"
                      className="font-editorial neon-text-gradient mb-3 text-2xl font-bold"
                    >
                      {FINAL_QUESTION_NUMBER}. Дополните 25-буквенное предложение из 19 букв
                    </h2>

                    <p className="mb-4 text-[15px] text-[#d4def7]">
                      6 опорных букв уже открыты в шаблоне, а остальные 19 пропусков
                      можно заполнять открытыми буквами из вопросов 1–19 ИЛИ сразу
                      вписывать буквы с клавиатуры прямо в ячейки `_` (даже до
                      отгадывания всех 19 букв).
                    </p>

                      {/* Интерактивное 25-буквенное предложение из 4 слов */}
                      <div className="mb-5 rounded-xl border border-[#ff3df0]/45 bg-[#070914]/92 p-4 shadow-[0_0_20px_rgba(255,61,240,0.14)]">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#9eb0db]">
                            Предложение из 25 букв (4 слова: 7, 9, 1 и 8 букв)
                          </span>
                          <button
                            type="button"
                            onClick={handleClearSlots}
                            className="rounded-lg border border-[#8b9ff5]/35 bg-[#192047] px-2.5 py-1 text-xs font-semibold text-[#d4def7] transition-colors hover:border-[#ff2e63] hover:text-[#ff9fb4]"
                          >
                            Очистить пропуски
                          </button>
                        </div>

                        <div className="flex flex-wrap items-end justify-center gap-x-5 gap-y-4">
                          {FINAL_PHRASE_WORDS.map((word) => (
                            <div
                              key={word.wordNumber}
                              className="flex flex-col items-center gap-1.5"
                            >
                              <div className="flex flex-wrap justify-center gap-1.5">
                                {word.cells.map((cell, cellIdx) => {
                                  if (cell.fixed) {
                                    return (
                                      <span
                                        key={`fixed-${word.wordNumber}-${cellIdx}`}
                                        title="Опорная буква (уже открыта)"
                                        className="font-code flex h-10 w-9 items-center justify-center rounded-lg border border-[#ffd154]/60 bg-[#ffd154]/15 text-base font-bold text-[#ffd154] sm:h-11 sm:w-10"
                                      >
                                        {cell.targetChar}
                                      </span>
                                    );
                                  }

                                  const blankIdx = cell.blankIndex!;
                                  const slotEntry = slotEntries[blankIdx];
                                  const insertedChar = slotEntry?.char ?? '';
                                  const isSelected = activeSlotIdx === blankIdx;

                                  return (
                                    <input
                                      key={`blank-${blankIdx}`}
                                      ref={(el) => {
                                        slotInputRefs.current[blankIdx] = el;
                                      }}
                                      type="text"
                                      maxLength={2}
                                      value={insertedChar}
                                      onFocus={() => setActiveSlotIdx(blankIdx)}
                                      onChange={(e) =>
                                        handleSlotInputChange(blankIdx, e.target.value)
                                      }
                                      onKeyDown={(e) => handleSlotKeyDown(blankIdx, e)}
                                      placeholder="_"
                                      autoComplete="off"
                                      aria-label={`Пропуск ${blankIdx + 1} (можно вписать букву с клавиатуры)`}
                                      className={`font-code h-10 w-9 rounded-lg border text-center text-base font-bold uppercase transition-all focus:outline-none sm:h-11 sm:w-10 ${
                                        insertedChar
                                          ? isSelected
                                            ? 'border-[#ff3df0] bg-[#00e676]/25 text-[#80ffc4] shadow-[0_0_12px_rgba(255,61,240,0.45)]'
                                            : 'border-[#00e676]/70 bg-[#00e676]/18 text-[#80ffc4] hover:border-[#ff2e63]'
                                          : isSelected
                                            ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#00e5ff] placeholder-[#00e5ff] shadow-[0_0_14px_rgba(0,229,255,0.45)]'
                                            : 'border-dashed border-[#8b9ff5]/50 bg-[#0d1226] text-[#f6f8ff] placeholder-[#606d91] hover:border-[#00e5ff]'
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                              <span className="font-code text-[11px] text-[#7280a6]">
                                Слово {word.wordNumber} ({word.cells.length})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mb-5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#d4def7]">
                            19 букв по порядку задач 01–19 (открыто {recoveredTokens.length} из 19)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {PUZZLES.map((puzzle, idx) => {
                            const isSolved = Boolean(solvedMap[puzzle.id]);
                            const isUsed = insertedPuzzleIds.has(puzzle.id);
                            const themeCls =
                              NEON_TOKEN_THEMES[idx % NEON_TOKEN_THEMES.length];

                            if (!isSolved) {
                              return (
                                <button
                                  key={puzzle.id}
                                  type="button"
                                  onClick={() => {
                                    handleSelectPuzzle(idx);
                                    puzzleSectionRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }}
                                  title={`Решите задачу №${puzzle.id}, чтобы открыть букву`}
                                  className="font-code relative flex h-11 w-10 flex-col items-center justify-center rounded-lg border border-dashed border-[#8b9ff5]/30 bg-[#070914]/70 text-xs font-semibold text-[#5b678a] transition-colors hover:border-[#00e5ff]/60 hover:text-[#9eb0db]"
                                >
                                  <span className="text-[9px] leading-none opacity-75">
                                    {String(puzzle.id).padStart(2, '0')}
                                  </span>
                                  <span className="mt-0.5 text-sm leading-none">?</span>
                                </button>
                              );
                            }

                            return (
                              <button
                                key={puzzle.id}
                                type="button"
                                onClick={() => handleInsertToken(puzzle.id)}
                                aria-pressed={isUsed}
                                title={
                                  isUsed
                                    ? `Буква №${puzzle.id} (${puzzle.rewardLetter}) вставлена — нажмите, чтобы вернуть`
                                    : `Вставить букву №${puzzle.id} (${puzzle.rewardLetter}) в выбранный пропуск`
                                }
                                className={`font-code flex h-11 w-10 flex-col items-center justify-center rounded-lg border font-bold transition-all ${
                                  isUsed
                                    ? 'border-[#8b9ff5]/25 bg-[#070914] text-[#606d91] opacity-45 shadow-none'
                                    : themeCls
                                }`}
                              >
                                <span className="text-[9px] leading-none opacity-75">
                                  {String(puzzle.id).padStart(2, '0')}
                                </span>
                                <span className="mt-0.5 text-base leading-none">
                                  {puzzle.rewardLetter}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <form onSubmit={handleFinalSubmit} className="space-y-4">
                        <div>
                          <label
                            htmlFor="final-phrase-input"
                            className="mb-2 block text-sm font-semibold text-[#d4def7]"
                          >
                            Итоговое 25-буквенное предложение (заполняется автоматически или вручную)
                          </label>
                          <div className="flex flex-col gap-3 sm:flex-row">
                            <input
                              id="final-phrase-input"
                              type="text"
                              disabled={timeExpired && !bonusSolved}
                              value={finalInput}
                              onChange={(e) => setFinalInput(e.target.value)}
                              placeholder="Вставьте все 19 букв выше или введите предложение..."
                              autoComplete="off"
                              className="font-code min-h-[46px] w-full flex-1 rounded-xl border border-[#8b9ff5]/45 bg-[#070914] px-4 py-2.5 text-base uppercase text-[#f6f8ff] placeholder-[#7280a6] placeholder:normal-case focus:border-[#00e5ff] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                            />
                            <button
                              type="submit"
                              disabled={timeExpired && !bonusSolved}
                              className="neon-btn-primary min-h-[46px] whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Проверить предложение
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                audioManager.playClick();
                                setFinalHintOpen((v) => !v);
                              }}
                              aria-expanded={finalHintOpen}
                              className="min-h-[46px] whitespace-nowrap rounded-xl border border-[#ffb800]/55 bg-[#192047] px-4 py-2.5 text-sm font-semibold text-[#ffe494] transition-colors hover:border-[#ffb800]"
                            >
                              {finalHintOpen ? 'Скрыть подсказку' : 'Подсказка'}
                            </button>
                          </div>
                        </div>
                      </form>

                      {finalHintOpen && (
                        <div
                          role="note"
                          className="mt-4 rounded-xl border border-[#ffb800]/55 bg-[#ffb800]/12 px-4 py-3 text-sm text-[#e7ecf8]"
                        >
                          <strong className="text-[#ffd154]">Подсказка: </strong>
                          Длины 4 слов: 7, 9, 1 и 8 букв. Это вопрос о количестве
                          кабинетов (первое 7-буквенное слово — «Сколько»).
                        </div>
                      )}

                      {finalFeedback && (
                        <div
                          role="status"
                          aria-live="polite"
                          className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
                            finalFeedback.type === 'success'
                              ? 'border-[#00e676]/65 bg-[#00e676]/14 text-[#80ffc4]'
                              : 'border-[#ff2e63]/65 bg-[#ff2e63]/14 text-[#ff9fb4]'
                          }`}
                        >
                          {finalFeedback.message}
                        </div>
                      )}

                      {questCompleted && (
                        <div className="mt-5 rounded-xl border border-[#00e676]/65 bg-[#070914] p-5 shadow-[0_0_24px_rgba(0,230,118,0.18)]">
                          <h3 className="font-editorial text-xl font-bold text-[#22ff99]">
                            Предложение подтверждено!
                          </h3>
                          <p className="mt-1.5 text-[15px] text-[#f6f8ff]">
                            Вопрос №20 выполнен — ниже открыт финальный вопрос №21.
                            {!allMainSolved &&
                              ` При желании вы также можете дорешать оставшиеся задания (${solvedCount} / 19).`}
                          </p>
                        </div>
                      )}
                  </div>
                </section>

                {/* Финальный вопрос №21 (сразу открыт для ввода числа 55) */}
                <section
                  ref={bonusSectionRef}
                  aria-labelledby="bonus-question-title"
                  onCopy={handleProtectedCopy}
                  onCut={handleProtectedCopy}
                  onContextMenu={handleProtectedContextMenu}
                  onDragStart={handleProtectedDragStart}
                  className="neon-card-highlight no-copy rounded-2xl border-[#ffd154]/65 p-5 sm:p-7"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-code text-xs font-semibold text-[#ffd154]">
                      Финальный вопрос · №{BONUS_QUESTION_NUMBER}
                    </span>
                    {bonusSolved ? (
                      <span className="font-code text-xs font-semibold text-[#22ff99]">
                        [Финал пройден]
                      </span>
                    ) : (
                      <span className="font-code text-xs font-semibold text-[#ffd154]">
                        [Открыт]
                      </span>
                    )}
                  </div>

                  <h2
                    id="bonus-question-title"
                    className="font-editorial neon-text-gradient mb-3 text-2xl font-bold"
                  >
                    {BONUS_QUESTION_NUMBER}. Финальный вопрос
                  </h2>

                  <p className="mb-3 text-[16px] font-semibold text-[#f6f8ff]">
                    {BONUS_QUESTION_TEXT}
                  </p>

                  <p className="mb-4 text-sm text-[#9eb0db]">
                    Просто напишите числовой ответ.
                  </p>

                  <form onSubmit={handleBonusSubmit} className="space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <label htmlFor="bonus-input" className="sr-only">
                        Ответ на финальный вопрос 21
                      </label>
                      <input
                        id="bonus-input"
                        type="text"
                        inputMode="numeric"
                        disabled={timeExpired && !bonusSolved}
                        value={bonusInput}
                        onChange={(e) => setBonusInput(e.target.value)}
                        placeholder="Введите число..."
                        autoComplete="off"
                        className="font-code min-h-[46px] w-full flex-1 rounded-xl border border-[#8b9ff5]/45 bg-[#070914] px-4 py-2.5 text-base text-[#f6f8ff] placeholder-[#7280a6] focus:border-[#ffd154] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                      />
                      <button
                        type="submit"
                        disabled={timeExpired && !bonusSolved}
                        className="neon-btn-primary min-h-[46px] whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Проверить ответ
                      </button>
                    </div>
                  </form>

                  {bonusFeedback && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
                        bonusFeedback.type === 'success'
                          ? 'border-[#00e676]/65 bg-[#00e676]/14 text-[#80ffc4]'
                          : 'border-[#ff2e63]/65 bg-[#ff2e63]/14 text-[#ff9fb4]'
                      }`}
                    >
                      {bonusFeedback.message}
                    </div>
                  )}
                </section>

                {/* Итоговые результаты (появляются автоматически после ответа на 21 вопрос или по истечении 30 минут) */}
                {(bonusSolved || timeExpired) && (
                  <FinalResultsPanel
                    sectionRef={resultsSectionRef}
                    roomCode={roomCode}
                    currentUid={user?.uid ?? null}
                    players={leaderboard}
                    isCloudMode={isCloudMode}
                    localPlayer={{
                      fullName,
                      avatarId,
                      solvedCount,
                      questCompleted,
                      bonusSolved,
                      score: currentScore,
                    }}
                    timeExpired={timeExpired}
                    elapsedSeconds={QUEST_DURATION_SECONDS - remainingSeconds}
                    onScrollToPuzzles={() => {
                      puzzleSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    onScrollToQuestion20={handleJumpToFinal}
                  />
                )}
              </div>

              {/* Правая колонка */}
              <aside className="space-y-6 lg:col-span-4">
                <section
                  aria-labelledby="index-heading"
                  className="neon-card rounded-2xl p-5"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2
                      id="index-heading"
                      className="font-editorial text-lg font-bold text-[#f6f8ff]"
                    >
                      Задания квеста (01–21)
                    </h2>
                    <span className="font-code text-xs font-semibold text-[#00e5ff]">
                      {solvedCount}/19
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {PUZZLES.map((puzzle, idx) => {
                      const isActive = idx === activeIndex;
                      const isSolved = Boolean(solvedMap[puzzle.id]);
                      return (
                        <button
                          key={puzzle.id}
                          type="button"
                          onClick={() => handleSelectPuzzle(idx)}
                          aria-current={isActive ? 'page' : undefined}
                          aria-label={`Файл ${puzzle.id}: ${puzzle.title}${
                            isSolved ? ' (Решено)' : ' (Не решено)'
                          }`}
                          className={`font-code flex min-h-[44px] items-center justify-center rounded-lg border text-sm font-semibold transition-all ${
                            isActive
                              ? 'border-[#00e5ff] bg-gradient-to-br from-[#00e5ff] via-[#7c3aed] to-[#ff2e63] text-white shadow-[0_0_16px_rgba(0,229,255,0.45)]'
                              : isSolved
                                ? 'border-[#00e676]/65 bg-[#00e676]/15 text-[#80ffc4] hover:border-[#00e676]'
                                : 'border-[#8b9ff5]/30 bg-[#192047] text-[#d4def7] hover:border-[#00e5ff]/70 hover:text-[#f6f8ff]'
                          }`}
                        >
                          {String(puzzle.id).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleJumpToFinal}
                      className={`font-code flex min-h-[42px] items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                        questCompleted
                          ? 'border-[#00e676]/65 bg-[#00e676]/15 text-[#80ffc4]'
                          : 'border-[#ff3df0]/60 bg-[#ff3df0]/15 text-[#ff8ef7] hover:border-[#00e5ff]'
                      }`}
                    >
                      {questCompleted ? 'Вопрос 20 ✓' : 'Вопрос 20'}
                    </button>
                    <button
                      type="button"
                      onClick={handleJumpToBonus}
                      className={`font-code flex min-h-[42px] items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                        bonusSolved
                          ? 'border-[#00e676]/65 bg-[#00e676]/15 text-[#80ffc4]'
                          : questCompleted
                            ? 'border-[#ffd154] bg-[#ffd154]/18 text-[#ffd154]'
                            : 'border-[#ffd154]/40 bg-[#192047] text-[#ffe494] hover:border-[#ffd154]'
                      }`}
                    >
                      {bonusSolved ? 'Вопрос 21 ✓' : 'Вопрос 21'}
                    </button>
                  </div>

                  {(bonusSolved || timeExpired) && (
                    <button
                      type="button"
                      onClick={handleJumpToResults}
                      className="font-code mt-2.5 flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#00e676]/75 bg-[#00e676]/18 text-xs font-bold text-[#80ffc4] shadow-[0_0_12px_rgba(0,230,118,0.2)] transition-all hover:bg-[#00e676]/28"
                    >
                      Итоговые результаты ↓
                    </button>
                  )}

                  <p className="mt-3 text-xs text-[#9eb0db]">
                    Переключайтесь между заданиями 01–19, вопросом 20 и финальным
                    вопросом 21 свободно.
                  </p>
                </section>

                <section
                  aria-labelledby="tokens-heading"
                  className="neon-card rounded-2xl p-5"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2
                      id="tokens-heading"
                      className="font-editorial text-lg font-bold text-[#f6f8ff]"
                    >
                      Буквы по порядку (01–19)
                    </h2>
                    <span className="font-code text-xs font-semibold text-[#ff6beb]">
                      {recoveredTokens.length}/19
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PUZZLES.map((puzzle, idx) => {
                      const isSolved = Boolean(solvedMap[puzzle.id]);
                      if (!isSolved) {
                        return (
                          <button
                            key={puzzle.id}
                            type="button"
                            onClick={() => {
                              handleSelectPuzzle(idx);
                              puzzleSectionRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                            }}
                            title={`Задача №${puzzle.id} ещё не решена`}
                            className="font-code flex h-10 w-10 flex-col items-center justify-center rounded-lg border border-dashed border-[#8b9ff5]/30 bg-[#070914]/75 text-xs font-semibold text-[#5b678a] transition-colors hover:border-[#00e5ff]/60 hover:text-[#9eb0db]"
                          >
                            <span className="text-[9px] leading-none opacity-75">
                              {String(puzzle.id).padStart(2, '0')}
                            </span>
                            <span className="mt-0.5 leading-none">?</span>
                          </button>
                        );
                      }
                      return (
                        <span
                          key={puzzle.id}
                          title={`Буква из задачи №${puzzle.id}: ${puzzle.rewardLetter}`}
                          className={`font-code flex h-10 w-10 flex-col items-center justify-center rounded-lg border font-bold ${
                            NEON_TOKEN_THEMES[idx % NEON_TOKEN_THEMES.length]
                          }`}
                        >
                          <span className="text-[9px] leading-none opacity-75">
                            {String(puzzle.id).padStart(2, '0')}
                          </span>
                          <span className="mt-0.5 text-sm leading-none">
                            {puzzle.rewardLetter}
                          </span>
                        </span>
                      );
                    })}
                  </div>

                  <p className="mt-3 text-xs text-[#9eb0db]">
                    Каждая задача с 01 по 19 выдаёт букву строго по очереди для
                    25-буквенного предложения в вопросе 20.
                  </p>
                </section>

                <LeaderboardPanel
                  roomCode={roomCode}
                  currentUid={user?.uid ?? null}
                  players={leaderboard}
                  isCloudMode={isCloudMode}
                  localPlayer={{
                    fullName,
                    avatarId,
                    solvedCount,
                    questCompleted,
                    bonusSolved,
                    score: currentScore,
                    elapsedSeconds: QUEST_DURATION_SECONDS - remainingSeconds,
                  }}
                />
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
