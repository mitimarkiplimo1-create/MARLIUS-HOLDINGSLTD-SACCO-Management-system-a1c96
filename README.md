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

## Changing the database

Edit `db/schema.js`, then run `npx drizzle-kit generate --name <what_changed>`. Netlify applies the migration on deploy.

## Private data

This repository can be public. Never commit registers or other files with member details; import them through the app.
