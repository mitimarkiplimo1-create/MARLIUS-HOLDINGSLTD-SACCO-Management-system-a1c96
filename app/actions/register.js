'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { attendance, auditLog, groups, ledger, loans, members, monthForms } from '../../db/schema.js';
import { GROUP_COOKIE, requireAdmin, requireGroup, requireStaff } from '../../lib/auth.js';
import { monthEnd, monthName, thisMonth, today } from '../../lib/dates.js';
import { attempt, UserError } from '../../lib/errors.js';
import { readId, readMonth, readText } from '../../lib/form.js';
import { lockMember, memberBalance, membersWithBalances, registerFor, settleLoans } from '../../lib/ledger.js';
import { chargeOn, kes, round2, same } from '../../lib/money.js';
import { parseRegister, totalsOf } from '../../lib/register.js';

const refresh = () => revalidatePath('/', 'layout');

export async function markAttendance({ groupId, memberId, month, status, notes }) {
    return attempt(async () => {
        const person = await requireStaff();
        const form = new Map(Object.entries({ groupId, memberId, month, notes }));
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const values = {
            status: status === 'present' || status === 'absent' ? status : null,
            notes: readText(form, 'notes', 'Notes', { max: 500 }),
            updatedBy: person.id
        };
        await getDb().transaction(async (tx) => {
            const member = await lockMember(tx, group.id, readId(form, 'memberId', 'member'));
            await tx
                .insert(attendance)
                .values({ ...values, memberId: member.id, groupId: group.id, month: readMonth(form) })
                .onConflictDoUpdate({ target: [attendance.memberId, attendance.month], set: values });
        });
        refresh();
    });
}

export async function addAdvanceCharges(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const month = readMonth(form);
        if (month > thisMonth()) throw new UserError('This month has not started yet.');
        const { rows } = await registerFor(group.id, month);
        // Balances imported or opened this month already include the charge.
        const charges = rows
            .filter((r) => r.advanceBefore > 0 && !r.openedHere && r.advanceCharged === 0)
            .map((r) => ({
                groupId: group.id, memberId: r.memberId, kind: 'advance_charge', entryDate: `${month}-01`, month,
                advanceCharge: chargeOn(r.advanceBefore, group.advanceRate, group.roundingStep),
                notes: `${round2(group.advanceRate * 100)}% on ${kes(r.advanceBefore)}`, recordedBy: person.id
            }))
            .filter((r) => r.advanceCharge > 0);
        if (!charges.length) throw new UserError('No advances need a charge for this month.');
        const added = await getDb().transaction(async (tx) => {
            const inserted = await tx.insert(ledger).values(charges).onConflictDoNothing().returning({ id: ledger.id });
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'advances.charged', details: { month, members: inserted.length }
            });
            return inserted.length;
        });
        refresh();
        return { message: `Monthly charge added to ${added} ${added === 1 ? 'advance' : 'advances'}.` };
    });
}

export async function saveMonthForm(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const month = readMonth(form);
        const keys = ['officerName', 'formNo', 'formDate', 'nextDate', 'nextTime', 'nextVenue', 'nextRoute', 'nextStage', 'nextLandmark'];
        const values = Object.fromEntries(keys.map((key) => [key, readText(form, key, 'One of the form details', { max: 120 })]));
        await getDb()
            .insert(monthForms)
            .values({ ...values, groupId: group.id, month })
            .onConflictDoUpdate({ target: [monthForms.groupId, monthForms.month], set: values });
        refresh();
        return { message: 'Form details saved.' };
    });
}

