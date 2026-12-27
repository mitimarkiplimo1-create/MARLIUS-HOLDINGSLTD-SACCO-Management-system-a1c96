import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getUser } from '@netlify/identity';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { auditLog, groupStaff, groups, staff } from '../db/schema.js';
import { UserError } from './errors.js';

export const GROUP_COOKIE = 'sacco_group';

async function createStaff(user) {
    return getDb().transaction(async (tx) => {
        // Serialises first sign-ins so that only one account can become the first administrator.
        await tx.execute(sql`select pg_advisory_xact_lock(1)`);
        const [existing] = await tx.select().from(staff).where(eq(staff.id, user.id));
        if (existing) return existing;

        const [anyone] = await tx.select({ id: staff.id }).from(staff).limit(1);
        const [created] = await tx
            .insert(staff)
            .values({
                id: user.id,
                email: user.email,
                fullName: user.name || user.email.split('@')[0],
                role: anyone ? 'staff' : 'admin'
            })
            .returning();
        if (!anyone) {
            await tx
                .insert(groups)
                .values({ code: 'BINDURA-KALYET', name: 'Bindura KALYET', description: 'First SACCO group' })
                .onConflictDoNothing();
        }
        await tx.insert(auditLog).values({ actorId: created.id, action: 'staff.joined', details: { role: created.role } });
        return created;
    });
}

/** The signed-in person, or null. Roles come from the staff table, never from the browser. */
export const getStaff = cache(async () => {
    await cookies(); // keeps every signed-in page dynamic and out of shared caches
    const user = await getUser();
    if (!user?.id || !user.email) return null;
    const [row] = await getDb().select().from(staff).where(eq(staff.id, user.id));
    return row ?? createStaff(user);
});

const groupsFor = (person) => {
    const db = getDb();
    if (person.role === 'admin') return db.select().from(groups).orderBy(asc(groups.code));
    return db
        .select({ group: groups })
        .from(groups)
        .innerJoin(groupStaff, eq(groupStaff.groupId, groups.id))
        .where(eq(groupStaff.staffId, person.id))
        .orderBy(asc(groups.code))
        .then((rows) => rows.map((r) => r.group));
};

/** For pages: who is signed in, which groups they may open, and the one they are working in. */
export const getWorkspace = cache(async () => {
    const person = await getStaff();
    if (!person) redirect('/login');
    if (!person.active) return { person, groups: [], group: null };
    const list = await groupsFor(person);
    const chosen = (await cookies()).get(GROUP_COOKIE)?.value;
    return { person, groups: list, group: list.find((g) => g.id === chosen) ?? list[0] ?? null };
});

/** For actions: throws a message the form can show. */
export async function requireStaff() {
    const person = await getStaff();
    if (!person) throw new UserError('Your session has ended. Sign in again, then retry.');
    if (!person.active) throw new UserError('Your account is switched off. Ask an administrator.');
    return person;
}

export async function requireAdmin() {
    const person = await requireStaff();
    if (person.role !== 'admin') throw new UserError('Only an administrator can do this.');
    return person;
}

export async function requireGroup(person, groupId) {
    const db = getDb();
    const [group] = await db.select().from(groups).where(eq(groups.id, groupId));
    if (group && person.role === 'admin') return group;
    if (group) {
        const [assigned] = await db
            .select({ id: groupStaff.staffId })
            .from(groupStaff)
            .where(and(eq(groupStaff.groupId, groupId), eq(groupStaff.staffId, person.id)));
        if (assigned) return group;
    }
    throw new UserError('You do not have access to this group.');
}
