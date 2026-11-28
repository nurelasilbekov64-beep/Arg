import { AvatarBadge, AvatarId } from './AvatarBadge';
import {
  comparePlayersByScoreAndTime,
  formatElapsedTime,
  type RoomPlayerRecord,
} from '../services/questSync';

interface LeaderboardPanelProps {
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
    elapsedSeconds: number;
  };
}

const RANK_STYLES = [
  'border-[#ffd154]/70 bg-[#ffd154]/15 text-[#ffd154]',
  'border-[#94a3b8]/70 bg-[#94a3b8]/15 text-[#e2e8f0]',
  'border-[#fb923c]/70 bg-[#fb923c]/15 text-[#fdba74]',
];

function formatRoomTitle(code: string): string {
  if (code === 'CLASS7') return '7 класс';
  if (code === 'CLASS8') return '8 класс';
  if (code === 'CLASS9') return '9 класс';
  return code;
}

export default function LeaderboardPanel({
  roomCode,
  currentUid,
  players,
  isCloudMode,
  localPlayer,
}: LeaderboardPanelProps) {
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
  }[] = isCloudMode
    ? [...players]
        .map((p) => ({
          key: p.uid,
          fullName: p.fullName,
          avatarId: p.avatarId,
          solvedCount: p.solvedCount,
          questCompleted: p.questCompleted,
          bonusSolved: p.bonusSolved,
          score: p.score,
          elapsedSeconds: p.elapsedSeconds,
          updatedAtMs: p.updatedAtMs,
          isMe: p.uid === currentUid,
        }))
        .sort(comparePlayersByScoreAndTime)
    : [
        {
          key: 'local-me',
          fullName: localPlayer.fullName,
          avatarId: localPlayer.avatarId,
          solvedCount: localPlayer.solvedCount,
          questCompleted: localPlayer.questCompleted,
          bonusSolved: localPlayer.bonusSolved,
          score: localPlayer.score,
          elapsedSeconds: localPlayer.elapsedSeconds,
          isMe: true,
        },
      ];

  return (
    <section
      aria-labelledby="leaderboard-heading"
      className="neon-card rounded-2xl p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="leaderboard-heading"
          className="font-editorial text-lg font-bold text-[#f6f8ff]"
        >
          Результаты участников
        </h2>
        <span className="font-code text-xs font-semibold text-[#ff6beb]">
          {formatRoomTitle(roomCode)}
        </span>
      </div>

      {displayList.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#7c8fe0]/35 bg-[#070914]/80 px-4 py-4 text-center text-xs text-[#9aa8ce]">
          Пока в классе нет участников. Вы первый исследователь!
        </p>
      ) : (
        <ol className="space-y-2">
          {displayList.map((player, index) => {
            const rankBadge =
              index < 3
                ? RANK_STYLES[index]
                : 'border-[#7c8fe0]/35 bg-[#161d38] text-[#9aa8ce]';
            return (
              <li
                key={player.key}
                className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  player.isMe
                    ? 'border-[#00e5ff]/75 bg-[#00e5ff]/12 shadow-[0_0_12px_rgba(0,229,255,0.18)]'
                    : 'border-[#7c8fe0]/25 bg-[#0d1226]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`font-code inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${rankBadge}`}
                  >
                    #{index + 1}
                  </span>
                  <AvatarBadge avatarId={player.avatarId} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#f4f7ff]">
                      {player.fullName}
                      {player.isMe ? ' (Вы)' : ''}
                    </div>
                    <div className="font-code text-xs text-[#9aa8ce]">
                      {player.solvedCount}/19
                      {player.questCompleted ? ' · №20 ✓' : ''}
                      {player.bonusSolved ? ' · №21 ✓' : ''}
                      {' · '}
                      {formatElapsedTime(player.elapsedSeconds)}
                    </div>
                  </div>
                </div>

                <span className="font-code shrink-0 text-sm font-bold text-[#ffd154]">
                  {player.score}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
