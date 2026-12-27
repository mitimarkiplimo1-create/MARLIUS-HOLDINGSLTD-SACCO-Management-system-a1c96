import Link from 'next/link';
import { ActionForm } from '../../../components/action-form';
import { Field, MemberSelect, Money } from '../../../components/fields';
import { Empty, NoGroup, PageTitle } from '../../../components/page';
import { getWorkspace } from '../../../lib/auth';
import { today } from '../../../lib/dates';
import { membersWithBalances } from '../../../lib/ledger';
import { num, round2, sum } from '../../../lib/money';
import { issueAdvance } from '../../actions/money';

export const metadata = { title: 'Advances' };

export default async function AdvancesPage() {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const members = await membersWithBalances(group.id);
    const owing = members.filter((m) => m.advance > 0);
    const active = members.filter((m) => m.status === 'active');
    return (
        <>
            <PageTitle title="Advances">
                {group.name}. The {round2(group.advanceRate * 100)}% monthly charge is added from the <Link className="link" href="/register">monthly register</Link>.
            </PageTitle>
            <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
                <section className="sheet min-w-0">
                    {owing.length ? (
                        <div className="scroll">
                            <table className="book">
                                <thead><tr><th>Account</th><th>Member</th><th className="n">Shares</th><th className="n">Advance owed</th></tr></thead>
                                <tbody>{owing.map((m) => <tr key={m.id}><td>{m.accountNo}</td><td><Link className="link" href={`/members/${m.id}`}>{m.fullName}</Link></td><td className="n">{num(m.shares)}</td><td className="n">{num(m.advance)}</td></tr>)}</tbody>
                                <tfoot><tr><td colSpan={3}>Total</td><td className="n">{num(sum(owing.map((m) => m.advance)))}</td></tr></tfoot>
                            </table>
                        </div>
                    ) : (
                        <Empty title="No advances owed">Issue one with the form on this page.</Empty>
                    )}
                </section>
                <section className="sheet">
                    <h2 className="mb-4">Issue an advance</h2>
                    <ActionForm action={issueAdvance} submit="Issue advance" key={group.id} disabled={!active.length}>
                        <input type="hidden" name="groupId" value={group.id} />
                        <MemberSelect members={active} />
                        <Money label="Amount" name="amount" min="0.01" required />
                        <Field label="Date" name="entryDate" type="date" defaultValue={today()} max={today()} required />
                        <Field label="Notes" name="notes" maxLength={500} />
                    </ActionForm>
                </section>
            </div>
        </>
    );
}
