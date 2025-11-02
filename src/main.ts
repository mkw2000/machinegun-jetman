import kaplay, { KAPLAYCtx, GameObj } from "kaplay";

const k: KAPLAYCtx = kaplay();

k.loadRoot("./");
k.loadSprite("bean", "sprites/bean.png");
k.loadSound("gunshot", "gun.wav");

k.setGravity(800);

k.loadSprite("gun", "sprites/gun.png");

const SPEED: number = 100; // Reduced - gun is main movement now

const RECOIL_FORCE: number = 300; // Base recoil strength
const VERTICAL_BOOST: number = 1; // Extra boost for vertical movement (helps with jumping)
const MAX_VELOCITY: number = 800; // Maximum velocity cap to prevent out-of-control speeds

let lastButtonStates: boolean[] = [];

// Firing rate control variables
let lastShotTime: number = 0;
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

const player: GameObj = k.add([
  k.pos(120, 80),
  k.sprite("bean"),
  k.area(),
  k.body(),
  k.anchor("center"),
]);

const gun: GameObj = k.add([
  k.pos(player.pos.x, player.pos.y),
  k.sprite("gun"),
  k.anchor("left"),
  k.rotate(0),
  k.z(10),
]);

function shoot() {

  const currentTime = k.time();
  if (currentTime - lastShotTime < shotCooldown) {
    return;
  }

  // k.debug.log("Shoot called!");

  // Calculate gun tip position (gun sprite is anchored left, so tip is at the end)
  const gunLength = gun.width; // Distance from anchor to tip
  const angleRad = k.deg2rad(gun.angle);

  const gunTipX = gun.pos.x + Math.cos(angleRad) * gunLength;
  const gunTipY = gun.pos.y + Math.sin(angleRad) * gunLength;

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
  player.vel.x += pushX;
  player.vel.y += pushY;

  // Keep speed under control (prevent going too fast)
  if (player.vel.x > MAX_VELOCITY) player.vel.x = MAX_VELOCITY;
  if (player.vel.x < -MAX_VELOCITY) player.vel.x = -MAX_VELOCITY;
  if (player.vel.y > MAX_VELOCITY) player.vel.y = MAX_VELOCITY;
  if (player.vel.y < -MAX_VELOCITY) player.vel.y = -MAX_VELOCITY;

  // Update last shot time for fire rate control
  lastShotTime = k.time();

  // k.debug.log(`Burst created at (${gunTipX.toFixed(1)}, ${gunTipY.toFixed(1)})`);
}

k.onUpdate(() => {
  // Floor boundary
  const floorY: number = k.height() - player.height / 2;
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

  // Gun rotation and shooting - gamepad right stick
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

      // Check for button presses (right shoulder = button 5)
      const currentButtonStates = rawGamepad.buttons.map(b => b.pressed);

      // Right shoulder button (RB/R1) - button 5
      if (currentButtonStates[5]) {
        shoot();
      }


      // Update button states for next frame
      lastButtonStates = currentButtonStates;
    }
  }

  // Player movement
  const input = getInputAxis();
  player.move(input.x * SPEED, input.y * SPEED);
});

// Shooting with mouse
k.onMousePress("left", () => {
  shoot();
});
