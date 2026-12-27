'use client';

import { useState, useTransition } from 'react';
import { markAttendance } from '../app/actions/register';

export function AttendanceCells({ groupId, memberId, month, name, status, notes }) {
    const [mark, setMark] = useState(status ?? '');
    const [saved, setSaved] = useState({ mark: status ?? '', notes });
    const [error, setError] = useState('');
    const [pending, startTransition] = useTransition();

    function save(nextMark, nextNotes) {
        startTransition(async () => {
            const result = await markAttendance({ groupId, memberId, month, status: nextMark, notes: nextNotes }).catch(() => ({ ok: false, error: 'Not saved' }));
            if (result.ok) {
                setSaved({ mark: nextMark, notes: nextNotes });
                setError('');
            } else {
                setMark(saved.mark);
                setError(result.error);
            }
        });
    }

    return (
        <>
            <td>
                <select
                    className="min-h-9 rounded-md border border-rule bg-white px-1.5 print:appearance-none print:border-0" aria-label={`Attendance, ${name}`} value={mark} disabled={pending}
                    onChange={(e) => { setMark(e.target.value); save(e.target.value, saved.notes); }}
                >
                    <option value="">Not marked</option><option value="present">Present</option><option value="absent">Absent</option>
                </select>
                {error && <span role="alert" className="block text-xs text-brick">{error}</span>}
            </td>
            <td>
                <input
                    className="min-h-9 w-44 rounded-md border border-rule bg-white px-2 print:border-0" aria-label={`Notes, ${name}`} defaultValue={notes} maxLength={500}
                    onBlur={(e) => e.target.value.trim() !== saved.notes && save(saved.mark, e.target.value.trim())}
                />
            </td>
        </>
    );
}
