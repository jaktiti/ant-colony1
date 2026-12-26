/**
 * Ant Colony — Dark Fantasy Custom Hardware Mouse Cursor System
 * Uses sleek, razor-fine 24x24 SVG Data-URI cursors rendered natively by Windows/Chromium at OS refresh rate (0ms lag).
 * Supports contextual RTS cursors: default, pointer, attack, move, patrol, break_wall, build, grabbing, not-allowed.
 */

export type GameCursorKind =
  | 'default'
  | 'pointer'
  | 'attack'
  | 'move'
  | 'patrol'
  | 'break_wall'
  | 'build'
  | 'grabbing'
  | 'not-allowed';

export interface CursorSpec {
  svg: string;
  hotX: number;
  hotY: number;
  fallback: string;
}

function encodeSvgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml,${encodeURIComponent(compact)}`;
}

// Sleek 24x24 Dark Fantasy Forged Gold & Obsidian RTS Cursors (fine needle silhouette, crisp 1px edges)
export const CURSOR_SPECS: Record<GameCursorKind, CursorSpec> = {
  // Fine Burnished Gold & Obsidian Needle Pointer (hotspot at razor tip 2,2)
  default: {
    hotX: 2,
    hotY: 2,
    fallback: 'default',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff7d6"/>
          <stop offset="50%" stop-color="#dda94b"/>
          <stop offset="100%" stop-color="#7c4714"/>
        </linearGradient>
      </defs>
      <path d="M2.5 2 L16.5 11.2 L10.6 12.4 L13.8 19.6 L11.5 20.6 L8.3 13.4 L4.4 17 Z" fill="#090604" stroke="#090604" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M2.5 2 L16.5 11.2 L10.6 12.4 L13.8 19.6 L11.5 20.6 L8.3 13.4 L4.4 17 Z" fill="url(#g)" stroke="#fde6a2" stroke-width="0.7" stroke-linejoin="round"/>
      <path d="M4.2 4.3 L12.4 9.8 L9 10.6 L6.3 13 Z" fill="#231408" opacity="0.5"/>
    </svg>`,
  },

  // Fine Radiant Gold Interactive / Selectable Pointer (hotspot 2,2)
  pointer: {
    hotX: 2,
    hotY: 2,
    fallback: 'pointer',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <defs>
        <linearGradient id="gp" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="40%" stop-color="#fde08a"/>
          <stop offset="100%" stop-color="#c47d1e"/>
        </linearGradient>
      </defs>
      <path d="M2.5 2 L16.8 11 L10.8 12.3 L13.9 19.4 L11.5 20.4 L8.4 13.3 L4.4 16.8 Z" fill="#090604" stroke="#090604" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M2.5 2 L16.8 11 L10.8 12.3 L13.9 19.4 L11.5 20.4 L8.4 13.3 L4.4 16.8 Z" fill="url(#gp)" stroke="#fff7d6" stroke-width="0.75" stroke-linejoin="round"/>
      <circle cx="8.2" cy="8.4" r="1.25" fill="#34d399" stroke="#090604" stroke-width="0.6"/>
    </svg>`,
  },

  // Fine Crimson Forged Combat Reticle (hotspot 12,12)
  attack: {
    hotX: 12,
    hotY: 12,
    fallback: 'crosshair',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="7.2" fill="none" stroke="#090604" stroke-width="2.4"/>
      <circle cx="12" cy="12" r="7.2" fill="none" stroke="#fb7185" stroke-width="1.3"/>
      <path d="M12 2 V6.2 M12 17.8 V22 M2 12 H6.2 M17.8 12 H22" stroke="#090604" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M12 2 V6.2 M12 17.8 V22 M2 12 H6.2 M17.8 12 H22" stroke="#fda4af" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="1.6" fill="#f43f5e" stroke="#090604" stroke-width="0.8"/>
    </svg>`,
  },

  // Fine Emerald Tactical Move / Disengage Reticle (hotspot 12,12)
  move: {
    hotX: 12,
    hotY: 12,
    fallback: 'crosshair',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="6.8" fill="none" stroke="#090604" stroke-width="2.4"/>
      <circle cx="12" cy="12" r="6.8" fill="none" stroke="#34d399" stroke-width="1.3"/>
      <path d="M12 2.5 L14 6 H10 Z M12 21.5 L14 18 H10 Z M2.5 12 L6 10 V14 Z M21.5 12 L18 10 V14 Z" fill="#6ee7b7" stroke="#090604" stroke-width="0.7"/>
      <circle cx="12" cy="12" r="1.5" fill="#a7f3d0" stroke="#090604" stroke-width="0.7"/>
    </svg>`,
  },

  // Fine Sapphire Patrol Reticle (hotspot 12,12)
  patrol: {
    hotX: 12,
    hotY: 12,
    fallback: 'crosshair',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="7" fill="none" stroke="#090604" stroke-width="2.4" stroke-dasharray="6 3.5"/>
      <circle cx="12" cy="12" r="7" fill="none" stroke="#38bdf8" stroke-width="1.3" stroke-dasharray="6 3.5"/>
      <path d="M12 3 V6.5 M12 17.5 V21 M3 12 H6.5 M17.5 12 H21" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="1.5" fill="#38bdf8" stroke="#090604" stroke-width="0.8"/>
    </svg>`,
  },

  // Fine Forged Amber/Crimson Wall-Breaker Pickaxe Reticle (hotspot 12,12)
  break_wall: {
    hotX: 12,
    hotY: 12,
    fallback: 'crosshair',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <path d="M5 9 V5 H9 M15 5 H19 V9 M19 15 V19 H15 M9 19 H5 V15" fill="none" stroke="#090604" stroke-width="2.4" stroke-linecap="square"/>
      <path d="M5 9 V5 H9 M15 5 H19 V9 M19 15 V19 H15 M9 19 H5 V15" fill="none" stroke="#f59e0b" stroke-width="1.2" stroke-linecap="square"/>
      <path d="M7.5 16.5 L15.5 8.5" stroke="#090604" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M7.5 16.5 L15.5 8.5" stroke="#fcd34d" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M11 6.5 Q15.5 6.5 17.5 11" fill="none" stroke="#090604" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M11 6.5 Q15.5 6.5 17.5 11" fill="none" stroke="#fb7185" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="1.3" fill="#fef08a" stroke="#090604" stroke-width="0.6"/>
    </svg>`,
  },

  // Fine Burnished Amber Construction Placement Reticle (hotspot 12,12)
  build: {
    hotX: 12,
    hotY: 12,
    fallback: 'crosshair',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <path d="M4.5 8.5 V4.5 H8.5 M15.5 4.5 H19.5 V8.5 M19.5 15.5 V19.5 H15.5 M8.5 19.5 H4.5 V15.5" fill="none" stroke="#090604" stroke-width="2.6" stroke-linecap="square"/>
      <path d="M4.5 8.5 V4.5 H8.5 M15.5 4.5 H19.5 V8.5 M19.5 15.5 V19.5 H15.5 M8.5 19.5 H4.5 V15.5" fill="none" stroke="#fbbf24" stroke-width="1.3" stroke-linecap="square"/>
      <path d="M12 8.5 V15.5 M8.5 12 H15.5" stroke="#090604" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M12 8.5 V15.5 M8.5 12 H15.5" stroke="#fef08a" stroke-width="1.1" stroke-linecap="round"/>
    </svg>`,
  },

  // Fine Forged Bronze Camera Pan / Grabbing Cursor (hotspot 12,12)
  grabbing: {
    hotX: 12,
    hotY: 12,
    fallback: 'grabbing',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <path d="M12 2.5 L14.8 6.5 H13 V11 H17.5 V9.2 L21.5 12 L17.5 14.8 V13 H13 V17.5 H14.8 L12 21.5 L9.2 17.5 H11 V13 H6.5 V14.8 L2.5 12 L6.5 9.2 V11 H11 V6.5 H9.2 Z" fill="#090604" stroke="#090604" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M12 2.5 L14.8 6.5 H13 V11 H17.5 V9.2 L21.5 12 L17.5 14.8 V13 H13 V17.5 H14.8 L12 21.5 L9.2 17.5 H11 V13 H6.5 V14.8 L2.5 12 L6.5 9.2 V11 H11 V6.5 H9.2 Z" fill="#e6b85c" stroke="#fff3c4" stroke-width="0.6" stroke-linejoin="round"/>
    </svg>`,
  },

  // Fine Forged Obsidian & Crimson Disabled Cursor (hotspot 12,12)
  'not-allowed': {
    hotX: 12,
    hotY: 12,
    fallback: 'not-allowed',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="7" fill="#140c0a" stroke="#090604" stroke-width="2.2"/>
      <circle cx="12" cy="12" r="7" fill="#1a0d0d" stroke="#e11d48" stroke-width="1.4"/>
      <line x1="7.5" y1="7.5" x2="16.5" y2="16.5" stroke="#fb7185" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
};

const cachedCssValues = new Map<GameCursorKind, string>();

/**
 * Returns the full CSS `cursor` declaration value for a given GameCursorKind.
 */
export function getGameCursorCss(kind: GameCursorKind): string {
  let cached = cachedCssValues.get(kind);
  if (!cached) {
    const spec = CURSOR_SPECS[kind];
    const uri = encodeSvgDataUri(spec.svg);
    cached = `url("${uri}") ${spec.hotX} ${spec.hotY}, ${spec.fallback}`;
    cachedCssValues.set(kind, cached);
  }
  return cached;
}

/**
 * Resolves which contextual RTS cursor should display over the game canvas.
 */
export function resolveCanvasCursorKind(state: {
  isPanning: boolean;
  hasBuildMode: boolean;
  commandCursor: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null;
  hoveringEnemyWithSelection: boolean;
  hoveringSelectable: boolean;
}): GameCursorKind {
  if (state.isPanning) return 'grabbing';
  if (state.hasBuildMode) return 'build';
  if (state.commandCursor === 'break_wall') return 'break_wall';
  if (state.commandCursor === 'attack_move') return 'attack';
  if (state.commandCursor === 'patrol') return 'patrol';
  if (state.commandCursor === 'move') return 'move';
  if (state.hoveringEnemyWithSelection) return 'attack';
  if (state.hoveringSelectable) return 'pointer';
  return 'default';
}

/**
 * Installs CSS variables and enables custom Dark Fantasy cursors on desktop pointers (Windows, macOS, Linux).
 */
export function installCustomCursors(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const kinds: GameCursorKind[] = [
    'default',
    'pointer',
    'attack',
    'move',
    'patrol',
    'break_wall',
    'build',
    'grabbing',
    'not-allowed',
  ];
  for (const kind of kinds) {
    root.style.setProperty(`--df-cursor-${kind}`, getGameCursorCss(kind));
  }
  root.classList.add('df-custom-cursor');
}
