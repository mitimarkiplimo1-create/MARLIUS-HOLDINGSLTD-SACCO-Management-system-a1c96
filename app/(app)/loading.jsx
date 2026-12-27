export default function Loading() {
    return (
        <div aria-busy="true" aria-label="Loading" className="grid animate-pulse gap-6">
            <div className="h-10 w-64 rounded-md bg-rule" />
            <div className="h-32 rounded-lg bg-white" />
            <div className="h-72 rounded-lg bg-white" />
        </div>
    );
}
