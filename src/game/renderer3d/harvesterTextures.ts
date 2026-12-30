import * as THREE from 'three';

/**
 * Procedural PBR CanvasTexture pack for the Harvest Nest (Nid de Récolte / `harvester`),
 * faithfully matching the 8-view turnaround reference:
 *  - Forged dark charcoal-slate segmented carapace plates with hammered grain, rivets & bronze-brown trim
 *  - Warm carved sandstone/ochre-clay lower walls, earthen buttresses & stepped entry ramps
 *  - Repeating arched glowing golden-amber clerestory windows with dark vertical iron-chitin mullions
 *  - Translucent honeycomb golden-amber nectar-sac pods with warm cellular subsurface radiance
 *
 * 100% procedural (zero external files / zero 404s) with strict SRGBColorSpace / NoColorSpace handling.
 */

export interface HarvestNestTexturePack {
  chitinAlbedo: THREE.CanvasTexture;
  chitinBump: THREE.CanvasTexture;
  chitinRoughness: THREE.CanvasTexture;
  clayAlbedo: THREE.CanvasTexture;
  clayBump: THREE.CanvasTexture;
  clayRoughness: THREE.CanvasTexture;
  windowAlbedo: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  windowBump: THREE.CanvasTexture;
  nectarAlbedo: THREE.CanvasTexture;
  nectarEmissive: THREE.CanvasTexture;
  nectarBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function finalizeTexture(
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

/**
 * Pure helper describing the vertical layout of arched clerestory window mullions
 * (exported for deterministic unit testing).
 */
export function getClerestoryWindowArchCount(): number {
  return 16;
}

/**
 * Generates forged dark charcoal-slate carapace plates with overlapping arched seams,
 * metallic rivets, hammered surface grain, and warm weathered bronze-brown edge trim.
 */
function buildChitinArmorSet(aniso: number) {
  const W = 512;
  const H = 512;
  const alb = createCanvas(W, H)!;
  const bmp = createCanvas(W, H)!;
  const rgh = createCanvas(W, H)!;
  const [cAlb, ctxA] = alb;
  const [cBmp, ctxB] = bmp;
  const [cRgh, ctxR] = rgh;
  const rng = makeRng(44109);

  // Neutral dark charcoal-slate forged iron base
  const grad = ctxA.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#363b44');
  grad.addColorStop(0.5, '#484f5a');
  grad.addColorStop(1, '#2a2e35');
  ctxA.fillStyle = grad;
  ctxA.fillRect(0, 0, W, H);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, W, H);

  ctxR.fillStyle = '#6c6c6c';
  ctxR.fillRect(0, 0, W, H);

  // Hammered metallic mottling & subtle warm bronze patina in crevices
  for (let i = 0; i < 650; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 4 + rng() * 20;
    const bright = rng() > 0.48;
    ctxA.fillStyle = bright
      ? `rgba(116, 124, 136, ${0.06 + rng() * 0.08})`
      : `rgba(22, 24, 28, ${0.10 + rng() * 0.10})`;
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();

    ctxB.fillStyle = bright ? 'rgba(175,175,175,0.12)' : 'rgba(85,85,85,0.14)';
    ctxB.beginPath();
    ctxB.arc(x, y, r * 0.85, 0, Math.PI * 2);
    ctxB.fill();

    ctxR.fillStyle = bright ? 'rgba(72,72,72,0.18)' : 'rgba(150,150,150,0.16)';
    ctxR.beginPath();
    ctxR.arc(x, y, r, 0, Math.PI * 2);
    ctxR.fill();
  }

  // Warm earthy bronze patina dustings matching the reference sheet's weathered chitin
  for (let i = 0; i < 45; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const rx = 14 + rng() * 34;
    const ry = 8 + rng() * 18;
    const g = ctxA.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, 'rgba(136, 98, 60, 0.24)');
    g.addColorStop(1, 'rgba(136, 98, 60, 0)');
    ctxA.fillStyle = g;
    ctxA.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  }

