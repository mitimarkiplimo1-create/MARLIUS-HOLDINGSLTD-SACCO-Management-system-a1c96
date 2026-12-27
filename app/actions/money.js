'use server';

import { revalidatePath } from 'next/cache';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { auditLog, guarantors, ledger, loans, members } from '../../db/schema.js';
import { requireAdmin, requireGroup, requireStaff } from '../../lib/auth.js';
import { today } from '../../lib/dates.js';
import { attempt, UserError } from '../../lib/errors.js';
import { readAmount, readDate, readId, readRequestId, readText } from '../../lib/form.js';
import { checkNotBeforeOpening, lockMember, memberBalance, settleLoans } from '../../lib/ledger.js';
import { kes, round2, termFor } from '../../lib/money.js';

const METHODS = ['mpesa', 'bank', 'bonus', 'other'];
const refresh = () => revalidatePath('/', 'layout');

export async function recordPayment(form) {
    return attempt(async () => {
        const person = await requireStaff();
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
        const id = readRequestId(form);

        await getDb().transaction(async (tx) => {
            await lockMember(tx, group.id, memberId);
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
        refresh();
        return { message: `${kes(paid)} recorded, ${kes(shares)} of it to shares.` };
    });
}

export async function recordAdjustment(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const memberId = readId(form, 'memberId', 'member');
        const entryDate = readDate(form, 'entryDate', 'Date');
        const kind = String(form.get('kind'));
        if (!['withdrawal', 'bonus', 'correction'].includes(kind)) throw new UserError('Choose what to record.');
        if (kind === 'correction' && person.role !== 'admin') throw new UserError('Only an administrator can correct shares.');
        const amount = readAmount(form, 'amount', 'Amount', { positive: kind !== 'correction', signed: kind === 'correction' });
        if (amount === 0) throw new UserError('Enter an amount.');
        const notes = readText(form, 'notes', 'Reason', { required: true, max: 500 });

        await getDb().transaction(async (tx) => {
            await lockMember(tx, group.id, memberId);
            await checkNotBeforeOpening(tx, memberId, entryDate);
            const { shares } = await memberBalance(memberId, tx);
            const change = kind === 'withdrawal' ? -amount : amount;
            if (shares + change < 0) throw new UserError(`This member has only ${kes(shares)} in shares.`);
            await tx.insert(ledger).values({
                id: readRequestId(form), groupId: group.id, memberId, kind, entryDate, month: entryDate.slice(0, 7),
                ...(kind === 'withdrawal' ? { withdrawal: amount } : { adjustment: amount }),
                notes, recordedBy: person.id
            });
        });
        refresh();
        return { message: { withdrawal: 'Withdrawal recorded.', bonus: 'Bonus credited to shares.', correction: 'Correction recorded.' }[kind] };
    });
}

export async function issueAdvance(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const memberId = readId(form, 'memberId', 'member');
        const entryDate = readDate(form, 'entryDate', 'Date');
        const amount = readAmount(form, 'amount', 'Amount', { positive: true });
        const notes = readText(form, 'notes', 'Notes', { max: 500 });
        await getDb().transaction(async (tx) => {
            const member = await lockMember(tx, group.id, memberId);
            if (member.status !== 'active') throw new UserError('This member is inactive.');
            await checkNotBeforeOpening(tx, memberId, entryDate);
            await tx.insert(ledger).values({
                id: readRequestId(form), groupId: group.id, memberId, kind: 'advance_issue', entryDate, month: entryDate.slice(0, 7),
                advanceIssued: amount, notes, recordedBy: person.id
            });
        });
        refresh();
        return { message: `Advance of ${kes(amount)} issued.` };
    });
}

