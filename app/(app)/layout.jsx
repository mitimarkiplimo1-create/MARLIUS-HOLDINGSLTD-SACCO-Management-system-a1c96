import { Shell } from '../../components/shell';
import { getWorkspace } from '../../lib/auth';

export default async function AppLayout({ children }) {
    const { person, groups, group } = await getWorkspace();
    return (
        <Shell
            person={{ id: person.id, fullName: person.fullName, role: person.role }}
            groups={groups.map(({ id, name }) => ({ id, name }))}
            groupId={group?.id ?? ''}
            stamp={Date.now()}
        >
            {children}
        </Shell>
    );
}
