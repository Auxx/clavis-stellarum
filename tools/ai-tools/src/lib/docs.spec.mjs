import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { definitions, duplicates, nextId, readDefinitions, show, takenIds } from './docs.mjs';
import { git } from './git.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');

const TEXT = [
  '# Decisions',
  '',
  '## D-1 Product',
  '',
  '- **D-1.1** One line,',
  '  and another (D-2.1).',
  '',
  '  A second paragraph.',
  '- **D-1.2** Two.',
  '',
  '### Details',
  '',
  'More.',
  '',
  '## D-2 Setting',
  '',
  '- **D-2.1** Three.',
].join('\n');
const at = (where, ...ids) => ids.map((id) => ({ id, where }));

describe('definitions', () => {
  it('reads whole items and sections, with Windows line breaks too', () => {
    const expected = [
      ['D-1', 3, TEXT.split('\n').slice(2, 13).join('\n')],
      ['D-1.1', 5, '- **D-1.1** One line,\n  and another (D-2.1).\n\n  A second paragraph.'],
      ['D-1.2', 9, '- **D-1.2** Two.'],
      ['D-2', 15, '## D-2 Setting\n\n- **D-2.1** Three.'],
      ['D-2.1', 17, '- **D-2.1** Three.'],
    ];
    for (const text of [TEXT, TEXT.replaceAll('\n', '\r\n')]) {
      expect(definitions(text).map(({ id, line, text: own }) => [id, line, own])).toEqual(expected);
    }
  });

  it('knows every kind of ID', () => {
    const text = '## REQ-APP-010 A\n- **AC-APP-010.2** B\n## NF-4 C\n- **A-1.16** D';
    expect(definitions(text).map(({ id }) => id)).toEqual([
      'REQ-APP-010',
      'AC-APP-010.2',
      'NF-4',
      'A-1.16',
    ]);
  });
});

it('shows IDs in the order asked for, and throws for one that is not there', () => {
  const all = definitions(TEXT);
  expect(show(all, ['D-2.1', 'D-1.2']).map(({ id }) => id)).toEqual(['D-2.1', 'D-1.2']);
  expect(() => show(all, ['D-1.20'])).toThrow('No document defines D-1.20');
});

it('finds IDs that are defined twice', () => {
  const all = [...definitions(TEXT), { id: 'D-1.2', line: 4, file: 'b.md' }].map((found) => ({
    file: 'a.md',
    ...found,
  }));
  expect(duplicates(all)).toEqual([{ id: 'D-1.2', places: ['a.md:9', 'b.md:4'] }]);
});

describe('nextId', () => {
  const taken = [
    ...at('mine', 'D-5', 'D-5.9', 'D-5.10', 'D-51.20', 'REQ-APP-009', 'AC-APP-009.1'),
    ...at('plan', 'D-5.10', 'D-6'),
  ];

  it.each([
    ['D-5', 'D-5.11', 'D-5.10', ['mine', 'plan']],
    ['D', 'D-52', 'D-51', ['mine']],
    ['D-6', 'D-6.1', null, []],
    ['REQ-APP', 'REQ-APP-010', 'REQ-APP-009', ['mine']],
    ['REQ-NEW', 'REQ-NEW-001', null, []],
    ['AC-APP-009', 'AC-APP-009.2', 'AC-APP-009.1', ['mine']],
  ])('after %s comes %s', (start, next, last, where) => {
    expect(nextId(taken, start)).toEqual({ next, last, where });
  });

  it.each(['D-5.1', 'X', 'REQ'])('refuses %s', (start) => {
    expect(() => nextId(taken, start)).toThrow('Give a section');
  });
});

describe('takenIds', () => {
  let folder;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'docs-'));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it('counts branches on GitHub that are not merged, and the files here', () => {
    const [remote, other, cwd] = ['remote', 'other', 'cwd'].map((name) => join(folder, name));
    git(folder, 'init', '--quiet', '--bare', '-b', 'master', remote);
    const write = (clone, text) => writeFileSync(join(clone, 'docs/d.md'), text);
    const push = (branch) => {
      git(other, 'add', '.');
      git(other, '-c', 'user.name=A', '-c', 'user.email=a@b.c', 'commit', '-qm', 'x');
      git(other, 'push', '--quiet', 'origin', `HEAD:${branch}`);
    };
    git(folder, 'clone', '--quiet', remote, other);
    mkdirSync(join(other, 'docs'));
    write(other, '## D-1 A\n\n- **D-1.1** B\n');
    push('master');
    git(folder, 'clone', '--quiet', remote, cwd);
    write(other, '## D-1 A\n\n- **D-1.2** C\n');
    push('plan-0.1.0-01');
    write(cwd, '## D-1 A\n\n- **D-1.3** D\n');

    expect(takenIds(cwd)).toEqual([
      ...at('your files', 'D-1', 'D-1.3'),
      ...at('origin/master', 'D-1', 'D-1.1'),
      ...at('origin/plan-0.1.0-01', 'D-1', 'D-1.2'),
    ]);
  });
});

it('every ID in this repository is defined once', () => {
  const all = readDefinitions(ROOT);
  expect(all.length).toBeGreaterThan(100);
  expect(duplicates(all)).toEqual([]);
});
