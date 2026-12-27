/** An error whose message is written for the person using the app. */
export class UserError extends Error {}

const CONSTRAINTS = {
    members_group_account_unique: 'That account number is already used in this group.',
    ledger_mpesa_once: 'That M-Pesa code is already recorded for this member.',
    sacco_groups_code_unique: 'Another group already uses that code.',
    sacco_groups_code_key: 'Another group already uses that code.',
    sacco_groups_name_unique: 'Another group already uses that name.',
    sacco_groups_name_key: 'Another group already uses that name.',
    ledger_pkey: 'This was already saved. Refresh the page to see it.',
    loans_pkey: 'This was already saved. Refresh the page to see it.',
    members_pkey: 'This was already saved. Refresh the page to see it.'
};

/** Runs an action and turns failures into a result the form can display. */
export async function attempt(work) {
    try {
        return { ok: true, ...(await work()) };
    } catch (error) {
        if (error instanceof UserError) return { ok: false, error: error.message };
        const constraint = error?.constraint ?? error?.cause?.constraint;
        if (CONSTRAINTS[constraint]) return { ok: false, error: CONSTRAINTS[constraint] };
        console.error('Action failed', error);
        return { ok: false, retry: true, error: 'This could not be saved. Nothing was changed; please try again.' };
    }
}
