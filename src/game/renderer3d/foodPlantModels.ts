import * as THREE from 'three';
import {
  AnyFoodResourceStyle,
  FoodResourceVariant,
  normalizeFoodResourceStyle,
} from './environmentAssetsAnimation';

export interface FoodPlantRig {
  root: THREE.Group;
  crystalGroup: THREE.Group;
  swayPivot: THREE.Group;
  style: AnyFoodResourceStyle;
  variant: FoodResourceVariant;
}

/**
 * Dedicated PBR material & geometry library for all 6 bespoke 3D Food Resource Plants:
 *  1. amber_mushrooms  — Champignons Ambrés
 *  2. nectar_flower    — Fleur de Nectar
 *  3. berry_bush       — Buisson de Baies
 *  4. sweet_bulb       — Bulbe Sucré
 *  5. honeycomb_mound  — Amas de Miellat
 *  6. violet_fungus    — Champignons Violets
 *
 * All shared geometries & materials are allocated once and disposed cleanly via dispose().
 */
export class FoodPlantModelFactory {
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  // Shared geometries
  private readonly sphereGeo: THREE.SphereGeometry;
  private readonly capGeo: THREE.SphereGeometry;
  private readonly cylGeo: THREE.CylinderGeometry;
  private readonly hexGeo: THREE.CylinderGeometry;
  private readonly coneGeo: THREE.ConeGeometry;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly moundGeo: THREE.SphereGeometry;
  private readonly leafBladeGeo: THREE.ConeGeometry;

  // Shared PBR materials (contrasting roughness/metalness/clearcoat)
  private readonly soilRootMat: THREE.MeshStandardMaterial;
  private readonly mossMat: THREE.MeshStandardMaterial;
  private readonly barkMat: THREE.MeshStandardMaterial;
  private readonly amberCapMat: THREE.MeshStandardMaterial;
  private readonly amberStalkMat: THREE.MeshStandardMaterial;
  private readonly amberGlowMat: THREE.MeshPhysicalMaterial;
  private readonly nectarLeafMat: THREE.MeshStandardMaterial;
  private readonly nectarPetalMat: THREE.MeshStandardMaterial;
  private readonly honeyLiquidMat: THREE.MeshPhysicalMaterial;
  private readonly bushFoliageMat: THREE.MeshStandardMaterial;
  private readonly bushFoliageHiMat: THREE.MeshStandardMaterial;
  private readonly rubyBerryMat: THREE.MeshPhysicalMaterial;
  private readonly orangeBerryMat: THREE.MeshPhysicalMaterial;
  private readonly bulbSkinMat: THREE.MeshStandardMaterial;
  private readonly fernFrondMat: THREE.MeshStandardMaterial;
  private readonly sweetSapMat: THREE.MeshPhysicalMaterial;
  private readonly waxWallMat: THREE.MeshStandardMaterial;
  private readonly waxDarkCellMat: THREE.MeshStandardMaterial;
  private readonly violetCapMat: THREE.MeshPhysicalMaterial;
  private readonly violetRimMat: THREE.MeshStandardMaterial;
  private readonly violetStalkMat: THREE.MeshStandardMaterial;
  private readonly violetBudMat: THREE.MeshPhysicalMaterial;

