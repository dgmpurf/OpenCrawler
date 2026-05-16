# Minimal Agent Runtime

OpenCrawler includes a minimal Agent Runtime that can turn a user message into registered tool calls and a final response.

This phase is intentionally small and deterministic. It does not call OpenAI, DeepSeek, Claude, or any other real model provider.

## Architecture

The runtime has four parts:

- `session-store`: in-memory sessions and messages.
- `rule-based-planner`: deterministic intent recognition.
- `tool registry`: registered tool lookup and invocation.
- `response-builder`: concise final text from tool results.

## Session Store

Sessions are in memory only. A session contains:

- `sessionId`
- metadata
- messages

The store enforces safe session IDs and limits retained messages per session.

## Planner

The current planner recognizes:

- Bilibili public comment crawl requests.
- General public URL crawl requests.
- Crawl job status requests.

Unknown requests return a fallback response describing supported actions.

## Tool Loop

`runAgent()` performs this loop:

- create or load a session
- append the user message
- ask the planner for an action
- invoke a registered tool if requested
- append the tool result
- repeat until final response or `maxToolCalls`

The runtime refuses to call tools that are not registered.

## Current Limitations

- No real LLM provider yet.
- No browser automation.
- No shell execution.
- In-memory sessions only.
- Limited rule-based intent recognition.
- No login scraping, captcha bypass, proxy rotation, private-data scraping, or private network access.

## CLI

```bash
node src/cli/main.mjs agent "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"
```

Continue with a session ID:

```bash
node src/cli/main.mjs agent --session-id sess-20260516-000000-a1b2c3 "继续查看状态"
```

## API

```bash
curl -s http://127.0.0.1:8787/api/v1/agent/run \
  -H "Content-Type: application/json" \
  -d '{
    "input": "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"
  }'
```

Read session messages:

```bash
curl http://127.0.0.1:8787/api/v1/agent/sessions/<sessionId>
```
