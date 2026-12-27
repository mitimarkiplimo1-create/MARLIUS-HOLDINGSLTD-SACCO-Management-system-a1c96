# Marlius SACCO management system

One app for every Marlius Holdings Ltd SACCO group: members, savings and payments, loans, advances, the monthly register, the group monthly performance form, and staff access.

Built with Next.js, Netlify Database (Postgres, through Drizzle) and Netlify Identity.

## How it fits together

- `ledger` holds every movement of money. Member balances, the dashboard, the register and the performance form are all sums over it, so they cannot disagree.
- Entries are never deleted. An administrator cancels one with a reason and it stays in the history.
- `lib/register.js` reads and writes the SACCO's register CSV. Importing checks every row and total before anything is saved.
- `lib/auth.js` decides who can see what. Every page and action checks it on the server.

## Access

The first person to sign in becomes the administrator. Everyone after that is staff and sees nothing until an administrator gives them a group under Staff & permissions.

## Installed and offline use

- `public/sw.js` keeps the last seen copy of the main pages for up to 14 days. Pages come from the network whenever it answers; a saved copy always says when it was saved.
- Payments and attendance go through `lib/client/outbox.js` to `app/api/entries`. Without a connection they wait on the phone. Each has an id chosen on the phone and the server ignores one it already has, so sending again is safe.
- Anything that pays money out needs a connection, because it depends on the live balance.
- `lib/client/session.js` renews the sign-in. Do not call `getUser()` from `@netlify/identity` in the browser: it signs people out when a renewal fails for lack of a connection.
- `next dev` waits for its own debug channel, so saved pages do not become interactive there unless `experimental.reactDebugChannel` is `false`.

## Changing the database

Edit `db/schema.js`, then run `npx drizzle-kit generate --name <what_changed>`. Netlify applies the migration on deploy.

## Private data

This repository can be public. Never commit registers or other files with member details; import them through the app.
