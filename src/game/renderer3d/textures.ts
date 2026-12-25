/**
 * Ant Colony 3D - Procedural PBR Textures (Zero External Assets / Zero 404s)
 * Generates crisp SRGB albedo maps and linear bump/roughness maps via HTML5 2D Canvas.
 */

import * as THREE from 'three';

export interface ProceduralTexturePack {
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  dirtWallAlbedo: THREE.CanvasTexture;
  dirtWallBump: THREE.CanvasTexture;
  rockWallAlbedo: THREE.CanvasTexture;
  rockWallBump: THREE.CanvasTexture;
  mucusAlbedo: THREE.CanvasTexture;
  mucusBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Subterranean Cavern Soil Floor (Rich Deep Volcanic Earth — High Figure-Ground Contrast)
  const [floorC, floorCtx] = makeCanvas(512);
  const [floorBumpC, floorBumpCtx] = makeCanvas(512);
  {
    const rand = seededRand(4109);
    floorCtx.fillStyle = '#201713';
    floorCtx.fillRect(0, 0, 512, 512);
    floorBumpCtx.fillStyle = '#7c7c7c';
    floorBumpCtx.fillRect(0, 0, 512, 512);

    // Subtle organic damp earth & slate variations
    for (let i = 0; i < 110; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 22 + rand() * 62;
      const warm = rand() > 0.5;
      const g = floorCtx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, warm ? 'rgba(54, 37, 26, 0.36)' : 'rgba(18, 13, 12, 0.45)');
      g.addColorStop(1, 'rgba(32, 23, 19, 0)');
      floorCtx.fillStyle = g;
      floorCtx.beginPath();
      floorCtx.arc(x, y, r, 0, Math.PI * 2);
      floorCtx.fill();

      const bg = floorBumpCtx.createRadialGradient(x, y, 2, x, y, r);
      bg.addColorStop(0, warm ? 'rgba(165,165,165,0.28)' : 'rgba(65,65,65,0.34)');
      bg.addColorStop(1, 'rgba(124,124,124,0)');
      floorBumpCtx.fillStyle = bg;
      floorBumpCtx.beginPath();
      floorBumpCtx.arc(x, y, r, 0, Math.PI * 2);
      floorBumpCtx.fill();
    }

    // Dark earthen pebbles and slate stones (no bright pale speckles)
    for (let i = 0; i < 240; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 1.6 + rand() * 4.6;
      const shade = Math.floor(24 + rand() * 24);
      floorCtx.fillStyle = `rgb(${shade + 10}, ${shade + 4}, ${Math.max(10, shade)})`;
      floorCtx.beginPath();
      floorCtx.ellipse(x, y, r, r * (0.6 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
      floorCtx.fill();

      const bVal = Math.floor(135 + rand() * 85);
      floorBumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      floorBumpCtx.beginPath();
      floorBumpCtx.ellipse(x, y, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
      floorBumpCtx.fill();
    }

    // Subtle carved cavern stone fissures
    floorCtx.strokeStyle = 'rgba(10, 7, 5, 0.48)';
    floorBumpCtx.strokeStyle = 'rgba(26, 26, 26, 0.6)';
    floorCtx.lineWidth = 1.6;
    floorBumpCtx.lineWidth = 2.2;
    for (let i = 0; i < 20; i++) {
      let cx = rand() * 512;
      let cy = rand() * 512;
      floorCtx.beginPath();
      floorBumpCtx.beginPath();
      floorCtx.moveTo(cx, cy);
      floorBumpCtx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rand() - 0.5) * 48;
        cy += (rand() - 0.5) * 48;
        floorCtx.lineTo(cx, cy);
        floorBumpCtx.lineTo(cx, cy);
      }
      floorCtx.stroke();
      floorBumpCtx.stroke();
    }
  }

