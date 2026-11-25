import { describe, expect, it } from 'vitest';
import { freePort, startProcess } from './process.js';

describe('startProcess', () => {
  it('waits for the health URL, then stops the process', async () => {
    const port = await freePort();
    const code = `require('http').createServer((q, s) => s.end('ok')).listen(${String(port)}, '127.0.0.1')`;
    const p = await startProcess(process.execPath, ['-e', code], {
      healthUrl: `http://127.0.0.1:${String(port)}/`,
      timeoutMs: 10_000,
    });
    await p.stop();
    await expect(fetch(`http://127.0.0.1:${String(port)}/`)).rejects.toThrow();
  });

  it('fails fast with the output when the process exits early', async () => {
    await expect(
      startProcess(process.execPath, ['-e', "console.error('boom'); process.exit(3)"], {
        healthUrl: 'http://127.0.0.1:1/',
        timeoutMs: 10_000,
      }),
    ).rejects.toThrow(/exited with 3:\s+boom/);
  });
});
