import Link from 'next/link';

export function PageTitle({ title, children, actions }) {
    return (
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
                <h1>{title}</h1>
                {children && <p className="mt-1 max-w-[65ch] text-muted">{children}</p>}
            </div>
            {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
        </header>
    );
}

export function Empty({ title, children }) {
    return (
        <div className="border-y-2 border-dotted border-rule py-8 text-center">
            <p className="font-display text-lg font-semibold text-navy-deep">{title}</p>
            <div className="mx-auto mt-1 max-w-[50ch] text-sm text-muted">{children}</div>
        </div>
    );
}

export function NoGroup({ person }) {
    if (!person.active) {
        return (
            <div className="sheet">
                <h1>Account switched off</h1>
                <p className="mt-2">Ask an administrator to switch your account back on.</p>
            </div>
        );
    }
    return (
        <div className="sheet">
            <h1>{person.role === 'admin' ? 'Add the first group' : 'No group assigned yet'}</h1>
            <p className="mt-2">
                {person.role === 'admin' ? (
                    <Link className="link" href="/groups">Open Groups to add one</Link>
                ) : (
                    'You are signed in. An administrator now has to give you access to a group under Staff.'
                )}
            </p>
        </div>
    );
}
