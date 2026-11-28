import React from 'react';
import { AvatarBadge, AvatarId } from './AvatarBadge';
import {
  comparePlayersByScoreAndTime,
  formatElapsedTime,
  type RoomPlayerRecord,
} from '../services/questSync';
import { audioManager } from '../utils/audioManager';

interface FinalResultsPanelProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  roomCode: string;
  currentUid: string | null;
  players: RoomPlayerRecord[];
  isCloudMode: boolean;
  localPlayer: {
    fullName: string;
    avatarId: AvatarId;
    solvedCount: number;
    questCompleted: boolean;
    bonusSolved: boolean;
    score: number;
  };
  timeExpired: boolean;
  elapsedSeconds: number;
  onScrollToPuzzles: () => void;
  onScrollToQuestion20: () => void;
}

const MAX_SCORE = 2600;

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatRoomTitle(code: string): string {
  if (code === 'CLASS7') return '7 класс';
  if (code === 'CLASS8') return '8 класс';
  if (code === 'CLASS9') return '9 класс';
  return code;
}

const PODIUM_THEMES = [
  {
    place: '1 место',
    border: 'border-[#ffd154]/80 bg-[#ffd154]/12',
    badge: 'border-[#ffd154]/80 bg-[#ffd154]/20 text-[#ffd154]',
    score: 'text-[#ffd154]',
  },
  {
    place: '2 место',
    border: 'border-[#cbd5e1]/65 bg-[#cbd5e1]/10',
    badge: 'border-[#cbd5e1]/70 bg-[#cbd5e1]/15 text-[#e2e8f0]',
    score: 'text-[#e2e8f0]',
  },
  {
    place: '3 место',
    border: 'border-[#fb923c]/70 bg-[#fb923c]/12',
    badge: 'border-[#fb923c]/75 bg-[#fb923c]/18 text-[#fdba74]',
    score: 'text-[#fdba74]',
  },
];

