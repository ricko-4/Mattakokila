import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import {
  EXACT_TWIST_RAD,
  MODULE_PITCH_M,
  RING_RADIUS_M,
  STAND_CENTER_Y_M,
  TensegrityAssembly,
} from '../engine/tensegrity';

export type CadVariant = 'standard' | 'collapsible' | 'early';

export interface CadComponentDef {
  id: string;
  label: string;
  filename: string;
  description: string;
  qtyLabel: string;
  material: string;
  variant: CadVariant | 'both';
}

export const STANDARD_COMPONENTS: ReadonlyArray<CadComponentDef> = [
  {
    id: 'full-assembly',
    label: 'Full Assembly',
    filename: 'mattakokila-full-assembly.stl',
    description: 'Exact assembled Mattakokilā replica matching MKL-CAD-001.',
    qtyLabel: '1× Set',
    material: 'Multi-part',
    variant: 'standard',
  },
  {
    id: 'hubs-all',
    label: 'All Brass Hubs',
    filename: 'mattakokila-brass-hubs-all.stl',
    description: '15 machined brass spheres with dual vector-aligned strut sockets & piezos.',
    qtyLabel: '3N+3×',
    material: 'Machined Brass',
    variant: 'standard',
  },
  {
    id: 'single-hub',
    label: 'Single Hub Node',
    filename: 'mattakokila-single-hub-node.stl',
    description: '1:1 brass ball-joint node with dual strut socket collars, isolator, and piezo disc.',
    qtyLabel: '1× Part',
    material: 'Machined Brass',
    variant: 'standard',
  },
  {
    id: 'struts-all',
    label: 'All CFRP Struts',
    filename: 'mattakokila-cfrp-struts-all.stl',
    description: 'All 600 mm crossing CFRP 20/17 mm tubes.',
    qtyLabel: '3N×',
    material: 'CFRP 20/17 mm',
    variant: 'standard',
  },
  {
    id: 'single-strut',
    label: 'Single 600mm Strut',
    filename: 'mattakokila-single-strut-600mm.stl',
    description: '1:1 rigid Ø20.4 mm CFRP strut tube with dual blue strain collars.',
    qtyLabel: '1× Part',
    material: 'CFRP 20/17 mm',
    variant: 'standard',
  },
  {
    id: 'strain-collars',
    label: 'Strain Collars',
    filename: 'mattakokila-strain-collars.stl',
    description: 'All anodized blue HX711 press-force strain collars mounted near strut ends.',
    qtyLabel: '6N×',
    material: 'Anodized Alu',
    variant: 'standard',
  },
  {
    id: 'node-pcbs',
    label: 'Node Boards',
    filename: 'mattakokila-node-boards.stl',
    description: 'All forest-green RP2040 / ADS8688 node electronics enclosures.',
    qtyLabel: '3N×',
    material: 'FR4 Enclosure',
    variant: 'standard',
  },
  {
    id: 'wires-ring',
    label: 'Ring Wires',
    filename: 'mattakokila-wires-ring.stl',
    description: 'All steel music wires connecting the three hubs around each ring.',
    qtyLabel: '3N+3×',
    material: 'Steel Wire',
    variant: 'standard',
  },
  {
    id: 'wires-longitudinal',
    label: 'Longitudinal Wires',
    filename: 'mattakokila-wires-longitudinal.stl',
    description: 'All longitudinal plain & wound steel wires spanning between rings.',
    qtyLabel: '3N×',
    material: 'Wound/Plain Steel',
    variant: 'standard',
  },
  {
    id: 'turnbuckles',
    label: 'Turnbuckles',
    filename: 'mattakokila-turnbuckles-all.stl',
    description: 'Precision brass tuning turnbuckle barrels at both ends of every wire.',
    qtyLabel: '2× / wire',
    material: 'Brass',
    variant: 'standard',
  },
  {
    id: 'coils-outriggers',
    label: 'Sustainer Coils',
    filename: 'mattakokila-sustainer-coils.stl',
    description: '12 copper electromagnetic sustain bobbins on steel outrigger arms.',
    qtyLabel: '3N×',
    material: 'Copper / Steel',
    variant: 'standard',
  },
  {
    id: 'cradles-stand',
    label: 'Rail Stand & Cradles',
    filename: 'mattakokila-rail-stand-cradles.stl',
    description: 'Single central steel rail, T-feet, vertical posts & flat rubber-pad cradle cups.',
    qtyLabel: '1× Stand',
    material: 'Steel / Rubber',
    variant: 'standard',
  },
  {
    id: 'master-box',
    label: 'Master Box & Cable',
    filename: 'mattakokila-master-box.stl',
    description: 'Dark navy Teensy 4.1 master enclosure with brass M12 bezels & bus umbilical.',
    qtyLabel: '1× Unit',
    material: 'Anodized Alu',
    variant: 'standard',
  },
];

