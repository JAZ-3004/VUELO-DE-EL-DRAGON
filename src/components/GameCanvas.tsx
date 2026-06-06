import React, { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG, GameState, RoadSegment, Entity, Projectile } from '../game/types';
import dragonSvg from '../../assets/dragon.svg';
import duende1Svg from '../../assets/duende 1.svg';
import duende2Svg from '../../assets/duende 2.svg';
import ojoSvg from '../../assets/ojo.svg';

// Utility for random range
const randomRange = (min: number, max: number) => Math.random() * (max - min) + min;

export const GameCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const dragonImageRef = useRef<HTMLImageElement | null>(null);
  const duende1ImageRef = useRef<HTMLImageElement | null>(null);
  const duende2ImageRef = useRef<HTMLImageElement | null>(null);
  const ojoImageRef = useRef<HTMLImageElement | null>(null);
  
  useEffect(() => {
    const img = new Image();
    img.src = dragonSvg;
    img.onload = () => {
      dragonImageRef.current = img;
    };

    const d1 = new Image();
    d1.src = duende1Svg;
    d1.onload = () => {
      duende1ImageRef.current = d1;
    };

    const d2 = new Image();
    d2.src = duende2Svg;
    d2.onload = () => {
      duende2ImageRef.current = d2;
    };

    const ojo = new Image();
    ojo.src = ojoSvg;
    ojo.onload = () => {
      ojoImageRef.current = ojo;
    };
  }, []);
  
  // Game State Refs (Mutable for performance)
  const gameState = useRef<GameState>({
    isPlaying: false,
    isGameOver: false,
    score: 0,
    distance: 0,
    speed: 0,
    health: GAME_CONFIG.INITIAL_LIVES,
    mirrorTimer: GAME_CONFIG.MIRROR_INTERVAL,
    isMirrored: false,
    highScore: 0,
    showIntro: true,
    isPaused: false,
  });

  const player = useRef({
    x: GAME_CONFIG.CANVAS_WIDTH / 2,
    vx: 0,
    tilt: 0,
    width: 60,
    height: 80,
    color: '#ff4e00', // Neon Lava Dragon
  });

  const road = useRef<RoadSegment[]>([]);
  const entities = useRef<Entity[]>([]);
  const projectiles = useRef<Projectile[]>([]);
  const keys = useRef<{ [key: string]: boolean }>({});

  // React State for UI Overlay
  const [uiState, setUiState] = useState<GameState>(gameState.current);
  const [activeKeys, setActiveKeys] = useState<{ [key: string]: boolean }>({});

  // Initialize Game
  const initGame = () => {
    gameState.current = {
      isPlaying: true,
      isGameOver: false,
      score: 0,
      distance: 0,
      speed: 0,
      health: GAME_CONFIG.INITIAL_LIVES,
      mirrorTimer: GAME_CONFIG.MIRROR_INTERVAL,
      isMirrored: false,
      highScore: gameState.current.highScore,
      showIntro: false,
      // ammo: 100, // Infinite effectively, or just unused
      isPaused: false,
      isImmune: false,
      immunityTimer: 0,
      playerScale: 1,
      scaleTimer: 0,
      message: '',
      messageTimer: 0,
      bossSpawned: false,
      bossDefeated: false,
    };

    player.current.x = GAME_CONFIG.CANVAS_WIDTH / 2;
    player.current.width = 60; // Reset width
    player.current.height = 80; // Reset height
    
    // Initial Road Generation
    road.current = [];
    let currentX = GAME_CONFIG.CANVAS_WIDTH / 2;
    let currentWidth = 400;
    
    for (let i = 0; i < GAME_CONFIG.ROAD_VISIBLE_SEGMENTS + 20; i++) {
      road.current.push({
        y: i * GAME_CONFIG.ROAD_SEGMENT_HEIGHT,
        centerX: currentX,
        width: currentWidth,
      });
    }

    entities.current = [];
    projectiles.current = [];
    
    // Force immediate UI update to reset progress bar and other stats
    setUiState({ ...gameState.current });
  };

  // Input Handling
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle Pause
      if (e.code === 'Enter') {
        gameState.current.isPaused = !gameState.current.isPaused;
        // Force re-render to show/hide pause menu
        setUiState({ ...gameState.current });
        return;
      }

      keys.current[e.code] = true;
      setActiveKeys(prev => ({ ...prev, [e.code]: true }));
      if (e.code === 'Space' && gameState.current.isPlaying && !gameState.current.isPaused) {
        spawnProjectile();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
      setActiveKeys(prev => ({ ...prev, [e.code]: false }));
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const spawnProjectile = () => {
    const state = gameState.current;
    
    // Infinite ammo requested implicitly by removing ammo pickup mechanic?
    // User said "sun fragments heal INSTEAD of being ammo".
    // So we'll just allow shooting without ammo cost for now.
    
    projectiles.current.push({
      id: Math.random().toString(),
      x: player.current.x,
      y: state.distance + 20, // Start slightly ahead of player
      vx: 0,
      vy: state.speed + 15, // Move faster than player
      active: true,
      isEnemy: false,
    });
  };

  const generateRoad = () => {
    const lastSegment = road.current[road.current.length - 1];
    const segmentHeight = GAME_CONFIG.ROAD_SEGMENT_HEIGHT;
    
    // Procedural generation parameters
    // We want curves.
    const noise = Math.sin(lastSegment.y * 0.002) * 10 + Math.cos(lastSegment.y * 0.01) * 5;
    
    let nextX = lastSegment.centerX + noise;
    
    // Clamp to screen bounds with padding
    const margin = 100;
    if (nextX < margin) nextX = margin;
    if (nextX > GAME_CONFIG.CANVAS_WIDTH - margin) nextX = GAME_CONFIG.CANVAS_WIDTH - margin;

    // Vary width
    const widthNoise = Math.sin(lastSegment.y * 0.005) * 20;
    let nextWidth = 350 + widthNoise;
    if (nextWidth < 250) nextWidth = 250; // Minimum width

    road.current.push({
      y: lastSegment.y + segmentHeight,
      centerX: nextX,
      width: nextWidth,
    });

    // Spawn Entities
    const state = gameState.current;
    if (!state.bossSpawned && lastSegment.y >= GAME_CONFIG.TOTAL_DISTANCE * 0.5) {
      state.bossSpawned = true;
      entities.current.push({
        id: 'boss',
        x: nextX,
        y: lastSegment.y + segmentHeight + 500, // Spawn a bit ahead
        width: 120,
        height: 120,
        type: 'boss',
        active: true,
        color: '#ff0000',
        hasHole: false,
        lastShotTime: 0,
        health: 100, // Boss health
      });
      state.message = "¡EL GUARDIÁN MAYOR APARECE!";
      state.messageTimer = 3000;
    } else if (Math.random() < 0.1) { // Increased spawn rate slightly
      const rand = Math.random();
      let type: Entity['type'] = 'mountain';
      
      if (state.bossSpawned && !state.bossDefeated) {
        // Only spawn powerups during boss fight
        if (rand < 0.2) type = 'sun_fragment';
        else if (rand < 0.3) type = 'immunity_powerup';
        else if (rand < 0.4) type = 'speed_boost';
        else return; // Don't spawn anything else
      } else {
        if (rand < 0.4) type = 'mountain';
        else if (rand < 0.6) type = 'enemy';
        else if (rand < 0.7) type = 'sun_fragment'; // Yellow Ball (Life)
        else if (rand < 0.75) type = 'immunity_powerup'; // Purple Ball (Immunity)
        else if (rand < 0.8) type = 'rainbow_ball'; // Rainbow Ball (Size)
        else if (rand < 0.82) type = 'tunnel'; // Tunnel (Teleport)
        else if (rand < 0.91) type = 'speed_boost'; // Speed Boost
        else type = 'sludge'; // Sludge (Slow)
      }

      let eX = 0;
      let eWidth = 0;
      let eHeight = 0;
      let hasHole = false;
      let isGate = false;
      let color = '#fff';

      if (type === 'mountain') {
        color = '#1a1a1a'; // Obsidian
        eHeight = 60;
        if (Math.random() < 0.4) {
           // Gate Mountain (Full Road Width)
           isGate = true;
           eX = nextX; // Center of road
           eWidth = nextWidth + 40; // Slightly wider than road to ensure no gaps
           hasHole = true;
        } else {
           // Side decoration
           const side = Math.random() < 0.5 ? -1 : 1;
           eX = nextX + (side * (nextWidth/2 + 60));
           eWidth = 60;
           hasHole = false;
        }
      } else if (type === 'enemy') {
        color = '#bc13fe'; // Neon Purple
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = randomRange(100, 160); // Random size
        eHeight = eWidth; // Keep it square
      } else if (type === 'sun_fragment') {
        color = '#ff4e00'; // Lava
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = 20;
        eHeight = 20;
      } else if (type === 'immunity_powerup') {
        color = '#bc13fe'; // Neon Purple
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = 20;
        eHeight = 20;
      } else if (type === 'rainbow_ball') {
        color = '#00f3ff'; // Neon Cyan
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = 20;
        eHeight = 20;
      } else if (type === 'tunnel') {
        color = '#00f3ff'; // Neon Cyan
        eX = nextX; // Center of road
        eWidth = 100; // Wide enough to enter
        eHeight = 80;
      } else if (type === 'speed_boost') {
        color = '#ff4e00'; // Lava
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = 40;
        eHeight = 20;
      } else if (type === 'sludge') {
        color = '#ff4e00'; // Lava
        eX = nextX + randomRange(-nextWidth/2 + 20, nextWidth/2 - 20);
        eWidth = 50;
        eHeight = 20;
      }

      entities.current.push({
        id: Math.random().toString(),
        x: eX,
        y: lastSegment.y + segmentHeight,
        width: eWidth,
        height: eHeight,
        type,
        active: true,
        color,
        hasHole: hasHole,
        lastShotTime: 0, 
      });
    }
  };

  const update = (deltaTime: number) => {
    if (!gameState.current.isPlaying || gameState.current.isGameOver || gameState.current.isPaused) return;

    const state = gameState.current;
    const now = performance.now();

    // 1. Update Timer & Mirror
    state.mirrorTimer -= deltaTime;
    if (state.mirrorTimer <= 0) {
      state.isMirrored = !state.isMirrored;
      state.mirrorTimer = GAME_CONFIG.MIRROR_INTERVAL;
    }

    // Update Immunity Timer
    if (state.isImmune && state.immunityTimer) {
      state.immunityTimer -= deltaTime;
      if (state.immunityTimer <= 0) {
        state.isImmune = false;
        state.immunityTimer = 0;
      }
    }

    // Update Stun Timer
    if (state.isStunned && state.stunTimer) {
      state.stunTimer -= deltaTime;
      if (state.stunTimer <= 0) {
        state.isStunned = false;
        state.stunTimer = 0;
      }
    }

    // Update Scale Timer
    if (state.scaleTimer && state.scaleTimer > 0) {
      state.scaleTimer -= deltaTime;
      if (state.scaleTimer <= 0) {
        state.playerScale = 1;
        state.scaleTimer = 0;
        player.current.width = 30;
        player.current.height = 40;
      }
    }

    // Update Message Timer
    if (state.messageTimer && state.messageTimer > 0) {
      state.messageTimer -= deltaTime;
      if (state.messageTimer <= 0) {
        state.message = '';
        state.messageTimer = 0;
      }
    }

    // 2. Update Speed
    // Calculate progress (0 to 1)
    const progress = Math.min(1, state.distance / GAME_CONFIG.TOTAL_DISTANCE);
    
    // Base speed increases from 3 (start) to 8 (end)
    const baseSpeed = 3 + (5 * progress);

    if (keys.current['KeyW'] && !state.isStunned) {
      state.speed += GAME_CONFIG.PLAYER_ACCEL;
    } else if (keys.current['KeyS'] && !state.isStunned) {
      state.speed -= GAME_CONFIG.PLAYER_DECEL * 2;
      // Prevent braking below base speed manually
      if (state.speed < baseSpeed) state.speed = baseSpeed;
    } else {
      // Natural adjustment towards baseSpeed
      if (state.speed > baseSpeed) {
        state.speed -= GAME_CONFIG.PLAYER_DECEL;
      } else if (state.speed < baseSpeed && !state.isStunned) {
        state.speed += GAME_CONFIG.PLAYER_DECEL;
      }
    }
    
    // Clamp speed
    // Only clamp max speed here. Min speed is handled above for inputs.
    // We allow speed to be negative (from collisions) and recover naturally.
    state.speed = Math.min(state.speed, GAME_CONFIG.PLAYER_SPEED_MAX);

    // 3. Move Player (Lateral)
    const turnAccel = 0.3;
    const maxTurnSpeed = GAME_CONFIG.PLAYER_TURN_SPEED;
    const friction = 0.92;

    if (keys.current['KeyA'] && !state.isStunned) {
      player.current.vx -= turnAccel;
    } else if (keys.current['KeyD'] && !state.isStunned) {
      player.current.vx += turnAccel;
    } else {
      player.current.vx *= friction;
    }

    // Clamp velocity
    if (player.current.vx > maxTurnSpeed) player.current.vx = maxTurnSpeed;
    if (player.current.vx < -maxTurnSpeed) player.current.vx = -maxTurnSpeed;

    player.current.x += player.current.vx;

    // Clamp Position (Keep on screen)
    if (player.current.x < 20) {
        player.current.x = 20;
        player.current.vx = 0;
    }
    if (player.current.x > GAME_CONFIG.CANVAS_WIDTH - 20) {
        player.current.x = GAME_CONFIG.CANVAS_WIDTH - 20;
        player.current.vx = 0;
    }

    // Update Tilt (banking)
    const targetTilt = (player.current.vx / maxTurnSpeed) * (Math.PI / 12); // Max 15 degrees
    player.current.tilt += (targetTilt - player.current.tilt) * 0.1;

    // 4. Move World (Distance)
    state.distance += state.speed * (deltaTime / 16);

    // 5. Manage Road
    const viewTopY = state.distance + GAME_CONFIG.CANVAS_HEIGHT;
    while (road.current[road.current.length - 1].y < viewTopY + GAME_CONFIG.SPAWN_DISTANCE) {
      generateRoad();
    }
    const viewBottomY = state.distance - GAME_CONFIG.CANVAS_HEIGHT;
    if (road.current[0].y < viewBottomY - 1000) {
      road.current.shift();
    }

    // 6. Check Collisions & Enemy Logic
    const playerWorldY = state.distance;
    
    // Road Bounds Check
    const currentSegment = road.current.find(s => s.y >= playerWorldY);
    if (currentSegment) {
      const halfWidth = currentSegment.width / 2;
      const leftEdge = currentSegment.centerX - halfWidth;
      const rightEdge = currentSegment.centerX + halfWidth;
      
      if (player.current.x < leftEdge || player.current.x > rightEdge) {
        state.health = 0;
        state.isGameOver = true;
      }
    }

    // Entity Logic
    entities.current.forEach(e => {
      if (!e.active) return;
      
      // Enemy Shooting Logic
      if (e.type === 'enemy' || e.type === 'boss') {
        // Boss movement
        if (e.type === 'boss') {
          // Keep boss ahead of player
          e.y = playerWorldY + 400; // Always 400 units ahead
          
          // Move side to side relative to the road
          const bossSegment = road.current.find(s => s.y >= e.y) || road.current[road.current.length - 1];
          e.x = bossSegment.centerX + Math.sin(now / 500) * (bossSegment.width / 2 - 60);
          
          // Keep within bounds
          if (e.x < 100) e.x = 100;
          if (e.x > GAME_CONFIG.CANVAS_WIDTH - 100) e.x = GAME_CONFIG.CANVAS_WIDTH - 100;
        }

        // Only shoot if visible and in front
        if (e.y > playerWorldY && e.y < playerWorldY + GAME_CONFIG.CANVAS_HEIGHT) {
           const shootInterval = e.type === 'boss' ? 1000 : 2000;
           if (!e.lastShotTime || now - e.lastShotTime > shootInterval) {
             // Shoot at player
             // Calculate vector to player
             const dx = player.current.x - e.x;
             const dy = playerWorldY - e.y; // Should be negative (player is behind)
             const dist = Math.sqrt(dx*dx + dy*dy);
             
             if (dist > 0) {
               const speed = e.type === 'boss' ? 10 : 8;
               projectiles.current.push({
                 id: Math.random().toString(),
                 x: e.x,
                 y: e.y,
                 vx: (dx / dist) * speed,
                 vy: (dy / dist) * speed + state.speed, // Add player speed to make it relative? No, world coords.
                 // If projectile moves down (negative vy), and player moves up (positive speed), they collide faster.
                 // Just normal velocity vector is fine.
                 active: true,
                 isEnemy: true,
               });
               
               // Boss shoots multiple projectiles
               if (e.type === 'boss') {
                 projectiles.current.push({
                   id: Math.random().toString(),
                   x: e.x - 40,
                   y: e.y,
                   vx: (dx / dist) * speed - 2,
                   vy: (dy / dist) * speed + state.speed,
                   active: true,
                   isEnemy: true,
                 });
                 projectiles.current.push({
                   id: Math.random().toString(),
                   x: e.x + 40,
                   y: e.y,
                   vx: (dx / dist) * speed + 2,
                   vy: (dy / dist) * speed + state.speed,
                   active: true,
                   isEnemy: true,
                 });
               }

               e.lastShotTime = now + Math.random() * (e.type === 'boss' ? 500 : 1000); // Randomize next shot
             }
           }
        }
      }

      // Collision with Player
      let hitBoxScaleX = 1;
      let hitBoxScaleY = 1;
      if (e.type === 'enemy') {
        hitBoxScaleX = 0.5; // Reduce hitbox width by 50%
        hitBoxScaleY = 0.5; // Reduce hitbox height by 50%
      }
      
      if (Math.abs(e.y - playerWorldY) < (e.height * hitBoxScaleY / 2 + player.current.height / 2)) {
        if (Math.abs(e.x - player.current.x) < (e.width * hitBoxScaleX / 2 + player.current.width / 2)) {
          if (e.type === 'mountain') {
            if (e.hasHole) {
               // Gate Mountain with Hole
               // Hole is at e.x (center of mountain/road)
               // Safe zone +/- 35px
               if (Math.abs(e.x - player.current.x) > 35) { 
                 // Hit the wall part of the gate
                 if (state.speed > 0) {
                   state.health -= 5; // Impact damage
                   state.speed = -4; // Bounce back
                   // Do not mark as hit, so it remains solid
                 }
               }
            } else {
               // Solid Mountain (Side decoration or obstacle)
               // Always solid
               if (state.speed > 0) {
                 state.health -= 5;
                 state.speed = -4; // Bounce back
               }
            }
          } else if (e.type === 'enemy') {
             if (!state.isImmune) {
               state.health -= 10;
               state.isImmune = true;
               state.immunityTimer = 1000; // 1 second of immunity after hit
             }
             // Do not make the enemy disappear
             // e.active = false;
          } else if (e.type === 'boss') {
             if (state.speed > 0) {
               state.health -= 20;
               state.speed = -6; // Bounce back hard
             }
          } else if (e.type === 'sun_fragment') {
             state.health = Math.min(state.health + 20, 100); // Heal 20 HP, max 100
             state.score += 50;
             e.active = false;
           } else if (e.type === 'immunity_powerup') {
             state.isImmune = true;
             state.immunityTimer = 5000; // 5 seconds of immunity
             state.score += 100;
             e.active = false;
           } else if (e.type === 'rainbow_ball') {
             // Randomly grow or shrink
             const newScale = Math.random() < 0.5 ? 2.0 : 0.5;
             state.playerScale = newScale;
             state.scaleTimer = 10000; // 10 seconds
             
             player.current.width = 30 * newScale;
             player.current.height = 40 * newScale;
             
             state.score += 100;
             e.active = false;
           } else if (e.type === 'tunnel') {
             // Teleport
             const isForward = Math.random() < 0.5;
             const jump = isForward ? 5000 : -2000;
             state.distance += jump;
             if (state.distance < 0) state.distance = 0;
             
             // Set Message
             state.message = isForward ? "¡SALTO ESPACIAL! +5000m" : "¡RETROCESO TEMPORAL! -2000m";
             state.messageTimer = 2000;

             // Reset road to handle the jump
             road.current = [];
             entities.current = []; // Clear entities to avoid clutter/bugs
             projectiles.current = [];
             
             // Re-init road generation from new distance
             let currentX = GAME_CONFIG.CANVAS_WIDTH / 2;
             let currentWidth = 400;
             
             // We need to rebuild the road starting from state.distance
             for (let i = 0; i < GAME_CONFIG.ROAD_VISIBLE_SEGMENTS + 20; i++) {
                 road.current.push({
                   y: state.distance + i * GAME_CONFIG.ROAD_SEGMENT_HEIGHT, // Start at new distance
                   centerX: currentX,
                   width: currentWidth,
                 });
             }
             
             // Move player to center to be safe
             player.current.x = currentX;
             
             // Visual feedback (maybe flash screen later)
             e.active = false;
           } else if (e.type === 'speed_boost') {
             state.speed += 8; // Big boost
             if (state.speed > GAME_CONFIG.PLAYER_SPEED_MAX * 1.5) state.speed = GAME_CONFIG.PLAYER_SPEED_MAX * 1.5;
             state.message = "¡VELOCIDAD!";
             state.messageTimer = 1000;
             e.active = false;
           } else if (e.type === 'sludge') {
             state.speed = 2; // Slow down significantly
             state.message = "¡LODO PEGAJOSO!";
             state.messageTimer = 1000;
             e.active = false;
           }
        }
      }
    });

    // Update Projectiles
    projectiles.current.forEach(p => {
      if (!p.active) return;
      
      p.x += p.vx;
      p.y += p.vy;
      
      if (p.isEnemy) {
        // Check collision with player
        // Player is at playerWorldY
        if (Math.abs(p.y - playerWorldY) < 20 && Math.abs(p.x - player.current.x) < 20) {
          if (!state.isImmune) {
            state.health -= 5;
          }
          p.active = false;
        }
        
        // Cleanup if too far behind
        if (p.y < playerWorldY - 500) p.active = false;
        
      } else {
        // Player projectile
        // Check collisions with enemies
        entities.current.forEach(e => {
          if (!e.active) return;
          if (e.type === 'enemy') {
            if (Math.abs(e.y - p.y) < 30 && Math.abs(e.x - p.x) < 30) {
              e.active = false;
              p.active = false;
              state.score += 100;
            }
          } else if (e.type === 'boss') {
            if (Math.abs(e.y - p.y) < e.height/2 + 10 && Math.abs(e.x - p.x) < e.width/2 + 10) {
              p.active = false;
              if (e.health !== undefined) {
                e.health -= 10;
                if (e.health <= 0) {
                  e.active = false;
                  state.bossDefeated = true;
                  state.score += 5000;
                  state.message = "¡GUARDIÁN MAYOR DERROTADO!";
                  state.messageTimer = 3000;
                }
              }
            }
          }
        });
        
        // Cleanup distance
        if (p.y > state.distance + 1000) p.active = false;
      }
    });

    // Cleanup entities
    entities.current = entities.current.filter(e => e.active && e.y > viewBottomY);
    projectiles.current = projectiles.current.filter(p => p.active);

    if (state.health <= 0) {
      state.isGameOver = true;
      if (state.score > state.highScore) state.highScore = state.score;
    }

    state.score += Math.floor(state.speed);
    setUiState({ ...state });
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const { width, height } = ctx.canvas;
    const state = gameState.current;
    
    const playerScreenY = height * 0.8;
    const worldToScreen = (wy: number) => playerScreenY - (wy - state.distance);

    // Dynamic Color Shifting based on distance
    const baseHue = (state.distance * 0.02) % 360;
    const primaryColor = `hsl(${baseHue}, 100%, 50%)`;
    const secondaryColor = `hsl(${(baseHue + 40) % 360}, 100%, 40%)`;
    const darkColor = `hsl(${baseHue}, 100%, 5%)`;

    // Clear with a dynamic volcanic gradient
    const bgGradient = ctx.createLinearGradient(0, 0, 0, height);
    bgGradient.addColorStop(0, '#050505'); // Almost black
    bgGradient.addColorStop(0.7, darkColor); // Dark shifting tone
    bgGradient.addColorStop(1, secondaryColor); // Shifting magma glow
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // Add some ambient shifting particles/glow in the background
    ctx.save();
    ctx.globalAlpha = 0.15;
    for (let i = 0; i < 6; i++) {
      const x = (Math.sin(performance.now() * 0.00008 * (i + 1)) * 0.5 + 0.5) * width;
      const y = (Math.cos(performance.now() * 0.00015 * (i + 1)) * 0.5 + 0.5) * height;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 300);
      grad.addColorStop(0, primaryColor);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    // Draw Complex Neon Patterns in the background
    ctx.save();
    ctx.strokeStyle = primaryColor;
    ctx.shadowBlur = 15;
    ctx.shadowColor = primaryColor;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.25;

    // Draw Hexagonal Grid & Tech Patterns
    const hexSize = 100;
    const startY = Math.floor(state.distance / hexSize) * hexSize - hexSize * 4;
    const endY = startY + height + hexSize * 8;

    for (let py = startY; py < endY; py += hexSize) {
      const sy = worldToScreen(py);
      if (sy < -200 || sy > height + 200) continue;

      const drawHex = (hx: number, hy: number) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3;
          const x = hx + (hexSize / 2) * Math.cos(angle);
          const y = hy + (hexSize / 2) * Math.sin(angle);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      };

      const drawCircuit = (cx: number, cy: number, side: number) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 40 * side, cy - 40);
        ctx.lineTo(cx + 80 * side, cy - 40);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 85 * side, cy - 40, 5, 0, Math.PI * 2);
        ctx.stroke();
      };

      const drawCrystal = (cx: number, cy: number) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 30);
        ctx.lineTo(cx + 15, cy - 10);
        ctx.lineTo(cx + 10, cy + 20);
        ctx.lineTo(cx - 10, cy + 20);
        ctx.lineTo(cx - 15, cy - 10);
        ctx.closePath();
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(cx, cy - 30);
        ctx.lineTo(cx, cy + 20);
        ctx.stroke();
      };

      // Left side patterns
      if (py % (hexSize * 4) === 0) {
        drawCrystal(width * 0.08, sy - 20);
      } else if (py % (hexSize * 2) === 0) {
        drawHex(width * 0.1, sy);
        drawCircuit(width * 0.15, sy + 50, 1);
      } else {
        // Draw some "lava rivers"
        ctx.beginPath();
        ctx.moveTo(width * 0.05, sy);
        ctx.bezierCurveTo(width * 0.15, sy + 50, width * 0.05, sy + 100, width * 0.1, sy + 150);
        ctx.stroke();
      }
      
      // Right side patterns
      if (py % (hexSize * 5) === 0) {
        drawCrystal(width * 0.92, sy + 30);
      } else if (py % (hexSize * 3) === 0) {
        drawHex(width * 0.9, sy);
        drawCircuit(width * 0.85, sy - 30, -1);
      } else {
        ctx.beginPath();
        ctx.moveTo(width * 0.95, sy);
        ctx.bezierCurveTo(width * 0.85, sy + 60, width * 0.95, sy + 120, width * 0.9, sy + 180);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();

    // Mirror Effect
    if (state.isMirrored) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(Math.PI);
      ctx.translate(-width / 2, -height / 2);
    }

    // Camera Transform
    
    // Zoom Effect (center on player to keep them on screen)
    const zoom = 1.25;
    ctx.translate(player.current.x, playerScreenY);
    ctx.scale(zoom, zoom);
    ctx.translate(-player.current.x, -playerScreenY);

    // Draw Road
    // We draw polygons connecting segments
    for (let i = 0; i < road.current.length - 1; i++) {
      const s1 = road.current[i];
      const s2 = road.current[i+1];
      
      const sy1 = worldToScreen(s1.y);
      const sy2 = worldToScreen(s2.y);
      
      // Optimization: Don't draw if off screen
      if (sy1 < -100 || sy2 > height + 100) continue;

      // Draw Grass/Offroad (The void) - already filled background
      
      // Draw Road (Obsidian path)
      ctx.fillStyle = '#0a0a0a'; // Obsidian black
      ctx.beginPath();
      ctx.moveTo(s1.centerX - s1.width/2, sy1);
      ctx.lineTo(s1.centerX + s1.width/2, sy1);
      ctx.lineTo(s2.centerX + s2.width/2, sy2);
      ctx.lineTo(s2.centerX - s2.width/2, sy2);
      ctx.fill();
      
      // Road Borders (Neon Lava Energy)
      ctx.strokeStyle = primaryColor; // Shifting Neon
      ctx.lineWidth = 4;
      ctx.shadowBlur = 20;
      ctx.shadowColor = primaryColor;
      ctx.beginPath();
      ctx.moveTo(s1.centerX - s1.width/2, sy1);
      ctx.lineTo(s2.centerX - s2.width/2, sy2);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(s1.centerX + s1.width/2, sy1);
      ctx.lineTo(s2.centerX + s2.width/2, sy2);
      ctx.stroke();
      ctx.shadowBlur = 0; // Reset
    }

    // Draw Entities
    entities.current.forEach(e => {
      const sy = worldToScreen(e.y);
      if (sy < -50 || sy > height + 50) return;

      ctx.save();
      ctx.translate(e.x, sy);
      
      if (e.type === 'mountain') {
        // If it's a wide gate mountain
        if (e.width > 100) {
           // Draw large blocking obsidian rock
           ctx.fillStyle = '#1a1a1a';
           ctx.shadowBlur = 15;
           ctx.shadowColor = primaryColor;
           ctx.fillRect(-e.width/2, -e.height/2, e.width, e.height);
           
           // Neon veins
           ctx.strokeStyle = primaryColor;
           ctx.lineWidth = 2;
           ctx.beginPath();
           ctx.moveTo(-e.width/2, 0);
           ctx.lineTo(e.width/2, 0);
           ctx.stroke();
           
           // Draw Hole
           if (e.hasHole) {
             ctx.fillStyle = '#0a0a0a'; // Match obsidian road
             // Wider hole: 80px width (-40 to 40)
             ctx.fillRect(-40, -e.height/2, 80, e.height);
             
             // Add "Gate" details
             ctx.fillStyle = primaryColor;
             ctx.fillRect(-45, -e.height/2, 5, e.height);
             ctx.fillRect(40, -e.height/2, 5, e.height);
           }
        } else {
          // Volcanic Spire
          ctx.fillStyle = '#1a1a1a';
          ctx.shadowBlur = 15;
          ctx.shadowColor = primaryColor; // Shifting glow
          ctx.beginPath();
          ctx.moveTo(0, -e.height/2);
          ctx.lineTo(e.width/2, e.height/2);
          ctx.lineTo(-e.width/2, e.height/2);
          ctx.fill();
          
          // Lava vein
          ctx.strokeStyle = primaryColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -e.height/2);
          ctx.lineTo(0, e.height/2);
          ctx.stroke();
          
          ctx.shadowBlur = 0;
          
          if (e.hasHole) {
            ctx.fillStyle = primaryColor; // Shifting core
            ctx.beginPath();
            ctx.arc(0, e.height/4, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (e.type === 'sun_fragment') {
        // Lava Core (Glowing Orb)
        ctx.fillStyle = primaryColor;
        ctx.shadowBlur = 20;
        ctx.shadowColor = primaryColor;
        ctx.beginPath();
        ctx.arc(0, 0, e.width/2, 0, Math.PI * 2);
        ctx.fill();
        
        // Inner white glow
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, e.width/4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (e.type === 'immunity_powerup') {
        // Immunity Powerup (Purple Orb)
        ctx.fillStyle = e.color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#9932CC';
        ctx.beginPath();
        ctx.arc(0, 0, e.width/2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        // Inner detail
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, e.width/4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'rainbow_ball') {
        // Rainbow Ball
        const time = performance.now() * 0.005;
        const r = Math.sin(time) * 127 + 128;
        const g = Math.sin(time + 2) * 127 + 128;
        const b = Math.sin(time + 4) * 127 + 128;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        
        ctx.shadowBlur = 15;
        ctx.shadowColor = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.arc(0, 0, e.width/2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (e.type === 'tunnel') {
        // Tunnel (Spiral Portal)
        const time = performance.now() * 0.005; // Rotation speed
        
        // Outer Glow
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#00ff00'; // Green portal glow
        
        // Draw Outer Circle
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.width/2, 0, Math.PI * 2);
        ctx.stroke();

        // Draw Spiral
        ctx.beginPath();
        const maxRadius = e.width / 2;
        // Archimedean spiral
        // r = a + b * theta
        // We want to fill the circle
        const loops = 5;
        const step = 0.1;
        const maxAngle = loops * 2 * Math.PI;
        
        for (let angle = 0; angle < maxAngle; angle += step) {
            // Add time to angle to rotate
            const currentAngle = angle - time * 2; 
            const radius = (angle / maxAngle) * maxRadius;
            
            const x = Math.cos(currentAngle) * radius;
            const y = Math.sin(currentAngle) * radius;
            
            if (angle === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
        
        ctx.shadowBlur = 0;
      } else if (e.type === 'speed_boost') {
        // Speed Boost (Chevrons)
        ctx.fillStyle = '#00ff00';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00ff00';
        
        // Draw 3 chevrons
        for(let i=0; i<3; i++) {
            const yOffset = (i * 15) - 15;
            ctx.beginPath();
            ctx.moveTo(0, -10 + yOffset);
            ctx.lineTo(15, 5 + yOffset);
            ctx.lineTo(0, 0 + yOffset);
            ctx.lineTo(-15, 5 + yOffset);
            ctx.closePath();
            ctx.fill();
        }
        ctx.shadowBlur = 0;
      } else if (e.type === 'sludge') {
        // Molten Lava (Puddle)
        ctx.fillStyle = primaryColor; // Shifting lava
        ctx.shadowBlur = 15;
        ctx.shadowColor = primaryColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, e.width/2, e.height/2, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // Bubbles
        ctx.fillStyle = secondaryColor;
        ctx.beginPath();
        ctx.arc(-10, -5, 5, 0, Math.PI * 2);
        ctx.arc(10, 5, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (e.type === 'boss') {
        // Boss (Large menacing shape)
        if (ojoImageRef.current) {
          const imgWidth = e.width * 1.5; // Make it a bit larger than hitbox
          const imgHeight = e.height * 1.5;
          ctx.drawImage(ojoImageRef.current, -imgWidth / 2, -imgHeight / 2, imgWidth, imgHeight);
        } else {
          ctx.fillStyle = e.color;
          ctx.shadowBlur = 20;
          ctx.shadowColor = '#ff0000';
          
          // Body
          ctx.beginPath();
          ctx.moveTo(0, -e.height/2);
          ctx.lineTo(e.width/2, -e.height/4);
          ctx.lineTo(e.width/2, e.height/4);
          ctx.lineTo(0, e.height/2);
          ctx.lineTo(-e.width/2, e.height/4);
          ctx.lineTo(-e.width/2, -e.height/4);
          ctx.closePath();
          ctx.fill();
          
          // Eyes
          ctx.fillStyle = '#ffff00';
          ctx.beginPath();
          ctx.arc(-e.width/4, -e.height/8, 10, 0, Math.PI * 2);
          ctx.arc(e.width/4, -e.height/8, 10, 0, Math.PI * 2);
          ctx.fill();
        }
        
        // Health bar
        if (e.health !== undefined) {
          ctx.fillStyle = '#333';
          ctx.fillRect(-e.width/2, -e.height/2 - 20, e.width, 10);
          ctx.fillStyle = '#ff0000';
          ctx.fillRect(-e.width/2, -e.height/2 - 20, e.width * (e.health / 100), 10);
        }
        
        ctx.shadowBlur = 0;
      } else {
        // Enemy (Duende)
        const isDuende1 = Math.floor(e.id ? parseFloat(e.id) * 100 : e.x) % 2 === 0;
        const img = isDuende1 ? duende1ImageRef.current : duende2ImageRef.current;
        
        if (img) {
          const imgWidth = e.width; // Use randomized width
          const imgHeight = e.height; // Use randomized height
          ctx.drawImage(img, -imgWidth / 2, -imgHeight / 2, imgWidth, imgHeight);
        } else {
          // Fallback (Diamond)
          ctx.fillStyle = e.color;
          ctx.beginPath();
          ctx.moveTo(0, -e.height/2);
          ctx.lineTo(e.width/2, 0);
          ctx.lineTo(0, e.height/2);
          ctx.lineTo(-e.width/2, 0);
          ctx.fill();
        }
      }
      ctx.restore();
    });

    // Draw Projectiles
    projectiles.current.forEach(p => {
      const sy = worldToScreen(p.y);
      ctx.beginPath();
      if (p.isEnemy) {
        ctx.fillStyle = '#bc13fe'; // Neon Purple Crystal Ball
        ctx.arc(p.x, sy, 6, 0, Math.PI * 2);
        // Glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#bc13fe';
      } else {
        ctx.fillStyle = primaryColor; // Shifting Fireball
        ctx.arc(p.x, sy, 5, 0, Math.PI * 2);
        ctx.shadowBlur = 15;
        ctx.shadowColor = primaryColor;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // Draw Player
    const bobOffset = Math.sin(performance.now() * 0.005) * 5;

    ctx.save();
    ctx.translate(player.current.x, playerScreenY + bobOffset);
    ctx.rotate(player.current.tilt);
    
    // Apply Scale
    const scale = state.playerScale || 1;
    ctx.scale(scale, scale);
    
    // Dragon Shape (Simple Geometric)
    ctx.fillStyle = player.current.color;
    
    // Stun Effect (shake)
    if (state.isStunned) {
      const shakeX = (Math.random() - 0.5) * 2; // Very subtle shake
      const shakeY = (Math.random() - 0.5) * 2; // Very subtle shake
      ctx.translate(shakeX, shakeY);
    }
    
    // Immunity Shield
    if (state.isImmune) {
      ctx.save();
      ctx.strokeStyle = '#9932CC';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.6 + Math.sin(performance.now() * 0.01) * 0.2; // Pulse
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#9932CC';
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (dragonImageRef.current) {
      // Draw the SVG image
      // Assuming the player width is 30 and height is 40, we can scale the image
      // Let's draw it slightly larger to fit the hitbox
      const imgWidth = 100; // Increased from 60
      const imgHeight = 100; // Increased from 60
      ctx.drawImage(dragonImageRef.current, -imgWidth / 2, -imgHeight / 2, imgWidth, imgHeight);
    } else {
      // Body (Triangle)
      ctx.beginPath();
      ctx.moveTo(0, -20); // Nose
      ctx.lineTo(15, 20);
      ctx.lineTo(0, 15); // Tail notch
      ctx.lineTo(-15, 20);
      ctx.fill();
      
      // Wings
      ctx.fillStyle = '#cc3333';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(35, 10);
      ctx.lineTo(10, 15);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-35, 10);
      ctx.lineTo(-10, 15);
      ctx.fill();
    }
    
    // Flame effect if speeding
    if (state.speed > 8) {
       ctx.fillStyle = '#ffaa00';
       ctx.globalAlpha = 0.6;
       ctx.beginPath();
       ctx.moveTo(0, 15);
       ctx.lineTo(5, 30 + Math.random()*10);
       ctx.lineTo(-5, 30 + Math.random()*10);
       ctx.fill();
       ctx.globalAlpha = 1.0;
    }

    ctx.restore();

    ctx.restore(); // End Mirror Transform
  };

  const loop = (time: number) => {
    const deltaTime = time - (requestRef.current || time);
    // Cap delta time to prevent huge jumps
    const dt = Math.min(deltaTime, 50);
    
    update(dt);
    
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) draw(ctx);
    }

    requestRef.current = time;
    requestAnimationFrame(loop);
  };

  useEffect(() => {
    requestAnimationFrame(loop);
    return () => cancelAnimationFrame(requestRef.current);
  }, []);

  const uiHue = (uiState.distance * 0.02) % 360;
  const uiPrimary = `hsl(${uiHue}, 100%, 50%)`;
  const uiSecondary = `hsl(${(uiHue + 40) % 360}, 100%, 40%)`;

  return (
    <div className="min-h-screen w-full bg-[#0a0502] text-white flex flex-col items-center justify-between p-4 md:p-6 overflow-y-auto font-ui relative">
      {/* Ambient background glow */}
      <div 
        className="absolute inset-0 pointer-events-none transition-colors duration-500"
        style={{ background: `radial-gradient(circle at 50% 50%, hsla(${uiHue}, 100%, 50%, 0.15), transparent 75%)` }}
      />

      {/* Header */}
      <header className="relative z-10 text-center mb-6 max-w-xl w-full">
        <h1 
          className="text-4xl md:text-5xl font-fantasy text-transparent bg-clip-text drop-shadow-[0_0_15px_rgba(255,140,0,0.3)] tracking-wider uppercase select-none transition-all duration-500 font-black"
          style={{ backgroundImage: `linear-gradient(to right, #ffffff, ${uiPrimary}, ${uiSecondary})` }}
        >
          DRAGON ROAD FIGHTER
        </h1>
        <p className="text-xs tracking-widest text-orange-400/80 font-mono mt-1.5 uppercase font-bold">Volcanic Neon Edition</p>
      </header>

      {/* Main Content Area: Left Panel, Center Canvas, Right Panel */}
      <main className="relative z-10 w-full max-w-[1340px] flex flex-col xl:flex-row items-center justify-center gap-6 xl:gap-8 flex-grow">
        
        {/* Left Side: CONTROLES */}
        <div 
          className="w-full xl:w-64 bg-black/70 backdrop-blur-md rounded-2xl border p-5 flex flex-col gap-4 text-sm transition-all duration-500 shadow-[0_0_20px_rgba(0,0,0,0.6)] pointer-events-auto shrink-0 select-none order-2 xl:order-1"
          style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.25)` }}
        >
          <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.2)` }}>
            <span className="text-lg">🎮</span>
            <h2 className="font-fantasy text-xl tracking-wider uppercase font-bold" style={{ color: uiPrimary }}>CONTROLES</h2>
          </div>
          
          <div className="flex flex-col gap-3">
            {/* WASD controls simulation */}
            <div className="flex flex-col items-center gap-1.5 my-1">
              {/* Key W */}
              <div 
                className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 font-bold font-mono transition-all duration-150 ${
                  activeKeys['KeyW'] 
                    ? 'scale-95 bg-orange-600 border-white text-white drop-shadow-[0_0_8px_rgba(255,78,0,0.8)]' 
                    : 'bg-black/60 border-orange-500/30 text-orange-400'
                }`}
              >
                W
              </div>
              {/* Keys ASD */}
              <div className="flex gap-1.5">
                <div 
                  className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 font-bold font-mono transition-all duration-150 ${
                    activeKeys['KeyA'] 
                      ? 'scale-95 bg-orange-600 border-white text-white drop-shadow-[0_0_8px_rgba(255,78,0,0.8)]' 
                      : 'bg-black/60 border-orange-500/30 text-orange-400'
                  }`}
                >
                  A
                </div>
                <div 
                  className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 font-bold font-mono transition-all duration-150 ${
                    activeKeys['KeyS'] 
                      ? 'scale-95 bg-orange-600 border-white text-white drop-shadow-[0_0_8px_rgba(255,78,0,0.8)]' 
                      : 'bg-black/60 border-orange-500/30 text-orange-400'
                  }`}
                >
                  S
                </div>
                <div 
                  className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 font-bold font-mono transition-all duration-150 ${
                    activeKeys['KeyD'] 
                      ? 'scale-95 bg-orange-600 border-white text-white drop-shadow-[0_0_8px_rgba(255,78,0,0.8)]' 
                      : 'bg-black/60 border-orange-500/30 text-orange-400'
                  }`}
                >
                  D
                </div>
              </div>
            </div>

            {/* Keys Explanation */}
            <div className="space-y-2.5 mt-1">
              <div className="flex justify-between items-center text-xs border-b border-white/5 pb-2">
                <span className="font-bold text-orange-300">W / S</span>
                <span className="text-gray-300">Acelerar / Frenar</span>
              </div>
              <div className="flex justify-between items-center text-xs border-b border-white/5 pb-2">
                <span className="font-bold text-orange-300">A / D</span>
                <span className="text-gray-300">Girar lateralmente</span>
              </div>
              
              <div className="flex flex-col gap-1 border-b border-white/5 pb-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-orange-300 text-xs">ESPACIO</span>
                  <span className="text-gray-300 text-[11px]">Aliento de Fuego</span>
                </div>
                <div 
                  className={`h-7 flex items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-all duration-150 ${
                    activeKeys['Space'] 
                      ? 'bg-orange-600 border-white text-white shadow-[0_0_10px_rgba(255,78,0,0.6)]' 
                      : 'bg-black/40 border-orange-500/20 text-orange-400/60'
                  }`}
                >
                  ESPACIO
                </div>
              </div>

              <div className="flex flex-col gap-1 pb-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-purple-300 text-xs">ENTER</span>
                  <span className="text-gray-300 text-[11px]">Pausar Juego</span>
                </div>
                <div 
                  className={`h-7 flex items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-all duration-150 ${
                    activeKeys['Enter'] 
                      ? 'bg-purple-600 border-white text-white shadow-[0_0_10px_rgba(188,19,254,0.6)]' 
                      : 'bg-black/40 border-purple-500/20 text-purple-400/60'
                  }`}
                >
                  ENTER
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Center: GAME CABINET CONTAINER */}
        <div className="relative flex flex-col items-center justify-center w-full max-w-[800px] order-1 xl:order-2">
          {/* Game aspect monitor border */}
          <div 
            className="relative rounded-3xl border bg-[#0a0502] overflow-hidden transition-all duration-500 flex justify-center items-center"
            style={{ 
              borderColor: `hsla(${uiHue}, 100%, 50%, 0.45)`,
              boxShadow: `0 0 45px hsla(${uiHue}, 100%, 50%, 0.2), inset 0 0 30px rgba(0,0,0,0.9)`,
              width: '100%',
              aspectRatio: `${GAME_CONFIG.CANVAS_WIDTH} / ${GAME_CONFIG.CANVAS_HEIGHT}`
            }}
          >
            <canvas
              ref={canvasRef}
              width={GAME_CONFIG.CANVAS_WIDTH}
              height={GAME_CONFIG.CANVAS_HEIGHT}
              className="absolute inset-0 w-full h-full object-cover rounded-2xl z-0"
            />
            
            {/* UI Overlay */}
            <div className="absolute inset-0 pointer-events-none select-none z-10">
              
              {/* Top Left: Health */}
              <div className="absolute top-6 left-6 flex items-center gap-3">
                <span className="font-fantasy font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] text-3xl tracking-wider transition-colors duration-500" style={{ color: uiPrimary }}>MAGMA</span>
                <div className="w-56 h-7 bg-black/60 rounded-full overflow-hidden border backdrop-blur-md p-1 transition-all duration-500" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.4)`, boxShadow: `0 0 15px hsla(${uiHue}, 100%, 50%, 0.2)` }}>
                  <div 
                    className="h-full rounded-full transition-all duration-300" 
                    style={{ 
                      width: `${Math.max(0, uiState.health)}%`,
                      background: `linear-gradient(to right, hsla(${uiHue}, 100%, 60%), hsla(${(uiHue + 20) % 360}, 100%, 50%), hsla(${(uiHue + 40) % 360}, 100%, 30%))`,
                      boxShadow: `0 0 10px ${uiPrimary}`
                    }}
                  />
                </div>
              </div>

              {/* Top Center: Score */}
              <div 
                className="absolute top-6 left-1/2 -translate-x-1/2 font-fantasy text-4xl drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] bg-black/60 px-8 py-2 rounded-2xl backdrop-blur-md border tracking-widest transition-all duration-500"
                style={{ color: uiPrimary, borderColor: `hsla(${uiHue}, 100%, 50%, 0.3)`, boxShadow: `0 0 20px hsla(${uiHue}, 100%, 50%, 0.2)` }}
              >
                {Math.floor(uiState.score)}
              </div>

              {/* Bottom Left: Speed */}
              <div 
                className="absolute bottom-6 left-6 text-orange-100 font-ui text-xl drop-shadow-md bg-black/60 p-4 rounded-xl border backdrop-blur-md transition-all duration-500"
                style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.3)` }}
              >
                  <div className="flex items-center gap-2">
                    <span style={{ color: uiPrimary }}>🔥</span> 
                    <span className="font-bold tracking-wide">{Math.floor(uiState.speed * 20)} km/h</span>
                  </div>
                  <div className={`mt-1 transition-colors duration-300 text-sm font-bold tracking-wide ${uiState.mirrorTimer < 3000 ? 'text-red-500 animate-pulse' : 'text-orange-300'}`}>
                    PORTAL: {(uiState.mirrorTimer / 1000).toFixed(1)}s
                  </div>
              </div>
              
              {/* Left Center: Vertical Progress Bar */}
              <div 
                className="absolute left-6 top-1/2 -translate-y-1/2 h-72 w-10 flex flex-col items-center bg-black/40 p-2 rounded-full border backdrop-blur-sm transition-all duration-500"
                style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.2)` }}
              >
                <div className="text-2xl mb-2 transition-all duration-500" style={{ filter: `drop-shadow(0 0 10px ${uiPrimary})` }}>🌋</div>
                
                <div className="flex-1 w-3 relative">
                  {/* Background & Fill Container */}
                  <div className="absolute inset-0 bg-black/80 rounded-full border overflow-hidden shadow-inner transition-all duration-500" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.5)` }}>
                    {/* Progress Fill (Bottom to Top) */}
                    <div 
                      className="absolute bottom-0 left-0 right-0 transition-all duration-300"
                      style={{ 
                        height: `${uiState.isGameOver ? 0 : Math.min(100, (uiState.distance / GAME_CONFIG.TOTAL_DISTANCE) * 100)}%`,
                        background: `linear-gradient(to top, hsla(${uiHue}, 100%, 60%), hsla(${(uiHue + 20) % 360}, 100%, 50%), hsla(${(uiHue + 40) % 360}, 100%, 30%))`,
                        boxShadow: `0 0 10px ${uiPrimary}`
                      }}
                    />
                  </div>
                  
                  {/* Dragon Icon on Bar */}
                  <div 
                      className="absolute left-1/2 text-2xl transition-all duration-300 z-20"
                      style={{ 
                        bottom: `${uiState.isGameOver ? 0 : Math.min(100, (uiState.distance / GAME_CONFIG.TOTAL_DISTANCE) * 100)}%`,
                        transform: 'translate(-50%, 50%)',
                        filter: `drop-shadow(0 0 10px ${uiPrimary})`
                      }}
                  >
                      🐲
                  </div>
                </div>
                
                <div className="text-[10px] text-orange-300 font-bold mt-3 tracking-widest uppercase">Cráter</div>
                
                {/* Percentage Text */}
                <div 
                  className="absolute top-1/2 left-14 -translate-y-1/2 text-sm font-bold text-orange-200 bg-black/80 px-2 py-1 rounded-lg border transition-all duration-500"
                  style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.3)`, filter: `drop-shadow(0 0 5px ${uiPrimary})` }}
                >
                  {Math.floor(uiState.isGameOver ? 0 : Math.min(100, (uiState.distance / GAME_CONFIG.TOTAL_DISTANCE) * 100))}%
                </div>
              </div>

            </div>

            {/* Pause Screen */}
            {uiState.isPaused && !uiState.isGameOver && (
              <div className="absolute inset-0 bg-[#0a0502]/85 backdrop-blur-md flex flex-col items-center justify-center z-20 select-none pointer-events-auto">
                <div className="text-orange-500 text-6xl font-fantasy tracking-widest animate-pulse drop-shadow-[0_0_20px_rgba(255,100,0,0.7)]">
                  JUEGO PAUSADO
                </div>
                <p className="text-gray-300 text-sm mt-3 uppercase tracking-widest font-mono">Presiona ENTER para continuar</p>
              </div>
            )}

            {/* Mirror Warning */}
            {uiState.mirrorTimer < 3000 && uiState.isPlaying && !uiState.isGameOver && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-red-500 font-fantasy text-6xl animate-ping pointer-events-none select-none z-20 opacity-80 drop-shadow-[0_0_30px_rgba(255,0,0,0.8)]">
                ⚠ PORTAL ⚠
              </div>
            )}

            {/* Game Message (Tunnel Effect) */}
            {uiState.message && uiState.messageTimer && uiState.messageTimer > 0 && (
              <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 text-yellow-300 font-fantasy text-4xl animate-bounce pointer-events-none select-none z-20 drop-shadow-[0_0_20px_rgba(255,165,0,0.9)] text-center whitespace-nowrap tracking-wider">
                {uiState.message}
              </div>
            )}

            {/* Intro Screen */}
            {uiState.showIntro && (
              <div className="absolute inset-0 bg-[#0a0502]/95 backdrop-blur-md flex flex-col items-center justify-center text-white z-20 p-6 text-center select-none pointer-events-auto">
                  <div 
                    className="absolute inset-0 pointer-events-none transition-colors duration-1000"
                    style={{ background: `radial-gradient(circle at 50% 40%, hsla(${uiHue}, 100%, 50%, 0.15), transparent 60%)` }}
                  ></div>
                  
                  <h2 
                    className="text-4xl md:text-5xl font-fantasy mb-4 text-transparent bg-clip-text drop-shadow-[0_0_20px_rgba(255,78,0,0.5)] text-center tracking-wide transition-all duration-1000 uppercase"
                    style={{ backgroundImage: `linear-gradient(to bottom, white, ${uiPrimary}, ${uiSecondary})` }}
                  >
                      La Furia del Volcán
                  </h2>
                  
                  <div className="max-w-md mx-auto space-y-4 text-xs md:text-sm font-ui text-orange-50 leading-relaxed bg-black/60 p-6 rounded-2xl border backdrop-blur-md shadow-[0_0_30px_rgba(0,0,0,0.6)] text-center relative transition-all duration-1000" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.25)` }}>
                      <p className="">
                          En las profundidades del <span className="font-bold text-orange-400">Núcleo de Magma</span>, el dragón de lava <span className="text-orange-400 font-bold">Inty</span> debe navegar por ríos de obsidiana y evitar las trampas de los demonios de neón.
                      </p>
                      <p>
                          Recolecta <span className="text-orange-400 font-bold">Lava</span> para sanar y esquiva o destruye a los demonios con tu <span className="text-cyan-400 font-bold">Fuego Dragonil</span>. ¡Evita los picos y prepárate para los portales de inversión!
                      </p>
                  </div>
                  
                  <button
                      onClick={() => {
                          gameState.current.showIntro = false;
                          setUiState({ ...gameState.current });
                      }}
                      className="mt-6 relative group px-8 py-3.5 text-white font-fantasy font-bold rounded-full text-xl transition-all transform hover:scale-105 active:scale-95 cursor-pointer border overflow-hidden tracking-widest uppercase"
                      style={{ 
                        background: `linear-gradient(to right, ${uiSecondary}, ${uiPrimary})`,
                        boxShadow: `0 0 25px hsla(${uiHue}, 100%, 50%, 0.4)`,
                        borderColor: `hsla(${uiHue}, 100%, 50%, 0.5)`
                      }}
                  >
                      DESCENDER AL ABISMO
                  </button>
              </div>
            )}

            {/* Game Over Screen */}
            {(!uiState.isPlaying || uiState.isGameOver) && !uiState.showIntro && (
              <div className="absolute inset-0 bg-[#0a0502]/95 backdrop-blur-md flex flex-col items-center justify-center text-white z-20 select-none p-4 pointer-events-auto">
                <div 
                  className="absolute inset-0 pointer-events-none transition-colors duration-1000"
                  style={{ background: `radial-gradient(circle at 50% 50%, hsla(${uiHue}, 100%, 50%, 0.2), transparent 60%)` }}
                ></div>
                
                <h2 
                  className="text-4xl md:text-5xl font-fantasy mb-2 text-transparent bg-clip-text drop-shadow-[0_0_20px_rgba(255,78,0,0.5)] tracking-wide transition-all duration-1000 uppercase"
                  style={{ backgroundImage: `linear-gradient(to bottom, white, ${uiPrimary}, ${uiSecondary})` }}
                >
                  FIN DEL VIAJE
                </h2>
                
                {uiState.isGameOver ? (
                  <div className="text-lg md:text-xl mb-4 text-red-500 font-fantasy tracking-widest drop-shadow-[0_0_10px_rgba(255,0,0,0.8)] animate-pulse">
                    TU FUEGO SE HA CONSUMIDO
                  </div>
                ) : (
                  <div className="text-lg md:text-xl mb-4 text-green-400 font-fantasy tracking-widest drop-shadow-[0_0_10px_rgba(0,255,0,0.8)] animate-pulse">
                    BIENVENIDO AL ABISMO
                  </div>
                )}
                
                <div className="text-sm font-ui bg-black/60 p-6 rounded-2xl border shadow-[0_0_20px_rgba(0,0,0,0.8)] text-center space-y-2 text-orange-100 transition-all duration-1000 w-full max-w-xs" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.2)` }}>
                  <div className="flex justify-between gap-12 border-b border-white/10 pb-2">
                    <span className="text-orange-300 animate-pulse">PUNTOS</span>
                    <span className="font-bold transition-colors duration-1000 text-lg" style={{ color: uiPrimary }}>{Math.floor(uiState.score)}</span>
                  </div>
                  <div className="flex justify-between gap-12 border-b border-white/10 pb-2">
                    <span className="text-orange-300">RÉCORD</span>
                    <span className="font-bold transition-colors duration-1000 text-lg" style={{ color: uiPrimary }}>{Math.floor(uiState.highScore)}</span>
                  </div>
                  <div className="flex justify-between gap-12 pb-1">
                    <span className="text-orange-300">PROGRESO</span>
                    <span className="font-bold transition-colors duration-1000 text-lg" style={{ color: uiSecondary }}>{Math.floor(Math.min(100, (uiState.distance / GAME_CONFIG.TOTAL_DISTANCE) * 100))}%</span>
                  </div>
                </div>
                
                <button
                  onClick={initGame}
                  className="mt-6 px-10 py-4 text-white font-fantasy font-bold rounded-full text-xl transition-all transform hover:scale-105 active:scale-95 cursor-pointer border tracking-wider uppercase"
                  style={{ 
                    background: `linear-gradient(to right, ${uiSecondary}, ${uiPrimary})`,
                    boxShadow: `0 0 25px hsla(${uiHue}, 100%, 50%, 0.4)`,
                    borderColor: `hsla(${uiHue}, 100%, 50%, 0.5)`
                  }}
                >
                  {uiState.isGameOver ? 'RENACER EN LA LAVA' : 'INICIAR DESCENSO'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: ELEMENTOS DEL ABISMO */}
        <div 
          className="w-full xl:w-64 bg-black/70 backdrop-blur-md rounded-2xl border p-5 flex flex-col gap-4 text-xs transition-all duration-500 shadow-[0_0_20px_rgba(0,0,0,0.6)] pointer-events-auto shrink-0 select-none order-3"
          style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.25)` }}
        >
          <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: `hsla(${uiHue}, 100%, 50%, 0.2)` }}>
            <span className="text-lg">🌋</span>
            <h2 className="font-fantasy text-xl tracking-wider uppercase font-bold" style={{ color: uiPrimary }}>RELIQUIAS</h2>
          </div>
          
          <div className="flex flex-col gap-3">
            {/* Item list */}
            {/* Sun fragment */}
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-orange-500/10 hover:border-orange-500/20 transition-all">
              <span className="text-xl shrink-0 drop-shadow-[0_0_5px_rgba(255,78,0,0.8)]">🔥</span>
              <div>
                <h3 className="font-bold text-orange-300">Núcleo Ígneo</h3>
                <p className="text-gray-400 text-[10px] leading-tight">Cura +20 HP y aumenta el calor vital.</p>
              </div>
            </div>

            {/* Purple ball (immunity) */}
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-purple-500/10 hover:border-purple-500/20 transition-all">
              <span className="text-xl shrink-0 drop-shadow-[0_0_5px_rgba(188,19,254,0.8)]">🔮</span>
              <div>
                <h3 className="font-bold text-purple-400">Escudo Plasma</h3>
                <p className="text-gray-400 text-[10px] leading-tight">Inmunidad mística temporal de 5s.</p>
              </div>
            </div>

            {/* Rainbow / Mutagenic ball */}
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-cyan-500/10 hover:border-cyan-500/20 transition-all">
              <span className="text-xl shrink-0 drop-shadow-[0_0_5px_rgba(0,243,255,0.8)]">⚡</span>
              <div>
                <h3 className="font-bold text-cyan-400">Núcleo Inestable</h3>
                <p className="text-gray-400 text-[10px] leading-tight">Muta el tamaño de tu lava dragon.</p>
              </div>
            </div>

            {/* Portal warp */}
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-green-500/10 hover:border-green-500/20 transition-all">
              <span className="text-xl shrink-0 drop-shadow-[0_0_5px_rgba(0,255,0,0.8)]">🌀</span>
              <div>
                <h3 className="font-bold text-green-400">Vórtice</h3>
                <p className="text-gray-400 text-[10px] leading-tight">Altera tu distancia por el espacio.</p>
              </div>
            </div>

            {/* Speed Boost */}
            <div className="flex items-center gap-3 bg-black/40 p-2 rounded-lg border border-yellow-500/10 hover:border-yellow-500/20 transition-all">
              <span className="text-xl shrink-0 drop-shadow-[0_0_5px_rgba(255,200,0,0.8)]">🚀</span>
              <div>
                <h3 className="font-bold text-yellow-300">Impulsor Sónico</h3>
                <p className="text-gray-400 text-[10px] leading-tight">Super velocidad extrema temporal.</p>
              </div>
            </div>
          </div>
        </div>
        
      </main>

      {/* Footer */}
      <footer className="relative z-10 text-center text-[10px] text-gray-500 font-mono mt-4 select-none">
        DRAGON ROAD FIGHTER PROTOTYPE &copy; 2026 &bull; ALINEADO Y CENTRADO CON PRECISIÓN
      </footer>
    </div>
  );
};
