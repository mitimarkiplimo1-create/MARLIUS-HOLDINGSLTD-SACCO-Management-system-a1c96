import { useSyncExternalStore } from 'react';

function subscribe(listener) {
    const standalone = window.matchMedia('(display-mode: standalone)');
    window.addEventListener('sacco-install', listener);
    standalone.addEventListener('change', listener);
    return () => {
        window.removeEventListener('sacco-install', listener);
        standalone.removeEventListener('change', listener);
    };
}

function state() {
    if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'installed';
    return window.saccoInstall ? 'ready' : 'manual';
}

/** 'installed', 'ready' (the browser can install it now) or 'manual' (from the browser's own menu). */
export const useInstall = () => useSyncExternalStore(subscribe, state, () => 'unknown');

export async function install() {
    const prompt = window.saccoInstall;
    if (!prompt) return;
    window.saccoInstall = null; // a prompt works only once
    window.dispatchEvent(new Event('sacco-install'));
    await prompt.prompt();
}
