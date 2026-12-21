import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Dices,
  Layers,
  LogOut,
  Play,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { CefrLevel, RoomData } from '../types';
import { ORIGINAL_ISLAND_IMAGE } from '../config/boardMaps';
import type { CollectibleMascotId, ExtractedMascotAssets } from '../lib/mascotSprites';

interface LobbyViewProps {
  user: User | null;
  authLoading: boolean;
  rooms: RoomData[];
  roomsLoading: boolean;
  pendingRoomCode: string;
  errorMessage: string;
  cloudBackendEnabled?: boolean;
  sprites?: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onSignIn: () => void;
  onSignOut: () => void;
  onEnterDemo: () => void;
  onCreateRoom: (title: string, level: CefrLevel, description: string) => void;
  onJoinRoom: (code: string) => void;
  onOpenRoom: (room: RoomData) => void;
  onDeleteRoom: (roomId: string) => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  user,
  authLoading,
  rooms,
  roomsLoading,
  pendingRoomCode,
  errorMessage,
  cloudBackendEnabled = false,
  sprites,
  onSignIn,
  onSignOut,
  onEnterDemo,
  onCreateRoom,
  onJoinRoom,
  onOpenRoom,
  onDeleteRoom,
}) => {
  const [joinCode, setJoinCode] = useState(pendingRoomCode);
  const [newTitle, setNewTitle] = useState('Speaking Quest & Café Roleplay');
  const [newLevel, setNewLevel] = useState<CefrLevel>('B1');
  const [showNewForm, setShowNewForm] = useState(false);

  const catSprite = sprites?.cat?.spriteUrl;
  const corgiSprite = sprites?.explorer?.spriteUrl;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinRoom(joinCode.trim());
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateRoom(
      newTitle.trim(),
      newLevel,
      'Aula multi-board interativa com trilha 3D, roleplay, cartas e quadro livre.'
    );
    setShowNewForm(false);
  };

  // Playful 3D Toy Diorama Demo-First Home (when cloud backend / accounts are disabled)
  if (!cloudBackendEnabled) {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#5FA7B3] select-none flex items-center justify-center p-5 sm:p-8">
        {/* Full-Bleed 3D Toy Diorama Background */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#5EB7C2] via-[#7CCAC8] to-[#449BAE]"
        />
        <img
          src={ORIGINAL_ISLAND_IMAGE}
          alt="Diorama 3D panorâmico da Ilha do LingoMesa com píer, vila, ponte e farol"
          referrerPolicy="no-referrer"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-center scale-[1.03]"
        />

        {/* Soft Golden-Hour Contrast Vignette (keeps artwork luminous while giving the central card crisp contrast) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(255, 248, 232, 0.14) 0%, rgba(35, 25, 16, 0.36) 72%, rgba(25, 18, 12, 0.54) 100%)',
          }}
        />

        {/* Subtle Living Parallax Clouds (2 soft clouds, zero visual noise) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="fg-cloud-glide absolute top-[7%] left-0 w-44 h-14 rounded-full bg-[#FFFDF7]/30 blur-xl"
            style={{ animationDuration: '58s', animationDelay: '-12s' }}
          />
          <div
            className="fg-cloud-glide absolute top-[14%] left-0 w-56 h-16 rounded-full bg-[#FFFDF7]/25 blur-2xl"
            style={{ animationDuration: '74s', animationDelay: '-38s' }}
          />
        </div>

        {/* Centered Playful Storybook Diorama Card + Mascots */}
        <main className="relative z-10 w-full max-w-[560px] flex flex-col items-center">
          {/* Mascot Companions Perched Above / Flanking the Card */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative w-full flex items-end justify-center gap-8 sm:gap-14 -mb-7 sm:-mb-9 z-20"
          >
            <div className="relative flex flex-col items-center mascot-idle-bob">
              {catSprite ? (
                <img
                  src={catSprite}
                  alt="Gatinho Viajante"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-24 sm:w-28 h-auto object-contain drop-shadow-[0_12px_14px_rgba(32,21,10,0.34)]"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-[#FFFBF2] border-2 border-[#E5D4B8] flex items-center justify-center text-4xl shadow-lg">
                  🐱
                </div>
              )}
            </div>

            <div
              className="relative flex flex-col items-center mascot-idle-bob"
              style={{ animationDelay: '-1.3s' }}
            >
              {corgiSprite ? (
                <img
                  src={corgiSprite}
                  alt="Corgi Explorador"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-24 sm:w-28 h-auto object-contain drop-shadow-[0_12px_14px_rgba(32,21,10,0.34)]"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-[#FFFBF2] border-2 border-[#E5D4B8] flex items-center justify-center text-4xl shadow-lg">
                  🐶
                </div>
              )}
            </div>
          </div>

          {/* Single-Elevation Frosted Warm Ivory Storybook Card */}
          <section className="frosted-popover relative w-full rounded-[32px] px-7 pt-12 pb-8 sm:px-11 sm:pt-14 sm:pb-10 text-center border-2 border-[#FFFBF2]/90">
            <p className="text-xs sm:text-[13px] font-semibold tracking-wide text-[#9A4A07]">
              Mesa de Jogos 3D
              <span aria-hidden="true" className="mx-2 text-[#C8AE8B]">
                ·
              </span>
              Aulas de Inglês Interativas
            </p>

            <h1 className="mt-2 font-display text-4xl sm:text-[46px] font-extrabold tracking-tight text-[#2B2118] leading-[1.05] [text-wrap:balance]">
              LingoMesa
            </h1>

            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#5C4B3B] max-w-md mx-auto [text-wrap:balance]">
              Jogue, personalize o cenário e conduza aulas de inglês em uma mesa de jogos 3D com dado animado, áudio e mascotes.
            </p>

            {/* Primary Dominant Tactile Toy CTA */}
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={onEnterDemo}
                className="tactile-roll-btn inline-flex items-center justify-center gap-2.5 rounded-full px-8 py-4 text-base sm:text-[17px] font-display font-extrabold text-[#FFFDF7] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F59E0B]/45"
              >
                <Play className="w-5 h-5 fill-current shrink-0" />
                <span>Ver Demonstração</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Quiet Unboxed Summary of Included Boards (Zero-Pill Discipline) */}
            <div className="mt-7 pt-5 border-t border-[#E5D6BE]/85 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs font-semibold text-[#6B5B4B]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Dices className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                Trilha 3D
              </span>
              <span aria-hidden="true" className="text-[#C8AE8B]">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Layers className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                Cartas & Memória
              </span>
              <span aria-hidden="true" className="text-[#C8AE8B]">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <StickyNote className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                Quadro Livre
              </span>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // Full Cloud Lobby (preserved cleanly for when CLOUD_BACKEND_ENABLED is flipped back to true)
  return (
    <div className="min-h-screen flex flex-col bg-[#F7EFE0] overflow-y-auto">
      <header className="w-full border-b border-[#E5D6BE] bg-[#FFFBF2]">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="font-display text-xl font-bold tracking-tight text-[#2B2118] whitespace-nowrap shrink-0"
          >
            LingoMesa
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B5B4B]">
            <a href="#boards" className="hover:text-[#2B2118] transition-colors whitespace-nowrap shrink-0">
              Tabuleiros
            </a>
            <a href="#salas" className="hover:text-[#2B2118] transition-colors whitespace-nowrap shrink-0">
              Salas ao vivo
            </a>
            <button
              type="button"
              onClick={onEnterDemo}
              className="hover:text-[#2B2118] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Demonstração
            </button>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D6BE] bg-white px-3.5 py-2 text-xs font-semibold text-[#3D2E20] hover:bg-[#F7EFE0] cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {authLoading ? 'Carregando...' : 'Entrar com Google'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-10 md:py-14 space-y-14">
        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMessage}
          </div>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#9A4A07] mb-3">
              Multi-Board 3D · Aulas de Inglês ao Vivo
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#2B2118] leading-[1.08] [text-wrap:balance]">
              Transforme aulas de inglês em uma mesa de jogos 3D.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#5C4B3B] max-w-xl">
              Monte trilhas panorâmicas, cenários de roleplay, jogos de cartas e post-its no mesmo espaço.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-display font-bold text-[#FFFDF7] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Criar nova aula
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authLoading}
                  className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-display font-bold text-[#FFFDF7] cursor-pointer"
                >
                  Entrar com Google
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onEnterDemo}
                className="toy-btn-cream inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-display font-bold cursor-pointer"
              >
                Ver Demonstração
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-6 flex items-center gap-2 max-w-md">
              <input
                type="text"
                placeholder="Código da sala (ex: LM-4F9A)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="flex-1 rounded-xl border border-[#DFCBB0] bg-white px-3.5 py-2.5 text-sm font-mono uppercase tracking-wide placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#2B2118] px-4 py-2.5 text-sm font-semibold text-[#FFFBF2] hover:bg-[#3F3124] cursor-pointer whitespace-nowrap"
              >
                Entrar na sala
              </button>
            </form>
          </div>

          <div
            id="boards"
            className="lg:col-span-6 rounded-3xl overflow-hidden border-2 border-[#FFFBF2] shadow-lg relative min-h-[280px]"
          >
            <img
              src={ORIGINAL_ISLAND_IMAGE}
              alt="Cenário 3D da Ilha Panorâmica"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        <section id="salas" className="border-t border-[#E5D6BE] pt-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#2B2118]">
                {user ? `Salas de ${user.displayName || 'Professor'}` : 'Salas na nuvem'}
              </h2>
              <p className="text-sm text-[#6B5B4B] mt-0.5">
                {user
                  ? 'Suas aulas multi-board ficam salvas automaticamente.'
                  : 'Faça login com Google para criar, salvar e compartilhar salas em tempo real.'}
              </p>
            </div>
            {user && (
              <button
                type="button"
                onClick={() => setShowNewForm((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova aula
              </button>
            )}
          </div>

          {user && showNewForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="rounded-xl bg-[#FFFBF2] border border-[#E5D6BE] p-4 flex flex-wrap items-end gap-3 shadow-xs"
            >
              <div className="flex-1 min-w-[220px]">
                <label className="block text-xs font-medium text-[#6B5B4B] mb-1">
                  Título da aula
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#DFCBB0] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B5B4B] mb-1">
                  Nível CEFR
                </label>
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as CefrLevel)}
                  className="rounded-lg border border-[#DFCBB0] bg-white px-3 py-2 text-sm"
                >
                  {(['A1', 'A2', 'B1', 'B2', 'C1'] as CefrLevel[]).map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#D97706] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
              >
                Criar e abrir
              </button>
            </form>
          )}

          {!user ? (
            <div className="rounded-xl bg-[#FFFBF2] border border-[#E5D6BE] p-8 text-center">
              <p className="text-sm text-[#6B5B4B]">
                Conecte sua conta Google ou clique em{' '}
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="font-semibold text-[#B45309] hover:underline cursor-pointer"
                >
                  Ver Demonstração
                </button>{' '}
                para testar imediatamente todos os tabuleiros.
              </p>
            </div>
          ) : roomsLoading ? (
            <div className="rounded-xl bg-[#FFFBF2] border border-[#E5D6BE] p-8 text-center text-sm text-[#6B5B4B]">
              Carregando suas aulas...
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-xl bg-[#FFFBF2] border border-[#E5D6BE] p-8 text-center text-sm text-[#6B5B4B]">
              Você ainda não criou nenhuma sala. Clique em <strong>Nova aula</strong> para começar.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rooms.map((rm) => (
                <div
                  key={rm.roomId}
                  className="rounded-xl bg-[#FFFBF2] border border-[#E5D6BE] p-5 flex flex-col justify-between hover:border-[#D97706] transition-colors"
                >
                  <div>
                    <p className="text-xs text-[#6B5B4B] font-mono tabular-nums">
                      {rm.code}
                      <span className="mx-1.5 text-[#C8AE8B]">·</span>
                      <span className="font-sans">Nível {rm.level}</span>
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#2B2118] mt-1">
                      {rm.title}
                    </h3>
                    {rm.description && (
                      <p className="text-xs text-[#6B5B4B] mt-1 line-clamp-2">
                        {rm.description}
                      </p>
                    )}
                  </div>
                  <div className="mt-5 pt-3 border-t border-[#E5D6BE]/70 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenRoom(rm)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                    >
                      Abrir aula
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoom(rm.roomId)}
                      title="Excluir sala"
                      className="rounded-lg p-1.5 text-[#8C7256] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
