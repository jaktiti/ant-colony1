/**
 * Ant Colony 3D - Classic Queen Procedural PBR Texture Pack
 * Generates high-detail 100% procedural CanvasTexture PBR maps matching the Classic Queen
 * turnaround artwork (forged obsidian-steel carapace, hammered rivets & edge wear,
 * tergite-segmented abdomen with glowing amber bioluminescent flanks, ribbed chitin joints,
 * burnished antique gold filigree, striated ochre-bronze mandibles, faceted amber eyes/gems,
 * and 512x256 veined parchment-glass insect wings).
 */

import * as THREE from 'three';

export interface ClassicQueenTexturePack {
  armorAlbedo: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  highlightAlbedo: THREE.CanvasTexture;
  highlightBump: THREE.CanvasTexture;
  highlightRoughness: THREE.CanvasTexture;
  gasterAlbedo: THREE.CanvasTexture;
  gasterBump: THREE.CanvasTexture;
  gasterRoughness: THREE.CanvasTexture;
  gasterEmissive: THREE.CanvasTexture;
  jointAlbedo: THREE.CanvasTexture;
  jointBump: THREE.CanvasTexture;
  jointRoughness: THREE.CanvasTexture;
  goldAlbedo: THREE.CanvasTexture;
  goldBump: THREE.CanvasTexture;
  goldRoughness: THREE.CanvasTexture;
  mandibleAlbedo: THREE.CanvasTexture;
  mandibleBump: THREE.CanvasTexture;
  mandibleRoughness: THREE.CanvasTexture;
  gemAlbedo: THREE.CanvasTexture;
  gemBump: THREE.CanvasTexture;
  gemEmissive: THREE.CanvasTexture;
  wingAlbedo: THREE.CanvasTexture;
  wingBump: THREE.CanvasTexture;
  wingRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

export interface GasterSurfaceDirection {
  /** Normalized radial Y (+1 = dorsal top ridge, -1 = ventral belly) */
  dorsalY: number;
  /** Normalized radial Z (+1 = right flank, -1 = left flank) */
  lateralZ: number;
  /** Normalized longitudinal position (0 = waist front +X, 1 = tail tip -X) */
  tailProgress: number;
}

export interface GasterBiolumSpot {
  u: number;
  /** Canvas normalized Y (0 = rear tail tip, 1 = front waist) */
  canvasY: number;
  radiusU: number;
  radiusY: number;
  intensity: number;
}

/**
 * Pure UV-to-3D direction mapping for `gasterGeo` (LatheGeometry rotated +PI/2 around Z).
 * In Three.js CanvasTexture (flipY = true): canvasY = 1 - v.
 * - u = 0.00 -> right flank (+Z)
 * - u = 0.25 -> dorsal top ridge (+Y)
 * - u = 0.50 -> left flank (-Z)
 * - u = 0.75 -> ventral belly (-Y)
 * - v = 0.00 (canvasY = 1.0) -> front waist (+X)
 * - v = 1.00 (canvasY = 0.0) -> rear tail tip (-X)
 */
export function gasterUvToDirection(u: number, v: number): GasterSurfaceDirection {
  const phi = u * Math.PI * 2;
  return {
    dorsalY: Math.sin(phi),
    lateralZ: Math.cos(phi),
    tailProgress: v,
  };
}

/**
 * Deterministic placement of the glowing amber bioluminescent spots along both lower-lateral
 * abdomen flanks matching the Classic Queen reference sheet.
 */
export function getGasterBiolumSpots(): GasterBiolumSpot[] {
  // Left lateral-lower flank sits around u = 0.52..0.62 (visible in both Side Profile & 3/4 High RTS view)
  // Right lateral-lower flank sits around u = 0.88..0.98 (symmetric counterpart)
  const flankClusters: Array<{ canvasY: number; rU: number; rY: number; intensity: number; offset: number }> = [
    { canvasY: 0.72, rU: 0.056, rY: 0.068, intensity: 0.94, offset: 0.015 },
    { canvasY: 0.56, rU: 0.072, rY: 0.082, intensity: 1.0, offset: 0.0 },
    { canvasY: 0.41, rU: 0.064, rY: 0.074, intensity: 0.98, offset: -0.01 },
    { canvasY: 0.27, rU: 0.050, rY: 0.060, intensity: 0.84, offset: 0.012 },
    // Secondary upper-lateral amber nodes peeking cleanly from Isometric 3/4 High view
    { canvasY: 0.64, rU: 0.038, rY: 0.048, intensity: 0.80, offset: -0.045 },
    { canvasY: 0.48, rU: 0.044, rY: 0.054, intensity: 0.86, offset: -0.048 },
    { canvasY: 0.34, rU: 0.036, rY: 0.045, intensity: 0.74, offset: -0.042 },
  ];

  const spots: GasterBiolumSpot[] = [];
  for (const c of flankClusters) {
    // Left flank (u around 0.56, lateral-lower)
    spots.push({
      u: 0.56 - c.offset,
      canvasY: c.canvasY,
      radiusU: c.rU,
      radiusY: c.rY,
      intensity: c.intensity,
    });
    // Right flank (u around 0.94, symmetric lateral-lower)
    spots.push({
      u: 0.94 + c.offset,
      canvasY: c.canvasY,
      radiusU: c.rU,
      radiusY: c.rY,
      intensity: c.intensity,
    });
  }
  return spots;
}

/**
 * Returns the normalized canvas-Y positions of the 6 overlapping abdomen tergite plate seams.
 */
export function getGasterTergiteSeams(): number[] {
  return [0.16, 0.30, 0.45, 0.60, 0.75, 0.88];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  wrapRepeat = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Paints a forged obsidian-steel armor sheet with hammered pitting, subtle bronze patina,
 * beveled panel seams, rivets, and fine battle scratches.
 */
function buildForgedArmorSet(
  size: number,
  seed: number,
  variant: 'primary' | 'highlight',
  aniso: number
): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const rand = seededRand(seed);

  const isHi = variant === 'highlight';

  // Base metallic obsidian-graphite forged steel gradient (neutral dark charcoal-iron, matching reference sheet)
  const baseGrad = aCtx.createLinearGradient(0, 0, size, size);
  if (isHi) {
    baseGrad.addColorStop(0.0, '#666460');
    baseGrad.addColorStop(0.45, '#4c4b4a');
    baseGrad.addColorStop(0.8, '#383839');
    baseGrad.addColorStop(1.0, '#5e5c58');
  } else {
    baseGrad.addColorStop(0.0, '#3a3a3d');
    baseGrad.addColorStop(0.45, '#2b2b2e');
    baseGrad.addColorStop(0.8, '#202023');
    baseGrad.addColorStop(1.0, '#343437');
  }
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Roughness neutral mid-low (glossy forged metal with worn matte pits)
  rCtx.fillStyle = isHi ? '#464646' : '#585858';
  rCtx.fillRect(0, 0, size, size);

  // Subtle hammered forging blotches + warm aged bronze-gold patina in forge recesses
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const tone = rand();

    const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
    if (tone > 0.72) {
      // Warm smoked pewter highlight spot
      g.addColorStop(0, isHi ? 'rgba(182, 178, 170, 0.25)' : 'rgba(136, 134, 128, 0.20)');
      g.addColorStop(1, 'rgba(62, 60, 58, 0)');
    } else if (tone < 0.25) {
      // Warm weathered antique-bronze patina in forge crevices
      g.addColorStop(0, 'rgba(138, 102, 50, 0.24)');
      g.addColorStop(1, 'rgba(42, 34, 24, 0)');
    } else {
      // Deep hammered obsidian shadow dimple
      g.addColorStop(0, 'rgba(10, 10, 12, 0.38)');
      g.addColorStop(1, 'rgba(20, 20, 22, 0)');
    }
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    // Matching hammered bump dimple
    const bg = bCtx.createRadialGradient(x, y, 1, x, y, r * 0.85);
    const bVal = tone > 0.5 ? 168 : 88;
    bg.addColorStop(0, `rgba(${bVal},${bVal},${bVal},0.34)`);
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    // Roughness variation: polished raised areas vs rougher dimples
    const rg = rCtx.createRadialGradient(x, y, 1, x, y, r);
    const rVal = tone > 0.6 ? 48 : 148;
    rg.addColorStop(0, `rgba(${rVal},${rVal},${rVal},0.35)`);
    rg.addColorStop(1, 'rgba(90,90,90,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Sculpted armor plate seams (beveled dark grooves + bright silver-pewter edge wear)
  const seamRows = [size * 0.24, size * 0.52, size * 0.78];
  for (const sy of seamRows) {
    // Recessed seam shadow
    aCtx.strokeStyle = 'rgba(10, 12, 18, 0.82)';
    aCtx.lineWidth = 4.2;
    aCtx.beginPath();
    aCtx.moveTo(0, sy);
    aCtx.bezierCurveTo(size * 0.33, sy + 7, size * 0.66, sy - 7, size, sy);
    aCtx.stroke();

    // Worn silver-steel bevel edge right next to seam
    aCtx.strokeStyle = isHi ? 'rgba(218, 214, 204, 0.56)' : 'rgba(168, 165, 158, 0.42)';
    aCtx.lineWidth = 2.0;
    aCtx.beginPath();
    aCtx.moveTo(0, sy - 3.2);
    aCtx.bezierCurveTo(size * 0.33, sy + 3.8, size * 0.66, sy - 10.2, size, sy - 3.2);
    aCtx.stroke();

    // Warm antique-gold filigree edge trace inside bevel
    aCtx.strokeStyle = 'rgba(202, 152, 72, 0.34)';
    aCtx.lineWidth = 1.6;
    aCtx.beginPath();
    aCtx.moveTo(0, sy + 3.4);
    aCtx.bezierCurveTo(size * 0.33, sy + 10.4, size * 0.66, sy - 3.6, size, sy + 3.4);
    aCtx.stroke();

    // Deep groove in bump + matte crease in roughness
    bCtx.strokeStyle = 'rgba(20, 20, 20, 0.9)';
    bCtx.lineWidth = 4.6;
    bCtx.beginPath();
    bCtx.moveTo(0, sy);
    bCtx.bezierCurveTo(size * 0.33, sy + 7, size * 0.66, sy - 7, size, sy);
    bCtx.stroke();

    bCtx.strokeStyle = 'rgba(220, 220, 220, 0.55)';
    bCtx.lineWidth = 2.0;
    bCtx.beginPath();
    bCtx.moveTo(0, sy - 3.5);
    bCtx.bezierCurveTo(size * 0.33, sy + 3.5, size * 0.66, sy - 10.5, size, sy - 3.5);
    bCtx.stroke();

    rCtx.strokeStyle = 'rgba(210, 210, 210, 0.85)';
    rCtx.lineWidth = 5.0;
    rCtx.beginPath();
    rCtx.moveTo(0, sy);
    rCtx.bezierCurveTo(size * 0.33, sy + 7, size * 0.66, sy - 7, size, sy);
    rCtx.stroke();

    // Forged steel rivets flanking each seam
    const rivetCount = 8;
    for (let rv = 0; rv < rivetCount; rv++) {
      const rx = ((rv + 0.5) / rivetCount) * size;
      const ry = sy - 11 + Math.sin((rx / size) * Math.PI * 2) * 3.5;

      // Rivet drop shadow
      aCtx.fillStyle = 'rgba(8, 10, 16, 0.72)';
      aCtx.beginPath();
      aCtx.arc(rx + 1.2, ry + 1.4, 4.2, 0, Math.PI * 2);
      aCtx.fill();

      // Rivet metallic dome
      const rvGrad = aCtx.createRadialGradient(rx - 1.2, ry - 1.2, 0.5, rx, ry, 4.0);
      rvGrad.addColorStop(0, isHi ? '#d2deef' : '#9eb0cc');
      rvGrad.addColorStop(0.55, isHi ? '#68768f' : '#4a566b');
      rvGrad.addColorStop(1, '#1d222c');
      aCtx.fillStyle = rvGrad;
      aCtx.beginPath();
      aCtx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      aCtx.fill();

      // Bump dome for rivet
      const rbGrad = bCtx.createRadialGradient(rx, ry, 0.5, rx, ry, 4.2);
      rbGrad.addColorStop(0, '#ffffff');
      rbGrad.addColorStop(0.7, '#c0c0c0');
      rbGrad.addColorStop(1, '#505050');
      bCtx.fillStyle = rbGrad;
      bCtx.beginPath();
      bCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Fine metallic battle scratches & edge scoring
  for (let i = 0; i < 85; i++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const angle = (rand() - 0.5) * 1.4;
    const len = 10 + rand() * 34;
    const x2 = x1 + Math.cos(angle) * len;
    const y2 = y1 + Math.sin(angle) * len;
    const bright = rand() > 0.35;

    aCtx.strokeStyle = bright
      ? isHi
        ? 'rgba(206, 218, 236, 0.32)'
        : 'rgba(154, 168, 192, 0.24)'
      : 'rgba(12, 14, 20, 0.42)';
    aCtx.lineWidth = 0.8 + rand() * 1.1;
    aCtx.beginPath();
    aCtx.moveTo(x1, y1);
    aCtx.lineTo(x2, y2);
    aCtx.stroke();

    bCtx.strokeStyle = bright ? 'rgba(65, 65, 65, 0.62)' : 'rgba(42, 42, 42, 0.65)';
    bCtx.lineWidth = 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();

    rCtx.strokeStyle = bright ? 'rgba(34, 34, 34, 0.65)' : 'rgba(190, 190, 190, 0.5)';
    rCtx.lineWidth = 1.2;
    rCtx.beginPath();
    rCtx.moveTo(x1, y1);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    roughness: finalizeTexture(roughC, false, aniso, true),
  };
}

/**
 * Paints the hero 512x512 segmented abdomen (gaster) PBR texture set:
 * - Overlapping obsidian-steel tergite carapace plates with antique-gold seam trims
 * - Dorsal pewter ridge sheen (u ~ 0.25)
 * - Warm glowing golden-amber bioluminescent spots & veins on both lower-lateral flanks
 */
function buildGasterTextureSet(size: number, aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const [emissiveC, eCtx] = makeCanvas(size);
  const rand = seededRand(8821);

  // Horizontal base shading wrapping seamlessly around circumference (u = 0..1):
  // u=0.0 right flank, u=0.25 dorsal top (smoked iron-pewter sheen), u=0.50 left flank, u=0.75 ventral belly
  const circumGrad = aCtx.createLinearGradient(0, 0, size, 0);
  circumGrad.addColorStop(0.0, '#2a2a2d');
  circumGrad.addColorStop(0.16, '#3f3f43');
  circumGrad.addColorStop(0.25, '#595856'); // Dorsal spine ridge smoked-steel sheen
  circumGrad.addColorStop(0.34, '#3f3f43');
  circumGrad.addColorStop(0.50, '#2a2a2d');
  circumGrad.addColorStop(0.62, '#24211e');
  circumGrad.addColorStop(0.75, '#1d1712'); // Ventral underside warm dark chitin
  circumGrad.addColorStop(0.88, '#24211e');
  circumGrad.addColorStop(1.0, '#2a2a2d');
  aCtx.fillStyle = circumGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Dorsal carapace glossy, ventral belly slightly rougher
  const rGrad = rCtx.createLinearGradient(0, 0, size, 0);
  rGrad.addColorStop(0.0, '#5a5a5a');
  rGrad.addColorStop(0.25, '#3c3c3c');
  rGrad.addColorStop(0.50, '#5a5a5a');
  rGrad.addColorStop(0.75, '#7c7c7c');
  rGrad.addColorStop(1.0, '#5a5a5a');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  // Black base for emissive map (only glowing amber flank spots & golden seam cracks emit light)
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle hammered chitin-steel grain & organic pores across plates
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 5 + rand() * 18;
    const ry = 3 + rand() * 10;
    const light = rand() > 0.55;

    aCtx.fillStyle = light ? 'rgba(130, 146, 174, 0.12)' : 'rgba(10, 12, 18, 0.24)';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    aCtx.fill();

    const bv = light ? 156 : 96;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 6 overlapping tergite carapace plates with arched dorsal overlap & antique-gold rim seams
  const seams = getGasterTergiteSeams();
  for (let idx = 0; idx < seams.length; idx++) {
    const baseY = seams[idx] * size;
    const bandHeight = (idx < seams.length - 1 ? seams[idx + 1] - seams[idx] : 0.12) * size;

    // Plate overlap gradient (brighter beveled crown lip -> darker underlap shadow)
    const plateGrad = aCtx.createLinearGradient(0, baseY, 0, baseY + bandHeight);
    plateGrad.addColorStop(0.0, 'rgba(15, 18, 26, 0.62)');
    plateGrad.addColorStop(0.16, 'rgba(128, 144, 172, 0.24)');
    plateGrad.addColorStop(0.55, 'rgba(42, 50, 64, 0.04)');
    plateGrad.addColorStop(0.88, 'rgba(120, 136, 162, 0.22)');
    plateGrad.addColorStop(1.0, 'rgba(8, 10, 14, 0.72)');
    aCtx.fillStyle = plateGrad;
    aCtx.fillRect(0, baseY, size, bandHeight);

    // Draw arched tergite groove that curves slightly rearward along dorsal ridge (u=0.25)
    const traceSeam = (ctx: CanvasRenderingContext2D, yOffset: number) => {
      ctx.beginPath();
      for (let step = 0; step <= 64; step++) {
        const u = step / 64;
        const x = u * size;
        // Gentle anatomical chevron curve peaking at dorsal ridge u=0.25
        const arch = -Math.sin(u * Math.PI * 2) * 8.5;
        const y = baseY + arch + yOffset;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    // Deep dark shadow crease between overlapping plates
    aCtx.strokeStyle = 'rgba(8, 10, 15, 0.92)';
    aCtx.lineWidth = 6.5;
    traceSeam(aCtx, 0);

    // Antique bronze-gold trim band hugging each tergite rim
    aCtx.strokeStyle = 'rgba(218, 162, 68, 0.74)';
    aCtx.lineWidth = 3.0;
    traceSeam(aCtx, 4.2);

    // Worn steel top bevel catchlight
    aCtx.strokeStyle = 'rgba(206, 202, 194, 0.44)';
    aCtx.lineWidth = 2.0;
    traceSeam(aCtx, -4.4);

    // Carved bump ridge & recessed crease
    bCtx.strokeStyle = 'rgba(14, 14, 14, 0.95)';
    bCtx.lineWidth = 7.0;
    traceSeam(bCtx, 0);

    bCtx.strokeStyle = 'rgba(235, 235, 235, 0.75)';
    bCtx.lineWidth = 3.2;
    traceSeam(bCtx, -5.0);

    // Matte groove in roughness
    rCtx.strokeStyle = 'rgba(220, 220, 220, 0.9)';
    rCtx.lineWidth = 6.5;
    traceSeam(rCtx, 0);

    // Subtle warm golden subsurface glow peeking through the ventral-flank seam segments
    const seamGlowGrad = eCtx.createLinearGradient(0, 0, size, 0);
    seamGlowGrad.addColorStop(0.0, 'rgba(245, 158, 11, 0.22)');
    seamGlowGrad.addColorStop(0.15, 'rgba(0, 0, 0, 0)');
    seamGlowGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
    seamGlowGrad.addColorStop(0.60, 'rgba(245, 158, 11, 0.34)');
    seamGlowGrad.addColorStop(0.75, 'rgba(217, 119, 6, 0.26)');
    seamGlowGrad.addColorStop(0.90, 'rgba(245, 158, 11, 0.34)');
    seamGlowGrad.addColorStop(1.0, 'rgba(245, 158, 11, 0.22)');
    eCtx.strokeStyle = seamGlowGrad;
    eCtx.lineWidth = 3.2;
    traceSeam(eCtx, 2.5);
  }

  // Dorsal spine central metallic crest line along u = 0.25
  const dorsalX = size * 0.25;
  const crestGrad = aCtx.createLinearGradient(dorsalX - 24, 0, dorsalX + 24, 0);
  crestGrad.addColorStop(0, 'rgba(148, 166, 194, 0)');
  crestGrad.addColorStop(0.5, 'rgba(176, 194, 220, 0.32)');
  crestGrad.addColorStop(1, 'rgba(148, 166, 194, 0)');
  aCtx.fillStyle = crestGrad;
  aCtx.fillRect(dorsalX - 24, 0, 48, size);

  // Bioluminescent golden-amber flank spots & subsurface glow halos (matches Left/Right/Rear 3/4 artwork!)
  const spots = getGasterBiolumSpots();
  const paintSpotWrapped = (
    ctx: CanvasRenderingContext2D,
    u: number,
    cyNorm: number,
    rU: number,
    rY: number,
    stops: Array<[number, string]>
  ) => {
    const cx = u * size;
    const cy = cyNorm * size;
    const rx = rU * size;
    const ry = rY * size;
    for (const shift of [-size, 0, size]) {
      const x = cx + shift;
      if (x + rx < 0 || x - rx > size) continue;
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      for (const [stop, color] of stops) {
        g.addColorStop(stop, color);
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  for (const spot of spots) {
    const a = spot.intensity;
    // Albedo golden-amber bioluminescent orb embedded in chitin
    paintSpotWrapped(aCtx, spot.u, spot.canvasY, spot.radiusU, spot.radiusY, [
      [0.0, `rgba(255, 240, 178, ${0.98 * a})`],
      [0.32, `rgba(251, 184, 48, ${0.92 * a})`],
      [0.65, `rgba(180, 92, 18, ${0.58 * a})`],
      [1.0, 'rgba(34, 24, 18, 0)'],
    ]);

    // Emissive map: glowing molten amber core & soft halo
    paintSpotWrapped(eCtx, spot.u, spot.canvasY, spot.radiusU * 1.32, spot.radiusY * 1.32, [
      [0.0, `rgba(255, 232, 148, ${1.0 * a})`],
      [0.30, `rgba(255, 174, 34, ${0.92 * a})`],
      [0.64, `rgba(196, 96, 12, ${0.42 * a})`],
      [1.0, 'rgba(0, 0, 0, 0)'],
    ]);

    // Raised organic nodule dome in bump map
    paintSpotWrapped(bCtx, spot.u, spot.canvasY, spot.radiusU * 0.85, spot.radiusY * 0.85, [
      [0.0, 'rgba(250, 250, 250, 0.85)'],
      [0.6, 'rgba(175, 175, 175, 0.5)'],
      [1.0, 'rgba(128, 128, 128, 0)'],
    ]);

    // Waxy translucent sheen in roughness map
    paintSpotWrapped(rCtx, spot.u, spot.canvasY, spot.radiusU, spot.radiusY, [
      [0.0, 'rgba(42, 42, 42, 0.8)'],
      [1.0, 'rgba(90, 90, 90, 0)'],
    ]);
  }

  // Fine silvery battle scratches along dorsal carapace
  for (let i = 0; i < 45; i++) {
    const x1 = (0.08 + rand() * 0.36) * size;
    const y1 = rand() * size;
    const len = 8 + rand() * 24;
    const ang = (rand() - 0.5) * 1.2;
    aCtx.strokeStyle = 'rgba(186, 200, 224, 0.28)';
    aCtx.lineWidth = 1.0;
    aCtx.beginPath();
    aCtx.moveTo(x1, y1);
    aCtx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    aCtx.stroke();
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    roughness: finalizeTexture(roughC, false, aniso, true),
    emissive: finalizeTexture(emissiveC, true, aniso, true),
  };
}

/**
 * Paints ribbed articulated dark obsidian chitin for joints, waist petiole, neck & antennae.
 */
function buildRibbedJointSet(size: number, aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);

  aCtx.fillStyle = '#1c212b';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  const ribCount = 12;
  const ribH = size / ribCount;
  for (let i = 0; i < ribCount; i++) {
    const y = i * ribH;
    const ag = aCtx.createLinearGradient(0, y, 0, y + ribH);
    ag.addColorStop(0.0, '#121214');
    ag.addColorStop(0.32, '#2d2d30');
    ag.addColorStop(0.55, '#3e3d3c');
    ag.addColorStop(0.85, '#1e1e21');
    ag.addColorStop(1.0, '#101012');
    aCtx.fillStyle = ag;
    aCtx.fillRect(0, y, size, ribH);

    const bg = bCtx.createLinearGradient(0, y, 0, y + ribH);
    bg.addColorStop(0.0, '#222222');
    bg.addColorStop(0.45, '#e8e8e8');
    bg.addColorStop(0.85, '#555555');
    bg.addColorStop(1.0, '#1e1e1e');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, y, size, ribH);

    const rg = rCtx.createLinearGradient(0, y, 0, y + ribH);
    rg.addColorStop(0.0, '#dcdcdc');
    rg.addColorStop(0.45, '#787878');
    rg.addColorStop(1.0, '#d8d8d8');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, y, size, ribH);
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    roughness: finalizeTexture(roughC, false, aniso, true),
  };
}

/**
 * Paints burnished antique royal gold filigree with tarnished bronze crevices & hammered glint.
 */
function buildAntiqueGoldSet(size: number, aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const rand = seededRand(5507);

  const grad = aCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, '#d9a441');
  grad.addColorStop(0.35, '#f2cb6f');
  grad.addColorStop(0.7, '#b57e28');
  grad.addColorStop(1.0, '#e6b856');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#868686';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  // Tarnished bronze patina mottling
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 20;
    const dark = rand() > 0.45;
    const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, dark ? 'rgba(92, 56, 14, 0.36)' : 'rgba(255, 236, 168, 0.3)');
    g.addColorStop(1, 'rgba(180, 128, 42, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const rv = dark ? 140 : 40;
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Engraved geometric crown filigree bands
  for (let row = 0; row < 4; row++) {
    const y = (row + 0.5) * (size / 4);
    aCtx.strokeStyle = 'rgba(72, 42, 10, 0.62)';
    aCtx.lineWidth = 2.2;
    bCtx.strokeStyle = 'rgba(30, 30, 30, 0.85)';
    bCtx.lineWidth = 2.6;

    aCtx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y + (x % 32 === 0 ? -7 : 7);
      if (x === 0) {
        aCtx.moveTo(x, yy);
        bCtx.moveTo(x, yy);
      } else {
        aCtx.lineTo(x, yy);
        bCtx.lineTo(x, yy);
      }
    }
    aCtx.stroke();
    bCtx.stroke();
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    roughness: finalizeTexture(roughC, false, aniso, true),
  };
}

/**
 * Paints warm golden-ochre / aged bronze-bone mandibles matching the Front & Front 3/4 views.
 */
function buildMandibleSet(size: number, aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const rand = seededRand(6123);

  // Root (left) dark bronze -> warm golden-ivory mid -> hardened dark-bronze tip (right)
  const g = aCtx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0.0, '#4a3319');
  g.addColorStop(0.28, '#9e7236');
  g.addColorStop(0.68, '#d4a65a');
  g.addColorStop(0.92, '#b3823d');
  g.addColorStop(1.0, '#3a2713');
  aCtx.fillStyle = g;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, size, size);

  // Longitudinal keratin striations
  for (let i = 0; i < 65; i++) {
    const y = rand() * size;
    const light = rand() > 0.45;
    aCtx.strokeStyle = light ? 'rgba(246, 214, 146, 0.28)' : 'rgba(48, 30, 12, 0.34)';
    aCtx.lineWidth = 1.2 + rand() * 2.0;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(size, y + (rand() - 0.5) * 14);
    aCtx.stroke();

    bCtx.strokeStyle = light ? 'rgba(210,210,210,0.45)' : 'rgba(50,50,50,0.5)';
    bCtx.lineWidth = 1.6;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    roughness: finalizeTexture(roughC, false, aniso, true),
  };
}

/**
 * Paints faceted honey-amber crystalline / compound-eye ommatidia maps (albedo + bump + emissive).
 */
function buildAmberFacetGemSet(size: number, aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [emissiveC, eCtx] = makeCanvas(size);

  const bg = aCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.72);
  bg.addColorStop(0.0, '#fff2ad');
  bg.addColorStop(0.45, '#f59e0b');
  bg.addColorStop(1.0, '#92400e');
  aCtx.fillStyle = bg;
  aCtx.fillRect(0, 0, size, size);

  const eg = eCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.05, size * 0.5, size * 0.5, size * 0.75);
  eg.addColorStop(0.0, '#ffe994');
  eg.addColorStop(0.5, '#f59e0b');
  eg.addColorStop(1.0, '#78350f');
  eCtx.fillStyle = eg;
  eCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  // Crisp hexagonal ommatidia / gem facets
  const r = 14;
  const dx = r * 1.732;
  const dy = r * 1.5;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;

