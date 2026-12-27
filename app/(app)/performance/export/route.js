import { and, eq } from 'drizzle-orm';
import { getDb } from '../../../../db/index.js';
import { monthForms } from '../../../../db/schema.js';
import { getWorkspace } from '../../../../lib/auth';
import { toCsv } from '../../../../lib/csv';
import { monthName } from '../../../../lib/dates';
import { csvResponse } from '../../../../lib/download';
import { registerFor } from '../../../../lib/ledger';
import { pageMonth } from '../../../../lib/page-month';
import { performanceOf } from '../../../../lib/performance';

export async function GET(request) {
    const { group } = await getWorkspace();
    if (!group) return new Response('No group assigned', { status: 403 });
    const month = pageMonth(new URL(request.url).searchParams.get('month'));
    const [{ rows: register }, [d = {}]] = await Promise.all([
        registerFor(group.id, month),
        getDb().select().from(monthForms).where(and(eq(monthForms.groupId, group.id), eq(monthForms.month, month)))
    ]);
    const { rows, totals, columns } = performanceOf(register);
    const [name, year] = monthName(month).split(' ');
    const body = toCsv([
        ['GROUP MONTHLY PERFORMANCE FORM'],
        [],
        ['Group Name:', group.name, '', '', 'Month:', name, '', 'Year:', year],
        ['Officer Name:', d.officerName, '', '', 'Form No:', d.formNo, '', 'Date:', d.formDate],
        [],
        ['M/No', 'Member Name', ...columns.map(([, label]) => label)],
        ...rows.map((r) => [r.accountNo, r.fullName, ...columns.map(([key]) => r[key])]),
        ['TOTAL', '', ...columns.map(([key]) => totals[key])],
        [],
        ['NEXT MEETING DETAILS'],
        ['Date:', d.nextDate, 'Time:', d.nextTime, 'Venue:', d.nextVenue],
        ['Route:', d.nextRoute, 'Stage:', d.nextStage, 'Landmark:', d.nextLandmark]
    ]);
    return csvResponse(body, `${group.code}-${group.name}-performance-${month}.csv`);
}
