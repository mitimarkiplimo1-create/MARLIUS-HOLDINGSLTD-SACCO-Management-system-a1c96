export const csvResponse = (body, name) =>
    // The byte-order mark makes Excel read the names as UTF-8.
    new Response(`\uFEFF${body}`, {
        headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${name.replace(/[^\w.-]+/g, '_')}"`,
            'Cache-Control': 'private, no-store'
        }
    });