export const COLLAPSIBLE_COMPONENTS: ReadonlyArray<CadComponentDef> = [
  {
    id: 'full-assembly',
    label: 'Collapsible Replica',
    filename: 'mattakokila-collapsible-assembly.stl',
    description: 'Exact Mattakokilā replica fitted with 3-stage telescoping struts & sliding rail.',
    qtyLabel: '1× Set',
    material: 'Multi-part',
    variant: 'collapsible',
  },
  {
    id: 'struts-all',
    label: 'Telescopic Struts',
    filename: 'mattakokila-telescopic-struts-all.stl',
    description: 'All 3-stage nested CFRP compression struts with blue cam-lock collars.',
    qtyLabel: '3N×',
    material: 'CFRP / Alu',
    variant: 'collapsible',
  },
  {
    id: 'single-telescopic-strut',
    label: 'Single Telescopic Strut',
    filename: 'mattakokila-single-telescopic-strut.stl',
    description: '1:1 shrinking strut (outer tube, mid sleeve, inner rod & dual lock collars).',
    qtyLabel: '1× Part',
    material: 'CFRP / Alu',
    variant: 'collapsible',
  },
  {
    id: 'cam-lock-collar',
    label: 'Cam-Lock Collar',
    filename: 'mattakokila-cam-lock-collar.stl',
    description: 'Quick-release split clamp collar with brass lever boss.',
    qtyLabel: '6N×',
    material: 'Anodized Alu',
    variant: 'collapsible',
  },
  {
    id: 'rail-sleeve',
    label: 'Sliding Rail Sleeve',
    filename: 'mattakokila-sliding-rail-sleeve.stl',
    description: 'Central rectangular telescoping sleeve wrapping the main steel stand beam.',
    qtyLabel: '1× Part',
    material: 'Steel / Delrin',
    variant: 'collapsible',
  },
  {
    id: 'hubs-all',
    label: 'Compact Hubs',
    filename: 'mattakokila-collapsible-hubs-all.stl',
    description: 'Exact brass hubs with vector-aligned sockets positioned at collapsed pitch.',
    qtyLabel: '3N+3×',
    material: 'Machined Brass',
    variant: 'collapsible',
  },
  {
    id: 'cradles-stand',
    label: 'Sliding Rail Stand',
    filename: 'mattakokila-sliding-rail-stand.stl',
    description: 'Central telescoping square rail, T-feet, posts & rubber-pad hub cradles.',
    qtyLabel: '1× Stand',
    material: 'Steel / Rubber',
    variant: 'collapsible',
  },
];

export const EARLY_COMPONENTS: ReadonlyArray<CadComponentDef> = [
  {
    id: 'full-assembly',
    label: 'Full 3-Strut Array',
    filename: 'tensegrity-acoustic-array-full.stl',
    description: 'My May 2025 single-prism Tensegrity Acoustic Array (3 white struts, 6 orange nodes, 9 cables).',
    qtyLabel: '1× Prism',
    material: 'Multi-part',
    variant: 'early',
  },
  {
    id: 'struts-all',
    label: '3 Rigid Struts',
    filename: 'tensegrity-acoustic-array-struts.stl',
    description: 'The original 3 crossing compression rods of the single-cell simplex.',
    qtyLabel: '3× Struts',
    material: 'Rigid Tube',
    variant: 'early',
  },
  {
    id: 'single-strut',
    label: 'Single Early Strut',
    filename: 'tensegrity-acoustic-array-single-strut.stl',
    description: 'Single Ø35 mm compression rod with end-cap sockets.',
    qtyLabel: '1× Part',
    material: 'Rigid Tube',
    variant: 'early',
  },
  {
    id: 'hubs-all',
    label: '6 Node End Caps',
    filename: 'tensegrity-acoustic-array-nodes.stl',
    description: 'Six rounded orange end caps terminating the 3 struts.',
    qtyLabel: '6× Caps',
    material: 'Printed Cap',
    variant: 'early',
  },
  {
    id: 'cables-top',
    label: '3 Top Active Cables',
    filename: 'tensegrity-acoustic-array-top-cables.stl',
    description: 'The 3 highlighted sky-blue upper tension tendons radiating from the apex node.',
    qtyLabel: '3× Cables',
    material: 'Tension Wire',
    variant: 'early',
  },
  {
    id: 'cables-base',
    label: '6 Base Frame Cables',
    filename: 'tensegrity-acoustic-array-base-cables.stl',
    description: 'The 6 lower/side equilibrium tension wires completing the 3-strut simplex.',
    qtyLabel: '6× Cables',
    material: 'Steel Wire',
    variant: 'early',
  },
];

export interface CollapseMetrics {
  collapsePct: number;
  extendedLengthM: number;
  currentLengthM: number;
  collapsedMinLengthM: number;
  lengthReductionPct: number;
  extendedStrutM: number;
  currentStrutM: number;
  collapsedMinStrutM: number;
  currentPitchM: number;
  currentTwistDeg: number;
}

const MIN_COLLAPSED_PITCH_M = 0.14;
const MIN_COLLAPSED_TWIST_RAD = 1.08;

export function computeCollapseMetrics(
  assembly: TensegrityAssembly,
  collapsePct: number
): CollapseMetrics {
  const t = Math.max(0, Math.min(1, collapsePct));
  const pitch = MODULE_PITCH_M + (MIN_COLLAPSED_PITCH_M - MODULE_PITCH_M) * t;
  const twist = EXACT_TWIST_RAD + (MIN_COLLAPSED_TWIST_RAD - EXACT_TWIST_RAD) * t;
  const R = RING_RADIUS_M;

  const chordAt = (tw: number) => 2 * R * Math.sin(tw / 2);
  const strutAt = (p: number, tw: number) => Math.sqrt(p * p + chordAt(tw) ** 2);

  const extendedLengthM = assembly.modules * MODULE_PITCH_M;
  const collapsedMinLengthM = assembly.modules * MIN_COLLAPSED_PITCH_M;
  const currentLengthM = assembly.modules * pitch;

  const extendedStrutM = strutAt(MODULE_PITCH_M, EXACT_TWIST_RAD);
  const collapsedMinStrutM = strutAt(MIN_COLLAPSED_PITCH_M, MIN_COLLAPSED_TWIST_RAD);
  const currentStrutM = strutAt(pitch, twist);

  return {
    collapsePct: t,
    extendedLengthM,
    currentLengthM,
    collapsedMinLengthM,
    lengthReductionPct: ((extendedLengthM - currentLengthM) / extendedLengthM) * 100,
    extendedStrutM,
    currentStrutM,
    collapsedMinStrutM,
    currentPitchM: pitch,
    currentTwistDeg: (twist * 180) / Math.PI,
  };
}

