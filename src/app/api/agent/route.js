import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { eachValueFrom } from 'rxjs-for-await';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// --- VERCEL FIX: FORCE HOME DIRECTORY TO /tmp ---
// Vercel এ হোম ডিরেক্টরি থাকে না, তাই আমরা টেম্পোরারি ফোল্ডার ব্যবহার করব
const TEMP_DIR = '/tmp';
if (!process.env.HOME) {
    process.env.HOME = TEMP_DIR;
}

// 1. INLINE POLYFILL (Updated for Vercel)
if (!globalThis.Deno) {
  class DenoError extends Error { constructor(msg) { super(msg); this.name = this.constructor.name; } }
  class NotFound extends DenoError {}
  class PermissionDenied extends DenoError {}
  class AlreadyExists extends DenoError {}

  globalThis.Deno = {
    errors: { NotFound, PermissionDenied, AlreadyExists },
    // Vercel এ cwd কাজ নাও করতে পারে, তাই আমরা /tmp ব্যবহার করব যদি সমস্যা হয়
    cwd: () => process.cwd(), 
    env: {
      get: (key) => {
        // লাইব্রেরি যদি HOME খোঁজে, তাকে /tmp ধরিয়ে দিব
        if (key === 'HOME') return TEMP_DIR;
        return process.env[key];
      },
      toObject: () => ({ ...process.env, HOME: TEMP_DIR }),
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
    
    // File System Wrappers (Updated for Vercel Paths)
    readTextFile: async (p) => { 
        try { return await fs.readFile(p, 'utf-8'); } 
        catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } 
    },
    writeTextFile: async (p, c) => { 
        // Vercel এ শুধুমাত্র /tmp তে লেখা যায়। পাথ যদি অন্য কোথাও হয়, রিডাইরেক্ট করা ভালো
        // তবে Zypher যদি সঠিক কনফিগারেশন পায়, সে নিজেই হ্যান্ডেল করবে।
        await fs.mkdir(path.dirname(p), { recursive: true }); 
        return await fs.writeFile(p, c); 
    },
    mkdir: async (p, o) => { 
        try { return await fs.mkdir(p, o); } 
        catch (e) { if (e.code === 'EEXIST') throw new AlreadyExists(p); throw e; } 
    },
    stat: async (p) => { 
        try { return await fs.stat(p); } 
        catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } 
    },
    lstat: async (p) => { 
        try { return await fs.lstat(p); } 
        catch (e) { if (e.code === 'ENOENT') throw new NotFound(p); throw e; } 
    },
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
      return NextResponse.json({ error: "Missing ANTHROPIC_API_KEY environment variable" }, { status: 500 });
    }

    const apiKey = rawKey.trim();
    const { prompt } = await req.json();
    
    console.log(`🚀 Vercel Agent Starting. Prompt: "${prompt?.substring(0, 15)}..."`);

    // 4. Init Agent (Using /tmp as workspace context)
    // Vercel এ process.cwd() মাঝে মাঝে রিড-ওনলি হয়।
    // তাই আমরা কনটেক্সট তৈরির সময় /tmp ব্যবহার করতে পারি যদি প্রয়োজন হয়।
    // আপাতত ডিফল্ট প্রসেস থাকুক, কারণ আমরা env.HOME সেট করেছি।
    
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
    console.error("❌ Vercel Server Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}