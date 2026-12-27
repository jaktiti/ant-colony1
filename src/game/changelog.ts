/**
 * Ant Colony — Journal des mises à jour (Changelog)
 *
 * COMMENT ÉDITER CE FICHIER À CHAQUE MISE À JOUR :
 * 1. Mettez à jour `"version"` dans `package.json` (ex. "1.0.9").
 * 2. Ajoutez un nouvel objet EN HAUT du tableau `CHANGELOG_ENTRIES` ci-dessous
 *    avec le même numéro de `version`.
 * 3. Au prochain démarrage du jeu, la fenêtre de notification s'affichera
 *    automatiquement une seule fois pour tous les joueurs n'ayant pas encore
 *    vu cette version.
 */

export type ChangelogCategory = 'nouveaute' | 'amelioration' | 'equilibrage' | 'correctif';

export interface ChangelogItem {
  title: string;
  category: ChangelogCategory;
  summary: string;
  details: string[];
}

export interface ReleaseNoteEntry {
  version: string;
  date: string;
  headline: string;
  intro: string;
  items: ChangelogItem[];
}

export const CHANGELOG_CATEGORY_LABELS: Record<ChangelogCategory, string> = {
  nouveaute: 'Nouveau bâtiment',
  amelioration: 'Amélioration',
  equilibrage: 'Équilibrage',
  correctif: 'Correctif',
};

/**
 * Liste ordonnée du plus récent (index 0) au plus ancien.
 * Éditez / ajoutez vos notes de patch ici à chaque mise à jour !
 */
export const CHANGELOG_ENTRIES: ReleaseNoteEntry[] = [
  {
    version: '1.0.9',
    date: 'Mise à jour 1.0.9',
    headline: 'Refonte du Brouillard de Guerre',
    intro:
      'Le brouillard de guerre 3D a été entièrement recalibré pour offrir une visibilité nette, parfaitement alignée sur vos unités et bâtiments, et beaucoup plus agréable en exploration.',
    items: [
      {
        title: 'Alignement exact 3D sans décalage',
        category: 'correctif',
        summary:
          'Suppression du décalage visuel qui masquait parfois vos propres bâtiments ou déplaçait la zone éclairée par rapport à la Reine et aux galeries.',
        details: [
          'Projection directe sur le terrain : le brouillard s’applique désormais exactement aux coordonnées réelles du sol, du mucus et des parois rocheuses, éliminant tout décalage de parallaxe sur mobile comme sur ordinateur.',
          'Fini les structures alliées dans l’ombre : vos Nids Fourrageurs, Greniers, Bastions et votre Reine restent parfaitement éclairés quel que soit l’angle de caméra.',
        ],
      },
      {
        title: 'Dévoilement plus fluide et parois lisibles',
        category: 'amelioration',
        summary:
          'Les parois qui bordent vos tunnels se dévoilent instantanément, les zones explorées restent bien lisibles et la mise à jour suit vos déplacements deux fois plus vite.',
        details: [
          'Murs de bordure visibles : la première rangée de terre ou de roche autour de vos couloirs éclairés est désormais révélée proprement, tout en gardant strictement cachées les salles derrière les murs.',
          'Vision réactive et douce : résolution du brouillard doublée, rafraîchissement à 20 Hz, portée de vision légèrement augmentée pour les ouvrières et bâtiments, et contraste adouci sur les zones déjà explorées.',
          'Dissimulation propre : les ressources inexplorées ainsi que les projectiles et effets hors champ de vision restent cachés jusqu’à leur découverte.',
        ],
      },
    ],
  },
  {
    version: '1.0.8',
    date: 'Mise à jour 1.0.8',
    headline: 'Logistique de Stockage & Défense Rapprochée',
    intro:
      'Deux nouveaux bâtiments rejoignent le menu de construction de la Reine pour enrichir la gestion économique et renforcer vos défenses.',
    items: [
      {
        title: 'Grenier de Stockage',
        category: 'nouveaute',
        summary:
          'Bâtiment de stockage de nourriture limité à 3 exemplaires par colonie (coûts progressifs : 50 N, 300 N puis 500 N).',
        details: [
          'Synergie avec les Nids Fourrageurs : placez vos Greniers près de vos Nids Fourrageurs. Les ouvriers porteurs du Grenier (2 de base, jusqu’à 4 via 2 améliorations à 200 N puis 500 N) y récupèrent directement la nourriture.',
          'Capacité évolutive : démarre à 2 000 N et gagne +2 000 N par palier sur 7 niveaux (jusqu’à 16 000 N par Grenier, premier palier à 1 000 N).',
          'Entretien par vague (paliers 5 à 7) : consomme 100 N (palier 5), 200 N (palier 6) ou 300 N (palier 7) à chaque vague. Si la nourriture manque, le stockage redescend temporairement au palier 4 sans rien perdre, puis remonte automatiquement dès que vos réserves suffisent.',
        ],
      },
      {
        title: 'Bastion de Soutien',
        category: 'nouveaute',
        summary:
          'Bâtiment défensif (220 N) qui réduit les dégâts subis par les bâtiments alliés collés autour de lui en consommant sa réserve interne de nourriture.',
        details: [
          'Protection ciblée à 1 bloc : utilisez « Lier Bât. » puis cliquez sur les bâtiments adjacents (diagonales incluses) pour les protéger. 2 bâtiments liés au départ, jusqu’à 4 via 2 améliorations (200 N puis 500 N).',
          'Réduction de dégâts évolutive : 10 % de base, +10 % par palier sur 6 niveaux jusqu’à 70 % de réduction (premier palier à 500 N).',
          'Réserve interne & ravitaillement : chaque dégât bloqué puise dans son réservoir interne (à sec, le bouclier se coupe). Son ouvrier dédié va automatiquement chercher la nourriture au Grenier de Stockage le plus proche, ou au Nid Fourrageur en dernier recours.',
        ],
      },
      {
        title: 'Nids Fourrageurs (Forager Nests) & Départ de partie',
        category: 'equilibrage',
        summary:
          'La nourriture de départ passe à 300 N, les Forager Nests passent à 50 N (limités à 20 par colonie) et gagnent des améliorations de production pour la Survie Infinie.',
        details: [
          'Limite & coût : maximum 20 Forager Nests constructibles par colonie au prix de 50 N pièce.',
          'Améliorations personnelles ×2 et ×4 : une fois vos 20 Forager Nests posés, chaque nid peut être amélioré individuellement au palier 1 (×2 production et tampon 240 N pour 1 500 N) puis au palier 2 (×4 production et tampon 480 N pour 3 500 N). Les nids déjà améliorés gardent leur bonus si vous repassez sous les 20 nids.',
          'Ouvriers intelligents : lorsqu’un tampon de Forager Nest est plein ou sur le point d’être rempli par un ouvrier devant lui, l’ouvrier suivant dévie automatiquement vers un autre nid libre sans perte de récolte.',
        ],
      },
    ],
  },
];

