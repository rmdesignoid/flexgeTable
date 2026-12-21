import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import confetti from 'canvas-confetti';
import {
  CLOUD_BACKEND_ENABLED,
  auth,
  db,
  ensureUserProfile,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  createBoardInRoom,
  createClassroomRoom,
  deleteBoardInRoom,
  deleteBoardItem,
  deleteClassroomRoom,
  joinClassroomRoom,
  listTeacherRooms,
  patchBoard,
  patchBoardItem,
  patchParticipant,
  patchRoom,
  upsertBoardItem,
} from './lib/roomService';
import {
  AIRPORT_HOTSPOTS,
  COFFEE_SHOP_HOTSPOTS,
  createDemoState,
  DICE_MODES,
  generateId,
  STICKER_PRESETS,
} from './data/presets';
import {
  playClickSound,
  playDiceRollSound,
  playHopSound,
  playStickerEffectSound,
  playSuccessSound,
  playTimerEndSound,
  type TtsAccent,
} from './lib/audio';
import { useMascotSprites } from './lib/mascotSprites';
import { PROP_CATALOG, usePropSprites } from './lib/propSprites';
import {
  balanceTileHorizontalSpacing,
  getScenarioWorld,
  resetTileCustomPositions,
  resolveTileCoord,
  type MapSceneZone,
} from './config/boardMaps';
import type {
  AvatarStyle,
  BoardData,
  BoardItemData,
  CefrLevel,
  DiceMode,
  MapScenarioId,
  ParticipantData,
  PlacedProp,
  PropTypeId,
  RoleplayHotspot,
  RoomData,
  TrailTile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LobbyView } from './components/LobbyView';
import { FloatingHud } from './components/FloatingHud';
import { ToolkitDrawer, type ToolkitTab } from './components/ToolkitDrawer';
import { ChallengePanel } from './components/ChallengePanel';
import { CreatorPanel } from './components/CreatorPanel';
import { ShareRoomModal } from './components/ShareRoomModal';
import { AmberDice3DOverlay } from './components/AmberDice3DOverlay';
import { StartMatchOnboarding } from './components/StartMatchOnboarding';
import {
  StickerEffectsOverlay,
  type ActiveStickerFx,
} from './components/StickerEffectsOverlay';
import {
  getTrailFocusSide,
  TrailBoardStorybook,
} from './components/boards/TrailBoardStorybook';
import {
  getRoleplayFocusSide,
  RoleplayBoardStorybook,
} from './components/boards/RoleplayBoardStorybook';
import { CardsBoard } from './components/boards/CardsBoard';
import { WhiteboardBoard } from './components/boards/WhiteboardBoard';
import type { StageCameraMode, StageFollowTarget } from './components/boards/StorybookStage';

const DEMO_STORAGE_KEY = 'lingomesa_demo_v2';

type Mode = 'lobby' | 'demo' | 'cloud';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

