import { isDate, isMonth, today } from './dates.js';
import { UserError } from './errors.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readText(form, name, label, { required = false, max = 200 } = {}) {
    const value = String(form.get(name) ?? '').trim();
    if (required && !value) throw new UserError(`${label} is required.`);
    if (value.length > max) throw new UserError(`${label} is too long.`);
    return value;
}

export function readAmount(form, name, label, { positive = false, signed = false } = {}) {
    const text = String(form.get(name) ?? '').replace(/[,\s]/g, '');
    const value = text === '' ? 0 : Number(text);
    if (!/^([+-]?\d+(\.\d{1,2})?)?$/.test(text) || Math.abs(value) > 999999999) throw new UserError(`${label} is not a valid amount.`);
    if (!signed && value < 0) throw new UserError(`${label} cannot be negative.`);
    if (positive && value <= 0) throw new UserError(`${label} must be more than zero.`);
    return value;
}

export function readId(form, name, label) {
    const value = String(form.get(name) ?? '');
    if (!UUID.test(value)) throw new UserError(`Choose a ${label}.`);
    return value;
}

export function readDate(form, name, label) {
    const value = String(form.get(name) ?? '');
    if (!isDate(value)) throw new UserError(`${label} is not a valid date.`);
    if (value > today()) throw new UserError(`${label} cannot be in the future.`);
    return value;
}

export function readMonth(form, name = 'month') {
    const value = String(form.get(name) ?? '');
    if (!isMonth(value)) throw new UserError('Choose a valid month.');
    return value;
}

/** The id chosen by the form, so that a double tap or a retry cannot save twice. */
export function readRequestId(form) {
    const value = String(form.get('requestId') ?? '');
    return UUID.test(value) ? value : crypto.randomUUID();
}
