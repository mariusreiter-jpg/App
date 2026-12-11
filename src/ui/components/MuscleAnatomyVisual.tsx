import { useMemo } from 'react';

export type AnatomyRegionId =
  | 'traps_front'
  | 'shoulders_front'
  | 'chest'
  | 'biceps'
  | 'forearms_front'
  | 'abs'
  | 'adductors'
  | 'abductors_front'
  | 'quads'
  | 'calves_front'
  | 'traps_back'
  | 'rear_delts'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'triceps'
  | 'forearms_back'
  | 'glutes'
  | 'adductors_back'
  | 'abductors_back'
  | 'hamstrings'
  | 'calves_back';

export interface MuscleAnatomyMatch {
  primaryView: 'front' | 'back';
  frontRegions: AnatomyRegionId[];
  backRegions: AnatomyRegionId[];
}

/**
 * Ordnet beliebige deutsche/englische Muskelgruppennamen (inkl. ß -> ss für „Gesäß“
 * sowie benutzerdefinierter Gruppen wie Adduktoren, Abduktoren, Nacken, Unterarme,
 * Unterer Rücken) präzisen Anatomie-Zonen zu.
 */
export function resolveMuscleAnatomy(muscleName: string): MuscleAnatomyMatch {
  const n = muscleName
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (n.includes('addukt') || n.includes('adduct') || n.includes('innen')) {
    return {
      primaryView: 'front',
      frontRegions: ['adductors'],
      backRegions: ['adductors_back'],
    };
  }
  if (
    n.includes('abdukt') ||
    n.includes('abduct') ||
    n.includes('huft') ||
    n.includes('hueft')
  ) {
    return {
      primaryView: 'back',
      frontRegions: ['abductors_front'],
      backRegions: ['abductors_back'],
    };
  }
  if (n.includes('brust') || n.includes('chest') || n.includes('pec')) {
    return {
      primaryView: 'front',
      frontRegions: ['chest'],
      backRegions: [],
    };
  }
  if (
    n.includes('unterer ruck') ||
    n.includes('unterer rueck') ||
    n.includes('ruckenstrecker') ||
    n.includes('rueckenstrecker') ||
    n.includes('lower back')
  ) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['lower_back'],
    };
  }
  if (n.includes('nacken') || n.includes('trapez') || n.includes('trap')) {
    return {
      primaryView: 'back',
      frontRegions: ['traps_front'],
      backRegions: ['traps_back'],
    };
  }
  if (
    n.includes('ruck') ||
    n.includes('rueck') ||
    n.includes('lat') ||
    n.includes('back')
  ) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['lats', 'upper_back'],
    };
  }
  if (n.includes('hintere schulter') || n.includes('rear delt')) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['rear_delts'],
    };
  }
  if (n.includes('schulter') || n.includes('delt')) {
    return {
      primaryView: 'front',
      frontRegions: ['shoulders_front'],
      backRegions: ['rear_delts'],
    };
  }
  if (n.includes('bizeps') || n.includes('bicep')) {
    return {
      primaryView: 'front',
      frontRegions: ['biceps'],
      backRegions: [],
    };
  }
  if (n.includes('trizeps') || n.includes('tricep')) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['triceps'],
    };
  }
  if (n.includes('unterarm') || n.includes('forearm') || n.includes('griff')) {
    return {
      primaryView: 'front',
      frontRegions: ['forearms_front'],
      backRegions: ['forearms_back'],
    };
  }
  if (
    n.includes('bauch') ||
    n.includes('abs') ||
    n.includes('core') ||
    n.includes('rumpf')
  ) {
    return {
      primaryView: 'front',
      frontRegions: ['abs'],
      backRegions: [],
    };
  }
  if (n.includes('quad') || n.includes('vorder')) {
    return {
      primaryView: 'front',
      frontRegions: ['quads'],
      backRegions: [],
    };
  }
  if (
    n.includes('beuger') ||
    n.includes('hamstring') ||
    n.includes('beinbizeps')
  ) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['hamstrings'],
    };
  }
  if (
    n.includes('gesass') ||
    n.includes('gesas') ||
    n.includes('gesaess') ||
    n.includes('glute') ||
    n.includes('hinter') ||
    n === 'po' ||
    n.startsWith('po ') ||
    n.endsWith(' po')
  ) {
    return {
      primaryView: 'back',
      frontRegions: [],
      backRegions: ['glutes'],
    };
  }
  if (n.includes('wade') || n.includes('calf') || n.includes('calves')) {
    return {
      primaryView: 'back',
      frontRegions: ['calves_front'],
      backRegions: ['calves_back'],
    };
  }
  if (n.includes('bein') || n.includes('leg')) {
    return {
      primaryView: 'front',
      frontRegions: ['quads', 'adductors'],
      backRegions: ['hamstrings', 'glutes'],
    };
  }

  return {
    primaryView: 'front',
    frontRegions: ['chest', 'abs'],
    backRegions: ['upper_back'],
  };
}

