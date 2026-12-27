import { and, eq } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { attendance, ledger } from '../db/schema.js';
import { requireGroup } from './auth.js';
import { UserError } from './errors.js';
import { readAmount, readDate, readId, readMonth, readText } from './form.js';
import { checkNotBeforeOpening, lockMember, memberBalance, settleLoans } from './ledger.js';
import { kes, round2 } from './money.js';

const METHODS = ['mpesa', 'bank', 'bonus', 'other'];

export async function savePayment(person, form) {
    const group = await requireGroup(person, readId(form, 'groupId', 'group'));
    const memberId = readId(form, 'memberId', 'member');
    const entryDate = readDate(form, 'entryDate', 'Date');
    const entry = {
        cash: readAmount(form, 'cash', 'Cash'),
        nonCash: readAmount(form, 'nonCash', 'Non-cash'),
        charges: readAmount(form, 'charges', 'Charges'),
        registration: readAmount(form, 'registration', 'Registration'),
        rf: readAmount(form, 'rf', 'RF'),
        fines: readAmount(form, 'fines', 'Fines / welfare'),
        interest: readAmount(form, 'interest', 'Interest'),
        principal: readAmount(form, 'principal', 'Loan principal'),
        advanceRepaid: readAmount(form, 'advanceRepaid', 'Advance repaid')
    };
    const paid = round2(entry.cash + entry.nonCash - entry.charges);
    if (paid <= 0) throw new UserError('Enter the cash or non-cash amount received.');
    const shares = round2(
        paid - entry.registration - entry.rf - entry.fines - entry.interest - entry.principal - entry.advanceRepaid
    );
    if (shares < 0) throw new UserError(`The split is ${kes(-shares)} more than the ${kes(paid)} received.`);

    let method = null;
    let reference = null;
    if (entry.nonCash > 0) {
        method = String(form.get('method'));
        if (!METHODS.includes(method)) throw new UserError('Choose how the non-cash part was paid.');
        reference = readText(form, 'reference', 'Reference', { required: method === 'mpesa', max: 40 }).toUpperCase() || null;
    }
    const notes = readText(form, 'notes', 'Notes', { max: 500 });
    const id = readId(form, 'requestId', 'payment');

    await getDb().transaction(async (tx) => {
        await lockMember(tx, group.id, memberId);
        // The phone sends again when it missed our reply. The first one counted; this one changes nothing.
        const [already] = await tx
            .select({ id: ledger.id })
            .from(ledger)
            .where(and(eq(ledger.id, id), eq(ledger.memberId, memberId)));
        if (already) return;

        await checkNotBeforeOpening(tx, memberId, entryDate);
        const balance = await memberBalance(memberId, tx);
        if (entry.principal > balance.loan) throw new UserError(`Loan principal is more than the ${kes(balance.loan)} owed.`);
        if (entry.advanceRepaid > balance.advance) throw new UserError(`Advance repaid is more than the ${kes(balance.advance)} owed.`);
        await tx.insert(ledger).values({
            ...entry, shares, id, groupId: group.id, memberId, kind: 'payment', entryDate, month: entryDate.slice(0, 7),
            method, reference, notes, recordedBy: person.id
        });
        if (entry.principal > 0) await settleLoans(tx, memberId, id);
    });
    return { message: `${kes(paid)} recorded, ${kes(shares)} of it to shares.` };
}

export async function saveAttendance(person, form) {
    const group = await requireGroup(person, readId(form, 'groupId', 'group'));
    const month = readMonth(form);
    const status = form.get('status');
    const values = {
        status: status === 'present' || status === 'absent' ? status : null,
        notes: readText(form, 'notes', 'Notes', { max: 500 }),
        updatedBy: person.id
    };
    await getDb().transaction(async (tx) => {
        const member = await lockMember(tx, group.id, readId(form, 'memberId', 'member'));
        await tx
            .insert(attendance)
            .values({ ...values, memberId: member.id, groupId: group.id, month })
            .onConflictDoUpdate({ target: [attendance.memberId, attendance.month], set: values });
    });
    return {};
}
