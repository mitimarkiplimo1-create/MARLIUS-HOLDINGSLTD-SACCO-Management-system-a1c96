import { Public_Sans, Zilla_Slab } from 'next/font/google';
import { CATCH_INSTALL } from '../lib/catch-install';
import '../styles/globals.css';

const body = Public_Sans({ subsets: ['latin'], variable: '--font-body' });
const head = Zilla_Slab({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-head' });

export const metadata = {
    title: { template: '%s · Marlius SACCO', default: 'Marlius SACCO' },
    description: 'Marlius Holdings Ltd SACCO management system',
    robots: { index: false, follow: false },
    icons: { icon: '/icons/icon-48.png', apple: '/icons/apple-180.png' },
    appleWebApp: { capable: true, title: 'Marlius', statusBarStyle: 'default' }
};

export const viewport = { themeColor: '#123b65' };

export default function RootLayout({ children }) {
    return (
        // The service worker marks saved copies on <html>, which React should leave alone.
        <html lang="en" className={`${body.variable} ${head.variable}`} suppressHydrationWarning>
            <head>
                {/* Credentials, because the site can be private and the manifest is then behind its sign-in. */}
                <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
                <script dangerouslySetInnerHTML={{ __html: CATCH_INSTALL }} />
            </head>
            <body>{children}</body>
        </html>
    );
}