export const CHANGELOG_STORAGE_KEY = 'ant_colony_last_seen_changelog_version';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeVersionTag(version: string | null | undefined): string {
  return (version || '').trim().replace(/^v/i, '');
}

export function getLatestReleaseNote(
  entries: ReleaseNoteEntry[] = CHANGELOG_ENTRIES
): ReleaseNoteEntry | null {
  return entries.length > 0 ? entries[0] : null;
}

export function getReleaseNoteForVersion(
  version: string,
  entries: ReleaseNoteEntry[] = CHANGELOG_ENTRIES
): ReleaseNoteEntry | null {
  const normalized = normalizeVersionTag(version);
  if (!normalized) return getLatestReleaseNote(entries);
  return (
    entries.find((entry) => normalizeVersionTag(entry.version) === normalized) ??
    getLatestReleaseNote(entries)
  );
}

export function loadLastSeenChangelogVersion(storage?: StorageLike | null): string | null {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return null;
  try {
    const raw = store.getItem(CHANGELOG_STORAGE_KEY);
    return raw ? normalizeVersionTag(raw) : null;
  } catch {
    return null;
  }
}

export function saveLastSeenChangelogVersion(
  version: string,
  storage?: StorageLike | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  const normalized = normalizeVersionTag(version);
  if (!store || !normalized) return;
  try {
    store.setItem(CHANGELOG_STORAGE_KEY, normalized);
  } catch {
    // Ignore private-mode / quota errors gracefully
  }
}

export interface StartupReleaseNotesCheck {
  currentVersion: string;
  lastSeenVersion: string | null;
  entries?: ReleaseNoteEntry[];
  isAutostart?: boolean;
  isLobbyDeepLink?: boolean;
  isUpdateBlocked?: boolean;
}

/**
 * Retourne `true` si la notification de mise à jour doit s'ouvrir au démarrage.
 */
export function shouldShowReleaseNotesOnStartup({
  currentVersion,
  lastSeenVersion,
  entries = CHANGELOG_ENTRIES,
  isAutostart = false,
  isLobbyDeepLink = false,
  isUpdateBlocked = false,
}: StartupReleaseNotesCheck): boolean {
  if (isAutostart || isLobbyDeepLink || isUpdateBlocked) {
    return false;
  }
  const activeNote = getReleaseNoteForVersion(currentVersion, entries);
  if (!activeNote) return false;

  const targetVersion = normalizeVersionTag(activeNote.version);
  const seen = normalizeVersionTag(lastSeenVersion);
  return Boolean(targetVersion) && seen !== targetVersion;
}
