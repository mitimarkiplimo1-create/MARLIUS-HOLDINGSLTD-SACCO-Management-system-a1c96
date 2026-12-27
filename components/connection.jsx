'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { canReachServer, isOffline, markFresh, savedAt, savePages, useConnection } from '../lib/client/connection';
import { sendWaiting, useOutbox } from '../lib/client/outbox';
import { keepSession } from '../lib/client/session';
import { showTime } from '../lib/dates';

const PAGES = ['/', '/payments', '/members', '/register', '/loans', '/advances', '/performance', '/groups', '/activity', '/settings', '/unsent'];
const CHECK_MS = 60 * 1000;
const RETRY_MS = 10 * 1000;
const SAVE_GAP_MS = 5 * 60 * 1000;
let lastSave = { at: 0, group: null };

/** Keeps the session, the outbox and the saved pages up to date, and says so when there is no connection. */
export function Connection({ owner, groupId, stamp }) {
    const router = useRouter();
    const { offline, saved, connected } = useConnection();
    const items = useOutbox();
    const mine = items.filter((i) => i.owner === owner);
    const waiting = mine.some((i) => !i.error);
    const refused = mine.filter((i) => i.error).length;

    useEffect(() => {
        if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
        navigator.storage?.persist?.().catch(() => {});
    }, []);

    useEffect(() => {
        let busy = false;
        async function check() {
            if (busy || !navigator.onLine || document.visibilityState === 'hidden') return;
            busy = true;
            try {
                const wasSaved = savedAt() !== null;
                if (wasSaved && !(await canReachServer())) return;
                const session = await keepSession();
                const sent = session === 'ok' ? await sendWaiting(owner) : 0;
                if (wasSaved && session !== 'unreachable') markFresh();
                if (sent || (wasSaved && session !== 'unreachable')) router.refresh();
            } finally {
                busy = false;
            }
        }
        // A phone can stay on Wi-Fi while the internet behind it drops and returns, and nothing announces that.
        let timer;
        let stopped = false;
        async function keepChecking() {
            await check();
            if (!stopped) timer = setTimeout(keepChecking, isOffline() || waiting ? RETRY_MS : CHECK_MS);
        }
        keepChecking();
        window.addEventListener('online', check);
        document.addEventListener('visibilitychange', check);
        return () => {
            stopped = true;
            clearTimeout(timer);
            window.removeEventListener('online', check);
            document.removeEventListener('visibilitychange', check);
        };
    }, [owner, router, waiting]);

    // `stamp` changes whenever the server sends new figures.
    useEffect(() => {
        const wait = lastSave.group === groupId ? Math.max(3000, lastSave.at + SAVE_GAP_MS - Date.now()) : 1500;
        const timer = setTimeout(async () => {
            if (isOffline() || (await keepSession()) !== 'ok') return;
            lastSave = { at: Date.now(), group: groupId };
            if ('serviceWorker' in navigator) await navigator.serviceWorker.ready;
            await savePages(PAGES);
        }, wait);
        return () => clearTimeout(timer);
    }, [stamp, groupId]);

    // Without a connection a link has to load the whole page, because only whole pages are saved.
    useEffect(() => {
        function follow(event) {
            if (!isOffline() || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
            const link = event.target.closest?.('a[href]');
            if (!link || link.origin !== window.location.origin) return;
            event.preventDefault();
            event.stopPropagation();
            window.location.href = link.href;
        }
        document.addEventListener('click', follow, true);
        return () => document.removeEventListener('click', follow, true);
    }, []);

    if (!offline && !mine.length) return null;
    return (
        <div className="no-print mb-6 grid gap-1 rounded-lg border-l-4 border-ochre bg-white px-4 py-3 text-sm" role="status">
            {offline && (
                <p>
                    <strong>{saved && connected ? 'Slow or no connection.' : 'No connection.'}</strong>{' '}
                    {saved ? `These figures were saved on ${showTime(saved)}.` : 'The figures on this page may be out of date.'} You can still record payments and attendance.
                    {saved && <> <button className="link" onClick={() => window.location.reload()}>Try again</button></>}
                </p>
            )}
            {mine.length > 0 && (
                <p>
                    {mine.length} {mine.length === 1 ? 'entry is' : 'entries are'} on this phone and not sent yet{refused > 0 && `, ${refused} of them refused`}. <Link className="link" href="/unsent">See {mine.length === 1 ? 'it' : 'them'}</Link>
                </p>
            )}
        </div>
    );
}
