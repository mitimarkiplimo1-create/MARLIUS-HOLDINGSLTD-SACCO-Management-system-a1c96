import Link from 'next/link';
import { desc, eq, inArray } from 'drizzle-orm';
import { ActionForm } from '../../../components/action-form';
import { Field } from '../../../components/fields';
import { LoanForm } from '../../../components/loan-form';
import { Empty, NoGroup, PageTitle } from '../../../components/page';
import { getDb } from '../../../db/index.js';
import { guarantors, loans } from '../../../db/schema.js';
import { getWorkspace } from '../../../lib/auth';
import { showDate, today } from '../../../lib/dates';
import { membersWithBalances } from '../../../lib/ledger';
import { kes, num, round2, sum } from '../../../lib/money';
import { decideLoan, disburseLoan } from '../../actions/money';

export const metadata = { title: 'Loans' };

const STATUS = { pending: 'Waiting for approval', approved: 'Approved, not paid out', disbursed: 'Being repaid', completed: 'Repaid', rejected: 'Rejected' };
const ORDER = ['pending', 'approved', 'disbursed', 'completed', 'rejected'];

export default async function LoansPage() {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const db = getDb();
    const [members, list] = await Promise.all([
        membersWithBalances(group.id),
        db.select().from(loans).where(eq(loans.groupId, group.id)).orderBy(desc(loans.createdAt))
    ]);
    const backers = list.length ? await db.select().from(guarantors).where(inArray(guarantors.loanId, list.map((l) => l.id))) : [];
    const memberOf = new Map(members.map((m) => [m.id, m]));
    const owing = members.filter((m) => m.loan > 0);
    const active = members.filter((m) => m.status === 'active').map(({ id, accountNo, fullName }) => ({ id, accountNo, fullName }));
    const sorted = [...list].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

    return (
        <>
            <PageTitle title="Loans">{group.name}. Interest is {round2(group.loanRate * 100)}% a month on the balance still owed.</PageTitle>
            <div className="grid items-start gap-6 xl:grid-cols-[1fr_24rem]">
                <div className="grid min-w-0 gap-6">
                    <section className="sheet">
                        <h2 className="mb-3">Applications and loans</h2>
                        {!sorted.length && <Empty title="No loan applications">Loans brought in from a register show under “Balances owed”.</Empty>}
                        <ul className="divide-y divide-rule">
                            {sorted.map((loan) => {
                                const m = memberOf.get(loan.memberId);
                                const support = backers.filter((b) => b.loanId === loan.id);
                                return (
                                    <li key={loan.id} className="py-4 first:pt-0 last:pb-0">
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <h3 className="text-lg"><Link className="link" href={`/members/${m.id}`}>{m.fullName}</Link> · {kes(loan.principal)}</h3>
                                            <span className="tag">{STATUS[loan.status]}</span>
                                        </div>
                                        <p className="mt-1 text-sm text-muted">
                                            {loan.termMonths} months at {round2(loan.monthlyRate * 100)}%. Applied {showDate(loan.appliedOn)}{loan.issuedOn && `, paid out ${showDate(loan.issuedOn)}`}.
                                            {support.length > 0 && ` Guaranteed by ${support.map((b) => `${memberOf.get(b.memberId)?.fullName}${b.amount ? ` (${kes(b.amount)})` : ''}`).join(', ')}.`}
                                            {loan.notes && ` ${loan.notes}`}
                                        </p>
                                        {loan.status === 'pending' && person.role === 'admin' && (
                                            <ActionForm action={decideLoan} className="mt-3 flex flex-wrap items-center gap-2">
                                                <input type="hidden" name="groupId" value={group.id} />
                                                <input type="hidden" name="loanId" value={loan.id} />
                                                <button className="btn btn-small" name="decision" value="approve">Approve</button>
                                                <button className="btn btn-small btn-quiet" name="decision" value="reject">Reject</button>
                                            </ActionForm>
                                        )}
                                        {loan.status === 'approved' && (
                                            <ActionForm action={disburseLoan} submit="Mark as paid out" buttonClass="btn-small" className="mt-3 flex flex-wrap items-end gap-3">
                                                <input type="hidden" name="groupId" value={group.id} />
                                                <input type="hidden" name="loanId" value={loan.id} />
                                                <Field label="Date paid out" name="entryDate" type="date" defaultValue={today()} max={today()} required />
                                            </ActionForm>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                    {owing.length > 0 && (
                        <section className="sheet">
                            <h2 className="mb-3">Balances owed</h2>
                            <div className="scroll">
                                <table className="book">
                                    <thead><tr><th>Account</th><th>Member</th><th className="n">Shares</th><th className="n">Loan owed</th></tr></thead>
                                    <tbody>{owing.map((m) => <tr key={m.id}><td>{m.accountNo}</td><td><Link className="link" href={`/members/${m.id}`}>{m.fullName}</Link></td><td className="n">{num(m.shares)}</td><td className="n">{num(m.loan)}</td></tr>)}</tbody>
                                    <tfoot><tr><td colSpan={3}>Total</td><td className="n">{num(sum(owing.map((m) => m.loan)))}</td></tr></tfoot>
                                </table>
                            </div>
                        </section>
                    )}
                </div>
                <section className="sheet">
                    <h2 className="mb-4">New application</h2>
                    {active.length ? (
                        <LoanForm key={group.id} group={{ id: group.id, loanRate: group.loanRate, roundingStep: group.roundingStep }} members={active} today={today()} />
                    ) : (
                        <p className="text-sm">Register a member first under <Link className="link" href="/members">Members</Link>.</p>
                    )}
                </section>
            </div>
        </>
    );
}
