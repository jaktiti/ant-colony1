/**
 * Ant Colony 3D - Procedural Composite PBR 3D Models (3-12+ Parts per Subject)
 *
 * Every hero unit, enemy species, building, and resource cluster is assembled as a
 * grounded bottom-center (Y = 0) THREE.Group with distinct silhouette scales,
 * contrasting PBR roughness/metalness, articulated animation pivots, and optional
 * runtime GLB override support via GLTFLoader (zero unhosted asset fetches).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AntCaste, BuildingType, EnemyType, QueenType } from '../types';

export interface AnimatedAntRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLegs: THREE.Group;
  rightLegs: THREE.Group;
  mandibles: THREE.Group;
  selectionRing: THREE.Mesh;
  foodCarryMesh: THREE.Mesh;
  crownOrGlow?: THREE.Object3D;
  caste: AntCaste;
  queenType: QueenType;
  teamColorKey: string;
  isCloaked: boolean;
}

export interface AnimatedEnemyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLegs: THREE.Group;
  rightLegs: THREE.Group;
  wingsOrAccent?: THREE.Object3D;
  type: EnemyType;
}

export interface AnimatedBuildingRig {
  root: THREE.Group;
  turretHead?: THREE.Group;
  pulseCore?: THREE.Object3D;
  stealthRing?: THREE.Object3D;
  siphonSpire?: THREE.Object3D;
  slowAuraRing?: THREE.Mesh;
  selectionRing: THREE.Mesh;
  type: BuildingType;
  teamColorKey: string;
}

export interface ResourceClusterRig {
  root: THREE.Group;
  crystalGroup: THREE.Group;
  style: 'sugar' | 'aphid' | 'seed';
}

const TEAM_HEX: Record<string, { primary: number; trim: number; glow: number }> = {
  red: { primary: 0xb83227, trim: 0xf59e0b, glow: 0xfb7185 },
  blue: { primary: 0x2563eb, trim: 0x38bdf8, glow: 0x60a5fa },
  green: { primary: 0x15803d, trim: 0x4ade80, glow: 0x34d399 },
  purple: { primary: 0x7e22ce, trim: 0xd946ef, glow: 0xc084fc },
  fire: { primary: 0x991b1b, trim: 0xf97316, glow: 0xfbbf24 },
};

/**
 * Shared geometry & PBR material library. Created once per renderer and disposed cleanly.
 */
export class ColonyModelLibrary {
  public readonly geometries: THREE.BufferGeometry[] = [];
  public readonly materials: THREE.Material[] = [];

  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowGeo: THREE.CircleGeometry;
  private readonly unitSelGeo: THREE.RingGeometry;
  private readonly bldgSelGeo: THREE.RingGeometry;

  // Shared insect body parts
  private readonly sphereGeo: THREE.SphereGeometry;
  private readonly gasterGeo: THREE.LatheGeometry;
  private readonly legGeo: THREE.CapsuleGeometry;
  private readonly mandibleGeo: THREE.ConeGeometry;
  private readonly antennaGeo: THREE.CylinderGeometry;
  private readonly spikeGeo: THREE.ConeGeometry;
  private readonly crystalGeo: THREE.OctahedronGeometry;
  private readonly domeMoundGeo: THREE.LatheGeometry;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly boxGeo: THREE.BoxGeometry;
  private readonly cylGeo: THREE.CylinderGeometry;

  // Reusable shared materials (varied roughness >= 0.25 between glossy chitin and matte legs)
  private readonly matteLegMat: THREE.MeshStandardMaterial;
  private readonly obsidianChitinMat: THREE.MeshStandardMaterial;
  private readonly mandibleMat: THREE.MeshStandardMaterial;
  private readonly eyeAmberMat: THREE.MeshStandardMaterial;
  private readonly eyeCrimsonMat: THREE.MeshStandardMaterial;
  private readonly acidGlowMat: THREE.MeshStandardMaterial;
  private readonly fireEmissiveMat: THREE.MeshStandardMaterial;
  private readonly goldTrimMat: THREE.MeshStandardMaterial;
  private readonly foodNuggetMat: THREE.MeshStandardMaterial;
  private readonly selectionAllyMat: THREE.MeshBasicMaterial;
  private readonly selectionGoldMat: THREE.MeshBasicMaterial;
  private readonly hiveClayMat: THREE.MeshStandardMaterial;
  private readonly hiveDarkMat: THREE.MeshStandardMaterial;
  private readonly mucusCoreMat: THREE.MeshStandardMaterial;
  private readonly cyanStealthMat: THREE.MeshStandardMaterial;
  private readonly stoneBaseMat: THREE.MeshStandardMaterial;
  private readonly wingMat: THREE.MeshStandardMaterial;

  private readonly dynamicMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly customGlbTemplates = new Map<string, THREE.Group>();
  private readonly gltfLoader = new GLTFLoader();

