const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
export const thisMonth = () => today().slice(0, 7);
export const isMonth = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');

export function isDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const monthName = (month) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

export function monthEnd(month) {
    const [year, m] = month.split('-').map(Number);
    return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

export function shiftMonth(month, by) {
    const [year, m] = month.split('-').map(Number);
    return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function showDate(value) {
    if (!value) return '';
    const [year, m, d] = String(value).slice(0, 10).split('-');
    return `${Number(d)} ${MONTHS[Number(m) - 1].slice(0, 3)} ${year}`;
}

export const showTime = (value) =>
    new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date(value));
