// 1. Import Polyfill
import '@/lib/deno-polyfill';

import { NextResponse } from 'next/server';
import { ZypherAgent, createZypherContext, AnthropicModelProvider } from '@corespeed/zypher';
import { eachValueFrom } from 'rxjs-for-await';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    // Validate Key
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json({ error: "Missing API Key" }, { status: 500 });
    }

    const { prompt } = await req.json();
    console.log(`🚀 Received prompt: ${prompt}`);

    // 2. Setup Zypher
    const context = await createZypherContext(process.cwd());
    
    const modelProvider = new AnthropicModelProvider({
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: "claude-3-5-sonnet-20240620"
    });

    const agent = new ZypherAgent(context, modelProvider);
    
    // ❌ REMOVED: await agent.init(); 
    // (This line caused the crash because it doesn't exist in this version)

    // 3. Stream Response
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // agent.runTask returns an Observable stream
          const event$ = agent.runTask(prompt);

          for await (const event of eachValueFrom(event$)) {
            // Send the event to the frontend
            const chunk = JSON.stringify(event) + '\n';
            controller.enqueue(new TextEncoder().encode(chunk));
          }
          controller.close();
        } catch (err) {
          console.error("Streaming Error:", err);
          const errChunk = JSON.stringify({ type: 'error', content: err.message }) + '\n';
          controller.enqueue(new TextEncoder().encode(errChunk));
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      headers: { 
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked' 
      },
    });

  } catch (error) {
    console.error("❌ SERVER CRASH:", error);
    return NextResponse.json({ 
      error: "Agent failed to start", 
      details: error.message 
    }, { status: 500 });
  }
}