  constructor(
    private readonly shadowGeo: THREE.CircleGeometry,
    private readonly shadowMat: THREE.MeshBasicMaterial
  ) {
    this.sphereGeo = this.trackGeo(new THREE.SphereGeometry(1, 12, 9));
    this.capGeo = this.trackGeo(new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56));
    this.cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.82, 1, 1, 10));
    this.hexGeo = this.trackGeo(new THREE.CylinderGeometry(1, 1, 1, 6));
    this.coneGeo = this.trackGeo(new THREE.ConeGeometry(1, 1, 8));
    this.ringGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.14, 7, 18));
    this.moundGeo = this.trackGeo(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
    this.leafBladeGeo = this.trackGeo(new THREE.ConeGeometry(0.55, 1, 4));

    this.soilRootMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92, metalness: 0.04 })
    );
    this.mossMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x526134, roughness: 0.88, metalness: 0.04 })
    );
    this.barkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x5c4129, roughness: 0.86, metalness: 0.06 })
    );

    // 1. Amber Mushrooms
    this.amberCapMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x71472a, roughness: 0.58, metalness: 0.08 })
    );
    this.amberStalkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8b6b4c, roughness: 0.78, metalness: 0.05 })
    );
    this.amberGlowMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfcd34d,
        emissive: 0xd97706,
        emissiveIntensity: 0.82,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.8,
      })
    );

    // 2. Nectar Flower
    this.nectarLeafMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4f6b34, roughness: 0.72, metalness: 0.06 })
    );
    this.nectarPetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x99653a, roughness: 0.62, metalness: 0.1 })
    );
    this.honeyLiquidMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.72,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );

    // 3. Berry Bush
    this.bushFoliageMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4e642d, roughness: 0.8, metalness: 0.04 })
    );
    this.bushFoliageHiMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6a823a, roughness: 0.74, metalness: 0.05 })
    );
    this.rubyBerryMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.95,
      })
    );
    this.orangeBerryMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xea580c,
        emissive: 0x9a3412,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.92,
      })
    );

    // 4. Sweet Bulb — warm golden-cream/tan succulent onion tuber so it contrasts crisply against dark soil
    this.bulbSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc2935b,
        emissive: 0x3f260c,
        emissiveIntensity: 0.22,
        roughness: 0.68,
        metalness: 0.05,
      })
    );
    this.fernFrondMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4d9b3b, roughness: 0.62, metalness: 0.04 })
    );
    this.sweetSapMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9f99d,
        emissive: 0x84cc16,
        emissiveIntensity: 0.78,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
      })
    );

    // 5. Honeycomb Mound
    this.waxWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9a6b32, roughness: 0.64, metalness: 0.1 })
    );
    this.waxDarkCellMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4c2d12, roughness: 0.78, metalness: 0.06 })
    );

    // 6. Violet Fungus
    this.violetCapMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7c3aed,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.62,
        roughness: 0.28,
        metalness: 0.08,
        clearcoat: 0.85,
      })
    );
    this.violetRimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        emissive: 0x9333ea,
        emissiveIntensity: 0.75,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.violetStalkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7c6a8d, roughness: 0.74, metalness: 0.06 })
    );
    this.violetBudMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xa855f7,
        emissive: 0x6b21a8,
        emissiveIntensity: 0.78,
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.95,
      })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public createFoodPlantRig(
    style: AnyFoodResourceStyle = 'amber_mushrooms',
    castShadow = true,
    seedHash = 0
  ): FoodPlantRig {
    const variant = normalizeFoodResourceStyle(style, seedHash);
    const root = new THREE.Group();
    const crystalGroup = new THREE.Group();
    root.add(crystalGroup);

    const swayPivot = new THREE.Group();
    crystalGroup.add(swayPivot);

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(26);
    shadow.position.y = 0.22;
    root.add(shadow);

    // Deterministic subtle yaw so neighboring plants feel organic
    swayPivot.rotation.y = ((seedHash * 1.618) % 1) * Math.PI * 2;

    switch (variant) {
      case 'amber_mushrooms':
        this.buildAmberMushrooms(swayPivot, castShadow);
        break;
      case 'nectar_flower':
        this.buildNectarFlower(swayPivot, castShadow);
        break;
      case 'berry_bush':
        this.buildBerryBush(swayPivot, castShadow);
        break;
      case 'sweet_bulb':
        this.buildSweetBulb(swayPivot, castShadow);
        break;
      case 'honeycomb_mound':
        this.buildHoneycombMound(swayPivot, castShadow);
        break;
      case 'violet_fungus':
        this.buildVioletFungus(swayPivot, castShadow);
        break;
    }

    return { root, crystalGroup, swayPivot, style, variant };
  }

  private addRootMound(parent: THREE.Group, radius: number, useMoss: boolean, rootCount = 6) {
    const mound = new THREE.Mesh(this.moundGeo, useMoss ? this.mossMat : this.soilRootMat);
    mound.scale.set(radius, 3.2, radius);
    mound.receiveShadow = true;
    parent.add(mound);

    for (let i = 0; i < rootCount; i++) {
      const a = (i / rootCount) * Math.PI * 2 + 0.3;
      const rootTendril = new THREE.Mesh(this.coneGeo, this.soilRootMat);
      rootTendril.scale.set(1.4, radius * 0.72, 1.4);
      rootTendril.position.set(Math.cos(a) * radius * 0.72, 1.1, Math.sin(a) * radius * 0.72);
      rootTendril.rotation.z = -Math.cos(a) * 1.38;
      rootTendril.rotation.x = Math.sin(a) * 1.38;
      parent.add(rootTendril);
    }
  }

  // 1. AMBER MUSHROOMS ("Champignons Ambrés")
  private buildAmberMushrooms(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 16.5, true, 7);

    const addMushroom = (
      x: number,
      z: number,
      stalkH: number,
      stalkR: number,
      capR: number,
      capH: number,
      tiltX: number,
      tiltZ: number,
      spotCount: number
    ) => {
      const g = new THREE.Group();
      g.position.set(x, 1.2, z);
      g.rotation.set(tiltX, x * 0.3, tiltZ);
      parent.add(g);

      const stalk = new THREE.Mesh(this.cylGeo, this.amberStalkMat);
      stalk.scale.set(stalkR, stalkH, stalkR);
      stalk.position.y = stalkH * 0.5;
      stalk.castShadow = castShadow;
      g.add(stalk);

      // Ruffled stalk skirt ring near top
      const collar = new THREE.Mesh(this.ringGeo, this.amberStalkMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.scale.set(stalkR * 1.22, stalkR * 1.22, stalkR * 0.75);
      collar.position.y = stalkH * 0.78;
      g.add(collar);

      // Glowing golden underside gills disc
      const gills = new THREE.Mesh(this.cylGeo, this.amberGlowMat);
      gills.scale.set(capR * 0.92, 1.4, capR * 0.92);
      gills.position.y = stalkH - 0.2;
      g.add(gills);

      // Rich chocolate-brown dome cap
      const cap = new THREE.Mesh(this.capGeo, this.amberCapMat);
      cap.scale.set(capR, capH, capR);
      cap.position.y = stalkH - 0.6;
      cap.castShadow = castShadow;
      g.add(cap);

      // Warm glowing amber bioluminescent spots across the cap top
      for (let si = 0; si < spotCount; si++) {
        const ringFrac = si === 0 ? 0.15 : 0.45 + (si % 2) * 0.26;
        const sa = si * 2.39996;
        const r = capR * ringFrac;
        const hNorm = Math.sqrt(Math.max(0.05, 1 - ringFrac * ringFrac));
        const spot = new THREE.Mesh(this.sphereGeo, this.amberGlowMat);
        const sr = capR * (si === 0 ? 0.17 : 0.125);
        spot.scale.set(sr, sr * 0.45, sr);
        spot.position.set(Math.cos(sa) * r, stalkH - 0.5 + hNorm * capH, Math.sin(sa) * r);
        g.add(spot);
      }
    };

    // Hero tall central mushroom + 5 clustered surrounding amber mushrooms
    addMushroom(0, 0, 17.5, 3.4, 12.8, 7.6, 0.04, -0.03, 9);
    addMushroom(-10.5, 3.8, 10.2, 2.2, 7.0, 4.4, 0.14, 0.26, 5);
    addMushroom(10.2, -2.5, 11.4, 2.3, 7.4, 4.6, -0.1, -0.24, 5);
    addMushroom(-4.5, -9.8, 8.8, 1.9, 6.0, 3.8, -0.22, 0.12, 4);
    addMushroom(5.4, 9.2, 8.4, 1.8, 5.6, 3.6, 0.24, -0.14, 4);
    addMushroom(-1.8, 10.8, 6.2, 1.5, 4.4, 2.9, 0.22, 0.08, 3);
  }

  // 2. NECTAR FLOWER ("Fleur de Nectar")
  private buildNectarFlower(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 15.5, true, 8);

    // Outer lush serrated olive-green calyx leaves flaring wide symmetrically
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const leaf = new THREE.Mesh(this.leafBladeGeo, this.nectarLeafMat);
      leaf.scale.set(7.2, 15.5, 2.2);
      leaf.position.set(Math.cos(a) * 11.5, 5.2, Math.sin(a) * 11.5);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = -a + Math.PI * 0.5;
      leaf.rotation.x = 1.05;
      leaf.castShadow = castShadow;
      parent.add(leaf);
    }

    // Inner cupped bronze-amber jagged petals holding the glowing nectar pool
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const petal = new THREE.Mesh(this.leafBladeGeo, this.nectarPetalMat);
      petal.scale.set(8.2, 16.5, 2.6);
      petal.position.set(Math.cos(a) * 9.8, 10.6, Math.sin(a) * 9.8);
      petal.rotation.order = 'YXZ';
      petal.rotation.y = -a + Math.PI * 0.5;
      petal.rotation.x = 0.56;
      petal.castShadow = castShadow;
      parent.add(petal);
    }

    // Sculpted flower cup body
    const cup = new THREE.Mesh(this.cylGeo, this.nectarLeafMat);
    cup.scale.set(11.6, 10.2, 11.6);
    cup.position.y = 6.2;
    parent.add(cup);

    // Wide shimmering liquid golden nectar pool filling the basin!
    const pool = new THREE.Mesh(this.cylGeo, this.honeyLiquidMat);
    pool.scale.set(10.8, 2.4, 10.8);
    pool.position.y = 11.4;
    parent.add(pool);

    const poolRipple = new THREE.Mesh(this.ringGeo, this.amberGlowMat);
    poolRipple.rotation.x = Math.PI * 0.5;
    poolRipple.scale.set(6.8, 6.8, 1.4);
    poolRipple.position.y = 12.6;
    parent.add(poolRipple);

    // 7 delicate glowing golden pollen stamens arching gracefully out of the center pool
    for (let si = 0; si < 7; si++) {
      const a = (si / 7) * Math.PI * 2;
      const r = si === 0 ? 0.8 : 4.2;
      const stem = new THREE.Mesh(this.cylGeo, this.amberGlowMat);
      stem.scale.set(0.45, 7.6, 0.45);
      stem.position.set(Math.cos(a) * r * 0.6, 15.6, Math.sin(a) * r * 0.6);
      stem.rotation.z = -Math.cos(a) * 0.28;
      stem.rotation.x = Math.sin(a) * 0.28;
      parent.add(stem);

      const tip = new THREE.Mesh(this.sphereGeo, this.amberGlowMat);
      tip.scale.set(1.15, 1.35, 1.15);
      tip.position.set(Math.cos(a) * r * 1.15, 19.6 + (si % 2) * 1.2, Math.sin(a) * r * 1.15);
      parent.add(tip);
    }

    // 3 thick honey droplets spilling over petal lips
    for (let di = 0; di < 3; di++) {
      const a = (di / 3) * Math.PI * 2 + 0.5;
      const drip = new THREE.Mesh(this.sphereGeo, this.honeyLiquidMat);
      drip.scale.set(1.3, 3.4, 1.3);
      drip.position.set(Math.cos(a) * 12.2, 8.8, Math.sin(a) * 12.2);
      parent.add(drip);
    }
  }

  // 3. BERRY BUSH ("Buisson de Baies")
  private buildBerryBush(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 14.5, false, 7);

    // Gnarled twisted central trunk + 3 spreading woody limbs
    const trunk = new THREE.Mesh(this.cylGeo, this.barkMat);
    trunk.scale.set(3.8, 12.5, 3.8);
    trunk.position.set(0, 6.2, 0);
    trunk.rotation.z = 0.14;
    trunk.castShadow = castShadow;
    parent.add(trunk);

    const limbs: [number, number, number, number, number][] = [
      [-6.5, 12.2, 3.0, 0.3, 0.65],
      [6.8, 12.8, -2.5, -0.25, -0.62],
      [0.8, 13.0, 6.2, 0.62, -0.1],
    ];
    for (const [lx, ly, lz, rx, rz] of limbs) {
      const limb = new THREE.Mesh(this.cylGeo, this.barkMat);
      limb.scale.set(2.0, 10.5, 2.0);
      limb.position.set(lx * 0.65, ly - 1.5, lz * 0.65);
      limb.rotation.set(rx, 0, rz);
      limb.castShadow = castShadow;
      parent.add(limb);
    }

    // Lush layered olive-green tufted canopy clusters
    const foliageSpecs: [number, number, number, number, boolean][] = [
      [0, 21.0, 0, 10.4, true],
      [-8.5, 17.6, 4.2, 8.0, false],
      [9.0, 18.0, -3.2, 8.2, true],
      [-3.5, 18.4, -8.2, 7.6, false],
      [4.5, 17.2, 7.8, 7.4, true],
      [0, 24.4, -1.5, 6.8, true],
    ];
    for (const [fx, fy, fz, fr, hi] of foliageSpecs) {
      const puff = new THREE.Mesh(
        this.sphereGeo,
        hi ? this.bushFoliageHiMat : this.bushFoliageMat
      );
      puff.scale.set(fr * 1.15, fr * 0.68, fr * 1.15);
      puff.position.set(fx, fy, fz);
      puff.castShadow = castShadow;
      parent.add(puff);
    }

    // Pointed serrated outer leaf fronds framing the top-down silhouette symmetrically
    for (let li = 0; li < 10; li++) {
      const a = (li / 10) * Math.PI * 2;
      const frond = new THREE.Mesh(this.leafBladeGeo, li % 2 === 0 ? this.bushFoliageHiMat : this.bushFoliageMat);
      frond.scale.set(4.5, 10.2, 1.4);
      frond.position.set(Math.cos(a) * 12.8, 17.4 + (li % 2) * 2.2, Math.sin(a) * 12.8);
      frond.rotation.order = 'YXZ';
      frond.rotation.y = -a + Math.PI * 0.5;
      frond.rotation.x = 1.15;
      parent.add(frond);
    }

    // Prominent glossy ruby-red & burnt-orange berry clusters on both upper crown & hanging flanks!
    const berryClusters: [number, number, number, boolean][] = [
      // Lower hanging clusters
      [-12.2, 13.6, 5.2, true],
      [12.4, 14.0, -4.6, false],
      [5.8, 13.4, 11.2, false],
      [-6.4, 14.2, -10.8, true],
      [11.4, 12.8, 6.2, true],
      // Upper crown & outer canopy clusters clearly sparkling from the elevated RTS camera
      [-7.2, 23.2, 5.5, true],
      [7.6, 23.6, 4.8, false],
      [-5.4, 24.0, -6.2, false],
      [6.2, 23.0, -5.8, true],
      [0.4, 28.4, 2.2, true],
      [-1.8, 25.8, 8.6, false],
    ];
    for (const [bx, by, bz, isRuby] of berryClusters) {
      const bMat = isRuby ? this.rubyBerryMat : this.orangeBerryMat;
      const count = by > 20 ? 4 : 5;
      for (let bi = 0; bi < count; bi++) {
        const ba = (bi / 3) * Math.PI * 2 + bx * 0.2;
        const dropY = bi === 4 ? -3.0 : (bi % 2) * -1.1;
        const rad = bi === 0 ? 0.5 : 2.1;
        const berry = new THREE.Mesh(this.sphereGeo, bMat);
        berry.scale.setScalar(2.35);
        berry.position.set(bx + Math.cos(ba) * rad, by + dropY, bz + Math.sin(ba) * rad);
        parent.add(berry);
      }
    }
  }

  // 4. SWEET BULB ("Bulbe Sucré")
  private buildSweetBulb(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 16.0, false, 8);

    // Plump warm golden-tan ribbed root tuber bulb
    const bulb = new THREE.Mesh(this.sphereGeo, this.bulbSkinMat);
    bulb.scale.set(12.6, 11.2, 12.6);
    bulb.position.y = 10.6;
    bulb.castShadow = castShadow;
    parent.add(bulb);

    // Sculpted vertical fleshy ribs hugging the bulb silhouette
    for (let ri = 0; ri < 6; ri++) {
      const ra = (ri / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(this.sphereGeo, this.bulbSkinMat);
      rib.scale.set(4.6, 9.6, 4.6);
      rib.position.set(Math.cos(ra) * 9.6, 10.8, Math.sin(ra) * 9.6);
      parent.add(rib);
    }

    // Tapered woody neck collar leading into the fern crown
    const neck = new THREE.Mesh(this.cylGeo, this.barkMat);
    neck.scale.set(4.8, 5.6, 4.8);
    neck.position.y = 20.0;
    parent.add(neck);

    // 4 prominent glowing golden-lime honey-sap sacs bulging out of upper bulb fissures!
    for (let si = 0; si < 4; si++) {
      const a = (si / 4) * Math.PI * 2 + 0.45;
      const sac = new THREE.Mesh(this.sphereGeo, this.sweetSapMat);
      sac.scale.set(4.6, 5.4, 4.0);
      sac.position.set(Math.cos(a) * 10.6, 14.2 + (si % 2) * 1.1, Math.sin(a) * 10.6);
      sac.rotation.y = -a;
      parent.add(sac);

      const drip = new THREE.Mesh(this.sphereGeo, this.sweetSapMat);
      drip.scale.set(1.5, 3.4, 1.5);
      drip.position.set(Math.cos(a) * 12.4, 8.2, Math.sin(a) * 12.4);
      parent.add(drip);
    }

    // Symmetrical 360-degree starburst rosette of 10 bright emerald fern fronds crowning the bulb!
    for (let fi = 0; fi < 10; fi++) {
      const a = (fi / 10) * Math.PI * 2;
      const isUpper = fi % 2 === 0;
      const frond = new THREE.Mesh(this.leafBladeGeo, this.fernFrondMat);
      frond.scale.set(5.4, isUpper ? 16.0 : 14.0, 1.5);
      frond.position.set(
        Math.cos(a) * (isUpper ? 7.6 : 9.4),
        isUpper ? 24.8 : 22.8,
        Math.sin(a) * (isUpper ? 7.6 : 9.4)
      );
      frond.rotation.order = 'YXZ';
      frond.rotation.y = -a + Math.PI * 0.5;
      frond.rotation.x = isUpper ? 0.88 : 1.18;
      frond.castShadow = castShadow;
      parent.add(frond);
    }
  }

  // 5. HONEYCOMB MOUND ("Amas de Miellat")
  private buildHoneycombMound(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 16.5, false, 4);

    // Clustered stepped 3-tier hexagonal honeycomb wax prisms rising to an asymmetric diagonal ridge
    const hexColumns: [number, number, number, number, boolean][] = [
      // Peak tier
      [-2.2, -2.5, 22.5, 4.4, true],
      [3.8, -3.2, 20.5, 4.2, true],
      [-5.6, 2.8, 17.5, 4.1, true],
      // Mid terraced tier
      [1.8, 3.6, 15.0, 4.3, true],
      [8.2, 1.5, 13.2, 4.0, true],
      [-9.0, -3.0, 14.0, 3.9, false],
      [0.5, -8.8, 14.8, 4.0, false],
      // Lower overflowing honey tier
      [-4.2, 9.2, 9.8, 4.1, true],
      [3.4, 9.6, 9.2, 4.0, true],
      [10.2, -5.0, 9.5, 3.8, false],
      [-9.8, 5.4, 8.8, 3.8, true],
      [-7.2, -8.6, 9.4, 3.7, false],
    ];

    for (const [hx, hz, hh, hr, hasHoneyTop] of hexColumns) {
      const cell = new THREE.Mesh(this.hexGeo, this.waxWallMat);
      cell.scale.set(hr, hh, hr);
      cell.position.set(hx, hh * 0.5 + 0.6, hz);
      cell.castShadow = castShadow;
      cell.receiveShadow = true;
      parent.add(cell);

      // Recessed inner cell cap (glowing golden liquid honey or dark empty wax comb)
      const cap = new THREE.Mesh(
        this.hexGeo,
        hasHoneyTop ? this.honeyLiquidMat : this.waxDarkCellMat
      );
      cap.scale.set(hr * 0.76, 1.2, hr * 0.76);
      cap.position.set(hx, hh + 0.4, hz);
      parent.add(cap);
    }

    // Thick dripping golden honey cascades & shimmering puddles around the base!
    const puddles: [number, number, number, number][] = [
      [-1.5, 13.5, 4.8, 1.1],
      [7.8, 9.8, 4.2, 1.0],
      [-11.5, 7.6, 3.8, 0.9],
      [11.8, 3.2, 3.5, 0.9],
    ];
    for (const [px, pz, pr, ph] of puddles) {
      const puddle = new THREE.Mesh(this.moundGeo, this.honeyLiquidMat);
      puddle.scale.set(pr, ph, pr);
      puddle.position.set(px, 0.45, pz);
      parent.add(puddle);

      const drip = new THREE.Mesh(this.sphereGeo, this.honeyLiquidMat);
      drip.scale.set(1.5, 4.2, 1.5);
      drip.position.set(px * 0.78, 5.2, pz * 0.78);
      parent.add(drip);
    }
  }

  // 6. VIOLET FUNGUS ("Champignons Violets")
  private buildVioletFungus(parent: THREE.Group, castShadow: boolean) {
    this.addRootMound(parent, 16.5, false, 8);

    const addVioletShelf = (
      x: number,
      z: number,
      h: number,
      capR: number,
      capH: number,
      tiltX: number,
      tiltZ: number
    ) => {
      const g = new THREE.Group();
      g.position.set(x, 1.0, z);
      g.rotation.set(tiltX, x * 0.25, tiltZ);
      parent.add(g);

      const stalk = new THREE.Mesh(this.cylGeo, this.violetStalkMat);
      stalk.scale.set(capR * 0.28, h, capR * 0.28);
      stalk.position.y = h * 0.5;
      stalk.castShadow = castShadow;
      g.add(stalk);

      const cap = new THREE.Mesh(this.capGeo, this.violetCapMat);
      cap.scale.set(capR, capH, capR);
      cap.position.y = h - 0.5;
      cap.castShadow = castShadow;
      g.add(cap);

      // Glowing lavender-white ruffled rim ring around each mushroom cap
      const rim = new THREE.Mesh(this.ringGeo, this.violetRimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.scale.set(capR * 0.96, capR * 0.96, 1.05);
      rim.position.y = h - 0.2;
      g.add(rim);
    };

    // Tiered bioluminescent violet mushroom cascade rising to central spire cap
    addVioletShelf(0, 0, 20.5, 9.2, 5.2, 0.03, -0.04);
    addVioletShelf(-8.4, 3.2, 14.5, 7.6, 3.6, 0.14, 0.2);
    addVioletShelf(8.6, -2.2, 13.8, 7.4, 3.5, -0.1, -0.18);
    addVioletShelf(-3.5, -8.8, 12.2, 7.2, 3.4, -0.18, 0.12);
    addVioletShelf(4.8, 8.2, 11.2, 6.8, 3.2, 0.18, -0.12);
    addVioletShelf(-10.5, -5.0, 9.2, 6.2, 2.8, -0.14, 0.24);

    // 5 glossy glowing round purple mushroom buds nestled around the base
    const buds: [number, number, number][] = [
      [10.2, 5.4, 3.6],
      [-7.2, 9.6, 3.3],
      [2.8, 12.2, 2.9],
      [-12.2, 1.2, 3.0],
      [9.4, -8.8, 3.2],
    ];
    for (const [bx, bz, br] of buds) {
      const bud = new THREE.Mesh(this.sphereGeo, this.violetBudMat);
      bud.scale.set(br, br * 1.15, br);
      bud.position.set(bx, br * 0.95 + 1.4, bz);
      parent.add(bud);
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
