'use client';

import { useSyncExternalStore } from 'react';

// Whether the phone menu is open. The top bar's menu button and the close
// button inside the menu live in different components, so they share this
// store. The menu itself slides in from CSS, keyed on `data-menu-open` on
// the body.

let open = false;
const listeners = new Set<() => void>();

export function setMenuOpen(next: boolean) {
  if (open === next) return;
  open = next;
  document.body.dataset.menuOpen = String(next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMenuOpen() {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false
  );
}
