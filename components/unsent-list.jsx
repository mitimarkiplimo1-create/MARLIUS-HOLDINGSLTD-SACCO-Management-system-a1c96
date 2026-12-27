'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useConnection } from '../lib/client/connection';
import { removeItem, retryItem, sendWaiting, useOutbox } from '../lib/client/outbox';
import { monthName, showDate, showTime } from '../lib/dates';
import { kes } from '../lib/money';
import { Empty } from './page';

const PARTS = [
    ['cash', 'Cash'], ['nonCash', 'Non-cash'], ['charges', 'Charges'], ['interest', 'Interest'], ['principal', 'Loan principal'],
    ['advanceRepaid', 'Advance repaid'], ['rf', 'RF'], ['fines', 'Fines'], ['registration', 'Registration']
];

function describe({ type, payload: p }) {
    if (type === 'attendance') return `Attendance, ${monthName(p.month)}: ${p.status || 'not marked'}${p.notes ? `. ${p.notes}` : ''}`;
    const parts = PARTS.filter(([key]) => Number(p[key]) > 0).map(([key, label]) => `${label} ${kes(p[key])}`);
    return `Payment on ${showDate(p.entryDate)}. ${parts.join(', ')}.${p.reference ? ` Code ${p.reference.toUpperCase()}.` : ''}${p.notes ? ` ${p.notes}` : ''}`;
}

export function UnsentList({ owner }) {
    const router = useRouter();
    const { offline } = useConnection();
    const items = useOutbox();
    const mine = items.filter((i) => i.owner === owner);
    const others = items.length - mine.length;
    const [note, setNote] = useState('');
    const [pending, startTransition] = useTransition();

    const send = (work) =>
        startTransition(async () => {
            const sent = await work();
            setNote(sent ? `${sent} sent.` : 'Nothing was sent. Check the connection, or sign in again.');
            if (sent) router.refresh();
        });

    function remove(item) {
        if (window.confirm(`Remove this entry for ${item.member}? It has not been recorded anywhere else.`)) removeItem(item.id);
    }

    return (
        <div className="grid gap-4">
            {!mine.length && <Empty title="Everything is sent">Nothing is waiting on this phone.</Empty>}
            <ul className="divide-y divide-rule">
                {mine.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0">
                        <div className="min-w-0">
                            <p className="font-semibold">{item.member} <span className="font-normal text-muted">{item.group}</span></p>
                            <p className="text-sm">{describe(item)}</p>
                            <p className="text-xs text-muted">Recorded {showTime(item.savedAt)}</p>
                            {item.error && <p className="mt-1 text-sm text-brick">Refused: {item.error}</p>}
                        </div>
                        <div className="flex gap-2">
                            {item.error && <button className="btn btn-quiet btn-small" disabled={pending || offline} onClick={() => send(() => retryItem(item))}>Try again</button>}
                            <button className="btn btn-quiet btn-small" disabled={pending} onClick={() => remove(item)}>Remove</button>
                        </div>
                    </li>
                ))}
            </ul>
            {mine.some((i) => !i.error) && (
                <button className="btn justify-self-start" disabled={pending || offline} onClick={() => send(() => sendWaiting(owner))}>
                    {pending ? 'Sending…' : 'Send now'}
                </button>
            )}
            {note && <p role="status" className="text-sm">{note}</p>}
            {others > 0 && <p className="text-sm text-muted">{others} more {others === 1 ? 'was' : 'were'} recorded by someone else on this phone. They are sent when that person signs in here.</p>}
        </div>
    );
}
