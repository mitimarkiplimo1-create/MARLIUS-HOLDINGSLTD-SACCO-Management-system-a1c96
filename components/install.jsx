'use client';

import { Download } from 'lucide-react';
import { install, useInstall } from '../lib/client/install';

export function InstallButton({ className = '' }) {
    if (useInstall() !== 'ready') return null;
    return (
        <button onClick={install} className={`inline-flex min-h-11 items-center gap-2 rounded-md border border-white/40 px-3 text-sm font-semibold hover:bg-white/10 ${className}`}>
            <Download size={16} aria-hidden /> Install
        </button>
    );
}

export function InstallHelp() {
    const state = useInstall();
    if (state === 'installed') return <p className="text-sm">The app is installed. You are using it now.</p>;
    if (state === 'ready') {
        return (
            <button className="btn" onClick={install}>
                <Download size={16} aria-hidden /> Install on this device
            </button>
        );
    }
    return (
        <ul className="grid gap-3 text-sm">
            <li><strong>Android (Chrome):</strong> open this site in its own tab, tap the three dots, then “Add to Home screen” or “Install app”.</li>
            <li><strong>iPhone (Safari):</strong> tap Share, then “Add to Home Screen”.</li>
            <li><strong>Computer (Chrome or Edge):</strong> use the install icon at the end of the address bar.</li>
        </ul>
    );
}
