export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type UserRole = 'teacher' | 'student';
export type BoardType = 'trail' | 'roleplay' | 'cards' | 'whiteboard';
export type DiceMode = 'numbers' | 'colors' | 'challenges';
export type AvatarStyle = 'explorer' | 'wizard' | 'cat' | 'robot' | 'astronaut' | 'fox';
export type CardsMode = 'memory' | 'flashcards';
export type BoardItemKind = 'note' | 'sticker' | 'text' | 'image' | 'stroke';
export type MapScenarioId = 'coastal-village' | 'london-street' | 'woodland-camp';
export type PropTypeId =
  | 'uk-booth'
  | 'signpost'
  | 'coffee-cart'
  | 'treasure-chest'
  | 'suitcase'
  | 'campfire'
  | 'trophy'
  | 'market-stall'
  | 'tree-cluster';

export interface PlacedProp {
  id: string;
  propType: PropTypeId;
  /** Horizontal stage coordinate (0..100%) */
  x: number;
  /** Vertical stage coordinate (0..100%, also drives Y-sorting) */
  y: number;
  /** Uniform scale multiplier (0.7..1.4) */
  scale: number;
  /** Mirror horizontally */
  flipX: boolean;
  /** Optional quick English vocabulary note shown on hover/click */
  label?: string;
}

export type TrailTileType =
  | 'start'
  | 'speaking'
  | 'grammar'
  | 'pronunciation'
  | 'surprise'
  | 'advance'
  | 'back'
  | 'bonus'
  | 'finish';

export type ChallengeMode = 'mcq' | 'sentence' | 'written';

export interface TrailTile {
  id: string;
  index: number;
  type: TrailTileType;
  label: string;
  category: string;
  prompt: string;
  hint: string;
  answer: string;
  audioText: string;
  imageUrl?: string;
  points: number;
  moveDelta?: number;
  challengeMode?: ChallengeMode;
  options?: string[];
  correctOptionIndex?: number;
  explanation?: string;
  wordBank?: string[];
  expectedSentence?: string;
  hints?: string[];
  /** Optional teacher-customized stage position (0..100%) */
  x?: number;
  y?: number;
}

export interface RoleplayHotspot {
  id: string;
  title: string;
  x: number;
  z: number;
  roleA: string;
  roleB: string;
  prompt: string;
  expressions: string[];
  twist: string;
  audioText: string;
  challengeMode?: ChallengeMode;
  options?: string[];
  correctOptionIndex?: number;
  explanation?: string;
  wordBank?: string[];
  expectedSentence?: string;
  hints?: string[];
}

export interface CardEntry {
  id: string;
  pairId: string;
  front: string;
  back: string;
  example: string;
  hint: string;
  category: string;
  audioText: string;
  emoji: string;
  imageUrl?: string;
  side: 'prompt' | 'match';
}

export interface BoardData {
  boardId: string;
  order: number;
  title: string;
  subtitle: string;
  type: BoardType;
  theme: string;
  cardsMode: CardsMode;
  tiles: TrailTile[];
  hotspots: RoleplayHotspot[];
  cards: CardEntry[];
  matchedPairIds: string[];
  flippedCardIds: string[];
  activeCardIndex: number;
  flashcardFlipped: boolean;
  /** Active panoramic scenario map ID for trail boards */
  selectedMapId?: MapScenarioId;
  /** Teacher-placed 3D diorama decorative/vocabulary props */
  placedProps?: PlacedProp[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BoardItemData {
  itemId: string;
  kind: BoardItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  content: string;
  pathData: string;
  color: string;
  rotation: number;
  locked: boolean;
  authorId: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParticipantData {
  uid: string;
  displayName: string;
  role: UserRole;
  avatarColor: string;
  avatarStyle: AvatarStyle;
  score: number;
  stickerCount: number;
  lastSticker: string;
  trailTileIndex: number;
  roleplaySpotIndex: number;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomData {
  roomId: string;
  code: string;
  title: string;
  description: string;
  level: CefrLevel;
  ownerId: string;
  ownerName: string;
  activeBoardId: string;
  syncFollowTeacher: boolean;
  studentsLocked: boolean;
  activeTurnUid: string;
  turnOrder: string[];
  diceMode: DiceMode;
  diceValue: number;
  diceLabel: string;
  diceRollCount: number;
  diceRollerName: string;
  timerDurationSec: number;
  timerStartedAt: number;
  timerRemainingSec: number;
  timerRunning: boolean;
  activeChallengeId: string;
  activeChallengeBoardId: string;
  challengeRevealed: boolean;
  deckCardIndex: number;
  deckCardRevealed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeckCard {
  id: string;
  category: 'Conversation' | 'Roleplay Twist' | 'Grammar Boost' | 'Vocabulary Hint';
  title: string;
  prompt: string;
  tip: string;
  audioText: string;
}

export interface StickerPreset {
  id: string;
  emoji: string;
  label: string;
  color: string;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
}