      const drawHex = (ctx: CanvasRenderingContext2D, radius: number) => {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k + Math.PI / 6;
          const px = cx + Math.cos(ang) * radius;
          const py = cy + Math.sin(ang) * radius;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };

      // Facet interior warm specular glint
      const fg = aCtx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r * 0.92);
      fg.addColorStop(0, 'rgba(255, 250, 212, 0.75)');
      fg.addColorStop(0.65, 'rgba(245, 158, 11, 0.25)');
      fg.addColorStop(1, 'rgba(120, 53, 15, 0.65)');
      drawHex(aCtx, r * 0.94);
      aCtx.fillStyle = fg;
      aCtx.fill();
      aCtx.strokeStyle = 'rgba(92, 42, 8, 0.72)';
      aCtx.lineWidth = 1.4;
      aCtx.stroke();

      // Bump dome per facet
      const bfg = bCtx.createRadialGradient(cx, cy, 1, cx, cy, r * 0.9);
      bfg.addColorStop(0, '#ffffff');
      bfg.addColorStop(0.75, '#b8b8b8');
      bfg.addColorStop(1, '#262626');
      drawHex(bCtx, r * 0.94);
      bCtx.fillStyle = bfg;
      bCtx.fill();

      // Emissive cell border contrast
      drawHex(eCtx, r * 0.94);
      eCtx.strokeStyle = 'rgba(42, 16, 4, 0.55)';
      eCtx.lineWidth = 1.6;
      eCtx.stroke();
    }
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, true),
    bump: finalizeTexture(bumpC, false, aniso, true),
    emissive: finalizeTexture(emissiveC, true, aniso, true),
  };
}

