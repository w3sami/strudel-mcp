// Content script for Strudel.cc - interacts with CodeMirror 6 editor

(function() {
  'use strict';

  console.log('[Strudel MCP] Content script initializing...');

  // Get code from the editor
  function getCode() {
    try {
      // Method 1: Try the injected helper
      if (window.wrappedJSObject?.__strudelMCP?.getCode) {
        const code = window.wrappedJSObject.__strudelMCP.getCode();
        if (code !== null) {
          return { success: true, code };
        }
      }

      // Method 2: Read from DOM
      const cmEditor = document.querySelector('.cm-editor');
      if (!cmEditor) {
        return { success: false, error: 'CodeMirror editor not found' };
      }

      const content = cmEditor.querySelector('.cm-content');
      if (!content) {
        return { success: false, error: 'Editor content not found' };
      }

      // Get text from all lines
      const lines = content.querySelectorAll('.cm-line');
      const code = Array.from(lines).map(line => line.textContent).join('\n');

      return { success: true, code };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Set code in the editor
  function setCode(newCode) {
    try {
      // Method 1: Try the injected helper (most reliable)
      if (window.wrappedJSObject?.__strudelMCP?.setCode) {
        const success = window.wrappedJSObject.__strudelMCP.setCode(newCode);
        if (success) {
          return { success: true, method: 'helper' };
        }
      }

      // Method 2: Use clipboard simulation
      const cmEditor = document.querySelector('.cm-editor');
      if (!cmEditor) {
        return { success: false, error: 'CodeMirror editor not found' };
      }

      const content = cmEditor.querySelector('.cm-content');
      if (!content) {
        return { success: false, error: 'Editor content not found' };
      }

      // Focus the editor
      content.focus();

      // Dispatch a custom event that our page script can catch
      const event = new CustomEvent('strudel-mcp-setcode', {
        detail: { code: newCode }
      });
      document.dispatchEvent(event);

      return { success: true, method: 'event' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Trigger play/evaluate
  function evaluate() {
    try {
      // Try Ctrl+Enter which is the standard Strudel shortcut
      const content = document.querySelector('.cm-content');
      if (content) {
        content.focus();

        // Create and dispatch the keyboard event
        const event = new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          ctrlKey: true,
          bubbles: true,
          cancelable: true
        });
        content.dispatchEvent(event);

        return { success: true, method: 'keyboard' };
      }

      return { success: false, error: 'Editor not found' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Stop playback
  function stop() {
    try {
      // Try Ctrl+. which is common for stopping in live coding
      const event = new KeyboardEvent('keydown', {
        key: '.',
        code: 'Period',
        ctrlKey: true,
        bubbles: true,
        cancelable: true
      });
      document.body.dispatchEvent(event);

      return { success: true, method: 'keyboard' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Get page status
  function getStatus() {
    const cmEditor = document.querySelector('.cm-editor');
    const hasEditor = !!cmEditor;
    const lineCount = cmEditor?.querySelectorAll('.cm-line').length || 0;

    return {
      success: true,
      status: {
        url: window.location.href,
        hasEditor,
        lineCount,
        title: document.title,
        connected: true
      }
    };
  }

  // Listen for messages from background script
  browser.runtime.onMessage.addListener((message, sender) => {
    console.log('[Strudel MCP] Received:', message);

    let result;
    switch (message.action) {
      case 'getCode':
        result = getCode();
        break;
      case 'setCode':
        result = setCode(message.code);
        break;
      case 'evaluate':
        result = evaluate();
        break;
      case 'stop':
        result = stop();
        break;
      case 'getStatus':
        result = getStatus();
        break;
      default:
        result = { success: false, error: `Unknown action: ${message.action}` };
    }

    console.log('[Strudel MCP] Result:', result);
    return Promise.resolve(result);
  });

  // Inject page script to access CodeMirror internals
  function injectPageScript() {
    const script = document.createElement('script');
    script.textContent = `
      (function() {
        'use strict';

        // Wait for CodeMirror to be ready
        function findEditorView() {
          const cmEditor = document.querySelector('.cm-editor');
          if (!cmEditor) return null;

          // CodeMirror 6 stores the view in cmView property
          if (cmEditor.cmView) return cmEditor.cmView;

          // Alternative: check parent elements
          let el = cmEditor;
          while (el) {
            if (el.cmView) return el.cmView;
            el = el.parentElement;
          }

          return null;
        }

        // Create helper object
        window.__strudelMCP = {
          getCode: function() {
            const view = findEditorView();
            if (view && view.state) {
              return view.state.doc.toString();
            }
            return null;
          },

          setCode: function(code) {
            const view = findEditorView();
            if (view && view.state) {
              view.dispatch({
                changes: {
                  from: 0,
                  to: view.state.doc.length,
                  insert: code
                }
              });
              return true;
            }
            return false;
          }
        };

        // Listen for setCode events from content script
        document.addEventListener('strudel-mcp-setcode', function(e) {
          const code = e.detail?.code;
          if (code !== undefined) {
            window.__strudelMCP.setCode(code);
          }
        });

        console.log('[Strudel MCP] Page script injected');
      })();
    `;

    // Inject into page context
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectPageScript);
  } else {
    injectPageScript();
  }

  console.log('[Strudel MCP] Content script loaded');
})();
