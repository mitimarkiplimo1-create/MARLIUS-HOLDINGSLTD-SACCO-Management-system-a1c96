import { asc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { ActionForm } from '../../../components/action-form';
import { Field } from '../../../components/fields';
import { PageTitle } from '../../../components/page';
import { getDb } from '../../../db/index.js';
import { groupStaff, staff } from '../../../db/schema.js';
import { getWorkspace } from '../../../lib/auth';
import { saveStaff } from '../../actions/setup';

export const metadata = { title: 'Staff & permissions' };

export default async function StaffPage() {
    const { person, groups } = await getWorkspace();
    if (person.role !== 'admin' || !person.active) redirect('/');
    const db = getDb();
    const [people, assigned] = await Promise.all([db.select().from(staff).orderBy(asc(staff.createdAt)), db.select().from(groupStaff)]);
    const has = new Set(assigned.map((a) => `${a.staffId} ${a.groupId}`));
    return (
        <>
            <PageTitle title="Staff & permissions">
                Staff create their own account from the sign-in page, then appear here. They see nothing until you tick a group for them.
            </PageTitle>
            <div className="grid items-start gap-6 lg:grid-cols-2">
                {people.map((p) => (
                    <section key={p.id} className="sheet">
                        <h2>{p.fullName}{p.id === person.id && ' (you)'}</h2>
                        <p className="mb-4 text-sm break-words text-muted">{p.email}</p>
                        <ActionForm action={saveStaff} submit="Save access" buttonClass="btn-quiet" keep>
                            <input type="hidden" name="staffId" value={p.id} />
                            <Field label="Role" hint="Administrators see every group, approve loans, cancel entries and manage staff.">
                                <select className="input" name="role" defaultValue={p.role}><option value="staff">Staff</option><option value="admin">Administrator</option></select>
                            </Field>
                            <fieldset>
                                <legend className="text-sm font-semibold">Groups for staff</legend>
                                <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                                    {groups.map((g) => (
                                        <label key={g.id} className="flex min-h-11 items-center gap-2 text-sm">
                                            <input type="checkbox" className="size-5 accent-navy" name="groups" value={g.id} defaultChecked={has.has(`${p.id} ${g.id}`)} /> {g.name}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                                <input type="checkbox" className="size-5 accent-navy" name="active" defaultChecked={p.active} /> Account is on
                            </label>
                        </ActionForm>
                    </section>
                ))}
            </div>
        </>
    );
}