function WorkspaceApp() {
  const mascotSprites = useMascotSprites();
  const propSprites = usePropSprites();

  // Auth & Lobby State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(CLOUD_BACKEND_ENABLED);
  const [teacherRooms, setTeacherRooms] = useState<RoomData[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingRoomCode, setPendingRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  });

  // Active Session State
  const [mode, setMode] = useState<Mode>('lobby');
  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [room, setRoom] = useState<RoomData | null>(null);
  const [boards, setBoards] = useState<BoardData[]>([]);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [itemsByBoard, setItemsByBoard] = useState<Record<string, BoardItemData[]>>({});

  // Local Workspace UI State
  const [localBoardId, setLocalBoardId] = useState<string>('');
  const [toolkitOpen, setToolkitOpen] = useState(false);
  const [toolkitTab, setToolkitTab] = useState<ToolkitTab>('players');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [turnIntroBanner, setTurnIntroBanner] = useState('');
  const [accent, setAccent] = useState<TtsAccent>('en-US');
  const [isRollingUI, setIsRollingUI] = useState(false);
  const [activeStickerFx, setActiveStickerFx] = useState<ActiveStickerFx | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resetCameraSignal, setResetCameraSignal] = useState(0);
  const [cameraMode, setCameraMode] = useState<StageCameraMode>('follow');
  const [cameraZoneTarget, setCameraZoneTarget] = useState<StageFollowTarget | null>(null);
  const [focusedZoneId, setFocusedZoneId] = useState<string | null>(null);
  const [editingTileIdx, setEditingTileIdx] = useState(0);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);

  const timerEndedRef = useRef<number>(0);
  const hopTimersRef = useRef<number[]>([]);
  const fxCounterRef = useRef<number>(1);
  const turnBannerTimerRef = useRef<number | null>(null);

  const clearPendingHops = useCallback(() => {
    hopTimersRef.current.forEach((id) => window.clearTimeout(id));
    hopTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearPendingHops();
      if (turnBannerTimerRef.current !== null) {
        window.clearTimeout(turnBannerTimerRef.current);
      }
    };
  }, [clearPendingHops]);

  // Trigger celebratory confetti
  const handleCelebrate = useCallback(() => {
    try {
      confetti({
        particleCount: 65,
        spread: 70,
        origin: { y: 0.62 },
        colors: ['#F59E0B', '#10B981', '#FBBF24', '#FB7185', '#38BDF8'],
      });
    } catch {
      // Ignore confetti errors in headless/restricted environments
    }
  }, []);

  // Boot Firebase Auth ONLY when cloud backend is enabled
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) {
      setAuthLoading(false);
      return;
    }
    testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        ensureUserProfile(firebaseUser).catch(() => undefined);
      }
    });
    return () => unsub();
  }, []);

  const refreshRooms = useCallback(async (uid: string) => {
    if (!CLOUD_BACKEND_ENABLED) return;
    setRoomsLoading(true);
    try {
      const list = await listTeacherRooms(uid);
      setTeacherRooms(list);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao carregar salas.');
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) return;
    if (user && mode === 'lobby') {
      refreshRooms(user.uid);
    } else if (!user) {
      setTeacherRooms([]);
    }
  }, [user, mode, refreshRooms]);

  // Auto-join room from URL ?room=CODE when cloud backend is enabled
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) return;
    if (!user || !pendingRoomCode || mode !== 'lobby') return;
    let cancelled = false;
    (async () => {
      try {
        const joined = await joinClassroomRoom(pendingRoomCode, user);
        if (!cancelled && joined) {
          setActiveRoomId(joined.roomId);
          setMode('cloud');
          setPendingRoomCode('');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Não foi possível entrar na sala convidada.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, pendingRoomCode, mode]);

  // Real-time Firestore subscriptions in Cloud Mode
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED || mode !== 'cloud' || !activeRoomId) return;

    const roomUnsub = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (snap.exists()) {
          setRoom(snap.data() as RoomData);
        } else {
          setErrorMessage('Esta sala foi encerrada.');
          setMode('lobby');
          setActiveRoomId('');
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `rooms/${activeRoomId}`)
    );

    const boardsUnsub = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'boards'), orderBy('order', 'asc')),
      (snap) => {
        const next: BoardData[] = [];
        snap.forEach((d) => next.push(d.data() as BoardData));
        setBoards(next);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, `rooms/${activeRoomId}/boards`)
    );

    const participantsUnsub = onSnapshot(
      collection(db, 'rooms', activeRoomId, 'participants'),
      (snap) => {
        const next: ParticipantData[] = [];
        snap.forEach((d) => next.push(d.data() as ParticipantData));
        next.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setParticipants(next);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, `rooms/${activeRoomId}/participants`)
    );

    return () => {
      roomUnsub();
      boardsUnsub();
      participantsUnsub();
    };
  }, [mode, activeRoomId]);

  // Active board resolution (syncFollowTeacher vs student free browse)
  const currentUserId = mode === 'demo' ? 'demo-teacher' : user?.uid || '';
  const isTeacher = useMemo(() => {
    if (mode === 'demo') return true;
    if (!room || !user) return false;
    return room.ownerId === user.uid;
  }, [mode, room, user]);

  const effectiveBoardId = useMemo(() => {
    if (!room) return '';
    if (isTeacher || room.syncFollowTeacher) return room.activeBoardId;
    return localBoardId || room.activeBoardId;
  }, [room, isTeacher, localBoardId]);

  const activeBoard = useMemo(() => {
    if (boards.length === 0) return null;
    return boards.find((b) => b.boardId === effectiveBoardId) || boards[0];
  }, [boards, effectiveBoardId]);

  // Subscribe to whiteboard items for the active board in cloud mode
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED || mode !== 'cloud' || !activeRoomId || !activeBoard) return;
    if (activeBoard.type !== 'whiteboard') return;
    const bId = activeBoard.boardId;
    const unsub = onSnapshot(
      collection(db, 'rooms', activeRoomId, 'boards', bId, 'items'),
      (snap) => {
        const list: BoardItemData[] = [];
        snap.forEach((d) => list.push(d.data() as BoardItemData));
        setItemsByBoard((prev) => ({ ...prev, [bId]: list }));
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.LIST,
          `rooms/${activeRoomId}/boards/${bId}/items`
        )
    );
    return () => unsub();
  }, [mode, activeRoomId, activeBoard]);

  // Timer tick (250ms while running)
  useEffect(() => {
    if (!room?.timerRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [room?.timerRunning]);

  const displayRemainingSec = useMemo(() => {
    if (!room) return 60;
    if (!room.timerRunning) return room.timerRemainingSec;
    const elapsed = Math.floor((nowMs - room.timerStartedAt) / 1000);
    return Math.max(0, room.timerRemainingSec - Math.max(0, elapsed));
  }, [room, nowMs]);

  // Play chime when timer hits 0
  useEffect(() => {
    if (!room?.timerRunning) return;
    if (displayRemainingSec === 0 && timerEndedRef.current !== room.timerStartedAt) {
      timerEndedRef.current = room.timerStartedAt;
      playTimerEndSound();
      if (isTeacher) {
        updateRoomState({ timerRunning: false, timerRemainingSec: 0 });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayRemainingSec, room?.timerRunning, room?.timerStartedAt, isTeacher]);

  // Persist demo state changes during active session (still resets fresh on each new entry!)
  useEffect(() => {
    if (mode !== 'demo' || !room) return;
    try {
      localStorage.setItem(
        DEMO_STORAGE_KEY,
        JSON.stringify({ room, boards, participants, itemsByBoard })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, room, boards, participants, itemsByBoard]);

  // State mutation helpers (Demo local state vs Cloud Firestore)
  const updateRoomState = useCallback(
    (updates: Partial<RoomData>) => {
      const clean = stripUndefined(updates as Record<string, unknown>) as Partial<RoomData>;
      if (mode === 'demo') {
        setRoom((prev) => (prev ? { ...prev, ...clean } : prev));
      } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
        patchRoom(activeRoomId, clean).catch(() => undefined);
      }
    },
    [mode, activeRoomId]
  );

  const updateBoardState = useCallback(
    (boardId: string, updates: Partial<BoardData>) => {
      const clean = stripUndefined(updates as Record<string, unknown>) as Partial<BoardData>;
      if (mode === 'demo') {
        setBoards((prev) =>
          prev.map((b) => (b.boardId === boardId ? { ...b, ...clean } : b))
        );
      } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
        patchBoard(activeRoomId, boardId, clean).catch(() => undefined);
      }
    },
    [mode, activeRoomId]
  );

  const updateParticipantState = useCallback(
    (uid: string, updates: Partial<ParticipantData>) => {
      const clean = stripUndefined(
        updates as Record<string, unknown>
      ) as Partial<ParticipantData>;
      if (mode === 'demo') {
        setParticipants((prev) =>
          prev.map((p) => (p.uid === uid ? { ...p, ...clean } : p))
        );
      } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
        patchParticipant(activeRoomId, uid, clean).catch(() => undefined);
      }
    },
    [mode, activeRoomId]
  );

  // Lobby Handlers
  const handleSignIn = async () => {
    if (!CLOUD_BACKEND_ENABLED) return;
    setErrorMessage('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível entrar com o Google.'
      );
    }
  };

  const handleSignOut = async () => {
    if (!CLOUD_BACKEND_ENABLED) return;
    await signOutUser();
    setMode('lobby');
    setRoom(null);
  };

  const startFreshDemoSession = useCallback(() => {
    clearPendingHops();
    try {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    const fresh = createDemoState();
    setRoom(fresh.room);
    setBoards(fresh.boards);
    setParticipants(fresh.participants);
    setItemsByBoard(fresh.itemsByBoard);
    setActiveRoomId(fresh.room.roomId);
    setLocalBoardId(fresh.room.activeBoardId);
    setMode('demo');
    setToolkitOpen(false);
    setCreatorOpen(false);
    setShareOpen(false);
    setSelectedPropId(null);
    setEditingTileIdx(0);
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    setCameraMode('follow');
    setTurnIntroBanner('');
    setIsRollingUI(false);
    setResetCameraSignal((n) => n + 1);
    setOnboardingOpen(true);
  }, [clearPendingHops]);

  const handleEnterDemo = () => {
    setErrorMessage('');
    startFreshDemoSession();
  };

  const handleResetDemo = () => {
    playClickSound();
    startFreshDemoSession();
  };

  const handleCreateRoom = async (title: string, level: CefrLevel, description: string) => {
    if (!CLOUD_BACKEND_ENABLED || !user) return;
    setErrorMessage('');
    try {
      const created = await createClassroomRoom(user, title, level, description);
      setActiveRoomId(created.roomId);
      setMode('cloud');
      setOnboardingOpen(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao criar sala.');
    }
  };

  const handleJoinRoom = async (code: string) => {
    if (!CLOUD_BACKEND_ENABLED || !user) return;
    setErrorMessage('');
    try {
      const joined = await joinClassroomRoom(code, user);
      if (!joined) {
        setErrorMessage(`Sala "${code}" não encontrada.`);
        return;
      }
      setActiveRoomId(joined.roomId);
      setMode('cloud');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao entrar na sala.');
    }
  };

  const handleOpenRoom = (r: RoomData) => {
    setErrorMessage('');
    setActiveRoomId(r.roomId);
    setMode('cloud');
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!CLOUD_BACKEND_ENABLED || !user) return;
    try {
      await deleteClassroomRoom(roomId);
      refreshRooms(user.uid);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao excluir sala.');
    }
  };

  const handleExitRoom = () => {
    clearPendingHops();
    setMode('lobby');
    setActiveRoomId('');
    setRoom(null);
    setBoards([]);
    setParticipants([]);
    setToolkitOpen(false);
    setCreatorOpen(false);
    setOnboardingOpen(false);
    setShareOpen(false);
    setTurnIntroBanner('');
    setSelectedPropId(null);
  };

  // Turn & Permissions
  const activeTurnUid = useMemo(() => {
    if (!room) return '';
    if (participants.some((p) => p.uid === room.activeTurnUid)) {
      return room.activeTurnUid;
    }
    return participants[0]?.uid || '';
  }, [room, participants]);

  const activeTurnPlayer = useMemo(
    () => participants.find((p) => p.uid === activeTurnUid) || participants[0] || null,
    [participants, activeTurnUid]
  );

  const canInteract = useMemo(() => {
    if (!room) return false;
    if (isTeacher) return true;
    return !room.studentsLocked;
  }, [room, isTeacher]);

  const canRollDice = useMemo(() => {
    if (!room || !activeBoard) return false;
    if (activeBoard.type !== 'trail') return false;
    if (isTeacher) return true;
    return !room.studentsLocked && activeTurnUid === currentUserId;
  }, [room, activeBoard, isTeacher, activeTurnUid, currentUserId]);

  const showTurnBanner = useCallback((text: string) => {
    setTurnIntroBanner(text);
    if (turnBannerTimerRef.current !== null) {
      window.clearTimeout(turnBannerTimerRef.current);
    }
    turnBannerTimerRef.current = window.setTimeout(() => {
      setTurnIntroBanner('');
    }, 3600);
  }, []);

  const advanceTurnToNext = useCallback(() => {
    if (!room || participants.length === 0) return;
    const order =
      room.turnOrder && room.turnOrder.length > 0
        ? room.turnOrder.filter((uid) => participants.some((p) => p.uid === uid))
        : participants.map((p) => p.uid);
    const fullOrder = [
      ...order,
      ...participants.map((p) => p.uid).filter((uid) => !order.includes(uid)),
    ];
    if (fullOrder.length === 0) return;
    const currentIdx = fullOrder.indexOf(activeTurnUid);
    const nextUid = fullOrder[(currentIdx + 1) % fullOrder.length];
    const nextPlayer = participants.find((p) => p.uid === nextUid);
    updateRoomState({
      activeTurnUid: nextUid,
      turnOrder: fullOrder,
    });
    if (nextPlayer) {
      showTurnBanner(`Vez de ${nextPlayer.displayName}!`);
    }
  }, [room, participants, activeTurnUid, updateRoomState, showTurnBanner]);

  // Sticker spectacle trigger
  const handleTriggerSticker = useCallback(
    (stickerId: string, targetNameOverride?: string) => {
      const preset = STICKER_PRESETS.find((s) => s.id === stickerId) || STICKER_PRESETS[0];
      const targetName =
        targetNameOverride || activeTurnPlayer?.displayName || 'a turma';
      playStickerEffectSound(preset.id);
      const nextId = fxCounterRef.current++;
      setActiveStickerFx({
        id: nextId,
        stickerId: preset.id,
        emoji: preset.emoji,
        label: preset.label,
        targetName,
      });
    },
    [activeTurnPlayer]
  );

  const handleAwardPoints = useCallback(
    (uid: string, delta: number, sticker?: string, silentFx?: boolean) => {
      const target = participants.find((p) => p.uid === uid);
      if (!target) return;
      const nextScore = Math.max(0, target.score + delta);
      const updates: Partial<ParticipantData> = { score: nextScore };
      if (sticker) {
        updates.stickerCount = target.stickerCount + 1;
        updates.lastSticker = sticker;
      }
      updateParticipantState(uid, updates);
      if (!silentFx) {
        if (sticker) {
          const found = STICKER_PRESETS.find(
            (s) => s.id === sticker || s.emoji === sticker
          );
          handleTriggerSticker(found?.id || 'star', target.displayName);
        } else if (delta > 0) {
          playSuccessSound();
        }
      }
    },
    [participants, updateParticipantState, handleTriggerSticker]
  );

  // Move participant along trail
  const handleMoveParticipantTile = useCallback(
    (uid: string, delta: number) => {
      const target = participants.find((p) => p.uid === uid);
      if (!target) return;
      const trailBoard =
        (activeBoard?.type === 'trail' ? activeBoard : boards.find((b) => b.type === 'trail')) ||
        null;
      const maxIdx = Math.max(0, (trailBoard?.tiles.length || 18) - 1);
      const nextIdx = Math.max(0, Math.min(maxIdx, target.trailTileIndex + delta));
      playHopSound();
      updateParticipantState(uid, { trailTileIndex: nextIdx });
      if (trailBoard && nextIdx === maxIdx && delta > 0) {
        handleCelebrate();
        handleTriggerSticker('crown', target.displayName);
      }
    },
    [participants, activeBoard, boards, updateParticipantState, handleCelebrate, handleTriggerSticker]
  );

  // Roll the 3D Amber Dice + step-by-step mascot hop + open landed challenge
  const handleRollDice = useCallback(() => {
    if (!room || !activeBoard || activeBoard.type !== 'trail') return;
    if (!canRollDice || isRollingUI) return;

    const mover = activeTurnPlayer;
    if (!mover) return;

    clearPendingHops();
    setIsRollingUI(true);
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    setCameraMode('follow');

    const modeDef = DICE_MODES.find((m) => m.id === room.diceMode) || DICE_MODES[0];
    const rolledValue = Math.floor(Math.random() * 6) + 1;
    const face = modeDef.faces.find((f) => f.value === rolledValue) || modeDef.faces[0];

    playDiceRollSound();

    const rollerName =
      participants.find((p) => p.uid === currentUserId)?.displayName ||
      mover.displayName;

    updateRoomState({
      diceValue: rolledValue,
      diceLabel: face.label,
      diceRollCount: (room.diceRollCount || 0) + 1,
      diceRollerName: rollerName,
      activeChallengeId: '',
      activeChallengeBoardId: '',
      challengeRevealed: false,
    });

    const totalTiles = activeBoard.tiles.length;
    const maxTileIdx = Math.max(0, totalTiles - 1);
    const startIdx = mover.trailTileIndex;
    const steps = room.diceMode === 'numbers' ? rolledValue : Math.min(3, rolledValue);
    const destIdx = Math.min(maxTileIdx, startIdx + steps);
    const actualSteps = Math.max(0, destIdx - startIdx);

    const diceSettleMs = 980;
    const hopIntervalMs = 290;

    if (actualSteps === 0) {
      const doneId = window.setTimeout(() => {
        setIsRollingUI(false);
        const landedTile = activeBoard.tiles[destIdx];
        if (landedTile) {
          updateRoomState({
            activeChallengeId: landedTile.id,
            activeChallengeBoardId: activeBoard.boardId,
            challengeRevealed: false,
          });
        }
      }, diceSettleMs);
      hopTimersRef.current.push(doneId);
      return;
    }

    for (let step = 1; step <= actualSteps; step++) {
      const stepIdx = startIdx + step;
      const timerId = window.setTimeout(() => {
        playHopSound();
        updateParticipantState(mover.uid, { trailTileIndex: stepIdx });

        if (step === actualSteps) {
          const openDelay = window.setTimeout(() => {
            setIsRollingUI(false);
            const landedTile = activeBoard.tiles[destIdx];
            if (destIdx === maxTileIdx) {
              handleCelebrate();
              handleTriggerSticker('crown', mover.displayName);
            }
            if (landedTile && landedTile.type !== 'start') {
              updateRoomState({
                activeChallengeId: landedTile.id,
                activeChallengeBoardId: activeBoard.boardId,
                challengeRevealed: false,
              });
            }
          }, 360);
          hopTimersRef.current.push(openDelay);
        }
      }, diceSettleMs + (step - 1) * hopIntervalMs);
      hopTimersRef.current.push(timerId);
    }
  }, [
    room,
    activeBoard,
    canRollDice,
    isRollingUI,
    activeTurnPlayer,
    participants,
    currentUserId,
    clearPendingHops,
    updateRoomState,
    updateParticipantState,
    handleCelebrate,
    handleTriggerSticker,
  ]);

  // Board selection
  const handleSelectBoard = (boardId: string) => {
    playClickSound();
    setSelectedPropId(null);
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    if (isTeacher) {
      updateRoomState({
        activeBoardId: boardId,
        activeChallengeId: '',
        activeChallengeBoardId: '',
        challengeRevealed: false,
      });
    } else {
      setLocalBoardId(boardId);
    }
  };

  // Trail tile & Roleplay hotspot click handlers
  const handleSelectTile = (tile: TrailTile) => {
    if (!room || !activeBoard) return;
    playClickSound();
    updateRoomState({
      activeChallengeId: tile.id,
      activeChallengeBoardId: activeBoard.boardId,
      challengeRevealed: false,
    });
  };

  const handleSelectHotspot = (hotspot: RoleplayHotspot, spotIndex: number) => {
    if (!room || !activeBoard) return;
    playClickSound();
    if (activeTurnPlayer) {
      updateParticipantState(activeTurnPlayer.uid, { roleplaySpotIndex: spotIndex });
    }
    updateRoomState({
      activeChallengeId: hotspot.id,
      activeChallengeBoardId: activeBoard.boardId,
      challengeRevealed: false,
    });
  };

  // Scenario & Diorama Prop Editing Handlers
  const handleSelectScenario = (mapId: MapScenarioId) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    playClickSound();
    const resetTiles = resetTileCustomPositions(activeBoard.tiles);
    updateBoardState(activeBoard.boardId, {
      selectedMapId: mapId,
      tiles: resetTiles,
    });
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    setCameraMode('overview');
    setResetCameraSignal((n) => n + 1);
  };

  const handleAddProp = (propType: PropTypeId) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    playClickSound();
    const meta = PROP_CATALOG.find((p) => p.id === propType);
    const existing = activeBoard.placedProps || [];
    const offset = (existing.length % 5) * 4;
    const newProp: PlacedProp = {
      id: generateId('prop'),
      propType,
      x: Math.max(12, Math.min(88, 46 + offset)),
      y: Math.max(36, Math.min(76, 56 + ((existing.length % 3) - 1) * 5)),
      scale: 1,
      flipX: false,
      label: meta?.labelPlaceholder || meta?.name || '',
    };
    updateBoardState(activeBoard.boardId, {
      placedProps: [...existing, newProp],
    });
    setSelectedPropId(newProp.id);
  };

  const handleUpdateTilePosition = (tileIdx: number, x: number, y: number) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    const nextTiles = activeBoard.tiles.map((t, i) =>
      i === tileIdx ? { ...t, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) } : t
    );
    updateBoardState(activeBoard.boardId, { tiles: nextTiles });
  };

  const handleBalanceTilePositions = () => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    playClickSound();
    const world = getScenarioWorld(activeBoard.selectedMapId);
    const balanced = balanceTileHorizontalSpacing(activeBoard.tiles, world);
    updateBoardState(activeBoard.boardId, { tiles: balanced });
  };

  const handleResetTilePositions = () => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    playClickSound();
    const resetTiles = resetTileCustomPositions(activeBoard.tiles);
    updateBoardState(activeBoard.boardId, { tiles: resetTiles });
  };

  const handleUpdateProp = (propId: string, updates: Partial<PlacedProp>) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    const clean = stripUndefined(updates as Record<string, unknown>) as Partial<PlacedProp>;
    const nextProps = (activeBoard.placedProps || []).map((p) =>
      p.id === propId ? { ...p, ...clean } : p
    );
    updateBoardState(activeBoard.boardId, { placedProps: nextProps });
  };

  const handleDeleteProp = (propId: string) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    playClickSound();
    const nextProps = (activeBoard.placedProps || []).filter((p) => p.id !== propId);
    updateBoardState(activeBoard.boardId, { placedProps: nextProps });
    if (selectedPropId === propId) setSelectedPropId(null);
  };

  // Camera Focus Helpers (Minimap Zones & Participants)
  const handleFocusZone = (zone: MapSceneZone) => {
    setCameraMode('follow');
    setFocusedZoneId(zone.id);
    setCameraZoneTarget({ x: zone.focusX, y: zone.focusY });
  };

  const handleFocusParticipant = (participant: ParticipantData) => {
    if (!activeBoard || activeBoard.type !== 'trail') return;
    const world = getScenarioWorld(activeBoard.selectedMapId);
    const tile = activeBoard.tiles[participant.trailTileIndex];
    const pt = resolveTileCoord(
      tile,
      participant.trailTileIndex,
      activeBoard.tiles.length,
      world
    );
    setCameraMode('follow');
    setFocusedZoneId(null);
    setCameraZoneTarget({ x: pt.x, y: pt.y });
  };

  const handleToggleCameraMode = () => {
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    setCameraMode((prev) => (prev === 'overview' ? 'follow' : 'overview'));
  };

  const handleResetCamera = () => {
    setCameraZoneTarget(null);
    setFocusedZoneId(null);
    setCameraMode('follow');
    setResetCameraSignal((n) => n + 1);
  };

  // Timer controls
  const handleTimerControl = (
    action: 'start' | 'pause' | 'reset',
    presetSec?: number
  ) => {
    if (!room) return;
    playClickSound();
    if (action === 'start') {
      const startFrom =
        displayRemainingSec > 0 ? displayRemainingSec : room.timerDurationSec;
      setNowMs(Date.now());
      updateRoomState({
        timerRunning: true,
        timerStartedAt: Date.now(),
        timerRemainingSec: startFrom,
      });
    } else if (action === 'pause') {
      updateRoomState({
        timerRunning: false,
        timerRemainingSec: displayRemainingSec,
      });
    } else {
      const nextDuration = presetSec ?? room.timerDurationSec;
      updateRoomState({
        timerRunning: false,
        timerDurationSec: nextDuration,
        timerRemainingSec: nextDuration,
        timerStartedAt: 0,
      });
    }
  };

  // Avatar & Onboarding Handlers
  const handleUpdateParticipantMascot = (
    uid: string,
    color: string,
    style: AvatarStyle
  ) => {
    if (!uid) return;
    updateParticipantState(uid, { avatarColor: color, avatarStyle: style });
  };

  const handleUpdateMyAvatar = (color: string, style: AvatarStyle) => {
    const uid = currentUserId || participants[0]?.uid;
    if (!uid) return;
    handleUpdateParticipantMascot(uid, color, style);
  };

  const handleStartMatch = (starterUid: string) => {
    setOnboardingOpen(false);
    const starter = participants.find((p) => p.uid === starterUid);
    if (starter) {
      const order = [
        starter.uid,
        ...participants.filter((p) => p.uid !== starter.uid).map((p) => p.uid),
      ];
      updateRoomState({ activeTurnUid: starter.uid, turnOrder: order });
      showTurnBanner(`${starter.displayName} começa! Jogue o dado para iniciar.`);
    }
  };

  // Board CRUD for CreatorPanel
  const handleCreateBoard = (newBoard: BoardData) => {
    if (mode === 'demo') {
      setBoards((prev) => [...prev, newBoard]);
      updateRoomState({ activeBoardId: newBoard.boardId });
    } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
      createBoardInRoom(activeRoomId, newBoard)
        .then(() => updateRoomState({ activeBoardId: newBoard.boardId }))
        .catch(() => undefined);
    }
  };

  const handleDeleteBoard = (boardId: string) => {
    if (boards.length <= 1) return;
    const remaining = boards.filter((b) => b.boardId !== boardId);
    const fallbackId = remaining[0]?.boardId || '';
    if (mode === 'demo') {
      setBoards(remaining);
      if (room?.activeBoardId === boardId) {
        updateRoomState({ activeBoardId: fallbackId });
      }
    } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
      deleteBoardInRoom(activeRoomId, boardId)
        .then(() => {
          if (room?.activeBoardId === boardId) {
            updateRoomState({ activeBoardId: fallbackId });
          }
        })
        .catch(() => undefined);
    }
  };

  const handleSwitchRoleplayTheme = (theme: 'coffeeshop' | 'airport') => {
    if (!activeBoard || activeBoard.type !== 'roleplay') return;
    playClickSound();
    updateBoardState(activeBoard.boardId, {
      theme,
      hotspots: theme === 'airport' ? AIRPORT_HOTSPOTS : COFFEE_SHOP_HOTSPOTS,
    });
  };

  // Whiteboard & Quick Notes Items
  const whiteboardBoardId =
    boards.find((b) => b.type === 'whiteboard')?.boardId || 'board-whiteboard';
  const activeWhiteboardItems =
    (activeBoard && itemsByBoard[activeBoard.boardId]) || [];
  const quickNotes = itemsByBoard[whiteboardBoardId] || [];

  const handleAddBoardItem = (boardId: string, item: BoardItemData) => {
    if (mode === 'demo') {
      setItemsByBoard((prev) => ({
        ...prev,
        [boardId]: [...(prev[boardId] || []), item],
      }));
    } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
      upsertBoardItem(activeRoomId, boardId, item).catch(() => undefined);
    }
  };

  const handleUpdateBoardItem = (
    boardId: string,
    itemId: string,
    updates: Partial<BoardItemData>
  ) => {
    if (mode === 'demo') {
      setItemsByBoard((prev) => ({
        ...prev,
        [boardId]: (prev[boardId] || []).map((it) =>
          it.itemId === itemId ? { ...it, ...updates } : it
        ),
      }));
    } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
      patchBoardItem(activeRoomId, boardId, itemId, updates).catch(() => undefined);
    }
  };

  const handleDeleteBoardItem = (boardId: string, itemId: string) => {
    if (mode === 'demo') {
      setItemsByBoard((prev) => ({
        ...prev,
        [boardId]: (prev[boardId] || []).filter((it) => it.itemId !== itemId),
      }));
    } else if (CLOUD_BACKEND_ENABLED && activeRoomId) {
      deleteBoardItem(activeRoomId, boardId, itemId).catch(() => undefined);
    }
  };

  const handleAddQuickNote = (text: string, color: string) => {
    const me = participants.find((p) => p.uid === currentUserId);
    const note: BoardItemData = {
      itemId: generateId('note'),
      kind: 'note',
      x: 100 + ((quickNotes.length * 42) % 360),
      y: 120 + ((quickNotes.length * 36) % 240),
      width: 220,
      height: 150,
      content: text,
      pathData: '',
      color,
      rotation: ((quickNotes.length % 3) - 1) * 2,
      locked: false,
      authorId: currentUserId || 'demo-teacher',
      authorName: me?.displayName || 'Professor',
    };
    handleAddBoardItem(whiteboardBoardId, note);
  };

  // Active Challenge Tile / Hotspot resolution
  const activeChallengeTile = useMemo(() => {
    if (!room?.activeChallengeId || !activeBoard || activeBoard.type !== 'trail') return null;
    if (
      room.activeChallengeBoardId &&
      room.activeChallengeBoardId !== activeBoard.boardId
    ) {
      return null;
    }
    return activeBoard.tiles.find((t) => t.id === room.activeChallengeId) || null;
  }, [room?.activeChallengeId, room?.activeChallengeBoardId, activeBoard]);

  const activeChallengeHotspot = useMemo(() => {
    if (!room?.activeChallengeId || !activeBoard || activeBoard.type !== 'roleplay')
      return null;
    if (
      room.activeChallengeBoardId &&
      room.activeChallengeBoardId !== activeBoard.boardId
    ) {
      return null;
    }
    return activeBoard.hotspots.find((h) => h.id === room.activeChallengeId) || null;
  }, [room?.activeChallengeId, room?.activeChallengeBoardId, activeBoard]);

  const isChallengeOpen = Boolean(activeChallengeTile || activeChallengeHotspot);

  const challengeAnchorSide: 'left' | 'right' = useMemo(() => {
    if (activeChallengeTile && activeBoard?.type === 'trail') {
      const idx = activeBoard.tiles.findIndex((t) => t.id === activeChallengeTile.id);
      const world = getScenarioWorld(activeBoard.selectedMapId);
      return getTrailFocusSide(
        Math.max(0, idx),
        activeBoard.tiles.length,
        activeChallengeTile.x,
        world
      );
    }
    if (activeChallengeHotspot && activeBoard?.type === 'roleplay') {
      return getRoleplayFocusSide(activeBoard, activeChallengeHotspot.id);
    }
    return 'left';
  }, [activeChallengeTile, activeChallengeHotspot, activeBoard]);

  const handleCloseChallenge = useCallback(() => {
    updateRoomState({
      activeChallengeId: '',
      activeChallengeBoardId: '',
      challengeRevealed: false,
    });
  }, [updateRoomState]);

  const handleFinishTurnFromChallenge = (bonusMoveDelta?: number) => {
    const currentMover = activeTurnPlayer;
    handleCloseChallenge();
    if (currentMover && bonusMoveDelta && bonusMoveDelta !== 0) {
      handleMoveParticipantTile(currentMover.uid, bonusMoveDelta);
    }
    advanceTurnToNext();
  };

  // Global keyboard shortcuts inside the workspace
  useEffect(() => {
    if (mode === 'lobby') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'Escape') {
        if (shareOpen) setShareOpen(false);
        else if (onboardingOpen) setOnboardingOpen(false);
        else if (isChallengeOpen) handleCloseChallenge();
        else if (toolkitOpen) setToolkitOpen(false);
        else if (creatorOpen) setCreatorOpen(false);
        else if (selectedPropId) setSelectedPropId(null);
      } else if (
        e.code === 'Space' &&
        !isChallengeOpen &&
        !onboardingOpen &&
        !creatorOpen &&
        !toolkitOpen &&
        canRollDice
      ) {
        e.preventDefault();
        handleRollDice();
      } else if (e.key.toLowerCase() === 'r' && activeBoard?.type === 'trail') {
        handleResetCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    shareOpen,
    onboardingOpen,
    isChallengeOpen,
    toolkitOpen,
    creatorOpen,
    selectedPropId,
    canRollDice,
    activeBoard,
    handleCloseChallenge,
    handleRollDice,
  ]);

  // Render Lobby when not in an active session
  if (mode === 'lobby' || !room) {
    return (
      <LobbyView
        user={user}
        authLoading={authLoading}
        rooms={teacherRooms}
        roomsLoading={roomsLoading}
        pendingRoomCode={pendingRoomCode}
        errorMessage={errorMessage}
        cloudBackendEnabled={CLOUD_BACKEND_ENABLED}
        sprites={mascotSprites}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onEnterDemo={handleEnterDemo}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onOpenRoom={handleOpenRoom}
        onDeleteRoom={handleDeleteRoom}
      />
    );
  }

  const meParticipant =
    participants.find((p) => p.uid === currentUserId) || participants[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#FDF8EE] select-none">
      {/* Main Full-Bleed Board Stage */}
      <main className="relative h-full w-full">
        {activeBoard?.type === 'trail' && (
          <TrailBoardStorybook
            board={activeBoard}
            participants={participants}
            activeTurnUid={activeTurnUid}
            selectedTileId={activeChallengeTile?.id || ''}
            isFocusActive={isChallengeOpen}
            cameraMode={cameraMode}
            zoneTarget={cameraZoneTarget}
            resetCameraSignal={resetCameraSignal}
            sprites={mascotSprites}
            propSprites={propSprites}
            accent={accent}
            onSelectTile={handleSelectTile}
            isEditMode={isTeacher && creatorOpen}
            editingTileIdx={editingTileIdx}
            selectedPropId={selectedPropId}
            onSelectEditTile={setEditingTileIdx}
            onUpdateTilePosition={handleUpdateTilePosition}
            onSelectProp={setSelectedPropId}
            onUpdateProp={handleUpdateProp}
            onDeleteProp={handleDeleteProp}
          />
        )}

        {activeBoard?.type === 'roleplay' && (
          <RoleplayBoardStorybook
            board={activeBoard}
            participants={participants}
            activeTurnUid={activeTurnUid}
            selectedHotspotId={activeChallengeHotspot?.id || ''}
            isFocusActive={isChallengeOpen}
            resetCameraSignal={resetCameraSignal}
            sprites={mascotSprites}
            onSelectHotspot={handleSelectHotspot}
          />
        )}

        {activeBoard?.type === 'cards' && (
          <CardsBoard
            board={activeBoard}
            isTeacher={isTeacher}
            canInteract={canInteract}
            accent={accent}
            activeTurnPlayer={activeTurnPlayer}
            sprites={mascotSprites}
            onUpdateBoard={(updates) => updateBoardState(activeBoard.boardId, updates)}
            onAwardPoints={(uid, delta, silentFx) =>
              handleAwardPoints(uid, delta, undefined, silentFx)
            }
            onAdvanceTurn={advanceTurnToNext}
            onCelebrate={handleCelebrate}
          />
        )}

        {activeBoard?.type === 'whiteboard' && (
          <WhiteboardBoard
            items={activeWhiteboardItems}
            currentUserId={currentUserId || 'demo-teacher'}
            currentUserName={meParticipant?.displayName || 'Professor'}
            isTeacher={isTeacher}
            canInteract={canInteract}
            onAddItem={(item) => handleAddBoardItem(activeBoard.boardId, item)}
            onUpdateItem={(itemId, updates) =>
              handleUpdateBoardItem(activeBoard.boardId, itemId, updates)
            }
            onDeleteItem={(itemId) =>
              handleDeleteBoardItem(activeBoard.boardId, itemId)
            }
          />
        )}
      </main>

      {/* Floating Single-Row HUD + Bottom Dock */}
      <FloatingHud
        room={room}
        boards={boards}
        activeBoard={activeBoard}
        participants={participants}
        activeTurnUid={activeTurnUid}
        isTeacher={isTeacher}
        canRollDice={canRollDice}
        isRollingUI={isRollingUI}
        creatorOpen={creatorOpen}
        toolkitOpen={toolkitOpen}
        displayRemainingSec={displayRemainingSec}
        accent={accent}
        sprites={mascotSprites}
        onExitRoom={handleExitRoom}
        onSelectBoard={handleSelectBoard}
        onToggleCreator={() => {
          setCreatorOpen((prev) => !prev);
          setToolkitOpen(false);
        }}
        onToggleToolkit={() => {
          setToolkitOpen((prev) => !prev);
          setCreatorOpen(false);
        }}
        onOpenShare={() => setShareOpen(true)}
        onSelectTurn={(uid) => {
          playClickSound();
          updateRoomState({ activeTurnUid: uid });
        }}
        onRollDice={handleRollDice}
        onChangeDiceMode={(nextMode: DiceMode) =>
          updateRoomState({ diceMode: nextMode })
        }
        onTimerControl={handleTimerControl}
        onToggleAccent={() =>
          setAccent((prev) => (prev === 'en-US' ? 'en-GB' : 'en-US'))
        }
        onToggleLock={() =>
          updateRoomState({ studentsLocked: !room.studentsLocked })
        }
        onToggleSync={() =>
          updateRoomState({ syncFollowTeacher: !room.syncFollowTeacher })
        }
        onResetCamera={handleResetCamera}
        cameraMode={cameraMode}
        focusedZoneId={focusedZoneId}
        onToggleCameraMode={handleToggleCameraMode}
        onFocusZone={handleFocusZone}
        onFocusParticipant={handleFocusParticipant}
        propSprites={propSprites}
        onSelectScenario={handleSelectScenario}
        onAddProp={handleAddProp}
        onSwitchRoleplayTheme={handleSwitchRoleplayTheme}
        turnIntroBanner={turnIntroBanner}
        onDismissTurnIntro={() => setTurnIntroBanner('')}
        onResetDemo={mode === 'demo' ? handleResetDemo : undefined}
        showShareButton={CLOUD_BACKEND_ENABLED}
      />

      {/* 3D Honey-Amber Dice Overlay */}
      {activeBoard?.type === 'trail' && (
        <AmberDice3DOverlay
          mode={room.diceMode}
          value={room.diceValue}
          label={room.diceLabel}
          rollCount={room.diceRollCount}
        />
      )}

      {/* Interactive Challenge Card */}
      {isChallengeOpen && (
        <ChallengePanel
          tile={activeChallengeTile}
          hotspot={activeChallengeHotspot}
          revealed={room.challengeRevealed}
          isTeacher={isTeacher}
          canInteract={canInteract}
          activeTurnPlayer={activeTurnPlayer}
          accent={accent}
          speechRate={0.94}
          sprites={mascotSprites}
          anchorSide={challengeAnchorSide}
          onClose={handleCloseChallenge}
          onToggleReveal={() =>
            updateRoomState({ challengeRevealed: !room.challengeRevealed })
          }
          onAwardPoints={handleAwardPoints}
          onTriggerSticker={(stickerId) => handleTriggerSticker(stickerId)}
          onApplyTileMove={handleMoveParticipantTile}
          onFinishTurn={handleFinishTurnFromChallenge}
          onCelebrate={handleCelebrate}
        />
      )}

      {/* Teacher / Class Toolkit Drawer */}
      <ToolkitDrawer
        open={toolkitOpen}
        activeTab={toolkitTab}
        room={room}
        participants={participants}
        currentUserId={currentUserId}
        isTeacher={isTeacher}
        displayRemainingSec={displayRemainingSec}
        accent={accent}
        quickNotes={quickNotes}
        sprites={mascotSprites}
        onClose={() => setToolkitOpen(false)}
        onChangeTab={setToolkitTab}
        onAwardPoints={handleAwardPoints}
        onTriggerSticker={(stickerId) => handleTriggerSticker(stickerId)}
        onSetTurn={(uid) => updateRoomState({ activeTurnUid: uid })}
        onMoveParticipantTile={handleMoveParticipantTile}
        onUpdateMyAvatar={handleUpdateMyAvatar}
        onTimerControl={handleTimerControl}
        onDeckUpdate={(index, revealed) =>
          updateRoomState({ deckCardIndex: index, deckCardRevealed: revealed })
        }
        onAddQuickNote={handleAddQuickNote}
      />

      {/* Board & Lesson Editor Panel */}
      {activeBoard && (
        <CreatorPanel
          open={creatorOpen && isTeacher}
          room={room}
          boards={boards}
          activeBoard={activeBoard}
          selectedTileIdx={editingTileIdx}
          onSelectTileIdx={setEditingTileIdx}
          onBalanceTilePositions={handleBalanceTilePositions}
          onResetTilePositions={handleResetTilePositions}
          onClose={() => {
            setCreatorOpen(false);
            setSelectedPropId(null);
          }}
          onUpdateRoom={updateRoomState}
          onUpdateBoard={updateBoardState}
          onCreateBoard={handleCreateBoard}
          onDeleteBoard={handleDeleteBoard}
        />
      )}

      {/* Match Start Mascot & Starter Picker */}
      <StartMatchOnboarding
        open={onboardingOpen}
        roomTitle={room.title}
        participants={participants}
        currentUserId={currentUserId}
        initialTurnUid={activeTurnUid}
        sprites={mascotSprites}
        onSelectParticipantMascot={handleUpdateParticipantMascot}
        onStartMatch={handleStartMatch}
        onSkip={() => setOnboardingOpen(false)}
      />

      {/* Share Room Modal (only active when cloud backend is enabled) */}
      {CLOUD_BACKEND_ENABLED && (
        <ShareRoomModal
          open={shareOpen}
          room={room}
          isDemo={mode === 'demo'}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Full-Screen Sticker Celebration Spectacles */}
      <StickerEffectsOverlay
        effect={activeStickerFx}
        onComplete={(completedId) =>
          setActiveStickerFx((curr) => (curr && curr.id === completedId ? null : curr))
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