export async function applyForLoan(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const memberId = readId(form, 'memberId', 'member');
        const principal = readAmount(form, 'principal', 'Loan amount', { positive: true });
        const termMonths = termFor(principal);
        if (!termMonths) throw new UserError('Loans are given in multiples of KSh 5,000.');
        const appliedOn = readDate(form, 'appliedOn', 'Application date');
        const notes = readText(form, 'notes', 'Notes', { max: 500 });
        const id = readRequestId(form);
        const backers = [1, 2, 3]
            .filter((n) => form.get(`guarantor${n}`))
            .map((n) => ({
                memberId: readId(form, `guarantor${n}`, 'guarantor'),
                amount: readAmount(form, `guaranteed${n}`, `Guarantor ${n} amount`)
            }));
        const ids = backers.map((b) => b.memberId);
        if (ids.includes(memberId)) throw new UserError('A member cannot guarantee their own loan.');
        if (new Set(ids).size !== ids.length) throw new UserError('Choose each guarantor once.');

        await getDb().transaction(async (tx) => {
            const member = await lockMember(tx, group.id, memberId);
            if (member.status !== 'active') throw new UserError('This member is inactive.');
            for (const guarantorId of ids) {
                const [found] = await tx
                    .select({ id: members.id })
                    .from(members)
                    .where(and(eq(members.id, guarantorId), eq(members.groupId, group.id)));
                if (!found) throw new UserError('Guarantors must be members of the same group.');
            }
            await tx.insert(loans).values({
                id, groupId: group.id, memberId, principal, termMonths, monthlyRate: group.loanRate, appliedOn, notes, createdBy: person.id
            });
            if (backers.length) await tx.insert(guarantors).values(backers.map((b) => ({ ...b, loanId: id })));
        });
        refresh();
        return { message: `Application for ${kes(principal)} saved. An administrator can now approve it.` };
    });
}

export async function decideLoan(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const status = form.get('decision') === 'approve' ? 'approved' : 'rejected';
        await getDb().transaction(async (tx) => {
            const [loan] = await tx
                .update(loans)
                .set({ status, decidedBy: person.id, decidedAt: new Date() })
                .where(and(eq(loans.id, readId(form, 'loanId', 'loan')), eq(loans.groupId, group.id), eq(loans.status, 'pending')))
                .returning();
            if (!loan) throw new UserError('This application was already decided.');
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: `loan.${status}`, details: { loan: loan.id, principal: loan.principal }
            });
        });
        refresh();
        return { message: `Loan ${status}.` };
    });
}

export async function disburseLoan(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const loanId = readId(form, 'loanId', 'loan');
        const entryDate = readDate(form, 'entryDate', 'Date paid out');
        let amount = 0;
        await getDb().transaction(async (tx) => {
            const [loan] = await tx
                .select()
                .from(loans)
                .where(and(eq(loans.id, loanId), eq(loans.groupId, group.id)))
                .for('update');
            if (loan?.status !== 'approved') throw new UserError('Only an approved loan can be paid out.');
            await lockMember(tx, group.id, loan.memberId);
            await checkNotBeforeOpening(tx, loan.memberId, entryDate);
            amount = loan.principal;
            await tx.insert(ledger).values({
                id: readRequestId(form), groupId: group.id, memberId: loan.memberId, kind: 'loan_issue', entryDate,
                month: entryDate.slice(0, 7), loanIssued: loan.principal, loanId, recordedBy: person.id
            });
            await tx.update(loans).set({ status: 'disbursed', issuedOn: entryDate }).where(eq(loans.id, loanId));
        });
        refresh();
        return { message: `${kes(amount)} paid out on ${entryDate}.` };
    });
}

export async function voidEntry(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const entryId = readId(form, 'entryId', 'entry');
        const reason = readText(form, 'reason', 'Reason', { required: true, max: 300 });
        await getDb().transaction(async (tx) => {
            const [found] = await tx
                .select({ memberId: ledger.memberId })
                .from(ledger)
                .where(and(eq(ledger.id, entryId), eq(ledger.groupId, group.id)));
            if (!found) throw new UserError('That entry is not in this group.');
            await lockMember(tx, group.id, found.memberId);
            const [entry] = await tx
                .update(ledger)
                .set({ voidedAt: new Date(), voidedBy: person.id, voidReason: reason })
                .where(and(eq(ledger.id, entryId), isNull(ledger.voidedAt)))
                .returning();
            if (!entry) throw new UserError('This entry was already cancelled.');
            const after = await memberBalance(entry.memberId, tx);
            if (Math.min(after.shares, after.loan, after.advance) < 0) {
                throw new UserError('Later entries depend on this one. Cancel those first.');
            }
            await tx
                .update(loans)
                .set({ status: 'disbursed', completedEntryId: null })
                .where(eq(loans.completedEntryId, entry.id));
            if (entry.loanId) await tx.update(loans).set({ status: 'approved', issuedOn: null }).where(eq(loans.id, entry.loanId));
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'entry.cancelled', details: { entry: entry.id, kind: entry.kind, reason, on: today() }
            });
        });
        refresh();
        return { message: 'Entry cancelled. It stays visible in the history.' };
    });
}
