# Strudel MCP

MCP (Model Context Protocol) bridge for [Strudel.cc](https://strudel.cc/) - the live coding music environment.

Allows Claude Code to read and write code in the Strudel editor.

## Architecture

```
Claude Code <--MCP/stdio--> Node.js Server <--WebSocket--> Firefox Extension <--DOM--> Strudel.cc
```

## Setup

### 1. Install the MCP Server

```bash
cd mcp-server
npm install
```

### 2. Install the Firefox Extension

1. Open Firefox
2. Go to `about:debugging#/runtime/this-firefox`
3. Click "Load Temporary Add-on..."
4. Select `extension/manifest.json`

### 3. Configure Claude Code

Add to your `~/.claude/mcp.json` (or project's `.mcp.json`):

```json
{
  "mcpServers": {
    "strudel": {
      "command": "node",
      "args": ["/home/lexxx/workspace/strudel-mcp/mcp-server/server.js"]
    }
  }
}
```

### 4. Usage

1. Start the MCP server: `cd mcp-server && node server.js`
2. Open https://strudel.cc/ in Firefox
3. The extension will auto-connect to the MCP server
4. Use Claude Code with the strudel tools

## MCP Tools

| Tool | Description |
|------|-------------|
| `strudel_read_code` | Read current code from the editor |
| `strudel_write_code` | Write/replace code in the editor |
| `strudel_evaluate` | Play the current pattern |
| `strudel_stop` | Stop playback |
| `strudel_status` | Get editor status |

## Example

```
> Read the current strudel code

> Write a simple kick drum pattern

> Now add a hi-hat and evaluate it
```

## Development

### Extension Debugging

1. Open `about:debugging#/runtime/this-firefox`
2. Click "Inspect" on the extension
3. Check console for connection status

### MCP Server Logs

The server logs to stderr, so you'll see connection status in the terminal.
