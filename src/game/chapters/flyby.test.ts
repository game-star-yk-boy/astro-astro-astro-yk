import { describe, expect, it } from 'vitest';
import {
  FLIGHT_ASTEROIDS,
  FLIGHT_WORLD,
  FLYBY_VIEW,
  flybyScreenSpeed,
  FLYBY_SCIENCE,
  type FlybyState,
  collectFlybyScience,
  configureFlyby,
  initialFlybyState,
  isFlybyState,
  launchFlyby,
  stepFlyby,
} from './flyby.logic';

const idle = { left: false, right: false, up: false, down: false };

describe('piloted Moon flyby mission', () => {
  it('accepts a saved flight and rejects non-finite checkpoint values', () => {
    expect(isFlybyState(initialFlybyState)).toBe(true);
    expect(isFlybyState({ ...initialFlybyState, x: Number.NaN })).toBe(false);
  });

  it('launches with continuous thruster control and moves the ship from the pad', () => {
    let state = launchFlyby(initialFlybyState);
    for (let frame = 0; frame < 60; frame += 1) {
      state = stepFlyby(state, { ...idle, up: true }, 0.05);
    }

    expect(state.y).toBeGreaterThan(initialFlybyState.y);
    expect(state.phase).toBe('cruise');
    expect(state.fuel).toBeLessThan(initialFlybyState.fuel);
    expect(state.path.length).toBeGreaterThan(1);
  });

  it('turns in place without using fuel or power', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 100 };
    const right = stepFlyby(start, { ...idle, right: true }, 0.25);
    const left = stepFlyby(start, { ...idle, left: true }, 0.25);
    expect(right.heading).toBeLessThan(start.heading);
    expect(left.heading).toBeGreaterThan(start.heading);
    expect(right.x).toBeCloseTo(start.x);
    expect(right.y).toBeCloseTo(start.y);
    expect(right.fuel).toBe(start.fuel);
    expect(right.battery).toBe(start.battery);
  });

  it('thrusts forward and backward relative to its heading, even while drifting', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 100, heading: 0 };
    const forward = stepFlyby(start, { ...idle, up: true }, 0.2);
    const reverse = stepFlyby(start, { ...idle, down: true }, 0.2);
    expect(forward.x).toBeGreaterThan(start.x);
    expect(reverse.x).toBeLessThan(start.x);
    expect(forward.heading).toBe(0);
    expect(reverse.heading).toBe(0);
    const drifting = stepFlyby({ ...start, vx: 0, vy: 20 }, idle, 0.2);
    expect(drifting.heading).toBe(0);
  });

  it('can turn and thrust at the same time', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 100 };
    const state = stepFlyby(start, { ...idle, up: true, right: true }, 0.25);
    expect(state.heading).toBeLessThan(start.heading);
    expect(state.x).toBeGreaterThan(start.x);
    expect(state.y).toBeGreaterThan(start.y);
  });

  it('keeps the trajectory stable across equivalent frame durations', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 100 };
    const oneStep = stepFlyby(start, { ...idle, up: true }, 0.1);
    let manySteps: FlybyState = start;
    for (let i = 0; i < 6; i += 1) manySteps = stepFlyby(manySteps, { ...idle, up: true }, 1 / 60);
    expect(oneStep.x).toBeCloseTo(manySteps.x, 3);
    expect(oneStep.y).toBeCloseTo(manySteps.y, 3);
    expect(oneStep.vy).toBeCloseTo(manySteps.vy, 3);
  });

  it('moves equally fast across the screen in every direction', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 300 };
    const right = stepFlyby({ ...start, heading: 0 }, { ...idle, up: true }, 0.2);
    const up = stepFlyby({ ...start, heading: Math.PI / 2 }, { ...idle, up: true }, 0.2);
    const down = stepFlyby({ ...start, heading: -Math.PI / 2 }, { ...idle, up: true }, 0.2);
    expect(flybyScreenSpeed(up)).toBeCloseTo(flybyScreenSpeed(right), 5);
    expect(flybyScreenSpeed(down)).toBeCloseTo(flybyScreenSpeed(right), 5);
    expect((up.y - start.y) * FLYBY_VIEW.height / FLIGHT_WORLD.height)
      .toBeCloseTo((right.x - start.x) * FLYBY_VIEW.width / FLIGHT_WORLD.width, 5);
  });

  it('uses more fuel while thrusting at a higher speed', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 300, heading: 0 };
    const slow = stepFlyby(start, { ...idle, up: true }, 1 / 60);
    const fast = stepFlyby({ ...start, vx: 115 * FLIGHT_WORLD.width / FLYBY_VIEW.width }, { ...idle, up: true }, 1 / 60);
    expect(start.fuel - fast.fuel).toBeGreaterThan(start.fuel - slow.fuel);
    expect(stepFlyby(start, idle, 0.1).fuel).toBe(start.fuel);
  });

  it('detects the Moon at every visible edge but allows a close miss', () => {
    const sx = FLYBY_VIEW.width / FLIGHT_WORLD.width;
    const sy = FLYBY_VIEW.height / FLIGHT_WORLD.height;
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const };
    for (const [x, y] of [[30 / sx, 0], [-30 / sx, 0], [0, 30 / sy], [0, -30 / sy]]) {
      const hit = stepFlyby({ ...start, x: FLIGHT_WORLD.moon.x + x, y: FLIGHT_WORLD.moon.y + y }, idle, 1 / 60);
      expect(hit.phase).toBe('crashed');
      expect(hit.crashCause).toBe('moon');
    }
    const miss = stepFlyby({ ...start, x: FLIGHT_WORLD.moon.x + 33 / sx, y: FLIGHT_WORLD.moon.y }, idle, 1 / 60);
    expect(miss.phase).toBe('cruise');
  });

  it('auto-brakes the spacecraft when the player releases the thrusters', () => {
    let coasting: FlybyState = {
      ...launchFlyby(initialFlybyState),
      phase: 'cruise',
      x: 450,
      y: 100,
      vx: 25,
      vy: 0,
    };
    for (let frame = 0; frame < 10; frame += 1) {
      coasting = stepFlyby(coasting, idle, 0.075);
    }

    expect(Math.hypot(coasting.vx, coasting.vy)).toBeLessThan(12);
  });

  it('completes on entering Earth after a full circuit, without a speed or science requirement', () => {
    const state: FlybyState = {
      ...launchFlyby(initialFlybyState), phase: 'cruise',
      x: FLIGHT_WORLD.earth.x + FLIGHT_WORLD.earth.radius - 1,
      y: FLIGHT_WORLD.earth.y, vx: -100, orbitProgress: Math.PI * 2,
    };
    const landed = stepFlyby(state, idle, 1 / 60);
    expect(landed.phase).toBe('complete');
    expect(landed.science).toHaveLength(0);
    const early = stepFlyby({ ...state, orbitProgress: Math.PI }, idle, 1 / 60);
    expect(early.phase).not.toBe('complete');
  });

  it('keeps science optional and starts the return as soon as the circuit is complete', () => {
    const state: FlybyState = { ...launchFlyby(initialFlybyState), phase: 'cruise',
      x: FLIGHT_WORLD.moon.x + 120, y: FLIGHT_WORLD.moon.y, orbitProgress: Math.PI * 2 };
    const returning = stepFlyby(state, idle, 1 / 60);
    expect(returning.phase).toBe('returning');
    expect(collectFlybyScience(returning, FLYBY_SCIENCE.photos).science).toContain(FLYBY_SCIENCE.photos);
  });

  it('keeps most progress when a pilot makes a small correction in reverse', () => {
    const state: FlybyState = {
      ...launchFlyby(initialFlybyState), phase: 'cruise',
      x: FLIGHT_WORLD.moon.x + 140, y: FLIGHT_WORLD.moon.y,
      vx: 0, vy: -40, orbitProgress: 1.2, orbitAngle: 0.02, orbitDirection: 1,
    };
    const corrected = stepFlyby(state, idle, 1 / 60);
    expect(corrected.orbitProgress).toBeGreaterThan(1);
    expect(corrected.orbitProgress).toBeLessThan(1.2);
  });

  it('preserves progress on a detour and resumes without counting a shortcut', () => {
    const state: FlybyState = {
      ...launchFlyby(initialFlybyState), phase: 'cruise',
      x: FLIGHT_WORLD.moon.x - 360, y: FLIGHT_WORLD.moon.y,
      orbitProgress: 2, orbitAngle: 0, orbitDirection: 1,
    };
    const outside = stepFlyby(state, idle, 1 / 60);
    expect(outside.orbitProgress).toBe(2);
    expect(outside.orbitAngle).toBeNull();
    const reentered = stepFlyby({ ...outside, x: FLIGHT_WORLD.moon.x - 200 }, idle, 1 / 60);
    expect(reentered.orbitProgress).toBe(2);
  });

  it('counts slow flight around the Moon without demanding a fixed route', () => {
    let state: FlybyState = {
      ...launchFlyby(initialFlybyState), phase: 'cruise',
      x: FLIGHT_WORLD.moon.x - 160, y: FLIGHT_WORLD.moon.y,
      orbitProgress: 0, orbitAngle: null, orbitDirection: 0,
    };
    // Fly a wide rectangular circuit without approaching the visible Moon.
    let previous = { x: 600, y: 330 };
    const waypoints = [{ x: 600, y: 570 }, { x: 950, y: 570 },
      { x: 950, y: 90 }, { x: 600, y: 90 }, { x: 600, y: 570 }];
    for (const point of waypoints) {
      for (let i = 1; i <= 300; i += 1) {
        state = stepFlyby({ ...state, x: previous.x + (point.x - previous.x) * i / 300,
          y: previous.y + (point.y - previous.y) * i / 300, vx: 0, vy: 0 }, idle, 1 / 60);
        expect(state.phase).not.toBe('crashed');
      }
      previous = point;
    }
    expect(state.orbitProgress).toBeCloseTo(Math.PI * 2, 5);
    expect(state.phase).toBe('returning');
    state = stepFlyby({ ...state, x: FLIGHT_WORLD.earth.x, y: FLIGHT_WORLD.earth.y, vx: 0, vy: 0 }, idle, 1 / 60);
    expect(state.phase).toBe('complete');
  });

  it('can fly a complete mission using the rebuilt steering and thrusters', () => {
    let state = launchFlyby(initialFlybyState);
    const flyTo = (x: number, y: number): void => {
      for (let frame = 0; frame < 3000; frame += 1) {
        if (state.phase === 'complete') return;
        const dx = x - state.x;
        const dy = y - state.y;
        if (Math.hypot(dx, dy) < 9) return;
        const target = Math.atan2(dy * 92 / FLIGHT_WORLD.height, dx * 964 / FLIGHT_WORLD.width);
        const turn = Math.atan2(Math.sin(target - state.heading), Math.cos(target - state.heading));
        state = stepFlyby(state, { left: turn > 0.08, right: turn < -0.08,
          up: Math.abs(turn) < 0.25, down: false }, 0.05);
        if (state.phase === 'crashed') throw new Error(`Crashed at ${state.x}, ${state.y}`);
      }
      throw new Error(`Could not reach ${x}, ${y} from ${state.x}, ${state.y}`);
    };
    flyTo(250, 300);
    flyTo(540, 340);
    flyTo(650, 330);
    for (const science of Object.values(FLYBY_SCIENCE)) state = collectFlybyScience(state, science);
    expect(state.science).toHaveLength(4);
    flyTo(600, 330);
    for (const point of [[600, 570], [950, 570], [950, 90], [600, 90], [600, 570]]) {
      flyTo(point[0], point[1]);
      if (state.phase === 'returning') break;
    }
    expect(state.phase).toBe('returning');
    flyTo(540, 340);
    flyTo(250, 300);
    // Entering Earth after the circuit completes the mission.
    flyTo(100, 90);
    for (let i = 0; i < 30 && state.phase !== 'complete'; i += 1) state = stepFlyby(state, idle, 0.05);
    expect(state.phase).toBe('complete');
  });

  it('blocks instrument readings until the spacecraft reaches the required location', () => {
    const state = launchFlyby(initialFlybyState);
    const blocked = collectFlybyScience(state, FLYBY_SCIENCE.gravity);
    expect(blocked.science).toHaveLength(0);
    expect(blocked.message).toContain('Fly closer to the Moon');
  });

  it('detects an asteroid hit and identifies the cause', () => {
    const rock = FLIGHT_ASTEROIDS[0];
    const hit = stepFlyby({ ...launchFlyby(initialFlybyState), phase: 'cruise', x: rock.x, y: rock.y }, idle, 0.01);
    expect(hit.phase).toBe('crashed');
    expect(hit.crashCause).toBe('asteroid');
  });

  it('does not register an asteroid hit when the rocket only passes nearby', () => {
    const rock = FLIGHT_ASTEROIDS[0];
    const nearMiss = {
      ...launchFlyby(initialFlybyState),
      phase: 'cruise' as const,
      x: rock.x - 24,
      y: rock.y,
      vx: 0,
      vy: 0,
    };
    expect(stepFlyby(nearMiss, idle, 0.01).phase).toBe('cruise');
  });

  it('responds immediately and stops thrust when fuel or power runs out', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const, x: 450, y: 100 };
    const moving = stepFlyby(start, { ...idle, up: true }, 0.1);
    expect(moving.y).toBeGreaterThan(start.y);
    expect(moving.fuel).toBeLessThan(start.fuel);
    expect(moving.battery).toBeLessThan(start.battery);
    for (const plan of [{ fuelLoad: 0, energyStore: 100 }, { fuelLoad: 100, energyStore: 0 }]) {
      const empty = launchFlyby(configureFlyby(initialFlybyState, plan));
      const after = stepFlyby(empty, { ...idle, up: true }, 0.2);
      expect(after.x).toBeCloseTo(empty.x);
      expect(after.y).toBeCloseTo(empty.y);
    }
  });

  it('follows its visible nose on the compressed flight map', () => {
    const start = { ...launchFlyby(initialFlybyState), phase: 'cruise' as const,
      x: 450, y: 100, heading: Math.PI / 4 };
    const state = stepFlyby(start, { ...idle, up: true }, 0.2);
    const screenDx = (state.x - start.x) * 964 / FLIGHT_WORLD.width;
    const screenDy = (state.y - start.y) * 92 / FLIGHT_WORLD.height;
    expect(screenDx).toBeCloseTo(screenDy, 5);
  });

  it('holds position near Earth when controls are released', () => {
    const start = launchFlyby(initialFlybyState);
    let state: FlybyState = start;
    for (let i = 0; i < 30; i += 1) state = stepFlyby(state, idle, 0.1);
    expect(state.x).toBeCloseTo(start.x);
    expect(state.y).toBeCloseTo(start.y);
  });

  it('spends battery on science but never drains it while waiting', () => {
    const nearMoon = {
      ...launchFlyby(initialFlybyState),
      phase: 'cruise' as const,
      x: FLIGHT_WORLD.moon.x + 120,
      y: FLIGHT_WORLD.moon.y,
      battery: 20,
    };
    const measured = collectFlybyScience(nearMoon, FLYBY_SCIENCE.photos);
    expect(measured.battery).toBe(5);

    let waiting: FlybyState = nearMoon;
    for (let frame = 0; frame < 60; frame += 1) {
      waiting = stepFlyby(waiting, idle, 0.08);
    }
    expect(waiting.battery).toBe(nearMoon.battery);
  });

  it('keeps the flight available past the former mission-time limit', () => {
    let state: FlybyState = {
      ...launchFlyby(initialFlybyState),
      phase: 'cruise',
      x: 400,
      y: 100,
    };
    for (let frame = 0; frame < 600; frame += 1) {
      state = stepFlyby(state, idle, 0.08);
    }

    expect(state.phase).toBe('cruise');
    expect(state.battery).toBe(initialFlybyState.battery);
  });
});
