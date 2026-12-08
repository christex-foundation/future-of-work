// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
(() => {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  const register = () => {
    navigator.serviceWorker.register('/sw.js');
  };
  if (document.readyState === 'complete') {
    register();
    return;
  }
  window.addEventListener('load', register);
})();
