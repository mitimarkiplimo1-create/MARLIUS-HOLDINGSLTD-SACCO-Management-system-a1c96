import { getStaff } from '../../../lib/auth';
import { saveAttendance, savePayment } from '../../../lib/entries';
import { attempt, UserError } from '../../../lib/errors';

const SAVE = { payment: savePayment, attendance: saveAttendance };
const reply = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Where phones send payments and attendance, straight away or from the outbox.
 * 200 saved, 401 sign in first, 422 refused with a reason, 503 try again later.
 */
export async function POST(request) {
    // Another website cannot send JSON here without the browser asking first, and nothing here says yes.
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ ok: false, error: 'Not accepted.' }, 415);
    const result = await attempt(async () => {
        const person = await getStaff();
        if (!person) return { signedOut: true };
        if (!person.active) throw new UserError('Your account is switched off. Ask an administrator.');
        const body = await request.json().catch(() => null);
        const save = Object.hasOwn(SAVE, body?.type ?? '') ? SAVE[body.type] : null;
        if (!save) throw new UserError('This entry could not be read.');
        return save(person, new Map(Object.entries({ ...body.payload, requestId: body.id })));
    });
    if (result.signedOut) return reply({ ok: false, error: 'Sign in again.' }, 401);
    if (result.ok) return reply(result, 200);
    return reply(result, result.retry ? 503 : 422);
}
