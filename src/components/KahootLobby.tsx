import React, { useEffect, useState } from 'react';
import { AVATAR_OPTIONS, AvatarBadge, AvatarId } from './AvatarBadge';
import { ORGANIZER_EMAIL, sanitizeRoomCode } from '../services/questSync';
import { audioManager } from '../utils/audioManager';

interface KahootLobbyProps {
  joining: boolean;
  organizerSigningIn: boolean;
  isOrganizerAuthenticated: boolean;
  isOrganizerViaCode: boolean;
  signedInEmail: string | null;
  organizerAuthError: string | null;
  initialRoomCode: string;
  initialFullName: string;
  initialAvatar: AvatarId;
  onJoinGame: (roomCode: string, fullName: string, avatarId: AvatarId) => void;
  onOpenOrganizer: () => void;
  onOrganizerCodeVerified: (token: string) => Promise<void>;
  onOrganizerSignIn: () => void;
  onOrganizerSignOut: () => void;
}

const PRESET_ROOMS = [
  { code: 'CLASS7', label: '7 класс' },
  { code: 'CLASS8', label: '8 класс' },
  { code: 'CLASS9', label: '9 класс' },
];

function splitFullName(fullName: string): { first: string; last: string } {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return { first: '', last: '' };
  const spaceIdx = cleaned.indexOf(' ');
  if (spaceIdx === -1) return { first: cleaned, last: '' };
  return {
    first: cleaned.slice(0, spaceIdx),
    last: cleaned.slice(spaceIdx + 1),
  };
}

