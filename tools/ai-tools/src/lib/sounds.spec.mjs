import { describe, expect, it } from 'vitest';
import { checkLoudness, loudness, prepare, trim } from './sounds.mjs';

const RATE = 1000;
/** Silence, `length` samples at `level`, and silence again. */
const block = (length, level, silence = 0) =>
  Float32Array.from({ length: length + 2 * silence }, (_, at) =>
    at < silence || at >= silence + length ? 0 : level,
  );

describe('loudness', () => {
  it('is that of the loudest 50 ms, wherever they are', () => {
    expect(loudness(block(50, 0.5, 200), RATE)).toBeCloseTo(0.5);
    expect(loudness(block(500, -0.5, 200), RATE)).toBeCloseTo(0.5);
  });

  it('is lower for a sound that is shorter than that, however little is around it', () => {
    expect(loudness(block(25, 1, 200), RATE)).toBeCloseTo(Math.SQRT1_2);
    expect(loudness(block(25, 1), RATE)).toBeCloseTo(Math.SQRT1_2);
  });
});

describe('trim', () => {
  it('leaves out the silence around a sound, but not within it', () => {
    const sound = Float32Array.from([0, 0, 0.5, 0, -0.5, 0.0001, 0]);
    expect([...trim(sound)]).toEqual([0.5, 0, -0.5]);
  });

  it('refuses silence', () => {
    expect(() => trim(new Float32Array(10))).toThrow('silent');
  });
});

describe('prepare', () => {
  it('trims a sound and makes it as loud as asked', () => {
    const sound = prepare(block(100, 0.5, 30), RATE, 0.1);
    expect(sound).toHaveLength(100);
    expect(loudness(sound, RATE)).toBeCloseTo(0.1);
  });

  it('refuses a loudness that would distort', () => {
    expect(() => prepare(block(5, 0.1, 5), RATE, 0.5)).toThrow('distort');
  });

  it('refuses a sound that the recording cuts off', () => {
    expect(() => prepare(block(100, 0.5), RATE, 0.1)).toThrow('longer');
  });
});

describe('checkLoudness', () => {
  it('lets a file be up to 1 dB louder or quieter', () => {
    expect(() => checkLoudness('alert', 0.11, 0.1)).not.toThrow();
    expect(() => checkLoudness('alert', 0.09, 0.1)).not.toThrow();
  });

  it('refuses one that is farther off', () => {
    expect(() => checkLoudness('alert', 0.113, 0.1)).toThrow('alert');
    expect(() => checkLoudness('alert', 0.088, 0.1)).toThrow('alert');
  });
});
