import { useSyncExternalStore } from 'react';

const CHANGED = 'sacco-connection';
const root = () => document.documentElement;

function subscribe(listener) {
    const events = ['online', 'offline', CHANGED];
    events.forEach((name) => window.addEventListener(name, listener));
    return () => events.forEach((name) => window.removeEventListener(name, listener));
}

/** When this page is a saved copy, the time it was saved. The service worker puts it on <html>. */
export const savedAt = () => Number(root().dataset.saved) || null;
export const isOffline = () => !navigator.onLine || savedAt() !== null;

export function useConnection() {
    const offline = useSyncExternalStore(subscribe, isOffline, () => false);
    const saved = useSyncExternalStore(subscribe, savedAt, () => null);
    const connected = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
    return { offline, saved, connected };
}

export function markFresh() {
    delete root().dataset.saved;
    window.dispatchEvent(new Event(CHANGED));
}

export const canReachServer = () =>
    fetch('/offline.html', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(10000) }).then((r) => r.ok, () => false);

async function tellWorker(message) {
    if (!('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.active?.postMessage(message);
}

export const savePages = (pages) => tellWorker({ type: 'save', pages });

/** Removes every saved page. Unsent entries are kept; they belong to the person who recorded them. */
export async function clearPages() {
    await tellWorker({ type: 'clear' });
    if ('caches' in window) await caches.delete('pages-v1');
}