  // 2. Stratified Dirt Wall Texture (Warm Terracotta/Umber Clay + Roots)
  const [dirtC, dirtCtx] = makeCanvas(256);
  const [dirtBumpC, dirtBumpCtx] = makeCanvas(256);
  {
    const rand = seededRand(7721);
    const grad = dirtCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#7c5537');
    grad.addColorStop(0.28, '#66432a');
    grad.addColorStop(0.65, '#4e331f');
    grad.addColorStop(1, '#362114');
    dirtCtx.fillStyle = grad;
    dirtCtx.fillRect(0, 0, 256, 256);

    dirtBumpCtx.fillStyle = '#808080';
    dirtBumpCtx.fillRect(0, 0, 256, 256);

    // Horizontal sediment strata bands
    for (let y = 0; y < 256; y += 10) {
      const h = 4 + rand() * 8;
      const lighter = rand() > 0.45;
      dirtCtx.fillStyle = lighter ? 'rgba(148, 104, 68, 0.22)' : 'rgba(36, 20, 10, 0.28)';
      dirtCtx.fillRect(0, y, 256, h);
      dirtBumpCtx.fillStyle = lighter ? 'rgba(205,205,205,0.28)' : 'rgba(55,55,55,0.34)';
      dirtBumpCtx.fillRect(0, y, 256, h);
    }

    // Embedded clods & stones
    for (let i = 0; i < 160; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const rx = 2 + rand() * 8;
      const ry = 2 + rand() * 5;
      const isStone = rand() > 0.84;
      dirtCtx.fillStyle = isStone ? '#6e655c' : rand() > 0.5 ? '#5c3c24' : '#855c3c';
      dirtCtx.beginPath();
      dirtCtx.ellipse(x, y, rx, ry, rand() * 0.4, 0, Math.PI * 2);
      dirtCtx.fill();

      const bv = isStone ? 225 : Math.floor(90 + rand() * 110);
      dirtBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      dirtBumpCtx.beginPath();
      dirtBumpCtx.ellipse(x, y, rx, ry, rand() * 0.4, 0, Math.PI * 2);
      dirtBumpCtx.fill();
    }
  }

