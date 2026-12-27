import { ActionForm } from '../../../components/action-form';
import { Field } from '../../../components/fields';
import { Empty, PageTitle } from '../../../components/page';
import { getWorkspace } from '../../../lib/auth';
import { saveGroup } from '../../actions/setup';

export const metadata = { title: 'Groups' };

function GroupFields({ group }) {
    return (
        <>
            {group && <input type="hidden" name="groupId" value={group.id} />}
            <Field label="Group code" name="code" defaultValue={group?.code} required maxLength={40} placeholder="5032" hint="One word, as written on the register" />
            <Field label="Group name" name="name" defaultValue={group?.name} required maxLength={120} />
            <Field label="Description" name="description" defaultValue={group?.description} maxLength={300} />
        </>
    );
}

export default async function GroupsPage() {
    const { person, groups } = await getWorkspace();
    const admin = person.role === 'admin';
    return (
        <>
            <PageTitle title="Groups">{admin ? 'Every SACCO group you run.' : 'The groups you can work in.'}</PageTitle>
            <div className={`grid items-start gap-6 ${admin ? 'xl:grid-cols-[1fr_22rem]' : ''}`}>
                <section className="sheet">
                    {!groups.length && <Empty title="No groups yet">{admin ? 'Add the first one with the form on this page.' : 'An administrator has to give you access.'}</Empty>}
                    <ul className="divide-y divide-rule">
                        {groups.map((g) => (
                            <li key={g.id} className="py-4 first:pt-0 last:pb-0">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <h2>{g.name}</h2>
                                    <span className="tag">{g.code}</span>
                                </div>
                                {g.description && <p className="mt-1 text-sm text-muted">{g.description}</p>}
                                {admin && (
                                    <details className="mt-2">
                                        <summary className="link w-fit text-sm">Edit</summary>
                                        <div className="mt-3 max-w-md"><ActionForm action={saveGroup} submit="Save changes" keep><GroupFields group={g} /></ActionForm></div>
                                    </details>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
                {admin && (
                    <section className="sheet">
                        <h2 className="mb-4">Add a group</h2>
                        <ActionForm action={saveGroup} submit="Add group"><GroupFields /></ActionForm>
                    </section>
                )}
            </div>
        </>
    );
}
