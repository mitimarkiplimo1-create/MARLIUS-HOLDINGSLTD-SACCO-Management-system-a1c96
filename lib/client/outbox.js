// Payments and attendance recorded without a connection wait here, on the phone, until the server has them.
// Each has an id chosen before the first attempt and the server ignores an id it already has,
// so sending again after a dropped reply cannot record the money twice.
import { useSyncExternalStore } from 'react';
import { keepSession } from './session';

const EMPTY = [];
let items = EMPTY;
let loaded = false;
const listeners = new Set();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('sacco-outbox');
if (channel) channel.onmessage = () => load();

function open() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('sacco', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('outbox', { keyPath: 'id' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function using(mode, work) {
    const db = await open();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction('outbox', mode, { durability: 'strict' });
            const request = work(tx.objectStore('outbox'));
            tx.oncomplete = () => resolve(request.result);
            tx.onerror = tx.onabort = () => reject(tx.error);
        });
    } finally {
        db.close();
    }
}

async function load() {
    const all = await using('readonly', (store) => store.getAll()).catch(() => EMPTY);
    items = all.sort((a, b) => a.savedAt - b.savedAt);
    loaded = true;
    listeners.forEach((listener) => listener());
}

async function change(work) {
    await using('readwrite', work);
    await load();
    channel?.postMessage('changed');
}

function subscribe(listener) {
    listeners.add(listener);
    if (!loaded) load();
    return () => listeners.delete(listener);
}

export const useOutbox = () => useSyncExternalStore(subscribe, () => items, () => EMPTY);
export const removeItem = (id) => change((store) => store.delete(id));

/** What the server said: { ok }, { ok: false, error }, or { waiting } when it has not decided. */
async function send({ id, type, payload }) {
    const session = await keepSession();
    if (session !== 'ok') return { waiting: session };
    try {
        const response = await fetch('/api/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, type, payload }),
            signal: AbortSignal.timeout(20000)
        });
        const body = await response.json();
        if (response.status === 401) return { waiting: 'signed-out' };
        if (response.ok || response.status === 422) return body;
    } catch {
        // No connection, no reply in time, or an answer that did not come from this app.
    }
    return { waiting: 'unreachable' };
}

/** Sends an entry now, or keeps it on the phone when the server cannot be reached. */
export async function record(item) {
    const result = await send(item);
    if (!result.waiting) return result;
    try {
        await change((store) => store.put({ ...item, savedAt: Date.now(), error: null }));
    } catch {
        return { ok: false, error: 'There is no connection and this phone could not keep the entry. Write it down and try again.' };
    }
    return {
        ok: true,
        kept: true,
        message:
            result.waiting === 'signed-out'
                ? 'Kept on this phone. Sign in again to send it.'
                : 'No connection. Kept on this phone; it will be sent when you are back online.'
    };
}

/** Sends this person's waiting entries, oldest first. Returns how many the server accepted. */
export async function sendWaiting(owner) {
    const work = async () => {
        await load();
        let sent = 0;
        for (const item of items.filter((i) => i.owner === owner && !i.error)) {
            const result = await send(item);
            if (result.waiting) break;
            // The same attendance mark may have been changed again while this one was on its way.
            const current = await using('readonly', (store) => store.get(item.id));
            if (current?.savedAt !== item.savedAt) continue;
            if (result.ok) {
                await removeItem(item.id);
                sent++;
            } else await change((store) => store.put({ ...item, error: result.error }));
        }
        return sent;
    };
    if (!navigator.locks) return work();
    return navigator.locks.request('sacco-outbox', { ifAvailable: true }, (lock) => (lock ? work() : 0));
}

export async function retryItem(item) {
    await change((store) => store.put({ ...item, error: null }));
    return sendWaiting(item.owner);
}
