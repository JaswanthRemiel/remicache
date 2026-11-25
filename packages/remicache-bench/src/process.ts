import { type ChildProcess, spawn } from 'node:child_process';
import { createServer } from 'node:net';

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      s.close(() => {
        resolve(port);
      });
    });
  });
}

export interface ManagedProcess {
  stop(): Promise<void>;
}

/** Starts a helper process and waits until `healthUrl` answers 2xx (or fails with its output). */
export async function startProcess(
  cmd: string,
  args: string[],
  opts: { healthUrl: string; timeoutMs: number; env?: Record<string, string>; cwd?: string },
): Promise<ManagedProcess> {
  const child: ChildProcess = spawn(cmd, args, {
    cwd: opts.cwd,
    env: { ...process.env, ...opts.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const keep = (d: Buffer) => {
    output = (output + d.toString()).slice(-4000);
  };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  // An object (not a let) so TypeScript doesn't narrow it to null across the async loop.
  const state: { exited: number | null } = { exited: null };
  child.on('exit', (code) => {
    state.exited = code ?? -1;
  });
  const stop = () =>
    new Promise<void>((resolve) => {
      if (state.exited !== null) {
        resolve();
        return;
      }
      child.once('exit', () => {
        resolve();
      });
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    });
  const deadline = Date.now() + opts.timeoutMs;
  while (Date.now() < deadline) {
    if (state.exited !== null)
      throw new Error(`${cmd} exited with ${String(state.exited)}:\n${output}`);
    try {
      const res = await fetch(opts.healthUrl);
      if (res.ok) return { stop };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  await stop();
  throw new Error(`${cmd} did not become healthy within ${String(opts.timeoutMs)} ms:\n${output}`);
}
