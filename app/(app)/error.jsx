'use client';

export default function AppError({ reset }) {
    return (
        <div className="sheet">
            <h1>This page could not load</h1>
            <p className="mt-2 text-muted">Your records are safe. Check your connection, then try again.</p>
            <button className="btn mt-4" onClick={reset}>Try again</button>
        </div>
    );
}
