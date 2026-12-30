import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Procedural sculpted 3D boulder geometries faithful to the 3 attached Rock / Boulder turnaround sheets:
 *  - Variant 0: Steep Basalt ("Basalte Escarpé") — layered angular stepped basalt slabs rising to an offset cliff ridge
 *  - Variant 1: Sharp Mineral Schist ("Schiste Minéral Tranchant") — jagged diagonal fractured slate spire
 *               + companion golden-amber crevice mineral veins geometry
 *  - Variant 2: Natural Boulder ("Rocher Naturel") — heavy faceted terraced granite/limestone crag boulder
 *
 * Every geometry is grounded cleanly at Y = 0 (bottom-center pivot), non-indexed with flat-faceted rock normals,
 * and merged into a single BufferGeometry so thousands of wall_rock tiles render in just 3 InstancedMesh draw calls!
 */

interface RockSlabSpec {
  geo: 'dodeca' | 'icosa' | 'octa' | 'box';
  pos: [number, number, number];
  scale: [number, number, number];
  rot: [number, number, number];
  detail?: number;
}

function buildMergedFacetedGeometry(specs: RockSlabSpec[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();

  for (const s of specs) {
    let g: THREE.BufferGeometry;
    if (s.geo === 'dodeca') {
      g = new THREE.DodecahedronGeometry(1, s.detail ?? 0);
    } else if (s.geo === 'icosa') {
      g = new THREE.IcosahedronGeometry(1, s.detail ?? 0);
    } else if (s.geo === 'octa') {
      g = new THREE.OctahedronGeometry(1, s.detail ?? 0);
    } else {
      g = new THREE.BoxGeometry(1.4, 1.4, 1.4);
    }
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    if (nonIndexed !== g) g.dispose();

    // Ensure consistent attributes (position, normal, uv) for mergeGeometries
    if (!nonIndexed.attributes.uv) {
      const count = nonIndexed.attributes.position.count;
      const uvs = new Float32Array(count * 2);
      const posAttr = nonIndexed.attributes.position;
      for (let i = 0; i < count; i++) {
        uvs[i * 2] = posAttr.getX(i) * 0.5 + 0.5;
        uvs[i * 2 + 1] = posAttr.getY(i) * 0.5 + 0.5;
      }
      nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }

    pos.set(s.pos[0], s.pos[1], s.pos[2]);
    euler.set(s.rot[0], s.rot[1], s.rot[2]);
    quat.setFromEuler(euler);
    scl.set(s.scale[0], s.scale[1], s.scale[2]);
    mat.compose(pos, quat, scl);
    nonIndexed.applyMatrix4(mat);

    // Flatten any vertices below Y = 0 so the boulder sits completely flush on the cavern floor
    const pAttr = nonIndexed.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const vy = pAttr.getY(i);
      if (vy < 0) pAttr.setY(i, 0);
    }
    nonIndexed.computeVertexNormals();
    parts.push(nonIndexed);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    const fallback = new THREE.DodecahedronGeometry(18, 0);
    fallback.translate(0, 14, 0);
    return fallback;
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Variant 0 — Steep Basalt ("Basalte Escarpé"):
 * Layered stepped angular basalt columns/slabs rising to an asymmetric sheer ridge.
 */
export function createBasaltBoulderGeometry(): THREE.BufferGeometry {
  return buildMergedFacetedGeometry([
    // Main rugged upper ridge peak (slightly off-center like the turnaround profile)
    { geo: 'dodeca', pos: [-2.0, 21.0, -1.5], scale: [14.5, 19.5, 13.5], rot: [0.18, 0.35, -0.22] },
    // Secondary terraced basalt step on the right flank
    { geo: 'dodeca', pos: [8.5, 14.5, 3.0], scale: [11.0, 14.8, 10.5], rot: [-0.14, 0.85, 0.24] },
    // Left stepped cliff buttress
    { geo: 'dodeca', pos: [-10.0, 12.0, 4.5], scale: [10.2, 12.5, 9.8], rot: [0.22, -0.65, -0.18] },
    // Front lower angular basalt wedges
    { geo: 'box', pos: [1.5, 7.5, 10.5], scale: [9.2, 9.2, 7.5], rot: [0.28, 0.42, -0.14] },
    { geo: 'box', pos: [-7.5, 6.2, -9.5], scale: [8.5, 8.8, 8.0], rot: [-0.24, 0.92, 0.16] },
    // Broad grounded rocky skirt & corner chiseled blocks
    { geo: 'dodeca', pos: [9.5, 6.5, -8.0], scale: [8.8, 8.2, 8.8], rot: [0.12, 1.35, 0.22] },
    { geo: 'octa', pos: [-11.5, 5.2, -2.5], scale: [7.8, 6.8, 7.6], rot: [0.35, 0.2, -0.3] },
  ]);
}

/**
 * Variant 1 — Sharp Mineral Schist ("Schiste Minéral Tranchant"):
 * Tall diagonal jagged fractured slate spire with crisp razor facets.
 */
export function createSchistBoulderGeometry(): THREE.BufferGeometry {
  return buildMergedFacetedGeometry([
    // Central towering sharp diagonal schist spire
    { geo: 'octa', pos: [1.0, 22.5, -1.0], scale: [13.2, 23.5, 12.4], rot: [0.14, 0.4, 0.22] },
    // Diagonal leaning secondary blade slab on left
    { geo: 'octa', pos: [-8.5, 14.5, 3.0], scale: [10.8, 16.5, 10.0], rot: [-0.18, 0.95, -0.28] },
    // Jagged right flank fracture block
    { geo: 'dodeca', pos: [10.2, 12.5, 4.2], scale: [9.5, 14.2, 9.6], rot: [0.25, -0.5, 0.3] },
    // Rear angular ridge buttress
    { geo: 'octa', pos: [-2.5, 14.0, -9.5], scale: [10.4, 15.2, 9.2], rot: [-0.26, 0.22, 0.15] },
    // Front stepped fractured schist plates
    { geo: 'box', pos: [3.2, 7.2, 10.4], scale: [8.4, 8.2, 7.2], rot: [0.32, 0.55, -0.22] },
    { geo: 'box', pos: [-9.2, 5.8, -6.5], scale: [7.6, 7.5, 7.8], rot: [-0.28, 1.12, 0.26] },
    // Base stabilizing crags
    { geo: 'dodeca', pos: [9.2, 5.6, -7.8], scale: [8.2, 7.2, 8.2], rot: [0.16, 0.72, -0.18] },
  ]);
}

/**
 * Companion Golden-Amber Mineral Crevice Veins for Variant 1 (Sharp Mineral Schist):
 * Thin faceted golden mineral seams nested directly along the diagonal schist fractures!
 */
export function createSchistVeinsGeometry(): THREE.BufferGeometry {
  return buildMergedFacetedGeometry([
    { geo: 'octa', pos: [7.2, 15.2, 8.2], scale: [4.6, 2.2, 3.6], rot: [0.35, 0.5, 0.45] },
    { geo: 'octa', pos: [-6.8, 13.4, 8.4], scale: [4.3, 2.1, 3.4], rot: [-0.28, -0.6, -0.38] },
    { geo: 'octa', pos: [1.8, 22.8, 6.4], scale: [4.0, 2.5, 3.4], rot: [0.42, 0.22, 0.28] },
    { geo: 'octa', pos: [-4.6, 21.4, -4.8], scale: [3.8, 2.4, 3.2], rot: [-0.32, 0.85, -0.35] },
    { geo: 'octa', pos: [-8.2, 15.2, -6.0], scale: [4.4, 2.2, 3.5], rot: [-0.35, 0.9, -0.42] },
    { geo: 'octa', pos: [9.0, 11.4, -5.4], scale: [4.0, 2.0, 3.4], rot: [0.25, -0.7, 0.35] },
  ]);
}

/**
 * Variant 2 — Natural Boulder ("Rocher Naturel"):
 * Broad chunky terraced granite/limestone crag with hefty faceted blocks and grounded silhouette.
 */
export function createNaturalBoulderGeometry(): THREE.BufferGeometry {
  return buildMergedFacetedGeometry([
    // Massive broad upper boulder crown
    { geo: 'dodeca', pos: [0.5, 17.5, -1.0], scale: [16.5, 16.8, 15.2], rot: [0.12, 0.25, 0.14] },
    // Tiered stepped shoulder slabs wrapping the boulder
    { geo: 'dodeca', pos: [-10.0, 11.5, 5.0], scale: [10.8, 11.5, 10.2], rot: [-0.2, 0.8, -0.18] },
    { geo: 'dodeca', pos: [10.5, 11.0, 4.5], scale: [10.4, 11.2, 10.4], rot: [0.18, -0.75, 0.22] },
    { geo: 'dodeca', pos: [-6.5, 11.8, -9.5], scale: [10.6, 11.8, 9.8], rot: [-0.15, 1.4, 0.12] },
    { geo: 'dodeca', pos: [7.5, 10.2, -9.0], scale: [9.8, 10.5, 9.6], rot: [0.22, 0.55, -0.16] },
    // Front lower stepped block apron
    { geo: 'box', pos: [0.5, 6.4, 11.2], scale: [10.2, 7.8, 7.4], rot: [0.24, 0.18, -0.08] },
  ]);
}
