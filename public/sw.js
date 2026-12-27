// Keeps the last seen copy of each page on the phone so the app opens without a connection.
// Pages always come from the network when it answers. Money is never sent from here; see lib/client/outbox.js.
const PAGES = 'pages-v1';
const FILES = 'files-v1';
const BASICS = ['/offline.html', '/manifest.webmanifest', '/icons/icon-48.png', '/icons/icon-192.png'];
const SLOW_MS = 8000;
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_VISITED = 60;
const LOCAL = self.location.hostname === 'localhost';

let run = 0; // goes up when saved pages are cleared, which stops a save that is still going

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(caches.open(FILES).then((cache) => cache.addAll(BASICS)));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            for (const name of await caches.keys()) if (name !== PAGES && name !== FILES) await caches.delete(name);
            await self.clients.claim();
        })()
    );
});

self.addEventListener('message', (event) => {
    if (event.data?.type === 'save') event.waitUntil(savePages(event.data.pages));
    if (event.data?.type === 'clear') {
        run++;
        event.waitUntil(caches.delete(PAGES));
    }
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (request.mode === 'navigate') event.respondWith(openPage(event, url));
    // Built files have a new name whenever they change, except on a developer's machine.
    else if (url.pathname.startsWith('/_next/static/')) event.respondWith(LOCAL ? networkFirst(request) : cacheFirst(request));
    else if (BASICS.includes(url.pathname)) event.respondWith(cacheThenUpdate(event));
});

async function cacheFirst(request) {
    const cache = await caches.open(FILES);
    const kept = await cache.match(request);
    if (kept) return kept;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
}

/** Answers from the phone at once and fetches a newer copy for next time. */
async function cacheThenUpdate(event) {
    const cache = await caches.open(FILES);
    const update = fetch(event.request).then(async (response) => {
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
    });
    const kept = await cache.match(event.request);
    if (!kept) return update;
    event.waitUntil(update.catch(() => {}));
    return kept;
}

async function networkFirst(request) {
    const cache = await caches.open(FILES);
    try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
    } catch (error) {
        const kept = await cache.match(request);
        if (kept) return kept;
        throw error;
    }
}

// Names can contain brackets, such as app_(app)_page.js.
const builtFiles = (html) => html.match(/\/_next\/static\/[^"'\\\s<>]+/g) ?? [];

const isPage = (url, response) =>
    response.ok && !response.redirected && url.pathname !== '/login' && (response.headers.get('content-type') || '').includes('text/html');

async function openPage(event, url) {
    const started = run;
    const network = fetch(event.request).then((response) => {
        if (isPage(url, response)) event.waitUntil(keepPage(url, response.clone(), started));
        return response;
    });
    const kept = await findPage(url);
    if (!kept) return network.catch(() => caches.match('/offline.html'));

    const slow = new Promise((resolve) => setTimeout(resolve, SLOW_MS, null));
    return (await Promise.race([network.catch(() => null), slow])) ?? kept;
}

/** The saved copy, marked with the time it was saved so the app can say how old the figures are. */
async function findPage(url) {
    const cache = await caches.open(PAGES);
    // A payment link that names a member can fall back to the plain payment page. A register month cannot.
    const response = await cache.match(url.href, { ignoreSearch: url.pathname === '/payments' });
    const savedAt = Number(response?.headers.get('x-saved-at'));
    if (!savedAt || Date.now() - savedAt > KEEP_MS) return null;
    const html = (await response.text()).replace('<html', `<html data-saved="${savedAt}"`);
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function keepPage(url, response, started) {
    const html = await response.text();
    const files = await caches.open(FILES);
    const needed = new Set(builtFiles(html));
    await Promise.all(
        [...needed].map(async (file) => {
            if (await files.match(file)) return;
            const found = await fetch(file).catch(() => null);
            if (found?.ok) await files.put(file, found);
        })
    );
    if (started !== run) return needed;
    const pages = await caches.open(PAGES);
    await pages.put(url.href, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'x-saved-at': String(Date.now()) } }));
    return needed;
}

async function savePages(paths) {
    const started = run;
    const wanted = new Set(paths.map((path) => new URL(path, self.location.origin).href));
    for (const href of wanted) {
        if (started !== run) return;
        const response = await fetch(href).catch(() => null);
        // No connection, or signed out: keep what is already there.
        if (!response || !isPage(new URL(href), response)) return;
        await keepPage(new URL(href), response, started);
    }
    await tidy(wanted);
}

/** Drops the oldest visited pages, and files left over from earlier versions of the app. */
async function tidy(wanted) {
    const pages = await caches.open(PAGES);
    const visited = (await pages.keys()).filter((request) => !wanted.has(request.url));
    for (const request of visited.slice(0, Math.max(0, visited.length - MAX_VISITED))) await pages.delete(request);

    const used = new Set();
    for (const request of await pages.keys()) {
        const html = await (await pages.match(request)).text();
        for (const file of builtFiles(html)) used.add(new URL(file, self.location.origin).href);
    }
    const files = await caches.open(FILES);
    for (const request of await files.keys()) {
        if (!request.url.includes('/_next/static/') || used.has(request.url)) continue;
        // Fonts and parts loaded later are not named in the page, so only old files are dropped.
        const fetchedAt = Date.parse((await files.match(request)).headers.get('date'));
        if (Date.now() - fetchedAt > KEEP_MS) await files.delete(request);
    }
}