export default function FinalResultsPanel({
  sectionRef,
  roomCode,
  currentUid,
  players,
  isCloudMode,
  localPlayer,
  timeExpired,
  elapsedSeconds,
  onScrollToPuzzles,
  onScrollToQuestion20,
}: FinalResultsPanelProps) {
  const displayList: {
    key: string;
    fullName: string;
    avatarId: AvatarId;
    solvedCount: number;
    questCompleted: boolean;
    bonusSolved: boolean;
    score: number;
    elapsedSeconds: number;
    updatedAtMs?: number;
    isMe: boolean;
  }[] = React.useMemo(() => {
    if (!isCloudMode) {
      return [
        {
          key: 'local-me',
          fullName: localPlayer.fullName,
          avatarId: localPlayer.avatarId,
          solvedCount: localPlayer.solvedCount,
          questCompleted: localPlayer.questCompleted,
          bonusSolved: localPlayer.bonusSolved,
          score: localPlayer.score,
          elapsedSeconds,
          isMe: true,
        },
      ];
    }

    const mapped = players.map((p) => {
      const isMe = p.uid === currentUid;
      return {
        key: p.uid,
        fullName: p.fullName,
        avatarId: p.avatarId,
        solvedCount: p.solvedCount,
        questCompleted: p.questCompleted,
        bonusSolved: p.bonusSolved,
        score: p.score,
        elapsedSeconds: isMe ? Math.max(p.elapsedSeconds, elapsedSeconds) : p.elapsedSeconds,
        updatedAtMs: p.updatedAtMs,
        isMe,
      };
    });

    if (currentUid && !mapped.some((item) => item.isMe)) {
      mapped.push({
        key: currentUid,
        fullName: localPlayer.fullName,
        avatarId: localPlayer.avatarId,
        solvedCount: localPlayer.solvedCount,
        questCompleted: localPlayer.questCompleted,
        bonusSolved: localPlayer.bonusSolved,
        score: localPlayer.score,
        elapsedSeconds,
        updatedAtMs: undefined,
        isMe: true,
      });
    }

    return mapped.sort(comparePlayersByScoreAndTime);
  }, [isCloudMode, players, currentUid, localPlayer, elapsedSeconds]);

  const myRankIndex = displayList.findIndex((p) => p.isMe);
  const myRank = myRankIndex >= 0 ? myRankIndex + 1 : 1;
  const totalParticipants = Math.max(1, displayList.length);
  const topThree = displayList.slice(0, 3);
  const percentScore = Math.min(
    100,
    Math.round((localPlayer.score / MAX_SCORE) * 100)
  );

  return (
    <section
      ref={sectionRef}
      id="final-results-section"
      aria-labelledby="final-results-title"
      className="neon-card-highlight overflow-hidden rounded-2xl border-[#00e676]/70"
    >
      <div className="grid h-2.5 grid-cols-4" aria-hidden="true">
        <div className="bg-[#ff2e63]" />
        <div className="bg-[#00b4ff]" />
        <div className="bg-[#ffb800]" />
        <div className="bg-[#00e676]" />
      </div>

      <div className="p-5 sm:p-7">
        {/* Заголовок итогов */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#8b9ff5]/25 pb-4">
          <div>
            <span
              className={`font-code text-xs font-semibold uppercase tracking-wider ${
                timeExpired && !localPlayer.bonusSolved
                  ? 'text-[#ff8aa8]'
                  : 'text-[#22ff99]'
              }`}
            >
              {timeExpired && !localPlayer.bonusSolved
                ? 'Время вышло (30:00) · Итоговые результаты'
                : 'Финал квеста · Итоговые результаты'}
            </span>
            <h2
              id="final-results-title"
              className="font-editorial neon-text-gradient mt-1 text-2xl font-bold sm:text-3xl"
            >
              Ваши результаты
            </h2>
          </div>

          <div className="rounded-xl border border-[#ffd154]/55 bg-[#ffd154]/12 px-4 py-2 text-right tabular-nums">
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#ffe494]">
              Место в {formatRoomTitle(roomCode)}
            </div>
            <div className="font-code text-xl font-bold text-[#ffd154]">
              #{myRank} из {totalParticipants}
            </div>
          </div>
        </div>

        {/* Личная карточка участника и 4 показателя */}
        <div className="mb-6 rounded-2xl border border-[#00e5ff]/45 bg-[#070914]/90 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AvatarBadge avatarId={localPlayer.avatarId} size="md" />
              <div>
                <div className="text-lg font-bold text-[#f6f8ff]">
                  {localPlayer.fullName}
                </div>
                <div className="font-code text-xs text-[#9eb0db]">
                  {formatRoomTitle(roomCode)} · Время:{' '}
                  {formatDuration(elapsedSeconds)} из 30:00 · {percentScore}%
                </div>
              </div>
            </div>

            <div className="font-code text-2xl font-bold text-[#ffd154] tabular-nums">
              {localPlayer.score} / {MAX_SCORE} очк.
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
            <div className="rounded-xl border border-[#8b9ff5]/25 bg-[#0d1226] p-3">
              <div className="text-xs text-[#9eb0db]">Всего очков</div>
              <div className="font-code mt-1 text-lg font-bold text-[#ffd154]">
                {localPlayer.score}
              </div>
            </div>

            <div className="rounded-xl border border-[#8b9ff5]/25 bg-[#0d1226] p-3">
              <div className="text-xs text-[#9eb0db]">Задания 01–19</div>
              <div className="font-code mt-1 text-lg font-bold text-[#00e5ff]">
                {localPlayer.solvedCount} / 19
              </div>
            </div>

            <div className="rounded-xl border border-[#8b9ff5]/25 bg-[#0d1226] p-3">
              <div className="text-xs text-[#9eb0db]">Вопрос №20</div>
              <div
                className={`font-code mt-1 text-sm font-bold ${
                  localPlayer.questCompleted
                    ? 'text-[#22ff99]'
                    : 'text-[#ff9fb4]'
                }`}
              >
                {localPlayer.questCompleted ? 'Собран (+500)' : 'Не выполнен'}
              </div>
            </div>

            <div className="rounded-xl border border-[#8b9ff5]/25 bg-[#0d1226] p-3">
              <div className="text-xs text-[#9eb0db]">Вопрос №21</div>
              <div
                className={`font-code mt-1 text-sm font-bold ${
                  localPlayer.bonusSolved ? 'text-[#22ff99]' : 'text-[#ff9fb4]'
                }`}
              >
                {localPlayer.bonusSolved ? 'Ответ 55 (+200)' : 'Не выполнен'}
              </div>
            </div>
          </div>
        </div>

        {/* Подиум лучших результатов класса */}
        {topThree.length > 0 && (
          <div className="mb-6">
            <h3 className="font-editorial mb-3 text-lg font-bold text-[#f6f8ff]">
              Лидеры · {formatRoomTitle(roomCode)}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {topThree.map((player, idx) => {
                const theme = PODIUM_THEMES[idx];
                return (
                  <div
                    key={player.key}
                    className={`rounded-xl border p-3.5 ${theme.border} ${
                      player.isMe
                        ? 'ring-2 ring-[#00e5ff]/75'
                        : ''
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span
                        className={`font-code rounded-md border px-2 py-0.5 text-xs font-bold ${theme.badge}`}
                      >
                        {theme.place}
                      </span>
                      <span
                        className={`font-code text-sm font-bold tabular-nums ${theme.score}`}
                      >
                        {player.score} очк.
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <AvatarBadge avatarId={player.avatarId} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#f6f8ff]">
                          {player.fullName}
                          {player.isMe ? ' (Вы)' : ''}
                        </div>
                        <div className="font-code text-xs text-[#9eb0db]">
                          {player.solvedCount}/19
                          {player.questCompleted ? ' · №20 ✓' : ''}
                          {player.bonusSolved ? ' · №21 ✓' : ''}
                          {' · '}
                          {formatElapsedTime(player.elapsedSeconds)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Полная таблица результатов участников класса */}
        <div className="mb-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-lg font-bold text-[#f6f8ff]">
                Общая таблица результатов
              </h3>
              <p className="text-xs text-[#9eb0db]">
                При равных баллах выше место занимает участник, сдавший быстрее.
              </p>
            </div>
            <span className="font-code text-xs text-[#9eb0db]">
              Участников: {displayList.length}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#8b9ff5]/30 bg-[#070914]/90">
            <table className="w-full border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-[#8b9ff5]/25 text-xs uppercase tracking-wide text-[#9eb0db]">
                  <th className="px-3 py-2.5">Место</th>
                  <th className="px-3 py-2.5">Участник</th>
                  <th className="px-3 py-2.5">01–19</th>
                  <th className="px-3 py-2.5">№20</th>
                  <th className="px-3 py-2.5">№21</th>
                  <th className="px-3 py-2.5 text-right">Время</th>
                  <th className="px-3 py-2.5 text-right">Очки</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8b9ff5]/15">
                {displayList.map((player, idx) => (
                  <tr
                    key={player.key}
                    className={
                      player.isMe
                        ? 'bg-[#00e5ff]/12 font-semibold'
                        : 'hover:bg-[#161d38]/60'
                    }
                  >
                    <td className="font-code px-3 py-2.5 font-bold text-[#ffd154]">
                      #{idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <AvatarBadge avatarId={player.avatarId} size="sm" />
                        <span className="text-[#f6f8ff]">
                          {player.fullName}
                          {player.isMe ? ' (Вы)' : ''}
                        </span>
                      </div>
                    </td>
                    <td className="font-code px-3 py-2.5 text-[#00e5ff]">
                      {player.solvedCount}/19
                    </td>
                    <td className="font-code px-3 py-2.5">
                      {player.questCompleted ? (
                        <span className="text-[#22ff99]">✓</span>
                      ) : (
                        <span className="text-[#7280a6]">—</span>
                      )}
                    </td>
                    <td className="font-code px-3 py-2.5">
                      {player.bonusSolved ? (
                        <span className="text-[#22ff99]">✓</span>
                      ) : (
                        <span className="text-[#7280a6]">—</span>
                      )}
                    </td>
                    <td className="font-code px-3 py-2.5 text-right text-xs text-[#9eb0db]">
                      {formatElapsedTime(player.elapsedSeconds)}
                    </td>
                    <td className="font-code px-3 py-2.5 text-right font-bold text-[#ffd154]">
                      {player.score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!isCloudMode && (
            <p className="mt-2 text-xs text-[#9eb0db]">
              Показан ваш локальный результат (общая таблица класса обновляется
              при облачной синхронизации).
            </p>
          )}
        </div>

        {/* Кнопки перехода, если ученик завершил досрочно и хочет добрать очки */}
        {!timeExpired &&
          (localPlayer.solvedCount < 19 || !localPlayer.questCompleted) && (
            <div className="flex flex-wrap items-center gap-3 border-t border-[#8b9ff5]/25 pt-4">
              {localPlayer.solvedCount < 19 && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playClick();
                    onScrollToPuzzles();
                  }}
                  className="min-h-[42px] rounded-xl border border-[#00e5ff]/55 bg-[#192047] px-4 py-2 text-sm font-semibold text-[#7ef3ff] transition-colors hover:border-[#00e5ff]"
                >
                  Дорешать задания 01–19 ({localPlayer.solvedCount}/19)
                </button>
              )}
              {!localPlayer.questCompleted && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playClick();
                    onScrollToQuestion20();
                  }}
                  className="min-h-[42px] rounded-xl border border-[#ff3df0]/55 bg-[#ff3df0]/15 px-4 py-2 text-sm font-semibold text-[#ff99f8] transition-colors hover:border-[#ff3df0]"
                >
                  Собрать предложение №20 (+500 очк.)
                </button>
              )}
            </div>
          )}
      </div>
    </section>
  );
}
