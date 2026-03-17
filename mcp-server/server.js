#!/usr/bin/env node

/**
 * Strudel MCP Server
 *
 * This server provides MCP tools for interacting with Strudel.cc
 * It uses WebSocket to communicate with the browser extension
 * and stdio for MCP protocol with Claude Code.
 */

import { WebSocketServer } from 'ws';
import { createInterface } from 'readline';

const WS_PORT = 9876;

// Store connected browser extension
let browserConnection = null;
let pendingRequests = new Map();
let requestId = 0;

// MCP Server implementation
class StrudelMCPServer {
  constructor() {
    this.tools = [
      {
        name: 'strudel_read_code',
        description: 'Read the current code from the Strudel.cc editor',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      },
      {
        name: 'strudel_write_code',
        description: 'Write/replace code in the Strudel.cc editor',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'The code to write to the editor'
            }
          },
          required: ['code']
        }
      },
      {
        name: 'strudel_evaluate',
        description: 'Evaluate/play the current code in Strudel.cc',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      },
      {
        name: 'strudel_stop',
        description: 'Stop the currently playing pattern in Strudel.cc',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      },
      {
        name: 'strudel_status',
        description: 'Get the status of the Strudel.cc page and editor',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      }
    ];
  }

  async handleToolCall(name, args) {
    if (!browserConnection) {
      return { error: 'Browser extension not connected. Make sure the extension is installed and strudel.cc is open.' };
    }

    const actionMap = {
      'strudel_read_code': 'getCode',
      'strudel_write_code': 'setCode',
      'strudel_evaluate': 'evaluate',
      'strudel_stop': 'stop',
      'strudel_status': 'getStatus'
    };

    const action = actionMap[name];
    if (!action) {
      return { error: `Unknown tool: ${name}` };
    }

    try {
      const result = await sendToBrowser(action, args);
      return result;
    } catch (err) {
      return { error: err.message };
    }
  }
}

const mcpServer = new StrudelMCPServer();

// Send message to browser and wait for response
function sendToBrowser(action, params = {}) {
  return new Promise((resolve, reject) => {
    if (!browserConnection) {
      reject(new Error('Browser not connected'));
      return;
    }

    const id = ++requestId;
    const timeout = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error('Request timeout'));
    }, 10000);

    pendingRequests.set(id, { resolve, reject, timeout });

    browserConnection.send(JSON.stringify({ id, action, params }));
  });
}

// Start WebSocket server for browser extension
function startWebSocketServer() {
  const wss = new WebSocketServer({ port: WS_PORT });

  wss.on('connection', (ws) => {
    console.error('[MCP] Browser extension connected');
    browserConnection = ws;

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        const { id, result } = message;

        const pending = pendingRequests.get(id);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequests.delete(id);
          pending.resolve(result);
        }
      } catch (err) {
        console.error('[MCP] Error parsing message:', err);
      }
    });

    ws.on('close', () => {
      console.error('[MCP] Browser extension disconnected');
      browserConnection = null;
    });

    ws.on('error', (err) => {
      console.error('[MCP] WebSocket error:', err);
    });
  });

  wss.on('error', (err) => {
    console.error('[MCP] WebSocket server error:', err);
  });

  console.error(`[MCP] WebSocket server listening on port ${WS_PORT}`);
}

// MCP Protocol over stdio
function startMCPServer() {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  });

  // Send JSON-RPC response
  function sendResponse(id, result, error = null) {
    const response = {
      jsonrpc: '2.0',
      id
    };
    if (error) {
      response.error = { code: -32000, message: error };
    } else {
      response.result = result;
    }
    process.stdout.write(JSON.stringify(response) + '\n');
  }

  rl.on('line', async (line) => {
    try {
      const request = JSON.parse(line);
      const { id, method, params } = request;

      switch (method) {
        case 'initialize':
          sendResponse(id, {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: 'strudel-mcp',
              version: '1.0.0'
            }
          });
          break;

        case 'initialized':
          // No response needed
          break;

        case 'tools/list':
          sendResponse(id, { tools: mcpServer.tools });
          break;

        case 'tools/call':
          const { name, arguments: args } = params;
          const result = await mcpServer.handleToolCall(name, args || {});
          sendResponse(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2)
              }
            ]
          });
          break;

        case 'ping':
          sendResponse(id, {});
          break;

        default:
          sendResponse(id, null, `Unknown method: ${method}`);
      }
    } catch (err) {
      console.error('[MCP] Error:', err);
    }
  });

  rl.on('close', () => {
    process.exit(0);
  });

  console.error('[MCP] Server started');
}

// Start both servers
startWebSocketServer();
startMCPServer();
