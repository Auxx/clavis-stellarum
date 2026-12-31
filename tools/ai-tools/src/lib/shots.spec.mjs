import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { otherChromium } from './chromium.mjs';
import { outputFolder, parseStep } from './shots.mjs';

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shots-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('parseStep', () => {
  it.each([
    ['click:pause-toggle', 'click', 'pause-toggle'],
    ['key:Escape', 'key', 'Escape'],
    ['wait:500', 'wait', 500],
    ['skip:60000', 'skip', 60000],
    ['at:0.5,1', 'at', [0.5, 1]],
  ])('reads %s', (text, kind, value) => {
    expect(parseStep(text)).toEqual({ kind, value });
  });

  it.each(['click', 'click:', 'wait:soon', 'skip:soon', 'at:0.5', 'at:300,200', 'at:a,b', 'tap:x'])(
    'refuses %s',
    (text) => {
      expect(() => parseStep(text)).toThrow(`"${text}"`);
    },
  );
});

describe('outputFolder', () => {
  it('takes folders in tmp', () => {
    expect(outputFolder(root, 'tmp/shots')).toBe(join(root, 'tmp/shots'));
  });

  it.each(['src', '../x', 'tmp/../src', tmpdir()])('refuses %s', (path) => {
    expect(() => outputFolder(root, path)).toThrow('is not in tmp/');
  });

  it('refuses a symbolic link on the way', () => {
    mkdirSync(join(root, 'tmp'));
    symlinkSync(tmpdir(), join(root, 'tmp/away'), 'junction');
    expect(() => outputFolder(root, 'tmp/away/x')).toThrow('symbolic link');
  });
});

describe('otherChromium', () => {
  it('gives the one in the folder only when its own is missing', () => {
    const [own, other] = [join(root, 'own'), join(root, 'chromium')];
    expect(otherChromium(own, root)).toBeUndefined();
    writeFileSync(other, '');
    expect(otherChromium(own, root)).toBe(other);
    expect(otherChromium(own, '')).toBeUndefined();
    writeFileSync(own, '');
    expect(otherChromium(own, root)).toBeUndefined();
  });
});