/** Compares a register file with what is already recorded. Used by both the check and the import. */
async function planImport(person, text) {
    if (typeof text !== 'string' || text.length > 500_000) throw new UserError('The file is too large.');
    const file = parseRegister(text);
    if (file.errors.length) return { errors: file.errors };
    if (file.month > thisMonth()) return { errors: [`${monthName(file.month)} has not started yet.`] };

    const db = getDb();
    const errors = [];
    const [existing] = await db.select().from(groups).where(eq(groups.code, file.groupCode));
    if (existing) await requireGroup(person, existing.id);
    else {
        if (person.role !== 'admin') throw new UserError(`Group ${file.groupCode} does not exist yet. Ask an administrator to add it.`);
        const [sameName] = await db.select({ code: groups.code }).from(groups).where(eq(groups.name, file.groupName));
        if (sameName) errors.push(`${file.groupName} already exists with the code ${sameName.code}, but this file says ${file.groupCode}.`);
    }

    const known = new Map();
    const started = new Set();
    if (existing) {
        const people = await membersWithBalances(existing.id);
        for (const m of people) known.set(m.accountNo, m);
        const [later] = await db
            .select({ month: sql`max(${ledger.month})` })
            .from(ledger)
            .where(and(eq(ledger.groupId, existing.id), isNull(ledger.voidedAt), gte(ledger.month, file.month)));
        if (later?.month) {
            errors.push(`This group already has entries in ${monthName(later.month)}. A file can only be imported for a month after the last recorded one.`);
        }
        const used = await db
            .selectDistinct({ id: ledger.memberId })
            .from(ledger)
            .where(and(eq(ledger.groupId, existing.id), isNull(ledger.voidedAt)));
        for (const u of used) started.add(u.id);
    }

    const notices = [];
    const rows = file.rows.map((row) => {
        const member = known.get(row.accountNo) ?? null;
        const isNew = !member || !started.has(member.id);
        let advanceCharge = 0;
        if (!isNew) {
            const who = `${row.accountNo} ${row.fullName}`;
            if (!same(row.sharesBf, member.shares)) errors.push(`${who}: Shares B/F is ${row.sharesBf}, but the last balance was ${member.shares}.`);
            if (!same(row.loanBf, member.loan)) errors.push(`${who}: Loan B/F is ${row.loanBf}, but the last balance was ${member.loan}.`);
            advanceCharge = round2(row.advanceBf - member.advance);
            if (advanceCharge < 0) errors.push(`${who}: Advance B/F is ${row.advanceBf}, but the last balance was ${member.advance}.`);
            if (advanceCharge > 0) notices.push(`${who}: ${kes(advanceCharge)} will be added as the monthly advance charge.`);
        }
        return { ...row, member, isNew, advanceCharge };
    });
    return { errors, notices, file, existing: existing ?? null, rows };
}

export async function checkImport(text) {
    return attempt(async () => {
        const plan = await planImport(await requireStaff(), text);
        if (plan.errors.length) return { errors: plan.errors };
        const totals = totalsOf(plan.rows);
        return {
            errors: [],
            notices: plan.notices,
            summary: {
                group: `${plan.file.groupCode} ${plan.file.groupName}`,
                newGroup: !plan.existing,
                month: monthName(plan.file.month),
                members: plan.rows.length,
                newMembers: plan.rows.filter((r) => !r.member).length,
                paid: totals.paid,
                shares: totals.sharesCf,
                loans: totals.loanCf,
                advances: totals.advanceCf
            }
        };
    });
}

