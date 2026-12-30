import * as THREE from 'three';

export interface ProceduralTextureSet {
  carbonAlbedo: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  floorGrid: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  studioBackdrop: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates all procedural surface textures via HTML5 2D canvas (zero external assets / zero 404s).
 */
export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Woven 2x2 twill carbon-fibre albedo + bump
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 256;
  cfCanvas.height = 256;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#181b20';
  cfCtx.fillRect(0, 0, 256, 256);

  const cell = 8;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const ix = x / cell;
      const iy = y / cell;
      const diag = (ix + iy) % 4;
      const bright = diag < 2;
      const grad = cfCtx.createLinearGradient(
        x,
        bright ? y : y + cell,
        x + cell,
        bright ? y + cell : y
      );
      if (bright) {
        grad.addColorStop(0, '#14171b');
        grad.addColorStop(0.5, '#2b3038');
        grad.addColorStop(1, '#14171b');
      } else {
        grad.addColorStop(0, '#101216');
        grad.addColorStop(0.5, '#22262e');
        grad.addColorStop(1, '#101216');
      }
      cfCtx.fillStyle = grad;
      cfCtx.fillRect(x, y, cell, cell);
    }
  }
  const carbonAlbedo = new THREE.CanvasTexture(cfCanvas);
  carbonAlbedo.colorSpace = THREE.SRGBColorSpace;
  carbonAlbedo.wrapS = carbonAlbedo.wrapT = THREE.RepeatWrapping;
  carbonAlbedo.repeat.set(2, 12);
  carbonAlbedo.anisotropy = maxAnisotropy;

  const cfBumpCanvas = document.createElement('canvas');
  cfBumpCanvas.width = 256;
  cfBumpCanvas.height = 256;
  const cfbCtx = cfBumpCanvas.getContext('2d')!;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 4;
      cfbCtx.fillStyle = diag < 2 ? '#c8c8c8' : '#585858';
      cfbCtx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }
  const carbonBump = new THREE.CanvasTexture(cfBumpCanvas);
  carbonBump.wrapS = carbonBump.wrapT = THREE.RepeatWrapping;
  carbonBump.repeat.set(2, 12);
  carbonBump.anisotropy = maxAnisotropy;

  // 2. Machined brushed brass roughness micro-variation
  const brassCanvas = document.createElement('canvas');
  brassCanvas.width = 256;
  brassCanvas.height = 256;
  const bCtx = brassCanvas.getContext('2d')!;
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 50 + Math.floor(Math.sin(y * 1.7) * 18 + ((y * 37) % 24));
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, 256, 1);
  }
  const brassRoughness = new THREE.CanvasTexture(brassCanvas);
  brassRoughness.wrapS = brassRoughness.wrapT = THREE.RepeatWrapping;
  brassRoughness.repeat.set(2, 2);
  brassRoughness.anisotropy = maxAnisotropy;

  // 3. Deep obsidian-navy studio floor grid matching the reference renders
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 512;
  gridCanvas.height = 512;
  const gCtx = gridCanvas.getContext('2d')!;
  gCtx.fillStyle = '#04080e';
  gCtx.fillRect(0, 0, 512, 512);

  // Subtle minor subdivisions
  gCtx.strokeStyle = 'rgba(26, 52, 76, 0.24)';
  gCtx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const p = (i * 512) / 4;
    gCtx.beginPath();
    gCtx.moveTo(p, 0);
    gCtx.lineTo(p, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, p);
    gCtx.lineTo(512, p);
    gCtx.stroke();
  }
  // Primary hairline grid border
  gCtx.strokeStyle = 'rgba(48, 92, 130, 0.58)';
  gCtx.lineWidth = 2;
  gCtx.strokeRect(1, 1, 510, 510);

  const floorGrid = new THREE.CanvasTexture(gridCanvas);
  floorGrid.colorSpace = THREE.SRGBColorSpace;
  floorGrid.wrapS = floorGrid.wrapT = THREE.RepeatWrapping;
  floorGrid.repeat.set(28, 28);
  floorGrid.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow decal
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sCtx = shCanvas.getContext('2d')!;
  const rg = sCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  rg.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  rg.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = rg;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 5. Luxury warm bronze-taupe backlit studio cyclorama (matching Professional Mode silhouette lighting)
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 512;
  bgCanvas.height = 512;
  const bgCtx = bgCanvas.getContext('2d')!;
  const vert = bgCtx.createLinearGradient(0, 0, 0, 512);
  vert.addColorStop(0.0, 'rgba(6, 5, 4, 0)');
  vert.addColorStop(0.24, 'rgba(26, 20, 14, 0.45)');
  vert.addColorStop(0.56, 'rgba(116, 90, 62, 0.92)');
  vert.addColorStop(0.76, 'rgba(164, 130, 92, 0.85)');
  vert.addColorStop(0.92, 'rgba(58, 44, 30, 0.45)');
  vert.addColorStop(1.0, 'rgba(6, 5, 4, 0)');
  bgCtx.fillStyle = vert;
  bgCtx.fillRect(0, 0, 512, 512);

  // Soft warm backlit radial studio hotspot slightly right-of-center behind the silhouette
  const spot = bgCtx.createRadialGradient(296, 360, 14, 296, 340, 250);
  spot.addColorStop(0, 'rgba(222, 184, 136, 0.65)');
  spot.addColorStop(0.42, 'rgba(148, 114, 76, 0.28)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  bgCtx.fillStyle = spot;
  bgCtx.fillRect(0, 0, 512, 512);

  const studioBackdrop = new THREE.CanvasTexture(bgCanvas);
  studioBackdrop.colorSpace = THREE.SRGBColorSpace;

  return {
    carbonAlbedo,
    carbonBump,
    brassRoughness,
    floorGrid,
    contactShadow,
    studioBackdrop,
    dispose: () => {
      carbonAlbedo.dispose();
      carbonBump.dispose();
      brassRoughness.dispose();
      floorGrid.dispose();
      contactShadow.dispose();
      studioBackdrop.dispose();
    },
  };
}
