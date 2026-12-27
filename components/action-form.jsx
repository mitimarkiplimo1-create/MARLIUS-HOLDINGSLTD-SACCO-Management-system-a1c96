'use client';

import { useRef, useState, useTransition } from 'react';

export function Notice({ result }) {
    if (!result) return null;
    const text = result.ok ? result.message : result.error;
    if (!text) return null;
    return (
        <p
            role={result.ok ? 'status' : 'alert'}
            className={`rounded-md border-l-4 px-3 py-2 text-sm ${
                result.ok ? 'border-leaf bg-leaf/10 text-leaf' : 'border-brick bg-brick/10 text-brick'
            }`}
        >
            {text}
        </p>
    );
}

/** A form that keeps what was typed when saving fails, and cannot save the same entry twice. */
export function ActionForm({ action, children, submit, buttonClass = '', className = 'grid gap-4', keep = false, onDone, disabled, confirm }) {
    const [result, setResult] = useState(null);
    const [pending, startTransition] = useTransition();
    const requestId = useRef(null);

    function handleSubmit(event) {
        event.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const form = event.currentTarget;
        const data = new FormData(form, event.nativeEvent.submitter);
        requestId.current ??= crypto.randomUUID();
        data.set('requestId', requestId.current);
        startTransition(async () => {
            let outcome;
            try {
                outcome = await action(data);
            } catch {
                outcome = { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
            }
            setResult(outcome);
            if (outcome.ok) {
                requestId.current = null;
                if (!keep) form.reset();
                onDone?.(outcome);
            }
        });
    }

    return (
        <form onSubmit={handleSubmit} className={className}>
            {children}
            <Notice result={result} />
            {submit && (
                <button className={`btn ${buttonClass}`} disabled={pending || disabled}>
                    {pending ? 'Saving…' : submit}
                </button>
            )}
        </form>
    );
}
