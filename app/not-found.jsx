import Link from 'next/link';

export default function NotFound() {
    return (
        <main className="grid min-h-[60vh] place-content-center gap-3 p-6">
            <h1>Page not found</h1>
            <p>It may belong to another group, or the link may be old.</p>
            <Link href="/" className="btn justify-self-start">Go to the dashboard</Link>
        </main>
    );
}
