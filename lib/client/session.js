// Keeps someone signed in across lost connections and app restarts.
//
// The Identity library signs the person out if it tries to renew their hourly token
// without a connection, and its cookies vanish when an installed app is closed. So the
// app renews the token here instead, and gives up only when the server says no.
const STORE = 'gotrue.user';
const MONTH = 30 * 24 * 60 * 60;
const MARGIN_MS = 5 * 60 * 1000;

function setCookie(name, value) {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; secure; samesite=lax; max-age=${MONTH}`;
}

function keep(token) {
    setCookie('nf_jwt', token.access_token);
    if (token.refresh_token) setCookie('nf_refresh', token.refresh_token);
}

function read() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORE));
        return saved?.token?.access_token ? saved : null;
    } catch {
        return null;
    }
}

async function renew() {
    const saved = read();
    if (!saved) return 'signed-out';
    const { token } = saved;
    const expires = token.expires_at > 1e12 ? token.expires_at : token.expires_at * 1000;
    if (expires - Date.now() > MARGIN_MS) {
        keep(token);
        return 'ok';
    }

    let response;
    let fresh;
    try {
        response = await fetch('/.netlify/identity/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token.refresh_token }),
            signal: AbortSignal.timeout(20000)
        });
        fresh = await response.json();
    } catch {
        return 'unreachable'; // no connection, or a page that is not from the sign-in service
    }
    if (response.ok && fresh.access_token) {
        const next = { ...token, ...fresh, expires_at: Date.now() + fresh.expires_in * 1000 };
        localStorage.setItem(STORE, JSON.stringify({ ...saved, token: next }));
        keep(next);
        return 'ok';
    }
    if (fresh.error === 'invalid_grant') {
        localStorage.removeItem(STORE);
        return 'signed-out';
    }
    return 'unreachable';
}

/** 'ok', 'signed-out' or 'unreachable'. Two tabs never renew the same token at once. */
export const keepSession = () => (navigator.locks ? navigator.locks.request('sacco-session', renew) : renew());
