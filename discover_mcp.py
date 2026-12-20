#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
MCPLink — Discover MCP servers from popular AI agent tools (CLI + desktop)
and interactively import selected ones into MCPLink's config.json.

Supported sources (stdio-compatible entries preferred):
  - Claude Desktop
  - Cursor (global)
  - Windsurf / Codeium / Devin Desktop
  - Continue.dev
  - VS Code (user mcp.json)
  - Claude Code (~/.claude.json)
  - Codex (~/.codex/config.toml) — best-effort

Usage:
  python discover_mcp.py              # interactive
  python discover_mcp.py --list       # only list, no write
  python discover_mcp.py --yes        # import all new servers without asking
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

HERE = Path(__file__).resolve().parent
CONFIG_PATH = HERE / "config.json"


def _home() -> Path:
    return Path.home()


def candidate_paths() -> List[Tuple[str, Path]]:
    """Return (client_name, path) pairs that might exist on this OS."""
    home = _home()
    appdata = os.environ.get("APPDATA", "")
    localappdata = os.environ.get("LOCALAPPDATA", "")
    paths: List[Tuple[str, Path]] = []

    # Claude Desktop
    paths.append(("Claude Desktop", home / "Library/Application Support/Claude/claude_desktop_config.json"))
    paths.append(("Claude Desktop", home / ".config/Claude/claude_desktop_config.json"))
    if appdata:
        paths.append(("Claude Desktop", Path(appdata) / "Claude/claude_desktop_config.json"))
    if localappdata:
        pkg = Path(localappdata) / "Packages"
        if pkg.is_dir():
            for d in pkg.glob("Claude_*"):
                paths.append(
                    (
                        "Claude Desktop (Store)",
                        d / "LocalCache/Roaming/Claude/claude_desktop_config.json",
                    )
                )

    # Cursor
    paths.append(("Cursor", home / ".cursor/mcp.json"))
    if os.environ.get("USERPROFILE"):
        paths.append(("Cursor", Path(os.environ["USERPROFILE"]) / ".cursor/mcp.json"))

    # Windsurf / Codeium / Devin
    paths.append(("Windsurf", home / ".codeium/windsurf/mcp_config.json"))
    paths.append(("Windsurf (Devin)", home / ".config/devin/mcp_config.json"))
    if appdata:
        paths.append(("Windsurf (Devin)", Path(appdata) / "devin/mcp_config.json"))
    if os.environ.get("USERPROFILE"):
        paths.append(("Windsurf", Path(os.environ["USERPROFILE"]) / ".codeium/windsurf/mcp_config.json"))

    # Continue.dev
    paths.append(("Continue", home / ".continue/config.json"))

    # VS Code user mcp.json
    paths.append(("VS Code", home / "Library/Application Support/Code/User/mcp.json"))
    paths.append(("VS Code", home / ".config/Code/User/mcp.json"))
    if appdata:
        paths.append(("VS Code", Path(appdata) / "Code/User/mcp.json"))

    # Claude Code
    paths.append(("Claude Code", home / ".claude.json"))

    # Codex
    paths.append(("Codex", home / ".codex/config.toml"))

    seen = set()
    out = []
    for name, p in paths:
        key = (name, str(p))
        if key in seen:
            continue
        seen.add(key)
        out.append((name, p))
    return out


def _load_json(path: Path) -> Optional[Any]:
    try:
        text = path.read_text(encoding="utf-8")
        lines = []
        for line in text.splitlines():
            if line.lstrip().startswith("//"):
                continue
            lines.append(line)
        return json.loads("\n".join(lines))
    except Exception:
        return None


def _spec_to_entry(name: str, spec: Dict[str, Any], source: str) -> Optional[Tuple[str, Dict[str, Any]]]:
    sid = name.strip()
    if not sid:
        return None
    command = spec.get("command")
    args = spec.get("args") or []
    env = spec.get("env") or {}
    if not command:
        return None
    if not isinstance(args, list):
        args = [str(args)]
    entry: Dict[str, Any] = {
        "command": str(command),
        "args": [str(a) for a in args],
    }
    if env and isinstance(env, dict):
        entry["env"] = {str(k): str(v) for k, v in env.items()}
    entry["_imported_from"] = source
    return sid, entry


def _normalize_servers(raw: Any, source: str) -> Dict[str, Dict[str, Any]]:
    result: Dict[str, Dict[str, Any]] = {}
    if raw is None:
        return result
    if isinstance(raw, dict) and "mcpServers" in raw:
        servers = raw["mcpServers"]
        if isinstance(servers, dict):
            for name, spec in servers.items():
                if isinstance(spec, dict):
                    entry = _spec_to_entry(name, spec, source)
                    if entry:
                        result[entry[0]] = entry[1]
        elif isinstance(servers, list):
            for item in servers:
                if not isinstance(item, dict):
                    continue
                name = item.get("name") or item.get("id") or "unnamed"
                entry = _spec_to_entry(str(name), item, source)
                if entry:
                    result[entry[0]] = entry[1]
        return result
    if isinstance(raw, dict) and "servers" in raw:
        servers = raw["servers"]
        if isinstance(servers, dict):
            for name, spec in servers.items():
                if isinstance(spec, dict):
                    entry = _spec_to_entry(name, spec, source)
                    if entry:
                        result[entry[0]] = entry[1]
        return result
    if isinstance(raw, dict):
        for key in ("mcpServers", "mcp_servers"):
            if key in raw and isinstance(raw[key], dict):
                for name, spec in raw[key].items():
                    if isinstance(spec, dict):
                        entry = _spec_to_entry(name, spec, source)
                        if entry:
                            result[entry[0]] = entry[1]
    return result


