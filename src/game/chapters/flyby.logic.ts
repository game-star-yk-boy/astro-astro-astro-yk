export const FLYBY_SCIENCE = {
  photos: 'photos',
  radiation: 'radiation',
  sunlight: 'sunlight',
  gravity: 'gravity',
} as const;

export type FlybyScience = typeof FLYBY_SCIENCE[keyof typeof FLYBY_SCIENCE];
export type FlybyPhase = 'briefing' | 'launching' | 'cruise' | 'returning' | 'complete' | 'crashed';

export type FlightControls = {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
};

export type FlightPoint = { x: number; y: number };
export type FlightPlan = {
  fuelLoad: number;
  energyStore: number;
};
export type FlybyState = {
  phase: FlybyPhase;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  fuel: number;
  battery: number;
  science: FlybyScience[];
  doseMsv: number;
  orbitProgress: number;
  orbitAngle: number | null;
  orbitDirection: number;
  path: FlightPoint[];
  message: string;
  crashCause: 'asteroid' | 'moon' | null;
};

export function isFlybyState(value: unknown): value is FlybyState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  const phases: FlybyPhase[] = ['briefing', 'launching', 'cruise', 'returning', 'complete', 'crashed'];
  const sciences = Object.values(FLYBY_SCIENCE);
  return phases.includes(state.phase as FlybyPhase)
    && ['x', 'y', 'vx', 'vy', 'heading', 'fuel', 'battery', 'doseMsv', 'orbitProgress', 'orbitDirection']
      .every((key) => typeof state[key] === 'number' && Number.isFinite(state[key]))
    && (state.orbitAngle === null || (typeof state.orbitAngle === 'number' && Number.isFinite(state.orbitAngle)))
    && Array.isArray(state.science)
    && state.science.every((item) => sciences.includes(item as FlybyScience))
    && Array.isArray(state.path)
    && state.path.every((point) => typeof point === 'object' && point !== null
      && typeof (point as Record<string, unknown>).x === 'number'
      && Number.isFinite((point as Record<string, number>).x)
      && typeof (point as Record<string, unknown>).y === 'number'
      && Number.isFinite((point as Record<string, number>).y))
    && typeof state.message === 'string'
    && (state.crashCause === null || state.crashCause === 'asteroid' || state.crashCause === 'moon');
}

export const FLIGHT_WORLD = {
  width: 1000,
  height: 600,
  earth: { x: 100, y: 55, radius: 64 },
  moon: { x: 790, y: 330, radius: 30 },
} as const;

// Flight-map dimensions in SVG units; the world uses a different aspect ratio.
export const FLYBY_VIEW = { width: 964, height: 92, moonRadius: 28, shipRadius: 3 } as const;
const SCREEN_X_SCALE = FLYBY_VIEW.width / FLIGHT_WORLD.width;
const SCREEN_Y_SCALE = FLYBY_VIEW.height / FLIGHT_WORLD.height;
const MAX_SCREEN_SPEED = 115;

export function flybyScreenSpeed(state: Pick<FlybyState, 'vx' | 'vy'>): number {
  return Math.hypot(state.vx * SCREEN_X_SCALE, state.vy * SCREEN_Y_SCALE);
}

export const FLIGHT_ASTEROIDS = [
  { x: 340, y: 185, radius: 19 },
  { x: 515, y: 420, radius: 24 },
  { x: 635, y: 235, radius: 16 },
  { x: 680, y: 465, radius: 20 },
] as const;

export const DEFAULT_FLIGHT_PLAN: FlightPlan = {
  fuelLoad: 30,
  energyStore: 100,
};

export const FLYBY_SCIENCE_LABELS: Record<FlybyScience, string> = {
  photos: 'Crater photographs',
  radiation: 'Radiation readings',
  sunlight: 'Sunlight readings',
  gravity: 'Lunar gravity reading',
};

export const initialFlybyState: FlybyState = {
  phase: 'briefing',
  x: FLIGHT_WORLD.earth.x,
  y: FLIGHT_WORLD.earth.y + FLIGHT_WORLD.earth.radius,
  vx: 0,
  vy: 0,
  heading: Math.PI / 2,
  fuel: DEFAULT_FLIGHT_PLAN.fuelLoad,
  battery: DEFAULT_FLIGHT_PLAN.energyStore,
  science: [],
  doseMsv: 0,
  orbitProgress: 0,
  orbitAngle: null,
  orbitDirection: 0,
  path: [],
  crashCause: null,
  message: 'Mission Control is ready. Plan your fuel and power, then fly the uncrewed survey rocket with the arrow keys.',
};