/**
 * Paints an upgraded 512x256 translucent parchment-glass insect wing with rich amber-smoky root,
 * intricate sepia branching venation, polygonal cellular cross-veins, bump relief, and roughness map.
 */
function buildWingTextureSet(aniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const [albedoC, aCtx] = makeCanvas(w, h);
  const [bumpC, bCtx] = makeCanvas(w, h);
  const [roughC, rCtx] = makeCanvas(w, h);

  aCtx.clearRect(0, 0, w, h);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);
  // Glossy translucent glassy membrane (low roughness ~0.18)
  rCtx.fillStyle = '#303030';
  rCtx.fillRect(0, 0, w, h);

  // Translucent warm smoky-amber root -> luminous parchment glass mid -> pale weathered tip
  const baseGrad = aCtx.createLinearGradient(0, h * 0.45, w, h * 0.55);
  baseGrad.addColorStop(0.0, 'rgba(74, 48, 28, 0.92)');
  baseGrad.addColorStop(0.18, 'rgba(148, 108, 72, 0.72)');
  baseGrad.addColorStop(0.48, 'rgba(218, 192, 154, 0.56)');
  baseGrad.addColorStop(0.82, 'rgba(232, 214, 184, 0.46)');
  baseGrad.addColorStop(1.0, 'rgba(196, 172, 138, 0.40)');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, w, h);

  // Leading-edge dark chitin border + subtle warm parchment iridescent band
  const chordGrad = aCtx.createLinearGradient(0, 0, 0, h);
  chordGrad.addColorStop(0.0, 'rgba(38, 25, 16, 0.72)');
  chordGrad.addColorStop(0.14, 'rgba(255, 244, 222, 0.34)');
  chordGrad.addColorStop(0.55, 'rgba(210, 178, 136, 0.14)');
  chordGrad.addColorStop(0.86, 'rgba(126, 92, 58, 0.24)');
  chordGrad.addColorStop(1.0, 'rgba(54, 36, 22, 0.56)');
  aCtx.fillStyle = chordGrad;
  aCtx.fillRect(0, 0, w, h);

  // Subtle smoky mottling near trailing edge (matches tattered parchment look in turnaround sheet)
  const rand = seededRand(4419);
  for (let i = 0; i < 36; i++) {
    const mx = (0.15 + rand() * 0.8) * w;
    const my = (0.2 + rand() * 0.75) * h;
    const mr = 14 + rand() * 34;
    const mg = aCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, rand() > 0.4 ? 'rgba(92, 66, 42, 0.16)' : 'rgba(255, 246, 228, 0.18)');
    mg.addColorStop(1, 'rgba(180, 150, 110, 0)');
    aCtx.fillStyle = mg;
    aCtx.beginPath();
    aCtx.arc(mx, my, mr, 0, Math.PI * 2);
    aCtx.fill();
  }

  const drawVeinCurve = (
    pts: Array<[number, number]>,
    width: number,
    albedoColor: string,
    bumpAlpha: number,
    roughVal: number
  ) => {
    const trace = (ctx: CanvasRenderingContext2D) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
    };

    aCtx.strokeStyle = albedoColor;
    aCtx.lineWidth = width;
    trace(aCtx);

    bCtx.strokeStyle = `rgba(240, 240, 240, ${bumpAlpha})`;
    bCtx.lineWidth = width + 1.2;
    trace(bCtx);

    rCtx.strokeStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.lineWidth = width + 1.0;
    trace(rCtx);
  };

  // Primary structural costal & radial insect veins
  drawVeinCurve(
    [
      [4, h * 0.22],
      [w * 0.28, h * 0.13],
      [w * 0.62, h * 0.14],
      [w * 0.88, h * 0.24],
      [w * 0.98, h * 0.36],
    ],
    7.2,
    'rgba(34, 22, 14, 0.92)',
    0.95,
    180
  );

  const secondaryVeins: Array<Array<[number, number]>> = [
    [[8, h * 0.35], [w * 0.30, h * 0.28], [w * 0.64, h * 0.28], [w * 0.94, h * 0.44]],
    [[10, h * 0.47], [w * 0.34, h * 0.44], [w * 0.66, h * 0.48], [w * 0.91, h * 0.60]],
    [[14, h * 0.58], [w * 0.34, h * 0.62], [w * 0.60, h * 0.70], [w * 0.82, h * 0.78]],
    [[18, h * 0.68], [w * 0.28, h * 0.78], [w * 0.48, h * 0.88]],
    [[w * 0.24, h * 0.29], [w * 0.46, h * 0.20], [w * 0.78, h * 0.22]],
    [[w * 0.40, h * 0.45], [w * 0.62, h * 0.36], [w * 0.88, h * 0.39]],
    [[w * 0.50, h * 0.67], [w * 0.72, h * 0.59], [w * 0.88, h * 0.64]],
  ];

  for (const pts of secondaryVeins) {
    drawVeinCurve(pts, 3.6, 'rgba(48, 32, 20, 0.82)', 0.78, 160);
  }

  // Intricate organic polygonal cross-vein mesh (gives authentic dragon/ant wing cell look)
  const crossVeins: Array<[[number, number], [number, number]]> = [
    [[w * 0.20, h * 0.16], [w * 0.22, h * 0.46]],
    [[w * 0.34, h * 0.14], [w * 0.31, h * 0.45]],
    [[w * 0.48, h * 0.15], [w * 0.44, h * 0.47]],
    [[w * 0.60, h * 0.16], [w * 0.57, h * 0.48]],
    [[w * 0.74, h * 0.19], [w * 0.70, h * 0.51]],
    [[w * 0.84, h * 0.24], [w * 0.80, h * 0.54]],
    [[w * 0.26, h * 0.46], [w * 0.24, h * 0.72]],
    [[w * 0.38, h * 0.46], [w * 0.35, h * 0.76]],
    [[w * 0.52, h * 0.48], [w * 0.48, h * 0.82]],
    [[w * 0.64, h * 0.50], [w * 0.60, h * 0.80]],
    [[w * 0.76, h * 0.54], [w * 0.73, h * 0.75]],
    // Fine diagonal cell dividers
    [[w * 0.31, h * 0.32], [w * 0.44, h * 0.26]],
    [[w * 0.44, h * 0.38], [w * 0.57, h * 0.32]],
    [[w * 0.57, h * 0.40], [w * 0.70, h * 0.35]],
    [[w * 0.35, h * 0.62], [w * 0.48, h * 0.56]],
    [[w * 0.48, h * 0.68], [w * 0.60, h * 0.61]],
    [[w * 0.60, h * 0.70], [w * 0.73, h * 0.65]],
  ];

  for (const [p1, p2] of crossVeins) {
    drawVeinCurve([p1, p2], 1.7, 'rgba(64, 44, 28, 0.58)', 0.46, 130);
  }

  return {
    albedo: finalizeTexture(albedoC, true, aniso, false),
    bump: finalizeTexture(bumpC, false, aniso, false),
    roughness: finalizeTexture(roughC, false, aniso, false),
  };
}

