import {
  AmbientLight,
  BufferGeometry,
  BoxGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  HIDDEN_ROWS,
  VISIBLE_ROWS,
  getGhostPiece,
} from "../core/board";
import type { GameSnapshot } from "../core/game";
import { getPieceCells, type Piece, type PieceId } from "../core/pieces";
import { t, type Locale } from "../i18n";
import type { CameraPreset } from "../settings/model";
import type {
  FlashEffect,
  HardDropTrailEffect,
  LockFlashEffect,
  ParticleEffect,
  VisualEffect,
} from "./effects/model";
import {
  DEFAULT_RENDER_SETTINGS,
  type Renderer,
  type RenderSettings,
} from "./renderer";
import { cameraPoseForPreset } from "./three3d/camera";
import {
  cellToWorld,
  effectToWorld,
  type WorldPosition,
} from "./three3d/coordinates";
import {
  settingsColorsToThree,
  type ThreeColorSettings,
} from "./three3d/colors";

const BLOCK_COUNT = BOARD_WIDTH * VISIBLE_ROWS;
const MAX_EFFECT_RINGS = 24;
const FLOATING_TEXT_POOL_SIZE = 16;
const CAMERA_TRANSITION_MS = 400;

interface CameraTransition {
  readonly fromPosition: Vector3;
  readonly toPosition: Vector3;
  readonly fromUp: Vector3;
  readonly toUp: Vector3;
  readonly fromRotationX: number;
  readonly toRotationX: number;
  readonly startedAt: number;
}

