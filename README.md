# Zypher AI Agent – Real-time Web Crawler & Summarizer

**A stunning, production-ready AI agent built with Next.js 14 (App Router), TypeScript, Tailwind CSS & Vercel**  
Powered by **Claude 3.5 Sonnet** – crawls any website and gives instant beautiful summaries.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/zypher-next-agent)  
Live Demo: https://zypher-next-agent.vercel.app (after you deploy)

## Features

- Real-time streaming thoughts, actions & answers  
- One-click web crawling (any public URL)  
- Beautiful gradient UI with glassmorphism  
- Mobile-responsive & super fast  
- Server-Sent Events (no extra libraries)  
- Zero config – just add your Anthropic key  
- Deployed on Vercel in 60 seconds  
- TypeScript + Tailwind CSS + Next.js 14 App Router  

## Tech Stack

| Layer           | Technology                            |
|-----------------|---------------------------------------|
| Framework       | Next.js 14 (App Router)               |
| Language        | Javascript                           |
| Styling         | Tailwind CSS                          |
| Deployment      | Vercel (free, instant)                |
| AI Model        | Claude 3.5 Sonnet (Anthropic)         |
| Streaming       | Server-Sent Events (SSE)              |

## Quick Start (Local)

```bash
# 1. Clone & enter
git clone https://github.com/your-username/zypher-next-agent.git
cd zypher-next-agent

# 2. Install
npm install

# 3. Create .env.local (in root)
echo "ANTHROPIC_API_KEY=sk-ant-api03-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" > .env.local

# 4. Run
npm run dev