type RgbTuple = [number, number, number];

const HEAT_GRADIENT_STOPS: ReadonlyArray<{ at: number; rgb: RgbTuple }> = [
  { at: 0.0, rgb: [254, 240, 138] }, // #FEF08A Hellgelb (sehr leicht)
  { at: 0.25, rgb: [253, 224, 71] }, // #FDE047 Kräftiges Gelb
  { at: 0.5, rgb: [251, 146, 60] }, // #FB923C Warmes Orange
  { at: 0.75, rgb: [239, 68, 68] }, // #EF4444 Intensives Rot
  { at: 1.0, rgb: [153, 27, 27] }, // #991B1B Tiefes Dunkelrot (maximal)
];

function rgbToHex([r, g, b]: RgbTuple): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function interpolateHeatRgb(intensity: number): RgbTuple {
  const t = Math.max(0, Math.min(1, intensity));
  for (let i = 0; i < HEAT_GRADIENT_STOPS.length - 1; i += 1) {
    const start = HEAT_GRADIENT_STOPS[i];
    const end = HEAT_GRADIENT_STOPS[i + 1];
    if (t <= end.at) {
      const local = (t - start.at) / Math.max(0.0001, end.at - start.at);
      return [
        start.rgb[0] + (end.rgb[0] - start.rgb[0]) * local,
        start.rgb[1] + (end.rgb[1] - start.rgb[1]) * local,
        start.rgb[2] + (end.rgb[2] - start.rgb[2]) * local,
      ];
    }
  }
  return HEAT_GRADIENT_STOPS[HEAT_GRADIENT_STOPS.length - 1].rgb;
}

function lightenRgb([r, g, b]: RgbTuple, amount: number): RgbTuple {
  return [
    r + (255 - r) * amount,
    g + (255 - g) * amount,
    b + (255 - b) * amount,
  ];
}

/**
 * Stufenloser thermischer Farbverlauf für Muskel-Beanspruchung (Trainingstage & Verlauf):
 * Hellgelb -> Gelb -> Orange -> Rot -> Dunkelrot.
 */
export function getHeatIntensityStyle(intensity: number): {
  fill: string;
  stroke: string;
  strokeWidth: number;
} {
  if (intensity <= 0) {
    return {
      fill: '#232328',
      stroke: '#32323A',
      strokeWidth: 0.7,
    };
  }
  const clamped = Math.max(0.02, Math.min(1, intensity));
  const fillRgb = interpolateHeatRgb(clamped);
  const strokeRgb = lightenRgb(fillRgb, 0.28);
  return {
    fill: rgbToHex(fillRgb),
    stroke: rgbToHex(strokeRgb),
    strokeWidth: Number((0.9 + clamped * 0.4).toFixed(2)),
  };
}

/**
 * Blaues Akzent-Highlighting ausschließlich für einzelne Muskelgruppen-Icons
 * (Übungskatalog, Übungsauswahl, Split-Vorschau, aktive Übungskarten).
 */
function getAccentMuscleStyle(intensity: number): {
  fill: string;
  stroke: string;
  strokeWidth: number;
} {
  if (intensity <= 0) {
    return {
      fill: '#232328',
      stroke: '#32323A',
      strokeWidth: 0.7,
    };
  }
  return {
    fill: '#2F80ED',
    stroke: '#60A5FA',
    strokeWidth: 1.15,
  };
}