export async function runImport(text) {
    return attempt(async () => {
        const person = await requireStaff();
        const db = getDb();
        const result = await db.transaction(async (tx) => {
            // One import at a time, so two people cannot load the same file together.
            await tx.execute(sql`select pg_advisory_xact_lock(2)`);
            const plan = await planImport(person, text);
            if (plan.errors.length) throw new UserError(plan.errors[0]);
            const { file } = plan;
            const month = file.month;
            const first = `${month}-01`;
            const end = monthEnd(month) < today() ? monthEnd(month) : today();
            const batchId = crypto.randomUUID();

            const group =
                plan.existing ?? (await tx.insert(groups).values({ code: file.groupCode, name: file.groupName }).returning())[0];
            const newcomers = plan.rows.filter((r) => !r.member);
            const created = newcomers.length
                ? await tx
                      .insert(members)
                      .values(newcomers.map((r) => ({
                          groupId: group.id, accountNo: r.accountNo, fullName: r.fullName, joinedOn: first, createdBy: person.id
                      })))
                      .returning()
                : [];
            const idOf = new Map(created.map((m) => [m.accountNo, m.id]));
            for (const r of plan.rows) if (r.member) idOf.set(r.accountNo, r.member.id);

            const entries = [];
            for (const r of plan.rows) {
                const memberId = idOf.get(r.accountNo);
                const add = (kind, entryDate, values) =>
                    entries.push({
                        id: crypto.randomUUID(), groupId: group.id, memberId, kind, entryDate, month, batchId, recordedBy: person.id, ...values
                    });
                if (r.isNew && (r.sharesBf || r.loanBf || r.advanceBf)) {
                    add('opening', first, {
                        openingShares: r.sharesBf, openingLoan: r.loanBf, openingAdvance: r.advanceBf, notes: 'Brought forward from register'
                    });
                }
                if (r.advanceCharge > 0) add('advance_charge', first, { advanceCharge: r.advanceCharge });
                if (r.loanIssued > 0) add('loan_issue', end, { loanIssued: r.loanIssued });
                if (r.advanceIssued > 0) add('advance_issue', end, { advanceIssued: r.advanceIssued });
                if (r.adjustment !== 0) {
                    const isBonus = r.adjustment > 0 && /bonus/i.test(r.notes);
                    add(isBonus ? 'bonus' : 'correction', end, { adjustment: r.adjustment, notes: r.notes });
                }
                if (r.withdrawal > 0) add('withdrawal', end, { withdrawal: r.withdrawal, notes: r.notes });
                if (r.cash || r.nonCash || r.charges) {
                    add('payment', end, {
                        cash: r.cash, nonCash: r.nonCash, charges: r.charges, registration: r.registration, rf: r.rf, fines: r.fines,
                        interest: r.interest, principal: r.principal, advanceRepaid: r.advanceRepaid, shares: r.shares,
                        method: r.nonCash > 0 ? 'other' : null, notes: r.notes
                    });
                }
            }
            if (entries.length) await tx.insert(ledger).values(entries);

            for (const r of plan.rows) {
                const memberId = idOf.get(r.accountNo);
                const values = { status: r.attendance, notes: r.notes, updatedBy: person.id };
                await tx
                    .insert(attendance)
                    .values({ ...values, memberId, groupId: group.id, month })
                    .onConflictDoUpdate({ target: [attendance.memberId, attendance.month], set: values });
                if (r.principal > 0 && r.loanCf === 0) {
                    const payment = entries.find((e) => e.memberId === memberId && e.kind === 'payment');
                    await settleLoans(tx, memberId, payment.id);
                }
            }
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'register.imported', details: { month, members: plan.rows.length }
            });
            return { groupId: group.id, month, count: plan.rows.length };
        });
        (await cookies()).set(GROUP_COOKIE, result.groupId, { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 31536000 });
        refresh();
        return { month: result.month, message: `${result.count} members imported for ${monthName(result.month)}.` };
    });
}

export async function undoImport(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const batchId = readId(form, 'batchId', 'register import');
        await getDb().transaction(async (tx) => {
            const mine = and(eq(ledger.batchId, batchId), eq(ledger.groupId, group.id), isNull(ledger.voidedAt));
            const affected = await tx.selectDistinct({ memberId: ledger.memberId }).from(ledger).where(mine);
            if (!affected.length) throw new UserError('This import was already undone.');
            for (const { memberId } of affected) await lockMember(tx, group.id, memberId);
            const voided = await tx
                .update(ledger)
                .set({ voidedAt: new Date(), voidedBy: person.id, voidReason: 'Register import undone' })
                .where(mine)
                .returning({ id: ledger.id, month: ledger.month });
            for (const { memberId } of affected) {
                const after = await memberBalance(memberId, tx);
                if (Math.min(after.shares, after.loan, after.advance) < 0) {
                    throw new UserError('Later entries depend on this import. Cancel those first.');
                }
            }
            for (const { id } of voided) {
                await tx.update(loans).set({ status: 'disbursed', completedEntryId: null }).where(eq(loans.completedEntryId, id));
            }
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'register.import_undone', details: { month: voided[0].month, entries: voided.length }
            });
        });
        refresh();
        return { message: 'Import undone. The members are still registered.' };
    });
}
