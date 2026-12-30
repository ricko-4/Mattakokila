import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { TensegrityAssembly, PressResponseState } from '../engine/tensegrity';
import { MattakokilaSynth } from '../audio/synthEngine';
import { createProceduralTextures } from './textures';
import { buildMattakokilaScene, BuiltMattakokila } from './buildMattakokila';

export type CameraPresetId = 'hero' | 'iso' | 'front' | 'end' | 'hub';
export type InteractionMode = 'play' | 'press' | 'orbit';

interface MattakokilaViewportProps {
  assembly: TensegrityAssembly;
  pressState: PressResponseState;
  synth: MattakokilaSynth;
  sustainOn: boolean;
  freezeOn: boolean;
  proMode: boolean;
  isDay?: boolean;
  isLanding?: boolean;
  transparentBg?: boolean;
  arOverlay?: boolean;
  viewLocked?: boolean;
  mode: InteractionMode;
  selectedHub: number;
  cameraPreset: CameraPresetId;
  cameraTrigger: number;
  onPluckWire: (wireIndex: number, velocity?: number) => void;
  onSelectHub: (hubIndex: number) => void;
  onPressForceChange: (forceN: number) => void;
  onActiveVoicesChange?: (count: number) => void;
}

function getCameraGoal(
  preset: CameraPresetId,
  assembly: TensegrityAssembly,
  selectedHub: number
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const halfLen = assembly.lengthM * 0.5;
  const distScale = Math.max(1.0, assembly.lengthM / 1.836);

  if (preset === 'hero') {
    // Centered ultra-minimalist hero backdrop composition
    return {
      pos: new THREE.Vector3(-0.18 * distScale, 0.50 * Math.pow(distScale, 0.45), 3.05 * distScale),
      target: new THREE.Vector3(0, 0.28, 0),
    };
  }
  if (preset === 'front') {
    return {
      pos: new THREE.Vector3(0, 0.42, 2.38 * distScale),
      target: new THREE.Vector3(0, 0.30, 0),
    };
  }
  if (preset === 'end') {
    return {
      pos: new THREE.Vector3(-halfLen - 0.85, 0.54, 0.14),
      target: new THREE.Vector3(0, 0.38, 0),
    };
  }
  if (preset === 'hub') {
    const h = assembly.hubs[selectedHub] || assembly.hubs[Math.floor(assembly.hubs.length / 2)];
    const hp = h.restPos;
    return {
      pos: new THREE.Vector3(hp.x - 0.36, hp.y + 0.24, hp.z + 0.52),
      target: new THREE.Vector3(hp.x, hp.y, hp.z),
    };
  }
  // Balanced centered 3/4 isometric studio view with clean dock clearance
  return {
    pos: new THREE.Vector3(-1.38 * distScale, 0.78 * Math.pow(distScale, 0.5), 2.36 * distScale),
    target: new THREE.Vector3(0, 0.22, 0),
  };
}

