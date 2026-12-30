/**
 * Pure procedural kinematics for the Harvest Nest (Nid de Récolte / `harvester`) 3D rig.
 *
 * Drives all life phases & specialization variants with zero heap allocations per frame:
 * 1. Progressive 5-second staged construction (`constructionProgress` in [0..1]):
 *    - Stage 1 (0.00 -> 0.25): Earthen base plinth, stepped radial ramps & tunnel arches emerge
 *    - Stage 2 (0.18 -> 0.50): 4 flanking glowing amber nectar pods & front ant-mandible gate assemble
 *    - Stage 3 (0.40 -> 0.72): Carved lower clay drum & glowing arched amber clerestory windows rise & ignite
 *    - Stage 4 (0.60 -> 0.88): Segmented forged-chitin carapace dome, rear dorsal cascade & spikes lock in
 *    - Stage 5 (0.80 -> 1.00): Jagged royal crown chimney erupts + golden hearth completion flourish
 *
 * 2. Completed Standard Harvest Nest (`variant === 'none'`):
 *    - Subtle hive-breathing expansion/contraction & gentle sway on the armored dome
 *    - Staggered organic nectar-processing pulse across the 4 glowing amber resin-sac pods
 *    - Subtle breathing flex on the twin curved mandible buttresses framing the front gateway
 *    - Periodic gentle "nectar surge" hearth pulse every ~6.8s rippling up to the jagged crown chimney
 *
 * 3. Variant 1 — Passive Siphon (`variant === 'passive_siphon'`):
 *    - Rhythmic peristaltic pumping across the 4 pods, bio-conduit tubes, dome, and tall siphon chimney
 *    - Clamped front mandibles embracing the sealed pumping bio-cocoon gateway
 *    - 4-second harvest cycle energy surge climbing the siphon spire & releasing an expanding apex spore halo
 *
 * 4. Variant 2 — Stealth Worker (`variant === 'stealth_worker'`):
 *    - Sleeker, slightly lower crouched carapace silhouette with dark matte obsidian shift
 *    - Quiet, tense stillness with low-key dimming cyan lights
 *    - Periodic translucent cyan camouflage shimmer wave sweeping upward across the dome
 *    - Furtive peek-and-tuck mandible micro-flexes, stealth cowl lift, and sensory scout antenna twitches
 *
 * 5. Specialization Mutation Transition (`mutationProgress` in [0..1] over ~1.1s):
 *    - Elastic organic pop-in of new 3D variant attachments, subtle carapace swell, and energy ring flash
 */

export const HARVESTER_CONSTRUCTION_DURATION = 5.0;
export const HARVESTER_MUTATION_DURATION = 1.1;

export type HarvesterVariant = 'none' | 'passive_siphon' | 'stealth_worker';

export interface HarvesterAnimInput {
  /** Elapsed simulation / render time in seconds */
  time: number;
  /** Deterministic phase offset per building instance (e.g. gridX * 1.37 + gridY * 0.89) */
  phaseOffset: number;
  /** True while the building is actively being constructed */
  isConstructing: boolean;
  /** Normalized construction progress in [0..1] (1 = fully constructed) */
  constructionProgress: number;
  /** Permanent specialization variant ('none' | 'passive_siphon' | 'stealth_worker') */
  variant?: HarvesterVariant;
  /** Normalized mutation transition progress [0..1] during specialization morph, or <0 / >=1 when settled */
  mutationProgress?: number;
  /** Normalized 4-second passive siphon cycle progress [0..1] (derived from b.passiveTimer / 4.0) */
  passiveCycleProgress?: number;
}

