import { execFileSync } from 'node:child_process';

/** Runs git in `cwd` without a shell and returns its trimmed output; throws with git's own message. */
export function git(cwd, ...args) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    const message = error.stderr?.trim() || error.message;
    throw new Error(`git ${args[0]} failed: ${message}`, { cause: error });
  }
}
