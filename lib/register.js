import { parseCsv, toCsv, unguard } from './csv.js';
import { isMonth } from './dates.js';
import { round2, same, sum } from './money.js';

// Column order and names match the SACCO's own register file.
export const COLUMNS = [
    ['cash', 'Cash'],
    ['nonCash', 'Non-cash'],
    ['charges', 'Charges'],
    ['paid', 'Paid'],
    ['registration', 'Reg'],
    ['rf', 'RF'],
    ['fines', 'Fines/Welfare'],
    ['interest', 'Interest'],
    ['principal', 'Principal'],
    ['advanceRepaid', 'Advance repaid'],
    ['shares', 'Shares'],
    ['adjustment', '+/-'],
    ['withdrawal', 'W/D'],
    ['sharesBf', 'Shares B/F'],
    ['loanBf', 'Loan B/F'],
    ['advanceBf', 'Advance B/F'],
    ['loanIssued', 'Loan issued'],
    ['advanceIssued', 'Advance issued'],
    ['sharesCf', 'Shares C/F'],
    ['loanCf', 'Loan C/F'],
    ['advanceCf', 'Advance C/F']
];

export function withClosing(row) {
    return {
        ...row,
        paid: round2(row.cash + row.nonCash - row.charges),
        sharesCf: round2(row.sharesBf + row.shares + row.adjustment - row.withdrawal),
        loanCf: round2(row.loanBf + row.loanIssued - row.principal),
        advanceCf: round2(row.advanceBf + row.advanceIssued - row.advanceRepaid)
    };
}

export const totalsOf = (rows) => Object.fromEntries(COLUMNS.map(([key]) => [key, sum(rows.map((r) => r[key]))]));

export function registerToCsv({ group, month, rows }) {
    const totals = totalsOf(rows);
    return toCsv([
        ['MARLIUS HOLDINGS LTD SACCO'],
        ['Building Community Wealth Together'],
        [`Group ${group.code} ${group.name}`, `Register ${month}`],
        [],
        ['A/C', 'Member', 'Attendance', ...COLUMNS.map(([, label]) => label), 'Notes'],
        ...rows.map((r) => [r.accountNo, r.fullName, r.attendance || '', ...COLUMNS.map(([key]) => r[key]), r.notes || '']),
        ['', 'Total', '', ...COLUMNS.map(([key]) => totals[key]), ''],
        [],
        ['MARLIUS HOLDINGS LTD · Building Community Wealth Together']
    ]);
}

const readNumber = (text) => {
    const cleaned = text.replace(/[,\s]/g, '');
    if (cleaned === '' || cleaned === '-') return 0;
    return /^[+-]?\d+(\.\d{1,2})?$/.test(cleaned) ? Number(cleaned) : NaN;
};

/** Reads a register file and checks that every row adds up. Nothing is saved here. */
export function parseRegister(text) {
    const errors = [];
    const lines = parseCsv(text).map((row) => row.map((c) => unguard(c.trim())));
    const headerAt = lines.findIndex((row) => row[0] === 'A/C' && row[1] === 'Member');
    if (headerAt < 0) return { errors: ['This is not a register file: no row starts with "A/C" and "Member".'] };

    const heading = lines.slice(0, headerAt).flat();
    const group = heading.map((c) => c.match(/^Group\s+(\S+)\s+(.+)$/i)).find(Boolean);
    const month = heading.map((c) => c.match(/^Register\s+(\d{4}-\d{2})$/i)).find(Boolean)?.[1];
    if (!group) errors.push('The heading has no group, such as "Group 5032 Kaplong Chamtany".');
    if (!isMonth(month)) errors.push('The heading has no month, such as "Register 2021-12".');

    const header = lines[headerAt];
    const at = (label) => header.indexOf(label);
    const missing = ['Attendance', ...COLUMNS.map(([, label]) => label)].filter((label) => at(label) < 0);
    if (missing.length) errors.push(`Missing columns: ${missing.join(', ')}.`);
    if (errors.length) return { errors };

    const rows = [];
    const seen = new Set();
    let totals = null;
    for (const line of lines.slice(headerAt + 1)) {
        const name = line[1] || '';
        const isTotal = !line[0] && /^total$/i.test(name);
        if (!isTotal && (!line[0] || line.length < 3)) continue;

        const who = isTotal ? 'Total row' : `${line[0]} ${name}`;
        const row = { accountNo: line[0], fullName: name };
        for (const [key, label] of COLUMNS) {
            row[key] = readNumber(line[at(label)] || '');
            if (Number.isNaN(row[key])) errors.push(`${who}: "${line[at(label)]}" in ${label} is not an amount.`);
            else if (row[key] < 0 && key !== 'adjustment') errors.push(`${who}: ${label} is negative.`);
        }
        if (isTotal) {
            totals = row;
            break;
        }

        const mark = (line[at('Attendance')] || '').toLowerCase();
        if (mark && mark !== 'present' && mark !== 'absent') errors.push(`${who}: attendance must be present or absent.`);
        row.attendance = mark || null;
        row.notes = at('Notes') >= 0 ? line[at('Notes')] || '' : '';
        if (!name) errors.push(`${who}: the member name is empty.`);
        if (seen.has(row.accountNo)) errors.push(`${who}: this account appears twice.`);
        seen.add(row.accountNo);

        const expected = withClosing(row);
        const allocated = sum([row.registration, row.rf, row.fines, row.interest, row.principal, row.advanceRepaid, row.shares]);
        const mustMatch = [
            ['Paid', row.paid, expected.paid, 'cash + non-cash - charges'],
            ['Paid', row.paid, allocated, 'what it was split into'],
            ['Shares C/F', row.sharesCf, expected.sharesCf, 'the shares columns'],
            ['Loan C/F', row.loanCf, expected.loanCf, 'the loan columns'],
            ['Advance C/F', row.advanceCf, expected.advanceCf, 'the advance columns']
        ];
        for (const [label, found, wanted, from] of mustMatch) {
            if (!Number.isNaN(found) && !Number.isNaN(wanted) && !same(found, wanted)) {
                errors.push(`${who}: ${label} is ${found}, but ${from} gives ${wanted}.`);
            }
        }
        for (const [key, label] of [['sharesCf', 'Shares'], ['loanCf', 'Loan'], ['advanceCf', 'Advance']]) {
            if (expected[key] < 0) errors.push(`${who}: ${label} would end below zero.`);
        }
        rows.push(row);
    }

    if (!rows.length) errors.push('The file has no member rows.');
    if (rows.length > 500) errors.push('The file has more than 500 members.');
    if (totals && !errors.length) {
        const actual = totalsOf(rows);
        for (const [key, label] of COLUMNS) {
            if (!same(totals[key], actual[key])) errors.push(`Total row: ${label} is ${totals[key]}, but the members add up to ${actual[key]}.`);
        }
    }
    return { errors, groupCode: group[1], groupName: group[2], month, rows };
}
