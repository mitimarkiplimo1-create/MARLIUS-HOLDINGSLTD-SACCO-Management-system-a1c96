import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '../../../../components/action-form';
import { EntryTable } from '../../../../components/entries';
import { Field } from '../../../../components/fields';
import { NoGroup, PageTitle } from '../../../../components/page';
import { getWorkspace } from '../../../../lib/auth';
import { showDate } from '../../../../lib/dates';
import { entriesFor, membersWithBalances } from '../../../../lib/ledger';
import { kes } from '../../../../lib/money';
import { updateMember } from '../../../actions/setup';

export const metadata = { title: 'Member statement' };

export default async function MemberPage({ params }) {
    const { id } = await params;
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const member = (await membersWithBalances(group.id)).find((m) => m.id === id);
    if (!member) notFound();
    const entries = await entriesFor({ groupId: group.id, memberId: member.id, limit: 1000 });
    return (
        <>
            <PageTitle title={member.fullName} actions={<Link className="btn" href={`/payments?member=${member.id}`}>Record a payment</Link>}>
                Account {member.accountNo}, {group.name}, since {showDate(member.joinedOn)}
            </PageTitle>
            <dl className="sheet flex flex-wrap gap-x-12 gap-y-4">
                {[['Shares', member.shares], ['Loan owed', member.loan], ['Advance owed', member.advance]].map(([label, value]) => (
                    <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-display text-2xl font-semibold">{kes(value)}</dd></div>
                ))}
            </dl>
            <div className="mt-6 grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
                <section className="sheet min-w-0">
                    <h2 className="mb-3">Statement</h2>
                    <EntryTable rows={entries} showMember={false} canCancel={person.role === 'admin'} />
                </section>
                <section className="sheet no-print">
                    <h2 className="mb-4">Details</h2>
                    <ActionForm action={updateMember} submit="Save details" keep>
                        <input type="hidden" name="groupId" value={group.id} />
                        <input type="hidden" name="memberId" value={member.id} />
                        <Field label="Account number" name="accountNo" defaultValue={member.accountNo} required maxLength={30} />
                        <Field label="Full name" name="fullName" defaultValue={member.fullName} required maxLength={120} />
                        <Field label="National ID" name="nationalId" defaultValue={member.nationalId ?? ''} maxLength={30} />
                        <Field label="Phone" name="phone" type="tel" defaultValue={member.phone ?? ''} maxLength={30} />
                        <Field label="Status">
                            <select className="input" name="status" defaultValue={member.status}><option value="active">Active</option><option value="inactive">Inactive</option></select>
                        </Field>
                    </ActionForm>
                </section>
            </div>
        </>
    );
}
