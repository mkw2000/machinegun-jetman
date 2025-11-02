import kaplay, { KAPLAYCtx, GameObj } from "kaplay";
import { ThreeScene as SpaceScene } from "./spaceScene";

// Initialize Three.js space scene
const threeCanvas = document.getElementById('three-canvas') as HTMLCanvasElement;
const spaceScene = new SpaceScene(threeCanvas);

const k: KAPLAYCtx = kaplay({
  width: 1280,
  height: 720,
  letterbox: true,
  background: [0, 0, 0, 0], // Transparent so Three.js shows through
});

k.loadRoot("./");
k.loadSprite("bean", "sprites/bean.png");
k.loadSound("gunshot", "gun.wav");

k.setGravity(550);

k.loadSprite("gun", "sprites/gun.png");

// Load cloud parallax layers
k.loadSprite("cloud-1", "clouds/1.png"); // Sky background
k.loadSprite("cloud-2", "clouds/2.png"); // Far clouds
k.loadSprite("cloud-3", "clouds/3.png"); // Mid clouds
k.loadSprite("cloud-4", "clouds/4.png"); // Near clouds

const SPEED: number = 100; // Reduced - gun is main movement now

const RECOIL_FORCE: number = 300; // Base recoil strength
const VERTICAL_BOOST: number = 1; // Extra boost for vertical movement (helps with jumping)
const MAX_VELOCITY: number = 500; // Maximum velocity cap to prevent out-of-control speeds

let lastButtonStates: boolean[] = [];

// Scene switching
let currentScene: "clouds" | "space" = "clouds";

// 2-player mode
let twoPlayerMode: boolean = false;

// Firing rate control variables
let lastShotTime: number = 0;
let lastShotTimeP2: number = 0;
const SHOTS_PER_SECOND: number = 6;
const shotCooldown: number = 1.0 / SHOTS_PER_SECOND; // 0.5 seconds between shots

// Input mapping configuration
const INPUT_MAP = {
  left: ["left", "a"],
  right: ["right", "d"],
  // up: ["up", "w"],
  down: ["down", "s"],
};

function getInputAxis() {
  let xAxis = 0;
  let yAxis = 0;

  // Keyboard
  if (INPUT_MAP.left.some(k.isKeyDown)) xAxis -= 1;
  if (INPUT_MAP.right.some(k.isKeyDown)) xAxis += 1;
  // if (INPUT_MAP.up.some(k.isKeyDown)) yAxis -= 1;
  if (INPUT_MAP.down.some(k.isKeyDown)) yAxis += 1;

  const gamepad = k.getGamepads()[0];
  if (gamepad) {
    const leftStick = gamepad.getStick("left");
    const deadzone = 0.15; // Ignore small movements to prevent drift

    // Apply deadzone to X axis
    if (Math.abs(leftStick.x) > deadzone) {
      xAxis += leftStick.x;
    }

  }

  return { x: xAxis, y: yAxis };
}

// Parallax scrolling layers setup
interface ParallaxLayer {
  sprite1: GameObj;
  sprite2: GameObj;
  speed: number;
}

const parallaxLayers: ParallaxLayer[] = [];

// Create sky background (for cloud scene)
const skyBackground = k.add([
  k.rect(k.width(), k.height()),
  k.color(135, 206, 235), // Sky blue
  k.pos(0, 0),
  k.z(-100), // Behind everything
]);

// Create parallax layers with cloud sprites
const layerConfigs = [
  { name: "cloud-1", speed: 0, zIndex: -4 },      // Sky (static)
  { name: "cloud-2", speed: 20, zIndex: -3 },     // Far small clouds
  { name: "cloud-3", speed: 50, zIndex: -2 },     // Mid large clouds
  { name: "cloud-4", speed: 80, zIndex: -1 },     // Near puffy clouds
];

layerConfigs.forEach((config, index) => {
  // Create first sprite
  const sprite1 = k.add([
    k.sprite(config.name),
    k.pos(0, 0),
    k.z(config.zIndex),
    k.scale(3),
  ]);

  // Create second sprite (for seamless looping)
  const sprite2 = k.add([
    k.sprite(config.name),
    k.pos(sprite1.width * 3, 0),
    k.z(config.zIndex),
    k.scale(3),
  ]);

  parallaxLayers.push({
    sprite1,
    sprite2,
    speed: config.speed,
  });
});

// Player 1
const player: GameObj = k.add([
  k.pos(120, 80),
  k.sprite("bean"),
  k.area(),
  k.body(),
  k.anchor("center"),
  k.z(10),
  k.color(255, 255, 255), // White (default)
  "player1",
  {
    health: 3,
    playerId: 1,
  }
]);

