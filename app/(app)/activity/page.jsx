import { desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { Empty, PageTitle } from '../../../components/page';
import { getDb } from '../../../db/index.js';
import { auditLog, groups as groupTable, staff } from '../../../db/schema.js';
import { getWorkspace } from '../../../lib/auth';
import { monthName, showTime } from '../../../lib/dates';
import { kes } from '../../../lib/money';

export const metadata = { title: 'Activity' };

const TEXT = {
    'staff.joined': () => 'Joined the system',
    'staff.updated': (d) => `Changed access for ${d.email}: ${d.role}${d.active ? '' : ', switched off'}`,
    'group.created': (d) => `Added the group ${d.name}`,
    'group.updated': (d) => `Changed the group ${d.name}`,
    'group.rules': (d) => `Set the rules: loans ${(d.loanRate * 100).toFixed(2)}%, advances ${(d.advanceRate * 100).toFixed(2)}%`,
    'member.added': (d) => `Registered member ${d.account}`,
    'member.updated': (d) => `Changed member ${d.account}`,
    'loan.approved': (d) => `Approved a loan of ${kes(d.principal)}`,
    'loan.rejected': (d) => `Rejected a loan of ${kes(d.principal)}`,
    'entry.cancelled': (d) => `Cancelled an entry: ${d.reason}`,
    'advances.charged': (d) => `Added the ${monthName(d.month)} charge to ${d.members} advances`,
    'register.imported': (d) => `Imported ${monthName(d.month)}, ${d.members} members`,
    'register.import_undone': (d) => `Undid the ${monthName(d.month)} import`
};

export default async function ActivityPage() {
    const { person, groups } = await getWorkspace();
    const ids = groups.map((g) => g.id);
    const mine = ids.length ? inArray(auditLog.groupId, ids) : null;
    const rows =
        person.active && (person.role === 'admin' || mine)
            ? await getDb()
                  .select({ log: auditLog, actor: staff.fullName, group: groupTable.name })
                  .from(auditLog)
                  .leftJoin(staff, eq(staff.id, auditLog.actorId))
                  .leftJoin(groupTable, eq(groupTable.id, auditLog.groupId))
                  .where(person.role === 'admin' ? or(isNull(auditLog.groupId), mine ?? undefined) : mine)
                  .orderBy(desc(auditLog.id))
                  .limit(200)
            : [];
    return (
        <>
            <PageTitle title="Activity">Changes to setup, approvals and corrections. Payments are listed with the name of whoever recorded them.</PageTitle>
            <section className="sheet">
                {rows.length ? (
                    <div className="scroll">
                        <table className="book">
                            <thead><tr><th>When</th><th>Who</th><th>What</th><th>Group</th></tr></thead>
                            <tbody>
                                {rows.map(({ log, actor, group }) => (
                                    <tr key={log.id}><td className="whitespace-nowrap">{showTime(log.createdAt)}</td><td>{actor}</td><td>{TEXT[log.action]?.(log.details) ?? log.action}</td><td>{group}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <Empty title="No activity yet">Changes show here as they happen.</Empty>
                )}
            </section>
        </>
    );
}
