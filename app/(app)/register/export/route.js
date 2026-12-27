import { getWorkspace } from '../../../../lib/auth';
import { csvResponse } from '../../../../lib/download';
import { registerFor } from '../../../../lib/ledger';
import { pageMonth } from '../../../../lib/page-month';
import { registerToCsv } from '../../../../lib/register';

export async function GET(request) {
    const { group } = await getWorkspace();
    if (!group) return new Response('No group assigned', { status: 403 });
    const month = pageMonth(new URL(request.url).searchParams.get('month'));
    const { rows } = await registerFor(group.id, month);
    return csvResponse(registerToCsv({ group, month, rows }), `${group.code}-${group.name}-${month}.csv`);
}
