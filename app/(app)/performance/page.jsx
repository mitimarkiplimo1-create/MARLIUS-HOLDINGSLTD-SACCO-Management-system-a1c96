import { and, eq } from 'drizzle-orm';
import { ActionForm } from '../../../components/action-form';
import { Field } from '../../../components/fields';
import { MonthPicker } from '../../../components/month-picker';
import { Empty, NoGroup, PageTitle } from '../../../components/page';
import { PrintButton } from '../../../components/print-button';
import { getDb } from '../../../db/index.js';
import { monthForms } from '../../../db/schema.js';
import { getWorkspace } from '../../../lib/auth';
import { monthName, shiftMonth, thisMonth } from '../../../lib/dates';
import { registerFor } from '../../../lib/ledger';
import { num } from '../../../lib/money';
import { pageMonth } from '../../../lib/page-month';
import { performanceOf } from '../../../lib/performance';
import { saveMonthForm } from '../../actions/register';

export const metadata = { title: 'Performance form' };

export default async function PerformancePage({ searchParams }) {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const month = pageMonth((await searchParams).month);
    const [{ rows: register }, [details = {}]] = await Promise.all([
        registerFor(group.id, month),
        getDb().select().from(monthForms).where(and(eq(monthForms.groupId, group.id), eq(monthForms.month, month)))
    ]);
    const { rows, totals, columns } = performanceOf(register);
    const field = (label, name, type = 'text') => <Field label={label} name={name} type={type} defaultValue={details[name] ?? ''} maxLength={120} />;

    return (
        <>
            <PageTitle
                title="Group monthly performance form"
                actions={
                    <>
                        <MonthPicker month={month} previous={shiftMonth(month, -1)} next={shiftMonth(month, 1)} max={thisMonth()} />
                        {rows.length > 0 && <a className="btn btn-quiet" href={`/performance/export?month=${month}`}>Download CSV</a>}
                        <PrintButton />
                    </>
                }
            >
                {group.name}, {monthName(month)}
            </PageTitle>

            <section className="sheet">
                {rows.length === 0 ? (
                    <Empty title={`No members in ${monthName(month)}`}>Choose another month, or import a register first.</Empty>
                ) : (
                    <div className="scroll">
                        <table className="book">
                            <thead><tr><th>M/No</th><th>Member name</th>{columns.map(([key, label]) => <th key={key} className="n whitespace-normal!">{label}</th>)}</tr></thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.memberId}><td>{r.accountNo}</td><td>{r.fullName}</td>{columns.map(([key]) => <td key={key} className="n">{num(r[key])}</td>)}</tr>
                                ))}
                            </tbody>
                            <tfoot><tr><td colSpan={2}>Total</td>{columns.map(([key]) => <td key={key} className="n">{num(totals[key])}</td>)}</tr></tfoot>
                        </table>
                    </div>
                )}
                <p className="mt-4 text-sm text-muted">“Shares This Month” is shown before fines, because this form takes fines off to reach the closing balance. Advances are not part of this form; see the register.</p>
            </section>

            <section className="sheet mt-6">
                <ActionForm action={saveMonthForm} submit="Save form details" buttonClass="no-print justify-self-start" keep key={`${group.id}${month}`}>
                    <input type="hidden" name="groupId" value={group.id} />
                    <input type="hidden" name="month" value={month} />
                    <h2>Form details</h2>
                    <div className="grid gap-4 sm:grid-cols-3">{field('Officer name', 'officerName')}{field('Form no.', 'formNo')}{field('Date', 'formDate', 'date')}</div>
                    <h2 className="mt-2">Next meeting</h2>
                    <div className="grid gap-4 sm:grid-cols-3">
                        {field('Date', 'nextDate', 'date')}{field('Time', 'nextTime', 'time')}{field('Venue', 'nextVenue')}
                        {field('Route', 'nextRoute')}{field('Stage', 'nextStage')}{field('Landmark', 'nextLandmark')}
                    </div>
                </ActionForm>
            </section>
        </>
    );
}
