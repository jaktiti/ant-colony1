/**
 * Pure Procedural Kinematics for the 3D Support Bastion ("Bâtiment de Soutien")
 * and its Viscous Armored Bio-Links ("Liens de Connexion Visqueux").
 *
 * Drives:
 *  - Progressive 4.5-second 5-stage bio-construction animation (`isConstructing`, `constructionProgress`):
 *    1. Stage 1 (0.00 -> 0.28): Octagonal carved clay-stone base plinth & clerestory pillar drum emerge
 *    2. Stage 2 (0.18 -> 0.50): 8 radial armored spiked bio-conduit nozzles & ribbed amber feeder tubes lock in
 *    3. Stage 3 (0.40 -> 0.74): Segmented dark riveted carapace dome & twin spike rings assemble
 *    4. Stage 4 (0.66 -> 0.94): 4 curved obsidian-bronze apex claws unfurl around the summit cradle
 *    5. Stage 5 (0.76 -> 1.00): Faceted golden-amber ovoid crystal materializes & ignites
 *  - Active vs Dry/Empty ("Terne") state based on `hasFuel` (`internalFood > 0`):
 *    - Active: warm golden-amber breathing crystal, luminous vertical clerestory grilles, vibrant resin flow
 *    - Dry/Empty: crystal, grilles & oozing resin turn dull/desaturated matte slate-amber, signaling zero support
 *  - Damage-Absorption ("Soutien") animation (`absorbElapsed` in [0, SUPPORT_ABSORB_DURATION]):
 *    - Apex crystal surges upward & flares brilliantly, dome expands gently, golden protective shockwave blooms
 *  - Upgrading animation (`isUpgrading`):
 *    - Orbiting dual golden forge calibration rings climb & spin around the dome, crystal levitates & rotates faster
 *  - Viscous Armored Bio-Link kinematics (`evaluateBioLinkPose`):
 *    - Active: glowing amber resin breathes & 3 peristaltic energy orbs stream continuously Bastion -> Target
 *    - Absorb Surge: bright high-speed energy pulse races down the active conduit to the protected building
 *    - Dry/Inactive ("Terne"): resin turns dull matte grey-brown (desaturation = 1), flow freezes & orbs vanish
 *
 * Zero-allocation design: mutates caller-provided pose objects in place.
 */

export const SUPPORT_CONSTRUCTION_DURATION = 4.5;
export const SUPPORT_ABSORB_DURATION = 0.78;

export interface SupportBastionAnimInput {
  elapsedTime: number;
  seedOffset: number;
  hasFuel: boolean;
  isUpgrading: boolean;
  absorbElapsed: number; // < 0 when no recent damage absorption
  isConstructing?: boolean;
  constructionProgress?: number; // [0..1]
}

export interface SupportBastionAnimPose {
  // 5-stage progressive construction channels
  baseDrumScaleXZ: number;
  baseDrumScaleY: number;
  nozzlesScale: number;
  nozzlesOffsetY: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  clawsScale: number;
  crystalScale: number;
  constructRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  groundRingOpacity: number;

  // Active vs Dry ("Terne") & organic idle channels
  activeFactor: number; // 1 = powered/supporting, 0 = empty/dull ("terne")
  crystalOffsetY: number;
  crystalSpinY: number;
  crystalPulseScale: number;
  crystalGlowIntensity: number;
  grilleGlowIntensity: number;
  resinGlowIntensity: number;
  domeBreathScale: number;

  // Damage-absorption ("Soutien") shockwave channels
  absorbIntensity: number; // [0..1]
  absorbWaveScale: number;
  absorbWaveOpacity: number;

  // Upgrading animation channels
  upgradeRingOpacity: number;
  upgradeRingY: number;
  upgradeRingSpin: number;
  upgradeCrystalSpinBoost: number;
}

export interface BioLinkAnimInput {
  elapsedTime: number;
  seedOffset: number;
  isActive: boolean;      // true only when Support Bastion is built & internalFood > 0
  absorbElapsed: number;  // < 0 when no recent damage absorption on this link
}