export interface HarvesterAnimPose {
  /** Stage 1: Earthen plinth, radial stepped ramps & dark arched portals */
  foundationScaleXZ: number;
  foundationScaleY: number;
  /** Stage 2: Flanking 4 amber nectar pod cages + front ant-mandible gateway */
  podsAndGateScale: number;
  podsAndGateOffsetY: number;
  /** Stage 3: Carved sandstone/clay drum + arched glowing clerestory ring */
  drumAndWindowsScaleXZ: number;
  drumAndWindowsScaleY: number;
  drumAndWindowsOffsetY: number;
  /** Stage 4: Segmented forged-chitin carapace dome, rear cascade & radial spikes */
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  /** Stage 5: Top jagged royal crown chimney & hearth rim */
  crownScale: number;
  crownOffsetY: number;
  /** Subtle organic living sway on the upper carapace dome */
  domeSwayZ: number;
  domeSwayX: number;
  /** Individual breathing/pumping scale multipliers for the 4 glowing flank pods */
  podPulse: [number, number, number, number];
  /** Rotation flex (rad) on the twin front entrance mandibles (positive = open, negative = clamped) */
  mandibleFlex: number;
  /** Emissive intensity multipliers for the arched windows, flank pods, and chimney hearth */
  windowGlow: number;
  podGlow: number;
  hearthGlow: number;
  /** Rising bio-weaving construction ring VFX (only visible while isConstructing) */
  constructRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  /** Ground golden foundation ring opacity during construction */
  groundRingOpacity: number;

  // --- Specialization & mutation channels ---
  /** Smooth reveal/scale factor [0..1.04] for the active specialization 3D attachments */
  variantBlend: number;
  /** Transient energy burst intensity [0..1] during the 1.1s specialization mutation */
  mutationFlash: number;
  /** Expanding radius multiplier for the mutation shockwave ring */
  mutationRingScale: number;
  /** [0..1] blend toward matte dark obsidian stealth carapace tint */
  armorStealthBlend: number;
  /** [0..1] blend toward bio-emerald siphon carapace sheen */
  armorSiphonBlend: number;

  // --- Passive Siphon dedicated channels ---
  /** Glow multiplier for the 4 arching organic bio-conduit tubes */
  siphonConduitGlow: number;
  /** Pumping vertical & radial scale multipliers for the bio-extractor siphon chimney */
  siphonChimneyScaleY: number;
  siphonChimneyScaleXZ: number;
  /** [0..1] upward travel progress of the glowing surge ring along the siphon chimney */
  siphonSurgeTravel: number;
  /** [0..1] opacity/expansion intensity of the apex harvest spore halo (synced to 4s cycle) */
  siphonSporePulse: number;
  /** Peristaltic breathing scale multiplier for the sealed front gateway bio-cocoon */
  siphonCocoonPulse: number;

  // --- Stealth Worker dedicated channels ---
  /** Local Y height (bodyGroup units) of the sweeping cyan camouflage shimmer band */
  stealthShimmerY: number;
  /** [0..1] opacity of the sweeping translucent cyan camouflage shimmer band */
  stealthShimmerOpacity: number;
  /** [0..1] opacity of the camouflaged shadow mist veil framing the front tunnel */
  stealthVeilOpacity: number;
  /** Insectoid scanning angular twitch (rad) for the 4 crown sensory scout antennae */
  stealthAntennaTwitch: number;
  /** Subtle vertical lift of the front stealth camouflage hatch cowl during furtive peeks */
  stealthHatchLift: number;
}

export function createHarvesterAnimPose(): HarvesterAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    podsAndGateScale: 1,
    podsAndGateOffsetY: 0,
    drumAndWindowsScaleXZ: 1,
    drumAndWindowsScaleY: 1,
    drumAndWindowsOffsetY: 0,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    crownScale: 1,
    crownOffsetY: 0,
    domeSwayZ: 0,
    domeSwayX: 0,
    podPulse: [1, 1, 1, 1],
    mandibleFlex: 0,
    windowGlow: 1,
    podGlow: 1,
    hearthGlow: 1,
    constructRingOpacity: 0,
    constructRingY: 0,
    constructRingScale: 1,
    groundRingOpacity: 0,
    variantBlend: 0,
    mutationFlash: 0,
    mutationRingScale: 1,
    armorStealthBlend: 0,
    armorSiphonBlend: 0,
    siphonConduitGlow: 0,
    siphonChimneyScaleY: 1,
    siphonChimneyScaleXZ: 1,
    siphonSurgeTravel: 0,
    siphonSporePulse: 0,
    siphonCocoonPulse: 1,
    stealthShimmerY: 0,
    stealthShimmerOpacity: 0,
    stealthVeilOpacity: 0,
    stealthAntennaTwitch: 0,
    stealthHatchLift: 0,
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Elastic ease-out overshoot that gives organic chitin plates a crisp tactile lock-in feel
 * as each construction tier or mutation attachment rises into place.
 */