export interface BuiltCadModel {
  root: THREE.Group;
  groupsByComponent: Record<string, THREE.Group>;
  metrics: CollapseMetrics;
  dispose: () => void;
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function makeAlignedCylinder(
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  radiusTop: number,
  radiusBottom: number,
  radialSegments: number,
  mat: THREE.Material
): THREE.Mesh {
  _dir.subVectors(pB, pA);
  const len = Math.max(1e-4, _dir.length());
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, len, radialSegments, 1);
  const mesh = new THREE.Mesh(geo, mat);
  _mid.copy(pA).add(pB).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  _quat.setFromUnitVectors(_up, _dir.normalize());
  mesh.quaternion.copy(_quat);
  return mesh;
}

/**
 * Builds the exact 3-strut equilibrium tensegrity prism representing the earliest
 * "Tensegrity Acoustic Array" prototype (3 white struts, 6 orange node caps,
 * 3 sky-blue upper tendons & 6 steel-grey base tendons).
 */
export function buildEarlyTensegrityArray(options?: {
  componentId?: string;
}): BuiltCadModel {
  const matStrutWhite = new THREE.MeshStandardMaterial({
    color: '#dce1e8',
    metalness: 0.12,
    roughness: 0.42,
  });
  const matCapOrange = new THREE.MeshStandardMaterial({
    color: '#ee9242',
    metalness: 0.16,
    roughness: 0.34,
  });
  const matCableBlue = new THREE.MeshStandardMaterial({
    color: '#3aa8e8',
    metalness: 0.28,
    roughness: 0.3,
  });
  const matCableGrey = new THREE.MeshStandardMaterial({
    color: '#7d8796',
    metalness: 0.58,
    roughness: 0.36,
  });

  const groups: Record<string, THREE.Group> = {
    'struts-all': new THREE.Group(),
    'hubs-all': new THREE.Group(),
    'cables-top': new THREE.Group(),
    'cables-base': new THREE.Group(),
    'single-strut': new THREE.Group(),
  };
  Object.entries(groups).forEach(([k, g]) => {
    g.name = `early_array_${k}`;
  });

  // Self-equilibrating horizontal 3-strut tensegrity simplex (twist = +150° = 5π/6)
  // Oriented to match the earliest prototype photograph closely.
  const halfLen = 0.31; // 620 mm overall length (compact vs. 1,837 mm current)
  const R = 0.205;
  const cy = 0.245;
  const baseAngle = (165 * Math.PI) / 180;
  const twist = (150 * Math.PI) / 180;

  const ringA: THREE.Vector3[] = [];
  const ringB: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const thA = baseAngle + (i * Math.PI * 2) / 3;
    const thB = thA + twist;
    ringA.push(new THREE.Vector3(-halfLen, cy + R * Math.cos(thA), R * Math.sin(thA)));
    ringB.push(new THREE.Vector3(halfLen, cy + R * Math.cos(thB), R * Math.sin(thB)));
  }

  // 3 thick white crossing struts (A_i -> B_i)
  for (let i = 0; i < 3; i++) {
    groups['struts-all'].add(
      makeAlignedCylinder(ringA[i], ringB[i], 0.0175, 0.0175, 20, matStrutWhite)
    );
  }

  // 6 warm orange end-cap nodes (paired sphere + socket bevel for clean printable silhouette)
  const capGeo = new THREE.SphereGeometry(0.0225, 22, 16);
  const collarGeo = new THREE.CylinderGeometry(0.0195, 0.0195, 0.012, 20);
  const allNodes = [...ringA, ...ringB];
  for (let i = 0; i < allNodes.length; i++) {
    const p = allNodes[i];
    const opp = i < 3 ? ringB[i] : ringA[i - 3];
    const nodeGroup = new THREE.Group();
    nodeGroup.position.copy(p);
    nodeGroup.add(new THREE.Mesh(capGeo, matCapOrange));

    _dir.subVectors(opp, p).normalize();
    const col = new THREE.Mesh(collarGeo, matStrutWhite);
    _quat.setFromUnitVectors(_up, _dir);
    col.quaternion.copy(_quat);
    col.position.copy(_dir).multiplyScalar(0.015);
    nodeGroup.add(col);

    groups['hubs-all'].add(nodeGroup);
  }

  // 9 classic simplex cables: 3 Ring A + 3 Ring B + 3 Diagonal (A_i -> B_{(i+2)%3})
  const edges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [3, 4],
    [4, 5],
    [5, 3],
    [0, 5],
    [1, 3],
    [2, 4],
  ];

  // Find the highest node (apex) so its 3 connected tendons glow sky-blue just like the earliest photo
  let apexIdx = 0;
  for (let i = 1; i < allNodes.length; i++) {
    if (allNodes[i].y > allNodes[apexIdx].y) apexIdx = i;
  }

  for (const [a, b] of edges) {
    const isTopTendon = a === apexIdx || b === apexIdx;
    const target = isTopTendon ? groups['cables-top'] : groups['cables-base'];
    const mat = isTopTendon ? matCableBlue : matCableGrey;
    const rad = isTopTendon ? 0.0044 : 0.0033;
    target.add(makeAlignedCylinder(allNodes[a], allNodes[b], rad, rad, 10, mat));
  }

  // Standalone single strut for zoomed STL export
  groups['single-strut'].add(
    makeAlignedCylinder(new THREE.Vector3(-0.34, 0, 0), new THREE.Vector3(0.34, 0, 0), 0.0175, 0.0175, 22, matStrutWhite)
  );
  [-0.34, 0.34].forEach((ex) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0225, 22, 16), matCapOrange);
    cap.position.set(ex, 0, 0);
    groups['single-strut'].add(cap);
  });

  const root = new THREE.Group();
  const fullGroup = new THREE.Group();
  fullGroup.name = 'tensegrity_acoustic_array_full';
  fullGroup.add(groups['struts-all'], groups['hubs-all'], groups['cables-top'], groups['cables-base']);

  const targetId = options?.componentId ?? 'full-assembly';
  if (targetId === 'full-assembly' || !groups[targetId]) {
    root.add(fullGroup);
  } else {
    root.add(groups[targetId]);
    const box = new THREE.Box3().setFromObject(groups[targetId]);
    const c = box.getCenter(new THREE.Vector3());
    groups[targetId].position.sub(c);
  }

  const allMaterials = [matStrutWhite, matCapOrange, matCableBlue, matCableGrey];
  const dispose = () => {
    const geos = new Set<THREE.BufferGeometry>();
    Object.values(groups).forEach((g) => {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          geos.add((obj as THREE.Mesh).geometry);
        }
      });
    });
    geos.forEach((g) => g.dispose());
    allMaterials.forEach((m) => m.dispose());
  };

  return {
    root,
    groupsByComponent: { ...groups, 'full-assembly': fullGroup },
    metrics: {
      collapsePct: 0,
      extendedLengthM: 0.62,
      currentLengthM: 0.62,
      collapsedMinLengthM: 0.62,
      lengthReductionPct: 0,
      extendedStrutM: 0.68,
      currentStrutM: 0.68,
      collapsedMinStrutM: 0.68,
      currentPitchM: 0.62,
      currentTwistDeg: 150,
    },
    dispose,
  };
}

