import * as THREE from 'three';
import {
  TensegrityAssembly,
  PressResponseState,
} from '../engine/tensegrity';
import { ProceduralTextureSet } from './textures';

/** Pre-allocated scratch math helpers — zero GC allocations per frame. */
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPerp1 = new THREE.Vector3();
const _vPerp2 = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vFallback = new THREE.Vector3(0, 0, 1);
const _vP0 = new THREE.Vector3();
const _vRing = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _colorTmp = new THREE.Color();

const COLOR_IDLE_PLAIN = new THREE.Color('#c9b26b');
const COLOR_IDLE_WOUND = new THREE.Color('#b8893c');
const COLOR_ACTIVE_CORE = new THREE.Color('#fff5d6');
const COLOR_ACTIVE_EMISSIVE = new THREE.Color('#ffb142');
const COLOR_FROZEN_CORE = new THREE.Color('#d7f4ff');
const COLOR_FROZEN_EMISSIVE = new THREE.Color('#57b8ff');
const COLOR_DETUNE_SHARP = new THREE.Color('#ff8438');
const COLOR_DETUNE_FLAT = new THREE.Color('#4db0ff');
const COLOR_COIL_IDLE = new THREE.Color('#a4481e');
const COLOR_COIL_ACTIVE = new THREE.Color('#ff9d3b');
const COLOR_HUB_IDLE = new THREE.Color('#cfa33b');
const COLOR_HUB_IDLE_DAY = new THREE.Color('#e09e18');
const COLOR_HUB_PRESSED = new THREE.Color('#ff7f29');
const COLOR_DAY_GOLD_WIRE = new THREE.Color('#d69312');
const COLOR_DAY_GOLD_WOUND = new THREE.Color('#b87408');
const COLOR_DAY_GOLD_EMISSIVE = new THREE.Color('#ffaa1d');
const COLOR_DAY_HALO_INNER = new THREE.Color('#ffbe3d');
const COLOR_DAY_HALO_OUTER = new THREE.Color('#e88a08');

export interface WireVisual {
  index: number;
  coreMesh: THREE.Mesh;
  coreGeo: THREE.BufferGeometry;
  coreMat: THREE.MeshStandardMaterial;
  glowMesh: THREE.Mesh;
  glowGeo: THREE.BufferGeometry;
  glowMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloGeo: THREE.BufferGeometry;
  haloMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
  isWound: boolean;
  baseRadius: number;
  haloRadius: number;
  outerHaloRadius: number;
  segments: number;
  radialSides: number;
  /** Perpendicular unit vibration axis in world space (orthogonal to wire axis). */
  vibAxis: THREE.Vector3;
}

export interface StrutVisual {
  index: number;
  tubeMesh: THREE.Mesh;
  collarA: THREE.Mesh;
  collarB: THREE.Mesh;
  pcbMesh: THREE.Mesh;
}

export interface CoilVisual {
  strutIndex: number;
  wireIndex: number;
  armMesh: THREE.Mesh;
  coilMesh: THREE.Mesh;
  coilMat: THREE.MeshStandardMaterial;
  strutT: number;
  wireT: number;
}

export interface HubVisual {
  index: number;
  group: THREE.Group;
  sphereMesh: THREE.Mesh;
  sphereMat: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  piezoMesh: THREE.Mesh;
  isEndRing: boolean;
  restPos: THREE.Vector3;
  currentPos: THREE.Vector3;
}

export interface TurnbuckleVisual {
  wireIndex: number;
  end: 'A' | 'B';
  mesh: THREE.Mesh;
}

