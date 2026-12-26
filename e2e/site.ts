import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { execFileSync } from 'node:child_process';

const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** A copy of the built game on a server of its own, which can go away and get a new version. */
export class Site {
  private readonly folder = mkdtempSync(join(tmpdir(), 'site-'));
  /** Files that the site doesn't answer for until `letGo`. */
  private held: RegExp | undefined;
  private readonly waiting: (() => void)[] = [];
  private readonly server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const path = normalize(join(this.folder, pathname === '/' ? 'index.html' : pathname));
    let content: Buffer;
    try {
      if (!path.startsWith(this.folder)) throw new Error('outside the site');
      content = readFileSync(path);
    } catch {
      response.writeHead(404).end();
      return;
    }
    if (this.held?.test(pathname)) {
      this.waiting.push(() => response.end(content));
      return;
    }
    // As in netlify.toml.
    const kept = /\.(js|css)$|^\/media\//.test(pathname) && pathname !== '/service-worker.js';
    response
      .writeHead(200, {
        'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
        'Cache-Control': kept ? 'public, max-age=31536000, immutable' : 'no-cache',
      })
      .end(content);
  });

  static async open(): Promise<Site> {
    const site = new Site();
    cpSync('dist/clavis-stellarum/browser', site.folder, { recursive: true });
    await site.listen(0);
    return site;
  }

  get url(): string {
    return `http://localhost:${this.port}`;
  }

  private port = 0;

  private async listen(port: number): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject).listen(port, 'localhost', resolve);
    });
    this.port = (this.server.address() as AddressInfo).port;
  }

  /** Keeps those who ask for these files waiting, as on a slow connection. */
  hold(files: RegExp): void {
    this.held = files;
  }

  letGo(): void {
    this.held = undefined;
    for (const answer of this.waiting.splice(0)) answer();
  }

  /** Nobody can reach the site any more, as without a connection. */
  async disconnect(): Promise<void> {
    const closed = new Promise((resolve) => this.server.close(resolve));
    this.server.closeAllConnections();
    await closed;
  }

  /**
   * Puts another version in place of this one, as a second build would. Its main script has another
   * name, and the one before is gone. The page's title tells which one runs.
   */
  release(title: string): void {
    const page = join(this.folder, 'index.html');
    const html = readFileSync(page, 'utf8');
    const main = /main-\w+\.js/.exec(html)?.[0];
    if (!main) throw new Error('The page has no main script');
    const next = `main-${title.toUpperCase().padEnd(8, 'X')}.js`;
    renameSync(join(this.folder, main), join(this.folder, next));
    const renamed = html
      .replaceAll(main, next)
      .replace(/<title>.*<\/title>/, `<title>${title}</title>`);
    writeFileSync(page, renamed);
    execFileSync(process.execPath, ['tools/build/service-worker.mjs', this.folder]);
  }

  async remove(): Promise<void> {
    if (this.server.listening) await this.disconnect();
    rmSync(this.folder, { recursive: true, force: true });
  }
}