  // Horizontal overlapping scalloped plate seams (4 tiers) with beveled highlights & rivets
  const rows = 4;
  const cols = 6;
  const rowH = H / rows;
  const colW = W / cols;

  for (let row = 0; row < rows; row++) {
    const y = row * rowH;

    // Deep seam shadow
    ctxA.strokeStyle = 'rgba(14, 15, 19, 0.88)';
    ctxA.lineWidth = 6;
    ctxA.beginPath();
    ctxA.moveTo(0, y);
    ctxA.lineTo(W, y);
    ctxA.stroke();

    // Warm bronze-ochre rim oxidation along plate edge
    ctxA.strokeStyle = 'rgba(156, 114, 72, 0.42)';
    ctxA.lineWidth = 3;
    ctxA.beginPath();
    ctxA.moveTo(0, y + 4);
    ctxA.lineTo(W, y + 4);
    ctxA.stroke();

    // Crisp forged bevel highlight below seam
    ctxA.strokeStyle = 'rgba(164, 174, 188, 0.34)';
    ctxA.lineWidth = 2;
    ctxA.beginPath();
    ctxA.moveTo(0, y + 7);
    ctxA.lineTo(W, y + 7);
    ctxA.stroke();

    // Bump & Roughness seam grooves
    ctxB.strokeStyle = '#1d1d1d';
    ctxB.lineWidth = 6;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(W, y);
    ctxB.stroke();

    ctxB.strokeStyle = '#d4d4d4';
    ctxB.lineWidth = 3;
    ctxB.beginPath();
    ctxB.moveTo(0, y + 6);
    ctxB.lineTo(W, y + 6);
    ctxB.stroke();

    ctxR.strokeStyle = '#d8d8d8';
    ctxR.lineWidth = 7;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(W, y);
    ctxR.stroke();

    // Staggered vertical rib joints & metallic rivets per plate
    const offset = (row % 2) * (colW * 0.5);
    for (let col = 0; col <= cols; col++) {
      const vx = (col * colW + offset) % W;
      ctxA.strokeStyle = 'rgba(16, 18, 22, 0.78)';
      ctxA.lineWidth = 4;
      ctxA.beginPath();
      ctxA.moveTo(vx, y);
      ctxA.lineTo(vx, y + rowH);
      ctxA.stroke();

      ctxA.strokeStyle = 'rgba(155, 165, 178, 0.25)';
      ctxA.lineWidth = 1.8;
      ctxA.beginPath();
      ctxA.moveTo(vx + 3, y + 2);
      ctxA.lineTo(vx + 3, y + rowH - 2);
      ctxA.stroke();

      ctxB.strokeStyle = '#242424';
      ctxB.lineWidth = 4;
      ctxB.beginPath();
      ctxB.moveTo(vx, y);
      ctxB.lineTo(vx, y + rowH);
      ctxB.stroke();

      // Raised forged rivets near each plate corner
      const rx = (vx + 12) % W;
      const ry = y + 16;
      ctxA.fillStyle = '#737c89';
      ctxA.beginPath();
      ctxA.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctxA.fill();
      ctxB.fillStyle = '#efefef';
      ctxB.beginPath();
      ctxB.arc(rx, ry, 3.4, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  // Fine forged steel scratches
  for (let i = 0; i < 85; i++) {
    const x0 = rng() * W;
    const y0 = rng() * H;
    const len = 8 + rng() * 24;
    const ang = rng() * Math.PI * 2;
    ctxA.strokeStyle = 'rgba(182, 190, 202, 0.16)';
    ctxA.lineWidth = 1;
    ctxA.beginPath();
    ctxA.moveTo(x0, y0);
    ctxA.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    ctxA.stroke();
  }

  return {
    chitinAlbedo: finalizeTexture(cAlb, true, aniso, 2, 1),
    chitinBump: finalizeTexture(cBmp, false, aniso, 2, 1),
    chitinRoughness: finalizeTexture(cRgh, false, aniso, 2, 1),
  };
}

/**
 * Generates warm carved earthen sandstone/clay wall & stepped ramp texture.
 */
function buildClayWallSet(aniso: number) {
  const W = 256;
  const H = 256;
  const [cAlb, ctxA] = createCanvas(W, H)!;
  const [cBmp, ctxB] = createCanvas(W, H)!;
  const [cRgh, ctxR] = createCanvas(W, H)!;
  const rng = makeRng(88317);

  // Warm ochre-sandstone clay gradient
  const grad = ctxA.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#967756');
  grad.addColorStop(0.5, '#7c6045');
  grad.addColorStop(1, '#584331');
  ctxA.fillStyle = grad;
  ctxA.fillRect(0, 0, W, H);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, W, H);

  ctxR.fillStyle = '#c8c8c8'; // matte earthen stone/clay
  ctxR.fillRect(0, 0, W, H);

  // Horizontal carved courses & step grooves
  for (let y = 0; y < H; y += 24) {
    ctxA.strokeStyle = 'rgba(42, 29, 19, 0.52)';
    ctxA.lineWidth = 2.5;
    ctxA.beginPath();
    ctxA.moveTo(0, y);
    ctxA.lineTo(W, y);
    ctxA.stroke();

    ctxA.strokeStyle = 'rgba(184, 152, 114, 0.28)';
    ctxA.lineWidth = 1.5;
    ctxA.beginPath();
    ctxA.moveTo(0, y + 2.5);
    ctxA.lineTo(W, y + 2.5);
    ctxA.stroke();

    ctxB.strokeStyle = '#383838';
    ctxB.lineWidth = 3;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(W, y);
    ctxB.stroke();
  }

  // Subtle carved vertical rib columns & soil mineral grain
  for (let x = 0; x < W; x += 32) {
    ctxA.fillStyle = 'rgba(46, 33, 22, 0.16)';
    ctxA.fillRect(x, 0, 5, H);
    ctxB.fillStyle = 'rgba(60, 60, 60, 0.25)';
    ctxB.fillRect(x, 0, 5, H);
  }

  for (let i = 0; i < 420; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 1 + rng() * 3.5;
    const light = rng() > 0.5;
    ctxA.fillStyle = light ? 'rgba(202, 172, 134, 0.16)' : 'rgba(38, 26, 17, 0.18)';
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();

    ctxB.fillStyle = light ? 'rgba(170,170,170,0.22)' : 'rgba(70,70,70,0.22)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    clayAlbedo: finalizeTexture(cAlb, true, aniso, 2, 1),
    clayBump: finalizeTexture(cBmp, false, aniso, 2, 1),
    clayRoughness: finalizeTexture(cRgh, false, aniso, 2, 1),
  };
}

/**
 * Generates the iconic arched glowing honey-amber clerestory windows with dark vertical
 * ribbed mullions ringing the Harvest Nest beneath its spiked chitin dome eaves.
 */
function buildClerestoryWindowSet(aniso: number) {
  const W = 512;
  const H = 256;
  const [cAlb, ctxA] = createCanvas(W, H)!;
  const [cEmi, ctxE] = createCanvas(W, H)!;
  const [cBmp, ctxB] = createCanvas(W, H)!;

  // Dark bronze-iron frame background
  ctxA.fillStyle = '#33261d';
  ctxA.fillRect(0, 0, W, H);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, W, H);
  ctxB.fillStyle = '#d8d8d8'; // raised stone/chitin frame
  ctxB.fillRect(0, 0, W, H);

  const archCount = getClerestoryWindowArchCount();
  const slotW = W / archCount;
  const topPad = 24;
  const bottomPad = 26;
  const paneH = H - topPad - bottomPad;

  for (let i = 0; i < archCount; i++) {
    const cx = (i + 0.5) * slotW;
    const paneW = slotW * 0.68;
    const x0 = cx - paneW * 0.5;
    const archR = paneW * 0.5;
    const archCenterY = topPad + archR;

    const drawArchPath = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(x0, H - bottomPad);
      ctx.lineTo(x0, archCenterY);
      ctx.arc(cx, archCenterY, archR, Math.PI, 0, false);
      ctx.lineTo(x0 + paneW, H - bottomPad);
      ctx.closePath();
    };

    // Warm radiant honey-gold inner hearth gradient
    const gAlb = ctxA.createRadialGradient(cx, H * 0.58, 2, cx, H * 0.56, paneH * 0.72);
    gAlb.addColorStop(0, '#fff7cc');
    gAlb.addColorStop(0.35, '#ffcf54');
    gAlb.addColorStop(0.75, '#e88b1e');
    gAlb.addColorStop(1, '#8c3d0c');

    drawArchPath(ctxA);
    ctxA.fillStyle = gAlb;
    ctxA.fill();

    const gEmi = ctxE.createRadialGradient(cx, H * 0.58, 2, cx, H * 0.56, paneH * 0.72);
    gEmi.addColorStop(0, '#fff4b8');
    gEmi.addColorStop(0.4, '#ffbe38');
    gEmi.addColorStop(0.8, '#d97214');
    gEmi.addColorStop(1, '#4a1d04');

    drawArchPath(ctxE);
    ctxE.fillStyle = gEmi;
    ctxE.fill();

    // Recessed window glass in bump map
    drawArchPath(ctxB);
    ctxB.fillStyle = '#3c3c3c';
    ctxB.fill();

    // Subtle dark inner mullion crossbar for stained-amber lantern feel
    ctxA.strokeStyle = 'rgba(54, 30, 12, 0.55)';
    ctxA.lineWidth = 2;
    ctxA.beginPath();
    ctxA.moveTo(x0, H * 0.58);
    ctxA.lineTo(x0 + paneW, H * 0.58);
    ctxA.stroke();

    ctxE.strokeStyle = 'rgba(30, 12, 2, 0.55)';
    ctxE.lineWidth = 2;
    ctxE.beginPath();
    ctxE.moveTo(x0, H * 0.58);
    ctxE.lineTo(x0 + paneW, H * 0.58);
    ctxE.stroke();
  }