/**
 * Hilfsfunktion für Balken & Badges passend zur stufenlosen thermischen Heatmap-Farbe.
 */
export function getMuscleHeatColor(
  hardSets: number,
  maxSets: number,
  referenceMaxSets = 6
): string {
  if (hardSets <= 0 || maxSets <= 0) return '#32323A';
  const rel = hardSets / maxSets;
  const abs = Math.min(1, hardSets / Math.max(1, referenceMaxSets));
  const intensity = Math.max(0.08, Math.min(1, rel * 0.5 + abs * 0.5));
  return getHeatIntensityStyle(intensity).fill;
}

interface SilhouetteProps {
  view: 'front' | 'back';
  regionIntensities: Partial<Record<AnatomyRegionId, number>>;
  palette?: 'accent' | 'heat';
  className?: string;
  onRegionTap?: (region: AnatomyRegionId) => void;
}

/**
 * Modulare Anatomie-Platzhalter-Silhouetten (Vorder-/Rückseite).
 * Isoliert gekapselt, damit sie später 1:1 durch eigene Grafiken ersetzt werden können.
 */
function BodySilhouetteSvg({
  view,
  regionIntensities,
  palette = 'heat',
  className = '',
  onRegionTap,
}: SilhouetteProps) {
  const getStyle = (region: AnatomyRegionId) => {
    const val = regionIntensities[region] ?? 0;
    return palette === 'accent'
      ? getAccentMuscleStyle(val)
      : getHeatIntensityStyle(val);
  };

  const interactiveProps = (region: AnatomyRegionId) =>
    onRegionTap && (regionIntensities[region] ?? 0) > 0
      ? {
          onClick: () => onRegionTap(region),
          className: 'cursor-pointer transition-opacity hover:opacity-90',
        }
      : {};

  return (
    <svg
      viewBox="0 0 120 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Kopf & Hals mit eindeutiger Vorder-/Rückseiten-Orientierung */}
      <ellipse
        cx="60"
        cy="18"
        rx="10.5"
        ry="12.5"
        fill="#1E1E22"
        stroke="#36363F"
        strokeWidth="1"
      />
      {view === 'front' ? (
        <>
          {/* Gesichtszüge (eindeutig Vorderseite) */}
          <path
            d="M54.5 16.5 H57.5 M62.5 16.5 H65.5"
            stroke="#52525E"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M60 17.5 L60 21.5"
            stroke="#454550"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
          <path
            d="M57 24.5 Q60 26 63 24.5"
            stroke="#4B4B57"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          {/* Hinterkopf / Haar-Kontur (eindeutig Rückseite) */}
          <path
            d="M50 16 C50 8 70 8 70 16 C70 22 66 26 60 26 C54 26 50 22 50 16 Z"
            fill="#282830"
            stroke="#3C3C47"
            strokeWidth="0.8"
          />
        </>
      )}

      <path
        d="M53 29 L67 29 L69 38 L51 38 Z"
        fill="#1E1E22"
        stroke="#2D2D33"
        strokeWidth="0.8"
      />

      {/* Grundkörper-Silhouette (Torso, Arme, Beine) */}
      <path
        d="M36 42 Q60 35 84 42 L95 48 L104 82 L108 118 L98 119 L91 86 L86 58 L81 98 L84 114 L81 162 L78 206 L65 206 L63 162 L60 124 L57 162 L55 206 L42 206 L39 162 L36 114 L39 98 L34 58 L29 86 L22 119 L12 118 L16 82 L25 48 Z"
        fill="#161619"
        stroke="#2C2C32"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      {view === 'front' ? (
        <>
          {/* Schlüsselbein, Brustbein & Kniescheiben (Vorderseite-Marker) */}
          <path
            d="M44 42 Q60 45 76 42"
            stroke="#34343D"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
          <circle cx="60" cy="98" r="1.1" fill="#3C3C46" />
          <ellipse
            cx="47"
            cy="160"
            rx="4"
            ry="3"
            fill="#1D1D22"
            stroke="#34343E"
            strokeWidth="0.7"
          />
          <ellipse
            cx="73"
            cy="160"
            rx="4"
            ry="3"
            fill="#1D1D22"
            stroke="#34343E"
            strokeWidth="0.7"
          />

          {/* Nacken / Trapez vorne */}
          <path
            d="M42 40 L53 33 L67 33 L78 40 L71 44 L49 44 Z"
            {...getStyle('traps_front')}
            {...interactiveProps('traps_front')}
          />

          {/* Schultern (Deltas) */}
          <path
            d="M35 42 C26 44 22 52 24 62 C30 63 36 58 39 50 Z"
            {...getStyle('shoulders_front')}
            {...interactiveProps('shoulders_front')}
          />
          <path
            d="M85 42 C94 44 98 52 96 62 C90 63 84 58 81 50 Z"
            {...getStyle('shoulders_front')}
            {...interactiveProps('shoulders_front')}
          />

          {/* Brust (Pectoralis) */}
          <path
            d="M39 47 Q49 43 59 47 L59 67 Q47 70 39 62 Z"
            {...getStyle('chest')}
            {...interactiveProps('chest')}
          />
          <path
            d="M81 47 Q71 43 61 47 L61 67 Q73 70 81 62 Z"
            {...getStyle('chest')}
            {...interactiveProps('chest')}
          />

          {/* Bizeps (gerundeter vorderer Muskelbauch innen-vorne am Oberarm) */}
          <g {...interactiveProps('biceps')}>
            <path
              d="M27 62 C33 61 36 69 34 79 C32 85 26 86 24 81 C22 74 23 66 27 62 Z"
              {...getStyle('biceps')}
            />
            <path
              d="M93 62 C87 61 84 69 86 79 C88 85 94 86 96 81 C98 74 97 66 93 62 Z"
              {...getStyle('biceps')}
            />
          </g>

          {/* Unterarme vorne */}
          <path
            d="M22 86 L31 87 L24 115 L15 114 Z"
            {...getStyle('forearms_front')}
            {...interactiveProps('forearms_front')}
          />
          <path
            d="M98 86 L89 87 L96 115 L105 114 Z"
            {...getStyle('forearms_front')}
            {...interactiveProps('forearms_front')}
          />

          {/* Bauch (Sixpack + Core) */}
          <g {...interactiveProps('abs')}>
            <rect x="49" y="70" width="9.5" height="9" rx="2.5" {...getStyle('abs')} />
            <rect x="61.5" y="70" width="9.5" height="9" rx="2.5" {...getStyle('abs')} />
            <rect x="49.5" y="81" width="9" height="9" rx="2.5" {...getStyle('abs')} />
            <rect x="61.5" y="81" width="9" height="9" rx="2.5" {...getStyle('abs')} />
            <rect x="50.5" y="92" width="8" height="10" rx="2.5" {...getStyle('abs')} />
            <rect x="61.5" y="92" width="8" height="10" rx="2.5" {...getStyle('abs')} />
          </g>

          {/* Abduktoren / Außenhüfte vorne */}
          <path
            d="M39 102 L44 108 L41 128 L36 118 Z"
            {...getStyle('abductors_front')}
            {...interactiveProps('abductors_front')}
          />
          <path
            d="M81 102 L76 108 L79 128 L84 118 Z"
            {...getStyle('abductors_front')}
            {...interactiveProps('abductors_front')}
          />

          {/* Adduktoren (Oberschenkel-Innenseite) */}
          <path
            d="M52 114 L59 116 L57 150 L51 146 Z"
            {...getStyle('adductors')}
            {...interactiveProps('adductors')}
          />
          <path
            d="M68 114 L61 116 L63 150 L69 146 Z"
            {...getStyle('adductors')}
            {...interactiveProps('adductors')}
          />

          {/* Quadrizeps */}
          <path
            d="M40 116 Q46 112 52 117 L52 155 Q45 159 40 153 Z"
            {...getStyle('quads')}
            {...interactiveProps('quads')}
          />
          <path
            d="M80 116 Q74 112 68 117 L68 155 Q75 159 80 153 Z"
            {...getStyle('quads')}
            {...interactiveProps('quads')}
          />

          {/* Waden vorne-außen */}
          <path
            d="M41 166 Q47 162 53 167 L52 197 Q46 200 42 194 Z"
            {...getStyle('calves_front')}
            {...interactiveProps('calves_front')}
          />
          <path
            d="M79 166 Q73 162 67 167 L68 197 Q74 200 78 194 Z"
            {...getStyle('calves_front')}
            {...interactiveProps('calves_front')}
          />
        </>
      ) : (
        <>
          {/* Wirbelsäulen-Linie & Kniekehlen-Falten (eindeutig Rückseite) */}
          <path
            d="M60 40 L60 100"
            stroke="#363640"
            strokeWidth="1.1"
            strokeDasharray="2 2"
            strokeLinecap="round"
          />
          <path
            d="M43 161 Q47 159 52 161 M68 161 Q73 159 77 161"
            stroke="#383842"
            strokeWidth="0.9"
            strokeLinecap="round"
          />

          {/* Nacken / Trapez hinten */}
          <path
            d="M45 38 L60 31 L75 38 L68 58 L60 66 L52 58 Z"
            {...getStyle('traps_back')}
            {...interactiveProps('traps_back')}
          />

          {/* Hintere Schultern */}
          <path
            d="M35 42 C26 44 22 52 24 61 C31 62 37 56 40 48 Z"
            {...getStyle('rear_delts')}
            {...interactiveProps('rear_delts')}
          />
          <path
            d="M85 42 C94 44 98 52 96 61 C89 62 83 56 80 48 Z"
            {...getStyle('rear_delts')}
            {...interactiveProps('rear_delts')}
          />

          {/* Oberer Rücken (Rhomboiden / Schulterblätter) */}
          <path
            d="M44 48 L59 54 L59 74 L46 66 Z"
            {...getStyle('upper_back')}
            {...interactiveProps('upper_back')}
          />
          <path
            d="M76 48 L61 54 L61 74 L74 66 Z"
            {...getStyle('upper_back')}
            {...interactiveProps('upper_back')}
          />

          {/* Latissimus (V-Form) */}
          <path
            d="M38 56 L47 64 L54 88 L43 86 Z"
            {...getStyle('lats')}
            {...interactiveProps('lats')}
          />
          <path
            d="M82 56 L73 64 L66 88 L77 86 Z"
            {...getStyle('lats')}
            {...interactiveProps('lats')}
          />

          {/* Unterer Rücken / Rückenstrecker */}
          <path
            d="M49 78 L71 78 L69 98 L51 98 Z"
            {...getStyle('lower_back')}
            {...interactiveProps('lower_back')}
          />

          {/* Trizeps (deutliche Hufeisen-Form mit langem & lateralem Kopf auf der Arm-Rückseite) */}
          <g {...interactiveProps('triceps')}>
            <path
              d="M23 62 L29 60 L27 78 L21 82 Z"
              {...getStyle('triceps')}
            />
            <path
              d="M29 61 L35 63 L33 83 L28 77 Z"
              {...getStyle('triceps')}
            />
            <path
              d="M97 62 L91 60 L93 78 L99 82 Z"
              {...getStyle('triceps')}
            />
            <path
              d="M91 61 L85 63 L87 83 L92 77 Z"
              {...getStyle('triceps')}
            />
          </g>

          {/* Unterarme hinten */}
          <path
            d="M22 86 L31 87 L24 115 L15 114 Z"
            {...getStyle('forearms_back')}
            {...interactiveProps('forearms_back')}
          />
          <path
            d="M98 86 L89 87 L96 115 L105 114 Z"
            {...getStyle('forearms_back')}
            {...interactiveProps('forearms_back')}
          />

          {/* Abduktoren (Gluteus Medius / Außenhüfte) */}
          <path
            d="M38 100 L44 103 L42 118 L36 113 Z"
            {...getStyle('abductors_back')}
            {...interactiveProps('abductors_back')}
          />
          <path
            d="M82 100 L76 103 L78 118 L84 113 Z"
            {...getStyle('abductors_back')}
            {...interactiveProps('abductors_back')}
          />

          {/* Gesäß (Gluteus Maximus) */}
          <path
            d="M43 101 Q51 97 59 102 L59 124 Q49 127 42 119 Z"
            {...getStyle('glutes')}
            {...interactiveProps('glutes')}
          />
          <path
            d="M77 101 Q69 97 61 102 L61 124 Q71 127 78 119 Z"
            {...getStyle('glutes')}
            {...interactiveProps('glutes')}
          />

          {/* Adduktoren hinten-innen */}
          <path
            d="M53 125 L59 125 L57 152 L52 149 Z"
            {...getStyle('adductors_back')}
            {...interactiveProps('adductors_back')}
          />
          <path
            d="M67 125 L61 125 L63 152 L68 149 Z"
            {...getStyle('adductors_back')}
            {...interactiveProps('adductors_back')}
          />

          {/* Beinbeuger (Hamstrings) */}
          <path
            d="M41 126 Q47 123 53 127 L52 158 Q46 161 41 155 Z"
            {...getStyle('hamstrings')}
            {...interactiveProps('hamstrings')}
          />
          <path
            d="M79 126 Q73 123 67 127 L68 158 Q74 161 79 155 Z"
            {...getStyle('hamstrings')}
            {...interactiveProps('hamstrings')}
          />

          {/* Waden (Gastrocnemius) */}
          <path
            d="M41 165 Q48 160 54 166 L52 197 Q46 201 42 194 Z"
            {...getStyle('calves_back')}
            {...interactiveProps('calves_back')}
          />
          <path
            d="M79 165 Q72 160 66 166 L68 197 Q74 201 78 194 Z"
            {...getStyle('calves_back')}
            {...interactiveProps('calves_back')}
          />
        </>
      )}
    </svg>
  );
}

