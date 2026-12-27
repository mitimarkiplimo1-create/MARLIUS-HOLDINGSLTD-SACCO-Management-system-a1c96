import { Empty } from './page';
import { CancelEntry } from './cancel-entry';
import { showDate } from '../lib/dates';
import { kes, num, round2 } from '../lib/money';

const KINDS = {
    opening: 'Brought forward',
    payment: 'Payment',
    withdrawal: 'Withdrawal',
    bonus: 'Bonus to shares',
    correction: 'Share correction',
    loan_issue: 'Loan paid out',
    advance_issue: 'Advance issued',
    advance_charge: 'Monthly advance charge'
};
const METHODS = { mpesa: 'M-Pesa', bank: 'Bank', bonus: 'From bonus', other: 'Other non-cash' };

function amountOf(e) {
    if (e.kind === 'payment') return round2(e.cash + e.nonCash - e.charges);
    if (e.kind === 'opening') return null;
    return e.adjustment || -e.withdrawal || e.loanIssued || e.advanceIssued || e.advanceCharge;
}

const PARTS = [
    ['openingShares', 'shares'], ['openingLoan', 'loan'], ['openingAdvance', 'advance'],
    ['shares', 'shares'], ['principal', 'loan'], ['interest', 'interest'], ['advanceRepaid', 'advance'],
    ['rf', 'RF'], ['fines', 'fines'], ['registration', 'registration'], ['charges', 'charges']
];

export function EntryTable({ rows, showMember = true, canCancel = false }) {
    if (!rows.length) return <Empty title="Nothing recorded yet">Entries appear here as soon as they are saved.</Empty>;
    return (
        <div className="scroll">
            <table className="book">
                <thead>
                    <tr>
                        <th>Date</th>
                        {showMember && <th>Member</th>}
                        <th>Entry</th>
                        <th className="n">KSh</th>
                        <th>Recorded by</th>
                        {canCancel && <th><span className="sr-only">Cancel</span></th>}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ entry: e, accountNo, fullName, recordedBy }) => {
                        const amount = amountOf(e);
                        const split = PARTS.filter(([key]) => e[key] > 0).map(([key, label]) => `${label} ${num(e[key])}`).join(', ');
                        return (
                            <tr key={e.id} className={e.voidedAt ? 'text-muted' : ''}>
                                <td className="whitespace-nowrap">{showDate(e.entryDate)}</td>
                                {showMember && <td>{fullName}<span className="block text-xs text-muted">{accountNo}</span></td>}
                                <td>
                                    <span className={e.voidedAt ? 'line-through' : 'font-semibold'}>{KINDS[e.kind]}</span>
                                    {e.nonCash > 0 && <span className="text-xs text-muted"> {METHODS[e.method]}{e.reference && ` ${e.reference}`}</span>}
                                    {split && <span className="block text-xs text-muted">{split}</span>}
                                    {e.notes && <span className="block text-xs text-muted">{e.notes}</span>}
                                    {e.voidedAt && <span className="block text-xs text-brick">Cancelled: {e.voidReason}</span>}
                                </td>
                                <td className={`n ${e.voidedAt ? 'line-through' : ''}`}>{amount === null ? '' : num(amount)}</td>
                                <td className="text-xs text-muted">{recordedBy}</td>
                                {canCancel && (
                                    <td className="text-right">
                                        {!e.voidedAt && <CancelEntry entryId={e.id} groupId={e.groupId} label={`${KINDS[e.kind]}, ${fullName}${amount === null ? '' : `, ${kes(amount)}`}`} />}
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