  // Carved horizontal cornice trim at top & sill at bottom
  ctxA.fillStyle = '#6c533b';
  ctxA.fillRect(0, 0, W, 16);
  ctxA.fillRect(0, H - 18, W, 18);
  ctxA.fillStyle = '#a07d57';
  ctxA.fillRect(0, 14, W, 4);
  ctxA.fillRect(0, H - 20, W, 4);

  return {
    windowAlbedo: finalizeTexture(cAlb, true, aniso, 1, 1),
    windowEmissive: finalizeTexture(cEmi, true, aniso, 1, 1),
    windowBump: finalizeTexture(cBmp, false, aniso, 1, 1),
  };
}

/**
 * Generates translucent glowing honeycomb amber nectar-sac texture for the 4 flanking resin pods.
 */
function buildNectarPodSet(aniso: number) {
  const W = 256;
  const H = 256;
  const [cAlb, ctxA] = createCanvas(W, H)!;
  const [cEmi, ctxE] = createCanvas(W, H)!;
  const [cBmp, ctxB] = createCanvas(W, H)!;
  const rng = makeRng(61923);

  // Rich amber honey core
  const gBase = ctxA.createLinearGradient(0, 0, 0, H);
  gBase.addColorStop(0, '#d97a16');
  gBase.addColorStop(0.5, '#ffbe38');
  gBase.addColorStop(1, '#a84d0e');
  ctxA.fillStyle = gBase;
  ctxA.fillRect(0, 0, W, H);

  const gEmi = ctxE.createLinearGradient(0, 0, 0, H);
  gEmi.addColorStop(0, '#9c4508');
  gEmi.addColorStop(0.45, '#ffba32');
  gEmi.addColorStop(0.65, '#ffe88a');
  gEmi.addColorStop(1, '#7a2f06');
  ctxE.fillStyle = gEmi;
  ctxE.fillRect(0, 0, W, H);

  ctxB.fillStyle = '#707070';
  ctxB.fillRect(0, 0, W, H);

  // Organic clustered glowing resin lobes (like amber egg sacs inside chitin ribs!)
  const lobes = 26;
  for (let i = 0; i < lobes; i++) {
    const cx = rng() * W;
    const cy = 24 + rng() * (H - 48);
    const rx = 18 + rng() * 20;
    const ry = 22 + rng() * 26;

    // Wrap horizontally so texture tiles seamlessly around each pod
    for (const ox of [-W, 0, W]) {
      const gx = cx + ox;
      const rad = Math.max(rx, ry);
      const gl = ctxA.createRadialGradient(gx - rx * 0.18, cy - ry * 0.2, 2, gx, cy, rad);
      gl.addColorStop(0, 'rgba(255, 249, 206, 0.92)');
      gl.addColorStop(0.45, 'rgba(255, 198, 66, 0.72)');
      gl.addColorStop(0.82, 'rgba(182, 86, 14, 0.55)');
      gl.addColorStop(1, 'rgba(72, 30, 8, 0)');
      ctxA.fillStyle = gl;
      ctxA.beginPath();
      ctxA.ellipse(gx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctxA.fill();

      const ge = ctxE.createRadialGradient(gx, cy, 2, gx, cy, rad);
      ge.addColorStop(0, 'rgba(255, 244, 178, 0.95)');
      ge.addColorStop(0.55, 'rgba(255, 176, 42, 0.75)');
      ge.addColorStop(1, 'rgba(105, 42, 6, 0)');
      ctxE.fillStyle = ge;
      ctxE.beginPath();
      ctxE.ellipse(gx, cy, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctxE.fill();

      const gb = ctxB.createRadialGradient(gx, cy, 2, gx, cy, rad);
      gb.addColorStop(0, '#f2f2f2');
      gb.addColorStop(0.7, '#999999');
      gb.addColorStop(1, 'rgba(40,40,40,0)');
      ctxB.fillStyle = gb;
      ctxB.beginPath();
      ctxB.ellipse(gx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  return {
    nectarAlbedo: finalizeTexture(cAlb, true, aniso, 1, 1),
    nectarEmissive: finalizeTexture(cEmi, true, aniso, 1, 1),
    nectarBump: finalizeTexture(cBmp, false, aniso, 1, 1),
  };
}

/**
 * Creates the full Harvest Nest procedural PBR texture pack.
 * Safely returns `null` in headless Node environments (unit tests).
 */
export function createHarvestNestTexturePack(maxAnisotropy: number = 4): HarvestNestTexturePack | null {
  if (typeof document === 'undefined') return null;

  const chitin = buildChitinArmorSet(maxAnisotropy);
  const clay = buildClayWallSet(maxAnisotropy);
  const win = buildClerestoryWindowSet(maxAnisotropy);
  const nectar = buildNectarPodSet(maxAnisotropy);

  const all: THREE.Texture[] = [
    chitin.chitinAlbedo,
    chitin.chitinBump,
    chitin.chitinRoughness,
    clay.clayAlbedo,
    clay.clayBump,
    clay.clayRoughness,
    win.windowAlbedo,
    win.windowEmissive,
    win.windowBump,
    nectar.nectarAlbedo,
    nectar.nectarEmissive,
    nectar.nectarBump,
  ];

  return {
    ...chitin,
    ...clay,
    ...win,
    ...nectar,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
