import { PageTitle } from '../../../components/page';
import { UnsentList } from '../../../components/unsent-list';
import { getWorkspace } from '../../../lib/auth';

export const metadata = { title: 'Not sent yet' };

export default async function UnsentPage() {
    const { person } = await getWorkspace();
    return (
        <>
            <PageTitle title="Not sent yet">Entries recorded without a connection. They are sent when the app is open and online, and count in balances only after that.</PageTitle>
            <section className="sheet"><UnsentList owner={person.id} /></section>
        </>
    );
}
