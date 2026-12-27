import { round2, sum } from './money.js';

export const FORM_COLUMNS = [
    ['sharesBf', 'Savings & Shares B/F'],
    ['loanBf', 'Loan Balance B/F'],
    ['repaid', 'Total Repaid'],
    ['principal', 'Principal'],
    ['interest', 'Interest'],
    ['sharesMonth', 'Shares This Month'],
    ['fines', 'Fines'],
    ['sharesCf', 'Savings & Shares C/F'],
    ['loanIssued', 'Loans Issued'],
    ['loanCf', 'Loans C/F']
];

/**
 * Register rows in the shape of the Group Monthly Performance Form.
 * The form works out C/F as B/F + shares - fines, so "Shares This Month" is shown before fines come off.
 */
export function performanceOf(registerRows) {
    const rows = registerRows.map((r) => ({
        ...r,
        repaid: round2(r.principal + r.interest),
        sharesMonth: round2(r.shares + r.adjustment - r.withdrawal + r.fines)
    }));
    const totals = Object.fromEntries(FORM_COLUMNS.map(([key]) => [key, sum(rows.map((r) => r[key]))]));
    // The paper form has no column for new loans; it appears only in months that have some.
    const columns = FORM_COLUMNS.filter(([key]) => key !== 'loanIssued' || totals.loanIssued > 0);
    return { rows, totals, columns };
}
