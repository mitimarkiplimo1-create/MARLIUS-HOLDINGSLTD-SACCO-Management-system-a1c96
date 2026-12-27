'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { auditLog, groupStaff, groups, ledger, members, staff } from '../../db/schema.js';
import { GROUP_COOKIE, requireAdmin, requireGroup, requireStaff } from '../../lib/auth.js';
import { attempt, UserError } from '../../lib/errors.js';
import { readAmount, readDate, readId, readRequestId, readText } from '../../lib/form.js';

export async function chooseGroup(groupId) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, String(groupId));
        (await cookies()).set(GROUP_COOKIE, group.id, { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 31536000 });
        revalidatePath('/', 'layout');
    });
}

export async function saveGroup(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const values = {
            code: readText(form, 'code', 'Group code', { required: true, max: 40 }),
            name: readText(form, 'name', 'Group name', { required: true, max: 120 }),
            description: readText(form, 'description', 'Description', { max: 300 })
        };
        // The register file writes "Group <code> <name>", so the code has to be one word.
        if (/\s/.test(values.code)) throw new UserError('The group code cannot contain spaces.');
        const db = getDb();
        const existing = form.get('groupId') ? readId(form, 'groupId', 'group') : null;
        await db.transaction(async (tx) => {
            const [saved] = existing
                ? await tx.update(groups).set(values).where(eq(groups.id, existing)).returning()
                : await tx.insert(groups).values(values).returning();
            if (!saved) throw new UserError('That group no longer exists.');
            await tx.insert(auditLog).values({
                groupId: saved.id, actorId: person.id, action: existing ? 'group.updated' : 'group.created', details: values
            });
        });
        revalidatePath('/', 'layout');
        return { message: existing ? 'Group updated.' : `${values.name} added.` };
    });
}

export async function saveRules(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const percent = (name, label) => {
            const value = readAmount(form, name, label);
            if (value > 100) throw new UserError(`${label} cannot be more than 100%.`);
            return value / 100;
        };
        const values = {
            loanRate: percent('loanRate', 'Loan interest'),
            advanceRate: percent('advanceRate', 'Advance charge'),
            rfAmount: readAmount(form, 'rfAmount', 'RF'),
            roundingStep: readAmount(form, 'roundingStep', 'Rounding')
        };
        if (![0, 1, 5, 10].includes(values.roundingStep)) throw new UserError('Choose one of the rounding options.');
        await getDb().transaction(async (tx) => {
            await tx.update(groups).set(values).where(eq(groups.id, group.id));
            await tx.insert(auditLog).values({ groupId: group.id, actorId: person.id, action: 'group.rules', details: values });
        });
        revalidatePath('/', 'layout');
        return { message: 'Rules saved. They apply to new entries; past entries are unchanged.' };
    });
}

export async function addMember(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const id = readRequestId(form);
        const joinedOn = readDate(form, 'joinedOn', 'Start date');
        const member = {
            id,
            groupId: group.id,
            accountNo: readText(form, 'accountNo', 'Account number', { required: true, max: 30 }),
            fullName: readText(form, 'fullName', 'Full name', { required: true, max: 120 }),
            nationalId: readText(form, 'nationalId', 'National ID', { max: 30 }) || null,
            phone: readText(form, 'phone', 'Phone', { max: 30 }) || null,
            joinedOn,
            createdBy: person.id
        };
        const opening = {
            openingShares: readAmount(form, 'openingShares', 'Shares brought forward'),
            openingLoan: readAmount(form, 'openingLoan', 'Loan brought forward'),
            openingAdvance: readAmount(form, 'openingAdvance', 'Advance brought forward')
        };
        await getDb().transaction(async (tx) => {
            await tx.insert(members).values(member);
            if (Object.values(opening).some((v) => v > 0)) {
                await tx.insert(ledger).values({
                    ...opening, groupId: group.id, memberId: id, kind: 'opening', entryDate: joinedOn, month: joinedOn.slice(0, 7),
                    notes: 'Balance brought forward', recordedBy: person.id
                });
            }
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'member.added', details: { account: member.accountNo, ...opening }
            });
        });
        revalidatePath('/', 'layout');
        return { message: `${member.fullName} registered as ${member.accountNo}.` };
    });
}

export async function updateMember(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const group = await requireGroup(person, readId(form, 'groupId', 'group'));
        const memberId = readId(form, 'memberId', 'member');
        const values = {
            accountNo: readText(form, 'accountNo', 'Account number', { required: true, max: 30 }),
            fullName: readText(form, 'fullName', 'Full name', { required: true, max: 120 }),
            nationalId: readText(form, 'nationalId', 'National ID', { max: 30 }) || null,
            phone: readText(form, 'phone', 'Phone', { max: 30 }) || null,
            status: form.get('status') === 'inactive' ? 'inactive' : 'active'
        };
        await getDb().transaction(async (tx) => {
            const [saved] = await tx
                .update(members)
                .set(values)
                .where(and(eq(members.id, memberId), eq(members.groupId, group.id)))
                .returning({ id: members.id });
            if (!saved) throw new UserError('That member is not in this group.');
            await tx.insert(auditLog).values({
                groupId: group.id, actorId: person.id, action: 'member.updated', details: { account: values.accountNo, status: values.status }
            });
        });
        revalidatePath('/', 'layout');
        return { message: 'Member details saved.' };
    });
}

export async function saveStaff(form) {
    return attempt(async () => {
        const person = await requireAdmin();
        const staffId = readText(form, 'staffId', 'Staff member', { required: true });
        const role = form.get('role') === 'admin' ? 'admin' : 'staff';
        const active = form.get('active') === 'on';
        const wanted = [...new Set(form.getAll('groups').map(String))];
        await getDb().transaction(async (tx) => {
            // Lock every administrator so two admins cannot demote each other at the same moment.
            await tx.select({ id: staff.id }).from(staff).where(eq(staff.role, 'admin')).for('update');
            if (role !== 'admin' || !active) {
                const [other] = await tx
                    .select({ id: staff.id })
                    .from(staff)
                    .where(and(eq(staff.role, 'admin'), eq(staff.active, true), ne(staff.id, staffId)))
                    .limit(1);
                if (!other) throw new UserError('There must be at least one active administrator.');
            }
            const [saved] = await tx.update(staff).set({ role, active }).where(eq(staff.id, staffId)).returning();
            if (!saved) throw new UserError('That account no longer exists.');
            const known = new Set((await tx.select({ id: groups.id }).from(groups)).map((g) => g.id));
            const groupIds = wanted.filter((id) => known.has(id));
            await tx.delete(groupStaff).where(eq(groupStaff.staffId, staffId));
            if (groupIds.length) {
                await tx.insert(groupStaff).values(groupIds.map((groupId) => ({ groupId, staffId, assignedBy: person.id })));
            }
            await tx.insert(auditLog).values({
                actorId: person.id, action: 'staff.updated', details: { email: saved.email, role, active, groups: groupIds.length }
            });
        });
        revalidatePath('/', 'layout');
        return { message: 'Access saved.' };
    });
}

export async function saveName(form) {
    return attempt(async () => {
        const person = await requireStaff();
        const fullName = readText(form, 'fullName', 'Your name', { required: true, max: 120 });
        await getDb().update(staff).set({ fullName }).where(eq(staff.id, person.id));
        revalidatePath('/', 'layout');
        return { message: 'Name saved.' };
    });
}
