# MCPLink — Any Local MCP Agent

**Based on [ZeroScript Free v1.9.6](https://github.com/sebattfg/ZeroScript-Free/releases/tag/v1.9.6)**  
Generalized so it is **not limited to Roblox Studio**: any local stdio MCP server works.

```
AI chat (Claude / ChatGPT / DeepSeek / Gemini / Grok / …)
    → MCPLink browser extension
    → Bridge (WebSocket on your PC)
    → any MCP server(s) in config.json
```

## What this fork changes

| | ZeroScript Free v1.9.6 | MCPLink |
|--|----------------------|---------|
| Base version | 1.9.6 | **1.9.6-mcplink** (same upstream release) |
| Primary MCP | Hard-coded `roblox` (protected) | **None** — all servers equal |
| Default config | Always injects roblox | Empty / optional examples |
| Import from other agents | — | **`discover_mcp.py`** |
| Branding | ZeroScript | MCPLink |

Roblox Studio still works if you keep a `roblox` entry that uses `launch_studio_mcp.py`.

## Quick start

1. **Extension:** Chrome/Edge → Developer mode → Load unpacked → `mcplink-extension/`
2. **MCP servers:** edit `config.json` or run:
   ```bash
   python discover_mcp.py
   ```
3. **Bridge:** Windows `start.bat` · macOS/Linux `./MacOS_Start.command` or `python3 bridge.py`
4. Open a supported AI chat → Start session

### Import MCP servers from other tools

```bash
python discover_mcp.py          # interactive picker
python discover_mcp.py --list   # list only
python discover_mcp.py --yes    # import all new
```

Scans: **Claude Desktop**, **Cursor**, **Windsurf/Devin**, **Continue**, **VS Code**, **Claude Code**, **Codex**.  
Only stdio servers (`command` + `args`) are imported. Restart the bridge after import.

Example `config.json`:

```json
{
  "mcpServers": {
    "roblox": {
      "command": "launch_studio_mcp.py",
      "args": []
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/you/want"]
    }
  }
}
```

## Upstream credit

Original project: [sebattfg/ZeroScript-Free](https://github.com/sebattfg/ZeroScript-Free) (GPL-3.0).  
This tree is derived from the **v1.9.6 Futuristic Game Hub** release zip, then generalized for multi-MCP.

## License

GPL-3.0-or-later (same as upstream).
