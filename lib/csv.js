export function parseCsv(input) {
    const text = input.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            row.push(cell);
            cell = '';
        } else if (c === '\n') {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        } else if (c !== '\r') cell += c;
    }
    if (cell || row.length) rows.push([...row, cell]);
    return rows;
}

// A name that starts with = + - or @ would run as a formula in Excel or Sheets.
const guard = (value) => (typeof value === 'string' && value !== '+/-' && /^[=+\-@\t]/.test(value) ? `'${value}` : value);
export const unguard = (value) => value.replace(/^'(?=[=+\-@\t])/, '');

export const toCsv = (rows) =>
    rows.map((row) => row.map((v) => `"${String(guard(v ?? '')).replaceAll('"', '""')}"`).join(',')).join('\r\n') + '\r\n';
