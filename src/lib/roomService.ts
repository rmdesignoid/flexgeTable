import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  AVATAR_COLORS,
  AVATAR_STYLES,
  createDefaultBoards,
  createDefaultWhiteboardItems,
  generateRoomCode,
} from '../data/presets';
import type {
  AvatarStyle,
  BoardData,
  BoardItemData,
  CefrLevel,
  ParticipantData,
  RoomData,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function listTeacherRooms(uid: string): Promise<RoomData[]> {
  const roomsPath = 'rooms';
  try {
    const q = query(
      collection(db, roomsPath),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const list: RoomData[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as RoomData);
    });
    return list.sort((a, b) => {
      const ta = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const tb = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, roomsPath);
  }
}

export async function createClassroomRoom(
  user: User,
  title: string,
  level: CefrLevel,
  description = ''
): Promise<RoomData> {
  const code = generateRoomCode();
  const roomId = code;
  const ownerName = (user.displayName || user.email?.split('@')[0] || 'Professor').slice(0, 60);
  const boards = createDefaultBoards();
  const roomRef = doc(db, 'rooms', roomId);

  const roomPayload: RoomData = {
    roomId,
    code,
    title: title.trim().slice(0, 100) || 'Nova Aula de Inglês',
    description: description.trim().slice(0, 300),
    level,
    ownerId: user.uid,
    ownerName,
    activeBoardId: boards[0].boardId,
    syncFollowTeacher: true,
    studentsLocked: false,
    activeTurnUid: user.uid,
    turnOrder: [user.uid],
    diceMode: 'numbers',
    diceValue: 1,
    diceLabel: '1',
    diceRollCount: 0,
    diceRollerName: ownerName,
    timerDurationSec: 60,
    timerStartedAt: 0,
    timerRemainingSec: 60,
    timerRunning: false,
    activeChallengeId: '',
    activeChallengeBoardId: '',
    challengeRevealed: false,
    deckCardIndex: 0,
    deckCardRevealed: false,
  };

  try {
    await setDoc(roomRef, {
      ...roomPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const participantRef = doc(db, 'rooms', roomId, 'participants', user.uid);
    await setDoc(participantRef, {
      uid: user.uid,
      displayName: ownerName,
      role: 'teacher',
      avatarColor: AVATAR_COLORS[0].hex,
      avatarStyle: 'wizard' as AvatarStyle,
      score: 0,
      stickerCount: 0,
      lastSticker: '',
      trailTileIndex: 0,
      roleplaySpotIndex: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    for (const board of boards) {
      const bRef = doc(db, 'rooms', roomId, 'boards', board.boardId);
      batch.set(bRef, {
        ...board,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const wbItems = createDefaultWhiteboardItems(user.uid, ownerName);
    for (const item of wbItems) {
      const iRef = doc(db, 'rooms', roomId, 'boards', 'board-whiteboard', 'items', item.itemId);
      batch.set(iRef, {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return roomPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinClassroomRoom(
  roomCodeRaw: string,
  user: User,
  preferredName?: string
): Promise<RoomData | null> {
  const roomId = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!roomId) return null;
  const roomRef = doc(db, 'rooms', roomId);
  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return null;
    const room = snap.data() as RoomData;
    const participantRef = doc(db, 'rooms', roomId, 'participants', user.uid);
    const pSnap = await getDoc(participantRef);
    if (!pSnap.exists()) {
      const isTeacher = room.ownerId === user.uid;
      const colorIdx = Math.abs(hashString(user.uid)) % AVATAR_COLORS.length;
      const styleIdx = Math.abs(hashString(user.uid + 's')) % AVATAR_STYLES.length;
      const displayName = (
        preferredName?.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Aluno'
      ).slice(0, 60);

      await setDoc(participantRef, {
        uid: user.uid,
        displayName,
        role: isTeacher ? 'teacher' : 'student',
        avatarColor: AVATAR_COLORS[colorIdx].hex,
        avatarStyle: isTeacher ? 'wizard' : AVATAR_STYLES[styleIdx].id,
        score: 0,
        stickerCount: 0,
        lastSticker: '',
        trailTileIndex: 0,
        roleplaySpotIndex: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return room;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
  }
}

export async function deleteClassroomRoom(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}`);
  }
}

export async function patchRoom(
  roomId: string,
  updates: Partial<RoomData>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function patchParticipant(
  roomId: string,
  uid: string,
  updates: Partial<ParticipantData>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `rooms/${roomId}/participants/${uid}`
    );
  }
}

export async function createBoardInRoom(
  roomId: string,
  board: BoardData
): Promise<void> {
  try {
    await setDoc(doc(db, 'rooms', roomId, 'boards', board.boardId), {
      ...board,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `rooms/${roomId}/boards/${board.boardId}`
    );
  }
}

export async function patchBoard(
  roomId: string,
  boardId: string,
  updates: Partial<BoardData>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'boards', boardId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `rooms/${roomId}/boards/${boardId}`
    );
  }
}

export async function deleteBoardInRoom(
  roomId: string,
  boardId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'boards', boardId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `rooms/${roomId}/boards/${boardId}`
    );
  }
}

export async function upsertBoardItem(
  roomId: string,
  boardId: string,
  item: BoardItemData
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'rooms', roomId, 'boards', boardId, 'items', item.itemId),
      {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `rooms/${roomId}/boards/${boardId}/items/${item.itemId}`
    );
  }
}

export async function patchBoardItem(
  roomId: string,
  boardId: string,
  itemId: string,
  updates: Partial<BoardItemData>
): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'rooms', roomId, 'boards', boardId, 'items', itemId),
      {
        ...updates,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `rooms/${roomId}/boards/${boardId}/items/${itemId}`
    );
  }
}

export async function deleteBoardItem(
  roomId: string,
  boardId: string,
  itemId: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(db, 'rooms', roomId, 'boards', boardId, 'items', itemId)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `rooms/${roomId}/boards/${boardId}/items/${itemId}`
    );
  }
}

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}
