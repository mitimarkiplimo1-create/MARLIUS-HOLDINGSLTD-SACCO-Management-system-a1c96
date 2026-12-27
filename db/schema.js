import { sql } from 'drizzle-orm';
import {
    bigserial,
    boolean,
    check,
    date,
    foreignKey,
    index,
    integer,
    jsonb,
    numeric,
    pgTable,
    primaryKey,
    text,
    timestamp,
    unique,
    uniqueIndex,
    uuid
} from 'drizzle-orm/pg-core';

const money = (name) => numeric(name, { precision: 14, scale: 2, mode: 'number' });
const amount = (name) => money(name).notNull().default(0);
const rate = (name) => numeric(name, { precision: 7, scale: 4, mode: 'number' }).notNull();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

// One row per Netlify Identity account. `id` is the Identity user id.
export const staff = pgTable(
    'staff',
    {
        id: text('id').primaryKey(),
        email: text('email').notNull(),
        fullName: text('full_name').notNull().default(''),
        role: text('role').notNull().default('staff'),
        active: boolean('active').notNull().default(true),
        createdAt: createdAt()
    },
    (t) => [check('staff_role_valid', sql`${t.role} in ('admin', 'staff')`)]
);

export const groups = pgTable('sacco_groups', {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    name: text('name').notNull().unique(),
    description: text('description').notNull().default(''),
    loanRate: rate('loan_rate').default(0.015),
    advanceRate: rate('advance_rate').default(0.1),
    roundingStep: integer('rounding_step').notNull().default(5),
    rfAmount: money('rf_amount').notNull().default(30),
    createdAt: createdAt()
});

export const groupStaff = pgTable(
    'group_staff',
    {
        groupId: uuid('group_id')
            .notNull()
            .references(() => groups.id, { onDelete: 'cascade' }),
        staffId: text('staff_id')
            .notNull()
            .references(() => staff.id, { onDelete: 'cascade' }),
        assignedBy: text('assigned_by').references(() => staff.id),
        createdAt: createdAt()
    },
    (t) => [primaryKey({ columns: [t.groupId, t.staffId] }), index('group_staff_staff_idx').on(t.staffId)]
);

export const members = pgTable(
    'members',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        groupId: uuid('group_id')
            .notNull()
            .references(() => groups.id),
        accountNo: text('account_no').notNull(),
        fullName: text('full_name').notNull(),
        nationalId: text('national_id'),
        phone: text('phone'),
        joinedOn: date('joined_on').notNull(),
        status: text('status').notNull().default('active'),
        createdBy: text('created_by').references(() => staff.id),
        createdAt: createdAt()
    },
    (t) => [
        unique('members_group_account_unique').on(t.groupId, t.accountNo),
        unique('members_id_group_unique').on(t.id, t.groupId),
        check('members_status_valid', sql`${t.status} in ('active', 'inactive')`)
    ]
);

// Every shilling that moves is one row here. Balances, the monthly register and
// the performance form are all sums over this table; nothing stores a balance.
export const ledger = pgTable(
    'ledger',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        groupId: uuid('group_id')
            .notNull()
            .references(() => groups.id),
        memberId: uuid('member_id').notNull(),
        kind: text('kind').notNull(),
        entryDate: date('entry_date').notNull(),
        month: text('month').notNull(),

        cash: amount('cash'),
        nonCash: amount('non_cash'),
        charges: amount('charges'),

        registration: amount('registration'),
        rf: amount('rf'),
        fines: amount('fines'),
        interest: amount('interest'),
        principal: amount('principal'),
        advanceRepaid: amount('advance_repaid'),
        shares: amount('shares'),

        adjustment: amount('adjustment'),
        withdrawal: amount('withdrawal'),
        loanIssued: amount('loan_issued'),
        advanceIssued: amount('advance_issued'),
        advanceCharge: amount('advance_charge'),
        openingShares: amount('opening_shares'),
        openingLoan: amount('opening_loan'),
        openingAdvance: amount('opening_advance'),

        method: text('method'),
        reference: text('reference'),
        notes: text('notes').notNull().default(''),
        loanId: uuid('loan_id'),
        batchId: uuid('batch_id'),
        recordedBy: text('recorded_by').references(() => staff.id),
        createdAt: createdAt(),
        voidedAt: timestamp('voided_at', { withTimezone: true }),
        voidedBy: text('voided_by').references(() => staff.id),
        voidReason: text('void_reason')
    },
    (t) => [
        foreignKey({
            name: 'ledger_member_group_fk',
            columns: [t.memberId, t.groupId],
            foreignColumns: [members.id, members.groupId]
        }),
        check(
            'ledger_kind_valid',
            sql`${t.kind} in ('opening', 'payment', 'withdrawal', 'bonus', 'correction', 'loan_issue', 'advance_issue', 'advance_charge')`
        ),
        check(
            'ledger_payment_balances',
            sql`${t.cash} + ${t.nonCash} - ${t.charges} = ${t.registration} + ${t.rf} + ${t.fines} + ${t.interest} + ${t.principal} + ${t.advanceRepaid} + ${t.shares}`
        ),
        check(
            'ledger_not_negative',
            sql`least(${t.cash}, ${t.nonCash}, ${t.charges}, ${t.registration}, ${t.rf}, ${t.fines}, ${t.interest}, ${t.principal}, ${t.advanceRepaid}, ${t.shares}, ${t.withdrawal}, ${t.loanIssued}, ${t.advanceIssued}, ${t.advanceCharge}, ${t.openingShares}, ${t.openingLoan}, ${t.openingAdvance}) >= 0`
        ),
        check('ledger_month_matches_date', sql`${t.month} = to_char(${t.entryDate}, 'YYYY-MM')`),
        index('ledger_group_month_idx').on(t.groupId, t.month),
        index('ledger_member_idx').on(t.memberId, t.entryDate),
        uniqueIndex('ledger_mpesa_once')
            .on(t.memberId, t.reference)
            .where(sql`${t.method} = 'mpesa' and ${t.voidedAt} is null`),
        uniqueIndex('ledger_advance_charge_once')
            .on(t.memberId, t.month)
            .where(sql`${t.kind} = 'advance_charge' and ${t.voidedAt} is null`),
        uniqueIndex('ledger_opening_once')
            .on(t.memberId)
            .where(sql`${t.kind} = 'opening' and ${t.voidedAt} is null`)
    ]
);