/**
 * Generates the complete Classic Queen procedural PBR texture pack.
 * Returns `null` safely in headless Node.js unit-test environments where `document` is undefined.
 */
export function createClassicQueenTexturePack(maxAnisotropy = 4): ClassicQueenTexturePack | null {
  if (typeof document === 'undefined') return null;

  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  const armor = buildForgedArmorSet(512, 1337, 'primary', aniso);
  const highlight = buildForgedArmorSet(512, 2609, 'highlight', aniso);
  const gaster = buildGasterTextureSet(512, aniso);
  const joint = buildRibbedJointSet(256, aniso);
  const gold = buildAntiqueGoldSet(256, aniso);
  const mandible = buildMandibleSet(256, aniso);
  const gem = buildAmberFacetGemSet(256, aniso);
  const wing = buildWingTextureSet(aniso);

  const allTextures: THREE.CanvasTexture[] = [
    armor.albedo,
    armor.bump,
    armor.roughness,
    highlight.albedo,
    highlight.bump,
    highlight.roughness,
    gaster.albedo,
    gaster.bump,
    gaster.roughness,
    gaster.emissive,
    joint.albedo,
    joint.bump,
    joint.roughness,
    gold.albedo,
    gold.bump,
    gold.roughness,
    mandible.albedo,
    mandible.bump,
    mandible.roughness,
    gem.albedo,
    gem.bump,
    gem.emissive,
    wing.albedo,
    wing.bump,
    wing.roughness,
  ];

  return {
    armorAlbedo: armor.albedo,
    armorBump: armor.bump,
    armorRoughness: armor.roughness,
    highlightAlbedo: highlight.albedo,
    highlightBump: highlight.bump,
    highlightRoughness: highlight.roughness,
    gasterAlbedo: gaster.albedo,
    gasterBump: gaster.bump,
    gasterRoughness: gaster.roughness,
    gasterEmissive: gaster.emissive,
    jointAlbedo: joint.albedo,
    jointBump: joint.bump,
    jointRoughness: joint.roughness,
    goldAlbedo: gold.albedo,
    goldBump: gold.bump,
    goldRoughness: gold.roughness,
    mandibleAlbedo: mandible.albedo,
    mandibleBump: mandible.bump,
    mandibleRoughness: mandible.roughness,
    gemAlbedo: gem.albedo,
    gemBump: gem.bump,
    gemEmissive: gem.emissive,
    wingAlbedo: wing.albedo,
    wingBump: wing.bump,
    wingRoughness: wing.roughness,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
