import { Public_Sans, Zilla_Slab } from 'next/font/google';
import '../styles/globals.css';

const body = Public_Sans({ subsets: ['latin'], variable: '--font-body' });
const head = Zilla_Slab({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-head' });

export const metadata = {
    title: { template: '%s · Marlius SACCO', default: 'Marlius SACCO' },
    description: 'Marlius Holdings Ltd SACCO management system',
    robots: { index: false, follow: false },
    icons: { icon: '/favicon.svg' }
};

export default function RootLayout({ children }) {
    return (
        <html lang="en" className={`${body.variable} ${head.variable}`}>
            <body>{children}</body>
        </html>
    );
}
