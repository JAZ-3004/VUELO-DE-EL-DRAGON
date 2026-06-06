export const GAME_CONFIG = {
  CANVAS_WIDTH: 800,
  CANVAS_HEIGHT: 600,
  FPS: 60,
  PLAYER_SPEED_MIN: 0,
  PLAYER_SPEED_MAX: 12,
  PLAYER_ACCEL: 0.2,
  PLAYER_DECEL: 0.1,
  PLAYER_TURN_SPEED: 3.5,
  ROAD_SEGMENT_HEIGHT: 20,
  ROAD_VISIBLE_SEGMENTS: 40, // CANVAS_HEIGHT / ROAD_SEGMENT_HEIGHT + buffer
  SPAWN_DISTANCE: 1000, // How far ahead to spawn things
  MIRROR_INTERVAL: 15000, // ms
  INITIAL_LIVES: 100,
  COLLISION_DAMAGE: 5,
  TOTAL_DISTANCE: 50000, // Total distance to reach the volcano
};

export type Point = { x: number; y: number };

export type Entity = {
  id: string;
  x: number;
  y: number; // World Y position
  width: number;
  height: number;
  type: 'mountain' | 'enemy' | 'coin' | 'sun_fragment' | 'immunity_powerup' | 'rainbow_ball' | 'tunnel' | 'speed_boost' | 'sludge' | 'boss';
  active: boolean;
  color: string;
  // For mountains with holes
  hasHole?: boolean;
  holeWidth?: number;
  hit?: boolean;
  lastShotTime?: number; // For enemies
  health?: number; // For boss
};

export type Projectile = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
  isEnemy?: boolean; // Added this to fix potential type issues
};

export type RoadSegment = {
  y: number; // World Y
  centerX: number;
  width: number;
};

export type GameState = {
  isPlaying: boolean;
  isGameOver: boolean;
  score: number;
  distance: number;
  speed: number;
  health: number;
  mirrorTimer: number;
  isMirrored: boolean;
  highScore: number;
  showIntro: boolean;
  isPaused?: boolean;
  isImmune?: boolean;
  immunityTimer?: number;
  playerScale?: number;
  scaleTimer?: number;
  message?: string;
  messageTimer?: number;
  bossSpawned?: boolean;
  bossDefeated?: boolean;
  isStunned?: boolean;
  stunTimer?: number;
};
