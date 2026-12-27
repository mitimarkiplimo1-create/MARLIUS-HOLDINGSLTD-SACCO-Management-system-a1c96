import { Shell } from '../../components/shell';
import { getWorkspace } from '../../lib/auth';

export default async function AppLayout({ children }) {
    const { person, groups, group } = await getWorkspace();
    return (
        <Shell
            person={{ fullName: person.fullName, role: person.role }}
            groups={groups.map(({ id, name }) => ({ id, name }))}
            groupId={group?.id ?? ''}
        >
            {children}
        </Shell>
    );
}
