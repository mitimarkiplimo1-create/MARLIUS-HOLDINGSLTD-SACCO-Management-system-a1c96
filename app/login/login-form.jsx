'use client';

import { useEffect, useState } from 'react';
import {
    acceptInvite, AuthError, handleAuthCallback, login, MissingIdentityError, requestPasswordRecovery, signup, updateUser
} from '@netlify/identity';
import { Notice } from '../../components/action-form';
import { Field } from '../../components/fields';
import { clearPages } from '../../lib/client/connection';
import { keepSession } from '../../lib/client/session';

const COPY = {
    signin: { title: 'Sign in', button: 'Sign in' },
    signup: { title: 'Create a staff account', button: 'Create account' },
    forgot: { title: 'Reset your password', button: 'Send reset link' },
    password: { title: 'Choose a password', button: 'Save password' }
};

function explain(error, mode) {
    if (error instanceof MissingIdentityError) return 'Sign-in is not available on this address.';
    if (error instanceof AuthError) {
        if (/confirm/i.test(error.message)) return 'Confirm your email first: open the link we sent you.';
        if (/invalid_grant/i.test(error.message) || (mode === 'signin' && [400, 401].includes(error.status))) return 'No account matches that email and password. If you have not created an account in this app yet, do that first. Logins from the old app do not work here.';
        if (error.status === 403) return 'New accounts are switched off. Ask an administrator for an invitation.';
        if (error.status === 429) return 'A link was sent a few minutes ago. Check your inbox before asking for another.';
        if (/already.*registered/i.test(error.message)) return 'That email already has an account. Sign in, or reset the password.';
        if (error.message) return error.message;
    }
    return 'Something went wrong. Check your connection and try again.';
}

const enter = () => {
    window.location.href = '/';
};

export function LoginForm() {
    const [mode, setMode] = useState(null);
    const [inviteToken, setInviteToken] = useState(null);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);

    useEffect(() => {
        async function start() {
            try {
                const callback = await handleAuthCallback();
                if (callback?.type === 'recovery') return setMode('password');
                if (callback?.type === 'invite') {
                    setInviteToken(callback.token);
                    return setMode('password');
                }
                if (callback) return enter();

                // Someone returning after the hourly token expired is signed back in quietly.
                // The timestamp stops a loop if the server still does not accept them.
                const tried = Number(sessionStorage.getItem('resumed') || 0);
                if (Date.now() - tried > 15000 && (await keepSession()) === 'ok') {
                    sessionStorage.setItem('resumed', String(Date.now()));
                    return enter();
                }
                await clearPages(); // nobody is signed in, so no figures stay readable on this phone
            } catch (error) {
                setResult({ ok: false, error: explain(error, 'link') });
            }
            setMode('signin');
        }
        start();
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const email = String(form.get('email') || '').trim();
        const password = String(form.get('password') || '');
        setBusy(true);
        setResult(null);
        try {
            if (mode === 'signin') {
                await login(email, password);
                return enter();
            }
            if (mode === 'signup') {
                const user = await signup(email, password, { full_name: String(form.get('fullName')).trim() });
                if (user.emailVerified) return enter();
                setMode('signin');
                setResult({ ok: true, message: `Open the link sent to ${email} to confirm your account, then sign in.` });
            }
            if (mode === 'forgot') {
                await requestPasswordRecovery(email);
                setResult({ ok: true, message: 'If that address has an account, a reset link is on its way.' });
            }
            if (mode === 'password') {
                if (inviteToken) await acceptInvite(inviteToken, password);
                else await updateUser({ password });
                return enter();
            }
        } catch (error) {
            setResult({ ok: false, error: explain(error, mode) });
        }
        setBusy(false);
    }

    const change = (next) => {
        setMode(next);
        setResult(null);
    };

    if (!mode) return <p role="status" className="text-muted">Checking your sign-in…</p>;
    const { title, button } = COPY[mode];
    return (
        <div className="w-full max-w-sm">
            <h1>{title}</h1>
            {mode === 'signin' && (
                <p className="mt-2 text-sm">
                    First time in this app? <button className="link" onClick={() => change('signup')}>Create an account</button>
                </p>
            )}
            <form key={mode} onSubmit={handleSubmit} className="mt-6 grid gap-4">
                {mode === 'signup' && <Field label="Full name" name="fullName" autoComplete="name" required maxLength={120} />}
                {mode !== 'password' && <Field label="Email address" name="email" type="email" autoComplete="email" required />}
                {mode !== 'forgot' && (
                    <Field
                        label="Password"
                        name="password"
                        type="password"
                        required
                        minLength={mode === 'signin' ? undefined : 8}
                        hint={mode === 'signin' ? undefined : 'At least 8 characters'}
                        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    />
                )}
                <Notice result={result} />
                <button className="btn" disabled={busy}>{busy ? 'Please wait…' : button}</button>
            </form>
            {mode !== 'password' && (
                <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
                    {mode !== 'signin' && <button className="link" onClick={() => change('signin')}>Back to sign in</button>}
                    {mode === 'signin' && <button className="link" onClick={() => change('forgot')}>Forgot password</button>}
                </div>
            )}
        </div>
    );
}
