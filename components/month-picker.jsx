'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function MonthPicker({ month, previous, next, max }) {
    const path = usePathname();
    const router = useRouter();
    const arrow = 'grid size-11 place-items-center rounded-md border border-rule bg-white text-navy hover:bg-tint';
    return (
        <div className="no-print flex items-center gap-2">
            <Link className={arrow} href={`${path}?month=${previous}`} aria-label="Previous month"><ChevronLeft size={18} /></Link>
            <input
                type="month" className="input w-44" aria-label="Month" key={month} defaultValue={month} max={max}
                onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && router.push(`${path}?month=${e.target.value}`)}
            />
            {next <= max && <Link className={arrow} href={`${path}?month=${next}`} aria-label="Next month"><ChevronRight size={18} /></Link>}
        </div>
    );
}
