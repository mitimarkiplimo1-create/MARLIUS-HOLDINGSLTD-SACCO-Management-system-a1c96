'use client';

import { AuthError, updateUser } from '@netlify/identity';
import { ActionForm } from './action-form';
import { Field } from './fields';

async function changePassword(form) {
    if (form.get('password') !== form.get('repeat')) return { ok: false, error: 'The two passwords are different.' };
    try {
        await updateUser({ password: form.get('password') });
        return { ok: true, message: 'Password changed.' };
    } catch (error) {
        return { ok: false, error: error instanceof AuthError && error.message ? error.message : 'The password was not changed. Try again.' };
    }
}

export function PasswordForm() {
    return (
        <ActionForm action={changePassword} submit="Change password" buttonClass="btn-quiet">
            <Field label="New password" name="password" type="password" minLength={8} required autoComplete="new-password" hint="At least 8 characters" />
            <Field label="Repeat new password" name="repeat" type="password" minLength={8} required autoComplete="new-password" />
        </ActionForm>
    );
}
