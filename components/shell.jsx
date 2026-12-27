'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { logout } from '@netlify/identity';
import {
    Activity, BookOpen, ClipboardList, CreditCard, Landmark, LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, Users, UsersRound, Wallet, X
} from 'lucide-react';
import { chooseGroup } from '../app/actions/setup';
import { clearPages, useConnection } from '../lib/client/connection';
import { useOutbox } from '../lib/client/outbox';
import { Connection } from './connection';
import { InstallButton } from './install';

const LINKS = [
    ['/', 'Dashboard', LayoutDashboard],
    ['/groups', 'Groups', UsersRound],
    ['/members', 'Members', Users],
    ['/payments', 'Savings & payments', Wallet],
    ['/loans', 'Loans', Landmark],
    ['/advances', 'Advances', CreditCard],
    ['/register', 'Monthly register', BookOpen],
    ['/performance', 'Performance form', ClipboardList],
    ['/activity', 'Activity', Activity],
    ['/staff', 'Staff & permissions', ShieldCheck, true],
    ['/settings', 'Settings', Settings]
];

export function Shell({ person, groups, groupId, stamp, children }) {
    const path = usePathname();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [switching, startSwitch] = useTransition();

    const { offline } = useConnection();
    const unsent = useOutbox().filter((i) => i.owner === person.id).length;

    async function signOut() {
        const warning = `${unsent} ${unsent === 1 ? 'entry has' : 'entries have'} not been sent. They stay on this phone until you sign in here again. Sign out?`;
        if (unsent && !window.confirm(warning)) return;
        try {
            await clearPages();
            await logout();
        } finally {
            window.location.href = '/login';
        }
    }

    function switchGroup(event) {
        const next = event.target.value;
        startSwitch(async () => {
            const result = await chooseGroup(next).catch(() => null);
            if (!result?.ok) return window.alert(result?.error ?? 'Changing group needs a connection.');
            await clearPages(); // the saved pages belong to the group being left
            // A member page belongs to the group being left.
            if (path.startsWith('/members/')) router.push('/members');
        });
    }

    return (
        <div className="lg:grid lg:min-h-screen lg:grid-cols-[17rem_1fr] print:block">
            <aside className="no-print sticky top-0 z-20 bg-navy text-white lg:h-screen lg:overflow-y-auto">
                <div className="flex items-center gap-3 px-5 py-4 lg:pt-7">
                    <button
                        className="-ml-2 grid size-11 place-items-center rounded-md lg:hidden"
                        onClick={() => setOpen(!open)}
                        aria-expanded={open}
                        aria-label={open ? 'Close menu' : 'Open menu'}
                    >
                        {open ? <X /> : <Menu />}
                    </button>
                    <img src="/icons/icon-192.png" alt="" width="44" height="44" className="size-11 shrink-0" />
                    <Link href="/" className="min-w-0 leading-tight">
                        <strong className="block font-display text-xl">Marlius SACCO</strong>
                        <span className="text-xs text-white/75">Building Community Wealth Together</span>
                    </Link>
                    <InstallButton className="ml-auto lg:hidden" />
                </div>
                <div className={`${open ? 'block' : 'hidden'} max-h-[calc(100dvh-5rem)] overflow-y-auto px-3 pb-6 lg:block lg:max-h-none`}>
                    {groups.length > 0 && (
                        <label className="mx-2 mb-4 block text-xs text-white/75">
                            Working in
                            <select
                                className="mt-1 min-h-11 w-full rounded-md border border-white/30 bg-navy-deep px-2 text-sm font-semibold text-white disabled:opacity-60"
                                value={groupId}
                                onChange={switchGroup}
                                disabled={switching || offline}
                            >
                                {groups.map((g) => (
                                    <option key={g.id} value={g.id}>{g.name}</option>
                                ))}
                            </select>
                        </label>
                    )}
                    <nav className="grid gap-0.5">
                        {LINKS.filter(([, , , adminOnly]) => !adminOnly || person.role === 'admin').map(([href, label, Icon]) => {
                            const active = href === '/' ? path === '/' : path.startsWith(href);
                            return (
                                <Link
                                    key={href}
                                    href={href}
                                    onClick={() => setOpen(false)}
                                    aria-current={active ? 'page' : undefined}
                                    className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition ${
                                        active ? 'bg-white font-semibold text-navy' : 'text-white/90 hover:bg-white/10'
                                    }`}
                                >
                                    <Icon size={18} aria-hidden /> {label}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="mx-3 mt-5 border-t border-white/20 pt-4 text-sm">
                        <p className="truncate font-semibold">{person.fullName}</p>
                        <p className="text-xs text-white/75">{person.role === 'admin' ? 'Administrator' : 'Staff'}</p>
                        <InstallButton className="mt-3 max-lg:hidden" />
                        <button onClick={signOut} className="mt-2 flex min-h-11 items-center gap-2 text-white/90 hover:text-white">
                            <LogOut size={16} aria-hidden /> Sign out
                        </button>
                    </div>
                </div>
            </aside>
            <main className={`min-w-0 px-4 py-6 transition-opacity sm:px-8 sm:py-9 print:p-0 ${switching ? 'opacity-50' : ''}`}>
                <div className="mx-auto max-w-7xl">
                    <Connection owner={person.id} groupId={groupId} stamp={stamp} />
                    {children}
                </div>
            </main>
        </div>
    );
}
