import Link from 'next/link';
import { ActionForm } from '../../../components/action-form';
import { EntryTable } from '../../../components/entries';
import { Field, MemberSelect } from '../../../components/fields';
import { Empty, NoGroup, PageTitle } from '../../../components/page';
import { PaymentForm } from '../../../components/payment-form';
import { getWorkspace } from '../../../lib/auth';
import { today } from '../../../lib/dates';
import { entriesFor, membersWithBalances } from '../../../lib/ledger';
import { recordAdjustment } from '../../actions/money';

export const metadata = { title: 'Savings & payments' };

export default async function PaymentsPage({ searchParams }) {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const { member } = await searchParams;
    const [members, entries] = await Promise.all([membersWithBalances(group.id), entriesFor({ groupId: group.id, limit: 50 })]);
    const people = members.filter((m) => m.status === 'active' || m.shares || m.loan || m.advance);
    const chosen = people.some((m) => m.id === member) ? member : '';
    const admin = person.role === 'admin';
    const formGroup = { id: group.id, name: group.name, loanRate: group.loanRate, roundingStep: group.roundingStep, rfAmount: group.rfAmount };
    const slim = people.map(({ id, accountNo, fullName, shares, loan, advance }) => ({ id, accountNo, fullName, shares, loan, advance }));
    return (
        <>
            <PageTitle title="Savings & payments">{group.name}</PageTitle>
            {people.length === 0 ? (
                <div className="sheet"><Empty title="Register a member first"><Link className="link" href="/members">Go to Members</Link></Empty></div>
            ) : (
                <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
                    <section className="sheet"><PaymentForm key={`${group.id}${chosen}`} owner={person.id} group={formGroup} members={slim} initialMember={chosen} today={today()} /></section>
                    <section className="sheet">
                        <h2 className="mb-1">Change shares</h2>
                        <p className="mb-4 text-sm text-muted">For money that did not come in as a payment.</p>
                        <ActionForm action={recordAdjustment} submit="Save change" buttonClass="btn-quiet" key={group.id}>
                            <input type="hidden" name="groupId" value={group.id} />
                            <MemberSelect members={slim} />
                            <Field label="What happened">
                                <select className="input" name="kind">
                                    <option value="bonus">Bonus credited to shares</option>
                                    <option value="withdrawal">Shares withdrawn</option>
                                    {admin && <option value="correction">Correction (+ or -)</option>}
                                </select>
                            </Field>
                            <Field label="Amount" name="amount" type="number" step="0.01" inputMode="decimal" required />
                            <Field label="Date" name="entryDate" type="date" defaultValue={today()} max={today()} required />
                            <Field label="Reason" name="notes" required maxLength={500} placeholder="2026 bonus" />
                        </ActionForm>
                    </section>
                </div>
            )}
            <section className="sheet mt-6">
                <h2 className="mb-3">Recent entries</h2>
                <EntryTable rows={entries} canCancel={admin} />
            </section>
        </>
    );
}
