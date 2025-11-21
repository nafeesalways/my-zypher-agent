"use client";
import { useState, useRef, useEffect } from "react";

export default function Home() {
  const [input, setInput] = useState("");
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef(null);

  // Scroll to bottom when logs change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    setLogs((prev) => [...prev, { type: "user", content: input }]);
    const currentPrompt = input;
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/agent", {
        method: "POST", // Must match the export in route.js
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: currentPrompt }),
      });

      // Check for 400/500 errors before reading stream
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || errorData.details || `Server Error: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // Keep partial chunks

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            
            if (event.type === "error") {
              throw new Error(event.content);
            }
            
            // Handle content updates
            if (event.type === "content" || event.content) {
               addAgentMessage(event.content || JSON.stringify(event));
            } 
            else if (event.type === "tool_use") {
               setLogs(prev => [...prev, { type: "system", content: `🔧 Tool: ${event.tool}` }]);
            }
          } catch (e) {
             console.warn("Parse error:", e);
          }
        }
      }
    } catch (error) {
      console.error("Fetch error:", error);
      setLogs((prev) => [...prev, { type: "error", content: error.message }]);
    } finally {
      setIsLoading(false);
    }
  };

  const addAgentMessage = (text) => {
    setLogs((prev) => {
      const last = prev[prev.length - 1];
      if (last?.type === "agent") {
        return [...prev.slice(0, -1), { ...last, content: last.content + text }];
      } else {
        return [...prev, { type: "agent", content: text }];
      }
    });
  };

  return (
    <main className="flex min-h-screen flex-col items-center p-6 bg-gray-950 text-gray-100">
      <div className="w-full max-w-3xl flex flex-col h-[85vh]">
        <header className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-blue-500">Zypher Agent</h1>
          <p className="text-gray-500 text-sm">Powered by Next.js & CoreSpeed</p>
        </header>

        <div className="flex-1 overflow-y-auto bg-gray-900 rounded-xl p-4 border border-gray-800 space-y-4">
          {logs.length === 0 && (
            <div className="h-full flex items-center justify-center text-gray-600">
              Start by asking a question...
            </div>
          )}
          
          {logs.map((msg, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg max-w-[85%] whitespace-pre-wrap ${
                msg.type === "user"
                  ? "bg-blue-600 ml-auto"
                  : msg.type === "error"
                  ? "bg-red-900 border border-red-700"
                  : msg.type === "system"
                  ? "bg-gray-800 text-xs font-mono text-yellow-500"
                  : "bg-gray-800 border border-gray-700"
              }`}
            >
              {msg.content}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
          <input
            type="text"
            className="flex-1 p-4 rounded-xl bg-gray-800 border border-gray-700 focus:border-blue-500 focus:outline-none"
            placeholder="Type your instruction..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-4 bg-blue-600 rounded-xl font-bold hover:bg-blue-500 disabled:opacity-50"
          >
            {isLoading ? "..." : "Send"}
          </button>
        </form>
      </div>
    </main>
  );
}