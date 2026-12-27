'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkImport, runImport } from '../app/actions/register';
import { kes } from '../lib/money';
import { Notice } from './action-form';

export function RegisterImport() {
    const router = useRouter();
    const picker = useRef(null);
    const [text, setText] = useState('');
    const [check, setCheck] = useState(null);
    const [result, setResult] = useState(null);
    const [pending, startTransition] = useTransition();
    const offline = { ok: false, error: 'Could not reach the server. Check your connection and try again.' };

    function choose(event) {
        const file = event.target.files[0];
        setCheck(null);
        setResult(null);
        if (!file) return;
        startTransition(async () => {
            const content = await file.text();
            setText(content);
            const outcome = await checkImport(content).catch(() => offline);
            if (outcome.ok) setCheck(outcome);
            else setResult(outcome);
        });
    }

    function confirm() {
        startTransition(async () => {
            const outcome = await runImport(text).catch(() => offline);
            setResult(outcome);
            if (outcome.ok) {
                setCheck(null);
                picker.current.value = '';
                router.push(`/register?month=${outcome.month}`);
            }
        });
    }

    const s = check?.summary;
    return (
        <div className="grid gap-4">
            <label className="field max-w-md">
                Register file (CSV)
                <input ref={picker} type="file" accept=".csv,text/csv" onChange={choose} disabled={pending} className="input py-2" />
                <small>Same columns as the exported register. Nothing is saved until you confirm.</small>
            </label>
            {pending && <p role="status" className="text-sm text-muted">Working…</p>}
            <Notice result={result} />
            {check?.errors.length > 0 && (
                <div role="alert" className="rounded-md border-l-4 border-brick bg-brick/10 px-4 py-3 text-sm">
                    <p className="font-semibold text-brick">This file was not imported. Correct these and choose it again:</p>
                    <ul className="mt-2 list-disc pl-5">{check.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>
                    {check.errors.length > 20 && <p className="mt-2">And {check.errors.length - 20} more.</p>}
                </div>
            )}
            {s && (
                <div className="rounded-md border border-rule bg-paper p-4 text-sm">
                    <p className="font-display text-lg font-semibold">{s.group}, {s.month}</p>
                    <p className="mt-1">
                        {s.members} members{s.newMembers > 0 && `, ${s.newMembers} of them new`}{s.newGroup && '. The group will be added'}. Every row and total adds up.
                    </p>
                    <p className="mt-1">Paid {kes(s.paid)}. Closing shares {kes(s.shares)}, loans {kes(s.loans)}, advances {kes(s.advances)}.</p>
                    {check.notices.length > 0 && <ul className="mt-2 list-disc pl-5">{check.notices.map((n) => <li key={n}>{n}</li>)}</ul>}
                    <button className="btn mt-4" onClick={confirm} disabled={pending}>Import {s.month}</button>
                </div>
            )}
        </div>
    );
}