/**
 * Builds the exact 1:1 visual & geometric replica of the Mattakokilā CAD design (MKL-CAD-001)
 * matching src/scene/buildMattakokila.ts and the engineering reference renders.
 */
export function buildCadAssembly(
  assembly: TensegrityAssembly,
  options: {
    collapsible: boolean;
    collapsePct: number;
    componentId?: string;
    isDay?: boolean;
    variant?: CadVariant;
  }
): BuiltCadModel {
  if (options.variant === 'early') {
    return buildEarlyTensegrityArray({ componentId: options.componentId });
  }
  const { collapsible } = options;
  const t = collapsible ? Math.max(0, Math.min(1, options.collapsePct)) : 0;
  const metrics = computeCollapseMetrics(assembly, t);

  const pitch = metrics.currentPitchM;
  const twist = (metrics.currentTwistDeg * Math.PI) / 180;
  const R = RING_RADIUS_M;
  const N = assembly.modules;
  const totalLen = N * pitch;
  const centerY = STAND_CENTER_Y_M;

  // Exact replica materials matching buildMattakokila.ts & MKL-CAD-001 renders
  const matBrass = new THREE.MeshStandardMaterial({
    color: '#cfa33b',
    metalness: 0.88,
    roughness: 0.25,
  });
  const matBrassSocket = new THREE.MeshStandardMaterial({
    color: '#c4962e',
    metalness: 0.84,
    roughness: 0.3,
  });
  const matCarbon = new THREE.MeshStandardMaterial({
    color: '#1f2328',
    metalness: 0.22,
    roughness: 0.42,
  });
  const matCarbonMid = new THREE.MeshStandardMaterial({
    color: '#343a42',
    metalness: 0.32,
    roughness: 0.36,
  });
  const matCollarBlue = new THREE.MeshStandardMaterial({
    color: '#2c6ec9',
    metalness: 0.52,
    roughness: 0.32,
  });
  const matPcbGreen = new THREE.MeshStandardMaterial({
    color: '#193f2c',
    metalness: 0.18,
    roughness: 0.5,
  });
  const matPiezo = new THREE.MeshStandardMaterial({
    color: '#e6e8ec',
    metalness: 0.45,
    roughness: 0.35,
  });
  const matIsolator = new THREE.MeshStandardMaterial({
    color: '#1e2024',
    metalness: 0.1,
    roughness: 0.82,
  });
  const matSteelStand = new THREE.MeshStandardMaterial({
    color: '#888f98',
    metalness: 0.65,
    roughness: 0.38,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: '#5f646d',
    metalness: 0.08,
    roughness: 0.82,
  });
  const matWirePlain = new THREE.MeshStandardMaterial({
    color: '#cfd4dc',
    metalness: 0.82,
    roughness: 0.24,
  });
  const matWireWound = new THREE.MeshStandardMaterial({
    color: '#aeb5bf',
    metalness: 0.84,
    roughness: 0.28,
  });
  const matCoil = new THREE.MeshStandardMaterial({
    color: '#c25420',
    metalness: 0.72,
    roughness: 0.3,
  });
  const matOutrigger = new THREE.MeshStandardMaterial({
    color: '#252a30',
    metalness: 0.45,
    roughness: 0.45,
  });
  const matMasterBox = new THREE.MeshStandardMaterial({
    color: '#142336',
    metalness: 0.4,
    roughness: 0.42,
  });
  const matCable = new THREE.MeshStandardMaterial({
    color: '#181b20',
    metalness: 0.12,
    roughness: 0.72,
  });

  const groups: Record<string, THREE.Group> = {
    'hubs-all': new THREE.Group(),
    'struts-all': new THREE.Group(),
    'strain-collars': new THREE.Group(),
    'node-pcbs': new THREE.Group(),
    'wires-ring': new THREE.Group(),
    'wires-longitudinal': new THREE.Group(),
    turnbuckles: new THREE.Group(),
    'coils-outriggers': new THREE.Group(),
    'cradles-stand': new THREE.Group(),
    'master-box': new THREE.Group(),
  };

  Object.entries(groups).forEach(([k, g]) => {
    g.name = `mattakokila_${k}`;
  });

  // Compute hub positions matching buildTensegrityAssembly exactly (with optional collapse interpolation)
  const hubPos: THREE.Vector3[] = [];
  const hubRad: THREE.Vector3[] = [];

  if (!collapsible || t === 0) {
    // Exact 1:1 coordinates straight from the physics engine assembly!
    for (const h of assembly.hubs) {
      hubPos.push(new THREE.Vector3(h.restPos.x, h.restPos.y, h.restPos.z));
      hubRad.push(new THREE.Vector3(h.radialDir.x, h.radialDir.y, h.radialDir.z).normalize());
    }
  } else {
    // Smoothly preserve exact initial phase angle from assembly.hubs[0..2] so t=0 seamlessly matches
    const baseAngle = Math.atan2(
      assembly.hubs[0].restPos.z,
      assembly.hubs[0].restPos.y - centerY
    );
    const ringCount = N + 1;
    let runningAngle = baseAngle;
    for (let r = 0; r < ringCount; r++) {
      const x = -totalLen * 0.5 + r * pitch;
      for (let s = 0; s < 3; s++) {
        const theta = runningAngle + (s * Math.PI * 2) / 3;
        const cy = Math.cos(theta);
        const sz = Math.sin(theta);
        hubPos.push(new THREE.Vector3(x, centerY + cy * R, sz * R));
        hubRad.push(new THREE.Vector3(0, cy, sz).normalize());
      }
      const chirality = r % 2 === 0 ? 1 : -1;
      runningAngle += chirality * twist;
    }
  }

  // --- 1. Hubs (exact brass sphere + isolator + piezo disc + REAL vector-aligned strut sockets!) ---
  const hubSphereGeo = new THREE.SphereGeometry(0.0185, 18, 14);
  const socketGeo = new THREE.CylinderGeometry(0.0128, 0.0128, 0.032, 12);
  const piezoDiscGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.003, 14);
  const isolatorGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14);

  for (const h of assembly.hubs) {
    const p = hubPos[h.index];
    const rad = hubRad[h.index];
    const hg = new THREE.Group();
    hg.position.copy(p);

    const sphere = new THREE.Mesh(hubSphereGeo, matBrass);
    hg.add(sphere);

    const iso = new THREE.Mesh(isolatorGeo, matIsolator);
    const pz = new THREE.Mesh(piezoDiscGeo, matPiezo);
    _quat.setFromUnitVectors(_up, rad);
    iso.quaternion.copy(_quat);
    iso.position.copy(rad).multiplyScalar(0.019);
    pz.quaternion.copy(_quat);
    pz.position.copy(rad).multiplyScalar(0.0225);
    hg.add(iso, pz);

    // Exact socket collars oriented along every connected strut
    for (const s of assembly.struts) {
      if (s.hubA !== h.index && s.hubB !== h.index) continue;
      const otherIdx = s.hubA === h.index ? s.hubB : s.hubA;
      const other = hubPos[otherIdx];
      _dir.subVectors(other, p).normalize();
      const sock = new THREE.Mesh(socketGeo, matBrassSocket);
      _quat.setFromUnitVectors(_up, _dir);
      sock.quaternion.copy(_quat);
      sock.position.copy(_dir).multiplyScalar(0.026);
      hg.add(sock);
    }

    groups['hubs-all'].add(hg);
  }

  // --- 2. Struts, Blue HX711 Strain Collars & Forest-Green Node PCB Boxes ---
  const collarGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.034, 14);
  const pcbGeo = new THREE.BoxGeometry(0.072, 0.024, 0.042);

  for (const s of assembly.struts) {
    const pA = hubPos[s.hubA];
    const pB = hubPos[s.hubB];
    const fullDir = pB.clone().sub(pA);
    const len = fullDir.length();
    if (len < 1e-4) continue;
    const unitDir = fullDir.clone().multiplyScalar(1 / len);
    const strutQuat = new THREE.Quaternion().setFromUnitVectors(_up, unitDir);

    if (!collapsible) {
      const tubeA = pA.clone().lerp(pB, 0.02);
      const tubeB = pB.clone().lerp(pA, 0.02);
      groups['struts-all'].add(makeAlignedCylinder(tubeA, tubeB, 0.0102, 0.0102, 14, matCarbon));

      // Exact blue HX711 strain collars 88 mm from each strut end
      const cA = new THREE.Mesh(collarGeo, matCollarBlue);
      cA.position.copy(pA).addScaledVector(unitDir, 0.088);
      cA.quaternion.copy(strutQuat);
      const cB = new THREE.Mesh(collarGeo, matCollarBlue);
      cB.position.copy(pB).addScaledVector(unitDir, -0.088);
      cB.quaternion.copy(strutQuat);
      groups['strain-collars'].add(cA, cB);
    } else {
      // 3-stage telescoping CFRP tube with blue cam-lock collars
      const s1End = pA.clone().lerp(pB, 0.44);
      const s2Start = pA.clone().lerp(pB, 0.34);
      const s2End = pA.clone().lerp(pB, 0.72);
      const s3Start = pA.clone().lerp(pB, 0.62);
      groups['struts-all'].add(makeAlignedCylinder(pA, s1End, 0.0125, 0.0125, 14, matCarbon));
      groups['struts-all'].add(makeAlignedCylinder(s2Start, s2End, 0.0102, 0.0102, 14, matCarbonMid));
      groups['struts-all'].add(makeAlignedCylinder(s3Start, pB, 0.008, 0.008, 12, matSteelStand));

      const lk1 = new THREE.Mesh(collarGeo, matCollarBlue);
      lk1.position.copy(pA).lerp(pB, 0.44);
      lk1.quaternion.copy(strutQuat);
      lk1.scale.set(1.12, 0.85, 1.12);
      const lk2 = new THREE.Mesh(collarGeo, matCollarBlue);
      lk2.position.copy(pA).lerp(pB, 0.71);
      lk2.quaternion.copy(strutQuat);
      lk2.scale.set(0.95, 0.85, 0.95);
      groups['strain-collars'].add(lk1, lk2);
    }

    // Exact forest-green node electronics PCB box seated inward along strut (matches reference renders!)
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const ringOut = new THREE.Vector3(0, mid.y - centerY, mid.z).normalize();
    const pcb = new THREE.Mesh(pcbGeo, matPcbGreen);
    pcb.position.copy(mid).addScaledVector(ringOut, -0.032).addScaledVector(unitDir, -0.04);
    pcb.quaternion.copy(strutQuat);
    groups['node-pcbs'].add(pcb);
  }

  // --- 3. Steel Wires & Brass Turnbuckles ---
  const tbGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.042, 8);
  for (const w of assembly.wires) {
    const pA = hubPos[w.hubA];
    const pB = hubPos[w.hubB];
    const rad = w.isWound ? 0.0029 : 0.0022;
    const targetGroup = w.kind === 'ring' ? groups['wires-ring'] : groups['wires-longitudinal'];
    const mat = w.isWound ? matWireWound : matWirePlain;
    targetGroup.add(makeAlignedCylinder(pA, pB, rad, rad, 8, mat));

    const wDir = pB.clone().sub(pA);
    const wLen = wDir.length();
    if (wLen < 1e-4) continue;
    wDir.multiplyScalar(1 / wLen);
    const wQuat = new THREE.Quaternion().setFromUnitVectors(_up, wDir);

    const tbA = new THREE.Mesh(tbGeo, matBrassSocket);
    tbA.position.copy(pA).addScaledVector(wDir, 0.048);
    tbA.quaternion.copy(wQuat);
    const tbB = new THREE.Mesh(tbGeo, matBrassSocket);
    tbB.position.copy(pB).addScaledVector(wDir, -0.048);
    tbB.quaternion.copy(wQuat);
    groups.turnbuckles.add(tbA, tbB);
  }

  // --- 4. Copper Electromagnetic Sustainer Coils & Outrigger Arms ---
  const coilGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.028, 14);
  for (const c of assembly.coils) {
    const st = assembly.struts[c.strutIndex];
    const w = assembly.wires[c.wireIndex];
    if (!st || !w) continue;
    const mount = hubPos[st.hubA].clone().lerp(hubPos[st.hubB], c.strutT);
    const wPt = hubPos[w.hubA].clone().lerp(hubPos[w.hubB], c.wireT);
    const span = wPt.clone().sub(mount);
    const d = span.length();
    if (d < 1e-4) continue;
    const armDir = span.clone().multiplyScalar(1 / d);
    const tip = mount.clone().lerp(wPt, collapsible ? 0.72 : 0.9);

    groups['coils-outriggers'].add(makeAlignedCylinder(mount, tip, 0.0042, 0.0042, 8, matOutrigger));
    const bobbin = new THREE.Mesh(coilGeo, matCoil);
    bobbin.position.copy(tip);
    bobbin.quaternion.setFromUnitVectors(_up, armDir);
    groups['coils-outriggers'].add(bobbin);
  }

  // --- 5. EXACT Single Central Steel Rail Stand, T-Feet & Rubber-Pad Hub Cradles ---
  const railLength = totalLen + 0.36;
  const railY = 0.048;
  const railGeo = new THREE.BoxGeometry(railLength, 0.042, 0.044);
  const railMesh = new THREE.Mesh(railGeo, matSteelStand);
  railMesh.position.set(0, railY, 0);
  groups['cradles-stand'].add(railMesh);

  if (collapsible) {
    const sleeveGeo = new THREE.BoxGeometry(Math.max(0.22, railLength * 0.44), 0.052, 0.054);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, matCollarBlue);
    sleeveMesh.position.set(0, railY, 0);
    groups['cradles-stand'].add(sleeveMesh);
  }

  const footXs =
    N <= 4
      ? [-totalLen / 2 - 0.11, totalLen / 2 + 0.11]
      : [-totalLen / 2 - 0.11, 0, totalLen / 2 + 0.11];
  const footGeo = new THREE.BoxGeometry(0.056, 0.026, 0.42);
  for (const fx of footXs) {
    const foot = new THREE.Mesh(footGeo, matSteelStand);
    foot.position.set(fx, 0.013, 0);
    groups['cradles-stand'].add(foot);
  }

  const cradleRingSet = new Set(assembly.hubs.filter((h) => h.hasCradle).map((h) => h.ring));
  const padGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.022, 18);
  cradleRingSet.forEach((ringIdx) => {
    const ringHubs = assembly.hubs
      .filter((h) => h.ring === ringIdx)
      .map((h) => hubPos[h.index])
      .sort((a, b) => a.y - b.y);
    const lowHub = ringHubs[0];
    if (!lowHub) return;
    const topY = lowHub.y - 0.024;
    const post = makeAlignedCylinder(
      new THREE.Vector3(lowHub.x, railY, lowHub.z),
      new THREE.Vector3(lowHub.x, topY, lowHub.z),
      0.016,
      0.018,
      14,
      matSteelStand
    );
    groups['cradles-stand'].add(post);

    const pad = new THREE.Mesh(padGeo, matRubber);
    pad.position.set(lowHub.x, topY, lowHub.z);
    groups['cradles-stand'].add(pad);
  });

  // --- 6. EXACT Master Control Box (Teensy 4.1) & Curved Umbilical Bus Cable ---
  const boxX = totalLen / 2 + 0.02;
  const boxZ = -0.22;
  const masterGeo = new THREE.BoxGeometry(0.24, 0.072, 0.17);
  const masterMesh = new THREE.Mesh(masterGeo, matMasterBox);
  masterMesh.position.set(boxX, 0.036, boxZ);
  groups['master-box'].add(masterMesh);

  const bezelGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.008, 12);
  [-0.06, -0.02].forEach((dx) => {
    const bez = new THREE.Mesh(bezelGeo, matBrassSocket);
    bez.rotation.x = Math.PI / 2;
    bez.position.set(boxX + dx, 0.038, boxZ + 0.086);
    groups['master-box'].add(bez);
  });

  const endHub = hubPos[hubPos.length - 1];
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(boxX + 0.09, 0.042, boxZ + 0.02),
    new THREE.Vector3(endHub.x + 0.13, 0.16, boxZ * 0.65),
    new THREE.Vector3(endHub.x + 0.06, endHub.y - 0.08, endHub.z - 0.04),
    new THREE.Vector3(endHub.x, endHub.y - 0.015, endHub.z),
  ]);
  const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 22, 0.0055, 8, false), matCable);
  groups['master-box'].add(cableMesh);

  // --- Standalone 1:1 Single-Component Parts (for zoomed individual STL inspection & printing!) ---
  const refHub = assembly.hubs[Math.min(6, assembly.hubs.length - 1)];
  const refHubPos = hubPos[refHub.index];
  const singleHubGroup = new THREE.Group();
  singleHubGroup.name = 'mattakokila_single_hub_node';
  singleHubGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.0185, 24, 18), matBrass));
  const refRad = hubRad[refHub.index];
  const sIso = new THREE.Mesh(isolatorGeo, matIsolator);
  const sPz = new THREE.Mesh(piezoDiscGeo, matPiezo);
  _quat.setFromUnitVectors(_up, refRad);
  sIso.quaternion.copy(_quat);
  sIso.position.copy(refRad).multiplyScalar(0.019);
  sPz.quaternion.copy(_quat);
  sPz.position.copy(refRad).multiplyScalar(0.0225);
  singleHubGroup.add(sIso, sPz);
  for (const s of assembly.struts) {
    if (s.hubA !== refHub.index && s.hubB !== refHub.index) continue;
    const otherIdx = s.hubA === refHub.index ? s.hubB : s.hubA;
    _dir.subVectors(hubPos[otherIdx], refHubPos).normalize();
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.0128, 0.0128, 0.032, 16), matBrassSocket);
    _quat.setFromUnitVectors(_up, _dir);
    sock.quaternion.copy(_quat);
    sock.position.copy(_dir).multiplyScalar(0.026);
    singleHubGroup.add(sock);
  }
  groups['single-hub'] = singleHubGroup;

  const singleStrutGroup = new THREE.Group();
  singleStrutGroup.name = 'mattakokila_single_strut_600mm';
  singleStrutGroup.add(
    makeAlignedCylinder(new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(0.3, 0, 0), 0.0102, 0.0102, 18, matCarbon)
  );
  [-0.212, 0.212].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.034, 18), matCollarBlue);
    col.rotation.z = Math.PI / 2;
    col.position.set(cx, 0, 0);
    singleStrutGroup.add(col);
  });
  groups['single-strut'] = singleStrutGroup;

  const singleTeleStrutGroup = new THREE.Group();
  singleTeleStrutGroup.name = 'mattakokila_single_telescopic_strut';
  const sHalf = metrics.currentStrutM * 0.5;
  singleTeleStrutGroup.add(
    makeAlignedCylinder(
      new THREE.Vector3(-sHalf, 0, 0),
      new THREE.Vector3(-sHalf + 2 * sHalf * 0.44, 0, 0),
      0.013,
      0.013,
      18,
      matCarbon
    )
  );
  singleTeleStrutGroup.add(
    makeAlignedCylinder(
      new THREE.Vector3(-sHalf + 2 * sHalf * 0.34, 0, 0),
      new THREE.Vector3(-sHalf + 2 * sHalf * 0.72, 0, 0),
      0.0104,
      0.0104,
      18,
      matCarbonMid
    )
  );
  singleTeleStrutGroup.add(
    makeAlignedCylinder(
      new THREE.Vector3(-sHalf + 2 * sHalf * 0.62, 0, 0),
      new THREE.Vector3(sHalf, 0, 0),
      0.008,
      0.008,
      16,
      matSteelStand
    )
  );
  [0.44, 0.71].forEach((u, idx) => {
    const lk = new THREE.Mesh(
      new THREE.CylinderGeometry(idx === 0 ? 0.016 : 0.0135, idx === 0 ? 0.016 : 0.0135, 0.028, 18),
      matCollarBlue
    );
    lk.rotation.z = Math.PI / 2;
    lk.position.set(-sHalf + 2 * sHalf * u, 0, 0);
    singleTeleStrutGroup.add(lk);
  });
  groups['single-telescopic-strut'] = singleTeleStrutGroup;

  const camLockGroup = new THREE.Group();
  camLockGroup.name = 'mattakokila_cam_lock_collar';
  camLockGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0048, 14, 28), matCollarBlue));
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.009, 0.008), matBrassSocket);
  lever.position.set(0.022, 0.004, 0);
  lever.rotation.z = 0.25;
  camLockGroup.add(lever);
  groups['cam-lock-collar'] = camLockGroup;

  const railSleeveGroup = new THREE.Group();
  railSleeveGroup.name = 'mattakokila_sliding_rail_sleeve';
  railSleeveGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.054), matCollarBlue));
  railSleeveGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.042), matSteelStand));
  groups['rail-sleeve'] = railSleeveGroup;

  // Assemble the root displayed object based on componentId
  const root = new THREE.Group();
  const fullGroup = new THREE.Group();
  fullGroup.name = collapsible ? 'mattakokila_collapsible_full' : 'mattakokila_full_assembly';
  [
    'hubs-all',
    'struts-all',
    'strain-collars',
    'node-pcbs',
    'wires-ring',
    'wires-longitudinal',
    'turnbuckles',
    'coils-outriggers',
    'cradles-stand',
    'master-box',
  ].forEach((k) => {
    fullGroup.add(groups[k]);
  });

  const targetId = options.componentId ?? 'full-assembly';
  if (targetId === 'full-assembly') {
    root.add(fullGroup);
  } else if (groups[targetId]) {
    root.add(groups[targetId]);
    const box = new THREE.Box3().setFromObject(groups[targetId]);
    const c = box.getCenter(new THREE.Vector3());
    groups[targetId].position.sub(c);
  } else {
    root.add(fullGroup);
  }

  const allMaterials = [
    matBrass,
    matBrassSocket,
    matCarbon,
    matCarbonMid,
    matCollarBlue,
    matPcbGreen,
    matPiezo,
    matIsolator,
    matSteelStand,
    matRubber,
    matWirePlain,
    matWireWound,
    matCoil,
    matOutrigger,
    matMasterBox,
    matCable,
  ];

  const dispose = () => {
    const geos = new Set<THREE.BufferGeometry>();
    Object.values(groups).forEach((g) => {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          geos.add((obj as THREE.Mesh).geometry);
        }
      });
    });
    geos.forEach((g) => g.dispose());
    allMaterials.forEach((m) => m.dispose());
  };

  return {
    root,
    groupsByComponent: { ...groups, 'full-assembly': fullGroup },
    metrics,
    dispose,
  };
}