function organicRise(t: number): number {
  const u = clamp01(t);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const base = 1 - Math.pow(1 - u, 3);
  const overshoot = Math.sin(u * Math.PI) * 0.055 * (1 - u * 0.5);
  return Math.min(1.04, base + overshoot);
}

function resetVariantChannels(out: HarvesterAnimPose): void {
  out.variantBlend = 0;
  out.mutationFlash = 0;
  out.mutationRingScale = 1;
  out.armorStealthBlend = 0;
  out.armorSiphonBlend = 0;
  out.siphonConduitGlow = 0;
  out.siphonChimneyScaleY = 1;
  out.siphonChimneyScaleXZ = 1;
  out.siphonSurgeTravel = 0;
  out.siphonSporePulse = 0;
  out.siphonCocoonPulse = 1;
  out.stealthShimmerY = 0;
  out.stealthShimmerOpacity = 0;
  out.stealthVeilOpacity = 0;
  out.stealthAntennaTwitch = 0;
  out.stealthHatchLift = 0;
}

/**
 * Evaluates the Harvest Nest's staged construction, standard idle, or specialized variant
 * (Passive Siphon / Stealth Worker) kinematics into `out` with zero allocations.
 */
export function evaluateHarvesterPose(
  input: HarvesterAnimInput,
  out: HarvesterAnimPose
): HarvesterAnimPose {
  const { time, phaseOffset } = input;
  const p = input.isConstructing ? clamp01(input.constructionProgress) : 1;

  if (input.isConstructing && p < 1) {
    // --- 5-SECOND PROGRESSIVE STAGED CONSTRUCTION ---
    resetVariantChannels(out);

    const s1 = smoothstep(0.0, 0.25, p); // Earthen base, stepped ramps, tunnel arches
    const s2 = smoothstep(0.18, 0.48, p); // 4 nectar pod cages & front mandible gateway
    const s3 = smoothstep(0.36, 0.68, p); // Clay drum & glowing amber clerestory windows
    const s4 = smoothstep(0.50, 0.86, p); // Forged-chitin dome, rear cascade & spikes
    const s5 = smoothstep(0.76, 0.98, p); // Jagged crown chimney & apex hearth

    const tremor = Math.sin(time * 13.5 + phaseOffset) * 0.014 * (1 - smoothstep(0.92, 1.0, p));
    const flourish = smoothstep(0.88, 0.96, p) * (1 - smoothstep(0.96, 1.0, p));

    // Stage 1: Foundation swells cleanly out of the burrow floor
    const fRise = organicRise(s1);
    out.foundationScaleXZ = 0.28 + 0.72 * fRise;
    out.foundationScaleY = Math.max(0.001, fRise);

    // Stage 2: Flanking nectar pods & mandible gate emerge & inflate
    const pRise = organicRise(s2);
    out.podsAndGateScale = pRise <= 0.001 ? 0.0001 : pRise;
    out.podsAndGateOffsetY = (1 - s2) * -4.5;

    // Stage 3: Clay drum & amber clerestory ring rise smoothly
    const dRise = organicRise(s3);
    out.drumAndWindowsScaleXZ = dRise <= 0.001 ? 0.0001 : 0.78 + 0.22 * dRise;
    out.drumAndWindowsScaleY = dRise <= 0.001 ? 0.0001 : dRise;
    out.drumAndWindowsOffsetY = (1 - s3) * -5.0;

    // Stage 4: Segmented chitin dome & spikes rise & lock in
    const domeRise = organicRise(s4);
    out.domeScaleXZ = domeRise <= 0.001 ? 0.0001 : (0.80 + 0.20 * domeRise) * (1 + tremor);
    out.domeScaleY = domeRise <= 0.001 ? 0.0001 : domeRise * (1 - tremor * 0.6);
    out.domeOffsetY = (1 - s4) * -6.5;

    // Stage 5: Jagged royal crown chimney erupts at apex
    const crownRise = organicRise(s5);
    out.crownScale = crownRise <= 0.001 ? 0.0001 : crownRise;
    out.crownOffsetY = (1 - s5) * -5.5;

    // Subtle weaving vibration while Queen bio-weaves
    out.domeSwayZ = Math.sin(time * 8.2 + phaseOffset) * 0.012 * s4 * (1 - smoothstep(0.9, 1.0, p));
    out.domeSwayX = Math.cos(time * 7.4 + phaseOffset) * 0.010 * s4 * (1 - smoothstep(0.9, 1.0, p));

    // Nectar pods inflate with subtle staggered shimmer as Stage 2 completes
    for (let i = 0; i < 4; i++) {
      const podWave = Math.sin(time * 5.2 + phaseOffset + i * 1.35) * 0.04 * s2;
      out.podPulse[i] = 1 + podWave + flourish * 0.09;
    }

    // Mandible buttresses open slightly while settling into place
    out.mandibleFlex = (1 - s2) * 0.18 + Math.sin(time * 6.0) * 0.025 * s2;

    // Warm golden inner lights progressively ignite from ember -> golden glow + finish flash
    out.windowGlow = 0.18 + 0.82 * smoothstep(0.45, 0.85, p) + flourish * 0.55;
    out.podGlow = 0.22 + 0.78 * smoothstep(0.25, 0.75, p) + flourish * 0.65;
    out.hearthGlow = 0.15 + 0.85 * smoothstep(0.75, 0.96, p) + flourish * 0.75;

    // Rising translucent amber bio-weaving scanner ring sweeps upward along construction height
    const ringEnv = smoothstep(0.0, 0.08, p) * (1 - smoothstep(0.90, 1.0, p));
    out.constructRingOpacity = ringEnv * (0.58 + 0.20 * Math.sin(time * 9.0));
    out.constructRingY = 2.5 + p * 42.0;
    // Taper ring radius gently to hug the conical-domed silhouette of the Harvest Nest
    out.constructRingScale = 1.12 - p * 0.56 + Math.sin(time * 7.5) * 0.025;
    out.groundRingOpacity = ringEnv * (0.52 + 0.18 * Math.cos(time * 6.0));

    return out;
  }

  // --- COMPLETED BUILDING ---
  const t = time + phaseOffset;
  const variant: HarvesterVariant = input.variant ?? 'none';

  // Construction scaffolding rings hidden once built
  out.constructRingOpacity = 0;
  out.constructRingY = 0;
  out.constructRingScale = 1;
  out.groundRingOpacity = 0;

  // Foundation & lower gate base remain solidly planted on the cavern floor
  out.foundationScaleXZ = 1;
  out.foundationScaleY = 1;
  out.podsAndGateScale = 1;
  out.podsAndGateOffsetY = 0;

  // Evaluate specialization mutation envelope (~1.1s organic morph burst)
  const rawMp = input.mutationProgress;
  const isMutating = variant !== 'none' && rawMp !== undefined && rawMp >= 0 && rawMp < 1;
  const mp = isMutating ? clamp01(rawMp) : 1;
  const variantBlend = variant === 'none' ? 0 : isMutating ? organicRise(smoothstep(0.06, 0.88, mp)) : 1;
  const variantAlpha = clamp01(variantBlend);
  const mutationFlash = isMutating ? smoothstep(0.0, 0.20, mp) * (1 - smoothstep(0.30, 0.96, mp)) : 0;
  const mutationRingScale = isMutating ? 0.68 + mp * 0.98 : 1;
  const mutationSwell = isMutating ? Math.sin(mp * Math.PI) * 0.08 : 0;

  if (variant === 'passive_siphon') {
    // --- VARIANT 1: PASSIVE SIPHON ("Nid-Siphon Bio-Extracteur") ---
    // Rhythmic peristaltic bio-pumping + 4-second harvest cycle energy surge & apex spore halo
    const cycle =
      input.passiveCycleProgress !== undefined
        ? ((input.passiveCycleProgress % 1) + 1) % 1
        : (t / 4.0) - Math.floor(t / 4.0);

    // Build-up climbs up the conduits & chimney during [0.68..1.0], peaks at the 4s tick,
    // and blooms into an expanding emerald-gold apex spore halo across [0.0..0.34]
    const buildUp = smoothstep(0.68, 0.98, cycle);
    const apexRelease =
      cycle >= 0.92
        ? smoothstep(0.92, 1.0, cycle)
        : 1 - smoothstep(0.04, 0.34, cycle);
    const harvestBurst = Math.max(buildUp * 0.72, apexRelease);

    // Upward surge travel along the siphon spire [0..1]
    const surgeTravel =
      cycle >= 0.66 ? clamp01((cycle - 0.66) / 0.34) : cycle < 0.14 ? 1 : 0;

    // Rhythmic peristaltic bio-pump (~0.62 Hz)
    const pump = Math.sin(t * 3.9);
    const pumpCos = Math.cos(t * 3.9);

    out.drumAndWindowsScaleXZ = 1 - pump * 0.014 + mutationSwell * 0.4;
    out.drumAndWindowsScaleY = 1 + pump * 0.026 + harvestBurst * 0.032;
    out.drumAndWindowsOffsetY = 0;

    // Deeper rhythmic inhale/expel heave on the main carapace dome
    out.domeScaleXZ = 1 - pump * 0.030 + harvestBurst * 0.022 + mutationSwell;
    out.domeScaleY = 1 + pump * 0.050 + harvestBurst * 0.058 + mutationSwell;
    out.domeOffsetY = pump * 0.50 + harvestBurst * 0.82;
    out.domeSwayZ = Math.sin(t * 1.85) * 0.014;
    out.domeSwayX = Math.cos(t * 1.6 + 0.4) * 0.012;

    // Crown & siphon chimney pump visibly in sync with the bio-extractor heave
    out.crownScale = 1 + pump * 0.038 + harvestBurst * 0.088;
    out.crownOffsetY = pump * 0.68 + harvestBurst * 1.18;

    // 4 flanking pods swell sequentially in a pronounced bottom-to-top peristaltic pump
    for (let i = 0; i < 4; i++) {
      const seqWave = Math.sin(t * 4.3 - i * 0.82);
      out.podPulse[i] = 1 + seqWave * 0.105 + harvestBurst * 0.085;
    }

    // Front mandibles clamp inward tightly around the sealed pumping bio-cocoon
    out.mandibleFlex = -0.145 * variantAlpha + pumpCos * 0.018;

    // Vibrant emerald-gold bioluminescent pulsing & harvest flash
    out.windowGlow = 1.04 + pump * 0.18 + harvestBurst * 0.52 + mutationFlash * 0.85;
    out.podGlow = 1.12 + Math.sin(t * 4.3 + 0.4) * 0.24 + harvestBurst * 0.62 + mutationFlash * 0.90;
    out.hearthGlow = 1.16 + Math.sin(t * 4.8 + 0.8) * 0.22 + harvestBurst * 0.88 + mutationFlash * 1.10;

    // Specialization & Siphon-specific animation channels
    out.variantBlend = variantBlend;
    out.mutationFlash = mutationFlash;
    out.mutationRingScale = mutationRingScale;
    out.armorStealthBlend = 0;
    out.armorSiphonBlend = variantAlpha;
    out.siphonConduitGlow = (0.72 + 0.28 * Math.sin(t * 4.3) + buildUp * 0.85 + apexRelease * 0.45) * variantAlpha;
    out.siphonChimneyScaleY = 1 + pump * 0.068 + harvestBurst * 0.135;
    out.siphonChimneyScaleXZ = 1 - pump * 0.036 + harvestBurst * 0.048;
    out.siphonSurgeTravel = surgeTravel;
    out.siphonSporePulse = apexRelease * variantAlpha;
    out.siphonCocoonPulse = 1 + Math.sin(t * 3.9 + 0.65) * 0.095 + harvestBurst * 0.06;

    // Stealth channels off
    out.stealthShimmerY = 0;
    out.stealthShimmerOpacity = 0;
    out.stealthVeilOpacity = 0;
    out.stealthAntennaTwitch = 0;
    out.stealthHatchLift = 0;

    return out;
  }

  if (variant === 'stealth_worker') {
    // --- VARIANT 2: STEALTH WORKER ("Nid d'Ombre / Terrier Furtif") ---
    // Sleeker, slightly lower crouched silhouette, quiet tense stillness, periodic cyan
    // camouflage shimmer wave, low-key dimming lights, and furtive peek-and-tuck mandibles
    const tenseBreath = Math.sin(t * 1.35);

    // Periodic translucent cyan camouflage shimmer wave every ~4.4s (sweeps bottom -> apex)
    const shimmerCycle = (t / 4.4) - Math.floor(t / 4.4);
    const shimmerActive = shimmerCycle < 0.36;
    const shimmerU = shimmerActive ? shimmerCycle / 0.36 : 0;
    const shimmerWave = shimmerActive ? Math.sin(shimmerU * Math.PI) : 0;

    // Furtive peek-and-tuck micro-flex every ~5.0s (quiet watchfulness)
    const peekCycle = (t / 5.0) - Math.floor(t / 5.0);
    const peekEnv =
      smoothstep(0.08, 0.15, peekCycle) * (1 - smoothstep(0.24, 0.33, peekCycle));

    // Low-key stealth breathing where windows & pods softly dim near dark and return
    const dimWave = 0.5 + 0.5 * Math.sin(t * 1.15);

    // Slightly crouched, sleeker wide-profile silhouette blended cleanly during mutation
    out.drumAndWindowsScaleXZ = 1 + 0.02 * variantAlpha;
    out.drumAndWindowsScaleY = 1 - 0.07 * variantAlpha;
    out.drumAndWindowsOffsetY = -0.35 * variantAlpha;

    out.domeScaleXZ = 1 + 0.055 * variantAlpha - tenseBreath * 0.005 + mutationSwell;
    out.domeScaleY = 1 - 0.14 * variantAlpha + tenseBreath * 0.011 + mutationSwell;
    out.domeOffsetY = -1.75 * variantAlpha + tenseBreath * 0.09;
    // Predatory stillness: minimal sway
    out.domeSwayZ = Math.sin(t * 0.72) * 0.0045;
    out.domeSwayX = Math.cos(t * 0.62 + 0.4) * 0.0038;

    // Lower tucked crown carrying the 4 sensory scout antennae
    out.crownScale = 1 - 0.08 * variantAlpha + tenseBreath * 0.007;
    out.crownOffsetY = -2.45 * variantAlpha + tenseBreath * 0.10;

    // Compact, quiet pods with subtle micro-pulse
    for (let i = 0; i < 4; i++) {
      const micro = Math.sin(t * 1.45 + i * 1.15);
      out.podPulse[i] = (1 - 0.055 * variantAlpha) + micro * 0.018 + shimmerWave * 0.022;
    }

    // Furtive peek-and-tuck mandibles (mostly tucked tight, briefly peeking out to scan)
    out.mandibleFlex = -0.055 * variantAlpha + peekEnv * 0.148 + Math.sin(t * 1.1) * 0.008;

    // Low-key ghostly cyan dimming glow, flaring softly as the camouflage wave passes
    out.windowGlow = 0.44 + dimWave * 0.44 + shimmerWave * 0.46 + mutationFlash * 0.85;
    out.podGlow = 0.46 + dimWave * 0.42 + shimmerWave * 0.42 + mutationFlash * 0.85;
    out.hearthGlow = 0.56 + dimWave * 0.44 + shimmerWave * 0.52 + mutationFlash * 0.95;

    // Specialization & Stealth-specific animation channels
    out.variantBlend = variantBlend;
    out.mutationFlash = mutationFlash;
    out.mutationRingScale = mutationRingScale;
    out.armorStealthBlend = variantAlpha;
    out.armorSiphonBlend = 0;

    // Siphon channels off
    out.siphonConduitGlow = 0;
    out.siphonChimneyScaleY = 1;
    out.siphonChimneyScaleXZ = 1;
    out.siphonSurgeTravel = 0;
    out.siphonSporePulse = 0;
    out.siphonCocoonPulse = 1;

    // Sweeping cyan camouflage shimmer wave, front shadow mist veil, hatch peek & scout antennae
    out.stealthShimmerY = 2.4 + shimmerU * 35.6;
    out.stealthShimmerOpacity = Math.min(1, shimmerWave * 0.80 * variantAlpha + mutationFlash * 0.45);
    out.stealthVeilOpacity = (0.46 + 0.18 * Math.sin(t * 1.7) + shimmerWave * 0.24) * variantAlpha;
    out.stealthAntennaTwitch =
      Math.sin(t * 2.2) * 0.075 + Math.sin(t * 7.4) * 0.052 * (0.28 + 0.72 * peekEnv);
    out.stealthHatchLift = peekEnv * 1.85 * variantAlpha;

    return out;
  }

  // --- STANDARD COMPLETED HARVEST NEST (`variant === 'none'`) ---
  resetVariantChannels(out);

  // 1. Slow organic hive breathing (~0.38 Hz) + gentle periodic "nectar surge" every ~6.8s
  const breath = Math.sin(t * 2.35);
  const secondaryBreath = Math.sin(t * 1.15 + 0.8);
  const surgeCycle = (t / 6.8) - Math.floor(t / 6.8);
  const nectarSurge =
    smoothstep(0.0, 0.14, surgeCycle) * (1 - smoothstep(0.18, 0.42, surgeCycle));

  // Clay drum & clerestory ring gently breathe with subtle vertical micro-heave
  out.drumAndWindowsScaleXZ = 1 - breath * 0.008;
  out.drumAndWindowsScaleY = 1 + breath * 0.015 + nectarSurge * 0.022;
  out.drumAndWindowsOffsetY = 0;

  // Main armored chitin dome breathes subtly & sways very gently (like an alive hive heart)
  out.domeScaleXZ = 1 - breath * 0.016 + nectarSurge * 0.014;
  out.domeScaleY = 1 + breath * 0.028 + nectarSurge * 0.035;
  out.domeOffsetY = breath * 0.24 + nectarSurge * 0.42;
  out.domeSwayZ = Math.sin(t * 1.45) * 0.015 + secondaryBreath * 0.006;
  out.domeSwayX = Math.cos(t * 1.25 + 0.5) * 0.013;

  // Jagged crown chimney gently bobs & puffs with the nectar surge
  out.crownScale = 1 + breath * 0.020 + nectarSurge * 0.055;
  out.crownOffsetY = breath * 0.36 + nectarSurge * 0.72;

  // 4 amber nectar-sac pods swell in a living staggered peristaltic wave
  for (let i = 0; i < 4; i++) {
    const wave = Math.sin(t * 2.6 + i * (Math.PI * 0.5));
    out.podPulse[i] = 1 + wave * 0.058 + nectarSurge * 0.055;
  }

  // Front ant-mandible gateway pincers perform a subtle slow idle breathing flex
  out.mandibleFlex = Math.sin(t * 1.9) * 0.048 + nectarSurge * 0.052;

  // Warm breathing inner glow on clerestory windows, amber nectar pods, and chimney hearth
  out.windowGlow = 0.92 + breath * 0.12 + nectarSurge * 0.32;
  out.podGlow = 0.94 + Math.sin(t * 2.8 + 0.7) * 0.14 + nectarSurge * 0.38;
  out.hearthGlow = 0.90 + Math.sin(t * 3.1 + 1.4) * 0.16 + nectarSurge * 0.48;

  return out;
}
