# OpenCrawler Tool Service

OpenCrawler exposes a small tool layer so a future Agent Runtime or Gateway can call crawler capabilities through stable manifests and JSON input schemas. The tool layer does not require an LLM and does not call model providers.

## Tool Manifests

Each tool has:

- `name`: stable tool name such as `opencrawler.run`
- `title`: short human-readable title
- `description`: what the tool does
- `version`: manifest version
- `inputSchema`: lightweight JSON schema for validation
- `outputSchema`: output shape contract
- `safety`: public-web-only safety metadata
- `examples`: example inputs

Safety metadata currently states that tools are public web only, do not log in, do not bypass captcha, do not rotate proxies, and do not access private networks.

## Available Tools

- `opencrawler.run`: run a small synchronous crawl.
- `opencrawler.submit_job`: submit an async crawl job.
- `opencrawler.get_job`: get async job status.
- `opencrawler.get_result`: load a saved crawl result by `runId`.
- `opencrawler.export_sentigraph`: export a saved run to `sentigraph_input.jsonl`.

## API Invocation

Future Gateway callers should invoke tools through:

```bash
POST /api/v1/tools/:toolName/invoke
```

Example:

```bash
curl -s http://127.0.0.1:8787/api/v1/tools/opencrawler.run/invoke \
  -H "Content-Type: application/json" \
  -d '{
    "requestId": "req-1",
    "input": {
      "urls": ["https://example.com"],
      "maxPages": 1,
      "maxDepth": 0,
      "scrapeContent": true,
      "grabComments": false
    }
  }'
```

## CLI Invocation

List tools:

```bash
node src/cli/main.mjs tools
```

Invoke a tool:

```bash
node src/cli/main.mjs invoke opencrawler.run --input-json '{"urls":["https://example.com"],"maxPages":1}'
```

Invoke from a file:

```bash
node src/cli/main.mjs invoke opencrawler.run --input-file input.json
```

## Examples

Bilibili public comments:

```json
{
  "urls": ["https://www.bilibili.com/video/BVxxxx"],
  "onlyComments": true,
  "grabComments": true,
  "scrapeContent": false,
  "maxPages": 1,
  "commentPages": 3,
  "commentsPerPage": 20,
  "save": true,
  "exportSentigraph": true
}
```

Public article crawl:

```json
{
  "urls": ["https://example.com/article"],
  "maxPages": 1,
  "maxDepth": 0,
  "scrapeContent": true,
  "grabComments": false,
  "save": true
}
```

## Notes

- The tool layer is a routing and validation layer only.
- It does not add an Agent Runtime.
- It does not add model provider calls.
- It does not add browser automation, shell tools, login scraping, captcha bypass, proxy rotation, or private-data scraping.

## Using Tools From Agent Runtime

The minimal Agent Runtime calls the same tool registry used by the API tool service.

- Tools remain deterministic service interfaces.
- The agent can only call tools that are present in the registry.
- The current planner is rule-based and deterministic.
- Real LLM provider planning will be added later.
- Tool safety rules still apply: public pages only, no login, no captcha bypass, no proxy rotation, and no private network access.

Example agent request:

```bash
curl -s http://127.0.0.1:8787/api/v1/agent/run \
  -H "Content-Type: application/json" \
  -d '{
    "input": "帮我抓这个B站视频评论 https://www.bilibili.com/video/BVxxxx"
  }'
```
