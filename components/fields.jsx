export function Field({ label, hint, className = '', children, ...input }) {
    return (
        <label className={`field ${className}`}>
            {label}
            {children ?? <input className="input" {...input} />}
            {hint && <small>{hint}</small>}
        </label>
    );
}

export const Money = (props) => <Field type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" {...props} />;

export function MemberSelect({ members, label = 'Member', name = 'memberId', required = true, empty = 'Choose a member', ...props }) {
    return (
        <Field label={label}>
            <select className="input" name={name} required={required} {...props}>
                <option value="">{empty}</option>
                {members.map((m) => (
                    <option key={m.id} value={m.id}>
                        {m.accountNo} · {m.fullName}
                    </option>
                ))}
            </select>
        </Field>
    );
}