export default function KahootLobby({
  joining,
  organizerSigningIn,
  isOrganizerAuthenticated,
  isOrganizerViaCode,
  signedInEmail,
  organizerAuthError,
  initialRoomCode,
  initialFullName,
  initialAvatar,
  onJoinGame,
  onOpenOrganizer,
  onOrganizerCodeVerified,
  onOrganizerSignIn,
  onOrganizerSignOut,
}: KahootLobbyProps) {
  const initialParts = splitFullName(initialFullName);
  const [roleTab, setRoleTab] = useState<'participant' | 'organizer'>(
    'participant'
  );
  const [roomCode, setRoomCode] = useState<string>(initialRoomCode || 'CLASS7');
  const [firstName, setFirstName] = useState<string>(initialParts.first);
  const [lastName, setLastName] = useState<string>(initialParts.last);
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatar || 'bolt');
  const [localError, setLocalError] = useState<string | null>(null);

  const [organizerCodeInput, setOrganizerCodeInput] = useState<string>('');
  const [codeConfigured, setCodeConfigured] = useState<boolean | null>(null);
  const [codeSubmitting, setCodeSubmitting] = useState<boolean>(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (roleTab !== 'organizer') return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/organizer/status');
        if (!res.ok) return;
        const data = (await res.json()) as { configured?: boolean };
        if (!cancelled) {
          setCodeConfigured(Boolean(data.configured));
        }
      } catch {
        if (!cancelled) {
          setCodeConfigured(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleTab]);

  async function handleOrganizerCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = organizerCodeInput.trim();
    if (cleaned.length < 4) {
      audioManager.playError();
      setCodeError('Введите код организатора (минимум 4 символа).');
      return;
    }

    setCodeError(null);
    setCodeSubmitting(true);
    try {
      const endpoint =
        codeConfigured === false ? '/api/organizer/setup' : '/api/organizer/verify';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        audioManager.playError();
        if (res.status === 409) {
          setCodeConfigured(true);
        }
        setCodeError(data.error || 'Неверный код организатора.');
        return;
      }

      setCodeConfigured(true);
      setOrganizerCodeInput('');
      audioManager.playSolved();
      await onOrganizerCodeVerified(data.token);
    } catch {
      audioManager.playError();
      setCodeError('Не удалось проверить код на сервере. Попробуйте ещё раз.');
    } finally {
      setCodeSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedRoom = sanitizeRoomCode(roomCode);
    const cleanedFirst = firstName.trim().replace(/\s+/g, ' ').slice(0, 30);
    const cleanedLast = lastName.trim().replace(/\s+/g, ' ').slice(0, 32);

    if (cleanedRoom.length < 3) {
      audioManager.playError();
      setLocalError('Введите код комнаты минимум из 3 латинских букв или цифр.');
      return;
    }
    if (!cleanedFirst) {
      audioManager.playError();
      setLocalError('Введите ваше имя.');
      return;
    }
    if (!cleanedLast) {
      audioManager.playError();
      setLocalError('Введите вашу фамилию.');
      return;
    }

    const combinedName = `${cleanedFirst} ${cleanedLast}`.slice(0, 64);
    if (combinedName.length < 3) {
      audioManager.playError();
      setLocalError('Имя и фамилия должны содержать минимум 3 символа.');
      return;
    }

    setLocalError(null);
    audioManager.playClick();
    onJoinGame(cleanedRoom, combinedName, avatarId);
  }

  return (
    <div className="mx-auto max-w-[660px] py-4 sm:py-8">
      <div className="neon-card-highlight overflow-hidden rounded-2xl">
        {/* 4-цветная полоса Kahoot! */}
        <div className="grid h-2.5 grid-cols-4" aria-hidden="true">
          <div className="bg-[#ff2e63]" />
          <div className="bg-[#00b4ff]" />
          <div className="bg-[#ffb800]" />
          <div className="bg-[#00e676]" />
        </div>

        <div className="p-6 sm:p-8">
          {/* Переключатель: Участник / Организатор */}
          <div
            role="tablist"
            aria-label="Выбор роли"
            className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-[#8b9ff5]/30 bg-[#070914] p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'participant'}
              onClick={() => {
                audioManager.playClick();
                setRoleTab('participant');
              }}
              className={`min-h-[42px] rounded-lg px-3 py-2 text-sm font-bold transition-all ${
                roleTab === 'participant'
                  ? 'bg-gradient-to-r from-[#00e5ff] to-[#7c3aed] text-white shadow-[0_0_14px_rgba(0,229,255,0.35)]'
                  : 'text-[#9eb0db] hover:text-[#f6f8ff]'
              }`}
            >
              Я участник
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={roleTab === 'organizer'}
              onClick={() => {
                audioManager.playClick();
                setRoleTab('organizer');
              }}
              className={`min-h-[42px] rounded-lg px-3 py-2 text-sm font-bold transition-all ${
                roleTab === 'organizer'
                  ? 'bg-gradient-to-r from-[#ffb800] to-[#ff2e63] text-white shadow-[0_0_14px_rgba(255,184,0,0.35)]'
                  : 'text-[#9eb0db] hover:text-[#f6f8ff]'
              }`}
            >
              Я организатор
            </button>
          </div>

          {roleTab === 'participant' ? (
            <>
              <div className="mb-6 text-center">
                <div className="mb-3 flex justify-center">
                  <AvatarBadge avatarId={avatarId} size="lg" />
                </div>
                <h2 className="font-editorial neon-text-gradient text-2xl font-bold sm:text-3xl">
                  Вход участника · Неоновый Архив
                </h2>
                <p className="mt-2 text-sm text-[#ced8f2] sm:text-base">
                  Выберите класс, введите имя и фамилию, выберите значок и начинайте
                  квест без регистрации — на прохождение даётся 30 минут.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Выбор класса */}
                <div>
                  <label
                    htmlFor="room-code-input"
                    className="mb-1.5 block text-sm font-semibold text-[#ced8f2]"
                  >
                    Класс / Код комнаты
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={16}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="CLASS7"
                    className="font-code min-h-[48px] w-full rounded-xl border border-[#00e5ff]/55 bg-[#070914] px-4 py-2.5 text-center text-lg font-bold tracking-[0.18em] text-[#00e5ff] uppercase placeholder-[#7280a6] focus:border-[#ff47e6] focus:outline-none"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {PRESET_ROOMS.map((preset) => (
                      <button
                        key={preset.code}
                        type="button"
                        onClick={() => {
                          audioManager.playClick();
                          setRoomCode(preset.code);
                        }}
                        className={`min-h-[36px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                          sanitizeRoomCode(roomCode) === preset.code
                            ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#7ef3ff]'
                            : 'border-[#7c8fe0]/35 bg-[#161d38] text-[#ced8f2] hover:border-[#00e5ff]/60'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Имя и фамилия ученика */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="player-first-name-input"
                      className="mb-1.5 block text-sm font-semibold text-[#ced8f2]"
                    >
                      Имя
                    </label>
                    <input
                      id="player-first-name-input"
                      type="text"
                      maxLength={30}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Например: Алибек"
                      autoFocus
                      className="min-h-[48px] w-full rounded-xl border border-[#8b9ff5]/45 bg-[#070914] px-4 py-2.5 text-base font-medium text-[#f4f7ff] placeholder-[#7280a6] focus:border-[#00e5ff] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="player-last-name-input"
                      className="mb-1.5 block text-sm font-semibold text-[#ced8f2]"
                    >
                      Фамилия
                    </label>
                    <input
                      id="player-last-name-input"
                      type="text"
                      maxLength={32}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Например: Сериков"
                      className="min-h-[48px] w-full rounded-xl border border-[#8b9ff5]/45 bg-[#070914] px-4 py-2.5 text-base font-medium text-[#f4f7ff] placeholder-[#7280a6] focus:border-[#00e5ff] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Выбор яркого значка */}
                <div>
                  <span className="mb-2 block text-sm font-semibold text-[#ced8f2]">
                    Выберите цветной значок участника
                  </span>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = avatarId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            audioManager.playClick();
                            setAvatarId(opt.id);
                          }}
                          aria-pressed={selected}
                          className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition-all ${
                            selected
                              ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#f4f7ff] shadow-[0_0_14px_rgba(0,229,255,0.3)]'
                              : 'border-[#7c8fe0]/30 bg-[#161d38] text-[#ced8f2] hover:border-[#00e5ff]/60'
                          }`}
                        >
                          <AvatarBadge avatarId={opt.id} size="sm" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={joining}
                  className="neon-btn-primary min-h-[50px] w-full rounded-xl px-6 py-3 text-base font-bold transition-all disabled:opacity-50"
                >
                  {joining ? 'Заходим в комнату...' : 'Участвовать в квесте!'}
                </button>
              </form>

              {localError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#ff6b8b]/60 bg-[#ff6b8b]/12 px-4 py-3 text-sm font-medium text-[#ff9fb4]"
                >
                  {localError}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#ffd154]/60 bg-[#ffd154]/15 text-2xl font-bold text-[#ffd154] shadow-[0_0_20px_rgba(255,209,84,0.28)]">
                ★
              </div>
              <div>
                <h2 className="font-editorial neon-text-gradient text-2xl font-bold sm:text-3xl">
                  Панель организатора
                </h2>
                <p className="mt-2 text-sm text-[#ced8f2] sm:text-base">
                  Здесь отображаются живые результаты всех участников по 7, 8 и 9
                  классам, баллы, выполненные задания (1–19, 20, 21) и выгрузка в CSV.
                </p>
              </div>

              {isOrganizerAuthenticated || isOrganizerViaCode ? (
                <div className="space-y-3 rounded-xl border border-[#00e676]/55 bg-[#070914] p-5">
                  <p className="text-sm text-[#80ffc4]">
                    {isOrganizerAuthenticated ? (
                      <>
                        Вход подтверждён: <strong>{signedInEmail}</strong>
                      </>
                    ) : (
                      <>Вход организатора по коду подтверждён</>
                    )}
                  </p>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        audioManager.playClick();
                        onOpenOrganizer();
                      }}
                      className="neon-btn-primary min-h-[48px] rounded-xl px-6 py-2.5 text-sm font-bold"
                    >
                      Открыть таблицу результатов
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioManager.playClick();
                        onOrganizerSignOut();
                      }}
                      className="min-h-[48px] rounded-xl border border-[#8b9ff5]/40 bg-[#192047] px-4 py-2.5 text-xs font-semibold text-[#d4def7] hover:border-[#ff2e63]"
                    >
                      Выйти
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Вход по коду организатора */}
                  <form
                    onSubmit={handleOrganizerCodeSubmit}
                    className="space-y-3.5 rounded-xl border border-[#00e5ff]/45 bg-[#070914] p-5 text-left"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-editorial text-lg font-bold text-[#f6f8ff]">
                        {codeConfigured === false
                          ? 'Первая настройка кода организатора'
                          : 'Вход по коду организатора'}
                      </h3>
                      <span className="font-code text-[11px] font-semibold text-[#00e5ff]">
                        {codeConfigured === false ? 'Первый запуск' : 'Код доступа'}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#9eb0db]">
                      {codeConfigured === false
                        ? 'Код организатора ещё не задан на сервере. Введите код (минимум 4 символа), чтобы сразу активировать доступ организатора в этом сеансе.'
                        : 'Введите код организатора, чтобы открыть живую таблицу результатов по всем классам.'}
                    </p>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <label htmlFor="organizer-code-input" className="sr-only">
                        Код организатора
                      </label>
                      <input
                        id="organizer-code-input"
                        type="password"
                        inputMode="numeric"
                        maxLength={64}
                        value={organizerCodeInput}
                        onChange={(e) => setOrganizerCodeInput(e.target.value)}
                        placeholder={
                          codeConfigured === false
                            ? 'Задайте код (мин. 4 символа)...'
                            : 'Введите код...'
                        }
                        autoComplete="off"
                        className="font-code min-h-[46px] flex-1 rounded-xl border border-[#00e5ff]/50 bg-[#0d1226] px-4 py-2.5 text-center text-base font-bold tracking-[0.22em] text-[#7ef3ff] placeholder-[#7280a6] placeholder:tracking-normal focus:border-[#ffd154] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={codeSubmitting}
                        className="neon-btn-primary min-h-[46px] whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                      >
                        {codeSubmitting
                          ? 'Проверяем...'
                          : codeConfigured === false
                            ? 'Задать код и войти'
                            : 'Стать организатором'}
                      </button>
                    </div>

                    {codeError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-[#ff6b8b]/60 bg-[#ff6b8b]/12 px-3.5 py-2.5 text-xs font-medium text-[#ff9fb4]"
                      >
                        {codeError}
                      </div>
                    )}
                  </form>

                  {/* Альтернатива: вход через Google */}
                  <div className="space-y-3 rounded-xl border border-[#ffd154]/35 bg-[#070914] p-4">
                    <p className="text-xs text-[#9eb0db]">
                      Либо войдите через Google-аккаунт организатора{' '}
                      <span className="font-code text-[#ffd154]">{ORGANIZER_EMAIL}</span>{' '}
                      (также открывает удаление записей).
                    </p>
                    <button
                      type="button"
                      disabled={organizerSigningIn}
                      onClick={() => {
                        audioManager.playClick();
                        onOrganizerSignIn();
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-[#ffd154]/55 bg-[#192047] px-5 py-2.5 text-xs font-bold text-[#ffe494] transition-colors hover:border-[#ffd154] hover:bg-[#ffd154]/15 disabled:opacity-50"
                    >
                      {organizerSigningIn
                        ? 'Входим в аккаунт организатора...'
                        : 'Войти через Google'}
                    </button>

                    {signedInEmail && !isOrganizerAuthenticated && (
                      <div className="space-y-2 rounded-lg border border-[#ff6b8b]/50 bg-[#ff6b8b]/12 p-3 text-xs text-[#ff9fb4]">
                        <p>
                          Вы вошли как <strong>{signedInEmail}</strong>, а доступ
                          организатора открыт для <strong>{ORGANIZER_EMAIL}</strong>.
                        </p>
                        <button
                          type="button"
                          onClick={onOrganizerSignOut}
                          className="underline hover:text-white"
                        >
                          Выйти и выбрать другой аккаунт
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {organizerAuthError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#ff6b8b]/60 bg-[#ff6b8b]/12 px-4 py-3 text-sm font-medium text-[#ff9fb4]"
                >
                  {organizerAuthError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