export interface BioLinkAnimPose {
  activeFactor: number;      // 1 = active golden amber, 0 = dull/terne grey-brown
  resinGlowIntensity: number;
  resinPulseScaleY: number;
  flowPhase: number;         // [0..1) continuous traveling wave when active, frozen at 0 when inactive
  pulseBeadOpacity: number;  // > 0 only when active
  surgeProgress: number;     // [0..1] traveling shield surge along conduit during damage absorb
  surgeOpacity: number;      // > 0 during active damage absorption
}

export function createSupportBastionAnimPose(): SupportBastionAnimPose {
  return {
    baseDrumScaleXZ: 1,
    baseDrumScaleY: 1,
    nozzlesScale: 1,
    nozzlesOffsetY: 0,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    clawsScale: 1,
    crystalScale: 1,
    constructRingOpacity: 0,
    constructRingY: 0,
    constructRingScale: 1,
    groundRingOpacity: 0,
    activeFactor: 1,
    crystalOffsetY: 0,
    crystalSpinY: 0,
    crystalPulseScale: 1,
    crystalGlowIntensity: 1.3,
    grilleGlowIntensity: 1.1,
    resinGlowIntensity: 0.75,
    domeBreathScale: 1,
    absorbIntensity: 0,
    absorbWaveScale: 1,
    absorbWaveOpacity: 0,
    upgradeRingOpacity: 0,
    upgradeRingY: 12,
    upgradeRingSpin: 0,
    upgradeCrystalSpinBoost: 0,
  };
}