const gun: GameObj = k.add([
  k.pos(player.pos.x, player.pos.y),
  k.sprite("gun"),
  k.anchor("left"),
  k.rotate(0),
  k.z(10),
]);

// Player 2 (initially hidden)
const player2: GameObj = k.add([
  k.pos(1160, 80), // Spawn on opposite side
  k.sprite("bean"),
  k.area(),
  k.body(),
  k.anchor("center"),
  k.z(10),
  k.color(255, 100, 100), // Red tint
  "player2",
  {
    health: 3,
    playerId: 2,
  }
]);
player2.hidden = true; // Hidden until 2P mode enabled

const gun2: GameObj = k.add([
  k.pos(player2.pos.x, player2.pos.y),
  k.sprite("gun"),
  k.anchor("left"),
  k.rotate(0),
  k.z(10),
]);
gun2.hidden = true;

// Movement shot - recoil-based propulsion (left trigger)
function shootMovement(playerObj: GameObj, gunObj: GameObj, isP2: boolean = false) {

  const currentTime = k.time();
  const lastShot = isP2 ? lastShotTimeP2 : lastShotTime;

  if (currentTime - lastShot < shotCooldown) {
    return;
  }

  // Update 3D camera based on gun angle (only in space scene and P1)
  if (currentScene === "space" && !isP2) {
    spaceScene.setGunAngle(gunObj.angle);
  }

  // Calculate gun tip position
  const gunLength = gunObj.width;
  const angleRad = k.deg2rad(gunObj.angle);

  const gunTipX = gunObj.pos.x + Math.cos(angleRad) * gunLength;
  const gunTipY = gunObj.pos.y + Math.sin(angleRad) * gunLength;

  const burst = k.add([
    k.pos(gunTipX, gunTipY),
    k.particles(
      {
        max: 50,
        lifeTime: [0.1, 0.3],
        speed: [200, 400],
        size: [6, 12],
        opacities: [1.0, 0.0],
      },
      {
        direction: gun.angle,
        spread: 30,
        rate: 0, 
      }
    ),
    k.color(255, 200, 0),
    k.z(100), 
    k.opacity(1),
    k.lifespan(0.5),
  ]);

  // Immediately emit particles
  burst.emit(30);

  // Play gun sound
  k.play("gunshot", {
    volume: 0.3, // Adjust volume as needed
  });

  // Apply recoil force to propel player in opposite direction
  const recoilAngle = angleRad + Math.PI; // Opposite direction (add 180 degrees)

  // Calculate how much to push the player
  const pushX = Math.cos(recoilAngle) * RECOIL_FORCE;
  const pushY = Math.sin(recoilAngle) * RECOIL_FORCE * VERTICAL_BOOST;

  // Add the push force to player's current speed
  playerObj.vel.x += pushX;
  playerObj.vel.y += pushY;

  // Keep speed under control (prevent going too fast)
  if (playerObj.vel.x > MAX_VELOCITY) playerObj.vel.x = MAX_VELOCITY;
  if (playerObj.vel.x < -MAX_VELOCITY) playerObj.vel.x = -MAX_VELOCITY;
  if (playerObj.vel.y > MAX_VELOCITY) playerObj.vel.y = MAX_VELOCITY;
  if (playerObj.vel.y < -MAX_VELOCITY) playerObj.vel.y = -MAX_VELOCITY;

  // Update last shot time for fire rate control
  if (isP2) {
    lastShotTimeP2 = k.time();
  } else {
    lastShotTime = k.time();
  }

  // k.debug.log(`Burst created at (${gunTipX.toFixed(1)}, ${gunTipY.toFixed(1)})`);
}

