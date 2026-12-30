/**
 * Ant Colony 3D - Resource Worker Procedural PBR Texture Pack
 * Generates 100% procedural CanvasTexture PBR maps for the Resource Worker's
 * stitched saddle-brown leather food satchel (albedo, bump, roughness) and
 * faceted honey-amber food nuggets carried on her back.
 *
 * Obsidian chitin, bioluminescent gaster, antique gold trim, and striated mandibles
 * share the forged PBR maps from ClassicQueenTexturePack for seamless caste cohesion.
 */

import * as THREE from 'three';

export interface ResourceWorkerTexturePack {
  leatherAlbedo: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  foodAlbedo: THREE.CanvasTexture;
  foodBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create 2D canvas context for worker procedural textures');
  }
  return { canvas, ctx };
}

function hash2d(x: number, y: number, seed: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates stitched saddle-brown leather satchel PBR maps + faceted golden nectar nugget maps.
 * Safe in headless Node environments (returns null when `document` is unavailable).
 */
export function createResourceWorkerTexturePack(maxAnisotropy = 4): ResourceWorkerTexturePack | null {
  if (typeof document === 'undefined') {
    return null;
  }

  // 1. STITCHED SADDLE-BROWN LEATHER BACKPACK (256x256)
  const size = 256;
  const alb = makeCanvas(size, size);
  const bmp = makeCanvas(size, size);
  const rgh = makeCanvas(size, size);

  // Base warm saddle leather gradient (richer near base, slightly sunlit on upper folds)
  const baseGrad = alb.ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#8d603c');
  baseGrad.addColorStop(0.45, '#7a5030');
  baseGrad.addColorStop(1, '#5e3b22');
  alb.ctx.fillStyle = baseGrad;
  alb.ctx.fillRect(0, 0, size, size);

  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  // Matte woven leather canvas roughness (~0.84 -> RGB 214)
  rgh.ctx.fillStyle = '#d6d6d6';
  rgh.ctx.fillRect(0, 0, size, size);

  // Organic pebbled leather hide micro-grain & subtle creases
  for (let i = 0; i < 1600; i++) {
    const x = hash2d(i, 1, 11) * size;
    const y = hash2d(i, 2, 17) * size;
    const r = 1.2 + hash2d(i, 3, 23) * 3.2;
    const bright = hash2d(i, 4, 29) > 0.5;
    alb.ctx.fillStyle = bright ? 'rgba(176, 126, 80, 0.14)' : 'rgba(54, 30, 14, 0.18)';
    alb.ctx.beginPath();
    alb.ctx.arc(x, y, r, 0, Math.PI * 2);
    alb.ctx.fill();

    bmp.ctx.fillStyle = bright ? 'rgba(205, 205, 205, 0.16)' : 'rgba(65, 65, 65, 0.18)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bmp.ctx.fill();
  }

  // Diagonal wear creases & canvas fold wrinkles
  for (let c = 0; c < 18; c++) {
    const y0 = (c / 18) * size + (hash2d(c, 5, 31) - 0.5) * 14;
    alb.ctx.strokeStyle = 'rgba(48, 26, 12, 0.24)';
    alb.ctx.lineWidth = 1.5 + hash2d(c, 6, 37) * 2.0;
    alb.ctx.beginPath();
    alb.ctx.moveTo(0, y0);
    alb.ctx.bezierCurveTo(size * 0.35, y0 + 8, size * 0.65, y0 - 6, size, y0 + 4);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = 'rgba(55, 55, 55, 0.32)';
    bmp.ctx.lineWidth = 2.0;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(0, y0);
    bmp.ctx.bezierCurveTo(size * 0.35, y0 + 8, size * 0.65, y0 - 6, size, y0 + 4);
    bmp.ctx.stroke();
  }

  // Stitched leather reinforcement panels & straps (horizontal seam + vertical straps)
  const drawLeatherSeam = (x1: number, y1: number, x2: number, y2: number) => {
    // Dark seam groove
    alb.ctx.strokeStyle = '#3d2312';
    alb.ctx.lineWidth = 3.5;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x1, y1);
    alb.ctx.lineTo(x2, y2);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = '#383838';
    bmp.ctx.lineWidth = 4;
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x1, y1);
    bmp.ctx.lineTo(x2, y2);
    bmp.ctx.stroke();

    // Raised tan thread stitches flanking the seam
    alb.ctx.save();
    alb.ctx.strokeStyle = '#d7b082';
    alb.ctx.lineWidth = 1.6;
    alb.ctx.setLineDash([5, 5]);
    alb.ctx.beginPath();
    alb.ctx.moveTo(x1, y1 - 4);
    alb.ctx.lineTo(x2, y2 - 4);
    alb.ctx.moveTo(x1, y1 + 4);
    alb.ctx.lineTo(x2, y2 + 4);
    alb.ctx.stroke();
    alb.ctx.restore();

    bmp.ctx.save();
    bmp.ctx.strokeStyle = '#e8e8e8';
    bmp.ctx.lineWidth = 1.8;
    bmp.ctx.setLineDash([5, 5]);
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(x1, y1 - 4);
    bmp.ctx.lineTo(x2, y2 - 4);
    bmp.ctx.moveTo(x1, y1 + 4);
    bmp.ctx.lineTo(x2, y2 + 4);
    bmp.ctx.stroke();
    bmp.ctx.restore();
  };

  drawLeatherSeam(0, 44, size, 44);
  drawLeatherSeam(0, 178, size, 178);

  // Two vertical leather strap bands with slightly smoother rubbed leather roughness
  const strapXs = [68, 188];
  for (const sx of strapXs) {
    alb.ctx.fillStyle = '#684125';
    alb.ctx.fillRect(sx - 13, 0, 26, size);
    alb.ctx.fillStyle = 'rgba(182, 134, 86, 0.25)';
    alb.ctx.fillRect(sx - 9, 0, 18, size);

    bmp.ctx.fillStyle = '#b6b6b6';
    bmp.ctx.fillRect(sx - 12, 0, 24, size);

    rgh.ctx.fillStyle = '#adadad';
    rgh.ctx.fillRect(sx - 12, 0, 24, size);

    // Edge stitching along vertical straps
    alb.ctx.save();
    alb.ctx.strokeStyle = '#d8b286';
    alb.ctx.lineWidth = 1.5;
    alb.ctx.setLineDash([4, 5]);
    alb.ctx.beginPath();
    alb.ctx.moveTo(sx - 9, 0);
    alb.ctx.lineTo(sx - 9, size);
    alb.ctx.moveTo(sx + 9, 0);
    alb.ctx.lineTo(sx + 9, size);
    alb.ctx.stroke();
    alb.ctx.restore();
  }

  // 2. FACETED GOLDEN-AMBER FOOD NUGGET MAP (128x128)
  const fSize = 128;
  const fAlb = makeCanvas(fSize, fSize);
  const fBmp = makeCanvas(fSize, fSize);

  const foodGrad = fAlb.ctx.createRadialGradient(fSize * 0.42, fSize * 0.36, 6, fSize * 0.5, fSize * 0.5, fSize * 0.65);
  foodGrad.addColorStop(0, '#fff29c');
  foodGrad.addColorStop(0.38, '#fbbf24');
  foodGrad.addColorStop(0.75, '#e88b0c');
  foodGrad.addColorStop(1, '#b85c06');
  fAlb.ctx.fillStyle = foodGrad;
  fAlb.ctx.fillRect(0, 0, fSize, fSize);

  fBmp.ctx.fillStyle = '#808080';
  fBmp.ctx.fillRect(0, 0, fSize, fSize);

  // Crystalline amber facet planes
  for (let p = 0; p < 28; p++) {
    const cx = hash2d(p, 1, 53) * fSize;
    const cy = hash2d(p, 2, 59) * fSize;
    const rad = 10 + hash2d(p, 3, 61) * 18;
    const sides = 5 + Math.floor(hash2d(p, 4, 67) * 3);
    const bright = hash2d(p, 5, 71) > 0.45;
    fAlb.ctx.fillStyle = bright ? 'rgba(255, 245, 175, 0.28)' : 'rgba(180, 88, 6, 0.22)';
    fBmp.ctx.fillStyle = bright ? 'rgba(225, 225, 225, 0.35)' : 'rgba(65, 65, 65, 0.35)';

    for (const ctx of [fAlb.ctx, fBmp.ctx]) {
      ctx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + p;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const leatherAlbedo = finalizeTexture(alb.canvas, true, maxAnisotropy);
  const leatherBump = finalizeTexture(bmp.canvas, false, maxAnisotropy);
  const leatherRoughness = finalizeTexture(rgh.canvas, false, maxAnisotropy);
  const foodAlbedo = finalizeTexture(fAlb.canvas, true, maxAnisotropy);
  const foodBump = finalizeTexture(fBmp.canvas, false, maxAnisotropy);

  return {
    leatherAlbedo,
    leatherBump,
    leatherRoughness,
    foodAlbedo,
    foodBump,
    dispose: () => {
      leatherAlbedo.dispose();
      leatherBump.dispose();
      leatherRoughness.dispose();
      foodAlbedo.dispose();
      foodBump.dispose();
    },
  };
}