export interface BuiltMattakokila {
  root: THREE.Group;
  hubs: HubVisual[];
  struts: StrutVisual[];
  wires: WireVisual[];
  coils: CoilVisual[];
  turnbuckles: TurnbuckleVisual[];
  wireHitMeshes: THREE.Mesh[];
  hubHitMeshes: THREE.Mesh[];
  pressIndicator: THREE.Mesh;
  applyTheme: (proMode: boolean, isDay?: boolean) => void;
  updateDynamicState: (
    assembly: TensegrityAssembly,
    press: PressResponseState,
    energies: Float32Array,
    phases: Float32Array,
    frozenFlags: Uint8Array,
    sustainOn: boolean,
    visualExaggeration: number,
    isPressMode: boolean,
    selectedHub: number,
    proMode: boolean,
    isDay?: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Builds a dynamic cylindrical mesh ribbon along a line segment that can be
 * updated in-place every frame with zero allocations to show glowing standing waves.
 */
function createRibbonTubeGeometry(segments: number, radialSides: number): THREE.BufferGeometry {
  const ringCount = segments + 1;
  const vertCount = ringCount * radialSides;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < segments; i++) {
    const r0 = i * radialSides;
    const r1 = (i + 1) * radialSides;
    for (let j = 0; j < radialSides; j++) {
      const jn = (j + 1) % radialSides;
      indices.push(r0 + j, r1 + j, r1 + jn);
      indices.push(r0 + j, r1 + jn, r0 + jn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

function updateRibbonTube(
  geo: THREE.BufferGeometry,
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  vibAxis: THREE.Vector3,
  radius: number,
  segments: number,
  radialSides: number,
  bowAmp: number,
  phase: number,
  harmonicMix: number
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const nrmAttr = geo.attributes.normal as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const nrm = nrmAttr.array as Float32Array;

  _vDir.subVectors(pB, pA);
  const len = _vDir.length();
  if (len < 1e-5) return;
  _vDir.multiplyScalar(1 / len);

  // Orthonormal frame around the wire axis
  _vPerp1.copy(vibAxis);
  const dot = _vPerp1.dot(_vDir);
  _vPerp1.addScaledVector(_vDir, -dot);
  if (_vPerp1.lengthSq() < 1e-4) {
    _vPerp1.crossVectors(_vDir, _vFallback);
  }
  _vPerp1.normalize();
  _vPerp2.crossVectors(_vDir, _vPerp1).normalize();

  const cosP = Math.cos(phase);
  const cosP2 = Math.cos(phase * 1.97 + 0.6);

  let ptr = 0;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const s1 = Math.sin(Math.PI * u);
    const s2 = Math.sin(2 * Math.PI * u);
    const disp = bowAmp * (s1 * cosP + harmonicMix * s2 * cosP2);
    // Subtle secondary perpendicular vibration shimmer
    const disp2 = bowAmp * 0.16 * s1 * Math.sin(phase * 1.03);

    _vP0.copy(pA).lerp(pB, u);
    _vP0.addScaledVector(_vPerp1, disp);
    _vP0.addScaledVector(_vPerp2, disp2);

    // Taper thickness subtly at anchor ends and swell at peak energy
    const r = radius * (1 + 0.18 * s1 * (bowAmp > 0.0005 ? 1 : 0));

    for (let j = 0; j < radialSides; j++) {
      const ang = (j / radialSides) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const nx = _vPerp1.x * ca + _vPerp2.x * sa;
      const ny = _vPerp1.y * ca + _vPerp2.y * sa;
      const nz = _vPerp1.z * ca + _vPerp2.z * sa;

      pos[ptr] = _vP0.x + nx * r;
      pos[ptr + 1] = _vP0.y + ny * r;
      pos[ptr + 2] = _vP0.z + nz * r;

      nrm[ptr] = nx;
      nrm[ptr + 1] = ny;
      nrm[ptr + 2] = nz;
      ptr += 3;
    }
  }
  posAttr.needsUpdate = true;
  nrmAttr.needsUpdate = true;
}

function orientCylinderBetween(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  scaleLength = 1.0
): void {
  _vDir.subVectors(b, a);
  const len = _vDir.length();
  if (len < 1e-6) return;
  _vMid.addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(_vMid);
  _vDir.multiplyScalar(1 / len);
  _quat.setFromUnitVectors(_vUp, _vDir);
  mesh.quaternion.copy(_quat);
  mesh.scale.set(1, len * scaleLength, 1);
}

/**
 * Constructs the full composite 3D Mattakokilā instrument, rail stand, cradles, and master unit.
 */
export function buildMattakokilaScene(
  assembly: TensegrityAssembly,
  textures: ProceduralTextureSet,
  castShadow: boolean
): BuiltMattakokila {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared calibrated PBR materials
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.carbonAlbedo,
    bumpMap: textures.carbonBump,
    bumpScale: 0.0018,
    roughness: 0.44,
    metalness: 0.18,
  });
  const collarBlueMat = new THREE.MeshStandardMaterial({
    color: '#22599a',
    roughness: 0.34,
    metalness: 0.72,
  });
  const pcbGreenMat = new THREE.MeshStandardMaterial({
    color: '#183d2c',
    roughness: 0.56,
    metalness: 0.22,
  });
  const turnbuckleBrassMat = new THREE.MeshStandardMaterial({
    color: '#d4a83f',
    roughness: 0.26,
    roughnessMap: textures.brassRoughness,
    metalness: 0.92,
  });
  const socketBrassMat = new THREE.MeshStandardMaterial({
    color: '#c99c35',
    roughness: 0.30,
    metalness: 0.90,
  });
  const piezoMat = new THREE.MeshStandardMaterial({
    color: '#e6c562',
    roughness: 0.22,
    metalness: 0.88,
  });
  const isolatorMat = new THREE.MeshStandardMaterial({
    color: '#16191e',
    roughness: 0.82,
    metalness: 0.05,
  });
  const steelStandMat = new THREE.MeshStandardMaterial({
    color: '#464d56',
    roughness: 0.52,
    metalness: 0.65,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#232830',
    roughness: 0.92,
    metalness: 0.05,
  });
  const masterBoxMat = new THREE.MeshStandardMaterial({
    color: '#1a2736',
    roughness: 0.46,
    metalness: 0.48,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#15181d',
    roughness: 0.78,
    metalness: 0.12,
  });
  const hitProxyMat = new THREE.MeshBasicMaterial({
    visible: false,
  });
  const outriggerMat = new THREE.MeshStandardMaterial({
    color: '#252a30',
    roughness: 0.48,
    metalness: 0.32,
  });

  disposables.push(
    carbonMat,
    collarBlueMat,
    pcbGreenMat,
    turnbuckleBrassMat,
    socketBrassMat,
    piezoMat,
    isolatorMat,
    steelStandMat,
    rubberMat,
    masterBoxMat,
    cableMat,
    hitProxyMat,
    outriggerMat
  );

  // Shared geometries
  const hubSphereGeo = new THREE.SphereGeometry(0.0185, 18, 14);
  const hubHitGeo = new THREE.SphereGeometry(0.044, 12, 10);
  const socketGeo = new THREE.CylinderGeometry(0.0128, 0.0128, 0.032, 12);
  const piezoDiscGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.003, 14);
  const isolatorGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14);
  const strutTubeGeo = new THREE.CylinderGeometry(0.0102, 0.0102, 1, 14);
  const collarGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.034, 14);
  const pcbGeo = new THREE.BoxGeometry(0.072, 0.024, 0.042);
  const turnbuckleGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.042, 8);
  const armGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 1, 8);
  const coilGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.028, 14);
  const wireHitGeo = new THREE.CylinderGeometry(0.021, 0.021, 1, 8);

  disposables.push(
    hubSphereGeo,
    hubHitGeo,
    socketGeo,
    piezoDiscGeo,
    isolatorGeo,
    strutTubeGeo,
    collarGeo,
    pcbGeo,
    turnbuckleGeo,
    armGeo,
    coilGeo,
    wireHitGeo
  );

  // --- 1. Hubs (brass sphere + dual socket collars + piezo on isolating pad) ---
  const hubs: HubVisual[] = [];
  const hubHitMeshes: THREE.Mesh[] = [];
  for (const h of assembly.hubs) {
    const group = new THREE.Group();
    const restPos = new THREE.Vector3(h.restPos.x, h.restPos.y, h.restPos.z);
    group.position.copy(restPos);

    const sphereMat = new THREE.MeshStandardMaterial({
      color: COLOR_HUB_IDLE.clone(),
      roughness: 0.25,
      roughnessMap: textures.brassRoughness,
      metalness: 0.92,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    disposables.push(sphereMat);

    const sphereMesh = new THREE.Mesh(hubSphereGeo, sphereMat);
    sphereMesh.castShadow = castShadow;
    group.add(sphereMesh);

    // Outward piezo disc on isolating pad
    const rad = new THREE.Vector3(h.radialDir.x, h.radialDir.y, h.radialDir.z).normalize();
    const isoMesh = new THREE.Mesh(isolatorGeo, isolatorMat);
    const piezoMesh = new THREE.Mesh(piezoDiscGeo, piezoMat);
    _quat.setFromUnitVectors(_vUp, rad);
    isoMesh.quaternion.copy(_quat);
    isoMesh.position.copy(rad).multiplyScalar(0.019);
    piezoMesh.quaternion.copy(_quat);
    piezoMesh.position.copy(rad).multiplyScalar(0.0225);
    group.add(isoMesh, piezoMesh);

    // Strut sockets mounted on this hub for every attached strut
    for (const s of assembly.struts) {
      if (s.hubA !== h.index && s.hubB !== h.index) continue;
      const otherIdx = s.hubA === h.index ? s.hubB : s.hubA;
      const other = assembly.hubs[otherIdx].restPos;
      _vDir.set(other.x - h.restPos.x, other.y - h.restPos.y, other.z - h.restPos.z).normalize();
      const socket = new THREE.Mesh(socketGeo, socketBrassMat);
      socket.castShadow = castShadow;
      _quat.setFromUnitVectors(_vUp, _vDir);
      socket.quaternion.copy(_quat);
      socket.position.copy(_vDir).multiplyScalar(0.026);
      group.add(socket);
    }

    // Raycast proxy sphere (interior hubs only are pressable, but keep reference for feedback)
    const hitMesh = new THREE.Mesh(hubHitGeo, hitProxyMat);
    hitMesh.layers.set(1);
    hitMesh.userData = { kind: 'hub', index: h.index, isEndRing: h.isEndRing };
    group.add(hitMesh);
    if (!h.isEndRing) hubHitMeshes.push(hitMesh);

    root.add(group);
    hubs.push({
      index: h.index,
      group,
      sphereMesh,
      sphereMat,
      hitMesh,
      piezoMesh,
      isEndRing: h.isEndRing,
      restPos,
      currentPos: restPos.clone(),
    });
  }

  // --- 2. Struts (CFRP tubes + blue HX711 strain collars + green node PCB boxes) ---
  const struts: StrutVisual[] = [];
  for (const s of assembly.struts) {
    const tubeMesh = new THREE.Mesh(strutTubeGeo, carbonMat);
    tubeMesh.castShadow = castShadow;
    tubeMesh.receiveShadow = castShadow;
    root.add(tubeMesh);

    const collarA = new THREE.Mesh(collarGeo, collarBlueMat);
    collarA.castShadow = castShadow;
    const collarB = new THREE.Mesh(collarGeo, collarBlueMat);
    collarB.castShadow = castShadow;
    root.add(collarA, collarB);

    const pcbMesh = new THREE.Mesh(pcbGeo, pcbGreenMat);
    pcbMesh.castShadow = castShadow;
    root.add(pcbMesh);

    struts.push({
      index: s.index,
      tubeMesh,
      collarA,
      collarB,
      pcbMesh,
    });
  }

  // --- 3. Turnbuckles & Dynamic Vibrating Wires ---
  const turnbuckles: TurnbuckleVisual[] = [];
  const wires: WireVisual[] = [];
  const wireHitMeshes: THREE.Mesh[] = [];
  const segments = 24;
  const radialSides = 6;

  for (const w of assembly.wires) {
    const pA = hubs[w.hubA].restPos;
    const pB = hubs[w.hubB].restPos;

    // Pick a dramatic perpendicular bow direction pointing roughly outward from instrument axis
    _vMid.addVectors(pA, pB).multiplyScalar(0.5);
    const outDir = new THREE.Vector3(0, _vMid.y - assembly.standCenterY, _vMid.z);
    if (outDir.lengthSq() < 1e-4) outDir.set(0, 1, 0);
    outDir.normalize();

    const baseRadius = w.isWound ? 0.0029 : 0.0022;
    const haloRadius = baseRadius * 2.9;
    const outerHaloRadius = baseRadius * 5.8;

    const coreGeo = createRibbonTubeGeometry(segments, radialSides);
    const coreMat = new THREE.MeshStandardMaterial({
      color: (w.isWound ? COLOR_IDLE_WOUND : COLOR_IDLE_PLAIN).clone(),
      roughness: 0.28,
      metalness: 0.86,
      emissive: COLOR_ACTIVE_EMISSIVE.clone(),
      emissiveIntensity: 0,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.frustumCulled = false;
    root.add(coreMesh);

    // Inner incandescent amber glow tube
    const glowGeo = createRibbonTubeGeometry(segments, radialSides);
    const glowMat = new THREE.MeshBasicMaterial({
      color: COLOR_ACTIVE_EMISSIVE.clone(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.frustumCulled = false;
    glowMesh.visible = false;
    root.add(glowMesh);

    // Soft wide outer amber aura tube (recreates reference bloom even on software WebGL)
    const haloGeo = createRibbonTubeGeometry(segments, radialSides);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ff7b14',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.frustumCulled = false;
    haloMesh.visible = false;
    root.add(haloMesh);

    // Raycast proxy hit cylinder
    const hitMesh = new THREE.Mesh(wireHitGeo, hitProxyMat);
    hitMesh.layers.set(1);
    hitMesh.userData = { kind: 'wire', index: w.index };
    root.add(hitMesh);
    wireHitMeshes.push(hitMesh);

    // Turnbuckle tuner barrels at both wire ends
    const tbA = new THREE.Mesh(turnbuckleGeo, turnbuckleBrassMat);
    const tbB = new THREE.Mesh(turnbuckleGeo, turnbuckleBrassMat);
    root.add(tbA, tbB);
    turnbuckles.push({ wireIndex: w.index, end: 'A', mesh: tbA });
    turnbuckles.push({ wireIndex: w.index, end: 'B', mesh: tbB });

    disposables.push(coreGeo, coreMat, glowGeo, glowMat, haloGeo, haloMat);

    wires.push({
      index: w.index,
      coreMesh,
      coreGeo,
      coreMat,
      glowMesh,
      glowGeo,
      glowMat,
      haloMesh,
      haloGeo,
      haloMat,
      hitMesh,
      isWound: w.isWound,
      baseRadius,
      haloRadius,
      outerHaloRadius,
      segments,
      radialSides,
      vibAxis: outDir,
    });
  }

  // --- 4. Electromagnet Sustain Outrigger Coils ---
  const coils: CoilVisual[] = [];
  for (const c of assembly.coils) {
    const armMesh = new THREE.Mesh(armGeo, outriggerMat);
    armMesh.castShadow = castShadow;
    root.add(armMesh);

    const coilMat = new THREE.MeshStandardMaterial({
      color: COLOR_COIL_IDLE.clone(),
      roughness: 0.30,
      metalness: 0.85,
      emissive: COLOR_COIL_ACTIVE.clone(),
      emissiveIntensity: 0,
    });
    disposables.push(coilMat);

    const coilMesh = new THREE.Mesh(coilGeo, coilMat);
    coilMesh.castShadow = castShadow;
    root.add(coilMesh);

    coils.push({
      strutIndex: c.strutIndex,
      wireIndex: c.wireIndex,
      armMesh,
      coilMesh,
      coilMat,
      strutT: c.strutT,
      wireT: c.wireT,
    });
  }

  // --- 5. Support Rail Stand, T-Feet & Rubber-Pad Hub Cradles ---
  const standGroup = new THREE.Group();
  const railLength = assembly.lengthM + 0.36;
  const railY = 0.048;
  const railGeo = new THREE.BoxGeometry(railLength, 0.042, 0.044);
  const railMesh = new THREE.Mesh(railGeo, steelStandMat);
  railMesh.position.set(0, railY, 0);
  railMesh.castShadow = castShadow;
  railMesh.receiveShadow = castShadow;
  standGroup.add(railMesh);
  disposables.push(railGeo);

  // T-feet at ends (plus middle foot for long 8/12 module arrays)
  const footGeo = new THREE.BoxGeometry(0.056, 0.026, 0.42);
  disposables.push(footGeo);
  const footXs =
    assembly.modules <= 4
      ? [-assembly.lengthM / 2 - 0.11, assembly.lengthM / 2 + 0.11]
      : [-assembly.lengthM / 2 - 0.11, 0, assembly.lengthM / 2 + 0.11];
  const shadowDiscGeo = new THREE.PlaneGeometry(0.55, 0.65);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  disposables.push(shadowDiscGeo, shadowDiscMat);

  for (const fx of footXs) {
    const foot = new THREE.Mesh(footGeo, steelStandMat);
    foot.position.set(fx, 0.013, 0);
    foot.receiveShadow = true;
    standGroup.add(foot);

    const sd = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    sd.rotation.x = -Math.PI / 2;
    sd.position.set(fx, 0.003, 0);
    standGroup.add(sd);
  }

  // Vertical posts & rubber-pad cradles supporting every hub marked hasCradle
  const cradleRingSet = new Set(assembly.hubs.filter((h) => h.hasCradle).map((h) => h.ring));
  const postGeo = new THREE.CylinderGeometry(0.016, 0.018, 1, 14);
  const padGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.022, 18);
  disposables.push(postGeo, padGeo);

  cradleRingSet.forEach((ringIdx) => {
    // Pick the lowest hub on this ring
    const ringHubs = assembly.hubs.filter((h) => h.ring === ringIdx);
    ringHubs.sort((a, b) => a.restPos.y - b.restPos.y);
    const lowHub = ringHubs[0];
    const topY = lowHub.restPos.y - 0.024;
    const postH = Math.max(0.05, topY - railY);

    const post = new THREE.Mesh(postGeo, steelStandMat);
    post.scale.set(1, postH, 1);
    post.position.set(lowHub.restPos.x, railY + postH * 0.5, lowHub.restPos.z);
    post.castShadow = castShadow;
    standGroup.add(post);

    const pad = new THREE.Mesh(padGeo, rubberMat);
    pad.position.set(lowHub.restPos.x, topY, lowHub.restPos.z);
    pad.castShadow = castShadow;
    standGroup.add(pad);
  });

  // --- 6. Master Control Box (Teensy 4.1) & M12 Bus Cable ---
  const masterGeo = new THREE.BoxGeometry(0.24, 0.072, 0.17);
  const masterMesh = new THREE.Mesh(masterGeo, masterBoxMat);
  const boxX = assembly.lengthM / 2 + 0.02;
  const boxZ = -0.22;
  masterMesh.position.set(boxX, 0.036, boxZ);
  masterMesh.castShadow = castShadow;
  masterMesh.receiveShadow = true;
  standGroup.add(masterMesh);

  // Subtle brass XLR / M12 port bezels on front edge of master box
  const bezelGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.008, 12);
  const bezel1 = new THREE.Mesh(bezelGeo, socketBrassMat);
  bezel1.rotation.x = Math.PI / 2;
  bezel1.position.set(boxX - 0.06, 0.038, boxZ + 0.086);
  const bezel2 = bezel1.clone();
  bezel2.position.x = boxX - 0.02;
  standGroup.add(bezel1, bezel2);

  const boxShadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  boxShadow.rotation.x = -Math.PI / 2;
  boxShadow.scale.set(0.75, 0.58, 1);
  boxShadow.position.set(boxX, 0.003, boxZ);
  standGroup.add(boxShadow);

  // Curved cable from master unit to last ring's middle hub
  const endHub = assembly.hubs[assembly.hubs.length - 1].restPos;
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(boxX + 0.09, 0.042, boxZ + 0.02),
    new THREE.Vector3(endHub.x + 0.13, 0.16, boxZ * 0.65),
    new THREE.Vector3(endHub.x + 0.06, endHub.y - 0.08, endHub.z - 0.04),
    new THREE.Vector3(endHub.x, endHub.y - 0.015, endHub.z),
  ]);
  const cableGeo = new THREE.TubeGeometry(cableCurve, 22, 0.0055, 8, false);
  const cableMesh = new THREE.Mesh(cableGeo, cableMat);
  cableMesh.castShadow = castShadow;
  standGroup.add(cableMesh);
  disposables.push(masterGeo, bezelGeo, cableGeo);

  // Subtle floor selection ring around pressed interior hub (visible in Press mode or when pressing)
  const pressIndGeo = new THREE.RingGeometry(0.032, 0.043, 28);
  const pressIndMat = new THREE.MeshBasicMaterial({
    color: '#ff9b3d',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const pressIndicator = new THREE.Mesh(pressIndGeo, pressIndMat);
  pressIndicator.visible = false;
  root.add(pressIndicator);
  disposables.push(pressIndGeo, pressIndMat);

  root.add(standGroup);

  // --- Live Material Theme Switcher (Professional Black & Gold vs Engineering CAD vs Day Golden Glow) ---
  function applyTheme(proMode: boolean, isDay = false): void {
    const wireBlending = isDay ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (const wv of wires) {
      if (wv.glowMat.blending !== wireBlending) {
        wv.glowMat.blending = wireBlending;
        wv.glowMat.needsUpdate = true;
      }
      if (wv.haloMat.blending !== wireBlending) {
        wv.haloMat.blending = wireBlending;
        wv.haloMat.needsUpdate = true;
      }
    }

    if (isDay) {
      // Gallery crisp matte black struts paired with radiant burnished 24k gold on pure white
      carbonMat.color.set('#22242a');
      carbonMat.roughness = 0.36;
      carbonMat.metalness = 0.36;
      collarBlueMat.color.set('#14161a');
      collarBlueMat.roughness = 0.32;
      collarBlueMat.metalness = 0.78;
      pcbGreenMat.color.set('#121418');
      pcbGreenMat.roughness = 0.42;
      pcbGreenMat.metalness = 0.48;
      turnbuckleBrassMat.color.set('#eab026');
      turnbuckleBrassMat.roughness = 0.18;
      turnbuckleBrassMat.metalness = 0.90;
      turnbuckleBrassMat.emissive.set('#d98e0b');
      turnbuckleBrassMat.emissiveIntensity = 0.32;
      socketBrassMat.color.set('#e09e16');
      socketBrassMat.roughness = 0.22;
      socketBrassMat.metalness = 0.90;
      socketBrassMat.emissive.set('#d4860a');
      socketBrassMat.emissiveIntensity = 0.28;
      piezoMat.color.set('#f5c038');
      piezoMat.roughness = 0.16;
      piezoMat.metalness = 0.88;
      piezoMat.emissive.set('#e59a0e');
      piezoMat.emissiveIntensity = 0.36;
      steelStandMat.color.set('#22252b');
      steelStandMat.roughness = 0.54;
      steelStandMat.metalness = 0.45;
      rubberMat.color.set('#141518');
      masterBoxMat.color.set('#181b22');
      masterBoxMat.roughness = 0.40;
      masterBoxMat.metalness = 0.55;
      outriggerMat.color.set('#1d2026');
      cableMat.color.set('#101114');
    } else if (proMode) {
      // Pure obsidian matte black + radiant 24k brushed gold silhouette
      carbonMat.color.set('#303238');
      carbonMat.roughness = 0.34;
      carbonMat.metalness = 0.42;
      collarBlueMat.color.set('#0e0f12');
      collarBlueMat.roughness = 0.32;
      collarBlueMat.metalness = 0.85;
      pcbGreenMat.color.set('#0a0b0d');
      pcbGreenMat.roughness = 0.40;
      pcbGreenMat.metalness = 0.58;
      turnbuckleBrassMat.color.set('#f4cf72');
      turnbuckleBrassMat.roughness = 0.16;
      turnbuckleBrassMat.metalness = 0.96;
      turnbuckleBrassMat.emissive.set(0x000000);
      turnbuckleBrassMat.emissiveIntensity = 0;
      socketBrassMat.color.set('#e8bd59');
      socketBrassMat.roughness = 0.22;
      socketBrassMat.metalness = 0.96;
      socketBrassMat.emissive.set(0x000000);
      socketBrassMat.emissiveIntensity = 0;
      piezoMat.color.set('#f6d784');
      piezoMat.roughness = 0.16;
      piezoMat.metalness = 0.95;
      piezoMat.emissive.set(0x000000);
      piezoMat.emissiveIntensity = 0;
      steelStandMat.color.set('#0f1014');
      steelStandMat.roughness = 0.58;
      steelStandMat.metalness = 0.42;
      rubberMat.color.set('#0b0b0d');
      masterBoxMat.color.set('#0b0c0f');
      masterBoxMat.roughness = 0.38;
      masterBoxMat.metalness = 0.65;
      outriggerMat.color.set('#141518');
      cableMat.color.set('#090a0c');
    } else {
      // Faithful CAD engineering hardware palette
      carbonMat.color.set(0xffffff);
      carbonMat.roughness = 0.44;
      carbonMat.metalness = 0.18;
      collarBlueMat.color.set('#22599a');
      collarBlueMat.roughness = 0.34;
      collarBlueMat.metalness = 0.72;
      pcbGreenMat.color.set('#183d2c');
      pcbGreenMat.roughness = 0.56;
      pcbGreenMat.metalness = 0.22;
      turnbuckleBrassMat.color.set('#d4a83f');
      turnbuckleBrassMat.roughness = 0.26;
      turnbuckleBrassMat.metalness = 0.92;
      turnbuckleBrassMat.emissive.set(0x000000);
      turnbuckleBrassMat.emissiveIntensity = 0;
      socketBrassMat.color.set('#c99c35');
      socketBrassMat.roughness = 0.30;
      socketBrassMat.metalness = 0.90;
      socketBrassMat.emissive.set(0x000000);
      socketBrassMat.emissiveIntensity = 0;
      piezoMat.color.set('#e6c562');
      piezoMat.roughness = 0.22;
      piezoMat.metalness = 0.88;
      piezoMat.emissive.set(0x000000);
      piezoMat.emissiveIntensity = 0;
      steelStandMat.color.set('#464d56');
      steelStandMat.roughness = 0.52;
      steelStandMat.metalness = 0.65;
      rubberMat.color.set('#232830');
      masterBoxMat.color.set('#1a2736');
      masterBoxMat.roughness = 0.46;
      masterBoxMat.metalness = 0.48;
      outriggerMat.color.set('#252a30');
      cableMat.color.set('#15181d');
    }
  }

  // --- Dynamic Frame Update Function (zero allocations) ---
  function updateDynamicState(
    asm: TensegrityAssembly,
    press: PressResponseState,
    energies: Float32Array,
    phases: Float32Array,
    frozenFlags: Uint8Array,
    sustainOn: boolean,
    visualExaggeration: number,
    isPressMode: boolean,
    selectedHub: number,
    proMode: boolean,
    isDay = false
  ): void {
    // 1. Update hub positions (with tasteful visual exaggeration so mm-scale deflections read clearly in 3D)
    for (let i = 0; i < hubs.length; i++) {
      const hv = hubs[i];
      const disp = press.hubDisplacements[i];
      hv.currentPos.set(
        hv.restPos.x + disp.x * visualExaggeration,
        hv.restPos.y + disp.y * visualExaggeration,
        hv.restPos.z + disp.z * visualExaggeration
      );
      hv.group.position.copy(hv.currentPos);

      const isTarget = i === selectedHub && !hv.isEndRing;
      if (isTarget && (press.forceN > 0.2 || isPressMode)) {
        const t = Math.min(1, press.forceN / 22);
        if (isDay) {
          hv.sphereMat.color.copy(COLOR_HUB_IDLE_DAY).lerp(COLOR_HUB_PRESSED, t * 0.72 + (isPressMode ? 0.18 : 0));
          hv.sphereMat.emissive.set('#f59e0b');
          hv.sphereMat.emissiveIntensity = 0.36 + t * 0.55;
        } else {
          _colorTmp.set(proMode ? '#f0c869' : '#cfa33b');
          hv.sphereMat.color.copy(_colorTmp).lerp(COLOR_HUB_PRESSED, t * 0.72 + (isPressMode ? 0.18 : 0));
          hv.sphereMat.emissive.set(proMode ? '#ffbe58' : '#ff8f28');
          hv.sphereMat.emissiveIntensity = 0.22 + t * 0.55;
        }
      } else if (isDay) {
        hv.sphereMat.color.copy(COLOR_HUB_IDLE_DAY);
        hv.sphereMat.emissive.set('#e59a0e');
        hv.sphereMat.emissiveIntensity = 0.34;
      } else {
        hv.sphereMat.color.set(proMode ? '#f0c869' : '#cfa33b');
        hv.sphereMat.emissiveIntensity = 0;
      }
    }

    // Press mode ring indicator around selected interior hub
    const targetHub = hubs[selectedHub];
    if (targetHub && !targetHub.isEndRing && (isPressMode || press.forceN > 0.3)) {
      pressIndicator.visible = true;
      pressIndicator.position.copy(targetHub.currentPos);
      pressIndicator.rotation.set(0, Math.PI / 2, 0);
      const pulse = 1 + (press.forceN / 30) * 0.32;
      pressIndicator.scale.setScalar(pulse);
    } else {
      pressIndicator.visible = false;
    }

    // 2. Update struts, strain collars & green node PCB modules
    for (let i = 0; i < struts.length; i++) {
      const sv = struts[i];
      const s = asm.struts[i];
      const pA = hubs[s.hubA].currentPos;
      const pB = hubs[s.hubB].currentPos;
      orientCylinderBetween(sv.tubeMesh, pA, pB, 0.96);

      _vDir.subVectors(pB, pA);
      const len = _vDir.length();
      if (len < 1e-5) continue;
      _vDir.multiplyScalar(1 / len);
      _quat.setFromUnitVectors(_vUp, _vDir);

      // Blue strain collars near strut ends
      sv.collarA.position.copy(pA).addScaledVector(_vDir, 0.088);
      sv.collarA.quaternion.copy(_quat);
      sv.collarB.position.copy(pB).addScaledVector(_vDir, -0.088);
      sv.collarB.quaternion.copy(_quat);

      // Green node electronics PCB seated neatly alongside the strut toward its interior
      const mid = _vMid.addVectors(pA, pB).multiplyScalar(0.5);
      _vRing.set(0, mid.y - asm.standCenterY, mid.z).normalize();
      sv.pcbMesh.position.copy(mid).addScaledVector(_vRing, -0.032).addScaledVector(_vDir, -0.04);
      sv.pcbMesh.quaternion.copy(_quat);
    }

    // 3. Update dynamic glowing bowed strings & turnbuckles
    for (let i = 0; i < wires.length; i++) {
      const wv = wires[i];
      const w = asm.wires[i];
      const pA = hubs[w.hubA].currentPos;
      const pB = hubs[w.hubB].currentPos;
      const energy = energies[i] || 0;
      const isFrozen = frozenFlags[i] === 1;
      const cents = press.wireCentsDelta[i] || 0;

      // Standing-wave bow amplitude: crisp visible arch matching reference images
      const bowAmp = energy > 0.005 ? 0.036 * energy : 0;
      const harmonicMix = isFrozen ? 0.1 : 0.22;

      updateRibbonTube(
        wv.coreGeo,
        pA,
        pB,
        wv.vibAxis,
        wv.baseRadius * (1 + energy * 0.65),
        wv.segments,
        wv.radialSides,
        bowAmp,
        phases[i] || 0,
        harmonicMix
      );

      // Hit proxy cylinder spans chord cleanly
      orientCylinderBetween(wv.hitMesh, pA, pB, 1.0);

      // Color & incandescent glow response (NormalBlending warm amber aura in Day mode so it never vanishes on white)
      const baseColor = isDay
        ? wv.isWound
          ? COLOR_DAY_GOLD_WOUND
          : COLOR_DAY_GOLD_WIRE
        : wv.isWound
          ? COLOR_IDLE_WOUND
          : COLOR_IDLE_PLAIN;

      if (isFrozen) {
        wv.coreMat.color.copy(baseColor).lerp(isDay ? new THREE.Color('#0284c7') : COLOR_FROZEN_CORE, 0.85);
        wv.coreMat.emissive.copy(isDay ? new THREE.Color('#0ea5e9') : COLOR_FROZEN_EMISSIVE);
        wv.coreMat.emissiveIntensity = isDay ? 0.9 : 1.9;
        wv.glowMesh.visible = true;
        wv.glowMat.color.set(isDay ? '#38bdf8' : '#57b8ff');
        wv.glowMat.opacity = isDay ? 0.34 + energy * 0.18 : 0.34 + energy * 0.16;
        wv.haloMesh.visible = true;
        wv.haloMat.color.set(isDay ? '#0ea5e9' : '#38a3ff');
        wv.haloMat.opacity = isDay ? 0.16 + energy * 0.1 : 0.14 + energy * 0.08;
      } else if (energy > 0.01) {
        if (isDay) {
          wv.coreMat.color.copy(baseColor).lerp(new THREE.Color('#ffd452'), Math.min(1, energy * 0.9));
          wv.coreMat.emissive.copy(COLOR_DAY_GOLD_EMISSIVE);
          wv.coreMat.emissiveIntensity = 0.45 + energy * 1.15;
          wv.glowMesh.visible = true;
          wv.glowMat.color.copy(COLOR_DAY_HALO_INNER);
          wv.glowMat.opacity = Math.min(0.62, 0.24 + energy * 0.42);
          wv.haloMesh.visible = true;
          wv.haloMat.color.copy(COLOR_DAY_HALO_OUTER);
          wv.haloMat.opacity = Math.min(0.32, 0.12 + energy * 0.22);
        } else {
          wv.coreMat.color.copy(baseColor).lerp(COLOR_ACTIVE_CORE, Math.min(1, energy * 1.25));
          wv.coreMat.emissive.copy(COLOR_ACTIVE_EMISSIVE);
          wv.coreMat.emissiveIntensity = energy * 2.5;
          wv.glowMesh.visible = true;
          wv.glowMat.color.set('#ffbc4c');
          wv.glowMat.opacity = Math.min(0.56, energy * 0.5);
          wv.haloMesh.visible = true;
          wv.haloMat.color.set('#ff7b14');
          wv.haloMat.opacity = Math.min(0.24, energy * 0.22);
        }
      } else if (Math.abs(cents) > 12) {
        // Subtle pitch-tension tint when morphed by hub press
        const t = Math.min(1, Math.abs(cents) / 220);
        _colorTmp.copy(cents > 0 ? COLOR_DETUNE_SHARP : COLOR_DETUNE_FLAT);
        wv.coreMat.color.copy(baseColor).lerp(_colorTmp, t * 0.65);
        wv.coreMat.emissive.copy(_colorTmp);
        wv.coreMat.emissiveIntensity = isDay ? 0.25 + t * 0.45 : t * 0.6;
        wv.glowMesh.visible = isDay;
        wv.haloMesh.visible = false;
        if (isDay) {
          wv.glowMat.color.copy(_colorTmp);
          wv.glowMat.opacity = 0.16 + t * 0.16;
        }
      } else if (isDay) {
        // Subtle radiant golden glow halo around every resting string in Day mode
        wv.coreMat.color.copy(baseColor);
        wv.coreMat.emissive.copy(COLOR_DAY_GOLD_EMISSIVE);
        wv.coreMat.emissiveIntensity = 0.36;
        wv.glowMesh.visible = true;
        wv.glowMat.color.copy(COLOR_DAY_HALO_INNER);
        wv.glowMat.opacity = 0.24;
        wv.haloMesh.visible = true;
        wv.haloMat.color.copy(COLOR_DAY_HALO_OUTER);
        wv.haloMat.opacity = 0.11;
      } else {
        wv.coreMat.color.copy(baseColor);
        wv.coreMat.emissiveIntensity = 0;
        wv.glowMesh.visible = false;
        wv.haloMesh.visible = false;
      }

      if (wv.glowMesh.visible) {
        updateRibbonTube(
          wv.glowGeo,
          pA,
          pB,
          wv.vibAxis,
          wv.haloRadius * (0.9 + energy * 0.45),
          wv.segments,
          wv.radialSides,
          bowAmp,
          phases[i] || 0,
          harmonicMix
        );
      }
      if (wv.haloMesh.visible) {
        updateRibbonTube(
          wv.haloGeo,
          pA,
          pB,
          wv.vibAxis,
          wv.outerHaloRadius * (0.85 + energy * 0.4),
          wv.segments,
          wv.radialSides,
          bowAmp,
          phases[i] || 0,
          harmonicMix
        );
      }
    }

    // Turnbuckle barrels follow both ends of their wire cleanly
    for (const tb of turnbuckles) {
      const w = asm.wires[tb.wireIndex];
      const pA = hubs[w.hubA].currentPos;
      const pB = hubs[w.hubB].currentPos;
      _vDir.subVectors(pB, pA);
      const len = _vDir.length();
      if (len < 1e-5) continue;
      _vDir.multiplyScalar(1 / len);
      _quat.setFromUnitVectors(_vUp, _vDir);
      tb.mesh.quaternion.copy(_quat);
      if (tb.end === 'A') {
        tb.mesh.position.copy(pA).addScaledVector(_vDir, 0.036);
      } else {
        tb.mesh.position.copy(pB).addScaledVector(_vDir, -0.036);
      }
    }

    // 4. Update outrigger sustain coils & amber energize glow
    for (const cv of coils) {
      const s = asm.struts[cv.strutIndex];
      const w = asm.wires[cv.wireIndex];
      const sA = hubs[s.hubA].currentPos;
      const sB = hubs[s.hubB].currentPos;
      const wA = hubs[w.hubA].currentPos;
      const wB = hubs[w.hubB].currentPos;

      const mount = _vA.lerpVectors(sA, sB, cv.strutT);
      const wirePt = _vB.lerpVectors(wA, wB, cv.wireT);
      _vDir.subVectors(wirePt, mount);
      const rawDist = _vDir.length();
      if (rawDist < 1e-5) continue;
      _vDir.multiplyScalar(1 / rawDist);
      const armLen = Math.max(0.025, rawDist - 0.012);
      const tip = _vMid.copy(mount).addScaledVector(_vDir, armLen);

      orientCylinderBetween(cv.armMesh, mount, tip, 1.0);
      cv.coilMesh.position.copy(tip);
      _quat.setFromUnitVectors(_vUp, _vDir);
      cv.coilMesh.quaternion.copy(_quat);

      const wireE = energies[cv.wireIndex] || 0;
      const coilLit = sustainOn ? Math.max(0.32, wireE * 1.45) : wireE * 0.45;
      cv.coilMat.emissiveIntensity = coilLit;
      if (proMode) {
        _colorTmp.set('#d4a846');
        cv.coilMat.color.copy(_colorTmp).lerp(COLOR_ACTIVE_EMISSIVE, Math.min(1, coilLit * 0.55));
      } else {
        cv.coilMat.color.copy(COLOR_COIL_IDLE).lerp(COLOR_COIL_ACTIVE, Math.min(1, coilLit * 0.6));
      }
    }
  }

  return {
    root,
    hubs,
    struts,
    wires,
    coils,
    turnbuckles,
    wireHitMeshes,
    hubHitMeshes,
    pressIndicator,
    applyTheme,
    updateDynamicState,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
