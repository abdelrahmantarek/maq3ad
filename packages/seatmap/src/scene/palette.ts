import type { ViewMode } from './framing';

/**
 * Every colour, light and material value of the scene. No other file in this folder may
 * spell one out, so the look of the stadium can change here alone. The colours of the
 * categories and of the teams are not here: they come with the match.
 *
 * It is daytime, in the colours of the site around the picture: cream paper, mint air, teal
 * for what the visitor has chosen. Everything that is only there to be looked at stays pale.
 */
export const palette = {
  /** The air, from overhead down to where it meets the ground. */
  sky: { top: '#a9d8d8', middle: '#d9ece6', horizon: '#f4f0e4' },
  /** Distances from the camera (m). `near` is a minimum: see environment.ts. */
  fog: { color: '#f4f0e4', near: 700, far: 2000 },
  light: {
    ambient: { color: '#fffaf0', intensity: 1.35 },
    hemisphere: { sky: '#eaf6f3', ground: '#d8cfb8', intensity: 1.05 },
    /** `direction` points from the centre spot towards the light. */
    sun: { color: '#fff4dc', intensity: 1.35, direction: [60, 180, 40] as [number, number, number] },
  },

  /** The land around the stadium: a pale lawn that becomes paper further out. */
  ground: { near: '#e3e8d6', far: '#f6f0e4' },
  /** What the building keeps from the light on the ground around it. */
  shadow: { color: '#5b6b5c', opacity: 0.3, reach: 26 },
  /** Between the pitch and the first row. */
  apron: '#c4d3b2',
  pitch: {
    /** Grass outside the lines, then the mown stripes in turn. */
    surround: '#3f9a50',
    stripes: ['#4dab5c', '#429f52'] as [string, string],
    lines: 'rgba(255,255,255,0.95)',
  },
  goal: { frame: '#ffffff', net: '#ffffff', netOpacity: 0.35 },

  /** Steps, and the level behind the top row. */
  concrete: '#d6d3c4',
  wall: '#bfc3b5',
  facade: {
    base: '#f1eee2',
    /** The fins, from the top down to the ground. */
    fins: ['rgba(11,92,87,0.18)', 'rgba(14,114,104,0.62)', 'rgba(11,92,87,0.3)'] as [string, string, string],
  },
  roof: { color: '#ffffff', opacity: 0.3 },
  /** The line along the roof's inner edge. */
  roofLight: { color: '#0e7268', opacity: 0.75 },
  led: { base: '#0b5c57', text: '#ffffff' },
  scoreboard: { base: '#0b5c57', text: '#ffffff', clock: '#f0dfb4' },

  /** Seats from afar. Free ones take the colour of their category. */
  seat: { sold: '#c3c6b8', dim: '#dedccf', mine: '#35b5a6', basket: '#063f3b' },
  /** Seats up close, and how the parts of a chair are shaded. */
  chair: { sold: '#a9ad9f', chosen: '#0b5c57', mine: '#35b5a6', backLevel: 1.12, baseLevel: 0.94 },
  /** Signs on a chair: selected, in the basket, booked before. */
  mark: {
    dot: '#ffffff',
    tick: '#ffffff',
    selected: { edge: '#ffffff', gap: '#0b5c57', fill: '#0e7268' },
  },
  rowLabel: { base: 'rgba(255, 255, 255, 0.94)', text: '#152420' },
  /** Laid over the block under the mouse. */
  blockHover: { color: '#0b5c57', opacity: 0.4 },

  crowd: {
    skin: ['#f1c7a5', '#d9a47a', '#b97f56', '#8a5a3b', '#5f3d28'],
    hair: ['#1d1815', '#2c211b', '#4a3527', '#77695c'],
    /** Clothes of the supporters who don't wear their team's colours. */
    neutral: ['#cbd5e1', '#64748b', '#e2e8f0', '#94a3b8'],
    /**
     * How much of their own colour the supporters show. From above they fade into the haze, so
     * that free seats are the only coloured ones; from a seat they are back at full colour. In
     * front of a block they are hidden, to leave the seats clear.
     */
    presence: { stadium: 0.22, block: 0.22, seat: 1 } as Record<ViewMode, number>,
    haze: '#b9beb0',
  },
  referee: '#152420',
  ball: '#ffffff',
};
