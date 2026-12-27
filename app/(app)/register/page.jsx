import Link from 'next/link';
import { ActionForm } from '../../../components/action-form';
import { AttendanceCells } from '../../../components/attendance-cell';
import { MonthPicker } from '../../../components/month-picker';
import { Empty, NoGroup, PageTitle } from '../../../components/page';
import { PrintButton } from '../../../components/print-button';
import { RegisterImport } from '../../../components/register-import';
import { getWorkspace } from '../../../lib/auth';
import { monthName, shiftMonth, thisMonth } from '../../../lib/dates';
import { registerFor } from '../../../lib/ledger';
import { num, round2 } from '../../../lib/money';
import { pageMonth } from '../../../lib/page-month';
import { COLUMNS, totalsOf } from '../../../lib/register';
import { addAdvanceCharges, undoImport } from '../../actions/register';

export const metadata = { title: 'Monthly register' };

export default async function RegisterPage({ searchParams }) {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const month = pageMonth((await searchParams).month);
    const { rows, batchIds } = await registerFor(group.id, month);
    const totals = totalsOf(rows);
    const uncharged = rows.filter((r) => r.advanceBefore > 0 && !r.openedHere && r.advanceCharged === 0).length;
    const percent = round2(group.advanceRate * 100);

    return (
        <>
            <PageTitle
                title={`Register, ${monthName(month)}`}
                actions={
                    <>
                        <MonthPicker month={month} previous={shiftMonth(month, -1)} next={shiftMonth(month, 1)} max={thisMonth()} />
                        {rows.length > 0 && <a className="btn btn-quiet" href={`/register/export?month=${month}`}>Download CSV</a>}
                        <PrintButton />
                    </>
                }
            >
                Group {group.code} {group.name}. Filled in from the payments, loans and advances you record.
            </PageTitle>

            {uncharged > 0 && percent > 0 && (
                <section className="no-print mb-6 rounded-lg border-l-4 border-ochre bg-white p-4">
                    <ActionForm action={addAdvanceCharges} submit={`Add ${percent}% charge`} buttonClass="btn-small" className="flex flex-wrap items-center justify-between gap-3" key={month}>
                        <input type="hidden" name="groupId" value={group.id} />
                        <input type="hidden" name="month" value={month} />
                        <p className="text-sm">{uncharged} {uncharged === 1 ? 'advance has' : 'advances have'} no monthly charge for {monthName(month)} yet.</p>
                    </ActionForm>
                </section>
            )}

            <section className="sheet">
                {rows.length === 0 ? (
                    <Empty title={`No members in ${monthName(month)}`}>Register members, or import a register file below.</Empty>
                ) : (
                    <div className="scroll">
                        <table className="book book-wide">
                            <thead>
                                <tr><th>Member</th><th>A/C</th>{COLUMNS.map(([key, label]) => <th key={key} className="n">{label}</th>)}<th>Attendance</th><th>Notes</th></tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.memberId}>
                                        <td><Link className="link" href={`/members/${r.memberId}`}>{r.fullName}</Link></td>
                                        <td>{r.accountNo}</td>
                                        {COLUMNS.map(([key]) => <td key={key} className={`n ${r[key] === 0 ? 'text-muted/60' : ''}`}>{num(r[key])}</td>)}
                                        <AttendanceCells key={`${month}${r.memberId}`} owner={person.id} group={{ id: group.id, name: group.name }} memberId={r.memberId} month={month} name={`${r.accountNo} ${r.fullName}`} status={r.attendance} notes={r.notes} />
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr><td>Total</td><td />{COLUMNS.map(([key]) => <td key={key} className="n">{num(totals[key])}</td>)}<td>{rows.filter((r) => r.attendance === 'present').length} present</td><td /></tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </section>

            <section className="sheet no-print mt-6">
                <h2 className="mb-1">Import a register</h2>
                <p className="mb-4 max-w-[65ch] text-sm text-muted">Loads a month kept in a spreadsheet. New members, and the group if it is not here yet, are added for you. Import the oldest month first.</p>
                <RegisterImport />
                {person.role === 'admin' && batchIds.map((id) => (
                    <div key={id} className="mt-5 border-t border-rule pt-4">
                        <ActionForm
                            action={undoImport} submit="Undo import" buttonClass="btn-quiet btn-small" className="flex flex-wrap items-center gap-3"
                            confirm={`Undo the ${monthName(month)} import? Its entries will no longer count.`}
                        >
                            <input type="hidden" name="groupId" value={group.id} />
                            <input type="hidden" name="batchId" value={id} />
                            <p className="text-sm">{monthName(month)} came from an imported file.</p>
                        </ActionForm>
                    </div>
                ))}
            </section>
        </>
    );
}