export function inspectCadObject(obj: THREE.Object3D): {
  triangles: number;
  sizeMm: { x: number; y: number; z: number };
} {
  let triangles = 0;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const g = mesh.geometry;
    if (g.index) {
      triangles += g.index.count / 3;
    } else if (g.attributes.position) {
      triangles += g.attributes.position.count / 3;
    }
  });
  const box = new THREE.Box3().setFromObject(obj);
  const sz = box.getSize(new THREE.Vector3());
  return {
    triangles: Math.round(triangles),
    sizeMm: {
      x: Math.round(sz.x * 1000),
      y: Math.round(sz.y * 1000),
      z: Math.round(sz.z * 1000),
    },
  };
}

export function exportComponentToStl(
  assembly: TensegrityAssembly,
  options: {
    collapsible: boolean;
    collapsePct: number;
    componentId: string;
    binary?: boolean;
    variant?: CadVariant;
  }
): { blob: Blob; filename: string; asciiPreview: string; triangles: number } {
  const resolvedVariant: CadVariant = options.variant ?? (options.collapsible ? 'collapsible' : 'standard');
  const built = buildCadAssembly(assembly, {
    collapsible: resolvedVariant === 'collapsible',
    collapsePct: options.collapsePct,
    componentId: options.componentId,
    variant: resolvedVariant,
  });

  const exportRoot = built.root.clone(true);
  exportRoot.scale.setScalar(1000);
  exportRoot.updateMatrixWorld(true);

  const exporter = new STLExporter();
  const { triangles } = inspectCadObject(built.root);

  const catalog =
    resolvedVariant === 'early'
      ? EARLY_COMPONENTS
      : resolvedVariant === 'collapsible'
        ? COLLAPSIBLE_COMPONENTS
        : STANDARD_COMPONENTS;
  const def = catalog.find((c) => c.id === options.componentId);
  const baseName = def?.filename ?? `mattakokila-${options.componentId}.stl`;
  const filename =
    resolvedVariant === 'collapsible' && options.componentId === 'full-assembly'
      ? `mattakokila-collapsible-${Math.round(options.collapsePct * 100)}pct.stl`
      : baseName;

  let blob: Blob;
  let asciiPreview = '';
  if (options.binary === false) {
    const ascii = exporter.parse(exportRoot, { binary: false });
    blob = new Blob([ascii], { type: 'model/stl;charset=utf-8' });
    asciiPreview = ascii.slice(0, 4200);
  } else {
    const dataView = exporter.parse(exportRoot, { binary: true });
    const bytes = new Uint8Array(
      dataView.buffer as ArrayBuffer,
      dataView.byteOffset,
      dataView.byteLength
    );
    blob = new Blob([bytes], { type: 'application/octet-stream' });
    const asciiSample = exporter.parse(exportRoot, { binary: false });
    asciiPreview = asciiSample.slice(0, 3200);
  }

  built.dispose();
  return { blob, filename, asciiPreview, triangles };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