const SCIENCE_POWER_COST: Record<FlybyScience, number> = {
  photos: 15,
  radiation: 10,
  sunlight: 10,
  gravity: 8,
};

const distance = (a: FlightPoint, b: FlightPoint): number => Math.hypot(a.x - b.x, a.y - b.y);
const moonDistance = (state: FlybyState): number => distance(state, FLIGHT_WORLD.moon);
function isScienceAvailable(state: FlybyState, science: FlybyScience): boolean {
  const lunarDistance = moonDistance(state);
  switch (science) {
    case FLYBY_SCIENCE.photos:
      return lunarDistance <= 245;
    case FLYBY_SCIENCE.radiation:
      return state.y >= 150;
    case FLYBY_SCIENCE.sunlight:
      return state.y >= 150 && lunarDistance <= 280;
    case FLYBY_SCIENCE.gravity:
      return lunarDistance <= 165;
  }
}

export function launchFlyby(state: FlybyState): FlybyState {
  if (state.phase !== 'briefing') return state;
  return { ...state, phase: 'launching', message: 'Liftoff! Turn with left and right. Hold up / W to fly forward or down / X to reverse. There is no mission clock.' };
}

export function configureFlyby(state: FlybyState, plan: FlightPlan): FlybyState {
  if (state.phase !== 'briefing') return state;
  return {
    ...state,
    fuel: Math.max(0, Math.min(DEFAULT_FLIGHT_PLAN.fuelLoad, plan.fuelLoad)),
    battery: Math.max(0, Math.min(100, plan.energyStore)),
  };
}

function stepFlybyFrame(state: FlybyState, controls: FlightControls, deltaSeconds: number): FlybyState {
  if (!['launching', 'cruise', 'returning'].includes(state.phase)) return state;
  const dt = Math.max(0, Math.min(deltaSeconds, 1 / 60));
  if (dt === 0) return state;

  // The map is wider than it is tall. Compensate for that projection so
  // forward thrust follows the direction of the nose on the screen.
  const turn = Number(controls.left) - Number(controls.right);
  const heading = Math.atan2(
    Math.sin(state.heading + turn * 2.4 * dt),
    Math.cos(state.heading + turn * 2.4 * dt),
  );
  const direction = Number(controls.up) - Number(controls.down);
  const powered = state.fuel > 0 && state.battery > 0;
  const targetSpeed = powered ? direction * MAX_SCREEN_SPEED : 0;
  const targetVx = Math.cos(heading) * targetSpeed / SCREEN_X_SCALE;
  const targetVy = Math.sin(heading) * targetSpeed / SCREEN_Y_SCALE;
  // Smoothly approach the requested velocity, with assisted braking on release.
  const response = 1 - Math.exp(-(direction === 0 || !powered ? 4.5 : 3.5) * dt);
  let vx = state.vx + (targetVx - state.vx) * response;
  let vy = state.vy + (targetVy - state.vy) * response;
  let x = Math.max(0, Math.min(FLIGHT_WORLD.width, state.x + vx * dt));
  let y = Math.max(0, Math.min(FLIGHT_WORLD.height, state.y + vy * dt));
  if ((x === 0 && vx < 0) || (x === FLIGHT_WORLD.width && vx > 0)) vx = 0;
  if ((y === 0 && vy < 0) || (y === FLIGHT_WORLD.height && vy > 0)) vy = 0;
  const phase = state.phase === 'launching' && y >= 150 ? 'cruise' : state.phase;
  const speedFraction = Math.min(1, flybyScreenSpeed({ vx, vy }) / MAX_SCREEN_SPEED);
  const flightState = {
    ...state,
    phase,
    x,
    y,
    vx,
    vy,
    heading,
    fuel: Math.max(0, state.fuel - dt * Math.abs(direction) * Number(powered) * (0.13 + 0.52 * speedFraction)),
    battery: Math.max(0, state.battery - dt * Math.abs(direction) * Number(powered) * 0.2),
  };
  const moonRadius = moonDistance(flightState);
  let orbitProgress = state.orbitProgress;
  let orbitAngle = state.orbitAngle;
  let orbitDirection = state.orbitDirection;
  // Count angular travel in a generous area around the Moon. A short detour
  // pauses the count; reversing unwinds only the distance actually retraced.
  if (moonRadius >= FLIGHT_WORLD.moon.radius + 10 && moonRadius <= 350) {
    const angle = Math.atan2(flightState.y - FLIGHT_WORLD.moon.y, flightState.x - FLIGHT_WORLD.moon.x);
    if (orbitAngle !== null && orbitProgress < Math.PI * 2) {
      const delta = Math.atan2(Math.sin(angle - orbitAngle), Math.cos(angle - orbitAngle));
      if (orbitDirection === 0 && Math.abs(delta) > 0.00001) orbitDirection = Math.sign(delta);
      orbitProgress = Math.max(0, Math.min(Math.PI * 2, orbitProgress + delta * orbitDirection));
      if (orbitProgress === 0) orbitDirection = 0;
    }
    orbitAngle = angle;
  } else {
    // Do not credit an unobserved shortcut when the ship re-enters the area.
    orbitAngle = null;
  }
  Object.assign(flightState, { orbitProgress, orbitAngle, orbitDirection });
  const eligible = orbitProgress >= Math.PI * 2;
  const returnedToEarth = eligible
    && distance(flightState, FLIGHT_WORLD.earth) <= FLIGHT_WORLD.earth.radius;
  // Collision radius follows the visible rock silhouette, with a small buffer for the ship hull.
  const asteroid = FLIGHT_ASTEROIDS.find((rock) => distance(flightState, rock) < rock.radius * 0.65 + 5);
  const moonScreenDistance = Math.hypot(
    (flightState.x - FLIGHT_WORLD.moon.x) * SCREEN_X_SCALE,
    (flightState.y - FLIGHT_WORLD.moon.y) * SCREEN_Y_SCALE,
  );
  const collision = moonScreenDistance <= FLYBY_VIEW.moonRadius + FLYBY_VIEW.shipRadius || Boolean(asteroid);
  const path = flightState.path;
  const lastPoint = path[path.length - 1];
  const nextPath = !lastPoint || distance(lastPoint, flightState) >= 12
    ? [...path, { x, y }].slice(-50)
    : path;

  return {
    ...flightState,
    crashCause: asteroid ? 'asteroid' : collision ? 'moon' : null,
    phase: collision ? 'crashed' : returnedToEarth ? 'complete' : eligible ? 'returning' : flightState.phase,
    path: nextPath,
    message: collision
      ? asteroid ? 'Asteroid collision! Restart and steer around the space rocks.' : 'The spacecraft hit the Moon. Restart the flight and try a wider approach.'
      : returnedToEarth
        ? 'You successfully completed the mission.'
        : flightState.science.length === 4 && !eligible
          ? 'Science complete. Fly around the Moon once, then return to Earth.'
          : eligible
          ? 'Moon circuit complete! Fly back to Earth.'
          : state.message,
  };
}

