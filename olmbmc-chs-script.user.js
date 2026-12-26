// ==UserScript==
// @name         Atlas Vera C2 Power Actions
// @namespace    https://atlas.oci.oraclecorp.com/
// @version      1.2.0
// @description  Show power actions beside the ILOM IP on Vera C2 asset pages.
// @match        https://atlas.oci.oraclecorp.com/assets-old/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  const targetPlatform = 'COM_Vera-C2_S.02';
  const ipPattern = /^\s*((?:\d{1,3}\.){3}\d{1,3})(?=\s|$)/;
  const wrapperSelector = '[data-atlas-vera-c2-actions]';
  let scanTimer;
  let wrapper;
  let menu;

  // Plug in the four functions here once their implementations are available.
  // Each receives { ilomIp } and may return a Promise.
  const actionHandlers = {
    checkPowerState: null,
    powerOff: null,
    powerOn: null,
    restart: null,
  };

  const actions = [
    ['checkPowerState', 'Check power state'],
    ['powerOff', 'Power off'],
    ['powerOn', 'Power on'],
    ['restart', 'Restart'],
  ];

  function isVeraC2() {
    return [...document.querySelectorAll('span.generic-field > a[href^="/platforms/"]')]
      .some(link => link.textContent.trim() === targetPlatform &&
        link.getAttribute('href') === `/platforms/${targetPlatform}`);
  }

  function getIlomField() {
    const labels = document.querySelectorAll('span.info-item-name');
    for (const label of labels) {
      if (label.textContent.trim() !== 'ILOM IP:') continue;

      // Atlas renders the IP as a text node immediately after the label.
      const valueNode = label.nextSibling;
      if (valueNode?.nodeType !== Node.TEXT_NODE) continue;
      const ip = ipPattern.exec(valueNode.textContent)?.[1];
      if (ip && ip.split('.').every(octet => Number(octet) <= 255)) {
        return { container: label.parentElement, value: ip };
      }
    }
    return null;
  }

  function closeMenu() {
    if (!menu) return;
    menu.hidden = true;
    wrapper?.querySelector('button')?.setAttribute('aria-expanded', 'false');
  }

  function positionMenu() {
    if (!menu || menu.hidden || !wrapper) return;
    const bounds = wrapper.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    const above = bounds.bottom + menu.offsetHeight + 8 > window.innerHeight &&
      bounds.top >= menu.offsetHeight + 8;
    menu.classList.toggle('atlas-vera-c2-above', above);
    menu.style.top = `${above ? bounds.top - menu.offsetHeight - 8 : bounds.bottom + 8}px`;
  }

  function removeActions() {
    closeMenu();
    menu?.remove();
    wrapper?.remove();
    menu = null;
    wrapper = null;
  }

  function addActions(container) {
    wrapper = document.createElement('span');
    wrapper.setAttribute('data-atlas-vera-c2-actions', '');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'bp4-button atlas-vera-c2-trigger';
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-controls', 'atlas-vera-c2-power-menu');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="bp4-button-text">Actions</span>' +
      '<span aria-hidden="true" icon="caret-down" class="bp4-icon bp4-icon-caret-down">' +
      '<svg data-icon="caret-down" width="16" height="16" viewBox="0 0 16 16" role="img">' +
      '<path d="M12 6.5c0-.28-.22-.5-.5-.5h-7a.495.495 0 00-.37.83l3.5 4c.09.1.22.17.37.17s.28-.07.37-.17l3.5-4c.08-.09.13-.2.13-.33z" fill-rule="evenodd"></path>' +
      '</svg></span>';
    wrapper.appendChild(trigger);

    menu = document.createElement('div');
    menu.id = 'atlas-vera-c2-power-menu';
    menu.className = 'atlas-vera-c2-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Vera C2 power actions');
    menu.hidden = true;

    const status = document.createElement('div');
    status.className = 'atlas-vera-c2-status';
    status.setAttribute('role', 'status');
    status.hidden = true;

    for (const [action, label] of actions) {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      item.textContent = label;
      item.addEventListener('click', async () => {
        const ilomIp = isVeraC2() && getIlomField()?.value;
        if (!ilomIp) {
          status.textContent = 'ILOM IP is unavailable.';
        } else if (typeof actionHandlers[action] !== 'function') {
          status.textContent = `${label}: function not configured yet.`;
        } else {
          try {
            status.textContent = `${label}: running…`;
            await actionHandlers[action]({ ilomIp });
            status.textContent = `${label}: done.`;
          } catch (error) {
            status.textContent = `${label}: failed.`;
            console.error(`Atlas ${label} failed:`, error);
          }
        }
        status.hidden = false;
      });
      menu.appendChild(item);
    }
    menu.appendChild(status);

    trigger.addEventListener('click', () => {
      const opening = menu.hidden;
      menu.hidden = !opening;
      trigger.setAttribute('aria-expanded', String(opening));
      if (opening) {
        status.hidden = true;
        positionMenu();
      }
    });
    container.appendChild(wrapper);
    document.body.appendChild(menu);
  }

  function updateActions() {
    if (!document.body) return;
    const ilom = isVeraC2() && getIlomField();
    if (!ilom) {
      if (wrapper || menu) removeActions();
      return;
    }
    if (wrapper?.isConnected && wrapper.parentElement === ilom.container) return;
    removeActions();
    addActions(ilom.container);
  }

  const style = document.createElement('style');
  style.textContent = `
    ${wrapperSelector} { display: inline-block; margin-left: 8px; vertical-align: middle; }
    .atlas-vera-c2-trigger { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .atlas-vera-c2-menu { position: fixed; z-index: 2147483647; min-width: 220px;
      padding: 5px; background: #fff; border: 1px solid #d8d8d8; border-radius: 3px;
      box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    .atlas-vera-c2-menu::before { content: ''; position: absolute; top: -6px; left: 20px;
      width: 10px; height: 10px; transform: rotate(45deg); background: #fff;
      border-top: 1px solid #d8d8d8; border-left: 1px solid #d8d8d8; }
    .atlas-vera-c2-menu.atlas-vera-c2-above::before { top: auto; bottom: -6px;
      border: 0; border-right: 1px solid #d8d8d8; border-bottom: 1px solid #d8d8d8; }
    .atlas-vera-c2-menu[hidden], .atlas-vera-c2-status[hidden] { display: none; }
    .atlas-vera-c2-menu button { display: block; width: 100%; padding: 8px 10px;
      background: transparent; border: 0; color: #222; cursor: pointer;
      text-align: left; font: inherit; }
    .atlas-vera-c2-menu button:hover, .atlas-vera-c2-menu button:focus-visible {
      background: #e9e9e9; outline: none; }
    .atlas-vera-c2-status { padding: 8px 10px; border-top: 1px solid #eee;
      color: #555; font-size: 12px; }
  `;
  document.head.appendChild(style);

  document.addEventListener('pointerdown', event => {
    if (menu && !menu.hidden && !menu.contains(event.target) && !wrapper?.contains(event.target)) {
      closeMenu();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu && !menu.hidden) {
      closeMenu();
      wrapper?.querySelector('button')?.focus();
    }
  });
  window.addEventListener('resize', positionMenu);
  window.addEventListener('scroll', positionMenu, true);

  updateActions();
  const observer = new MutationObserver(() => {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(updateActions, 150);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();
