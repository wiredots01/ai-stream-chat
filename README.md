# GetStreamChat AI Development Assistant

A production-ready AI-powered development assistant built with Stream Chat, OpenAI GPT-4o, and modern TypeScript. Features real-time chat, web search capabilities, conversation persistence, and comprehensive monitoring.

## 🚀 Features

### Core Features
- ✅ **Real-time AI Chat** - Stream Chat powered messaging with typing indicators
- ✅ **OpenAI GPT-4o Integration** - Advanced AI responses with code understanding
- ✅ **Web Search** - Tavily API integration for current information
- ✅ **Conversation History** - PostgreSQL-backed persistent storage
- ✅ **Redis State Management** - Survives server restarts
- ✅ **Cost Tracking** - Token usage and cost estimation per user
- ✅ **Rate Limiting** - Protect against abuse
- ✅ **Structured Logging** - Winston with production-ready logging
- ✅ **Prometheus Metrics** - Performance and usage monitoring
- ✅ **Graceful Shutdown** - Clean resource cleanup

### Production Features
- 🔒 **Security**: CORS whitelist, rate limiting, input validation
- 📊 **Observability**: Structured logs, metrics, health checks
- 🔄 **Resilience**: Retry logic, circuit breakers, error recovery
- 📈 **Scalability**: Redis-backed state, horizontal scaling ready
- 💰 **Cost Control**: Token limits, usage caps, cost tracking

---

