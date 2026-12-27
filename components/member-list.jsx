'use client';

import Link from 'next/link';
import { useState } from 'react';
import { num, sum } from '../lib/money';
import { Empty } from './page';

export function MemberList({ members }) {
    const [query, setQuery] = useState('');
    const needle = query.trim().toLowerCase();
    const shown = members.filter((m) => [m.accountNo, m.fullName, m.phone, m.nationalId].some((v) => v?.toLowerCase().includes(needle)));

    if (!members.length) {
        return <Empty title="No members yet">Register the first member, or <Link className="link" href="/register">import a register file</Link>.</Empty>;
    }
    return (
        <>
            <input
                type="search" className="input mb-4 max-w-sm" placeholder="Name, account, phone or ID" aria-label="Search members"
                value={query} onChange={(e) => setQuery(e.target.value)}
            />
            <div className="scroll">
                <table className="book">
                    <thead><tr><th>Account</th><th>Member</th><th>Phone</th><th className="n">Shares</th><th className="n">Loan</th><th className="n">Advance</th></tr></thead>
                    <tbody>
                        {shown.map((m) => (
                            <tr key={m.id}>
                                <td>{m.accountNo}</td>
                                <td><Link className="link" href={`/members/${m.id}`}>{m.fullName}</Link>{m.status === 'inactive' && <span className="tag ml-2">Inactive</span>}</td>
                                <td>{m.phone}</td>
                                <td className="n">{num(m.shares)}</td><td className="n">{num(m.loan)}</td><td className="n">{num(m.advance)}</td>
                            </tr>
                        ))}
                        {!shown.length && <tr><td colSpan={6}>No member matches “{query}”.</td></tr>}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colSpan={3}>{shown.length} {shown.length === 1 ? 'member' : 'members'}</td>
                            {['shares', 'loan', 'advance'].map((key) => <td key={key} className="n">{num(sum(shown.map((m) => m[key])))}</td>)}
                        </tr>
                    </tfoot>
                </table>
            </div>
        </>
    );
}
