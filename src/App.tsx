import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import confetti from 'canvas-confetti';
import {
  auth,
  CLOUD_BACKEND_ENABLED,
  db,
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
  playDiceRollSound,
  playStickerEffectSound,
  playSuccessSound,
  playTimerEndSound,
  type TtsAccent,
} from './lib/audio';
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
import { TrailBoardStorybook, getTrailFocusSide } from './components/boards/TrailBoardStorybook';
import { RoleplayBoardStorybook, getRoleplayFocusSide } from './components/boards/RoleplayBoardStorybook';
import { CardsBoard } from './components/boards/CardsBoard';
import { WhiteboardBoard } from './components/boards/WhiteboardBoard';
import { FloatingHud } from './components/FloatingHud';
import { AmberDice3DOverlay } from './components/AmberDice3DOverlay';
import { ChallengePanel } from './components/ChallengePanel';
import { ToolkitDrawer, type ToolkitTab } from './components/ToolkitDrawer';
import { CreatorPanel } from './components/CreatorPanel';
import { ShareRoomModal } from './components/ShareRoomModal';
import { StartMatchOnboarding } from './components/StartMatchOnboarding';
import { StickerEffectsOverlay, type ActiveStickerFx } from './components/StickerEffectsOverlay';
import { useMascotSprites } from './lib/mascotSprites';
import { getPropMeta, usePropSprites } from './lib/propSprites';
import {
  balanceTileHorizontalSpacing,
  getMapSceneById,
  getScenarioWorld,
  resetTileCustomPositions,
  resolveTileCoord,
  type MapSceneZone,
} from './config/boardMaps';

const DEMO_STORAGE_KEY = 'lingomesa_demo_v5';

