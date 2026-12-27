import { ActionForm } from '../../../components/action-form';
import { Field, Money } from '../../../components/fields';
import { MemberList } from '../../../components/member-list';
import { NoGroup, PageTitle } from '../../../components/page';
import { getWorkspace } from '../../../lib/auth';
import { today } from '../../../lib/dates';
import { membersWithBalances } from '../../../lib/ledger';
import { addMember } from '../../actions/setup';

export const metadata = { title: 'Members' };

export default async function MembersPage() {
    const { person, group } = await getWorkspace();
    if (!group) return <NoGroup person={person} />;
    const members = await membersWithBalances(group.id);
    return (
        <>
            <PageTitle title="Members">{group.name}</PageTitle>
            <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
                <section className="sheet min-w-0"><MemberList members={members} /></section>
                <section className="sheet">
                    <h2 className="mb-4">Register a member</h2>
                    <ActionForm action={addMember} submit="Save member" key={group.id}>
                        <input type="hidden" name="groupId" value={group.id} />
                        <Field label="Account number" name="accountNo" required maxLength={30} />
                        <Field label="Full name" name="fullName" required maxLength={120} />
                        <Field label="National ID" name="nationalId" inputMode="numeric" maxLength={30} />
                        <Field label="Phone" name="phone" type="tel" placeholder="07…" maxLength={30} />
                        <Field label="Start date" name="joinedOn" type="date" required defaultValue={today()} max={today()} />
                        <details>
                            <summary className="link w-fit text-sm">Bring forward existing balances</summary>
                            <div className="mt-3 grid gap-4">
                                <Money label="Shares B/F" name="openingShares" />
                                <Money label="Loan B/F" name="openingLoan" />
                                <Money label="Advance B/F" name="openingAdvance" />
                            </div>
                        </details>
                    </ActionForm>
                </section>
            </div>
        </>
    );
}
