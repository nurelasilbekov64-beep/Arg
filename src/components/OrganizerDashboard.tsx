import React, { useEffect, useMemo, useState } from 'react';
import { AvatarBadge } from './AvatarBadge';
import {
  DEFAULT_CLASS_ROOMS,
  deleteRoomPlayer,
  formatElapsedTime,
  RoomPlayerRecord,
  sanitizeRoomCode,
  subscribeAllRoomsLeaderboard,
} from '../services/questSync';
import { audioManager } from '../utils/audioManager';

interface OrganizerDashboardProps {
  organizerLabel: string;
  canDeletePlayers: boolean;
  onExitToLobby: () => void;
  onSignOut: () => void;
}

function formatRoomLabel(code: string): string {
  if (code === 'CLASS7') return '7 класс';
  if (code === 'CLASS8') return '8 класс';
  if (code === 'CLASS9') return '9 класс';
  return code;
}

function formatTime(ms?: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function OrganizerDashboard({
  organizerLabel,
  canDeletePlayers,
  onExitToLobby,
  onSignOut,
}: OrganizerDashboardProps) {
  const [trackedRooms, setTrackedRooms] = useState<string[]>([
    ...DEFAULT_CLASS_ROOMS,
  ]);
  const [customRoomInput, setCustomRoomInput] = useState<string>('');
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [players, setPlayers] = useState<RoomPlayerRecord[]>([]);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllRoomsLeaderboard(trackedRooms, (list) => {
      setPlayers(list);
    });
    return () => unsub();
  }, [trackedRooms]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players.filter((p) => {
      if (selectedRoom !== 'ALL' && p.roomCode !== selectedRoom) return false;
      if (q && !p.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [players, selectedRoom, searchQuery]);

  const stats = useMemo(() => {
    const total = filteredPlayers.length;
    const completed20 = filteredPlayers.filter((p) => p.questCompleted).length;
    const completed21 = filteredPlayers.filter((p) => p.bonusSolved).length;
    const avgScore =
      total > 0
        ? Math.round(
            filteredPlayers.reduce((sum, p) => sum + p.score, 0) / total
          )
        : 0;
    return { total, completed20, completed21, avgScore };
  }, [filteredPlayers]);

  function handleAddRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(customRoomInput);
    if (cleaned.length < 3) {
      audioManager.playError();
      return;
    }
    audioManager.playClick();
    if (!trackedRooms.includes(cleaned)) {
      setTrackedRooms((prev) => [...prev, cleaned]);
    }
    setSelectedRoom(cleaned);
    setCustomRoomInput('');
  }

  async function handleConfirmDelete(roomCode: string, uid: string) {
    const key = `${roomCode}:${uid}`;
    setDeletingKey(key);
    audioManager.playClick();
    try {
      await deleteRoomPlayer(roomCode, uid);
    } finally {
      setDeletingKey(null);
      setConfirmDeleteKey(null);
    }
  }

  function handleExportCsv() {
    audioManager.playClick();
    const header = [
      'Место',
      'Имя и фамилия',
      'Класс / Комната',
      'Решено (из 19)',
      'Вопрос 20',
      'Вопрос 21 (55)',
      'Баллы',
      'Затрачено время',
      'Обновлено',
    ];
    const rows = filteredPlayers.map((p, idx) => [
      String(idx + 1),
      `"${p.fullName.replace(/"/g, '""')}"`,
      formatRoomLabel(p.roomCode),
      `${p.solvedCount}/19`,
      p.questCompleted ? 'Да' : 'Нет',
      p.bonusSolved ? 'Да (55)' : 'Нет',
      String(p.score),
      formatElapsedTime(p.elapsedSeconds),
      formatTime(p.updatedAtMs),
    ]);
    const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quest-results-${selectedRoom.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Шапка панели организатора */}
      <section className="neon-card-highlight overflow-hidden rounded-2xl">
        <div className="grid h-2 grid-cols-4" aria-hidden="true">
          <div className="bg-[#ff2e63]" />
          <div className="bg-[#00b4ff]" />
          <div className="bg-[#ffb800]" />
          <div className="bg-[#00e676]" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
          <div>
            <span className="font-code text-xs font-semibold text-[#ffd154]">
              Режим организатора · Живая таблица
            </span>
            <h2 className="font-editorial neon-text-gradient mt-1 text-2xl font-bold sm:text-3xl">
              Результаты всех участников
            </h2>
            <p className="mt-1 text-sm text-[#ced8f2]">
              Вы вошли как организатор ({organizerLabel}). Все ответы учеников
              обновляются здесь в реальном времени.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredPlayers.length === 0}
              className="neon-btn-primary min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold transition-all disabled:opacity-45"
            >
              Скачать CSV
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.playClick();
                onExitToLobby();
              }}
              className="min-h-[42px] rounded-xl border border-[#00e5ff]/50 bg-[#192047] px-4 py-2 text-xs font-semibold text-[#7ef3ff] transition-colors hover:border-[#00e5ff]"
            >
              К выбору роли
            </button>
            <button
              type="button"
              onClick={() => {
                audioManager.playClick();
                onSignOut();
              }}
              className="min-h-[42px] rounded-xl border border-[#ff2e63]/45 bg-[#192047] px-4 py-2 text-xs font-semibold text-[#ff9fb4] transition-colors hover:border-[#ff2e63]"
            >
              Выйти
            </button>
          </div>
        </div>
      </section>

      {/* Сводная статистика */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="neon-card rounded-xl p-4">
          <div className="text-xs text-[#9eb0db]">Всего участников</div>
          <div className="font-code mt-1 text-2xl font-bold text-[#00e5ff]">
            {stats.total}
          </div>
        </div>
        <div className="neon-card rounded-xl p-4">
          <div className="text-xs text-[#9eb0db]">Выполнили вопрос 20</div>
          <div className="font-code mt-1 text-2xl font-bold text-[#ff6beb]">
            {stats.completed20}
          </div>
        </div>
        <div className="neon-card rounded-xl p-4">
          <div className="text-xs text-[#9eb0db]">Ответили 55 (№21)</div>
          <div className="font-code mt-1 text-2xl font-bold text-[#22ff99]">
            {stats.completed21}
          </div>
        </div>
        <div className="neon-card rounded-xl p-4">
          <div className="text-xs text-[#9eb0db]">Средний балл</div>
          <div className="font-code mt-1 text-2xl font-bold text-[#ffd154]">
            {stats.avgScore}
          </div>
        </div>
      </section>

      {/* Фильтры и таблица результатов */}
      <section className="neon-card rounded-2xl p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioManager.playClick();
                setSelectedRoom('ALL');
              }}
              className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                selectedRoom === 'ALL'
                  ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#7ef3ff]'
                  : 'border-[#7c8fe0]/35 bg-[#161d38] text-[#ced8f2] hover:border-[#00e5ff]/60'
              }`}
            >
              Все классы ({players.length})
            </button>
            {trackedRooms.map((code) => {
              const count = players.filter((p) => p.roomCode === code).length;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    audioManager.playClick();
                    setSelectedRoom(code);
                  }}
                  className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    selectedRoom === code
                      ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#7ef3ff]'
                      : 'border-[#7c8fe0]/35 bg-[#161d38] text-[#ced8f2] hover:border-[#00e5ff]/60'
                  }`}
                >
                  {formatRoomLabel(code)} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по имени..."
              aria-label="Поиск участника по имени и фамилии"
              className="min-h-[38px] rounded-lg border border-[#8b9ff5]/40 bg-[#070914] px-3 py-1.5 text-sm text-[#f6f8ff] placeholder-[#7280a6] focus:border-[#00e5ff] focus:outline-none"
            />

            <form onSubmit={handleAddRoom} className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={16}
                value={customRoomInput}
                onChange={(e) => setCustomRoomInput(e.target.value.toUpperCase())}
                placeholder="Свой код..."
                aria-label="Добавить код комнаты для отслеживания"
                className="font-code min-h-[38px] w-28 rounded-lg border border-[#8b9ff5]/40 bg-[#070914] px-2.5 py-1.5 text-xs uppercase text-[#00e5ff] placeholder-[#7280a6] focus:border-[#00e5ff] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg border border-[#00e5ff]/45 bg-[#192047] px-3 py-1.5 text-xs font-semibold text-[#7ef3ff] hover:border-[#00e5ff]"
              >
                + Комната
              </button>
            </form>
          </div>
        </div>

        {filteredPlayers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#8b9ff5]/35 bg-[#070914]/80 px-4 py-10 text-center text-sm text-[#9eb0db]">
            Пока нет участников в выбранном фильтре. Как только ученики войдут в
            квест и начнут отвечать, их результаты сразу появятся здесь.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#8b9ff5]/25 text-xs uppercase tracking-wider text-[#9eb0db]">
                  <th className="py-3 pr-3">Место</th>
                  <th className="py-3 pr-3">Участник</th>
                  <th className="py-3 pr-3">Класс</th>
                  <th className="py-3 pr-3">Задания 1–19</th>
                  <th className="py-3 pr-3 text-center">Вопрос 20</th>
                  <th className="py-3 pr-3 text-center">Вопрос 21 (55)</th>
                  <th className="py-3 pr-3 text-right">Баллы</th>
                  <th className="py-3 pr-3 text-right">Время</th>
                  <th className="py-3 text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8b9ff5]/15">
                {filteredPlayers.map((player, index) => {
                  const rowKey = `${player.roomCode}:${player.uid}`;
                  const pct = Math.round((player.solvedCount / 19) * 100);
                  const isConfirming = confirmDeleteKey === rowKey;
                  const isDeleting = deletingKey === rowKey;

                  return (
                    <tr
                      key={rowKey}
                      className="transition-colors hover:bg-[#161d38]/65"
                    >
                      <td className="font-code py-3 pr-3 font-bold text-[#ffd154]">
                        #{index + 1}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge avatarId={player.avatarId} size="sm" />
                          <span className="font-semibold text-[#f4f7ff]">
                            {player.fullName}
                          </span>
                        </div>
                      </td>
                      <td className="font-code py-3 pr-3 text-xs text-[#7ef3ff]">
                        {formatRoomLabel(player.roomCode)}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#192047]">
                            <div
                              className="h-full bg-gradient-to-r from-[#00e5ff] to-[#00e676]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-code text-xs text-[#d4def7]">
                            {player.solvedCount}/19
                          </span>
                        </div>
                      </td>
                      <td className="font-code py-3 pr-3 text-center text-xs font-bold">
                        {player.questCompleted ? (
                          <span className="text-[#22ff99]">✓ Собрано</span>
                        ) : (
                          <span className="text-[#606d91]">—</span>
                        )}
                      </td>
                      <td className="font-code py-3 pr-3 text-center text-xs font-bold">
                        {player.bonusSolved ? (
                          <span className="text-[#ffd154]">✓ 55</span>
                        ) : (
                          <span className="text-[#606d91]">—</span>
                        )}
                      </td>
                      <td className="font-code py-3 pr-3 text-right font-bold text-[#ffd154]">
                        {player.score}
                      </td>
                      <td className="font-code py-3 pr-3 text-right text-xs text-[#9eb0db]">
                        <div className="font-semibold text-[#7ef3ff]">
                          {formatElapsedTime(player.elapsedSeconds)}
                        </div>
                        <div className="text-[11px] text-[#7280a6]">
                          {formatTime(player.updatedAtMs)}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        {!canDeletePlayers ? (
                          <span
                            title="Удаление записей доступно при входе через Google-аккаунт организатора"
                            className="font-code text-[11px] text-[#7280a6]"
                          >
                            Только чтение
                          </span>
                        ) : isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() =>
                                handleConfirmDelete(player.roomCode, player.uid)
                              }
                              className="rounded-md border border-[#ff2e63] bg-[#ff2e63]/20 px-2 py-1 text-xs font-semibold text-[#ff9fb4]"
                            >
                              {isDeleting ? '...' : 'Да'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="rounded-md border border-[#8b9ff5]/40 bg-[#192047] px-2 py-1 text-xs text-[#d4def7]"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              audioManager.playClick();
                              setConfirmDeleteKey(rowKey);
                            }}
                            className="rounded-md border border-[#8b9ff5]/30 bg-[#161d38] px-2.5 py-1 text-xs text-[#9eb0db] hover:border-[#ff2e63] hover:text-[#ff9fb4]"
                          >
                            Удалить
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
