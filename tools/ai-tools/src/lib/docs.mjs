import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './git.mjs';

const DOCS = 'docs';

/** `D-47.2`, `NF-4.3`, `A-1.16`, `AC-APP-005.9` and `REQ-APP-010`. */
const PREFIX = String.raw`(?:D|A|NF|(?:AC|REQ)-[A-Z]{2,})`;
const ITEM = new RegExp(String.raw`^- \*\*(${PREFIX}-\d+\.\d+)\*\*`);
const SECTION = new RegExp(String.raw`^(#{2,}) (${PREFIX}-\d+)(?=\s|$)`);
/** The same for `git grep`, which reads branches that aren't checked out. */
const DEFINITION = String.raw`^(- \*\*|##+ )(D|A|NF|(AC|REQ)-[A-Z]{2,})-[0-9]+(\.[0-9]+)?`;

/**
 * Every ID that `text` defines: `{ id, line, text }`, where `text` is the whole item or, for a
 * section such as `D-47`, everything up to the next heading of the same level.
 */
export function definitions(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  return lines.flatMap((line, i) => {
    const section = SECTION.exec(line);
    const id = section?.[2] ?? ITEM.exec(line)?.[1];
    if (!id) return [];
    const ends = section
      ? (next) => /^#+ /.test(next) && next.indexOf(' ') <= section[1].length
      : (next) => /^\S/.test(next);
    const length = lines.slice(i + 1).findIndex(ends);
    const own = length < 0 ? lines.slice(i) : lines.slice(i, i + 1 + length);
    return [{ id, line: i + 1, text: own.join('\n').trimEnd() }];
  });
}

/** Every ID that the documents in the working tree of `cwd` define, with its `file`. */
export function readDefinitions(cwd) {
  return readdirSync(join(cwd, DOCS), { recursive: true })
    .map((name) => `${DOCS}/${name.replaceAll('\\', '/')}`)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .flatMap((file) =>
      definitions(readFileSync(join(cwd, file), 'utf8')).map((found) => ({ ...found, file })),
    );
}

/** The definitions of `ids`, in their order. Throws if one isn't there. */
export function show(all, ids) {
  return ids.flatMap((id) => {
    const found = all.filter((definition) => definition.id === id);
    if (!found.length) throw new Error(`No document defines ${id}`);
    return found;
  });
}

/** The IDs that are defined more than once: `[{ id, places }]`. */
export function duplicates(all) {
  return Object.entries(Object.groupBy(all, ({ id }) => id))
    .filter(([, found]) => found.length > 1)
    .map(([id, found]) => ({ id, places: found.map(({ file, line }) => `${file}:${line}`) }));
}

/**
 * The first free ID after `start`, and who has the last one: `{ next, last, where }`. For a section,
 * `D-52` or `AC-APP-010`, that is the next item in it. For a prefix, `D` or `REQ-APP`, it is the
 * next section. `taken` is `[{ id, where }]`.
 */
export function nextId(taken, start) {
  const section = new RegExp(`^${PREFIX}-\\d+$`).test(start);
  if (!section && !new RegExp(`^${PREFIX}$`).test(start)) {
    throw new Error(`Give a section, such as D-52 or AC-APP-010, or a prefix, such as D: ${start}`);
  }
  const separator = section ? '.' : '-';
  let last = null;
  for (const { id, where } of taken) {
    if (!id.startsWith(start + separator)) continue;
    const number = id.slice(start.length + 1).split('.')[0];
    if (!last || Number(number) > Number(last.number)) last = { number, where: [where] };
    else if (Number(number) === Number(last.number) && !last.where.includes(where)) {
      last.where.push(where);
    }
  }
  // Requirements are numbered 001, decisions 1.
  const width = section ? 1 : (last?.number.length ?? (start.includes('-') ? 3 : 1));
  const number = String(Number(last?.number ?? 0) + 1).padStart(width, '0');
  return {
    next: start + separator + number,
    last: last && start + separator + last.number,
    where: last?.where ?? [],
  };
}

/**
 * Every ID that the working tree or a branch on GitHub defines: `[{ id, where }]`. Fetches the
 * branches first, because a plan that isn't merged yet may have taken the next number.
 */
export function takenIds(cwd) {
  git(cwd, 'fetch', '--quiet', '--prune', 'origin', '+refs/heads/*:refs/remotes/origin/*');
  const branches = git(cwd, 'for-each-ref', '--format=%(refname)', 'refs/remotes/origin')
    .split('\n')
    .filter((ref) => ref && ref !== 'refs/remotes/origin/HEAD');
  const own = readDefinitions(cwd).map(({ id }) => ({ id, where: 'your files' }));
  const theirs = branches.flatMap((ref) =>
    git(cwd, 'grep', '-hoE', DEFINITION, ref, '--', DOCS)
      .split('\n')
      .map((line) => ({
        id: line.replace(/^(- \*\*|#+ )/, ''),
        where: ref.slice('refs/remotes/'.length),
      })),
  );
  return [...own, ...theirs];
}