export const loans = pgTable(
    'loans',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        groupId: uuid('group_id')
            .notNull()
            .references(() => groups.id),
        memberId: uuid('member_id').notNull(),
        principal: money('principal').notNull(),
        monthlyRate: rate('monthly_rate'),
        termMonths: integer('term_months').notNull(),
        status: text('status').notNull().default('pending'),
        notes: text('notes').notNull().default(''),
        appliedOn: date('applied_on').notNull(),
        issuedOn: date('issued_on'),
        createdBy: text('created_by').references(() => staff.id),
        decidedBy: text('decided_by').references(() => staff.id),
        decidedAt: timestamp('decided_at', { withTimezone: true }),
        completedEntryId: uuid('completed_entry_id'),
        createdAt: createdAt()
    },
    (t) => [
        foreignKey({
            name: 'loans_member_group_fk',
            columns: [t.memberId, t.groupId],
            foreignColumns: [members.id, members.groupId]
        }),
        check('loans_status_valid', sql`${t.status} in ('pending', 'approved', 'disbursed', 'completed', 'rejected')`),
        check('loans_multiple_of_5000', sql`${t.principal} > 0 and mod(${t.principal}, 5000) = 0`),
        check(
            'loans_term_valid',
            sql`(${t.principal} = 5000 and ${t.termMonths} = 15) or (${t.principal} between 10000 and 30000 and ${t.termMonths} = 20) or (${t.principal} = 35000 and ${t.termMonths} = 24) or (${t.principal} >= 40000 and ${t.termMonths} = 25)`
        ),
        index('loans_group_status_idx').on(t.groupId, t.status),
        index('loans_member_idx').on(t.memberId)
    ]
);

export const guarantors = pgTable(
    'loan_guarantors',
    {
        loanId: uuid('loan_id')
            .notNull()
            .references(() => loans.id, { onDelete: 'cascade' }),
        memberId: uuid('member_id')
            .notNull()
            .references(() => members.id),
        amount: amount('amount')
    },
    (t) => [primaryKey({ columns: [t.loanId, t.memberId] })]
);

export const attendance = pgTable(
    'attendance',
    {
        memberId: uuid('member_id').notNull(),
        groupId: uuid('group_id').notNull(),
        month: text('month').notNull(),
        status: text('status'),
        notes: text('notes').notNull().default(''),
        updatedBy: text('updated_by').references(() => staff.id)
    },
    (t) => [
        primaryKey({ columns: [t.memberId, t.month] }),
        foreignKey({
            name: 'attendance_member_group_fk',
            columns: [t.memberId, t.groupId],
            foreignColumns: [members.id, members.groupId]
        }),
        check('attendance_status_valid', sql`${t.status} in ('present', 'absent')`),
        index('attendance_group_month_idx').on(t.groupId, t.month)
    ]
);

// The header and "next meeting" parts of the Group Monthly Performance Form.
export const monthForms = pgTable(
    'month_forms',
    {
        groupId: uuid('group_id')
            .notNull()
            .references(() => groups.id),
        month: text('month').notNull(),
        officerName: text('officer_name').notNull().default(''),
        formNo: text('form_no').notNull().default(''),
        formDate: text('form_date').notNull().default(''),
        nextDate: text('next_date').notNull().default(''),
        nextTime: text('next_time').notNull().default(''),
        nextVenue: text('next_venue').notNull().default(''),
        nextRoute: text('next_route').notNull().default(''),
        nextStage: text('next_stage').notNull().default(''),
        nextLandmark: text('next_landmark').notNull().default('')
    },
    (t) => [primaryKey({ columns: [t.groupId, t.month] })]
);

export const auditLog = pgTable(
    'audit_log',
    {
        id: bigserial('id', { mode: 'number' }).primaryKey(),
        groupId: uuid('group_id').references(() => groups.id),
        actorId: text('actor_id').references(() => staff.id),
        action: text('action').notNull(),
        details: jsonb('details').notNull().default({}),
        createdAt: createdAt()
    },
    (t) => [index('audit_group_time_idx').on(t.groupId, t.createdAt)]
);