// Combat shot - actual projectile (right trigger)
function shootProjectile(playerObj: GameObj, gunObj: GameObj, isP2: boolean = false) {
  const currentTime = k.time();
  const projectileCooldown = 0.25; // 4 shots per second

  const lastShot = isP2 ? lastShotTimeP2 : lastShotTime;

  if (currentTime - lastShot < projectileCooldown) {
    return;
  }

  // Calculate gun tip position
  const gunLength = gunObj.width;
  const angleRad = k.deg2rad(gunObj.angle);
  const gunTipX = gunObj.pos.x + Math.cos(angleRad) * gunLength;
  const gunTipY = gunObj.pos.y + Math.sin(angleRad) * gunLength;

  // Calculate projectile velocity
  const projectileSpeed = 600;
  const velX = Math.cos(angleRad) * projectileSpeed;
  const velY = Math.sin(angleRad) * projectileSpeed;

  // Create projectile
  const projectile = k.add([
    k.pos(gunTipX, gunTipY),
    k.circle(4), // Small bullet
    k.color(255, 255, 0), // Yellow bullet
    k.area(),
    k.z(5),
    k.opacity(1), // Required for lifespan
    k.lifespan(3), // Auto-destroy after 3 seconds
    k.offscreen({ destroy: true }), // Destroy when off-screen
    "projectile",
    {
      velX: velX,
      velY: velY,
      shooterId: playerObj.playerId, // Track who shot it
    }
  ]);

  // Move projectile each frame
  projectile.onUpdate(() => {
    projectile.pos.x += projectile.velX * k.dt();
    projectile.pos.y += projectile.velY * k.dt();
  });

  // Play gun sound
  k.play("gunshot", {
    volume: 0.2,
  });

  // Update last shot time
  if (isP2) {
    lastShotTimeP2 = k.time();
  } else {
    lastShotTime = k.time();
  }
}

k.onUpdate(() => {
  // Update parallax scrolling
  parallaxLayers.forEach((layer, index) => {
    // Move layers to the left (scrolling effect)
    layer.sprite1.pos.x -= layer.speed * k.dt();
    layer.sprite2.pos.x -= layer.speed * k.dt();

    // Calculate actual width on screen (sprite width * scale of 3)
    const scaledWidth = layer.sprite1.width * 3;

    // Determine which sprite is leftmost
    if (layer.sprite1.pos.x < layer.sprite2.pos.x) {
      // sprite1 is on the left, sprite2 on the right
      if (layer.sprite1.pos.x + scaledWidth < 0) {
        // sprite1 went off-screen, move it to the right
        layer.sprite1.pos.x = layer.sprite2.pos.x + scaledWidth;
      }
    } else {
      // sprite2 is on the left, sprite1 on the right
      if (layer.sprite2.pos.x + scaledWidth < 0) {
        // sprite2 went off-screen, move it to the right
        layer.sprite2.pos.x = layer.sprite1.pos.x + scaledWidth;
      }
    }
  });

  // Render appropriate Three.js scene based on current scene
  if (currentScene === "space") {
    spaceScene.update(k.dt());
    spaceScene.render();
  }
  // No Three.js rendering for clouds scene (pure 2D)

  // Floor boundary
  const floorY = k.height() - player.height / 2;
  if (player.pos.y > floorY) {
    player.pos.y = floorY;
    player.vel.y = 0;
  }

  // Ceiling boundary
  const ceilingY: number = player.height / 2;
  if (player.pos.y < ceilingY) {
    player.pos.y = ceilingY;
    player.vel.y = 0;
  }

  // Left wall boundary
  const leftWallX: number = player.width / 2;
  if (player.pos.x < leftWallX) {
    player.pos.x = leftWallX;
    player.vel.x = 0;
  }

  // Right wall boundary
  const rightWallX: number = k.width() - player.width / 2;
  if (player.pos.x > rightWallX) {
    player.pos.x = rightWallX;
    player.vel.x = 0;
  }

  gun.pos = player.pos.clone();

  // Mouse aiming (default control method)
  const mousePos = k.mousePos();
  const angleToMouse = Math.atan2(mousePos.y - gun.pos.y, mousePos.x - gun.pos.x);
  gun.angle = k.rad2deg(angleToMouse);

  // Gun rotation and shooting - gamepad right stick (overrides mouse if used)
  if (navigator.getGamepads) {
    const rawGamepad = navigator.getGamepads()[0];
    if (rawGamepad) {
      // Access right stick directly from raw axes (axes[4] and axes[5])
      const rightStickX = rawGamepad.axes[4] || 0;
      const rightStickY = rawGamepad.axes[5] || 0;

      // Use right stick if it's being moved (with deadzone)
      const rightStickDeadzone = 0.15; // Match left stick deadzone
      if (Math.abs(rightStickX) > rightStickDeadzone || Math.abs(rightStickY) > rightStickDeadzone) {
        const angle = Math.atan2(rightStickY, rightStickX);
        gun.angle = k.rad2deg(angle);
      }

      // Check for button presses
      const currentButtonStates = rawGamepad.buttons.map(b => b.pressed);

      // Left bumper (LB) - button 4 - Movement shot with recoil
      if (currentButtonStates[4]) {
        shootMovement(player, gun, false);
      }

      // Right bumper (RB) - button 5 - Projectile shot
      if (currentButtonStates[5]) {
        shootProjectile(player, gun, false);
      }


      // Update button states for next frame
      lastButtonStates = currentButtonStates;
    }

    // Player 2 controls (gamepad 1) - only if 2P mode enabled
    if (twoPlayerMode) {
      const rawGamepad2 = navigator.getGamepads()[1];
      if (rawGamepad2) {
        // Player 2 position update
        gun2.pos = player2.pos.clone();

        // Player 2 right stick aiming
        const rightStickX2 = rawGamepad2.axes[4] || 0;
        const rightStickY2 = rawGamepad2.axes[5] || 0;

        const rightStickDeadzone = 0.15;
        if (Math.abs(rightStickX2) > rightStickDeadzone || Math.abs(rightStickY2) > rightStickDeadzone) {
          const angle = Math.atan2(rightStickY2, rightStickX2);
          gun2.angle = k.rad2deg(angle);
        }

        // Player 2 shooting
        const buttonStates2 = rawGamepad2.buttons.map(b => b.pressed);

        if (buttonStates2[4]) { // LB
          shootMovement(player2, gun2, true);
        }

        if (buttonStates2[5]) { // RB
          shootProjectile(player2, gun2, true);
        }

        // Player 2 boundaries
        const floorY2 = k.height() - player2.height / 2;
        if (player2.pos.y > floorY2) {
          player2.pos.y = floorY2;
          player2.vel.y = 0;
        }

        const ceilingY2 = player2.height / 2;
        if (player2.pos.y < ceilingY2) {
          player2.pos.y = ceilingY2;
          player2.vel.y = 0;
        }

        const leftWallX2 = player2.width / 2;
        if (player2.pos.x < leftWallX2) {
          player2.pos.x = leftWallX2;
          player2.vel.x = 0;
        }

        const rightWallX2 = k.width() - player2.width / 2;
        if (player2.pos.x > rightWallX2) {
          player2.pos.x = rightWallX2;
          player2.vel.x = 0;
        }
      }
    }
  }

  // Player movement
  // const input = getInputAxis();
  // player.move(input.x * SPEED, input.y * SPEED);
});

