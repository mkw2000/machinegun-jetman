import * as THREE from 'three';

export class ThreeScene {
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private time: number = 0;
  private water!: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement) {
    // Create scene with transparent background
    this.scene = new THREE.Scene();

    // Create orthographic camera to match Kaplay's 2D coordinate system
    const aspect = window.innerWidth / window.innerHeight;
    const viewHeight = 720; // Match Kaplay height
    const viewWidth = viewHeight * aspect;

    this.camera = new THREE.OrthographicCamera(
      -viewWidth / 2,
      viewWidth / 2,
      viewHeight / 2,
      -viewHeight / 2,
      0.1,
      1000
    );
    this.camera.position.z = 10;

    // Create renderer with transparency
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setClearColor(0x000000, 0); // Fully transparent

    // Add lighting for water
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
    dirLight.position.set(100, 100, 50);
    this.scene.add(dirLight);

    // Create animated water
    this.createWater();

    // Handle window resize
    window.addEventListener('resize', () => this.onWindowResize());
  }

  private createWater() {
    // Create water plane with lots of vertices for wave animation
    const waterGeometry = new THREE.PlaneGeometry(2000, 200, 100, 30);
    const waterMaterial = new THREE.MeshPhongMaterial({
      color: 0x0066cc, // Ocean blue
      shininess: 100,
      specular: 0x99ccff,
      side: THREE.DoubleSide,
    });

    this.water = new THREE.Mesh(waterGeometry, waterMaterial);
    this.water.position.y = -280; // Position at bottom of screen (720/2 - 80 = 280)
    this.water.position.z = 0;
    this.scene.add(this.water);
  }

  private onWindowResize() {
    const aspect = window.innerWidth / window.innerHeight;
    const viewHeight = 720;
    const viewWidth = viewHeight * aspect;

    this.camera.left = -viewWidth / 2;
    this.camera.right = viewWidth / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public setGunAngle(angleDegrees: number) {
    // Not used for water scene
  }

  public update(deltaTime: number) {
    this.time += deltaTime;

    // Animate water waves
    if (this.water) {
      const positions = this.water.geometry.attributes.position;

      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);

        // Create animated wave pattern
        const wave1 = Math.sin(x * 0.01 + this.time * 2) * 8;
        const wave2 = Math.cos(y * 0.015 + this.time * 1.5) * 6;
        const wave3 = Math.sin((x + y) * 0.008 + this.time * 2.5) * 4;

        positions.setZ(i, wave1 + wave2 + wave3);
      }

      positions.needsUpdate = true;
      this.water.geometry.computeVertexNormals();
    }
  }

  public render() {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    if (this.water) {
      this.water.geometry.dispose();
      (this.water.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }

  // Get the water level for collision detection
  public getWaterLevel(): number {
    return -300; // Y position where water surface is (player dies when reaching this Y)
  }
}