interface MuscleGroupIllustrationProps {
  muscleName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<MuscleGroupIllustrationProps['size']>,
  string
> = {
  xs: 'h-10 w-8',
  sm: 'h-13 w-11',
  md: 'h-17 w-13',
  lg: 'h-26 w-18',
};

/**
 * Kompakte anatomische Platzhalter-Grafik einer einzelnen Muskelgruppe
 * (Vorder- oder Rückseite eindeutig markiert, Zielmuskel in App-Blau hervorgehoben).
 */
export function MuscleGroupIllustration({
  muscleName,
  size = 'md',
  className = '',
}: MuscleGroupIllustrationProps) {
  const { primaryView, intensities } = useMemo(() => {
    const match = resolveMuscleAnatomy(muscleName);
    const map: Partial<Record<AnatomyRegionId, number>> = {};
    const targetRegions =
      match.primaryView === 'front' ? match.frontRegions : match.backRegions;
    for (const r of targetRegions) {
      map[r] = 1;
    }
    return { primaryView: match.primaryView, intensities: map };
  }, [muscleName]);

  const showFullViewLabel = size === 'md' || size === 'lg';

  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center rounded-[12px] bg-[#121215] p-1 ring-1 ring-white/5 ${SIZE_CLASSES[size]} ${className}`}
    >
      <BodySilhouetteSvg
        view={primaryView}
        regionIntensities={intensities}
        palette="accent"
        className="h-full w-full"
      />
      <span
        className="pointer-events-none absolute right-1 bottom-0.5 font-mono text-[8px] font-semibold leading-none tracking-tight text-white/50"
        title={primaryView === 'front' ? 'Vorderseite' : 'Rückseite'}
      >
        {showFullViewLabel
          ? primaryView === 'front'
            ? 'Vorne'
            : 'Hinten'
          : primaryView === 'front'
            ? 'V'
            : 'H'}
      </span>
    </div>
  );
}

export interface MuscleVolumeItem {
  muscleGroupId: number;
  muscleGroupName: string;
  hardSets: number;
  tonnageKg: number;
  sharePercent: number;
}

interface BodyVolumeHeatmapProps {
  items: ReadonlyArray<MuscleVolumeItem>;
  selectedMuscleName?: string | null;
  onSelectMuscle?: (muscleName: string | null) => void;
  /** Referenz-Satzzahl für Dunkelrot (z. B. 6 Sätze pro Einheit, 12 pro Woche) */
  referenceMaxSets?: number;
}

/**
 * Dual-Anatomie-Heatmap (Vorder- & Rückseite) für Muskelgruppen-Volumen pro Einheit oder Zeitraum
 * mit thermischer Belastungsskala: Hellgelb (leicht) -> Orange -> Rot -> Dunkelrot (hoch).
 */
export function BodyVolumeHeatmap({
  items,
  selectedMuscleName = null,
  onSelectMuscle,
  referenceMaxSets = 6,
}: BodyVolumeHeatmapProps) {
  const { frontIntensities, backIntensities, regionToMuscle } = useMemo(() => {
    const maxSets = items.reduce((m, it) => Math.max(m, it.hardSets), 0);
    const front: Partial<Record<AnatomyRegionId, number>> = {};
    const back: Partial<Record<AnatomyRegionId, number>> = {};
    const r2m = new Map<AnatomyRegionId, string>();

    if (maxSets <= 0) {
      return {
        frontIntensities: front,
        backIntensities: back,
        regionToMuscle: r2m,
      };
    }

    for (const item of items) {
      if (item.hardSets <= 0) continue;
      const rel = item.hardSets / maxSets;
      const abs = Math.min(1, item.hardSets / Math.max(1, referenceMaxSets));
      const baseIntensity = Math.max(0.08, Math.min(1, rel * 0.5 + abs * 0.5));
      const ratio =
        selectedMuscleName && selectedMuscleName !== item.muscleGroupName
          ? 0.08
          : baseIntensity;
      const match = resolveMuscleAnatomy(item.muscleGroupName);

      for (const r of match.frontRegions) {
        if ((front[r] ?? 0) < ratio) {
          front[r] = ratio;
          r2m.set(r, item.muscleGroupName);
        }
      }
      for (const r of match.backRegions) {
        if ((back[r] ?? 0) < ratio) {
          back[r] = ratio;
          r2m.set(r, item.muscleGroupName);
        }
      }
    }

    return {
      frontIntensities: front,
      backIntensities: back,
      regionToMuscle: r2m,
    };
  }, [items, selectedMuscleName, referenceMaxSets]);

  const handleRegionTap = (region: AnatomyRegionId) => {
    if (!onSelectMuscle) return;
    const found = regionToMuscle.get(region) ?? null;
    if (!found) return;
    onSelectMuscle(selectedMuscleName === found ? null : found);
  };

  return (
    <div className="rounded-[18px] bg-[#111114] px-3 py-4 ring-1 ring-white/5">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col items-center">
          <BodySilhouetteSvg
            view="front"
            regionIntensities={frontIntensities}
            palette="heat"
            className="h-48 w-28"
            onRegionTap={onSelectMuscle ? handleRegionTap : undefined}
          />
          <span className="mt-1.5 text-[11px] font-medium text-ink-muted">
            Vorderseite
          </span>
        </div>
        <div className="flex flex-col items-center">
          <BodySilhouetteSvg
            view="back"
            regionIntensities={backIntensities}
            palette="heat"
            className="h-48 w-28"
            onRegionTap={onSelectMuscle ? handleRegionTap : undefined}
          />
          <span className="mt-1.5 text-[11px] font-medium text-ink-muted">
            Rückseite
          </span>
        </div>
      </div>

      {/* Stufenloser thermischer Intensitäts-Verlauf: Hellgelb -> Orange -> Rot -> Dunkelrot */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-2.5 text-[10px] text-ink-muted">
        <span className="truncate">
          {onSelectMuscle ? 'Antippen zum Hervorheben' : 'Beanspruchung'}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <span>Leicht</span>
          <span
            aria-hidden="true"
            className="h-2.5 w-20 rounded-full ring-1 ring-white/15"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #FEF08A 0%, #FDE047 25%, #FB923C 52%, #EF4444 76%, #991B1B 100%)',
            }}
          />
          <span>Hoch</span>
        </div>
      </div>
    </div>
  );
}
