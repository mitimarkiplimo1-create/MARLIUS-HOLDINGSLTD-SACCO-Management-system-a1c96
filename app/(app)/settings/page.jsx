import { ActionForm } from '../../../components/action-form';
import { Field, Money } from '../../../components/fields';
import { InstallHelp } from '../../../components/install';
import { PageTitle } from '../../../components/page';
import { PasswordForm } from '../../../components/password-form';
import { getWorkspace } from '../../../lib/auth';
import { round2 } from '../../../lib/money';
import { saveName, saveRules } from '../../actions/setup';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
    const { person, group } = await getWorkspace();
    return (
        <>
            <PageTitle title="Settings" />
            <div className="grid items-start gap-6 lg:grid-cols-2">
                {person.role === 'admin' && group && (
                    <section className="sheet">
                        <h2 className="mb-1">Rules for {group.name}</h2>
                        <p className="mb-4 text-sm text-muted">Used to suggest amounts on new entries in this group.</p>
                        <ActionForm action={saveRules} submit="Save rules" keep key={group.id}>
                            <input type="hidden" name="groupId" value={group.id} />
                            <Money label="Loan interest, % a month" name="loanRate" max="100" defaultValue={round2(group.loanRate * 100)} required />
                            <Money label="Advance charge, % a month" name="advanceRate" max="100" defaultValue={round2(group.advanceRate * 100)} required hint="Added to advances carried into a new month. Set 0 if you do not charge one." />
                            <Money label="RF per member, KSh" name="rfAmount" defaultValue={group.rfAmount} required />
                            <Field label="Round interest up to">
                                <select className="input" name="roundingStep" defaultValue={group.roundingStep}>
                                    <option value="0">No rounding</option><option value="1">KSh 1</option><option value="5">KSh 5</option><option value="10">KSh 10</option>
                                </select>
                            </Field>
                        </ActionForm>
                    </section>
                )}
                <section className="sheet order-first">
                    <h2 className="mb-1">Use it as an app</h2>
                    <p className="mb-4 text-sm text-muted">
                        Opens from your home screen, with or without a connection. Offline you can read the main pages and record payments and attendance. Loans, advances, withdrawals and imports need a connection.
                    </p>
                    <InstallHelp />
                </section>
                <section className="sheet grid gap-8">
                    <div>
                        <h2 className="mb-4">Your name</h2>
                        <ActionForm action={saveName} submit="Save name" buttonClass="btn-quiet" keep>
                            <Field label="Name shown on entries" name="fullName" defaultValue={person.fullName} required maxLength={120} />
                            <p className="text-sm break-words text-muted">Signed in as {person.email}</p>
                        </ActionForm>
                    </div>
                    <div><h2 className="mb-4">Password</h2><PasswordForm /></div>
                </section>
            </div>
        </>
    );
}