function WorkspaceApp() {
  const mascotSprites = useMascotSprites();
  const propSprites = usePropSprites();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [teacherRooms, setTeacherRooms] = useState<RoomData[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Room state (either Firestore live room or local demo)
  const [mode, setMode] = useState<'lobby' | 'demo' | 'cloud'>('lobby');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomData | null>(null);
  const [boards, setBoards] = useState<BoardData[]>([]);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [boardItems, setBoardItems] = useState<BoardItemData[]>([]);
  const [demoItemsByBoard, setDemoItemsByBoard] = useState<Record<string, BoardItemData[]>>({});
  const [localBoardId, setLocalBoardId] = useState<string>('');

  // UI panels & tools
  const [toolkitOpen, setToolkitOpen] = useState(false);
  const [toolkitTab, setToolkitTab] = useState<ToolkitTab>('players');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [editingTileIdx, setEditingTileIdx] = useState(0);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [accent, setAccent] = useState<TtsAccent>('en-US');
  const [isRollingUI, setIsRollingUI] = useState(false);
  const [cameraMode, setCameraMode] = useState<'follow' | 'overview'>('follow');
  const [cameraZoneTarget, setCameraZoneTarget] = useState<{ id: string; x: number; y: number } | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [turnIntroBanner, setTurnIntroBanner] = useState('');
  const [activeStickerFx, setActiveStickerFx] = useState<ActiveStickerFx | null>(null);
  const [toast, setToast] = useState('');
  const [displayRemainingSec, setDisplayRemainingSec] = useState(60);
  const timerEndedRef = useRef(false);

  // URL room code detection
  const [pendingRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }, []);

  const fireConfetti = useCallback(() => {
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.62 },
    });
  }, []);

  // Boot connectivity check & auth subscription (paused while CLOUD_BACKEND_ENABLED is false)
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) {
      setAuthReady(true);
      return;
    }
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load teacher's saved rooms when authenticated
  const refreshRooms = useCallback(async (uid: string) => {
    if (!CLOUD_BACKEND_ENABLED) return;
    setRoomsLoading(true);
    try {
      const list = await listTeacherRooms(uid);
      setTeacherRooms(list);
    } catch {
      setErrorMsg('Não foi possível carregar suas salas agora.');
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) return;
    if (authReady && user) {
      refreshRooms(user.uid);
    } else if (authReady && !user) {
      setTeacherRooms([]);
    }
  }, [authReady, user, refreshRooms]);

  // Auto-join pending ?room=CODE once user logs in
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED) return;
    if (!authReady || !user || !pendingRoomCode || autoJoinedRef.current || mode !== 'lobby') return;
    autoJoinedRef.current = true;
    handleJoinCloudRoom(pendingRoomCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, pendingRoomCode, mode]);

  // Live Firestore listeners when in cloud room mode
  useEffect(() => {
    if (!CLOUD_BACKEND_ENABLED || mode !== 'cloud' || !activeRoomId || !user) return;
    const roomRef = doc(db, 'rooms', activeRoomId);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as RoomData;
          setRoom(data);
        } else {
          setErrorMsg('Esta sala foi encerrada ou removida.');
          setMode('lobby');
          setActiveRoomId(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${activeRoomId}`)
    );

    const pQuery = query(collection(db, 'rooms', activeRoomId, 'participants'), limit(20));
    const unsubPart = onSnapshot(
      pQuery,
      (snap) => {
        const list: ParticipantData[] = [];
        snap.forEach((d) => list.push(d.data() as ParticipantData));
        setParticipants(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${activeRoomId}/participants`)
    );

    const bQuery = query(
      collection(db, 'rooms', activeRoomId, 'boards'),
      orderBy('order', 'asc'),
      limit(20)
    );
    const unsubBoards = onSnapshot(
      bQuery,
      (snap) => {
        const list: BoardData[] = [];
        snap.forEach((d) => list.push(d.data() as BoardData));
        setBoards(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${activeRoomId}/boards`)
    );

    return () => {
      unsubRoom();
      unsubPart();
      unsubBoards();
    };
  }, [mode, activeRoomId, user]);

  // Determine current active board
  const activeBoardId = useMemo(() => {
    if (!room) return '';
    if (room.syncFollowTeacher || !localBoardId) {
      return room.activeBoardId || boards[0]?.boardId || '';
    }
    return boards.some((b) => b.boardId === localBoardId)
      ? localBoardId
      : room.activeBoardId || boards[0]?.boardId || '';
  }, [room, boards, localBoardId]);

  const activeBoard = useMemo(
    () => boards.find((b) => b.boardId === activeBoardId) || boards[0] || null,
    [boards, activeBoardId]
  );

  // Sync collaborative items for the active board
  useEffect(() => {
    if (mode === 'demo') {
      setBoardItems(demoItemsByBoard[activeBoardId] || []);
      return;
    }
    if (!CLOUD_BACKEND_ENABLED || mode !== 'cloud' || !activeRoomId || !activeBoardId || !user) {
      setBoardItems([]);
      return;
    }
    const itemsQuery = query(
      collection(db, 'rooms', activeRoomId, 'boards', activeBoardId, 'items'),
      limit(120)
    );
    const unsub = onSnapshot(
      itemsQuery,
      (snap) => {
        const list: BoardItemData[] = [];
        snap.forEach((d) => list.push(d.data() as BoardItemData));
        setBoardItems(list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `rooms/${activeRoomId}/boards/${activeBoardId}/items`
        )
    );
    return unsub;
  }, [mode, activeRoomId, activeBoardId, user, demoItemsByBoard]);

  // Timer tick synced to room.timerStartedAt
  useEffect(() => {
    if (!room) return;
    if (!room.timerRunning) {
      setDisplayRemainingSec(room.timerRemainingSec);
      timerEndedRef.current = false;
      return;
    }
    const calc = () => {
      const elapsed = Math.floor((Date.now() - room.timerStartedAt) / 1000);
      const rem = Math.max(0, room.timerRemainingSec - elapsed);
      setDisplayRemainingSec(rem);
      if (rem === 0 && !timerEndedRef.current) {
        timerEndedRef.current = true;
        playTimerEndSound();
        showToast('Tempo esgotado!');
      }
    };
    calc();
    const id = window.setInterval(calc, 350);
    return () => window.clearInterval(id);
  }, [room?.timerRunning, room?.timerStartedAt, room?.timerRemainingSec, showToast]);

  // Current user identity & permissions
  const currentUserId = mode === 'demo' ? 'demo-teacher' : user?.uid || '';
  const currentUserName =
    mode === 'demo'
      ? 'Prof. Mariana'
      : user?.displayName || user?.email?.split('@')[0] || 'Participante';
  const isTeacher = Boolean(room && (mode === 'demo' || room.ownerId === user?.uid));
  const canInteract = Boolean(room && (isTeacher || !room.studentsLocked));
  const activeTurnPlayer = participants.find((p) => p.uid === room?.activeTurnUid) || participants[0] || null;
  const canRollDice = Boolean(
    canInteract && (isTeacher || room?.activeTurnUid === currentUserId || participants.length <= 1)
  );

  // Persist demo snapshot gently
  useEffect(() => {
    if (mode !== 'demo' || !room) return;
    try {
      localStorage.setItem(
        DEMO_STORAGE_KEY,
        JSON.stringify({ room, boards, participants, itemsByBoard: demoItemsByBoard })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, room, boards, participants, demoItemsByBoard]);

  // Auth handlers
  const handleSignIn = async () => {
    if (!CLOUD_BACKEND_ENABLED) return;
    setErrorMsg('');
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      setErrorMsg('Login cancelado ou bloqueado pelo navegador.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!CLOUD_BACKEND_ENABLED) return;
    await signOutUser();
    setMode('lobby');
    setActiveRoomId(null);
    setRoom(null);
  };

  // Demo entry — always starts fresh/reset at GO · 0 pts with default scenario and clean onboarding
  const handleEnterDemo = () => {
    setErrorMsg('');
    setTurnIntroBanner('');
    setToolkitOpen(false);
    setCreatorOpen(false);
    setSelectedPropId(null);
    try {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    const fresh = createDemoState();
    setRoom(fresh.room);
    setBoards(fresh.boards);
    setParticipants(fresh.participants);
    setDemoItemsByBoard(fresh.itemsByBoard);
    setLocalBoardId(fresh.room.activeBoardId);
    setCameraZoneTarget(null);
    setCameraMode('follow');
    setResetCameraSignal((n) => n + 1);
    setMode('demo');
    setOnboardingOpen(true);
  };

  const handleResetDemo = () => {
    try {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    const fresh = createDemoState();
    setToolkitOpen(false);
    setCreatorOpen(false);
    setTurnIntroBanner('');
    setRoom(fresh.room);
    setBoards(fresh.boards);
    setParticipants(fresh.participants);
    setDemoItemsByBoard(fresh.itemsByBoard);
    setLocalBoardId(fresh.room.activeBoardId);
    setCameraZoneTarget(null);
    setCameraMode('follow');
    setResetCameraSignal((n) => n + 1);
    setOnboardingOpen(true);
    showToast('Demo reiniciado na casa GO!');
  };

  // Cloud room actions
  const handleCreateCloudRoom = async (title: string, level: CefrLevel, description: string) => {
    if (!user) return;
    setErrorMsg('');
    try {
      const created = await createClassroomRoom(user, title, level, description);
      setActiveRoomId(created.roomId);
      setLocalBoardId(created.activeBoardId);
      setMode('cloud');
      window.history.replaceState({}, '', `?room=${encodeURIComponent(created.code)}`);
      showToast(`Sala ${created.code} criada!`);
    } catch {
      setErrorMsg('Erro ao criar sala no Firestore. Verifique sua conexão e permissões.');
    }
  };

  const handleJoinCloudRoom = async (code: string) => {
    if (!user) {
      setErrorMsg('Entre com sua conta Google primeiro para ingressar em uma sala.');
      return;
    }
    setErrorMsg('');
    try {
      const joined = await joinClassroomRoom(code, user);
      if (!joined) {
        setErrorMsg(`Sala "${code}" não encontrada. Confira o código.`);
        return;
      }
      setActiveRoomId(joined.roomId);
      setLocalBoardId(joined.activeBoardId);
      setMode('cloud');
      window.history.replaceState({}, '', `?room=${encodeURIComponent(joined.code)}`);
      showToast(`Conectado à sala ${joined.code}`);
    } catch {
      setErrorMsg('Não foi possível entrar na sala.');
    }
  };

  const handleOpenCloudRoom = async (rm: RoomData) => {
    if (!user) return;
    setActiveRoomId(rm.roomId);
    setLocalBoardId(rm.activeBoardId);
    setMode('cloud');
    window.history.replaceState({}, '', `?room=${encodeURIComponent(rm.code)}`);
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      await deleteClassroomRoom(roomId);
      setTeacherRooms((prev) => prev.filter((r) => r.roomId !== roomId));
      showToast('Sala removida');
    } catch {
      setErrorMsg('Erro ao remover sala.');
    }
  };

  // Unified mutation helpers (cloud or demo)
  const updateRoom = useCallback(
    (updates: Partial<RoomData>) => {
      if (!room) return;
      if (mode === 'demo') {
        setRoom((prev) => (prev ? { ...prev, ...updates } : prev));
      } else if (activeRoomId) {
        patchRoom(activeRoomId, updates).catch(() => showToast('Sem permissão para alterar sala.'));
      }
    },
    [room, mode, activeRoomId, showToast]
  );

  const updateBoard = useCallback(
    (boardId: string, updates: Partial<BoardData>) => {
      if (mode === 'demo') {
        setBoards((prev) =>
          prev.map((b) => (b.boardId === boardId ? { ...b, ...updates } : b))
        );
      } else if (activeRoomId) {
        patchBoard(activeRoomId, boardId, updates).catch(() =>
          showToast('Sem permissão para editar este board.')
        );
      }
    },
    [mode, activeRoomId, showToast]
  );

  const updateParticipant = useCallback(
    (uid: string, updates: Partial<ParticipantData>) => {
      if (mode === 'demo') {
        setParticipants((prev) =>
          prev.map((p) => (p.uid === uid ? { ...p, ...updates } : p))
        );
      } else if (activeRoomId) {
        patchParticipant(activeRoomId, uid, updates).catch(() =>
          showToast('Não foi possível atualizar participante.')
        );
      }
    },
    [mode, activeRoomId, showToast]
  );

  const handleAddBoard = (board: BoardData) => {
    if (mode === 'demo') {
      setBoards((prev) => [...prev, board]);
      updateRoom({ activeBoardId: board.boardId });
      setLocalBoardId(board.boardId);
    } else if (activeRoomId) {
      createBoardInRoom(activeRoomId, board)
        .then(() => {
          updateRoom({ activeBoardId: board.boardId });
          setLocalBoardId(board.boardId);
        })
        .catch(() => showToast('Erro ao criar novo board.'));
    }
    showToast(`Board "${board.title}" adicionado!`);
  };

  const handleDeleteBoard = (boardId: string) => {
    if (boards.length <= 1) return;
    const next = boards.find((b) => b.boardId !== boardId);
    if (mode === 'demo') {
      setBoards((prev) => prev.filter((b) => b.boardId !== boardId));
      if (next) {
        updateRoom({ activeBoardId: next.boardId });
        setLocalBoardId(next.boardId);
      }
    } else if (activeRoomId) {
      deleteBoardInRoom(activeRoomId, boardId).then(() => {
        if (next) {
          updateRoom({ activeBoardId: next.boardId });
          setLocalBoardId(next.boardId);
        }
      });
    }
  };

  const handleAddItem = (item: BoardItemData) => {
    if (!activeBoardId) return;
    if (mode === 'demo') {
      setDemoItemsByBoard((prev) => ({
        ...prev,
        [activeBoardId]: [...(prev[activeBoardId] || []), item],
      }));
    } else if (activeRoomId) {
      upsertBoardItem(activeRoomId, activeBoardId, item).catch(() =>
        showToast('Erro ao salvar elemento.')
      );
    }
  };

  const handleUpdateItem = (itemId: string, updates: Partial<BoardItemData>) => {
    if (!activeBoardId) return;
    if (mode === 'demo') {
      setDemoItemsByBoard((prev) => ({
        ...prev,
        [activeBoardId]: (prev[activeBoardId] || []).map((it) =>
          it.itemId === itemId ? { ...it, ...updates } : it
        ),
      }));
    } else if (activeRoomId) {
      patchBoardItem(activeRoomId, activeBoardId, itemId, updates).catch(() =>
        showToast('Item travado ou sem permissão.')
      );
    }
  };

  const handleDeleteItem = (itemId: string) => {
    if (!activeBoardId) return;
    if (mode === 'demo') {
      setDemoItemsByBoard((prev) => ({
        ...prev,
        [activeBoardId]: (prev[activeBoardId] || []).filter((it) => it.itemId !== itemId),
      }));
    } else if (activeRoomId) {
      deleteBoardItem(activeRoomId, activeBoardId, itemId).catch(() =>
        showToast('Não foi possível excluir este item.')
      );
    }
  };

  // Gameplay handlers — compact 3D amber die (~0.85s) -> 1s highlight -> mascot hop -> open popover
  const handleRollDice = () => {
    if (!room || !activeBoard || !canRollDice || isRollingUI) return;
    setTurnIntroBanner('');
    setCameraZoneTarget(null);
    setCameraMode('follow');
    setIsRollingUI(true);
    playDiceRollSound();

    const value = Math.floor(Math.random() * 6) + 1;
    const modeCfg = DICE_MODES.find((m) => m.id === room.diceMode) || DICE_MODES[0];
    const label = modeCfg.faces[value - 1]?.label || String(value);
    const nextRollCount = room.diceRollCount + 1;

    updateRoom({
      diceValue: value,
      diceLabel: label,
      diceRollCount: nextRollCount,
      diceRollerName: currentUserName,
      activeChallengeId: '',
      challengeRevealed: false,
    });

    const targetPlayer = activeTurnPlayer;

    // Show toast right when die settles on top face
    window.setTimeout(() => {
      showToast(`${currentUserName} tirou: ${label}`);
    }, 880);

    // After ~1s result highlight, move the 3D pawn step-by-step and open the challenge popover
    window.setTimeout(() => {
      setIsRollingUI(false);
      if (activeBoard.type === 'trail' && targetPlayer) {
        const maxTile = Math.max(0, activeBoard.tiles.length - 1);
        const steps =
          room.diceMode === 'numbers' ? value : Math.min(3, Math.max(1, (value % 3) + 1));
        const nextIdx = Math.min(maxTile, targetPlayer.trailTileIndex + steps);
        const actualSteps = Math.max(1, Math.abs(nextIdx - targetPlayer.trailTileIndex));
        updateParticipant(targetPlayer.uid, { trailTileIndex: nextIdx });

        const landedTile = activeBoard.tiles[nextIdx];
        if (landedTile) {
          window.setTimeout(() => {
            setToolkitOpen(false);
            setCreatorOpen(false);
            updateRoom({
              activeChallengeId: landedTile.id,
              activeChallengeBoardId: activeBoard.boardId,
              challengeRevealed: false,
            });
            if (landedTile.type === 'finish') {
              playSuccessSound();
              fireConfetti();
            }
          }, actualSteps * 350 + 260);
        }
      }
    }, 1820);
  };

  const handleSelectTile = (tile: TrailTile) => {
    if (!activeBoard) return;
    setToolkitOpen(false);
    setCreatorOpen(false);
    setCameraZoneTarget(null);
    updateRoom({
      activeChallengeId: tile.id,
      activeChallengeBoardId: activeBoard.boardId,
      challengeRevealed: false,
    });
  };

  useEffect(() => {
    if (!creatorOpen) setSelectedPropId(null);
  }, [creatorOpen, activeBoardId]);

  const activeTrailWorld = useMemo(
    () => getScenarioWorld(activeBoard?.selectedMapId),
    [activeBoard?.selectedMapId]
  );

  const handleFocusParticipant = useCallback(
    (participant: ParticipantData) => {
      const trailBoard =
        activeBoard?.type === 'trail'
          ? activeBoard
          : boards.find((b) => b.type === 'trail');
      if (!trailBoard || trailBoard.tiles.length === 0) return;
      const world = getScenarioWorld(trailBoard.selectedMapId);
      const clampedIdx = Math.max(
        0,
        Math.min(trailBoard.tiles.length - 1, participant.trailTileIndex)
      );
      const tile = trailBoard.tiles[clampedIdx];
      if (!tile) return;
      const pt = resolveTileCoord(tile, clampedIdx, trailBoard.tiles.length, world);
      setCameraMode('follow');
      setCameraZoneTarget({ id: `player-${participant.uid}`, x: pt.x, y: pt.y });
    },
    [activeBoard, boards]
  );

  const handleUpdateTilePosition = useCallback(
    (tileIdx: number, x: number, y: number) => {
      if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
      const targetTile = activeBoard.tiles[tileIdx];
      if (!targetTile) return;
      const updated = activeBoard.tiles.map((t, i) =>
        i === tileIdx ? { ...t, x, y } : t
      );
      updateBoard(activeBoard.boardId, { tiles: updated });
    },
    [activeBoard, isTeacher, updateBoard]
  );

  const handleBalanceTilePositions = useCallback(() => {
    if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
    const balanced = balanceTileHorizontalSpacing(activeBoard.tiles, activeTrailWorld);
    updateBoard(activeBoard.boardId, { tiles: balanced });
    showToast('Espaçamento horizontal equilibrado mantendo a altura!');
  }, [activeBoard, isTeacher, activeTrailWorld, updateBoard, showToast]);

  const handleResetTilePositions = useCallback(() => {
    if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
    const reset = resetTileCustomPositions(activeBoard.tiles);
    updateBoard(activeBoard.boardId, { tiles: reset });
    showToast('Posições padrão das casas restauradas!');
  }, [activeBoard, isTeacher, updateBoard, showToast]);

  const handleSelectScenario = useCallback(
    (mapId: MapScenarioId) => {
      if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
      const scene = getMapSceneById(mapId);
      const resetTiles = resetTileCustomPositions(activeBoard.tiles);
      setCameraZoneTarget(null);
      updateBoard(activeBoard.boardId, {
        selectedMapId: mapId,
        tiles: resetTiles,
      });
      showToast(`Cenário alterado para ${scene.title}!`);
    },
    [activeBoard, isTeacher, updateBoard, showToast]
  );

  const handleAddProp = useCallback(
    (propType: PropTypeId) => {
      if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
      const current = activeBoard.placedProps || [];
      if (current.length >= 40) {
        showToast('Limite de 40 elementos atingido neste cenário.');
        return;
      }
      // Gently stagger newly dropped props near the open center lawn so multiple additions never stack identically
      const slot = current.length % 6;
      const offsets = [
        { dx: 0, dy: 0 },
        { dx: 7.5, dy: -3 },
        { dx: -7.5, dy: 2.5 },
        { dx: 4, dy: 6.5 },
        { dx: -4.5, dy: -6 },
        { dx: 11, dy: 3.5 },
      ];
      const off = offsets[slot];
      const baseX = cameraZoneTarget ? cameraZoneTarget.x : 50;
      const baseY = cameraZoneTarget ? Math.max(30, cameraZoneTarget.y - 6) : 44;
      const newProp: PlacedProp = {
        id: generateId('prop'),
        propType,
        x: Math.max(10, Math.min(90, Number((baseX + off.dx).toFixed(2)))),
        y: Math.max(22, Math.min(84, Number((baseY + off.dy).toFixed(2)))),
        scale: 1.0,
        flipX: false,
      };
      updateBoard(activeBoard.boardId, { placedProps: [...current, newProp] });
      setSelectedPropId(newProp.id);
      const meta = getPropMeta(propType);
      showToast(`${meta.name} adicionado — arraste para posicionar!`);
    },
    [activeBoard, isTeacher, cameraZoneTarget, updateBoard, showToast]
  );

  const handleUpdateProp = useCallback(
    (propId: string, updates: Partial<PlacedProp>) => {
      if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
      const current = activeBoard.placedProps || [];
      const next = current.map((p) => {
        if (p.id !== propId) return p;
        const merged: PlacedProp = {
          ...p,
          ...updates,
          x:
            typeof updates.x === 'number'
              ? Math.max(4, Math.min(96, Number(updates.x.toFixed(2))))
              : p.x,
          y:
            typeof updates.y === 'number'
              ? Math.max(16, Math.min(92, Number(updates.y.toFixed(2))))
              : p.y,
          scale:
            typeof updates.scale === 'number'
              ? Math.max(0.7, Math.min(1.4, Number(updates.scale.toFixed(2))))
              : p.scale,
          flipX: typeof updates.flipX === 'boolean' ? updates.flipX : p.flipX,
        };
        if (updates.label !== undefined) {
          const trimmed = updates.label.trim().slice(0, 40);
          if (trimmed) {
            merged.label = trimmed;
          } else {
            delete merged.label;
          }
        }
        return merged;
      });
      updateBoard(activeBoard.boardId, { placedProps: next });
    },
    [activeBoard, isTeacher, updateBoard]
  );

  const handleDeleteProp = useCallback(
    (propId: string) => {
      if (!activeBoard || activeBoard.type !== 'trail' || !isTeacher) return;
      const current = activeBoard.placedProps || [];
      const next = current.filter((p) => p.id !== propId);
      updateBoard(activeBoard.boardId, { placedProps: next });
      setSelectedPropId((cur) => (cur === propId ? null : cur));
    },
    [activeBoard, isTeacher, updateBoard]
  );

  const handleSelectHotspot = (spot: RoleplayHotspot, spotIndex: number) => {
    if (!activeBoard) return;
    setToolkitOpen(false);
    setCreatorOpen(false);
    if (activeTurnPlayer && canInteract) {
      updateParticipant(activeTurnPlayer.uid, { roleplaySpotIndex: spotIndex });
    }
    updateRoom({
      activeChallengeId: spot.id,
      activeChallengeBoardId: activeBoard.boardId,
      challengeRevealed: false,
    });
  };

  const handleTriggerSticker = useCallback(
    (stickerId: string) => {
      const preset = STICKER_PRESETS.find((s) => s.id === stickerId) || STICKER_PRESETS[0];
      playStickerEffectSound(preset.id);
      setActiveStickerFx({
        id: Date.now() + Math.random(),
        stickerId: preset.id,
        emoji: preset.emoji,
        label: preset.label,
        targetName: activeTurnPlayer?.displayName.split(' ')[0] || 'a turma',
      });
    },
    [activeTurnPlayer]
  );

  const handleAwardPoints = (uid: string, delta: number, sticker?: string, silentFx = false) => {
    const target = participants.find((p) => p.uid === uid);
    if (!target) return;
    const nextScore = Math.max(0, target.score + delta);
    const updates: Partial<ParticipantData> = { score: nextScore };
    if (sticker) {
      updates.stickerCount = target.stickerCount + 1;
      updates.lastSticker = sticker;
    } else if (delta > 0 && !silentFx) {
      playSuccessSound();
      fireConfetti();
    }
    updateParticipant(uid, updates);
    if (!sticker && !silentFx) {
      showToast(`${target.displayName} ${delta >= 0 ? `+${delta}` : delta} pts`);
    }
  };

  const handleMoveTile = (uid: string, delta: number) => {
    const target = participants.find((p) => p.uid === uid);
    if (!target) return;
    const trailBoard = boards.find((b) => b.type === 'trail');
    const maxTile = Math.max(0, (trailBoard?.tiles.length || 18) - 1);
    const nextIdx = Math.max(0, Math.min(maxTile, target.trailTileIndex + delta));
    updateParticipant(uid, { trailTileIndex: nextIdx });
  };

  const handleFinishChallengeTurn = (bonusMoveDelta = 0) => {
    if (!room) return;
    const currentPlayer = activeTurnPlayer;
    const curIdx = participants.findIndex((p) => p.uid === room.activeTurnUid);
    const next = participants.length > 0 ? participants[(curIdx + 1) % participants.length] : null;
    setCameraZoneTarget(null);
    setCameraMode('follow');

    // Close challenge immediately so the camera glides smoothly to follow the next player
    updateRoom({
      activeChallengeId: '',
      challengeRevealed: false,
      ...(next ? { activeTurnUid: next.uid } : {}),
    });

    if (bonusMoveDelta > 0 && currentPlayer) {
      window.setTimeout(() => {
        handleMoveTile(currentPlayer.uid, bonusMoveDelta);
        showToast(`🚀 ${currentPlayer.displayName.split(' ')[0]} avançou +${bonusMoveDelta} casas!`);
      }, 360);
    } else if (next) {
      showToast(`Vez de ${next.displayName.split(' ')[0]}!`);
    }
  };

  const handleTimerControl = (action: 'start' | 'pause' | 'reset', presetSec?: number) => {
    if (!room || !isTeacher) return;
    if (action === 'start') {
      const rem = displayRemainingSec > 0 ? displayRemainingSec : room.timerDurationSec;
      updateRoom({
        timerRunning: true,
        timerRemainingSec: rem,
        timerStartedAt: Date.now(),
      });
    } else if (action === 'pause') {
      updateRoom({
        timerRunning: false,
        timerRemainingSec: displayRemainingSec,
        timerStartedAt: 0,
      });
    } else {
      const dur = presetSec ?? room.timerDurationSec;
      updateRoom({
        timerRunning: false,
        timerDurationSec: dur,
        timerRemainingSec: dur,
        timerStartedAt: 0,
      });
    }
  };

  // Resolve currently open challenge modal
  const activeChallengeTile = useMemo(() => {
    if (!room?.activeChallengeId || !room.activeChallengeBoardId) return null;
    const b = boards.find((x) => x.boardId === room.activeChallengeBoardId);
    if (!b || b.type !== 'trail') return null;
    return b.tiles.find((t) => t.id === room.activeChallengeId) || null;
  }, [room?.activeChallengeId, room?.activeChallengeBoardId, boards]);

  const activeChallengeHotspot = useMemo(() => {
    if (!room?.activeChallengeId || !room.activeChallengeBoardId) return null;
    const b = boards.find((x) => x.boardId === room.activeChallengeBoardId);
    if (!b || b.type !== 'roleplay') return null;
    return b.hotspots.find((h) => h.id === room.activeChallengeId) || null;
  }, [room?.activeChallengeId, room?.activeChallengeBoardId, boards]);

  const isChallengeCardOpen = Boolean(
    (activeChallengeTile || activeChallengeHotspot) && !toolkitOpen && !creatorOpen
  );

  const challengeAnchorSide: 'left' | 'right' = useMemo(() => {
    if (activeChallengeTile) {
      const total = activeBoard?.type === 'trail' ? activeBoard.tiles.length : 18;
      return getTrailFocusSide(
        activeChallengeTile.index,
        total,
        activeChallengeTile.x,
        activeTrailWorld
      );
    }
    if (activeChallengeHotspot) {
      return getRoleplayFocusSide(activeBoard, activeChallengeHotspot.id);
    }
    return 'left';
  }, [activeChallengeTile, activeChallengeHotspot, activeBoard, activeTrailWorld]);

  const quickNotes = useMemo(
    () => boardItems.filter((i) => i.kind === 'note'),
    [boardItems]
  );

  // Keyboard shortcuts: Escape closes popovers, Space rolls 3D die, R centers isometric camera
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (onboardingOpen) setOnboardingOpen(false);
        else if (toolkitOpen) setToolkitOpen(false);
        else if (creatorOpen) setCreatorOpen(false);
        else if (room?.activeChallengeId) {
          updateRoom({ activeChallengeId: '', challengeRevealed: false });
        }
        return;
      }

      if (isTyping || mode === 'lobby' || onboardingOpen) return;

      if (e.code === 'Space' && activeBoard?.type === 'trail') {
        e.preventDefault();
        handleRollDice();
      } else if ((e.key === 'r' || e.key === 'R') && (activeBoard?.type === 'trail' || activeBoard?.type === 'roleplay')) {
        setCameraZoneTarget(null);
        setCameraMode('overview');
        setResetCameraSignal((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingOpen, toolkitOpen, creatorOpen, room?.activeChallengeId, activeBoard?.type, canRollDice, isRollingUI, mode]);

  // Lobby View
  if (mode === 'lobby' || !room) {
    return (
      <LobbyView
        user={user}
        authLoading={!authReady || authLoading}
        rooms={teacherRooms}
        roomsLoading={roomsLoading}
        pendingRoomCode={pendingRoomCode}
        errorMessage={errorMsg}
        cloudBackendEnabled={CLOUD_BACKEND_ENABLED}
        sprites={mascotSprites}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onEnterDemo={handleEnterDemo}
        onCreateRoom={handleCreateCloudRoom}
        onJoinRoom={handleJoinCloudRoom}
        onOpenRoom={handleOpenCloudRoom}
        onDeleteRoom={handleDeleteRoom}
      />
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#5FA7B3]">
      {/* FULL-BLEED 100vw x 100vh COZY STORYBOOK 2.5D / BOARD STAGE */}
      <main className="relative w-full h-full z-0">
        {activeBoard?.type === 'trail' && (
          <TrailBoardStorybook
            board={activeBoard}
            participants={participants}
            activeTurnUid={room.activeTurnUid}
            selectedTileId={activeChallengeTile?.id || ''}
            isFocusActive={isChallengeCardOpen}
            cameraMode={cameraMode}
            zoneTarget={cameraZoneTarget ? { x: cameraZoneTarget.x, y: cameraZoneTarget.y } : null}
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
            activeTurnUid={room.activeTurnUid}
            selectedHotspotId={activeChallengeHotspot?.id || ''}
            isFocusActive={isChallengeCardOpen}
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
            onUpdateBoard={(u) => updateBoard(activeBoard.boardId, u)}
            onAwardPoints={(uid, delta, silentFx) =>
              handleAwardPoints(uid, delta, undefined, Boolean(silentFx))
            }
            onAdvanceTurn={() => {
              if (!room || participants.length <= 1) return;
              const curIdx = participants.findIndex((p) => p.uid === room.activeTurnUid);
              const next = participants[(curIdx + 1) % participants.length];
              if (next) {
                updateRoom({ activeTurnUid: next.uid });
              }
            }}
            onCelebrate={fireConfetti}
          />
        )}

        {activeBoard?.type === 'whiteboard' && (
          <WhiteboardBoard
            items={boardItems}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            isTeacher={isTeacher}
            canInteract={canInteract}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
          />
        )}
      </main>

      {/* REAL 3D TRANSLUCENT AMBER JEWEL DICE OVERLAY (Zero Idle GPU Cost) */}
      <AmberDice3DOverlay
        mode={room.diceMode}
        value={room.diceValue}
        label={room.diceLabel}
        rollCount={room.diceRollCount}
      />

      {/* FLOATING MINIMAL GOLDEN HOUR GLASSMORPHIC HUD */}
      <FloatingHud
        room={room}
        boards={boards}
        activeBoard={activeBoard}
        participants={participants}
        activeTurnUid={room.activeTurnUid}
        isTeacher={isTeacher}
        canRollDice={canRollDice}
        isRollingUI={isRollingUI}
        creatorOpen={creatorOpen}
        toolkitOpen={toolkitOpen}
        displayRemainingSec={displayRemainingSec}
        accent={accent}
        sprites={mascotSprites}
        onExitRoom={() => {
          setMode('lobby');
          setActiveRoomId(null);
          window.history.replaceState({}, '', window.location.pathname);
          if (CLOUD_BACKEND_ENABLED && user) refreshRooms(user.uid);
        }}
        showShareButton={CLOUD_BACKEND_ENABLED}
        onSelectBoard={(boardId) => {
          setLocalBoardId(boardId);
          if (isTeacher && room.syncFollowTeacher) {
            updateRoom({
              activeBoardId: boardId,
              activeChallengeId: '',
              challengeRevealed: false,
            });
          } else if (room.activeChallengeId) {
            updateRoom({
              activeChallengeId: '',
              challengeRevealed: false,
            });
          }
        }}
        onToggleCreator={() => {
          setToolkitOpen(false);
          setCreatorOpen((prev) => !prev);
        }}
        onToggleToolkit={() => {
          setCreatorOpen(false);
          setToolkitOpen((prev) => !prev);
        }}
        onOpenShare={() => {
          if (CLOUD_BACKEND_ENABLED) setShareOpen(true);
        }}
        onSelectTurn={(uid) => {
          setCameraZoneTarget(null);
          setCameraMode('follow');
          updateRoom({ activeTurnUid: uid });
        }}
        onRollDice={handleRollDice}
        onChangeDiceMode={(dm: DiceMode) => updateRoom({ diceMode: dm })}
        onTimerControl={handleTimerControl}
        onToggleAccent={() => setAccent((a) => (a === 'en-US' ? 'en-GB' : 'en-US'))}
        onToggleLock={() => updateRoom({ studentsLocked: !room.studentsLocked })}
        onToggleSync={() => updateRoom({ syncFollowTeacher: !room.syncFollowTeacher })}
        onResetCamera={() => {
          setCameraZoneTarget(null);
          setCameraMode('overview');
          setResetCameraSignal((n) => n + 1);
        }}
        cameraMode={cameraMode}
        focusedZoneId={cameraZoneTarget?.id || null}
        onToggleCameraMode={() => {
          if (cameraZoneTarget) {
            setCameraZoneTarget(null);
            setCameraMode('follow');
            return;
          }
          setCameraMode((prev) => {
            const next = prev === 'follow' ? 'overview' : 'follow';
            if (next === 'overview') {
              setResetCameraSignal((n) => n + 1);
            }
            return next;
          });
        }}
        onFocusZone={(zone: MapSceneZone) => {
          setCameraMode('follow');
          setCameraZoneTarget({ id: zone.id, x: zone.focusX, y: zone.focusY });
        }}
        onFocusParticipant={handleFocusParticipant}
        propSprites={propSprites}
        onSelectScenario={handleSelectScenario}
        onAddProp={handleAddProp}
        turnIntroBanner={turnIntroBanner}
        onDismissTurnIntro={() => setTurnIntroBanner('')}
        onResetDemo={mode === 'demo' ? handleResetDemo : undefined}
        onSwitchRoleplayTheme={
          activeBoard?.type === 'roleplay'
            ? (theme) =>
                updateBoard(activeBoard.boardId, {
                  theme,
                  hotspots: theme === 'airport' ? AIRPORT_HOTSPOTS : COFFEE_SHOP_HOTSPOTS,
                  subtitle:
                    theme === 'airport'
                      ? 'Airport Gate · Check-in, segurança e embarque'
                      : 'Coffee Shop · Cenário isométrico de diálogo',
                })
            : undefined
        }
      />

      {/* Subtle warm storybook toast below top HUD / JourneyMinimap */}
      {toast && !activeStickerFx && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#2B2118]/92 border border-[#F59E0B]/40 px-4 py-1.5 text-xs font-display font-bold text-[#FFFBF2] shadow-lg ${
            activeBoard?.type === 'trail' ? 'top-[132px] md:top-[76px]' : 'top-[68px]'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Exclusive Full-Screen Sticker Celebrations */}
      <StickerEffectsOverlay
        effect={activeStickerFx}
        onComplete={(id) => setActiveStickerFx((cur) => (cur?.id === id ? null : cur))}
      />

      {/* Floating Translucent Right Popovers (Zero Canvas Shift) */}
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
        onTriggerSticker={handleTriggerSticker}
        onSetTurn={(uid) => updateRoom({ activeTurnUid: uid })}
        onMoveParticipantTile={handleMoveTile}
        onUpdateMyAvatar={(color: string, style: AvatarStyle) => {
          const me = participants.find((p) => p.uid === currentUserId);
          if (me) updateParticipant(me.uid, { avatarColor: color, avatarStyle: style });
        }}
        onTimerControl={handleTimerControl}
        onDeckUpdate={(idx, revealed) =>
          updateRoom({ deckCardIndex: idx, deckCardRevealed: revealed })
        }
        onAddQuickNote={(text, color) => {
          handleAddItem({
            itemId: generateId('note'),
            kind: 'note',
            x: 160 + (quickNotes.length % 5) * 32,
            y: 120 + (quickNotes.length % 5) * 28,
            width: 225,
            height: 160,
            content: text.slice(0, 800),
            pathData: '',
            color,
            rotation: (Math.random() - 0.5) * 4,
            locked: false,
            authorId: currentUserId,
            authorName: currentUserName,
          });
          showToast('Post-it salvo neste board!');
        }}
      />

      {isTeacher && activeBoard && (
        <CreatorPanel
          open={creatorOpen}
          room={room}
          boards={boards}
          activeBoard={activeBoard}
          selectedTileIdx={editingTileIdx}
          onSelectTileIdx={setEditingTileIdx}
          onBalanceTilePositions={handleBalanceTilePositions}
          onResetTilePositions={handleResetTilePositions}
          onClose={() => setCreatorOpen(false)}
          onUpdateRoom={updateRoom}
          onUpdateBoard={updateBoard}
          onCreateBoard={handleAddBoard}
          onDeleteBoard={handleDeleteBoard}
        />
      )}

      {isChallengeCardOpen && (
        <ChallengePanel
          tile={activeChallengeTile}
          hotspot={activeChallengeHotspot}
          revealed={room.challengeRevealed}
          isTeacher={isTeacher}
          canInteract={canInteract}
          activeTurnPlayer={activeTurnPlayer}
          accent={accent}
          speechRate={0.95}
          sprites={mascotSprites}
          anchorSide={challengeAnchorSide}
          onClose={() => updateRoom({ activeChallengeId: '', challengeRevealed: false })}
          onToggleReveal={() => updateRoom({ challengeRevealed: !room.challengeRevealed })}
          onAwardPoints={handleAwardPoints}
          onTriggerSticker={handleTriggerSticker}
          onApplyTileMove={handleMoveTile}
          onFinishTurn={handleFinishChallengeTurn}
          onCelebrate={fireConfetti}
        />
      )}
      {/* Lightweight Match Onboarding & Starter Selection */}
      <StartMatchOnboarding
        open={onboardingOpen}
        roomTitle={room.title}
        participants={participants}
        currentUserId={currentUserId}
        initialTurnUid={room.activeTurnUid}
        sprites={mascotSprites}
        onSelectMyMascot={(color, style) => {
          const me = participants.find((p) => p.uid === currentUserId);
          if (me) updateParticipant(me.uid, { avatarColor: color, avatarStyle: style });
        }}
        onStartMatch={(starterUid) => {
          updateRoom({ activeTurnUid: starterUid });
          setOnboardingOpen(false);
          const starter = participants.find((p) => p.uid === starterUid);
          const starterName = starter ? starter.displayName.split(' ')[0] : 'o primeiro jogador';
          const bannerMsg = `Vez de ${starterName} começar! Clique em Rolar Dado ou aperte Espaço.`;
          setTurnIntroBanner(bannerMsg);
          window.setTimeout(() => {
            setTurnIntroBanner((cur) => (cur === bannerMsg ? '' : cur));
          }, 7000);
        }}
        onSkip={() => {
          setOnboardingOpen(false);
          const starter = participants.find((p) => p.uid === room.activeTurnUid);
          if (starter) {
            const msg = `Vez de ${starter.displayName.split(' ')[0]} começar!`;
            setTurnIntroBanner(msg);
            window.setTimeout(() => {
              setTurnIntroBanner((cur) => (cur === msg ? '' : cur));
            }, 5500);
          }
        }}
      />

      {/* Invite / Share Modal */}
      <ShareRoomModal
        open={shareOpen}
        room={room}
        isDemo={mode === 'demo'}
        onClose={() => setShareOpen(false)}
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
