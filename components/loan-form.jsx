'use client';

import { useState } from 'react';
import { applyForLoan } from '../app/actions/money';
import { chargeOn, kes, round2, termFor } from '../lib/money';
import { ActionForm } from './action-form';
import { Field, MemberSelect, Money } from './fields';

export function LoanForm({ group, members, today }) {
    const [amount, setAmount] = useState('');
    const [memberId, setMemberId] = useState('');
    const principal = Number(amount);
    const term = termFor(principal);
    const others = members.filter((m) => m.id !== memberId);
    return (
        <ActionForm action={applyForLoan} submit="Save application" onDone={() => { setAmount(''); setMemberId(''); }}>
            <input type="hidden" name="groupId" value={group.id} />
            <MemberSelect members={members} value={memberId} onChange={(e) => setMemberId(e.target.value)} />
            <Money label="Loan amount" name="principal" min="5000" step="5000" required value={amount} onChange={(e) => setAmount(e.target.value)} hint="Multiples of KSh 5,000" />
            {term && (
                <p className="rounded-md bg-tint px-3 py-2 text-sm" aria-live="polite">
                    {term} months. About {kes(round2(principal / term))} principal a month, plus {kes(chargeOn(principal, group.loanRate, group.roundingStep))} interest in the first month, falling as the loan is repaid.
                </p>
            )}
            <Field label="Application date" name="appliedOn" type="date" defaultValue={today} max={today} required />
            <details>
                <summary className="link w-fit text-sm">Add guarantors</summary>
                <div className="mt-3 grid gap-4">
                    {[1, 2, 3].map((n) => (
                        <div key={n} className="grid grid-cols-[1fr_7rem] gap-3">
                            <MemberSelect members={others} name={`guarantor${n}`} label={`Guarantor ${n}`} required={false} empty="None" />
                            <Money label="Amount" name={`guaranteed${n}`} />
                        </div>
                    ))}
                </div>
            </details>
            <Field label="Notes" name="notes" maxLength={500} />
        </ActionForm>
    );
}