def discover() -> List[Tuple[str, str, Dict[str, Any]]]:
    found: List[Tuple[str, str, Dict[str, Any]]] = []
    seen_ids = set()
    for client, path in candidate_paths():
        if not path.is_file():
            continue
        data = _load_json(path)
        if data is None:
            continue
        servers = _normalize_servers(data, f"{client} ({path})")
        for sid, entry in servers.items():
            key = sid
            if key in seen_ids:
                key = f"{sid}__{client.lower().replace(' ', '_')}"
            if key in seen_ids:
                continue
            seen_ids.add(key)
            found.append((key, client, entry))
    return found


def load_mcplink_config() -> Dict[str, Any]:
    if CONFIG_PATH.is_file():
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                cfg = json.load(f)
            if isinstance(cfg, dict):
                cfg.setdefault("mcpServers", {})
                return cfg
        except Exception:
            pass
    return {"mcpServers": {}}


def save_mcplink_config(cfg: Dict[str, Any]) -> None:
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
        f.write("\n")


def interactive_select(candidates, existing):
    if not candidates:
        print("Nessun server MCP stdio trovato nei client conosciuti.")
        return []
    print("\n=== MCP servers trovati ===\n")
    for i, (sid, client, entry) in enumerate(candidates, 1):
        already = " [già in MCPLink]" if sid in existing else ""
        cmd = entry.get("command", "?")
        args_preview = " ".join(entry.get("args", [])[:4])
        if len(entry.get("args", [])) > 4:
            args_preview += " ..."
        print(f"  {i:2d}. {sid}")
        print(f"      source: {client}")
        print(f"      run:    {cmd} {args_preview}{already}")
        print()
    print("Scegli cosa importare in MCPLink:")
    print("  - numeri separati da virgola (es. 1,3,5)")
    print("  - 'all' per tutti quelli nuovi")
    print("  - 'none' / Invio per non importare nulla")
    choice = input("\n> ").strip().lower()
    if not choice or choice in ("none", "n", "no"):
        return []
    if choice in ("all", "a", "*"):
        return [sid for sid, _, _ in candidates if sid not in existing]
    selected = []
    for part in choice.replace(" ", "").split(","):
        if not part.isdigit():
            continue
        idx = int(part)
        if 1 <= idx <= len(candidates):
            selected.append(candidates[idx - 1][0])
    return selected


def main() -> int:
    parser = argparse.ArgumentParser(description="Discover MCP servers from popular agent tools and import into MCPLink")
    parser.add_argument("--list", action="store_true", help="Only list discovered servers")
    parser.add_argument("--yes", "-y", action="store_true", help="Import all new servers without prompting")
    args = parser.parse_args()
    print("MCPLink discover — scansione client AI noti...\n")
    candidates = discover()
    if not candidates:
        print("Nessun file di config MCP trovato (o nessun server stdio leggibile).")
        print("Client cercati: Claude Desktop, Cursor, Windsurf/Devin, Continue, VS Code, Claude Code, Codex.")
        return 1
    cfg = load_mcplink_config()
    existing = cfg.get("mcpServers") or {}
    if args.list:
        for sid, client, entry in candidates:
            mark = " (già presente)" if sid in existing else ""
            print(f"- {sid}  ← {client}{mark}")
            print(f"  {entry.get('command')} {' '.join(entry.get('args') or [])}")
        return 0
    if args.yes:
        to_import = [sid for sid, _, _ in candidates if sid not in existing]
    else:
        to_import = interactive_select(candidates, existing)
    if not to_import:
        print("Nessun server aggiunto.")
        return 0
    by_id = {sid: (client, entry) for sid, client, entry in candidates}
    added = []
    for sid in to_import:
        if sid not in by_id:
            continue
        client, entry = by_id[sid]
        clean = {k: v for k, v in entry.items() if not k.startswith("_")}
        clean["_imported_from"] = entry.get("_imported_from", client)
        cfg.setdefault("mcpServers", {})[sid] = clean
        added.append(sid)
    save_mcplink_config(cfg)
    print(f"\nAggiunti {len(added)} server a {CONFIG_PATH}:")
    for s in added:
        print(f"  + {s}")
    print("\nRiavvia il bridge (start.bat / MacOS_Start.command) per caricarli.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
