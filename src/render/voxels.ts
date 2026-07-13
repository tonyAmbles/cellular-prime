import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type ColorMode = 'state' | 'age';

const PRIME_COLOR = new THREE.Color('#ff4fd8');
const AGE_LUT_SIZE = 128;

/**
 * Renders the CA grid as an InstancedMesh of small cubes, one per live cell,
 * with per-instance color by state (decay fade) or age (hue ramp).
 */
export class VoxelView {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private mesh: THREE.InstancedMesh | null = null;
  private boundsBox: THREE.LineSegments | null = null;
  private size = 0;

  private stateLut: Float32Array = new Float32Array(0);
  private stateLutStates = 0;
  private ageLut: Float32Array;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b0e14');

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1, 1.4, 0.8);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.5);
    fill.position.set(-1, -0.6, -1);
    this.scene.add(fill);

    // Age LUT: cool cyan for newborns ramping to warm orange/red with age.
    this.ageLut = new Float32Array(AGE_LUT_SIZE * 3);
    const c = new THREE.Color();
    for (let a = 0; a < AGE_LUT_SIZE; a++) {
      const t = Math.min(1, a / 40);
      c.setHSL(0.55 - 0.55 * t, 0.85, 0.42 + 0.2 * t);
      this.ageLut[a * 3] = c.r;
      this.ageLut[a * 3 + 1] = c.g;
      this.ageLut[a * 3 + 2] = c.b;
    }

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
  }

  handleResize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** (Re)build instancing buffers and bounds for a grid of side n. */
  setGridSize(n: number): void {
    if (n === this.size) return;
    this.size = n;

    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }
    const geo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
    const mat = new THREE.MeshLambertMaterial();
    const capacity = n * n * n;
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    );
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    if (this.boundsBox) {
      this.scene.remove(this.boundsBox);
      this.boundsBox.geometry.dispose();
      (this.boundsBox.material as THREE.Material).dispose();
    }
    const boxGeo = new THREE.BoxGeometry(n, n, n);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    this.boundsBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x2e3a52 })
    );
    this.scene.add(this.boundsBox);

    this.camera.position.set(n * 1.15, n * 0.95, n * 1.5);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  private buildStateLut(states: number): void {
    if (this.stateLutStates === states) return;
    this.stateLutStates = states;
    this.stateLut = new Float32Array(states * 3);
    const alive = new THREE.Color('#4dd2ff');
    const dyingHot = new THREE.Color('#ff9040');
    const dyingCold = new THREE.Color('#2a1050');
    const c = new THREE.Color();
    const max = states - 1;
    for (let s = 1; s <= max; s++) {
      if (s === max) c.copy(alive);
      else if (max <= 1) c.copy(alive);
      else c.lerpColors(dyingCold, dyingHot, (s - 1) / Math.max(1, max - 2 || 1));
      this.stateLut[s * 3] = c.r;
      this.stateLut[s * 3 + 1] = c.g;
      this.stateLut[s * 3 + 2] = c.b;
    }
  }

  /**
   * Rebuild instance transforms/colors from the CA state.
   * `primeFlags`, when given, recolors cells whose linear index is prime.
   */
  update(
    cells: Uint8Array,
    age: Uint16Array,
    states: number,
    colorMode: ColorMode,
    primeFlags: Uint8Array | null
  ): void {
    const mesh = this.mesh;
    if (!mesh) return;
    this.buildStateLut(states);
    const n = this.size;
    const half = (n - 1) / 2;
    const mArr = mesh.instanceMatrix.array as Float32Array;
    const cArr = mesh.instanceColor!.array as Float32Array;
    const stateLut = this.stateLut;
    const ageLut = this.ageLut;

    let count = 0;
    let i = 0;
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++, i++) {
          const s = cells[i];
          if (s === 0) continue;
          const mBase = count * 16;
          // Identity rotation/scale + translation.
          mArr[mBase] = 1; mArr[mBase + 1] = 0; mArr[mBase + 2] = 0; mArr[mBase + 3] = 0;
          mArr[mBase + 4] = 0; mArr[mBase + 5] = 1; mArr[mBase + 6] = 0; mArr[mBase + 7] = 0;
          mArr[mBase + 8] = 0; mArr[mBase + 9] = 0; mArr[mBase + 10] = 1; mArr[mBase + 11] = 0;
          mArr[mBase + 12] = x - half;
          mArr[mBase + 13] = y - half;
          mArr[mBase + 14] = z - half;
          mArr[mBase + 15] = 1;

          const cBase = count * 3;
          if (primeFlags && primeFlags[i]) {
            cArr[cBase] = PRIME_COLOR.r;
            cArr[cBase + 1] = PRIME_COLOR.g;
            cArr[cBase + 2] = PRIME_COLOR.b;
          } else if (colorMode === 'age') {
            const a = Math.min(age[i], AGE_LUT_SIZE - 1) * 3;
            cArr[cBase] = ageLut[a];
            cArr[cBase + 1] = ageLut[a + 1];
            cArr[cBase + 2] = ageLut[a + 2];
          } else {
            const sBase = s * 3;
            cArr[cBase] = stateLut[sBase];
            cArr[cBase + 1] = stateLut[sBase + 1];
            cArr[cBase + 2] = stateLut[sBase + 2];
          }
          count++;
        }
      }
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }

  renderFrame(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
