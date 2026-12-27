'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { record, useOutbox } from '../lib/client/outbox';

export function AttendanceCells({ owner, group, memberId, month, name, status, notes }) {
    const router = useRouter();
    const id = `attendance ${owner} ${memberId} ${month}`;
    const waiting = useOutbox().find((i) => i.id === id);
    const [saved, setSaved] = useState({ status: status ?? '', notes });
    const [error, setError] = useState('');
    const [pending, startTransition] = useTransition();
    const [trying, setTrying] = useState(null);
    const now = trying ?? waiting?.payload ?? saved;

    function save(change) {
        const next = { status: now.status, notes: now.notes, ...change };
        setTrying(next);
        startTransition(async () => {
            const result = await record({ id, type: 'attendance', owner, payload: { groupId: group.id, memberId, month, ...next }, member: name, group: group.name });
            setError(result.ok ? '' : result.error);
            if (result.ok) setSaved(next);
            setTrying(null);
            if (result.ok && !result.kept) router.refresh();
        });
    }

    return (
        <>
            <td>
                <select
                    className="min-h-9 rounded-md border border-rule bg-white px-1.5 print:appearance-none print:border-0" aria-label={`Attendance, ${name}`} value={now.status} disabled={pending}
                    onChange={(e) => save({ status: e.target.value })}
                >
                    <option value="">Not marked</option><option value="present">Present</option><option value="absent">Absent</option>
                </select>
                {waiting && !error && <span className="block text-xs text-muted">Not sent yet</span>}
                {error && <span role="alert" className="block text-xs text-brick">{error}</span>}
            </td>
            <td>
                <input
                    className="min-h-9 w-44 rounded-md border border-rule bg-white px-2 print:border-0" aria-label={`Notes, ${name}`} key={waiting?.savedAt ?? 'sent'} defaultValue={now.notes} maxLength={500}
                    onBlur={(e) => e.target.value.trim() !== now.notes && save({ notes: e.target.value.trim() })}
                />
            </td>
        </>
    );
}