## 📋 Table of Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Application](#running-the-application)
- [API Endpoints](#api-endpoints)
- [Monitoring & Metrics](#monitoring--metrics)
- [Database Schema](#database-schema)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   Frontend (React + Vite)                    │
│  • Stream Chat React Components                             │
│  • Real-time message updates                                │
│  • AI state indicators                                      │
└────────────────────┬────────────────────────────────────────┘
                     │ WebSocket + HTTP
┌────────────────────┴────────────────────────────────────────┐
│                   Backend (Express + TypeScript)             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ OpenAI Agent │  │ Redis Store  │  │  PostgreSQL  │     │
│  │   Manager    │──│  (State)     │  │  (History)   │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

### Key Components

**Backend:**
- **Express Server** - REST API with middleware
- **OpenAI Agent** - Manages AI conversations with thread persistence
- **Redis Agent Store** - Persistent agent state across restarts
- **PostgreSQL Database** - Conversation history and usage tracking
- **Rate Limiters** - Token bucket algorithm for API protection
- **Metrics Collection** - Prometheus-compatible metrics

**Frontend:**
- **Chat Interface** - Stream Chat React with custom components
- **AI Agent Control** - Start/stop AI with status indicators
- **Optimized Rendering** - React.memo and useMemo for performance
- **Error Handling** - Toast notifications with Sonner

---

## 📦 Prerequisites

- **Node.js** >= 22.12.0 (or use NVM to manage versions)
- **pnpm** >= 10.27.0
- **Redis** (local or cloud instance)
- **PostgreSQL** (optional, for conversation history)
- **API Keys:**
  - Stream Chat (API key + secret)
  - OpenAI API key
  - Tavily API key (for web search)

---

## 🔧 Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd GETSTREAMCHAT
```

### 2. Install Backend Dependencies

```bash
cd stream-backend
pnpm install
```

### 3. Install Frontend Dependencies

```bash
cd ../stream-chat-frontend
pnpm install
```

### 4. Set Up Redis

**Option A: Local Redis (Docker)**
```bash
docker run -d -p 6379:6379 --name redis redis:latest
```

**Option B: Cloud Redis**
- Use Upstash, Railway, or Redis Cloud
- Update `REDIS_URL` in `.env`

### 5. Set Up PostgreSQL (Optional)

**Option A: Local PostgreSQL (Docker)**
```bash
docker run -d \
  -p 5432:5432 \
  --name postgres \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=getstreamchat \
  postgres:latest
```

**Option B: Cloud PostgreSQL**
- Use Supabase, Neon, or Railway
- Update `DATABASE_URL` in `.env`

**Run Migrations:**
```bash
cd stream-backend
# Create migration files (if not exists)
pnpm drizzle-kit generate:pg
# Run migrations
pnpm drizzle-kit push:pg
```

---

## ⚙️ Configuration

### Backend Environment Variables

Create `stream-backend/.env`:

```bash
# Required
STREAM_API_KEY=your_stream_api_key
STREAM_API_SECRET=your_stream_api_secret
OPENAI_API_KEY=sk-your_openai_key
TAVILY_API_KEY=tvly-your_tavily_key

# Redis (defaults to localhost)
REDIS_URL=redis://localhost:6379

# PostgreSQL (optional, enables conversation history)
DATABASE_URL=postgresql://user:password@localhost:5432/getstreamchat

# CORS (production only)
ALLOWED_ORIGINS=https://yourdomain.com,https://app.yourdomain.com

# Server
NODE_ENV=development
LOG_LEVEL=debug
PORT=5001
```

### Frontend Environment Variables

Create `stream-chat-frontend/.env`:

```bash
VITE_BACKEND_URL=http://localhost:5001
VITE_STREAM_API_KEY=your_stream_api_key
```

---

## 🚀 Running the Application

### Development Mode

**Terminal 1 - Backend:**
```bash
cd stream-backend
pnpm dev
```

**Terminal 2 - Frontend:**
```bash
cd stream-chat-frontend
pnpm dev
```

**Terminal 3 - Redis (if local):**
```bash
redis-server
# or
docker start redis
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend: http://localhost:5001
- Health Check: http://localhost:5001/health
- Metrics: http://localhost:5001/metrics

### Production Build

**Backend:**
```bash
cd stream-backend
pnpm build
pnpm start
```

**Frontend:**
```bash
cd stream-chat-frontend
pnpm build
pnpm preview
```

---

## 🔌 API Endpoints

### Agent Management

#### Start AI Agent
```http
POST /start-ai-agent
Content-Type: application/json

{
  "channel_id": "general",
  "channel_type": "messaging"
}
```

#### Stop AI Agent
```http
POST /stop-ai-agent
Content-Type: application/json

{
  "channel_id": "general"
}
```

#### Check Agent Status
```http
GET /agent-status?channel_id=general
```

Response:
```json
{
  "status": "connected" | "connecting" | "disconnected"
}
```

### Authentication

#### Generate Token
```http
POST /token
Content-Type: application/json

{
  "userId": "user-123"
}
```

### Monitoring

#### Health Check
```http
GET /health
```

Response:
```json
{
  "status": "ok",
  "timestamp": "2026-02-07T12:00:00.000Z",
  "uptime": 3600,
  "redis": "connected",
  "database": "connected",
  "activeAgents": 5
}
```

#### Prometheus Metrics
```http
GET /metrics
```

---

## 📊 Monitoring & Metrics

### Available Metrics

```
# Active agents
ai_active_agents 5

# Message counters
ai_messages_total{status="success",channel_id="general"} 42
ai_messages_total{status="error",channel_id="general"} 2

# Response duration (histogram)
ai_response_duration_seconds_bucket{channel_id="general",le="5"} 30
ai_response_duration_seconds_bucket{channel_id="general",le="10"} 40

# Web searches
ai_web_searches_total{status="success"} 12
ai_web_searches_total{status="error"} 1

# Cost tracking
ai_cost_estimate_dollars{service="openai",model="gpt-4o"} 2.45

# API requests
api_requests_total{method="POST",endpoint="/start-ai-agent",status="200"} 50
```

### Viewing Metrics

**Option 1: Direct Access**
```bash
curl http://localhost:5001/metrics
```

**Option 2: Prometheus + Grafana**

1. Add to `prometheus.yml`:
```yaml
scrape_configs:
  - job_name: 'getstreamchat'
    static_configs:
      - targets: ['localhost:5001']
```

2. Import Grafana dashboard or create custom panels

---

## 🗄 Database Schema

### Conversations Table
```sql
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### Messages Table
```sql
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES conversations(id),
  role TEXT NOT NULL, -- 'user' | 'assistant'
  content TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Usage Stats Table
```sql
CREATE TABLE usage_stats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  total_messages INTEGER DEFAULT 0,
  total_tokens INTEGER DEFAULT 0,
  estimated_cost_cents INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🚢 Deployment

### Railway (Recommended)

**Backend:**
```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and deploy
railway login
railway init
railway up
```

Set environment variables in Railway dashboard.

**Frontend:**
Deploy to Vercel:
```bash
cd stream-chat-frontend
vercel --prod
```

### Docker

**Backend Dockerfile:**
```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 5001
CMD ["npm", "start"]
```

**Docker Compose:**
```yaml
version: '3.8'
services:
  backend:
    build: ./stream-backend
    ports:
      - "5001:5001"
    environment:
      - REDIS_URL=redis://redis:6379
      - DATABASE_URL=postgresql://postgres:password@db:5432/getstreamchat
    depends_on:
      - redis
      - db

  redis:
    image: redis:alpine
    ports:
      - "6379:6379"

  db:
    image: postgres:15
    environment:
      POSTGRES_PASSWORD: password
      POSTGRES_DB: getstreamchat
    ports:
      - "5432:5432"
```

---

## 🐛 Troubleshooting

### Redis Connection Issues

**Problem:** `ECONNREFUSED` on port 6379

**Solution:**
1. Check Redis is running: `redis-cli ping`
2. Verify `REDIS_URL` in `.env`
3. Check Docker container: `docker ps | grep redis`

### OpenAI Rate Limits

**Problem:** `429 Too Many Requests`

**Solution:**
1. Check usage in OpenAI dashboard
2. Increase `LIMITS.MAX_COMPLETION_TOKENS` in `config/limits.ts`
3. Add more aggressive rate limiting

### Agent Not Starting

**Problem:** Agent status stays "connecting"

**Solution:**
1. Check backend logs: `tail -f stream-backend/logs/combined.log`
2. Verify all API keys are correct
3. Check Redis connection: `redis-cli ping`
4. Restart backend: `pnpm dev`

### Database Connection Failed

**Problem:** `DATABASE_URL not configured` warning

**Solution:**
This is optional. If you want conversation history:
1. Set up PostgreSQL
2. Add `DATABASE_URL` to `.env`
3. Run migrations: `pnpm drizzle-kit push:pg`

---

## 📝 Configuration Limits

Current limits (configurable in `config/limits.ts`):

```typescript
MAX_MESSAGE_LENGTH: 4000 chars
MAX_THREAD_MESSAGES: 50 messages
MAX_COMPLETION_TOKENS: 2000 tokens
MAX_WEB_SEARCHES_PER_RUN: 3 searches
AGENT_INACTIVITY_TIMEOUT: 8 hours
MAX_CONCURRENT_AGENTS: 100 agents
RATE_LIMIT_MAX_REQUESTS: 100 per 15 min
```

---

## 🎯 Next Steps

- [ ] Add semantic search across conversation history
- [ ] Implement conversation export (Markdown/JSON)
- [ ] Create agent templates (different personalities)
- [ ] Add file upload support (code files, images)
- [ ] Build usage dashboard
- [ ] Add integration tests
- [ ] Set up CI/CD pipeline
- [ ] Create mobile app

---

## 📄 License

MIT

## 🤝 Contributing

Contributions welcome! Please open an issue or PR.

---

## 📞 Support

For issues or questions:
- Open an issue on GitHub
- Check logs in `stream-backend/logs/`
- Review metrics at `/metrics` endpoint
