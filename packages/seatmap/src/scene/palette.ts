import type { ViewMode } from './framing';

/**
 * Every colour, light and material value of the scene. No other file in this folder may
 * spell one out, so the look of the stadium can change here alone. The colours of the
 * categories and of the teams are not here: they come with the match.
 */
export const palette = {
  /** What is behind the stadium. */
  sky: { background: '#05080f', stars: '#dbe7ff', starSize: 2.2 },
  /** Distances from the camera (m). `near` is a minimum: see environment.ts. */
  fog: { color: '#05080f', near: 600, far: 1900 },
  light: {
    ambient: { color: '#ffffff', intensity: 1.25 },
    hemisphere: { sky: '#cfe0ff', ground: '#18202c', intensity: 1.0 },
    /** `direction` points from the centre spot towards the light. */
    sun: { color: '#ffffff', intensity: 1.4, direction: [60, 180, 40] as [number, number, number] },
  },

  /** The land around the stadium. */
  ground: '#090d15',
  /** Between the pitch and the first row. */
  apron: '#1b3a2a',
  pitch: {
    /** Grass outside the lines, then the mown stripes in turn. */
    surround: '#1f7a3a',
    stripes: ['#2a9148', '#237f3e'] as [string, string],
    lines: 'rgba(255,255,255,0.92)',
  },
  goal: { frame: '#ffffff', net: '#ffffff', netOpacity: 0.18 },

  /** Steps, and the level behind the top row. */
  concrete: '#2a3140',
  wall: '#1a202c',
  facade: {
    base: '#10151f',
    /** The fins, from the top down to the ground. */
    fins: ['rgba(120,200,255,0.05)', 'rgba(120,200,255,0.55)', 'rgba(120,200,255,0.08)'] as [string, string, string],
  },
  roof: { color: '#dfe9f5', opacity: 0.14 },
  /** The line of light along the roof's inner edge. */
  roofLight: { color: '#ffffff', opacity: 0.55 },
  led: { base: '#05070c', text: '#ffffff' },
  scoreboard: { base: '#04060a', text: '#ffffff', clock: '#facc15' },

  /** Seats from afar. Free ones take the colour of their category. */
  seat: { sold: '#262c38', dim: '#1a202b', mine: '#fb7185', basket: '#ffffff' },
  /** Seats up close, and how the parts of a chair are shaded. */
  chair: { sold: '#4d586a', chosen: '#19cdb8', mine: '#9f3350', backLevel: 1.25, baseLevel: 1.02 },
  /** Signs on a chair: selected, in the basket, booked before. */
  mark: {
    dot: '#fb7185',
    tick: '#062f2d',
    selected: { edge: '#5eead4', gap: '#0b3b39', fill: '#14c8b4' },
  },
  rowLabel: { base: 'rgba(51, 65, 85, 0.85)', text: '#dbe4ee' },
  /** Laid over the block under the mouse. */
  blockHover: { color: '#ffffff', opacity: 0.3 },

  crowd: {
    skin: ['#f1c7a5', '#d9a47a', '#b97f56', '#8a5a3b', '#5f3d28'],
    /** Clothes of the supporters who don't wear their team's colours. */
    neutral: ['#cbd5e1', '#64748b', '#e2e8f0', '#94a3b8'],
    /**
     * How brightly the crowd is lit. From above, supporters recede into the dark
     * so that free seats are the only coloured ones; from a seat they are back at
     * full colour. In front of a block they are hidden, to leave the seats clear.
     */
    light: { stadium: 0.3, block: 0.3, seat: 1 } as Record<ViewMode, number>,
  },
  referee: '#111111',
  ball: '#ffffff',
};
