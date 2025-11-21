import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { eachValueFrom } from 'rxjs-for-await';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 1. INLINE POLYFILL (Required for Zypher)
if (!globalThis.Deno) {
  class DenoError extends Error { constructor(msg) { super(msg); this.name = this.constructor.name; } }
  class NotFound extends DenoError {}
  class PermissionDenied extends DenoError {}
  class AlreadyExists extends DenoError {}

  globalThis.Deno = {
    errors: { NotFound, PermissionDenied, AlreadyExists },
    cwd: () => process.cwd(),
    env: {
      get: (key) => process.env[key],
      toObject: () => process.env,
      set: (key, val) => { process.env[key] = val; },
    },
    version: { deno: '1.45.0' },
    build: { os: process.platform === 'win32' ? 'windows' : 'linux', arch: 'x64' },
    args: [],
    mainModule: process.argv[1] || 'main.js',
    exit: (code) => process.exit(code),
    osRelease: () => os.release(),
    hostname: () => os.hostname(),
    systemMemoryInfo: () => ({ free: os.freemem(), total: os.totalmem(), available: os.freemem() }),
    readTextFile: async (p) => { try { return await fs.readFile(p, 'utf-8'); } catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } },
    writeTextFile: async (p, c) => { await fs.mkdir(path.dirname(p), { recursive: true }); return await fs.writeFile(p, c); },
    mkdir: async (p, o) => { try { return await fs.mkdir(p, o); } catch (e) { if (e.code === 'EEXIST') throw new AlreadyExists(p); throw e; } },
    stat: async (p) => { try { return await fs.stat(p); } catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } },
    lstat: async (p) => { try { return await fs.lstat(p); } catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } },
    remove: async (p, o) => fs.rm(p, { recursive: o?.recursive, force: true }),
    realPath: async (p) => fs.realpath(p),
  };
}

export async function POST(req) {
  try {
    // 2. Dynamic Import
    const { ZypherAgent, createZypherContext, AnthropicModelProvider } = await import('@corespeed/zypher');

    // 3. Get Key from Environment Variable
    const rawKey = process.env.ANTHROPIC_API_KEY;

    if (!rawKey) {
      return NextResponse.json({ error: "Missing ANTHROPIC_API_KEY in .env.local" }, { status: 500 });
    }

    // Clean the key just in case
    const apiKey = rawKey.trim();

    const { prompt } = await req.json();
    console.log(`🚀 Starting Agent. Key starts with: ${apiKey.substring(0, 15)}...`);

    // 4. Init Agent
    const context = await createZypherContext(process.cwd());
    const modelProvider = new AnthropicModelProvider({
      apiKey: apiKey,
      model: "claude-3-5-sonnet-20240620"
    });

    const agent = new ZypherAgent(context, modelProvider);

    // 5. Stream
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const event$ = agent.runTask(prompt);
          for await (const event of eachValueFrom(event$)) {
            const chunk = JSON.stringify(event) + '\n';
            controller.enqueue(new TextEncoder().encode(chunk));
          }
          controller.close();
        } catch (err) {
          console.error("Stream Error:", err);
          const errChunk = JSON.stringify({ type: 'error', content: err.message }) + '\n';
          controller.enqueue(new TextEncoder().encode(errChunk));
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });

  } catch (error) {
    console.error("❌ Server Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}