  // 3. Stratified Basalt Rock Wall Texture (Dark Slate + Mineral Veins)
  const [rockC, rockCtx] = makeCanvas(256);
  const [rockBumpC, rockBumpCtx] = makeCanvas(256);
  {
    const rand = seededRand(9943);
    const grad = rockCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#5a5f6c');
    grad.addColorStop(0.35, '#434854');
    grad.addColorStop(0.75, '#2f333d');
    grad.addColorStop(1, '#20232b');
    rockCtx.fillStyle = grad;
    rockCtx.fillRect(0, 0, 256, 256);

    rockBumpCtx.fillStyle = '#808080';
    rockBumpCtx.fillRect(0, 0, 256, 256);

    // Angular basalt facets
    for (let i = 0; i < 90; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 14 + rand() * 34;
      const h = 10 + rand() * 28;
      const lum = Math.floor(42 + rand() * 52);
      rockCtx.fillStyle = `rgba(${lum}, ${lum + 4}, ${lum + 14}, 0.52)`;
      rockCtx.fillRect(x, y, w, h);

      const bv = Math.floor(60 + rand() * 155);
      rockBumpCtx.fillStyle = `rgba(${bv},${bv},${bv},0.6)`;
      rockBumpCtx.fillRect(x, y, w, h);
    }

    // Quartz / ore fracture glints
    rockCtx.strokeStyle = 'rgba(182, 200, 224, 0.26)';
    rockCtx.lineWidth = 1.4;
    rockBumpCtx.strokeStyle = 'rgba(30, 30, 30, 0.75)';
    rockBumpCtx.lineWidth = 2.2;
    for (let i = 0; i < 16; i++) {
      let x = rand() * 256;
      let y = rand() * 256;
      rockCtx.beginPath();
      rockBumpCtx.beginPath();
      rockCtx.moveTo(x, y);
      rockBumpCtx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 44;
        y += (rand() - 0.35) * 40;
        rockCtx.lineTo(x, y);
        rockBumpCtx.lineTo(x, y);
      }
      rockCtx.stroke();
      rockBumpCtx.stroke();
    }
  }

  // 4. Organic Bioluminescent Mucus Creep Texture
  const [mucusC, mucusCtx] = makeCanvas(256);
  const [mucusBumpC, mucusBumpCtx] = makeCanvas(256);
  {
    const rand = seededRand(3117);
    mucusCtx.fillStyle = '#33164a';
    mucusCtx.fillRect(0, 0, 256, 256);
    mucusBumpCtx.fillStyle = '#707070';
    mucusBumpCtx.fillRect(0, 0, 256, 256);

    // Organic cellular pockets
    for (let i = 0; i < 64; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 10 + rand() * 28;
      const g = mucusCtx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(139, 68, 199, 0.42)');
      g.addColorStop(0.6, 'rgba(78, 30, 118, 0.25)');
      g.addColorStop(1, 'rgba(51, 22, 74, 0)');
      mucusCtx.fillStyle = g;
      mucusCtx.beginPath();
      mucusCtx.arc(x, y, r, 0, Math.PI * 2);
      mucusCtx.fill();

      const bg = mucusBumpCtx.createRadialGradient(x, y, 2, x, y, r);
      bg.addColorStop(0, 'rgba(230,230,230,0.48)');
      bg.addColorStop(1, 'rgba(90,90,90,0)');
      mucusBumpCtx.fillStyle = bg;
      mucusBumpCtx.beginPath();
      mucusBumpCtx.arc(x, y, r, 0, Math.PI * 2);
      mucusBumpCtx.fill();
    }

    // Bioluminescent magenta veins
    mucusCtx.strokeStyle = 'rgba(216, 118, 255, 0.36)';
    mucusCtx.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      let x = rand() * 256;
      let y = rand() * 256;
      mucusCtx.beginPath();
      mucusCtx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 42;
        y += (rand() - 0.5) * 42;
        mucusCtx.lineTo(x, y);
      }
      mucusCtx.stroke();
    }
  }

  // 5. Soft Radial Contact Shadow Disc
  const [shadowC, shadowCtx] = makeCanvas(128);
  {
    const g = shadowCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(6, 4, 2, 0.72)');
    g.addColorStop(0.55, 'rgba(8, 5, 3, 0.38)');
    g.addColorStop(1, 'rgba(8, 5, 3, 0)');
    shadowCtx.fillStyle = g;
    shadowCtx.fillRect(0, 0, 128, 128);
  }

  const floorAlbedo = configureTexture(floorC, true, aniso, 1, 1);
  const floorBump = configureTexture(floorBumpC, false, aniso, 1, 1);
  const dirtWallAlbedo = configureTexture(dirtC, true, aniso, 1, 1);
  const dirtWallBump = configureTexture(dirtBumpC, false, aniso, 1, 1);
  const rockWallAlbedo = configureTexture(rockC, true, aniso, 1, 1);
  const rockWallBump = configureTexture(rockBumpC, false, aniso, 1, 1);
  const mucusAlbedo = configureTexture(mucusC, true, aniso, 1, 1);
  const mucusBump = configureTexture(mucusBumpC, false, aniso, 1, 1);
  const contactShadow = new THREE.CanvasTexture(shadowC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    floorAlbedo,
    floorBump,
    dirtWallAlbedo,
    dirtWallBump,
    rockWallAlbedo,
    rockWallBump,
    mucusAlbedo,
    mucusBump,
    contactShadow,
    dispose: () => {
      floorAlbedo.dispose();
      floorBump.dispose();
      dirtWallAlbedo.dispose();
      dirtWallBump.dispose();
      rockWallAlbedo.dispose();
      rockWallBump.dispose();
      mucusAlbedo.dispose();
      mucusBump.dispose();
      contactShadow.dispose();
    },
  };
}
