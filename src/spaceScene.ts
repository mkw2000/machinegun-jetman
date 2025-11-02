import * as THREE from 'three';

export class ThreeScene {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private cubes: THREE.Mesh[] = [];
  private time: number = 0;

  // Camera rotation control
  private baseCameraAngle: number = 0;
  private targetCameraOffset: number = 0;
  private currentCameraOffset: number = 0;
  private cameraRecoil: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    // Create scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000408); // Deep space blue-black

    // Create camera
    this.camera = new THREE.PerspectiveCamera(
      75, // Field of view
      window.innerWidth / window.innerHeight, // Aspect ratio
      0.1, // Near clipping plane
      1000 // Far clipping plane
    );
    this.camera.position.z = 15;
    this.camera.position.y = 5;
    this.camera.lookAt(0, 0, 0);

    // Create renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true, // Allow transparency
      antialias: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);

    // Add subtle ambient light for space
    const ambientLight = new THREE.AmbientLight(0x404060, 0.3);
    this.scene.add(ambientLight);

    // Distant sun-like directional light
    const sunLight = new THREE.DirectionalLight(0xfff8e7, 0.5);
    sunLight.position.set(30, 20, 10);
    this.scene.add(sunLight);

    // Subtle colored nebula-like point lights
    const nebulaLight1 = new THREE.PointLight(0x8b5cf6, 1.5, 80);
    nebulaLight1.position.set(-20, 10, -10);
    this.scene.add(nebulaLight1);

    const nebulaLight2 = new THREE.PointLight(0x3b82f6, 1.5, 80);
    nebulaLight2.position.set(20, -10, -15);
    this.scene.add(nebulaLight2);

    // Create space environment
    this.createStarfield();
    this.createPlanets();
    this.createAsteroids();

    // Handle window resize
    window.addEventListener('resize', () => this.onWindowResize());
  }

  private createStarfield() {
    // Create lots of small stars at various depths
    const starGeometry = new THREE.BufferGeometry();
    const starCount = 2000;
    const positions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount * 3; i += 3) {
      // Spread stars in a large sphere around the scene
      positions[i] = (Math.random() - 0.5) * 200;     // x
      positions[i + 1] = (Math.random() - 0.5) * 200; // y
      positions[i + 2] = (Math.random() - 0.5) * 200; // z
    }

    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const starMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.3,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8
    });

    const stars = new THREE.Points(starGeometry, starMaterial);
    this.scene.add(stars);
  }

  private createPlanets() {
    // Create a few planets of different sizes
    const planetConfigs = [
      { size: 3, color: 0xe8927c, position: [-25, 8, -30], hasRings: false },
      { size: 4.5, color: 0x8b7355, position: [30, -10, -40], hasRings: true },
      { size: 2, color: 0x6b8cce, position: [-15, -15, -25], hasRings: false },
      { size: 5, color: 0xd4a574, position: [20, 15, -50], hasRings: false },
    ];

    planetConfigs.forEach((config) => {
      const geometry = new THREE.SphereGeometry(config.size, 32, 32);
      const material = new THREE.MeshPhongMaterial({
        color: config.color,
        shininess: 30,
        specular: 0x222222
      });

      const planet = new THREE.Mesh(geometry, material);
      planet.position.set(config.position[0], config.position[1], config.position[2]);

      // Store initial position for orbit animation
      (planet as any).orbitSpeed = Math.random() * 0.05 + 0.02;
      (planet as any).orbitRadius = Math.sqrt(config.position[0]**2 + config.position[2]**2);
      (planet as any).orbitAngle = Math.atan2(config.position[2], config.position[0]);
      (planet as any).initialY = config.position[1];

      this.scene.add(planet);
      this.cubes.push(planet); // Reuse cubes array for animated objects

      // Add rings if specified
      if (config.hasRings) {
        const ringGeometry = new THREE.RingGeometry(config.size * 1.5, config.size * 2.2, 32);
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: 0xccaa88,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6
        });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = Math.PI / 2 + 0.3; // Tilt the rings
        planet.add(ring); // Attach to planet so it moves with it
      }

      // Add slow rotation to planet
      (planet as any).rotationSpeed = {
        y: Math.random() * 0.005 + 0.002
      };
    });
  }

  private createAsteroids() {
    // Create small rocky asteroids
    for (let i = 0; i < 20; i++) {
      const size = Math.random() * 0.8 + 0.3;

      // Use icosahedron for a more rocky appearance
      const geometry = new THREE.IcosahedronGeometry(size, 0);
      const material = new THREE.MeshPhongMaterial({
        color: 0x8b7355,
        shininess: 5,
        flatShading: true
      });

      const asteroid = new THREE.Mesh(geometry, material);

      // Random position
      asteroid.position.x = (Math.random() - 0.5) * 60;
      asteroid.position.y = (Math.random() - 0.5) * 40;
      asteroid.position.z = (Math.random() - 0.5) * 40;

      // Random rotation
      asteroid.rotation.x = Math.random() * Math.PI;
      asteroid.rotation.y = Math.random() * Math.PI;

      // Store animation properties
      (asteroid as any).rotationSpeed = {
        x: (Math.random() - 0.5) * 0.03,
        y: (Math.random() - 0.5) * 0.03,
        z: (Math.random() - 0.5) * 0.03
      };
      (asteroid as any).driftSpeed = {
        x: (Math.random() - 0.5) * 0.1,
        y: (Math.random() - 0.5) * 0.1,
        z: (Math.random() - 0.5) * 0.1
      };

      this.scene.add(asteroid);
      this.cubes.push(asteroid);
    }
  }

  private onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Set camera rotation based on gun angle (in degrees)
  public setGunAngle(angleDegrees: number) {
    // Convert gun angle to radians and use it to influence camera position
    const angleRad = (angleDegrees * Math.PI) / 180;
    this.targetCameraOffset = angleRad;

    // Add a subtle camera "kick" when shooting
    this.cameraRecoil = 0.15;
  }

  public update(deltaTime: number) {
    this.time += deltaTime;

    // Animate space objects
    this.cubes.forEach((object) => {
      // Check if it's a planet (has orbit properties)
      if ((object as any).orbitSpeed !== undefined) {
        // Planetary orbit
        const orbitSpeed = (object as any).orbitSpeed;
        const orbitRadius = (object as any).orbitRadius;
        (object as any).orbitAngle += orbitSpeed * deltaTime;

        object.position.x = Math.cos((object as any).orbitAngle) * orbitRadius;
        object.position.z = Math.sin((object as any).orbitAngle) * orbitRadius;
        object.position.y = (object as any).initialY + Math.sin(this.time * 0.2) * 0.5;

        // Rotate planet on its axis
        if ((object as any).rotationSpeed) {
          object.rotation.y += (object as any).rotationSpeed.y;
        }
      }
      // Asteroids (have drift and rotation)
      else if ((object as any).driftSpeed !== undefined) {
        const driftSpeed = (object as any).driftSpeed;
        object.position.x += driftSpeed.x * deltaTime;
        object.position.y += driftSpeed.y * deltaTime;
        object.position.z += driftSpeed.z * deltaTime;

        // Wrap around if they drift too far
        if (Math.abs(object.position.x) > 50) object.position.x *= -0.9;
        if (Math.abs(object.position.y) > 30) object.position.y *= -0.9;
        if (Math.abs(object.position.z) > 30) object.position.z *= -0.9;

        // Rotation
        const rotSpeed = (object as any).rotationSpeed;
        object.rotation.x += rotSpeed.x;
        object.rotation.y += rotSpeed.y;
        object.rotation.z += rotSpeed.z;
      }
    });

    // Smoothly interpolate camera offset towards target
    const lerpSpeed = 2.0;
    this.currentCameraOffset += (this.targetCameraOffset - this.currentCameraOffset) * lerpSpeed * deltaTime;

    // Decay camera recoil
    this.cameraRecoil *= Math.max(0, 1 - deltaTime * 8);

    // Pure horizontal pan - extract horizontal component from gun angle
    // Gun pointing right = positive X, gun pointing left = negative X
    const horizontalComponent = Math.cos(this.currentCameraOffset) * 6;

    // Camera slides purely left-right on a rail (no arc, no curves)
    this.camera.position.x = horizontalComponent + Math.sin(this.time * 0.1) * 1;
    this.camera.position.y = 8 + Math.sin(this.time * 0.05) * 1;
    this.camera.position.z = 25 + this.cameraRecoil * 2; // Fixed depth, slight recoil pushback

    // Always look at center
    this.camera.lookAt(0, 0, 0);
  }

  public render() {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    // Clean up resources
    this.cubes.forEach(cube => {
      cube.geometry.dispose();
      (cube.material as THREE.Material).dispose();
    });
    this.renderer.dispose();
  }
}
