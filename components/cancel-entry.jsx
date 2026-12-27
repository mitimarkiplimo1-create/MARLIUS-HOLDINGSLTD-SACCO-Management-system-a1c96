'use client';

import { useRef } from 'react';
import { voidEntry } from '../app/actions/money';
import { ActionForm } from './action-form';
import { Field } from './fields';

export function CancelEntry({ entryId, groupId, label }) {
    const dialog = useRef(null);
    return (
        <>
            <button className="btn btn-quiet btn-small" onClick={() => dialog.current.showModal()} aria-label={`Cancel ${label}`}>
                Cancel
            </button>
            <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-lg p-6 text-left text-ink backdrop:bg-navy-deep/60">
                <h2>Cancel this entry?</h2>
                <p className="mt-1 mb-4 text-sm text-muted">{label}. The entry stays in the history, but no longer counts.</p>
                <ActionForm action={voidEntry} submit="Cancel entry" buttonClass="btn-danger" onDone={() => dialog.current?.close()}>
                    <input type="hidden" name="entryId" value={entryId} />
                    <input type="hidden" name="groupId" value={groupId} />
                    <Field label="Reason" name="reason" required maxLength={300} />
                </ActionForm>
                <button className="btn btn-quiet mt-3 w-full" onClick={() => dialog.current.close()}>Keep entry</button>
            </dialog>
        </>
    );
}
