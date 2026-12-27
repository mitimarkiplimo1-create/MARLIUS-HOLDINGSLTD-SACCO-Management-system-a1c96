import Link from 'next/link';
import { EntryTable } from '../../components/entries';
import { NoGroup, PageTitle } from '../../components/page';
import { getWorkspace } from '../../lib/auth';
import { monthName, thisMonth } from '../../lib/dates';
import { entriesFor, groupTotals } from '../../lib/ledger';
import { kes, num, sum } from '../../lib/money';

export default async function Dashboard() {
    const { person, groups, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const month = thisMonth();
    const [totals, recent] = await Promise.all([
        groupTotals(groups.map((g) => g.id), month),
        entriesFor({ groupId: group.id, limit: 8 })
    ]);
    const t = totals.get(group.id);
    const all = [...totals.values()];

    return (
        <>
            <PageTitle
                title={group.name}
                actions={
                    <>
                        <Link href="/payments" className="btn">Record a payment</Link>
                        <Link href="/register" className="btn btn-quiet">Open the register</Link>
                    </>
                }
            >
                Group {group.code}, {t.members} active {t.members === 1 ? 'member' : 'members'}
            </PageTitle>

            <section className="grid overflow-hidden rounded-lg border border-rule bg-white md:grid-cols-[1.3fr_1fr]" aria-label="Balances">
                <div className="bg-navy-deep p-6 text-white sm:p-8">
                    <p className="text-sm text-white/80">Savings and shares</p>
                    <p className="mt-1 font-display text-4xl font-bold sm:text-5xl">{kes(t.shares)}</p>
                    <p className="mt-6 w-fit border-b-4 border-double border-ochre pb-1 text-sm">
                        {kes(t.collected)} collected in {monthName(month)}
                    </p>
                </div>
                <dl className="grid content-center divide-y divide-rule px-6 sm:px-8">
                    {[['Loans outstanding', t.loan], ['Advances outstanding', t.advance], [`Interest in ${monthName(month)}`, t.interest]].map(([label, value]) => (
                        <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 py-4">
                            <dt className="text-sm text-muted">{label}</dt>
                            <dd className="font-display text-xl font-semibold">{kes(value)}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            {groups.length > 1 && (
                <section className="sheet mt-6">
                    <h2 className="mb-3">All groups</h2>
                    <div className="scroll">
                        <table className="book">
                            <thead>
                                <tr><th>Group</th><th className="n">Members</th><th className="n">Shares</th><th className="n">Loans</th><th className="n">Advances</th><th className="n">Collected this month</th></tr>
                            </thead>
                            <tbody>
                                {groups.map((g) => {
                                    const r = totals.get(g.id);
                                    return (
                                        <tr key={g.id}>
                                            <td>{g.name}<span className="block text-xs text-muted">{g.code}</span></td>
                                            <td className="n">{r.members}</td><td className="n">{num(r.shares)}</td><td className="n">{num(r.loan)}</td><td className="n">{num(r.advance)}</td><td className="n">{num(r.collected)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <td>Total</td>
                                    {['members', 'shares', 'loan', 'advance', 'collected'].map((key) => <td key={key} className="n">{num(sum(all.map((r) => r[key])))}</td>)}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </section>
            )}

            <section className="sheet mt-6">
                <h2 className="mb-3">Latest entries</h2>
                <EntryTable rows={recent} />
            </section>
        </>
    );
}
