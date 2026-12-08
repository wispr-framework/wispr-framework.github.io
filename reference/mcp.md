---
title: MCP
description: Let any agent read the map instead of guessing.
---

# MCP

`wispr mcp` speaks the Model Context Protocol over stdin: one JSON-RPC 2.0
message per line. Any MCP client — Claude Desktop, Cursor, an editor plugin, a
local model through Ollama — can then ask the application about itself.

```json
{
  "mcpServers": {
    "wispr": {
      "command": "php8.6",
      "args": ["/path/to/app/bin/wispr", "mcp"]
    }
  }
}
```

## The four tools

- **`wispr_describe`** — every route with its handler and injected arguments,
  every console command, every error code. The same array `wispr describe --json`
  prints.
- **`wispr_explain`** — a code, its HTTP status, its message, and the fix.
- **`wispr_map_check`** — whether the committed map still matches the code. It
  never rewrites anything.
- **`wispr_map`** — recompiles the map and says how many routes and commands it
  wrote.

## Why the tools answer from the map

An agent that invents a route is worse than an agent that cannot see any: the
first produces code that 404s in production. Every tool above reads
`app.map.php`, so what the agent learns is what the kernel will actually
dispatch — not a second description that can drift.

## The rule

Every capability the kernel ships must be reachable through this surface, and the
exposing happens **in the same commit** as the capability. A feature that exists
only in PHP is half shipped.

That rule lives in `AGENTS.md`, so a human and an agent read the same contract.

## What it does not do

No inference, no API key, no vendor. The framework never calls a model; it makes
itself readable. Which model answers, and whether it runs locally, is the
developer's choice — that is the point of doing it this way.