export function createBioLinkAnimPose(): BioLinkAnimPose {
  return {
    activeFactor: 1,
    resinGlowIntensity: 0.7,
    resinPulseScaleY: 1,
    flowPhase: 0,
    pulseBeadOpacity: 0,
    surgeProgress: 0,
    surgeOpacity: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smootherstep(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function stageProgress(p: number, start: number, end: number): number {
  return smootherstep((p - start) / Math.max(0.001, end - start));
}

function easeOutBack(u: number): number {
  const t = clamp(u, 0, 1);
  const c1 = 1.2;
  const c3 = c1 + 1;
  const k = t - 1;
  return 1 + c3 * k * k * k + c1 * k * k;
}

/**
 * Evaluates full Support Bastion construction, active/dry fuel state, damage-absorption shield wave,
 * and upgrading animation channels.
 */
export function evaluateSupportBastionPose(
  input: SupportBastionAnimInput,
  out: SupportBastionAnimPose
): SupportBastionAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const cp = input.isConstructing ? clamp(input.constructionProgress ?? 0, 0, 1) : 1;

  // ---------------------------------------------------------------------------
  // A. PROGRESSIVE 5-STAGE CONSTRUCTION PHASE
  // ---------------------------------------------------------------------------
  if (input.isConstructing && cp < 1) {
    const s1 = stageProgress(cp, 0.0, 0.28);
    const s2 = stageProgress(cp, 0.18, 0.50);
    const s3 = stageProgress(cp, 0.40, 0.74);
    const s4 = stageProgress(cp, 0.66, 0.94);
    const s5 = stageProgress(cp, 0.76, 1.0);

    out.baseDrumScaleXZ = 0.4 + 0.6 * easeOutBack(s1);
    out.baseDrumScaleY = 0.03 + 0.97 * s1;

    out.nozzlesScale = s2 > 0.002 ? easeOutBack(s2) : 0;
    out.nozzlesOffsetY = (1 - s2) * -4.8;

    out.domeScaleXZ = s3 > 0.002 ? 0.66 + 0.34 * s3 : 0;
    out.domeScaleY = s3 > 0.002 ? 0.04 + 0.96 * easeOutBack(s3) : 0;
    out.domeOffsetY = (1 - s3) * -6.5;

    out.clawsScale = s4 > 0.002 ? easeOutBack(s4) : 0;
    out.crystalScale = s5 > 0.002 ? easeOutBack(s5) : 0;

    out.constructRingY = 2.0 + cp * 36.0;
    out.constructRingScale = 1.12 - cp * 0.38;
    out.constructRingOpacity = clamp(Math.sin(cp * Math.PI) * 0.88 + 0.12 * (1 - cp), 0, 1);
    out.groundRingOpacity = clamp((1 - cp * 0.58) * (0.55 + 0.22 * Math.sin(t * 7.0 + seed)), 0, 1);

    out.activeFactor = s5 * 0.85;
    out.crystalOffsetY = (1 - s5) * -5.0;
    out.crystalSpinY = t * 1.4 + seed;
    out.crystalPulseScale = 0.85 + 0.2 * s5;
    out.crystalGlowIntensity = s5 * 1.35;
    out.grilleGlowIntensity = s1 * 0.85;
    out.resinGlowIntensity = s2 * 0.6;
    out.domeBreathScale = 1;

    out.absorbIntensity = 0;
    out.absorbWaveScale = 1;
    out.absorbWaveOpacity = 0;
    out.upgradeRingOpacity = 0;
    out.upgradeRingY = 12;
    out.upgradeRingSpin = 0;
    out.upgradeCrystalSpinBoost = 0;
    return out;
  }

  // Completed bastion: all construction tiers locked at full scale
  out.baseDrumScaleXZ = 1;
  out.baseDrumScaleY = 1;
  out.nozzlesScale = 1;
  out.nozzlesOffsetY = 0;
  out.domeScaleXZ = 1;
  out.domeScaleY = 1;
  out.domeOffsetY = 0;
  out.clawsScale = 1;
  out.crystalScale = 1;
  out.constructRingOpacity = 0;
  out.constructRingY = 0;
  out.constructRingScale = 1;
  out.groundRingOpacity = 0;

  // ---------------------------------------------------------------------------
  // B. ACTIVE vs DRY ("TERNE"), DAMAGE-ABSORB ("SOUTIEN") & UPGRADING
  // ---------------------------------------------------------------------------
  const active = input.hasFuel ? 1 : 0;
  out.activeFactor = active;

  const breath = Math.sin(t * 2.4 + seed);
  const slowPulse = Math.sin(t * 1.45 + seed * 1.7);

  // Damage-absorption ("Soutien") impulse
  const isAbsorbing =
    input.absorbElapsed >= 0 && input.absorbElapsed < SUPPORT_ABSORB_DURATION;
  let absorbIntensity = 0;
  let absorbWaveScale = 1;
  let absorbWaveOpacity = 0;

  if (isAbsorbing) {
    const p = clamp(input.absorbElapsed / SUPPORT_ABSORB_DURATION, 0, 1);
    const rise = p < 0.16 ? Math.sin((p / 0.16) * Math.PI * 0.5) : Math.pow(1 - (p - 0.16) / 0.84, 1.55);
    absorbIntensity = clamp(rise, 0, 1);
    absorbWaveScale = 0.85 + smootherstep(p) * 1.45;
    absorbWaveOpacity = clamp(Math.sin(p * Math.PI) * 0.88 * (1 - p * 0.35), 0, 1);
  }

  out.absorbIntensity = absorbIntensity;
  out.absorbWaveScale = absorbWaveScale;
  out.absorbWaveOpacity = absorbWaveOpacity;

  // Upgrading calibration rings & forge cadence
  let upgradeRingOpacity = 0;
  let upgradeRingY = 10;
  let upgradeRingSpin = 0;
  let upgradeCrystalSpinBoost = 0;
  let upgradePulse = 0;

  if (input.isUpgrading) {
    const cycle = ((t * 0.72 + seed * 0.13) % 1 + 1) % 1;
    upgradeRingY = 5.5 + cycle * 26.5;
    upgradeRingOpacity = clamp(0.35 + Math.sin(cycle * Math.PI) * 0.58, 0, 1);
    upgradeRingSpin = t * 3.1 + seed;
    upgradeCrystalSpinBoost = 2.6;
    upgradePulse = 0.5 + 0.5 * Math.sin(t * 6.4 + seed);
  }

  out.upgradeRingOpacity = upgradeRingOpacity;
  out.upgradeRingY = upgradeRingY;
  out.upgradeRingSpin = upgradeRingSpin;
  out.upgradeCrystalSpinBoost = upgradeCrystalSpinBoost;

  // Apex crystal & dome breathing + absorb surge + upgrade levitation
  out.crystalOffsetY =
    (active > 0 ? 0.65 * breath : -0.7) +
    absorbIntensity * 3.6 +
    (input.isUpgrading ? 1.8 + 0.85 * Math.sin(t * 4.5 + seed) : 0);
  out.crystalSpinY =
    (active > 0 ? t * 0.55 : t * 0.08) +
    (input.isUpgrading ? t * 2.4 : 0) +
    absorbIntensity * 1.1 +
    seed;
  out.crystalPulseScale =
    1 +
    (active > 0 ? 0.045 * breath : 0) +
    absorbIntensity * 0.24 +
    (input.isUpgrading ? 0.08 * upgradePulse : 0);

  out.domeBreathScale =
    1 +
    (active > 0 ? 0.015 * slowPulse : 0) +
    absorbIntensity * 0.065 +
    (input.isUpgrading ? 0.022 * upgradePulse : 0);

  // Material glow intensities: vibrant warm golden-amber when active, dull/muted when dry
  out.crystalGlowIntensity =
    (active > 0 ? 1.38 + 0.24 * breath : 0.14) +
    absorbIntensity * 2.1 +
    (input.isUpgrading ? 0.55 + 0.45 * upgradePulse : 0);

  out.grilleGlowIntensity =
    (active > 0 ? 1.15 + 0.18 * slowPulse : 0.12) +
    absorbIntensity * 1.45 +
    (input.isUpgrading ? 0.45 + 0.35 * upgradePulse : 0);

  out.resinGlowIntensity =
    (active > 0 ? 0.82 + 0.16 * breath : 0.04) +
    absorbIntensity * 1.35 +
    (input.isUpgrading ? 0.25 * upgradePulse : 0);

  return out;
}

/**
 * Evaluates a Viscous Armored Bio-Link's active traveling flow vs dull ("terne") inactive state,
 * plus the high-speed golden surge pulse during damage absorption.
 */
export function evaluateBioLinkPose(
  input: BioLinkAnimInput,
  out: BioLinkAnimPose
): BioLinkAnimPose {
  if (!input.isActive) {
    out.activeFactor = 0;
    out.resinGlowIntensity = 0.02;
    out.resinPulseScaleY = 0.96;
    out.flowPhase = 0;
    out.pulseBeadOpacity = 0;
    out.surgeProgress = 0;
    out.surgeOpacity = 0;
    return out;
  }

  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const breath = Math.sin(t * 3.1 + seed);

  const isAbsorbing =
    input.absorbElapsed >= 0 && input.absorbElapsed < SUPPORT_ABSORB_DURATION;
  let surgeProgress = 0;
  let surgeOpacity = 0;
  let surgeBoost = 0;

  if (isAbsorbing) {
    const p = clamp(input.absorbElapsed / (SUPPORT_ABSORB_DURATION * 0.72), 0, 1);
    surgeProgress = smootherstep(p);
    surgeOpacity = p < 1 ? clamp(Math.sin(p * Math.PI) * 1.15, 0, 1) : 0;
    surgeBoost = surgeOpacity;
  }

  const rawFlow = (t * 0.62 + seed * 0.17) % 1;
  out.activeFactor = 1;
  out.resinGlowIntensity = 0.78 + 0.18 * breath + surgeBoost * 1.45;
  out.resinPulseScaleY = 1 + 0.055 * breath + surgeBoost * 0.14;
  out.flowPhase = rawFlow < 0 ? rawFlow + 1 : rawFlow;
  out.pulseBeadOpacity = clamp(0.76 + 0.18 * breath + surgeBoost * 0.24, 0, 1);
  out.surgeProgress = surgeProgress;
  out.surgeOpacity = surgeOpacity;

  return out;
}
