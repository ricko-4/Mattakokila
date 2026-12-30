import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Box, Grid3X3, RotateCcw } from 'lucide-react';
import { TensegrityAssembly } from '../engine/tensegrity';
import { CadVariant, buildCadAssembly, inspectCadObject } from '../cad/mattakokilaStl';

interface LiveStlViewerProps {
  assembly: TensegrityAssembly;
  collapsible: boolean;
  collapsePct: number;
  variant?: CadVariant;
  componentId?: string;
  heightClass?: string;
  label?: string;
  onStatsChange?: (stats: { triangles: number; sizeMm: { x: number; y: number; z: number } }) => void;
}

function LiveStlViewer({
  assembly,
  collapsible,
  collapsePct,
  variant,
  componentId = 'full-assembly',
  heightClass = 'h-[320px] sm:h-[380px]',
  label,
  onStatsChange,
}: LiveStlViewerProps) {
  const resolvedVariant: CadVariant = variant ?? (collapsible ? 'collapsible' : 'standard');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sizeTextRef = useRef<HTMLSpanElement | null>(null);
  const triTextRef = useRef<HTMLSpanElement | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const builtDisposeRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const lastComponentRef = useRef<string>('');
  const lastVariantRef = useRef<CadVariant>(resolvedVariant);
  const lastModulesRef = useRef<number>(assembly.modules);
  const lastStatsRef = useRef<{ triangles: number; x: number; y: number; z: number }>({
    triangles: -1,
    x: -1,
    y: -1,
    z: -1,
  });
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const onStatsRef = useRef(onStatsChange);
  onStatsRef.current = onStatsChange;

  const isDarkMode = () =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const frameObject = (obj: THREE.Object3D, cam: THREE.PerspectiveCamera, ctrl: OrbitControls) => {
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.02);

    // Iconic front 3/4 slightly elevated isometric view matching MKL-CAD-001
    const isWide = size.x > size.y * 1.8 && size.x > size.z * 1.8;
    const viewDir = isWide
      ? new THREE.Vector3(-0.34, 0.28, 0.89).normalize()
      : new THREE.Vector3(-0.48, 0.36, 0.80).normalize();

    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(worldUp, viewDir).normalize();
    const up = new THREE.Vector3().crossVectors(viewDir, right).normalize();

    // Project all 8 corners of the bounding box onto camera right/up/forward axes
    const corners = [
      new THREE.Vector3(box.min.x, box.min.y, box.min.z),
      new THREE.Vector3(box.min.x, box.min.y, box.max.z),
      new THREE.Vector3(box.min.x, box.max.y, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y, box.max.z),
      new THREE.Vector3(box.max.x, box.min.y, box.min.z),
      new THREE.Vector3(box.max.x, box.min.y, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y, box.max.z),
    ];

    let halfW = 0;
    let halfH = 0;
    let halfD = 0;
    for (const c of corners) {
      const rel = c.sub(center);
      halfW = Math.max(halfW, Math.abs(rel.dot(right)));
      halfH = Math.max(halfH, Math.abs(rel.dot(up)));
      halfD = Math.max(halfD, Math.abs(rel.dot(viewDir)));
    }

    const vFov = (cam.fov * Math.PI) / 180;
    const aspect = Math.max(0.4, cam.aspect || 1.6);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    // Fill ~86% of the viewport cleanly (tight, zoomed-up CAD look!)
    const pad = isWide ? 1.12 : 1.18;
    const distV = (halfH * pad) / Math.tan(vFov / 2);
    const distH = (halfW * pad) / Math.tan(hFov / 2);
    const dist = Math.max(distV, distH) + halfD * 0.85;

    cam.near = Math.max(0.001, maxDim * 0.004);
    cam.far = Math.max(25, maxDim * 40);
    cam.updateProjectionMatrix();
    cam.position.copy(center).addScaledVector(viewDir, dist);
    ctrl.target.copy(center);
    ctrl.minDistance = maxDim * 0.25;
    ctrl.maxDistance = maxDim * 6;
    ctrl.update();
  };

  // Mount Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w = container.clientWidth || 520;
    const h = container.clientHeight || 340;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.01, 40);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    // Clean CAD studio lighting
    const hemi = new THREE.HemisphereLight('#d9e6f7', '#35312c', 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff2dc', 2.0);
    key.position.set(2.4, 3.8, 3.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#9cc6ff', 0.9);
    rim.position.set(-2.5, 1.8, -2.6);
    scene.add(rim);

    const gridColor = isDarkMode() ? 0x3b424c : 0xcad0da;
    const grid = new THREE.GridHelper(3.2, 16, gridColor, isDarkMode() ? 0x242830 : 0xe4e7ed);
    grid.position.y = 0;
    scene.add(grid);
    gridRef.current = grid;

    const holder = new THREE.Group();
    scene.add(holder);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    controlsRef.current = controls;
    holderRef.current = holder;

    let rafId = 0;
    let disposed = false;
    let needsRender = true;

    const renderOnce = () => {
      rafId = 0;
      if (disposed) return;
      const moved = controls.update();
      renderer.render(scene, camera);
      if (moved || needsRender) {
        needsRender = false;
        if (moved) {
          rafId = requestAnimationFrame(renderOnce);
        }
      }
    };

    const requestRender = () => {
      if (disposed) return;
      needsRender = true;
      if (!rafId) rafId = requestAnimationFrame(renderOnce);
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    // Sync grid colors on theme toggle
    const themeObs = new MutationObserver(() => {
      const dark = isDarkMode();
      const mat = grid.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) {
        (mat[0] as THREE.LineBasicMaterial).color.setHex(dark ? 0x3b424c : 0xcad0da);
        (mat[1] as THREE.LineBasicMaterial).color.setHex(dark ? 0x242830 : 0xe4e7ed);
      } else {
        (mat as THREE.LineBasicMaterial).color.setHex(dark ? 0x3b424c : 0xcad0da);
      }
      requestRender();
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onResize = () => {
      if (!container || disposed) return;
      const nw = container.clientWidth || 520;
      const nh = container.clientHeight || 340;
      if (nw < 4 || nh < 4) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      themeObs.disconnect();
      ro?.disconnect();
      controls.dispose();
      builtDisposeRef.current?.();
      builtDisposeRef.current = null;
      grid.geometry.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild parametric STL CAD geometry whenever assembly / collapsePct / componentId / wireframe changes
  useEffect(() => {
    const holder = holderRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!holder || !cam || !ctrl) return;

    builtDisposeRef.current?.();
    holder.clear();

    const built = buildCadAssembly(assembly, {
      collapsible: resolvedVariant === 'collapsible',
      collapsePct,
      componentId,
      variant: resolvedVariant,
      isDay: !isDarkMode(),
    });
    builtDisposeRef.current = built.dispose;

    if (wireframe) {
      built.root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.material) {
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.wireframe = true;
        }
      });
    }

    holder.add(built.root);

    // Show reference floor grid only for full assemblies
    if (gridRef.current) {
      gridRef.current.visible = componentId === 'full-assembly';
    }

    const nextStats = inspectCadObject(built.root);
    const prev = lastStatsRef.current;
    const statsChanged =
      prev.triangles !== nextStats.triangles ||
      prev.x !== nextStats.sizeMm.x ||
      prev.y !== nextStats.sizeMm.y ||
      prev.z !== nextStats.sizeMm.z;
    if (statsChanged) {
      lastStatsRef.current = {
        triangles: nextStats.triangles,
        x: nextStats.sizeMm.x,
        y: nextStats.sizeMm.y,
        z: nextStats.sizeMm.z,
      };
      if (sizeTextRef.current) {
        sizeTextRef.current.textContent = `${nextStats.sizeMm.x} × ${nextStats.sizeMm.y} × ${nextStats.sizeMm.z} mm · Drag to orbit, scroll to zoom`;
      }
      if (triTextRef.current) {
        triTextRef.current.textContent = `${nextStats.triangles.toLocaleString()} triangles · 1:1 mm STL`;
      }
      onStatsRef.current?.(nextStats);
    }

    // Re-frame camera when switching component, variant, or module count, NOT while dragging the collapse slider
    const shouldReframe =
      lastComponentRef.current !== componentId ||
      lastVariantRef.current !== resolvedVariant ||
      lastModulesRef.current !== assembly.modules;

    if (shouldReframe) {
      lastComponentRef.current = componentId;
      lastVariantRef.current = resolvedVariant;
      lastModulesRef.current = assembly.modules;
      frameObject(built.root, cam, ctrl);
    }

    requestRenderRef.current?.();
  }, [assembly, resolvedVariant, collapsePct, componentId, wireframe]);

  const handleResetView = () => {
    const holder = holderRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (holder && cam && ctrl) {
      frameObject(holder, cam, ctrl);
      requestRenderRef.current?.();
    }
  };

  if (webglFailed) {
    return (
      <div className={`${heightClass} w-full flex items-center justify-center border-y border-black/[0.12] dark:border-white/[0.12] text-sm text-[#424245] dark:text-[#a1a1a6]`}>
        3D STL preview requires WebGL. You can still download every raw .STL file below.
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        onDoubleClick={handleResetView}
        aria-label={label ?? 'Interactive 3D STL CAD preview'}
        className={`relative w-full ${heightClass} border-y border-black/[0.12] dark:border-white/[0.12] bg-[#f7f8fa] dark:bg-[#0d1015] cursor-grab active:cursor-grabbing overflow-hidden`}
      />

      {/* Quiet corner controls */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setWireframe((w) => !w)}
          aria-pressed={wireframe}
          title={wireframe ? 'Show solid CAD shading' : 'Show STL triangle wireframe'}
          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-white/88 dark:bg-black/70 text-black dark:text-white border border-black/15 dark:border-white/20 hover:opacity-80 transition-opacity cursor-pointer"
        >
          {wireframe ? <Box className="w-3 h-3" /> : <Grid3X3 className="w-3 h-3" />}
          <span>{wireframe ? 'Solid' : 'Wire'}</span>
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset 3D view"
          title="Reset camera view"
          className="p-1.5 bg-white/88 dark:bg-black/70 text-black dark:text-white border border-black/15 dark:border-white/20 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Bottom quiet dimension / triangle telemetry strip */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-[12px] font-mono tabular-nums text-[#424245] dark:text-[#a1a1a6]">
        <span ref={sizeTextRef}>0 × 0 × 0 mm · Drag to orbit, scroll to zoom</span>
        <span ref={triTextRef}>0 triangles · 1:1 mm STL</span>
      </div>
    </div>
  );
}

export default memo(LiveStlViewer);
