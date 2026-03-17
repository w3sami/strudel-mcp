// Background script - connects to MCP server via WebSocket

const WS_URL = 'ws://localhost:9876';

let socket = null;
let reconnectTimer = null;

// Connect to MCP server
function connect() {
  if (socket && socket.readyState === WebSocket.OPEN) return;

  try {
    socket = new WebSocket(WS_URL);

    socket.onopen = () => {
      console.log('[Strudel MCP] Connected to MCP server');
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    socket.onmessage = async (event) => {
      try {
        const message = JSON.parse(event.data);
        console.log('[Strudel MCP] Received:', message);
        await handleServerMessage(message);
      } catch (err) {
        console.error('[Strudel MCP] Error handling message:', err);
      }
    };

    socket.onclose = () => {
      console.log('[Strudel MCP] Disconnected from MCP server');
      socket = null;
      scheduleReconnect();
    };

    socket.onerror = (err) => {
      console.error('[Strudel MCP] WebSocket error:', err);
    };
  } catch (err) {
    console.error('[Strudel MCP] Connection error:', err);
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, 3000);
}

// Handle messages from MCP server
async function handleServerMessage(message) {
  const { id, action, params } = message;

  try {
    // Find the strudel.cc tab
    const tabs = await browser.tabs.query({ url: '*://strudel.cc/*' });

    if (tabs.length === 0) {
      sendResponse(id, { success: false, error: 'No strudel.cc tab found. Open https://strudel.cc/ in a tab.' });
      return;
    }

    // Send message to content script
    const tab = tabs[0];
    const result = await browser.tabs.sendMessage(tab.id, { action, ...params });

    sendResponse(id, result);
  } catch (err) {
    console.error('[Strudel MCP] Error:', err);
    sendResponse(id, { success: false, error: err.message });
  }
}

// Send response back to MCP server
function sendResponse(id, result) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    console.error('[Strudel MCP] Cannot send - not connected');
    return;
  }

  socket.send(JSON.stringify({ id, result }));
}

// Initialize
connect();
console.log('[Strudel MCP] Background script loaded');