export default function MattakokilaViewport({
  assembly,
  pressState,
  synth,
  sustainOn,
  freezeOn,
  proMode,
  isDay = false,
  isLanding = false,
  transparentBg = false,
  arOverlay = false,
  viewLocked = false,
  mode,
  selectedHub,
  cameraPreset,
  cameraTrigger,
  onPluckWire,
  onSelectHub,
  onPressForceChange,
  onActiveVoicesChange,
}: MattakokilaViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store latest props in refs so WebGLRenderer mounts once and never tears down on HUD updates
  const propsRef = useRef({
    assembly,
    pressState,
    synth,
    sustainOn,
    freezeOn,
    proMode,
    isDay,
    viewLocked,
    mode,
    selectedHub,
    onPluckWire,
    onSelectHub,
    onPressForceChange,
    onActiveVoicesChange,
  });
  propsRef.current = {
    assembly,
    pressState,
    synth,
    sustainOn,
    freezeOn,
    proMode,
    isDay,
    viewLocked,
    mode,
    selectedHub,
    onPluckWire,
    onSelectHub,
    onPressForceChange,
    onActiveVoicesChange,
  };

  const rebuildRef = useRef<((asm: TensegrityAssembly) => void) | null>(null);
  const applyThemeRef = useRef<((pro: boolean, day?: boolean) => void) | null>(null);
  const applyLockRef = useRef<((locked: boolean) => void) | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const camTransitionRef = useRef<{
    active: boolean;
    goalPos: THREE.Vector3;
    goalTarget: THREE.Vector3;
  }>({
    active: false,
    goalPos: new THREE.Vector3(-1.42, 0.96, 1.82),
    goalTarget: new THREE.Vector3(0.06, 0.34, 0),
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL detection from GPU renderer string (never user agent)
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !arOverlay,
      alpha: transparentBg || arOverlay,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    if (transparentBg || arOverlay) {
      renderer.setClearColor(0x000000, 0);
    }
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : arOverlay ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && !arOverlay;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('data-testid', 'mattakokila-canvas');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050910');
    scene.fog = new THREE.FogExp2('#050910', 0.19);

    // Mandatory Studio PMREM Environment Reflection so brass & steel hubs shine warmly
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 45);
    const initGoal = getCameraGoal(
      isLanding ? 'hero' : 'iso',
      propsRef.current.assembly,
      propsRef.current.selectedHub
    );
    camera.position.copy(initGoal.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initGoal.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.36;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = false;
    controls.enableRotate = !propsRef.current.viewLocked;
    controls.enablePan = !propsRef.current.viewLocked;
    controls.enableZoom = !propsRef.current.viewLocked;
    controls.update();

    applyLockRef.current = (locked: boolean) => {
      controls.enableRotate = !locked;
      controls.enablePan = !locked;
      controls.enableZoom = !locked;
      controls.enabled = !locked;
      if (locked) {
        camTransitionRef.current.active = false;
      }
    };

    // Cancel camera preset transitions immediately when user grabs the orbit controls
    controls.addEventListener('start', () => {
      camTransitionRef.current.active = false;
    });

    // Studio 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight('#7ba4d4', '#1d1610', 0.52);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffe4b8', 2.25);
    keyLight.position.set(2.4, 4.2, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      const d = 3.6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#8bb5e8', 1.05);
    rimLight.position.set(-2.8, 2.2, -3.4);
    scene.add(rimLight);

    // Subtle warm bounce glow under the instrument so bottom brass hubs catch highlights
    const underLight = new THREE.DirectionalLight('#ffbe6b', 0.42);
    underLight.position.set(0, -1, 1.5);
    scene.add(underLight);

    // Local warm golden aura light active in Day mode to give brass & wires rich gold shimmer on white
    const dayGoldLight = new THREE.PointLight('#ffaa1d', 0, 5.5, 1.4);
    dayGoldLight.position.set(0, 0.72, 0.95);
    scene.add(dayGoldLight);

    // Textures & studio perspective grid floor (Engineering mode) + warm bronze horizon floor (Pro mode)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    const floorGeo = new THREE.PlaneGeometry(34, 34);
    const engFloorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.floorGrid,
      roughness: 0.95,
      metalness: 0.05,
      envMapIntensity: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const engFloorMesh = new THREE.Mesh(floorGeo, engFloorMat);
    engFloorMesh.rotation.x = -Math.PI / 2;
    engFloorMesh.position.y = 0;
    engFloorMesh.receiveShadow = true;
    engFloorMesh.visible = false;
    scene.add(engFloorMesh);

    // Subtle soft warm golden sheen pool right beneath the instrument in pure obsidian Pro Mode
    const sheenGeo = new THREE.PlaneGeometry(3.4, 1.45);
    const sheenMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      color: '#c99748',
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sheenMesh = new THREE.Mesh(sheenGeo, sheenMat);
    sheenMesh.rotation.x = -Math.PI / 2;
    sheenMesh.position.set(0, 0.002, 0);
    sheenMesh.visible = true;
    scene.add(sheenMesh);

    // Optional GPU-only UnrealBloomPass matching incandescent string glow (disabled for transparent alpha hero)
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl && !transparentBg && !arOverlay) {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(width, height),
          0.56,
          0.42,
          0.74
        );
        composer.addPass(bloomPass);
      } catch {
        composer = null;
      }
    }

    // Build initial Mattakokilā assembly
    let built: BuiltMattakokila = buildMattakokilaScene(
      propsRef.current.assembly,
      textures,
      !isSoftwareGl && !arOverlay
    );
    scene.add(built.root);

    function applyStudioTheme(pro: boolean, day = propsRef.current.isDay, shouldRender = true): void {
      if (transparentBg || arOverlay) {
        // Genuine transparent canvas so the 3D instrument floats cleanly over typography or live camera
        scene.background = null;
        scene.fog = null;
        renderer.setClearColor(0x000000, 0);
        engFloorMesh.visible = false;
        sheenMesh.visible = false;
        if (arOverlay) {
          // Pure 3D object only over live webcam — balanced studio reflections, no floor sheen
          renderer.toneMappingExposure = 1.24;
          hemiLight.color.set('#fff4de');
          hemiLight.groundColor.set('#221b12');
          hemiLight.intensity = 0.85;
          keyLight.color.set('#ffeac2');
          keyLight.intensity = 2.9;
          rimLight.color.set('#ffd99e');
          rimLight.intensity = 2.4;
          underLight.color.set('#ffc975');
          underLight.intensity = 0.85;
          dayGoldLight.intensity = 0.9;
          sheenMesh.visible = false;
        } else if (day) {
          renderer.toneMappingExposure = 0.98;
          hemiLight.color.set('#fffcf5');
          hemiLight.groundColor.set('#c4a97a');
          hemiLight.intensity = 1.05;
          keyLight.color.set('#fff1cf');
          keyLight.intensity = 2.25;
          rimLight.color.set('#ffd98a');
          rimLight.intensity = 1.25;
          underLight.color.set('#ffbe4a');
          underLight.intensity = 0.85;
          dayGoldLight.intensity = 2.0;
          sheenMesh.visible = true;
          sheenMat.blending = THREE.NormalBlending;
          sheenMat.color.set('#e59d1a');
          sheenMat.opacity = 0.14;
          sheenMat.needsUpdate = true;
        } else {
          renderer.toneMappingExposure = 1.22;
          hemiLight.color.set('#f5dfb8');
          hemiLight.groundColor.set('#141210');
          hemiLight.intensity = 0.65;
          keyLight.color.set('#ffe8be');
          keyLight.intensity = 2.85;
          rimLight.color.set('#ffd99e');
          rimLight.intensity = 2.3;
          underLight.color.set('#ffc975');
          underLight.intensity = 0.72;
          dayGoldLight.intensity = 0;
          sheenMesh.visible = false;
          sheenMat.blending = THREE.AdditiveBlending;
          sheenMat.color.set('#c99748');
          sheenMat.opacity = 0.14;
          sheenMat.needsUpdate = true;
        }
      } else if (day) {
        // Pure seamless Apple studio canvas in Day mode with warm golden floor glow (no bloom whiteout on real GPUs)
        const dayBg = isLanding ? '#ffffff' : '#f5f5f7';
        scene.background = new THREE.Color(dayBg);
        scene.fog = null;
        renderer.toneMappingExposure = 0.96;
        engFloorMesh.visible = false;
        sheenMesh.visible = true;
        sheenMat.blending = THREE.NormalBlending;
        sheenMat.color.set('#e59d1a');
        sheenMat.opacity = 0.16;
        sheenMat.needsUpdate = true;
        hemiLight.color.set('#fffcf5');
        hemiLight.groundColor.set('#c4a97a');
        hemiLight.intensity = 1.05;
        keyLight.color.set('#fff1cf');
        keyLight.intensity = 2.2;
        rimLight.color.set('#ffd98a');
        rimLight.intensity = 1.25;
        underLight.color.set('#ffbe4a');
        underLight.intensity = 0.85;
        dayGoldLight.intensity = 2.0;
      } else if (pro) {
        // Sleek obsidian studio matching the attached Apple Vision Pro layout
        const nightBg = isLanding ? '#080a0c' : '#050608';
        scene.background = new THREE.Color(nightBg);
        scene.fog = new THREE.FogExp2(nightBg, 0.10);
        renderer.toneMappingExposure = 1.15;
        engFloorMesh.visible = false;
        sheenMesh.visible = true;
        sheenMat.blending = THREE.AdditiveBlending;
        sheenMat.color.set('#c99748');
        sheenMat.opacity = 0.14;
        sheenMat.needsUpdate = true;
        dayGoldLight.intensity = 0;
        hemiLight.color.set('#f5dfb8');
        hemiLight.groundColor.set('#080706');
        hemiLight.intensity = 0.45;
        keyLight.color.set('#ffe8be');
        keyLight.intensity = 2.75;
        rimLight.color.set('#ffd99e');
        rimLight.intensity = 2.1;
        underLight.color.set('#ffc975');
        underLight.intensity = 0.65;
      } else {
        scene.background = new THREE.Color('#050910');
        scene.fog = new THREE.FogExp2('#050910', 0.16);
        renderer.toneMappingExposure = 1.12;
        engFloorMesh.visible = true;
        sheenMesh.visible = false;
        dayGoldLight.intensity = 0;
        hemiLight.color.set('#7ba4d4');
        hemiLight.groundColor.set('#1d1610');
        hemiLight.intensity = 0.55;
        keyLight.color.set('#ffe4b8');
        keyLight.intensity = 2.25;
        rimLight.color.set('#8bb5e8');
        rimLight.intensity = 1.05;
        underLight.color.set('#ffbe6b');
        underLight.intensity = 0.42;
      }
      renderer.domElement.setAttribute(
        'data-scene-theme',
        day ? 'day' : pro ? 'professional' : 'engineering'
      );
      built.applyTheme(pro, day);
      built.updateDynamicState(
        propsRef.current.assembly,
        propsRef.current.pressState,
        propsRef.current.synth.wireEnergies,
        propsRef.current.synth.wirePhases,
        propsRef.current.synth.wireFrozen,
        propsRef.current.sustainOn,
        14,
        propsRef.current.mode === 'press',
        propsRef.current.selectedHub,
        pro,
        day
      );
      if (shouldRender) requestRender();
    }

    applyThemeRef.current = applyStudioTheme;
    applyStudioTheme(propsRef.current.proMode, propsRef.current.isDay, false);

    // Expose rebuild function for module count switches
    rebuildRef.current = (newAsm: TensegrityAssembly) => {
      scene.remove(built.root);
      built.dispose();
      built = buildMattakokilaScene(newAsm, textures, !isSoftwareGl && !arOverlay);
      scene.add(built.root);
      built.applyTheme(propsRef.current.proMode, propsRef.current.isDay);
      built.updateDynamicState(
        newAsm,
        propsRef.current.pressState,
        propsRef.current.synth.wireEnergies,
        propsRef.current.synth.wirePhases,
        propsRef.current.synth.wireFrozen,
        propsRef.current.sustainOn,
        14,
        propsRef.current.mode === 'press',
        propsRef.current.selectedHub,
        propsRef.current.proMode,
        propsRef.current.isDay
      );
      requestRender();
    };

    // Initial dynamic layout sync handled by applyStudioTheme above
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Raycasting for direct wire plucking/strumming & hub pressing ---
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const ndc = new THREE.Vector2();
    let pointerDown = false;
    let isStrumming = false;
    let isPressDragging = false;
    let lastStrumWire = -1;
    let lastRaycastMs = 0;
    let pressStartY = 0;
    let pressStartForce = 0;

    function updateNdc(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return;
      propsRef.current.synth.unlock();
      pointerDown = true;
      updateNdc(e);
      raycaster.setFromCamera(ndc, camera);

      const currentMode = propsRef.current.mode;
      if (currentMode === 'press') {
        const hits = raycaster.intersectObjects(built.hubHitMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.index as number;
          propsRef.current.onSelectHub(idx);
          controls.enabled = false;
          isPressDragging = true;
          pressStartY = e.clientY;
          pressStartForce = propsRef.current.pressState.forceN;
          if (pressStartForce < 2) {
            propsRef.current.onPressForceChange(18);
            pressStartForce = 18;
          }
          requestRender();
        }
        return;
      }

      if (currentMode === 'play') {
        const hits = raycaster.intersectObjects(built.wireHitMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.index as number;
          propsRef.current.onPluckWire(idx, 0.88);
          lastStrumWire = idx;
          isStrumming = true;
          controls.enabled = false;
          requestRender();
        } else {
          // Allow selecting an interior hub even in Play mode when clicked directly
          const hubHits = raycaster.intersectObjects(built.hubHitMeshes, false);
          if (hubHits.length > 0) {
            const idx = hubHits[0].object.userData.index as number;
            propsRef.current.onSelectHub(idx);
            requestRender();
          }
        }
      }
    }

    function onPointerMove(e: PointerEvent) {
      const now = performance.now();
      if (isPressDragging) {
        const dy = e.clientY - pressStartY;
        const nextForce = Math.max(0, Math.min(30, pressStartForce + dy * 0.14));
        propsRef.current.onPressForceChange(Math.round(nextForce * 2) / 2);
        return;
      }

      if (isStrumming && pointerDown) {
        if (now - lastRaycastMs < 24) return;
        lastRaycastMs = now;
        updateNdc(e);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(built.wireHitMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.index as number;
          if (idx !== lastStrumWire) {
            lastStrumWire = idx;
            propsRef.current.onPluckWire(idx, 0.82);
            requestRender();
          }
        }
        return;
      }

      // Hover cursor hint (throttled)
      if (!pointerDown && now - lastRaycastMs > 70) {
        lastRaycastMs = now;
        updateNdc(e);
        raycaster.setFromCamera(ndc, camera);
        const targets =
          propsRef.current.mode === 'press'
            ? built.hubHitMeshes
            : propsRef.current.mode === 'play'
              ? built.wireHitMeshes
              : [];
        if (targets.length > 0) {
          const hits = raycaster.intersectObjects(targets, false);
          renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
        } else {
          renderer.domElement.style.cursor = 'grab';
        }
      }
    }

    function onPointerUp() {
      pointerDown = false;
      isStrumming = false;
      isPressDragging = false;
      lastStrumWire = -1;
      controls.enabled = !propsRef.current.viewLocked;
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // --- Coalesced Render Loop with Software-WebGL Pacing ---
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let lastHudSync = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function renderFrame() {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const {
        assembly: asm,
        pressState: ps,
        synth: sy,
        sustainOn: sus,
        proMode: pro,
        mode: m,
        selectedHub: sh,
        onActiveVoicesChange: notifyVoices,
      } = propsRef.current;

      // Smooth damped camera preset transitions
      let camMoving = false;
      const ct = camTransitionRef.current;
      if (ct.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, ct.goalPos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, ct.goalPos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, ct.goalPos.z, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, ct.goalTarget.x, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, ct.goalTarget.y, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, ct.goalTarget.z, 7, dt);
        if (
          camera.position.distanceTo(ct.goalPos) < 0.01 &&
          controls.target.distanceTo(ct.goalTarget) < 0.01
        ) {
          ct.active = false;
        } else {
          camMoving = true;
        }
      }

      controls.update();

      const anyVibrating = sy.stepVisuals(dt, asm.wires.length);

      // Visual exaggeration scales physical mm hub deflection into clear readable 3D flex
      built.updateDynamicState(
        asm,
        ps,
        sy.wireEnergies,
        sy.wirePhases,
        sy.wireFrozen,
        sus,
        14,
        m === 'press',
        sh,
        pro,
        propsRef.current.isDay
      );

      // Throttled HUD voice count update (<= 10 Hz)
      if (notifyVoices && now - lastHudSync > 120) {
        lastHudSync = now;
        notifyVoices(sy.getActiveVoiceCount(asm.wires.length));
      }

      // Skip UnrealBloomPass in Day mode so bright white studio backgrounds never bloom over the instrument
      if (composer && !propsRef.current.isDay) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      const keepLooping = anyVibrating || camMoving || renderDirty;
      const done = () => {
        renderBusy = false;
        if (!disposed && keepLooping) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(renderFrame);
    }

    wakeRef.current = requestRender;
    controls.addEventListener('change', requestRender);
    const unsubscribeSynthWake = propsRef.current.synth.subscribeWake(requestRender);

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w < 4 || h < 4) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);

    // Initial render
    requestRender();

    return () => {
      disposed = true;
      unsubscribeSynthWake();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      built.dispose();
      floorGeo.dispose();
      engFloorMat.dispose();
      sheenGeo.dispose();
      sheenMat.dispose();
      textures.dispose();
      envTex.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Switch Professional Mode & Day/Night studio theme seamlessly
  useEffect(() => {
    applyThemeRef.current?.(proMode, isDay);
  }, [proMode, isDay]);

  // Lock/unlock 3D dragging so sweeping strings or pressing hubs never moves the camera
  useEffect(() => {
    applyLockRef.current?.(viewLocked);
  }, [viewLocked]);

  // Rebuild 3D geometry only when module count changes
  const modulesRef = useRef(assembly.modules);
  useEffect(() => {
    if (modulesRef.current !== assembly.modules) {
      modulesRef.current = assembly.modules;
      rebuildRef.current?.(assembly);
      const goal = getCameraGoal(cameraPreset, assembly, selectedHub);
      camTransitionRef.current = { active: true, goalPos: goal.pos, goalTarget: goal.target };
      wakeRef.current?.();
    }
  }, [assembly, cameraPreset, selectedHub]);

  // Smoothly animate camera presets when clicked
  const prevCamKeyRef = useRef(`${cameraPreset}-${cameraTrigger}`);
  useEffect(() => {
    const key = `${cameraPreset}-${cameraTrigger}`;
    if (prevCamKeyRef.current !== key) {
      prevCamKeyRef.current = key;
      const goal = getCameraGoal(cameraPreset, assembly, selectedHub);
      camTransitionRef.current = { active: true, goalPos: goal.pos, goalTarget: goal.target };
      wakeRef.current?.();
    }
  }, [cameraPreset, cameraTrigger, assembly, selectedHub]);

  // Re-render on demand whenever state props change (press force, sustain, freeze, mode, scale)
  useEffect(() => {
    wakeRef.current?.();
  }, [pressState, sustainOn, freezeOn, mode, selectedHub, assembly]);

  return (
    <div
      className={`relative w-full h-full overflow-hidden transition-colors ${
        transparentBg || arOverlay
          ? 'bg-transparent'
          : isDay
            ? isLanding
              ? 'bg-white'
              : 'bg-[#f5f5f7]'
            : isLanding
              ? 'bg-[#080a0c]'
              : 'bg-[#050608]'
      }`}
    >
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-30">
          <div className="max-w-sm text-center px-6 py-5 border border-white/15 bg-[#121216] rounded-2xl">
            <h2 className="text-base font-semibold text-white">3D view paused</h2>
            <p className="mt-1.5 text-sm text-slate-400">
              The graphics context was interrupted. Waiting for it to restore automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
