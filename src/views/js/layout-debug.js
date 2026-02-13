/**
 * LAYOUT DEBUG SYSTEM
 * ═══════════════════════════════════════════════════════════════════════════════
 * Global layout debugging utilities for all EJS pages
 * 
 * USAGE:
 * ------
 * Enable debug mode:    window.enableLayoutDebug()
 * Disable debug mode:   window.disableLayoutDebug()
 * Toggle debug mode:    window.toggleLayoutDebug()
 * Get layout info:      window.getLayoutInfo()
 * Highlight element:    window.highlightElement('.chat-container')
 * Clear highlights:     window.clearHighlights()
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 */

(function() {
  'use strict';

  // Debug state storage
  const debugState = {
    enabled: localStorage.getItem('layout_debug_enabled') === 'true',
    panelVisible: localStorage.getItem('layout_debug_panel_visible') === 'true',
  };

  /**
   * Enable layout debug mode
   */
  window.enableLayoutDebug = function() {
    console.log('%c✓ Layout Debug Mode ENABLED', 'color: #00ff00; font-weight: bold; font-size: 14px;');
    document.documentElement.classList.add('debug-enabled');
    debugState.enabled = true;
    localStorage.setItem('layout_debug_enabled', 'true');
    updateDebugPanel();
    logLayoutInfo();
  };

  /**
   * Disable layout debug mode
   */
  window.disableLayoutDebug = function() {
    console.log('%c✗ Layout Debug Mode DISABLED', 'color: #ff6b6b; font-weight: bold; font-size: 14px;');
    document.documentElement.classList.remove('debug-enabled');
    debugState.enabled = false;
    localStorage.setItem('layout_debug_enabled', 'false');
    hideDebugPanel();
  };

  /**
   * Toggle layout debug mode
   */
  window.toggleLayoutDebug = function() {
    if (debugState.enabled) {
      window.disableLayoutDebug();
    } else {
      window.enableLayoutDebug();
    }
  };

  /**
   * Get detailed layout information
   */
  window.getLayoutInfo = function() {
    const info = {
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      body: {
        width: document.body.offsetWidth,
        height: document.body.offsetHeight,
        offsetTop: document.body.offsetTop,
        offsetLeft: document.body.offsetLeft,
        computed: {
          width: getComputedStyle(document.body).width,
          height: getComputedStyle(document.body).height,
          display: getComputedStyle(document.body).display,
          margin: getComputedStyle(document.body).margin,
          padding: getComputedStyle(document.body).padding,
          border: getComputedStyle(document.body).border,
          outline: getComputedStyle(document.body).outline,
        },
      },
      main: null,
      chatContainer: null,
      messages: null,
      inputArea: null,
    };

    const mainElement = document.querySelector('main');
    if (mainElement) {
      info.main = {
        width: mainElement.offsetWidth,
        height: mainElement.offsetHeight,
        offsetTop: mainElement.offsetTop,
        offsetLeft: mainElement.offsetLeft,
        computed: {
          display: getComputedStyle(mainElement).display,
          flex: getComputedStyle(mainElement).flex,
          flexDirection: getComputedStyle(mainElement).flexDirection,
          padding: getComputedStyle(mainElement).padding,
          margin: getComputedStyle(mainElement).margin,
          border: getComputedStyle(mainElement).border,
          position: getComputedStyle(mainElement).position,
          top: getComputedStyle(mainElement).top,
          bottom: getComputedStyle(mainElement).bottom,
          left: getComputedStyle(mainElement).left,
          right: getComputedStyle(mainElement).right,
          boxSizing: getComputedStyle(mainElement).boxSizing,
        },
      };
    }

    const chatContainer = document.querySelector('.chat-container');
    if (chatContainer) {
      info.chatContainer = {
        width: chatContainer.offsetWidth,
        height: chatContainer.offsetHeight,
        computed: {
          display: getComputedStyle(chatContainer).display,
          flex: getComputedStyle(chatContainer).flex,
        },
      };
    }

    const messages = document.querySelector('.messages');
    if (messages) {
      info.messages = {
        width: messages.offsetWidth,
        height: messages.offsetHeight,
        scrollHeight: messages.scrollHeight,
        computed: {
          display: getComputedStyle(messages).display,
          flex: getComputedStyle(messages).flex,
          overflowY: getComputedStyle(messages).overflowY,
        },
      };
    }

    const inputArea = document.querySelector('.input-area');
    if (inputArea) {
      info.inputArea = {
        width: inputArea.offsetWidth,
        height: inputArea.offsetHeight,
        computed: {
          display: getComputedStyle(inputArea).display,
          position: getComputedStyle(inputArea).position,
          zIndex: getComputedStyle(inputArea).zIndex,
        },
      };
    }

    // Tabs element (green line on friends page)
    const tabs = document.querySelector('.tabs');
    if (tabs) {
      const tabsRect = tabs.getBoundingClientRect();
      info.tabs = {
        width: tabs.offsetWidth,
        height: tabs.offsetHeight,
        top: tabsRect.top,
        computed: {
          display: getComputedStyle(tabs).display,
          borderBottom: getComputedStyle(tabs).borderBottom,
          padding: getComputedStyle(tabs).padding,
          margin: getComputedStyle(tabs).margin,
          marginTop: getComputedStyle(tabs).marginTop,
        },
      };
    }

    // Tab header element
    const tabHeader = document.querySelector('.tab-header');
    if (tabHeader) {
      info.tabHeader = {
        width: tabHeader.offsetWidth,
        height: tabHeader.offsetHeight,
        computed: {
          display: getComputedStyle(tabHeader).display,
          padding: getComputedStyle(tabHeader).padding,
          flexShrink: getComputedStyle(tabHeader).flexShrink,
        },
      };
    }

    // Tab list container
    const tabListContainer = document.querySelector('.tab-list-container');
    if (tabListContainer) {
      info.tabListContainer = {
        width: tabListContainer.offsetWidth,
        height: tabListContainer.offsetHeight,
        scrollHeight: tabListContainer.scrollHeight,
        computed: {
          display: getComputedStyle(tabListContainer).display,
          flexDirection: getComputedStyle(tabListContainer).flexDirection,
          overflowY: getComputedStyle(tabListContainer).overflowY,
          flex: getComputedStyle(tabListContainer).flex,
        },
      };
    }

    logLayoutInfo(info);
    return info;
  };

  /**
   * Log layout information to console
   */
  function logLayoutInfo(info = null) {
    if (!info) {
      info = window.getLayoutInfo();
    }

    console.clear();
    console.log('%c═══════════════════════════════════════════════════════════════', 'color: #ffff00; font-weight: bold;');
    console.log('%cLAYOUT DEBUG INFORMATION', 'color: #ffff00; font-weight: bold; font-size: 16px;');
    console.log('%c═══════════════════════════════════════════════════════════════', 'color: #ffff00; font-weight: bold;');

    console.group('%cViewport & Body', 'color: #FF6B6B; font-weight: bold;');
    console.log('Viewport:', `${info.viewport.width}x${info.viewport.height}`);
    console.log('Body Offset:', `${info.body.width}x${info.body.height}`);
    console.log('Body Position:', `top: ${info.body.offsetTop}px, left: ${info.body.offsetLeft}px`);
    console.log('Body Border:', info.body.computed.border);
    console.log('Body Outline:', info.body.computed.outline);
    console.log('Body Computed:', info.body.computed);
    console.groupEnd();

    if (info.main) {
      console.group('%cMain Element', 'color: #FF6B6B; font-weight: bold;');
      console.log('Offset:', `${info.main.width}x${info.main.height}`);
      console.log('Position (viewport):', `top: ${info.main.offsetTop}px, left: ${info.main.offsetLeft}px`);
      console.log('CSS Position:', `top: ${info.main.computed.top}, bottom: ${info.main.computed.bottom}, left: ${info.main.computed.left}, right: ${info.main.computed.right}`);
      console.log('Box-sizing:', info.main.computed.boxSizing);
      console.log('Border:', info.main.computed.border);
      console.log('Margin:', info.main.computed.margin);
      console.log('Padding:', info.main.computed.padding);
      console.log('Computed:', info.main.computed);
      console.groupEnd();
    }

    if (info.chatContainer) {
      console.group('%cChat Container', 'color: #4ECDC4; font-weight: bold;');
      console.log('Offset:', `${info.chatContainer.width}x${info.chatContainer.height}`);
      console.log('Computed:', info.chatContainer.computed);
      console.groupEnd();
    }

    if (info.messages) {
      console.group('%cMessages', 'color: #95E1D3; font-weight: bold;');
      console.log('Offset:', `${info.messages.width}x${info.messages.height}`);
      console.log('Scroll Height:', info.messages.scrollHeight);
      console.log('Computed:', info.messages.computed);
      console.groupEnd();
    }

    if (info.inputArea) {
      console.group('%cInput Area', 'color: #F38181; font-weight: bold;');
      console.log('Offset:', `${info.inputArea.width}x${info.inputArea.height}`);
      console.log('Computed:', info.inputArea.computed);
      console.groupEnd();
    }

    if (info.tabs) {
      console.group('%c🟢 Tabs / Green Line', 'color: #FF9800; font-weight: bold;');
      console.log('Offset:', `${info.tabs.width}x${info.tabs.height}`);
      console.log('Position Top:', `${info.tabs.top}px`);
      console.log('Border:', info.tabs.computed.borderBottom);
      console.log('Margin-Top:', info.tabs.computed.marginTop);
      console.log('Padding:', info.tabs.computed.padding);
      console.log('Computed:', info.tabs.computed);
      console.groupEnd();
    }

    if (info.tabHeader) {
      console.group('%cTab Header', 'color: #FFE66D; font-weight: bold;');
      console.log('Offset:', `${info.tabHeader.width}x${info.tabHeader.height}`);
      console.log('Computed:', info.tabHeader.computed);
      console.groupEnd();
    }

    if (info.tabListContainer) {
      console.group('%cTab List Container', 'color: #95E1D3; font-weight: bold;');
      console.log('Offset:', `${info.tabListContainer.width}x${info.tabListContainer.height}`);
      console.log('Scroll Height:', info.tabListContainer.scrollHeight);
      console.log('Computed:', info.tabListContainer.computed);
      console.groupEnd();
    }

    console.log('%c═══════════════════════════════════════════════════════════════', 'color: #ffff00; font-weight: bold;');
    console.log('%cQuick Commands:', 'color: #00ff00; font-weight: bold;');
    console.log('enableLayoutDebug()  - Turn ON debug borders and panel');
    console.log('disableLayoutDebug() - Turn OFF debug borders and panel');
    console.log('toggleLayoutDebug()  - Toggle debug mode');
    console.log('getLayoutInfo()      - Log this info again');
    console.log('%c═══════════════════════════════════════════════════════════════', 'color: #ffff00; font-weight: bold;');
  }

  /**
   * Update and show debug information panel
   */
  function updateDebugPanel() {
    let panel = document.querySelector('.layout-debug-panel');
    
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'layout-debug-panel active';
      document.body.appendChild(panel);
    }

    const info = window.getLayoutInfo();
    let panelHTML = '<div class="layout-debug-panel-title">📐 LAYOUT DEBUG PANEL</div>';

    panelHTML += '<div class="layout-debug-item">';
    panelHTML += '<span class="layout-debug-label">Viewport:</span> ';
    panelHTML += `<span class="layout-debug-value">${info.viewport.width}x${info.viewport.height}</span>`;
    panelHTML += '</div>';

    if (info.body) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">Body:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.body.width}x${info.body.height}</span>`;
      panelHTML += '</div>';
    }

    if (info.main) {
      panelHTML += '<div class="layout-debug-item" style="border-top: 1px solid #00ff00; margin-top: 4px; padding-top: 4px;">';
      panelHTML += '<span class="layout-debug-label">🔴 Main:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.main.width}x${info.main.height}</span>`;
      panelHTML += '</div>';
    }

    if (info.chatContainer) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">🟢 Container:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.chatContainer.width}x${info.chatContainer.height}</span>`;
      panelHTML += '</div>';
    }

    if (info.messages) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">🟡 Messages:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.messages.height}px / ${info.messages.scrollHeight}px</span>`;
      panelHTML += '</div>';
    }

    if (info.inputArea) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">🟠 Input:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.inputArea.height}px</span>`;
      panelHTML += '</div>';
    }

    if (info.tabs) {
      panelHTML += '<div class="layout-debug-item" style="border-top: 1px solid #00ff00; margin-top: 4px; padding-top: 4px;">';
      panelHTML += '<span class="layout-debug-label">🟢 Tabs (Green Line):</span> ';
      panelHTML += `<span class="layout-debug-value">${info.tabs.width}x${info.tabs.height} (top: ${Math.round(info.tabs.top)}px)</span>`;
      panelHTML += '</div>';
    }

    if (info.tabHeader) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">Tab Header:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.tabHeader.height}px</span>`;
      panelHTML += '</div>';
    }

    if (info.tabListContainer) {
      panelHTML += '<div class="layout-debug-item">';
      panelHTML += '<span class="layout-debug-label">Tab List:</span> ';
      panelHTML += `<span class="layout-debug-value">${info.tabListContainer.height}px / ${info.tabListContainer.scrollHeight}px</span>`;
      panelHTML += '</div>';
    }

    panelHTML += '<div style="border-top: 1px solid #00ff00; margin-top: 8px; padding-top: 4px; font-size: 9px; color: #00ccff;">';
    panelHTML += 'Press F12 for console<br/>toggleLayoutDebug() to hide';
    panelHTML += '</div>';

    panel.innerHTML = panelHTML;
    panel.classList.add('active');
  }

  /**
   * Hide debug panel
   */
  function hideDebugPanel() {
    const panel = document.querySelector('.layout-debug-panel');
    if (panel) {
      panel.classList.remove('active');
    }
  }

  /**
   * Highlight a specific element
   */
  window.highlightElement = function(selector) {
    clearHighlights();
    const element = document.querySelector(selector);
    if (element) {
      element.style.outline = '3px solid #ffff00';
      element.style.outlineOffset = '2px';
      element.style.boxShadow = '0 0 0 3px rgba(255, 255, 0, 0.3)';
      console.log(`%c✓ Highlighted: ${selector}`, 'color: #ffff00; font-weight: bold;');
    } else {
      console.log(`%c✗ Element not found: ${selector}`, 'color: #ff6b6b; font-weight: bold;');
    }
  };

  /**
   * Clear all highlights
   */
  window.clearHighlights = function() {
    document.querySelectorAll('[style*="outline"]').forEach(el => {
      el.style.outline = '';
      el.style.outlineOffset = '';
      el.style.boxShadow = '';
    });
  };

  /**
   * Initialize debug system
   */
  function initDebugSystem() {
    // Log available commands on page load
    if (debugState.enabled) {
      console.log('%c💡 Layout Debug Mode is ENABLED', 'color: #00ff00; font-weight: bold; font-size: 12px;');
      console.log('Type: window.getLayoutInfo() to see layout details');
      console.log('Type: window.disableLayoutDebug() to turn it off');
      document.documentElement.classList.add('debug-enabled');
      updateDebugPanel();
    } else {
      console.log('%c💡 Layout Debug Mode is DISABLED', 'color: #999999; font-weight: bold; font-size: 12px;');
      console.log('Type: window.enableLayoutDebug() to turn it on');
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDebugSystem);
  } else {
    initDebugSystem();
  }

  // Handle window resize - update panel if visible
  window.addEventListener('resize', () => {
    if (debugState.enabled && document.querySelector('.layout-debug-panel.active')) {
      updateDebugPanel();
    }
  });
})();