export function stepFlyby(state: FlybyState, controls: FlightControls, deltaSeconds: number): FlybyState {
  const total = Math.max(0, Math.min(deltaSeconds, 0.25));
  if (total === 0) return state;
  const frames = Math.max(1, Math.ceil(total / (1 / 60)));
  const dt = total / frames;
  let next = state;
  for (let frame = 0; frame < frames; frame += 1) next = stepFlybyFrame(next, controls, dt);
  return next;
}

export function collectFlybyScience(state: FlybyState, science: FlybyScience): FlybyState {
  if (!['launching', 'cruise', 'returning'].includes(state.phase) || state.science.includes(science)) return state;
  if (!isScienceAvailable(state, science)) {
    const hint = science === FLYBY_SCIENCE.gravity || science === FLYBY_SCIENCE.photos
      ? 'Fly closer to the Moon first.'
      : 'Climb above the atmosphere first.';
    return { ...state, message: `${FLYBY_SCIENCE_LABELS[science]} unavailable here. ${hint}` };
  }
  if (state.battery < SCIENCE_POWER_COST[science]) return { ...state, message: 'Battery reserve is too low for that instrument. Save power before the next science job.' };

  const result: Record<FlybyScience, string> = {
    photos: 'Moon camera captured a detailed picture of the cratered surface.',
    radiation: 'Radiation sensor records about 1 mSv per day near the Moon.',
    sunlight: 'Solar sensor records about 1,361 W/m² of sunlight near the Moon.',
    gravity: 'Gravity sensor measures about 1.62 m/s² — roughly one-sixth of Earth gravity.',
  };
  const scienceList = [...state.science, science];
  const updated = {
    ...state,
    science: scienceList,
    battery: state.battery - SCIENCE_POWER_COST[science],
    doseMsv: state.doseMsv + (science === FLYBY_SCIENCE.radiation ? 1 : 0),
    message: result[science],
  };
  return scienceList.length === 4 && state.phase !== 'returning'
    ? { ...updated, message: 'Science complete. Fly around the Moon once, then return to Earth.' }
    : updated;
}

export function restartFlyby(): FlybyState {
  return { ...initialFlybyState };
}
