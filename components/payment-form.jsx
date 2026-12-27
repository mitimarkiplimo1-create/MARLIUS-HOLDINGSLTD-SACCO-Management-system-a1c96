'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { record, useOutbox } from '../lib/client/outbox';
import { today as todayNow } from '../lib/dates';
import { chargeOn, kes, round2 } from '../lib/money';
import { ActionForm } from './action-form';
import { Field, MemberSelect, Money } from './fields';

const blank = (rf) => ({ cash: '', nonCash: '', charges: '', registration: '', rf: rf ? String(rf) : '', fines: '', interest: '', principal: '', advanceRepaid: '' });

export function PaymentForm({ owner, group, members, initialMember, today }) {
    const router = useRouter();
    const [memberId, setMemberId] = useState(initialMember);
    const waiting = useOutbox().filter((i) => i.type === 'payment' && i.payload.memberId === memberId).length;

    // A page saved yesterday would otherwise offer yesterday's date.
    const [latest, setLatest] = useState(today);
    const [date, setDate] = useState(today);
    useEffect(() => {
        const now = todayNow();
        if (now === today) return;
        setLatest(now);
        setDate(now);
    }, [today]);
    const member = members.find((m) => m.id === memberId);
    const interestDue = (m) => (m?.loan > 0 ? String(chargeOn(m.loan, group.loanRate, group.roundingStep)) : '');
    const [v, setV] = useState({ ...blank(group.rfAmount), interest: interestDue(member) });
    const [method, setMethod] = useState('mpesa');

    const bind = (name) => ({ name, value: v[name], onChange: (e) => setV({ ...v, [name]: e.target.value }) });
    const n = (name) => Number(v[name]) || 0;
    const paid = round2(n('cash') + n('nonCash') - n('charges'));
    const toShares = round2(paid - n('registration') - n('rf') - n('fines') - n('interest') - n('principal') - n('advanceRepaid'));
    const started = n('cash') + n('nonCash') > 0;

    function pick(event) {
        const next = members.find((m) => m.id === event.target.value);
        setMemberId(next?.id ?? '');
        setV({ ...v, interest: interestDue(next), principal: '', advanceRepaid: '' });
    }

    async function save(form) {
        const { requestId, ...payload } = Object.fromEntries(form);
        const result = await record({ id: requestId, type: 'payment', owner, payload, member: `${member.accountNo} ${member.fullName}`, group: group.name });
        if (result.ok && !result.kept) router.refresh();
        return result;
    }

    function clear() {
        setMemberId('');
        setV(blank(group.rfAmount));
    }

    return (
        <ActionForm action={save} submit="Save payment" onDone={clear} keep disabled={started && toShares < 0} className="grid gap-5">
            <input type="hidden" name="groupId" value={group.id} />
            <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
                <MemberSelect members={members} value={memberId} onChange={pick} />
                <Field label="Date received" name="entryDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={latest} required />
            </div>
            {member && <p className="text-sm text-muted">Shares {kes(member.shares)}. Loan owed {kes(member.loan)}. Advance owed {kes(member.advance)}.{waiting > 0 && ` ${waiting} ${waiting === 1 ? 'payment' : 'payments'} for this member not sent yet, so these will change.`}</p>}

            <fieldset>
                <legend className="mb-2 font-display text-lg font-semibold">Received</legend>
                <div className="grid gap-4 sm:grid-cols-3">
                    <Money label="Cash" {...bind('cash')} />
                    <Money label="Non-cash" {...bind('nonCash')} />
                    <Money label="Charges taken off" {...bind('charges')} />
                </div>
                {n('nonCash') > 0 && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Non-cash paid by">
                            <select className="input" name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
                                <option value="mpesa">M-Pesa</option><option value="bank">Bank</option><option value="bonus">Member’s bonus</option><option value="other">Other</option>
                            </select>
                        </Field>
                        <Field label={method === 'mpesa' ? 'M-Pesa code' : 'Reference'} name="reference" required={method === 'mpesa'} maxLength={40} autoCapitalize="characters" />
                    </div>
                )}
            </fieldset>

            <fieldset>
                <legend className="mb-2 font-display text-lg font-semibold">Split into</legend>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <Money label="Loan interest" {...bind('interest')} disabled={!member?.loan} />
                    <Money label="Loan principal" {...bind('principal')} max={member?.loan} disabled={!member?.loan} />
                    <Money label="Advance repaid" {...bind('advanceRepaid')} max={member?.advance} disabled={!member?.advance} />
                    <Money label="RF" {...bind('rf')} />
                    <Money label="Fines / welfare" {...bind('fines')} />
                    <Money label="Registration" {...bind('registration')} />
                </div>
            </fieldset>

            <Field label="Notes" name="notes" maxLength={500} />
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-b-4 border-t-navy border-b-navy py-3 [border-bottom-style:double]" aria-live="polite">
                <span className="text-sm">Paid {kes(started ? paid : 0)}. The rest goes to shares:</span>
                <strong className={`font-display text-2xl ${started && toShares < 0 ? 'text-brick' : ''}`}>{kes(started ? toShares : 0)}</strong>
            </div>
            {started && toShares < 0 && <p role="alert" className="text-sm text-brick">The split is {kes(-toShares)} more than was paid.</p>}
        </ActionForm>
    );
}