export class ThreeDRenderer implements Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly content = new Group();
  private readonly camera = new PerspectiveCamera(42, 1, 0.1, 1000);
  private readonly boxGeometry = new BoxGeometry(0.9, 0.9, 0.5);
  private readonly gridGeometry = new BufferGeometry();
  private readonly planeGeometry = new PlaneGeometry(1, 1);
  private readonly ringGeometry = new TorusGeometry(1, 0.055, 5, 40);
  private readonly blockMaterial = new MeshStandardMaterial({
    roughness: 0.46,
    metalness: 0.02,
  });
  private readonly lockFlashMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  private readonly surfaceMaterial = new MeshStandardMaterial({
    roughness: 0.32,
    metalness: 0.08,
  });
  private readonly ghostMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  private readonly rowMaterial = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
  });
  private readonly sweepMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  private readonly particleMaterial = new MeshBasicMaterial();
  private readonly trailMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  private readonly gridMaterial = new LineBasicMaterial({
    transparent: true,
    opacity: 0.35,
  });
  private readonly panelMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  private readonly flashMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly boardBlocks: InstancedMesh;
  private readonly activeBlocks: InstancedMesh;
  private readonly ghostBlocks: InstancedMesh;
  private readonly heldBlocks: InstancedMesh;
  private readonly nextBlocks: InstancedMesh;
  private readonly surfaceBlocks: InstancedMesh;
  private readonly rowBlocks: InstancedMesh;
  private readonly rowSweeps: InstancedMesh;
  private readonly particles: InstancedMesh;
  private readonly lockFlash: InstancedMesh;
  private readonly hardDropTrail: InstancedMesh;
  private readonly flashPlane: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly ringMeshes: Mesh<TorusGeometry, MeshBasicMaterial>[] = [];
  private readonly textLayer: HTMLDivElement;
  private readonly labels: HTMLDivElement;
  private readonly textNodes: HTMLSpanElement[] = [];
  private readonly holdLabel: HTMLSpanElement;
  private readonly nextLabel: HTMLSpanElement;
  private readonly temporaryObject = new Object3D();
  private readonly temporaryColor = new Color();
  private readonly cameraShake = new Vector3();
  private readonly cameraBasePosition = new Vector3();
  private readonly contextLostHandler: (event: Event) => void;
  private colors: ThreeColorSettings = settingsColorsToThree(
    DEFAULT_RENDER_SETTINGS,
  );
  private settings: RenderSettings = DEFAULT_RENDER_SETTINGS;
  private colorKey = "";
  private labelsLocale: Locale | null = null;
  private canvasLocale: Locale | null = null;
  private cameraPreset: CameraPreset = "front";
  private cameraTransition: CameraTransition | null = null;
  private cameraConfigured = false;
  private disposed = false;
  private contextLost = false;
  private contextFailureReported = false;
  private surfaceCount = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly onWebGLFailure: (error: unknown) => void,
  ) {
    const document = host.ownerDocument;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "three-canvas";
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute(
      "aria-label",
      t(this.settings.locale, "layout.board"),
    );

    try {
      this.renderer = new WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch (error) {
      this.canvas.remove();
      throw new Error("Unable to create a WebGL renderer", { cause: error });
    }

    this.renderer.setPixelRatio(
      Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
    );
    this.host.insertBefore(this.canvas, this.host.querySelector(".overlay"));
    this.contextLostHandler = (event) => {
      event.preventDefault();
      this.contextLost = true;
      this.reportWebGLFailure(new Error("WebGL context was lost"));
    };
    this.canvas.addEventListener("webglcontextlost", this.contextLostHandler);

    this.boardBlocks = this.createInstances(BLOCK_COUNT, this.blockMaterial);
    this.activeBlocks = this.createInstances(4, this.blockMaterial);
    this.ghostBlocks = this.createInstances(4, this.ghostMaterial);
    this.heldBlocks = this.createInstances(4, this.blockMaterial);
    this.nextBlocks = this.createInstances(20, this.blockMaterial);
    this.surfaceBlocks = this.createInstances(
      BLOCK_COUNT + 4 + 4 + 20,
      this.surfaceMaterial,
    );
    this.rowBlocks = this.createInstances(4 * BOARD_WIDTH, this.rowMaterial);
    this.rowSweeps = this.createInstances(4, this.sweepMaterial);
    this.particles = this.createInstances(300, this.particleMaterial);
    this.lockFlash = this.createInstances(4, this.lockFlashMaterial);
    this.hardDropTrail = this.createInstances(4, this.trailMaterial);

    this.scene.background = new Color(this.colors.background);
    this.scene.add(new AmbientLight(0xffffff, 1.55));
    const directional = new DirectionalLight(0xffffff, 2.2);
    directional.position.set(-5, 9, 18);
    this.scene.add(directional);
    this.scene.add(this.content);

    this.addGrid();
    this.addBoardPanel();
    this.addPreviewPanels();
    this.flashPlane = new Mesh(this.planeGeometry, this.flashMaterial);
    this.flashPlane.scale.set(BOARD_WIDTH, VISIBLE_ROWS, 1);
    this.flashPlane.position.set(0, 0, 0.42);
    this.flashPlane.visible = false;
    this.content.add(this.flashPlane);

    for (let index = 0; index < MAX_EFFECT_RINGS; index += 1) {
      const material = new MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const ring = new Mesh(this.ringGeometry, material);
      ring.visible = false;
      this.ringMeshes.push(ring);
      this.content.add(ring);
    }

    this.labels = document.createElement("div");
    this.labels.className = "three-scene-labels";
    this.labels.setAttribute("aria-hidden", "true");
    const holdLabel = document.createElement("span");
    holdLabel.dataset.sceneLabel = "hold";
    const nextLabel = document.createElement("span");
    nextLabel.dataset.sceneLabel = "next";
    this.holdLabel = holdLabel;
    this.nextLabel = nextLabel;
    this.labels.append(holdLabel, nextLabel);
    this.host.append(this.labels);

    this.textLayer = document.createElement("div");
    this.textLayer.className = "three-text-layer";
    this.textLayer.setAttribute("aria-hidden", "true");
    for (let index = 0; index < FLOATING_TEXT_POOL_SIZE; index += 1) {
      const text = document.createElement("span");
      text.className = "three-floating-text";
      text.hidden = true;
      this.textNodes.push(text);
      this.textLayer.append(text);
    }
    this.host.append(this.textLayer);
  }

  resize(): void {
    if (this.disposed) return;
    const bounds = this.canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    this.renderer.setPixelRatio(
      Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
    );
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.configureCamera(this.settings.camera, true);
  }

  render(
    state: GameSnapshot,
    settings: RenderSettings,
    effects: readonly VisualEffect[] = [],
  ): void {
    if (this.disposed) return;
    this.updateColors(settings);
    this.settings = settings;
    if (this.canvasLocale !== settings.locale) {
      this.canvas.setAttribute(
        "aria-label",
        t(settings.locale, "layout.board"),
      );
      this.canvasLocale = settings.locale;
    }
    this.updateLabels(settings.locale);
    if (settings.camera !== this.cameraPreset) {
      this.configureCamera(
        settings.camera,
        !this.cameraConfigured || settings.prefersReducedMotion,
      );
    }

    this.drawBoard(state);
    this.drawPieces(state);
    this.drawEffects(effects);
    this.drawFloatingTexts(effects);
    this.updateCamera(effects);

    try {
      this.renderer.render(this.scene, this.camera);
    } catch (error) {
      this.reportWebGLFailure(error);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener(
      "webglcontextlost",
      this.contextLostHandler,
    );
    this.canvas.remove();
    this.labels.remove();
    this.textLayer.remove();

    this.boxGeometry.dispose();
    this.gridGeometry.dispose();
    this.planeGeometry.dispose();
    this.ringGeometry.dispose();
    this.blockMaterial.dispose();
    this.surfaceMaterial.dispose();
    this.ghostMaterial.dispose();
    this.rowMaterial.dispose();
    this.sweepMaterial.dispose();
    this.particleMaterial.dispose();
    this.trailMaterial.dispose();
    this.gridMaterial.dispose();
    this.panelMaterial.dispose();
    this.flashMaterial.dispose();
    this.lockFlashMaterial.dispose();
    for (const ring of this.ringMeshes) ring.material.dispose();

    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (!this.contextLost) this.renderer.forceContextLoss();
  }

  private createInstances(
    capacity: number,
    material: MeshStandardMaterial | MeshBasicMaterial,
  ): InstancedMesh {
    const instances = new InstancedMesh(this.boxGeometry, material, capacity);
    instances.instanceMatrix.setUsage(DynamicDrawUsage);
    instances.frustumCulled = false;
    this.content.add(instances);
    return instances;
  }

  private addGrid(): void {
    const vertices: number[] = [];
    for (let column = 0; column <= BOARD_WIDTH; column += 1) {
      const x = column - BOARD_WIDTH / 2;
      vertices.push(x, -VISIBLE_ROWS / 2, -0.3, x, VISIBLE_ROWS / 2, -0.3);
    }
    for (let row = 0; row <= VISIBLE_ROWS; row += 1) {
      const y = VISIBLE_ROWS / 2 - row;
      vertices.push(-BOARD_WIDTH / 2, y, -0.3, BOARD_WIDTH / 2, y, -0.3);
    }
    this.gridGeometry.setAttribute(
      "position",
      new Float32BufferAttribute(vertices, 3),
    );
    this.content.add(new LineSegments(this.gridGeometry, this.gridMaterial));
  }

  private addBoardPanel(): void {
    const panel = new Mesh(this.planeGeometry, this.panelMaterial);
    panel.scale.set(BOARD_WIDTH, VISIBLE_ROWS, 1);
    panel.position.set(0, 0, -0.42);
    this.content.add(panel);
  }

  private addPreviewPanels(): void {
    const holdPanel = new Mesh(this.planeGeometry, this.panelMaterial);
    holdPanel.scale.set(4.2, 4, 1);
    holdPanel.position.set(-7.5, 6.7, -0.42);
    this.content.add(holdPanel);

    const nextPanel = new Mesh(this.planeGeometry, this.panelMaterial);
    nextPanel.scale.set(4.2, 19, 1);
    nextPanel.position.set(7.5, 0, -0.42);
    this.content.add(nextPanel);
  }

  private updateColors(settings: RenderSettings): void {
    if (settings === this.settings) return;
    const key = `${settings.backgroundColor}|${settings.gridColor}|${Object.values(settings.pieceColors).join("|")}`;
    if (key === this.colorKey) return;
    this.colorKey = key;
    this.colors = settingsColorsToThree(settings);
    this.scene.background = new Color(this.colors.background);
    this.gridMaterial.color.setHex(this.colors.grid);
    this.panelMaterial.color.setHex(this.colors.grid);
  }

  private drawBoard(state: GameSnapshot): void {
    let count = 0;
    this.surfaceCount = 0;
    for (let row = HIDDEN_ROWS; row < BOARD_HEIGHT; row += 1) {
      for (let column = 0; column < BOARD_WIDTH; column += 1) {
        const id = state.board[row]?.[column];
        if (!id) continue;
        const position = cellToWorld(column, row);
        if (!position) continue;
        this.setInstance(
          this.boardBlocks,
          count,
          position,
          this.colors.pieces[id],
        );
        this.setSurfaceInstance(
          this.surfaceCount,
          position,
          this.colors.pieces[id],
        );
        this.surfaceCount += 1;
        count += 1;
      }
    }
    this.finishInstances(this.boardBlocks, count);
    this.finishInstances(this.surfaceBlocks, this.surfaceCount);
  }

  private drawPieces(state: GameSnapshot): void {
    let activeCount = 0;
    let ghostCount = 0;
    if (state.phase === "playing" && state.active) {
      const ghost = getGhostPiece(state.board, state.active);
      ghostCount = this.addBoardPiece(this.ghostBlocks, ghost, -0.14);
      activeCount = this.addBoardPiece(this.activeBlocks, state.active, 0.08);
      this.surfaceCount += this.addBoardSurfaces(state.active, 0.08);
    }
    this.finishInstances(this.ghostBlocks, ghostCount);
    this.finishInstances(this.activeBlocks, activeCount);

    const holdCount = state.held
      ? this.addPreviewPiece(this.heldBlocks, state.held, -7.5, 6.7, 0.12)
      : 0;
    if (state.held) {
      this.surfaceCount += this.addPreviewSurfaces(
        state.held,
        -7.5,
        6.7,
        0.12,
        this.surfaceCount,
      );
    }
    this.finishInstances(this.heldBlocks, holdCount);

    let nextCount = 0;
    for (let index = 0; index < Math.min(state.next.length, 5); index += 1) {
      const id = state.next[index];
      if (!id) continue;
      const centerY = 7.1 - index * 3.5;
      this.surfaceCount += this.addPreviewSurfaces(
        id,
        7.5,
        centerY,
        0.12,
        this.surfaceCount,
      );
      nextCount = this.addPreviewPiece(
        this.nextBlocks,
        id,
        7.5,
        centerY,
        0.12,
        nextCount,
      );
    }
    this.finishInstances(this.nextBlocks, nextCount);
    this.finishInstances(this.surfaceBlocks, this.surfaceCount);
  }

  private addBoardPiece(mesh: InstancedMesh, piece: Piece, z: number): number {
    let count = 0;
    for (const cell of getPieceCells(piece)) {
      const position = cellToWorld(cell.x, cell.y, z);
      if (!position) continue;
      this.setInstance(mesh, count, position, this.colors.pieces[piece.id]);
      count += 1;
    }
    return count;
  }

  private addPreviewPiece(
    mesh: InstancedMesh,
    id: PieceId,
    centerX: number,
    centerY: number,
    z: number,
    startIndex = 0,
  ): number {
    const cells = getPieceCells({ id, rotation: 0, x: 0, y: 0 });
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const cell of cells) {
      minX = Math.min(minX, cell.x);
      maxX = Math.max(maxX, cell.x);
      minY = Math.min(minY, cell.y);
      maxY = Math.max(maxY, cell.y);
    }
    let count = startIndex;
    for (const cell of cells) {
      const position = {
        x: centerX + cell.x - (minX + maxX) / 2,
        y: centerY - cell.y + (minY + maxY) / 2,
        z,
      };
      this.setInstance(mesh, count, position, this.colors.pieces[id]);
      count += 1;
    }
    return count;
  }

  private addBoardSurfaces(piece: Piece, z: number): number {
    let count = 0;
    for (const cell of getPieceCells(piece)) {
      const position = cellToWorld(cell.x, cell.y, z);
      if (!position) continue;
      this.setSurfaceInstance(
        this.surfaceCount + count,
        position,
        this.colors.pieces[piece.id],
      );
      count += 1;
    }
    return count;
  }

  private addPreviewSurfaces(
    id: PieceId,
    centerX: number,
    centerY: number,
    z: number,
    startIndex: number,
  ): number {
    const cells = getPieceCells({ id, rotation: 0, x: 0, y: 0 });
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const cell of cells) {
      minX = Math.min(minX, cell.x);
      maxX = Math.max(maxX, cell.x);
      minY = Math.min(minY, cell.y);
      maxY = Math.max(maxY, cell.y);
    }
    let count = 0;
    for (const cell of cells) {
      this.setSurfaceInstance(
        startIndex + count,
        {
          x: centerX + cell.x - (minX + maxX) / 2,
          y: centerY - cell.y + (minY + maxY) / 2,
          z,
        },
        this.colors.pieces[id],
      );
      count += 1;
    }
    return count;
  }

  private drawEffects(effects: readonly VisualEffect[]): void {
    let rowCount = 0;
    let sweepCount = 0;
    let particleCount = 0;
    let lockCount = 0;
    let trailCount = 0;
    let dissolveOpacity = 0;
    let flash: FlashEffect | null = null;
    for (const ring of this.ringMeshes) ring.visible = false;
    let ringCount = 0;

    for (const effect of effects) {
      if (effect.type === "rowDissolve") {
        const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
        dissolveOpacity = Math.max(dissolveOpacity, 1 - progress);
        for (const row of effect.rows) {
          const firstPosition = cellToWorld(0, row.row, 0.34);
          if (!firstPosition) continue;
          for (let column = 0; column < row.cells.length; column += 1) {
            const id = row.cells[column];
            if (!id) continue;
            const position = cellToWorld(column, row.row, 0.34);
            if (!position) continue;
            this.setInstance(
              this.rowBlocks,
              rowCount,
              position,
              this.colors.pieces[id],
            );
            rowCount += 1;
          }
          if (!effect.smoothOnly && sweepCount < 4) {
            const x =
              -BOARD_WIDTH / 2 +
              progress * BOARD_WIDTH +
              (progress < 1 ? 0 : -0.01);
            this.setInstance(
              this.rowSweeps,
              sweepCount,
              { x, y: firstPosition.y, z: 0.42 },
              this.colors.pieces[effect.pieceId],
              0.65,
              0.14,
              0.12,
            );
            sweepCount += 1;
          }
        }
      } else if (effect.type === "flash") {
        flash = effect;
      } else if (effect.type === "particle") {
        particleCount = this.addParticle(effect, particleCount);
      } else if (effect.type === "wave" || effect.type === "ring") {
        const elapsed =
          effect.type === "ring"
            ? effect.elapsedMs - effect.delayMs
            : effect.elapsedMs;
        if (elapsed < 0 || ringCount >= MAX_EFFECT_RINGS) continue;
        const progress = Math.min(1, elapsed / effect.durationMs);
        const ring = this.ringMeshes[ringCount];
        if (!ring) continue;
        const position = effectToWorld(effect.x, effect.y, 0.48);
        const radius =
          effect.type === "wave"
            ? progress * BOARD_WIDTH * 0.65
            : progress * BOARD_WIDTH * effect.radiusScale;
        ring.position.set(position.x, position.y, position.z);
        ring.scale.setScalar(Math.max(0.001, radius));
        ring.material.color.setHex(this.colors.pieces[effect.pieceId]);
        ring.material.opacity = 1 - progress;
        ring.visible = true;
        ringCount += 1;
      } else if (effect.type === "lockFlash") {
        lockCount = this.addLockFlash(effect, lockCount);
      } else if (effect.type === "hardDropTrail") {
        trailCount = this.addTrail(effect, trailCount);
      }
    }

    this.finishInstances(this.rowBlocks, rowCount);
    this.rowMaterial.opacity = dissolveOpacity;
    this.finishInstances(this.rowSweeps, sweepCount);
    this.finishInstances(this.particles, particleCount);
    this.finishInstances(this.lockFlash, lockCount);
    this.finishInstances(this.hardDropTrail, trailCount);

    this.flashPlane.visible = flash !== null;
    if (flash) {
      const progress = Math.min(1, flash.elapsedMs / flash.durationMs);
      this.flashMaterial.color.setHex(this.colors.pieces[flash.pieceId]);
      this.flashMaterial.opacity =
        Math.sin(progress * Math.PI) * flash.strength;
    } else {
      this.flashMaterial.opacity = 0;
    }
  }

  private addParticle(effect: ParticleEffect, index: number): number {
    if (index >= 300) return index;
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    const position = effectToWorld(effect.x, effect.y, 0.52);
    this.setInstance(
      this.particles,
      index,
      position,
      this.colors.pieces[effect.pieceId],
      effect.size * 20,
      effect.size * 20,
      0.18,
      Math.max(0.06, 1 - progress),
    );
    return index + 1;
  }

  private addLockFlash(effect: LockFlashEffect, startIndex: number): number {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    let count = startIndex;
    for (const cell of getPieceCells(effect.piece)) {
      const position = cellToWorld(cell.x, cell.y, 0.38);
      if (!position || count >= 4) continue;
      this.setInstance(
        this.lockFlash,
        count,
        position,
        this.colors.pieces[effect.piece.id],
        1,
        1,
        0.2,
        Math.sin(progress * Math.PI),
      );
      count += 1;
    }
    this.flashMaterial.opacity = Math.max(
      this.flashMaterial.opacity,
      Math.sin(progress * Math.PI) * 0.45,
    );
    return count;
  }

  private addTrail(effect: HardDropTrailEffect, startIndex: number): number {
    const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
    let count = startIndex;
    for (const cell of getPieceCells(effect.piece)) {
      if (count >= 4) break;
      const top = cellToWorld(cell.x, cell.y, 0.3);
      if (!top) continue;
      const end = cellToWorld(cell.x, cell.y + effect.distance, 0.3);
      if (!end) continue;
      const length = Math.abs(top.y - end.y);
      if (length < 0.1) continue;
      this.setInstance(
        this.hardDropTrail,
        count,
        { x: top.x, y: (top.y + end.y) / 2, z: 0.31 },
        this.colors.pieces[effect.piece.id],
        0.12,
        length,
        0.1,
        1 - progress,
      );
      count += 1;
    }
    return count;
  }

  private drawFloatingTexts(effects: readonly VisualEffect[]): void {
    let index = 0;
    for (const effect of effects) {
      if (effect.type !== "floatingText") continue;
      const node = this.textNodes[index];
      if (!node) break;
      const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
      const top = ((effect.y + 1) / (VISIBLE_ROWS + 2)) * 100;
      const text = t(this.settings.locale, effect.key, effect.values);
      if (node.textContent !== text) node.textContent = text;
      node.style.top = `${top - progress * 3}%`;
      node.style.opacity = String(Math.min(1, (1 - progress) * 1.6));
      node.style.fontSize = `${Math.max(13, effect.scale * 18)}px`;
      node.style.color = `#${this.colors.pieces[effect.pieceId].toString(16).padStart(6, "0")}`;
      node.hidden = false;
      index += 1;
    }
    while (index < this.textNodes.length) {
      const node = this.textNodes[index];
      if (!node) break;
      node.hidden = true;
      node.textContent = "";
      index += 1;
    }
  }

  private updateLabels(locale: RenderSettings["locale"]): void {
    if (this.labelsLocale === locale) return;
    this.holdLabel.textContent = t(locale, "preview.hold");
    this.nextLabel.textContent = t(locale, "preview.next");
    this.labelsLocale = locale;
  }

  private updateCamera(effects: readonly VisualEffect[]): void {
    const transition = this.cameraTransition;
    if (transition) {
      const progress = Math.min(
        1,
        (performance.now() - transition.startedAt) / CAMERA_TRANSITION_MS,
      );
      const eased = progress * progress * (3 - 2 * progress);
      this.cameraBasePosition.lerpVectors(
        transition.fromPosition,
        transition.toPosition,
        eased,
      );
      this.camera.up
        .lerpVectors(transition.fromUp, transition.toUp, eased)
        .normalize();
      this.content.rotation.x =
        transition.fromRotationX +
        (transition.toRotationX - transition.fromRotationX) * eased;
      if (progress === 1) this.cameraTransition = null;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (!this.settings.prefersReducedMotion) {
      for (const effect of effects) {
        if (effect.type !== "shake") continue;
        const progress = Math.min(1, effect.elapsedMs / effect.durationMs);
        const envelope = 1 - progress;
        shakeX +=
          Math.sin(effect.elapsedMs * 0.075) * effect.amplitude * envelope;
        shakeY +=
          Math.cos(effect.elapsedMs * 0.0975) *
          effect.amplitude *
          0.55 *
          envelope;
      }
    }
    this.cameraShake.set(shakeX * 0.035, shakeY * 0.035, 0);
    this.camera.position.copy(this.cameraBasePosition).add(this.cameraShake);
    this.camera.lookAt(0, 0, 0);
  }

  private configureCamera(preset: CameraPreset, immediate: boolean): void {
    this.cameraPreset = preset;
    const pose = cameraPoseForPreset(preset, this.camera.aspect);
    const targetPosition = new Vector3(
      pose.position.x,
      pose.position.y,
      pose.position.z,
    );
    const targetUp = new Vector3(pose.up.x, pose.up.y, pose.up.z);
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();

    if (
      immediate ||
      !this.cameraConfigured ||
      this.settings.prefersReducedMotion
    ) {
      this.cameraBasePosition.copy(targetPosition);
      this.camera.position.copy(targetPosition);
      this.camera.up.copy(targetUp);
      this.content.rotation.x = pose.contentRotationX;
      this.cameraTransition = null;
      this.cameraConfigured = true;
      this.camera.lookAt(0, 0, 0);
      return;
    }

    this.cameraTransition = {
      fromPosition: this.cameraBasePosition.clone(),
      toPosition: targetPosition,
      fromUp: this.camera.up.clone(),
      toUp: targetUp,
      fromRotationX: this.content.rotation.x,
      toRotationX: pose.contentRotationX,
      startedAt: performance.now(),
    };
    this.cameraConfigured = true;
  }

  private setInstance(
    mesh: InstancedMesh,
    index: number,
    position: WorldPosition,
    color: number,
    scaleX = 1,
    scaleY = 1,
    scaleZ = 1,
    brightness = 1,
    zOffset = 0,
  ): void {
    this.temporaryObject.position.set(
      position.x,
      position.y,
      position.z + zOffset,
    );
    this.temporaryObject.rotation.set(0, 0, 0);
    this.temporaryObject.scale.set(scaleX, scaleY, scaleZ);
    this.temporaryObject.updateMatrix();
    mesh.setMatrixAt(index, this.temporaryObject.matrix);
    this.temporaryColor.setHex(color).multiplyScalar(brightness);
    mesh.setColorAt(index, this.temporaryColor);
  }

  private setSurfaceInstance(
    index: number,
    position: WorldPosition,
    color: number,
  ): void {
    this.setInstance(
      this.surfaceBlocks,
      index,
      position,
      color,
      0.82,
      0.82,
      0.12,
      1.16,
      0.28,
    );
  }

  private finishInstances(mesh: InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private reportWebGLFailure(error: unknown): void {
    if (this.contextFailureReported || this.disposed) return;
    this.contextFailureReported = true;
    this.onWebGLFailure(error);
  }
}
