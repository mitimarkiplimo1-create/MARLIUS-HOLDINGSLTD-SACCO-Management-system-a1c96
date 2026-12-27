const whole = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const same = (a, b) => Math.abs(a - b) < 0.005;
export const sum = (values) => round2(values.reduce((total, v) => total + Number(v || 0), 0));

export function num(n) {
    const value = round2(n || 0);
    return (Number.isInteger(value) ? whole : cents).format(value);
}
export const kes = (n) => `KSh ${num(n)}`;

// The registers round interest up, e.g. 1.5% of 4,700 = 70.50, written as 75.
export function chargeOn(balance, rate, step = 5) {
    const raw = round2(Number(balance) * Number(rate));
    if (raw <= 0) return 0;
    return step > 0 ? Math.ceil(raw / step) * step : raw;
}

// Repayment periods set by the SACCO's loan rules.
export function termFor(principal) {
    if (!(principal > 0) || principal % 5000 !== 0) return null;
    if (principal === 5000) return 15;
    if (principal <= 30000) return 20;
    if (principal === 35000) return 24;
    return 25;
}