  constructor(contactShadowTexture?: THREE.Texture) {
    // Shared unit primitives & sculpted Lathe geometries
    this.sphereGeo = this.trackGeo(new THREE.SphereGeometry(1, 14, 10));
    this.gasterGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, -1.35),
          new THREE.Vector2(0.52, -1.05),
          new THREE.Vector2(0.95, -0.35),
          new THREE.Vector2(1.0, 0.25),
          new THREE.Vector2(0.76, 0.85),
          new THREE.Vector2(0.28, 1.18),
          new THREE.Vector2(0.01, 1.25),
        ],
        14
      )
    );
    this.gasterGeo.rotateZ(Math.PI * 0.5);

    this.domeMoundGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(1.08, 0.0),
          new THREE.Vector2(1.0, 0.22),
          new THREE.Vector2(0.86, 0.55),
          new THREE.Vector2(0.62, 0.85),
          new THREE.Vector2(0.32, 1.02),
          new THREE.Vector2(0.01, 1.08),
        ],
        16
      )
    );

    this.legGeo = this.trackGeo(new THREE.CapsuleGeometry(0.14, 0.85, 4, 6));
    this.mandibleGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 1.0, 6));
    this.antennaGeo = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 1.0, 5));
    this.spikeGeo = this.trackGeo(new THREE.ConeGeometry(0.34, 1.2, 6));
    this.crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(1, 0));
    this.ringGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.14, 8, 22));
    this.boxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.85, 1.0, 1.0, 12));

    this.shadowGeo = this.trackGeo(new THREE.CircleGeometry(1, 18));
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.unitSelGeo = this.trackGeo(new THREE.RingGeometry(0.84, 1.05, 28));
    this.unitSelGeo.rotateX(-Math.PI / 2);

    this.bldgSelGeo = this.trackGeo(new THREE.RingGeometry(0.92, 1.08, 36));
    this.bldgSelGeo.rotateX(-Math.PI / 2);

    // Contrasting PBR Materials: glossy chitin (roughness 0.22-0.30) vs matte legs/soil (0.78-0.88)
    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTexture ?? null,
        color: contactShadowTexture ? 0xffffff : 0x050302,
        transparent: true,
        opacity: contactShadowTexture ? 0.62 : 0.35,
        depthWrite: false,
      })
    );

    this.matteLegMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261a14,
        roughness: 0.82,
        metalness: 0.08,
      })
    );

    this.obsidianChitinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x241d26,
        roughness: 0.24,
        metalness: 0.35,
      })
    );

    this.mandibleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4a373,
        roughness: 0.32,
        metalness: 0.42,
      })
    );

    this.eyeAmberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.1,
      })
    );

    this.eyeCrimsonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xe11d48,
        emissiveIntensity: 1.15,
        roughness: 0.15,
        metalness: 0.1,
      })
    );

    this.acidGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x84cc16,
        emissive: 0x65a30d,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.08,
      })
    );

    this.fireEmissiveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 1.3,
        roughness: 0.25,
        metalness: 0.18,
      })
    );

    this.goldTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0x92400e,
        emissiveIntensity: 0.28,
        roughness: 0.22,
        metalness: 0.78,
      })
    );

    this.foodNuggetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.25,
      })
    );

    this.selectionAllyMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );

    this.selectionGoldMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );

    this.hiveClayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4730,
        roughness: 0.84,
        metalness: 0.05,
      })
    );

    this.hiveDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2e2124,
        roughness: 0.34,
        metalness: 0.28,
      })
    );

    this.mucusCoreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x9333ea,
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.15,
      })
    );

    this.cyanStealthMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.2,
      })
    );

    this.stoneBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x454954,
        roughness: 0.86,
        metalness: 0.08,
      })
    );

    this.wingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9f99d,
        emissive: 0x4d7c0f,
        emissiveIntensity: 0.2,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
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

  private getChitinMaterial(hex: number, roughness = 0.26, metalness = 0.28, emissive = 0x000000, opacity = 1): THREE.MeshStandardMaterial {
    const key = `${hex}_${roughness}_${metalness}_${emissive}_${opacity}`;
    let mat = this.dynamicMatCache.get(key);
    if (!mat) {
      mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness,
          emissive,
          emissiveIntensity: emissive ? 0.55 : 0,
          transparent: opacity < 1,
          opacity,
        })
      );
      this.dynamicMatCache.set(key, mat);
    }
    return mat;
  }

  /**
   * Optional runtime GLB loader hook: lets users load custom `.glb` models from a blob URL
   * or hosted asset path without ever triggering 404 requests on startup.
   */
  public async loadCustomGlb(key: string, url: string, targetHeight = 28): Promise<void> {
    const gltf = await this.gltfLoader.loadAsync(url);
    const scene = gltf.scene;
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const scale = targetHeight / maxDim;
    scene.scale.setScalar(scale);
    scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    const wrapper = new THREE.Group();
    wrapper.add(scene);
    this.customGlbTemplates.set(key, wrapper);
  }

  private addArticulatedLegs(
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    pairOffsetsX: number[],
    legLength: number,
    spreadZ: number,
    thickness: number,
    mat: THREE.Material,
    castShadow: boolean
  ) {
    pairOffsetsX.forEach((ox, idx) => {
      const fan = (idx - (pairOffsetsX.length - 1) * 0.5) * 0.34;
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(this.legGeo, mat);
        leg.scale.set(thickness, legLength, thickness);
        leg.position.set(ox, legLength * 0.42, side * spreadZ);
        leg.rotation.x = side * 0.92;
        leg.rotation.z = fan;
        // Skip shadow casting on thin capsule legs (grounded contact disc handles leg grounding cleanly)
        leg.castShadow = false;
        if (side < 0) leftLegs.add(leg);
        else rightLegs.add(leg);
      }
    });
  }

  /**
   * Creates a composite 9-12 part 3D Ant model grounded at Y = 0 facing +X.
   */
  public createAntRig(
    caste: AntCaste,
    queenType: QueenType = 'standard',
    team: string = 'red',
    isCloaked: boolean = false,
    castShadow: boolean = true
  ): AnimatedAntRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const leftLegs = new THREE.Group();
    const rightLegs = new THREE.Group();
    const mandibles = new THREE.Group();
    bodyPivot.add(leftLegs, rightLegs, mandibles);
    root.add(bodyPivot);

    const isFire = queenType === 'fire' && (caste === 'queen' || caste === 'titan');
    const palette = TEAM_HEX[isFire ? 'fire' : team] ?? TEAM_HEX.red;

    // Caste proportions & silhouettes (scaled for bold StarCraft-II RTS readability)
    const scaleByCaste: Record<AntCaste, number> = {
      worker: 0.9,
      temp_guard: 0.98,
      soldier: 1.2,
      spitter: 1.18,
      titan: 1.85,
      queen: 2.1,
    };
    const s = scaleByCaste[caste] ?? 1.0;
    const opacity = isCloaked ? 0.48 : 1.0;

    // Contact shadow disc grounded at Y = 0.25
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(16 * s);
    shadow.position.y = 0.25;
    root.add(shadow);

    // Selection ring at Y = 0.55
    const selectionRing = new THREE.Mesh(
      this.unitSelGeo,
      caste === 'queen' ? this.selectionGoldMat : this.selectionAllyMat
    );
    selectionRing.scale.setScalar(18 * s);
    selectionRing.position.y = 0.55;
    selectionRing.visible = false;
    root.add(selectionRing);

    // If a custom GLB was loaded by the user for this caste, clone it inside bodyPivot
    const customGlb = this.customGlbTemplates.get(isFire ? `${caste}_fire` : caste);
    if (customGlb) {
      const clone = customGlb.clone(true);
      bodyPivot.add(clone);
      const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
      foodCarryMesh.scale.setScalar(4.2 * s);
      foodCarryMesh.position.set(14 * s, 9 * s, 0);
      foodCarryMesh.visible = false;
      bodyPivot.add(foodCarryMesh);
      return {
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        foodCarryMesh,
        caste,
        queenType,
        teamColorKey: isFire ? 'fire' : team,
        isCloaked,
      };
    }

    // Caste-specific primary chitin finish
    let primaryColor = palette.primary;
    let accentColor = palette.trim;
    let emissiveColor = 0x000000;
    if (caste === 'worker') {
      primaryColor = isCloaked ? 0x0e7490 : 0x9a5b32;
      accentColor = isCloaked ? 0x22d3ee : 0xd99b66;
      emissiveColor = isCloaked ? 0x0891b2 : 0x000000;
    } else if (caste === 'spitter') {
      primaryColor = 0x365314;
      accentColor = 0x84cc16;
    } else if (caste === 'temp_guard') {
      primaryColor = 0x581c87;
      accentColor = 0xc084fc;
    } else if (caste === 'titan' && !isFire) {
      primaryColor = 0x312e81;
      accentColor = 0x818cf8;
    }

    const chitinMat = this.getChitinMaterial(primaryColor, 0.24, 0.34, emissiveColor, opacity);
    const trimMat = this.getChitinMaterial(accentColor, 0.28, 0.52, isFire ? 0xc2410c : 0x000000, opacity);
    const legMat = isCloaked ? this.getChitinMaterial(0x164e63, 0.72, 0.15, 0x0e7490, 0.5) : this.matteLegMat;

    const bodyY = 7.4 * s;

    // 1. Gaster (segmented abdomen - rear along -X)
    const gaster = new THREE.Mesh(this.gasterGeo, caste === 'spitter' ? this.acidGlowMat : chitinMat);
    const gasterScaleX = caste === 'queen' ? 9.5 * s : caste === 'spitter' ? 7.8 * s : 6.6 * s;
    const gasterScaleYZ = caste === 'queen' ? 6.8 * s : caste === 'spitter' ? 6.5 * s : 4.7 * s;
    gaster.scale.set(gasterScaleX, gasterScaleYZ, gasterScaleYZ);
    gaster.position.set(-9.2 * s, bodyY + 1.2 * s, 0);
    gaster.rotation.z = -0.18;
    gaster.castShadow = castShadow;
    gaster.receiveShadow = true;
    bodyPivot.add(gaster);

    // 2. Gaster carapace stripe band (secondary read)
    const band = new THREE.Mesh(this.ringGeo, isFire ? this.fireEmissiveMat : trimMat);
    band.scale.set(gasterScaleYZ * 0.92, gasterScaleYZ * 0.92, gasterScaleYZ * 0.55);
    band.rotation.y = Math.PI * 0.5;
    band.position.set(-9.2 * s, bodyY + 1.3 * s, 0);
    bodyPivot.add(band);

    // 3. Thorax (midsection)
    const thorax = new THREE.Mesh(this.sphereGeo, this.obsidianChitinMat);
    thorax.scale.set(5.4 * s, 4.1 * s, 4.2 * s);
    thorax.position.set(0.2 * s, bodyY, 0);
    thorax.castShadow = castShadow;
    thorax.receiveShadow = true;
    bodyPivot.add(thorax);

    // 4. Dorsal armor shield plate on thorax
    const dorsalPlate = new THREE.Mesh(this.sphereGeo, chitinMat);
    dorsalPlate.scale.set(4.8 * s, 2.3 * s, 4.6 * s);
    dorsalPlate.position.set(0.6 * s, bodyY + 2.5 * s, 0);
    dorsalPlate.castShadow = castShadow;
    bodyPivot.add(dorsalPlate);

    // 5. Head (+X front)
    const head = new THREE.Mesh(this.sphereGeo, chitinMat);
    const headScale = caste === 'soldier' || caste === 'titan' ? 1.24 : 1.0;
    head.scale.set(4.5 * s * headScale, 3.8 * s * headScale, 4.3 * s * headScale);
    head.position.set(7.6 * s, bodyY + 1.0 * s, 0);
    head.castShadow = castShadow;
    head.receiveShadow = true;
    bodyPivot.add(head);

    // 6-7. Compound Eyes (accent detail)
    const eyeMat = isFire || caste === 'soldier' ? this.eyeCrimsonMat : this.eyeAmberMat;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.sphereGeo, eyeMat);
      eye.scale.set(1.25 * s, 1.1 * s, 1.05 * s);
      eye.position.set(9.8 * s, bodyY + 2.1 * s, side * 2.9 * s * headScale);
      bodyPivot.add(eye);
    }

    // 8-9. Mandibles (animated pincers)
    mandibles.position.set(11.0 * s, bodyY + 0.1 * s, 0);
    const jawScale = caste === 'soldier' || caste === 'titan' ? 1.45 : caste === 'queen' ? 1.25 : 0.9;
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.mandibleGeo, isFire ? this.fireEmissiveMat : this.mandibleMat);
      jaw.scale.set(2.8 * s * jawScale, 5.2 * s * jawScale, 2.2 * s);
      jaw.position.set(2.0 * s * jawScale, 0, side * 2.1 * s);
      jaw.rotation.z = -Math.PI * 0.5;
      jaw.rotation.y = side * -0.34;
      jaw.castShadow = false;
      mandibles.add(jaw);
    }

    // 10-11. Antennae
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(this.antennaGeo, legMat);
      ant.scale.set(2.2 * s, 6.2 * s, 2.2 * s);
      ant.position.set(10.8 * s, bodyY + 4.0 * s, side * 2.1 * s);
      ant.rotation.z = -0.68;
      ant.rotation.x = side * 0.42;
      bodyPivot.add(ant);
    }

    // 12. Articulated 6 legs (grouped left/right for stride animation)
    this.addArticulatedLegs(
      leftLegs,
      rightLegs,
      [-3.8 * s, 0.4 * s, 4.4 * s],
      6.4 * s,
      5.8 * s,
      2.3 * s,
      legMat,
      castShadow
    );

    // Caste hero landmarks & crowns
    let crownOrGlow: THREE.Object3D | undefined;
    if (caste === 'queen') {
      const crown = new THREE.Group();
      crown.position.set(6.8 * s, bodyY + 4.9 * s, 0);
      const crownMat = isFire ? this.fireEmissiveMat : this.goldTrimMat;
      for (let i = -1; i <= 1; i++) {
        const spire = new THREE.Mesh(this.spikeGeo, crownMat);
        spire.scale.set(2.2 * s, (i === 0 ? 4.8 : 3.5) * s, 2.2 * s);
        spire.position.set(i === 0 ? 0.5 * s : -0.6 * s, (i === 0 ? 2.2 : 1.5) * s, i * 2.4 * s);
        spire.rotation.x = i * 0.22;
        crown.add(spire);
      }
      bodyPivot.add(crown);
      crownOrGlow = crown;
    } else if (caste === 'titan') {
      // Heavy spiked siege pauldrons & volcanic back spikes for Fire Titan
      const crest = new THREE.Group();
      const spikeMat = isFire ? this.fireEmissiveMat : this.goldTrimMat;
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(this.spikeGeo, spikeMat);
        pauldron.scale.set(3.2 * s, 5.4 * s, 3.2 * s);
        pauldron.position.set(1.0 * s, bodyY + 5.2 * s, side * 4.4 * s);
        pauldron.rotation.x = side * 0.45;
        crest.add(pauldron);
      }
      if (isFire) {
        const magmaCore = new THREE.Mesh(this.crystalGeo, this.fireEmissiveMat);
        magmaCore.scale.set(3.8 * s, 3.4 * s, 3.8 * s);
        magmaCore.position.set(-4.0 * s, bodyY + 5.0 * s, 0);
        crest.add(magmaCore);
      }
      bodyPivot.add(crest);
      crownOrGlow = crest;
    } else if (caste === 'spitter') {
      // Dorsal glowing acid blister
      const sac = new THREE.Mesh(this.sphereGeo, this.acidGlowMat);
      sac.scale.set(4.5 * s, 3.6 * s, 4.2 * s);
      sac.position.set(-7.5 * s, bodyY + 4.4 * s, 0);
      bodyPivot.add(sac);
      crownOrGlow = sac;
    }

    // Carried food nugget between mandibles (shown dynamically)
    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.scale.setScalar(3.8 * s);
    foodCarryMesh.position.set(14.5 * s, bodyY + 0.8 * s, 0);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      crownOrGlow,
      caste,
      queenType,
      teamColorKey: isFire ? 'fire' : team,
      isCloaked,
    };
  }

  /**
   * Creates distinct 6-12 part 3D models for all 7 Enemy Predator species.
   */
  public createEnemyRig(type: EnemyType, castShadow: boolean = true): AnimatedEnemyRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const leftLegs = new THREE.Group();
    const rightLegs = new THREE.Group();
    bodyPivot.add(leftLegs, rightLegs);
    root.add(bodyPivot);

    const scaleMap: Record<EnemyType, number> = {
      termite: 0.92,
      spider: 1.15,
      centipede: 1.18,
      spitter_bug: 1.12,
      beetle_boss: 2.05,
      mantis_boss: 1.95,
      termite_queen: 2.35,
    };
    const s = scaleMap[type] ?? 1.0;

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(17 * s);
    shadow.position.y = 0.24;
    root.add(shadow);

    const customGlb = this.customGlbTemplates.get(`enemy_${type}`);
    if (customGlb) {
      bodyPivot.add(customGlb.clone(true));
      return { root, bodyPivot, leftLegs, rightLegs, type };
    }

    const bodyY = 7.2 * s;
    let wingsOrAccent: THREE.Object3D | undefined;

    if (type === 'spider') {
      const bodyMat = this.getChitinMaterial(0x1f1924, 0.22, 0.3);
      const stripeMat = this.getChitinMaterial(0xbe123c, 0.35, 0.2, 0x881337);
      const abdomen = new THREE.Mesh(this.sphereGeo, bodyMat);
      abdomen.scale.set(7.4 * s, 6.4 * s, 6.8 * s);
      abdomen.position.set(-6.8 * s, bodyY + 2.4 * s, 0);
      abdomen.castShadow = castShadow;
      bodyPivot.add(abdomen);

      const hourglass = new THREE.Mesh(this.crystalGeo, stripeMat);
      hourglass.scale.set(3.2 * s, 1.4 * s, 2.6 * s);
      hourglass.position.set(-6.8 * s, bodyY + 8.1 * s, 0);
      bodyPivot.add(hourglass);

      const cephalo = new THREE.Mesh(this.sphereGeo, bodyMat);
      cephalo.scale.set(5.4 * s, 4.0 * s, 5.2 * s);
      cephalo.position.set(3.2 * s, bodyY + 0.8 * s, 0);
      cephalo.castShadow = castShadow;
      bodyPivot.add(cephalo);

      // 4 glowing red spider eyes
      for (const zOff of [-2.4, -0.85, 0.85, 2.4]) {
        const eye = new THREE.Mesh(this.sphereGeo, this.eyeCrimsonMat);
        eye.scale.setScalar(1.05 * s);
        eye.position.set(7.8 * s, bodyY + 1.8 * s, zOff * s);
        bodyPivot.add(eye);
      }

      // 8 splayed spider legs
      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-4.2 * s, -0.6 * s, 2.8 * s, 6.0 * s],
        9.4 * s,
        8.2 * s,
        1.9 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'centipede') {
      const segMat = this.getChitinMaterial(0x9f1239, 0.24, 0.35);
      const plateMat = this.getChitinMaterial(0xd97706, 0.3, 0.45);
      const segX = [-12.5, -7.2, -1.8, 3.6, 8.8];
      segX.forEach((ox, idx) => {
        const seg = new THREE.Mesh(this.sphereGeo, idx % 2 === 0 ? segMat : plateMat);
        const taper = idx === 0 || idx === segX.length - 1 ? 0.82 : 1.0;
        seg.scale.set(4.1 * s * taper, 3.2 * s * taper, 4.4 * s * taper);
        seg.position.set(ox * s, bodyY * 0.78, 0);
        seg.castShadow = castShadow;
        bodyPivot.add(seg);
      });
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(this.mandibleGeo, this.mandibleMat);
        fang.scale.set(2.4 * s, 5.6 * s, 2.0 * s);
        fang.position.set(13.2 * s, bodyY * 0.75, side * 2.4 * s);
        fang.rotation.z = -Math.PI * 0.5;
        fang.rotation.y = side * -0.45;
        bodyPivot.add(fang);
      }
      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        segX.map((x) => x * s),
        5.5 * s,
        5.8 * s,
        1.7 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'beetle_boss') {
      const armorMat = this.getChitinMaterial(0x1e3a8a, 0.18, 0.65);
      const hornMat = this.getChitinMaterial(0xb45309, 0.28, 0.58);
      const elytra = new THREE.Mesh(this.sphereGeo, armorMat);
      elytra.scale.set(11.5 * s, 7.6 * s, 8.8 * s);
      elytra.position.set(-2.5 * s, bodyY + 3.2 * s, 0);
      elytra.castShadow = castShadow;
      bodyPivot.add(elytra);

      const pronotum = new THREE.Mesh(this.sphereGeo, this.obsidianChitinMat);
      pronotum.scale.set(6.4 * s, 5.6 * s, 7.0 * s);
      pronotum.position.set(6.8 * s, bodyY + 1.8 * s, 0);
      pronotum.castShadow = castShadow;
      bodyPivot.add(pronotum);

      // Towering Rhinoceros Beetle Horn
      const horn = new THREE.Mesh(this.spikeGeo, hornMat);
      horn.scale.set(4.5 * s, 11.5 * s, 4.5 * s);
      horn.position.set(14.5 * s, bodyY + 5.8 * s, 0);
      horn.rotation.z = -0.82;
      horn.castShadow = castShadow;
      bodyPivot.add(horn);

      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(this.sphereGeo, this.eyeCrimsonMat);
        eye.scale.setScalar(1.6 * s);
        eye.position.set(11.0 * s, bodyY + 2.8 * s, side * 4.4 * s);
        bodyPivot.add(eye);
      }

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-6.0 * s, 0.5 * s, 6.2 * s],
        7.8 * s,
        8.6 * s,
        3.2 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'mantis_boss') {
      const greenMat = this.getChitinMaterial(0x15803d, 0.24, 0.32);
      const bladeMat = this.getChitinMaterial(0xfacc15, 0.22, 0.58);
      const abdomen = new THREE.Mesh(this.gasterGeo, greenMat);
      abdomen.scale.set(9.2 * s, 4.6 * s, 5.2 * s);
      abdomen.position.set(-7.5 * s, bodyY + 2.0 * s, 0);
      abdomen.castShadow = castShadow;
      bodyPivot.add(abdomen);

      const thorax = new THREE.Mesh(this.cylGeo, greenMat);
      thorax.scale.set(3.2 * s, 11.0 * s, 3.2 * s);
      thorax.position.set(3.4 * s, bodyY + 4.8 * s, 0);
      thorax.rotation.z = -0.68;
      thorax.castShadow = castShadow;
      bodyPivot.add(thorax);

      const head = new THREE.Mesh(this.crystalGeo, greenMat);
      head.scale.set(3.6 * s, 3.0 * s, 4.6 * s);
      head.position.set(8.6 * s, bodyY + 9.2 * s, 0);
      bodyPivot.add(head);

      // Twin Scythe Raptorial Blades
      for (const side of [-1, 1]) {
        const scythe = new THREE.Mesh(this.spikeGeo, bladeMat);
        scythe.scale.set(2.8 * s, 11.2 * s, 1.8 * s);
        scythe.position.set(11.6 * s, bodyY + 4.5 * s, side * 5.2 * s);
        scythe.rotation.z = -1.2;
        scythe.castShadow = castShadow;
        bodyPivot.add(scythe);
      }

      // Translucent Mantis Wings (animated flutter)
      const wings = new THREE.Group();
      wings.position.set(-1.0 * s, bodyY + 5.8 * s, 0);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(this.boxGeo, this.wingMat);
        wing.scale.set(13.5 * s, 0.4 * s, 5.4 * s);
        wing.position.set(-5.0 * s, 0, side * 4.0 * s);
        wing.rotation.y = side * 0.25;
        wings.add(wing);
      }
      bodyPivot.add(wings);
      wingsOrAccent = wings;

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-6.5 * s, -1.0 * s, 4.2 * s],
        8.6 * s,
        7.5 * s,
        2.4 * s,
        greenMat,
        castShadow
      );
    } else {
      // Termite, Spitter Bug, Termite Queen (ivory/amber or toxic green silhouettes)
      const isSpitterBug = type === 'spitter_bug';
      const isQueen = type === 'termite_queen';
      const mainHex = isSpitterBug ? 0x1e3a2f : isQueen ? 0xd6b78c : 0xc9a87c;
      const headHex = isSpitterBug ? 0x14532d : 0x7c2d12;
      const mainMat = this.getChitinMaterial(mainHex, 0.34, 0.16);
      const headMat = this.getChitinMaterial(headHex, 0.24, 0.32);

      const abd = new THREE.Mesh(this.gasterGeo, isSpitterBug ? this.acidGlowMat : mainMat);
      abd.scale.set((isQueen ? 11.8 : 7.4) * s, (isQueen ? 7.8 : 5.4) * s, (isQueen ? 7.8 : 5.4) * s);
      abd.position.set(-8.0 * s, bodyY + 1.4 * s, 0);
      abd.castShadow = castShadow;
      bodyPivot.add(abd);

      const thorax = new THREE.Mesh(this.sphereGeo, mainMat);
      thorax.scale.set(4.8 * s, 3.8 * s, 4.2 * s);
      thorax.position.set(1.2 * s, bodyY, 0);
      thorax.castShadow = castShadow;
      bodyPivot.add(thorax);

      const head = new THREE.Mesh(this.sphereGeo, headMat);
      head.scale.set(5.2 * s, 4.2 * s, 4.8 * s);
      head.position.set(7.6 * s, bodyY + 0.8 * s, 0);
      head.castShadow = castShadow;
      bodyPivot.add(head);

      for (const side of [-1, 1]) {
        const jaw = new THREE.Mesh(this.mandibleGeo, this.obsidianChitinMat);
        jaw.scale.set(2.4 * s, 4.8 * s, 2.0 * s);
        jaw.position.set(12.2 * s, bodyY + 0.3 * s, side * 2.1 * s);
        jaw.rotation.z = -Math.PI * 0.5;
        jaw.rotation.y = side * -0.3;
        bodyPivot.add(jaw);

        const eye = new THREE.Mesh(this.sphereGeo, isSpitterBug ? this.acidGlowMat : this.eyeCrimsonMat);
        eye.scale.setScalar(1.25 * s);
        eye.position.set(10.0 * s, bodyY + 2.2 * s, side * 3.0 * s);
        bodyPivot.add(eye);
      }

      if (isQueen) {
        const crown = new THREE.Mesh(this.ringGeo, this.goldTrimMat);
        crown.scale.setScalar(4.4 * s);
        crown.rotation.x = Math.PI * 0.5;
        crown.position.set(7.5 * s, bodyY + 5.2 * s, 0);
        bodyPivot.add(crown);
        wingsOrAccent = crown;
      }

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-4.2 * s, 0.8 * s, 4.8 * s],
        6.2 * s,
        5.8 * s,
        2.2 * s,
        this.matteLegMat,
        castShadow
      );
    }

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      wingsOrAccent,
      type,
    };
  }

  /**
   * Creates monumental 5-11 part 3D Colony Buildings grounded flush at Y = 0.
   */
  public createBuildingRig(
    type: BuildingType,
    tileWidth: number,
    tileHeight: number,
    team: string = 'red',
    queenType: QueenType = 'standard',
    castShadow: boolean = true
  ): AnimatedBuildingRig {
    const root = new THREE.Group();
    const palette = TEAM_HEX[queenType === 'fire' ? 'fire' : team] ?? TEAM_HEX.red;
    const teamMat = this.getChitinMaterial(palette.primary, 0.28, 0.38);
    const accentMat = this.getChitinMaterial(palette.trim, 0.24, 0.55, palette.glow);

    const footprintRadius = Math.max(tileWidth, tileHeight) * 26;

    // Grounded contact shadow disc
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.set(tileWidth * 32, tileHeight * 32, 1);
    shadow.position.y = 0.3;
    root.add(shadow);

    // Selection ring
    const selectionRing = new THREE.Mesh(this.bldgSelGeo, this.selectionGoldMat);
    selectionRing.scale.set(tileWidth * 30, tileHeight * 30, 1);
    selectionRing.position.y = 0.7;
    selectionRing.visible = false;
    root.add(selectionRing);

    const customGlb = this.customGlbTemplates.get(`building_${type}`);
    if (customGlb) {
      root.add(customGlb.clone(true));
      return { root, selectionRing, type, teamColorKey: team };
    }

    let turretHead: THREE.Group | undefined;
    let pulseCore: THREE.Object3D | undefined;
    let stealthRing: THREE.Object3D | undefined;
    let siphonSpire: THREE.Object3D | undefined;
    let slowAuraRing: THREE.Mesh | undefined;

    if (type === 'harvester') {
      // Sculpted organic mud-chitin mound + arched entry + upgrade sockets
      const mound = new THREE.Mesh(this.domeMoundGeo, this.hiveClayMat);
      mound.scale.set(24, 24, 24);
      mound.castShadow = castShadow;
      mound.receiveShadow = true;
      root.add(mound);

      const cap = new THREE.Mesh(this.ringGeo, teamMat);
      cap.scale.set(13, 13, 10);
      cap.rotation.x = Math.PI * 0.5;
      cap.position.y = 18;
      root.add(cap);

      const vent = new THREE.Mesh(this.cylGeo, this.hiveDarkMat);
      vent.scale.set(9.5, 11, 9.5);
      vent.position.y = 21;
      root.add(vent);

      // Arched entrance portal
      const arch = new THREE.Mesh(this.ringGeo, this.hiveDarkMat);
      arch.scale.set(8.5, 8.5, 6);
      arch.position.set(0, 6.5, 20.5);
      root.add(arch);

      const orb = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
      orb.scale.setScalar(5.5);
      orb.position.y = 29;
      root.add(orb);
      pulseCore = orb;

      // Stealth specialization attachment (cyan crystal burrow ring)
      const sRing = new THREE.Mesh(this.ringGeo, this.cyanStealthMat);
      sRing.scale.set(24, 24, 5);
      sRing.rotation.x = Math.PI * 0.5;
      sRing.position.y = 4.5;
      sRing.visible = false;
      root.add(sRing);
      stealthRing = sRing;

      // Passive siphon specialization attachment (tall violet siphon spire)
      const spireGroup = new THREE.Group();
      const spire = new THREE.Mesh(this.spikeGeo, this.mucusCoreMat);
      spire.scale.set(11, 24, 11);
      spire.position.y = 32;
      spireGroup.add(spire);
      spireGroup.visible = false;
      root.add(spireGroup);
      siphonSpire = spireGroup;
    } else if (type === 'mucus_spreader') {
      // Ribbed bioluminescent bio-spire
      const base = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      base.scale.set(22, 16, 22);
      base.castShadow = castShadow;
      base.receiveShadow = true;
      root.add(base);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const rib = new THREE.Mesh(this.spikeGeo, teamMat);
        rib.scale.set(6, 20, 6);
        rib.position.set(Math.cos(a) * 14, 12, Math.sin(a) * 14);
        rib.rotation.z = -Math.cos(a) * 0.35;
        rib.rotation.x = Math.sin(a) * 0.35;
        rib.castShadow = castShadow;
        root.add(rib);
      }

      const bulb = new THREE.Mesh(this.sphereGeo, this.mucusCoreMat);
      bulb.scale.set(11, 14, 11);
      bulb.position.y = 26;
      bulb.castShadow = castShadow;
      root.add(bulb);
      pulseCore = bulb;
    } else if (type === 'storage_depot') {
      // Vaulted amber honey granary dome with 4 nectar silos
      const base = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      base.scale.set(25, 19, 25);
      base.castShadow = castShadow;
      base.receiveShadow = true;
      root.add(base);

      const collar = new THREE.Mesh(this.ringGeo, teamMat);
      collar.scale.set(21, 21, 9);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.y = 10;
      root.add(collar);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const silo = new THREE.Mesh(this.cylGeo, this.foodNuggetMat);
        silo.scale.set(6.5, 15, 6.5);
        silo.position.set(Math.cos(a) * 14, 11, Math.sin(a) * 14);
        silo.castShadow = castShadow;
        root.add(silo);
      }

      const vaultOrb = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
      vaultOrb.scale.setScalar(8.5);
      vaultOrb.position.y = 27;
      root.add(vaultOrb);
      pulseCore = vaultOrb;
    } else if (type === 'support_bastion') {
      // Crystalline cyan shield bastion spire with levitating protective halo
      const base = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      base.scale.set(23, 18, 23);
      base.castShadow = castShadow;
      base.receiveShadow = true;
      root.add(base);

      const corePillar = new THREE.Mesh(this.cylGeo, teamMat);
      corePillar.scale.set(9, 20, 9);
      corePillar.position.y = 14;
      corePillar.castShadow = castShadow;
      root.add(corePillar);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const pylon = new THREE.Mesh(this.spikeGeo, this.cyanStealthMat);
        pylon.scale.set(5, 17, 5);
        pylon.position.set(Math.cos(a) * 15, 13, Math.sin(a) * 15);
        pylon.castShadow = castShadow;
        root.add(pylon);
      }

      const halo = new THREE.Mesh(this.ringGeo, this.cyanStealthMat);
      halo.scale.set(20, 20, 4.5);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 24;
      root.add(halo);

      const crystal = new THREE.Mesh(this.crystalGeo, this.cyanStealthMat);
      crystal.scale.setScalar(8);
      crystal.position.y = 32;
      root.add(crystal);
      pulseCore = crystal;
    } else if (type === 'defense_nest') {
      // Fortified carapace bunker dome with guard tunnels & spikes
      const bunker = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      bunker.scale.set(25, 25, 25);
      bunker.castShadow = castShadow;
      bunker.receiveShadow = true;
      root.add(bunker);

      const collar = new THREE.Mesh(this.ringGeo, teamMat);
      collar.scale.set(20, 20, 12);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.y = 12;
      root.add(collar);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const horn = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
        horn.scale.set(5, 13, 5);
        horn.position.set(Math.cos(a) * 18, 17, Math.sin(a) * 18);
        horn.rotation.z = -Math.cos(a) * 0.65;
        horn.rotation.x = Math.sin(a) * 0.65;
        horn.castShadow = castShadow;
        root.add(horn);
      }

      const crest = new THREE.Mesh(this.crystalGeo, this.mucusCoreMat);
      crest.scale.setScalar(7.5);
      crest.position.y = 30;
      root.add(crest);
      pulseCore = crest;

      // Optional slow aura ring
      const auraMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        })
      );
      const aura = new THREE.Mesh(this.unitSelGeo, auraMat);
      aura.scale.setScalar(130);
      aura.position.y = 0.65;
      aura.visible = false;
      root.add(aura);
      slowAuraRing = aura;
    } else if (type === 'turret') {
      // Armored stone-chitin pedestal + independently rotating 3D spine launcher
      const base = new THREE.Mesh(this.cylGeo, this.stoneBaseMat);
      base.scale.set(22, 16, 22);
      base.position.y = 8;
      base.castShadow = castShadow;
      base.receiveShadow = true;
      root.add(base);

      const trimRing = new THREE.Mesh(this.ringGeo, teamMat);
      trimRing.scale.set(17, 17, 8);
      trimRing.rotation.x = Math.PI * 0.5;
      trimRing.position.y = 16;
      root.add(trimRing);

      turretHead = new THREE.Group();
      turretHead.position.y = 22;

      const headCore = new THREE.Mesh(this.sphereGeo, this.obsidianChitinMat);
      headCore.scale.set(11, 8.5, 10);
      headCore.castShadow = castShadow;
      turretHead.add(headCore);

      // Twin bio-spine barrels pointing +X
      for (const side of [-1, 1]) {
        const barrel = new THREE.Mesh(this.cylGeo, this.mandibleMat);
        barrel.scale.set(2.4, 15, 2.4);
        barrel.rotation.z = -Math.PI * 0.5;
        barrel.position.set(11, 0.5, side * 4.2);
        barrel.castShadow = castShadow;
        turretHead.add(barrel);
      }

      const optic = new THREE.Mesh(this.sphereGeo, this.cyanStealthMat);
      optic.scale.setScalar(4.2);
      optic.position.set(6, 5.5, 0);
      turretHead.add(optic);

      root.add(turretHead);
      pulseCore = optic;
    } else if (type === 'soldier_chamber') {
      // Jagged crimson-obsidian war barracks with arched chitin ribs
      const hull = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      hull.scale.set(26, 26, 26);
      hull.castShadow = castShadow;
      hull.receiveShadow = true;
      root.add(hull);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const blade = new THREE.Mesh(this.spikeGeo, teamMat);
        blade.scale.set(8.5, 26, 5.5);
        blade.position.set(Math.cos(a) * 16, 20, Math.sin(a) * 16);
        blade.rotation.z = -Math.cos(a) * 0.25;
        blade.rotation.x = Math.sin(a) * 0.25;
        blade.castShadow = castShadow;
        root.add(blade);
      }

      const crown = new THREE.Mesh(this.crystalGeo, accentMat);
      crown.scale.set(7, 10, 7);
      crown.position.y = 33;
      root.add(crown);
      pulseCore = crown;
    } else if (type === 'spitter_den') {
      // 2x1 elongated Twin Bubbling Acid Vats
      const base = new THREE.Mesh(this.boxGeo, this.hiveDarkMat);
      base.scale.set(104, 12, 48);
      base.position.y = 6;
      base.castShadow = castShadow;
      base.receiveShadow = true;
      root.add(base);

      for (const side of [-1, 1]) {
        const vat = new THREE.Mesh(this.domeMoundGeo, this.hiveClayMat);
        vat.scale.set(22, 22, 22);
        vat.position.set(side * 25, 4, 0);
        vat.castShadow = castShadow;
        root.add(vat);

        const acidPool = new THREE.Mesh(this.sphereGeo, this.acidGlowMat);
        acidPool.scale.set(13, 8, 13);
        acidPool.position.set(side * 25, 24, 0);
        root.add(acidPool);
      }

      const bridge = new THREE.Mesh(this.cylGeo, teamMat);
      bridge.scale.set(6, 48, 6);
      bridge.rotation.z = Math.PI * 0.5;
      bridge.position.y = 18;
      root.add(bridge);

      const centralSpire = new THREE.Mesh(this.crystalGeo, this.acidGlowMat);
      centralSpire.scale.set(8, 13, 8);
      centralSpire.position.y = 30;
      root.add(centralSpire);
      pulseCore = centralSpire;
    } else {
      // titan_chamber (2x2 Monumental Royal Chrysalis Cathedral)
      const isFire = queenType === 'fire';
      const coreMat = isFire
        ? this.fireEmissiveMat
        : this.getChitinMaterial(0x6366f1, 0.18, 0.45, 0x4f46e5);

      const foundation = new THREE.Mesh(this.cylGeo, this.stoneBaseMat);
      foundation.scale.set(52, 14, 52);
      foundation.position.y = 7;
      foundation.castShadow = castShadow;
      foundation.receiveShadow = true;
      root.add(foundation);

      const innerDome = new THREE.Mesh(this.domeMoundGeo, this.hiveDarkMat);
      innerDome.scale.set(42, 34, 42);
      innerDome.position.y = 8;
      innerDome.castShadow = castShadow;
      root.add(innerDome);

      // 4 Towering Buttress Pylons framing the central chrysalis egg
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const pylon = new THREE.Mesh(this.spikeGeo, teamMat);
        pylon.scale.set(14, 48, 12);
        pylon.position.set(Math.cos(a) * 34, 28, Math.sin(a) * 34);
        pylon.rotation.z = Math.cos(a) * 0.26;
        pylon.rotation.x = -Math.sin(a) * 0.26;
        pylon.castShadow = castShadow;
        root.add(pylon);
      }

      const ring = new THREE.Mesh(this.ringGeo, this.goldTrimMat);
      ring.scale.set(28, 28, 10);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 32;
      root.add(ring);

      const chrysalis = new THREE.Mesh(this.crystalGeo, coreMat);
      chrysalis.scale.set(16, 22, 16);
      chrysalis.position.y = 44;
      chrysalis.castShadow = castShadow;
      root.add(chrysalis);
      pulseCore = chrysalis;
    }

    // Subtle grounding pedestal check
    void footprintRadius;

    return {
      root,
      turretHead,
      pulseCore,
      stealthRing,
      siphonSpire,
      slowAuraRing,
      selectionRing,
      type,
      teamColorKey: team,
    };
  }

  /**
   * Creates a 5-7 part 3D Food Nutrient Crystal / Bio-Pod Cluster grounded at Y = 0.
   */
  public createResourceRig(style: 'sugar' | 'aphid' | 'seed' = 'sugar', castShadow: boolean = true): ResourceClusterRig {
    const root = new THREE.Group();
    const crystalGroup = new THREE.Group();
    root.add(crystalGroup);

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(30);
    shadow.position.y = 0.22;
    root.add(shadow);

    // Rock outcrop base
    const base = new THREE.Mesh(this.domeMoundGeo, this.stoneBaseMat);
    base.scale.set(22, 8.5, 22);
    base.receiveShadow = true;
    root.add(base);

    const mat =
      style === 'aphid'
        ? this.acidGlowMat
        : style === 'seed'
          ? this.goldTrimMat
          : this.foodNuggetMat;

    // 5 angled faceted nutrient crystals / pods (bold silhouette for clear resource spotting)
    const offsets = [
      { x: 0, z: 0, sx: 10.5, sy: 27, sz: 10.5, rx: 0.08, rz: -0.05 },
      { x: 11, z: 6, sx: 7.8, sy: 19, sz: 7.8, rx: 0.25, rz: -0.35 },
      { x: -11, z: 5, sx: 8.2, sy: 21, sz: 8.2, rx: 0.22, rz: 0.38 },
      { x: 4, z: -11, sx: 7.2, sy: 17, sz: 7.2, rx: -0.35, rz: -0.15 },
      { x: -7, z: -9, sx: 6.8, sy: 15.5, sz: 6.8, rx: -0.3, rz: 0.32 },
    ];

    offsets.forEach((o) => {
      const mesh = new THREE.Mesh(style === 'aphid' ? this.sphereGeo : this.crystalGeo, mat);
      mesh.scale.set(o.sx, o.sy * 0.58, o.sz);
      mesh.position.set(o.x, o.sy * 0.46 + 3.5, o.z);
      mesh.rotation.set(o.rx, o.x * 0.3, o.rz);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      crystalGroup.add(mesh);
    });

    return { root, crystalGroup, style };
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries.length = 0;
    this.materials.length = 0;
    this.dynamicMatCache.clear();
    this.customGlbTemplates.clear();
  }
}
