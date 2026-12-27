import { and, asc, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { attendance, ledger, loans, members, staff } from '../db/schema.js';
import { UserError } from './errors.js';
import { round2 } from './money.js';
import { withClosing } from './register.js';

const L = ledger;
const live = isNull(L.voidedAt);
const total = (expression) => sql`coalesce(sum(${expression}), 0)`.mapWith(Number);

const SHARES = sql`${L.openingShares} + ${L.shares} + ${L.adjustment} - ${L.withdrawal}`;
const LOAN = sql`${L.openingLoan} + ${L.loanIssued} - ${L.principal}`;
const ADVANCE = sql`${L.openingAdvance} + ${L.advanceIssued} + ${L.advanceCharge} - ${L.advanceRepaid}`;

/** Members of a group with their balances today. */
export async function membersWithBalances(groupId) {
    const db = getDb();
    const [people, balances] = await Promise.all([
        db.select().from(members).where(eq(members.groupId, groupId)).orderBy(asc(members.accountNo)),
        db
            .select({ memberId: L.memberId, shares: total(SHARES), loan: total(LOAN), advance: total(ADVANCE) })
            .from(L)
            .where(and(eq(L.groupId, groupId), live))
            .groupBy(L.memberId)
    ]);
    const byMember = new Map(balances.map((b) => [b.memberId, b]));
    return people.map((m) => {
        const b = byMember.get(m.id);
        return { ...m, shares: b?.shares ?? 0, loan: b?.loan ?? 0, advance: b?.advance ?? 0 };
    });
}

export async function memberBalance(memberId, db = getDb()) {
    const [row] = await db
        .select({ shares: total(SHARES), loan: total(LOAN), advance: total(ADVANCE) })
        .from(L)
        .where(and(eq(L.memberId, memberId), live));
    return row;
}

export async function groupTotals(groupIds, month) {
    if (!groupIds.length) return new Map();
    const inMonth = (expression) => sql`case when ${L.month} = ${month} then ${expression} else 0 end`;
    const db = getDb();
    const [money, people] = await Promise.all([
        db
            .select({
                groupId: L.groupId,
                shares: total(SHARES),
                loan: total(LOAN),
                advance: total(ADVANCE),
                collected: total(inMonth(sql`${L.cash} + ${L.nonCash} - ${L.charges}`)),
                interest: total(inMonth(L.interest))
            })
            .from(L)
            .where(and(inArray(L.groupId, groupIds), live))
            .groupBy(L.groupId),
        db
            .select({ groupId: members.groupId, count: sql`count(*)`.mapWith(Number) })
            .from(members)
            .where(and(inArray(members.groupId, groupIds), eq(members.status, 'active')))
            .groupBy(members.groupId)
    ]);
    const empty = { shares: 0, loan: 0, advance: 0, collected: 0, interest: 0, members: 0 };
    const result = new Map(groupIds.map((id) => [id, { ...empty }]));
    for (const row of money) Object.assign(result.get(row.groupId), row);
    for (const row of people) result.get(row.groupId).members = row.count;
    return result;
}

/** One month of the register, worked out from the ledger. */
export async function registerFor(groupId, month) {
    const db = getDb();
    const now = (expression) => total(sql`case when ${L.month} = ${month} then ${expression} else 0 end`);
    const before = (expression) => total(sql`case when ${L.month} < ${month} then ${expression} else 0 end`);

    const [people, sums, marks, batches] = await Promise.all([
        db.select().from(members).where(eq(members.groupId, groupId)).orderBy(asc(members.accountNo)),
        db
            .select({
                memberId: L.memberId,
                cash: now(L.cash),
                nonCash: now(L.nonCash),
                charges: now(L.charges),
                registration: now(L.registration),
                rf: now(L.rf),
                fines: now(L.fines),
                interest: now(L.interest),
                principal: now(L.principal),
                advanceRepaid: now(L.advanceRepaid),
                shares: now(L.shares),
                adjustment: now(L.adjustment),
                withdrawal: now(L.withdrawal),
                loanIssued: now(L.loanIssued),
                advanceIssued: now(L.advanceIssued),
                // Opening balances and the monthly advance charge belong in "brought forward".
                sharesBf: total(sql`case when ${L.month} < ${month} then ${SHARES} else ${L.openingShares} end`),
                loanBf: total(sql`case when ${L.month} < ${month} then ${LOAN} else ${L.openingLoan} end`),
                advanceBf: total(sql`case when ${L.month} < ${month} then ${ADVANCE} else ${L.openingAdvance} + ${L.advanceCharge} end`),
                advanceBefore: before(ADVANCE),
                advanceCharged: now(L.advanceCharge),
                openedHere: sql`coalesce(bool_or(${L.month} = ${month} and ${L.kind} = 'opening'), false)`
            })
            .from(L)
            .where(and(eq(L.groupId, groupId), live, lte(L.month, month)))
            .groupBy(L.memberId),
        db.select().from(attendance).where(and(eq(attendance.groupId, groupId), eq(attendance.month, month))),
        db
            .selectDistinct({ id: L.batchId })
            .from(L)
            .where(and(eq(L.groupId, groupId), eq(L.month, month), live, sql`${L.batchId} is not null`))
    ]);

    const byMember = new Map(sums.map((s) => [s.memberId, s]));
    const markOf = new Map(marks.map((m) => [m.memberId, m]));
    const zero = Object.fromEntries(
        [
            'cash', 'nonCash', 'charges', 'registration', 'rf', 'fines', 'interest', 'principal', 'advanceRepaid', 'shares', 'adjustment',
            'withdrawal', 'loanIssued', 'advanceIssued', 'sharesBf', 'loanBf', 'advanceBf', 'advanceBefore', 'advanceCharged'
        ].map((key) => [key, 0])
    );
    const rows = people
        // Someone who joined later, or left with nothing on this page, is not part of this month.
        .filter((m) => byMember.has(m.id) || markOf.has(m.id) || (m.status === 'active' && m.joinedOn.slice(0, 7) <= month))
        .map((m) =>
            withClosing({
                ...zero,
                openedHere: false,
                ...byMember.get(m.id),
                memberId: m.id,
                accountNo: m.accountNo,
                fullName: m.fullName,
                attendance: markOf.get(m.id)?.status ?? null,
                notes: markOf.get(m.id)?.notes ?? ''
            })
        );
    return { rows, batchIds: batches.map((b) => b.id) };
}

export function entriesFor({ groupId, memberId, limit = 100 }) {
    return getDb()
        .select({ entry: L, accountNo: members.accountNo, fullName: members.fullName, recordedBy: staff.fullName })
        .from(L)
        .innerJoin(members, eq(members.id, L.memberId))
        .leftJoin(staff, eq(staff.id, L.recordedBy))
        .where(and(eq(L.groupId, groupId), memberId ? eq(L.memberId, memberId) : undefined))
        .orderBy(desc(L.entryDate), desc(L.createdAt))
        .limit(limit);
}

/** Locks a member so that two entries at once cannot both spend the same balance. */
export async function lockMember(tx, groupId, memberId) {
    const [member] = await tx
        .select()
        .from(members)
        .where(and(eq(members.id, memberId), eq(members.groupId, groupId)))
        .for('update');
    if (!member) throw new UserError('That member is not in this group.');
    return member;
}

export async function checkNotBeforeOpening(tx, memberId, date) {
    const [opening] = await tx
        .select({ date: L.entryDate })
        .from(L)
        .where(and(eq(L.memberId, memberId), eq(L.kind, 'opening'), live));
    if (opening && date < opening.date) throw new UserError(`This member's records start on ${opening.date}. Choose that date or later.`);
}

/** Marks a member's running loans as completed once nothing is left to repay. */
export async function settleLoans(tx, memberId, entryId) {
    const { loan } = await memberBalance(memberId, tx);
    if (round2(loan) !== 0) return;
    await tx
        .update(loans)
        .set({ status: 'completed', completedEntryId: entryId })
        .where(and(eq(loans.memberId, memberId), eq(loans.status, 'disbursed')));
}