// Scene switching key handler
k.onKeyPress("tab", () => {
  if (currentScene === "clouds") {
    // Switch to space scene
    currentScene = "space";
    k.setGravity(100); // Lower gravity for space

    // Hide cloud layers and sky background
    skyBackground.hidden = true;
    parallaxLayers.forEach(layer => {
      layer.sprite1.hidden = true;
      layer.sprite2.hidden = true;
    });

    k.debug.log("Switched to SPACE scene");
  } else {
    // Switch back to clouds
    currentScene = "clouds";
    k.setGravity(550); // Normal gravity

    // Show cloud layers and sky background
    skyBackground.hidden = false;
    parallaxLayers.forEach(layer => {
      layer.sprite1.hidden = false;
      layer.sprite2.hidden = false;
    });

    k.debug.log("Switched to CLOUDS scene");
  }
});

// Mouse controls for shooting (Player 1 only)
k.onMousePress("left", () => {
  shootMovement(player, gun, false); // Left click = movement shot
});

k.onMousePress("right", () => {
  shootProjectile(player, gun, false); // Right click = projectile shot
});

// Toggle 2-player mode
k.onKeyPress("p", () => {
  twoPlayerMode = !twoPlayerMode;

  if (twoPlayerMode) {
    player2.hidden = false;
    gun2.hidden = false;
    k.debug.log("2-PLAYER MODE ENABLED! Press P to toggle.");
  } else {
    player2.hidden = true;
    gun2.hidden = true;
    k.debug.log("2-PLAYER MODE DISABLED");
  }
});

// Projectile collision with players
k.onCollide("projectile", "player1", (projectile, player1) => {
  // Don't hit yourself
  if (projectile.shooterId === 1) return;

  player1.health -= 1;
  projectile.destroy();
  k.debug.log(`Player 1 hit! Health: ${player1.health}`);

  if (player1.health <= 0) {
    k.debug.log("Player 1 DEFEATED!");
    player1.pos = k.vec2(120, 80);
    player1.vel = k.vec2(0, 0);
    player1.health = 3;
  }
});

k.onCollide("projectile", "player2", (projectile, player2) => {
  // Don't hit yourself
  if (projectile.shooterId === 2) return;

  player2.health -= 1;
  projectile.destroy();
  k.debug.log(`Player 2 hit! Health: ${player2.health}`);

  if (player2.health <= 0) {
    k.debug.log("Player 2 DEFEATED!");
    player2.pos = k.vec2(1160, 80);
    player2.vel = k.vec2(0, 0);
    player2.health = 3;
  }
});
