import { drizzle } from 'drizzle-orm/netlify-db';
import * as schema from './schema.js';

let client;

// Created on first use so that building the site never needs a database.
export function getDb() {
    client ??= drizzle({ schema });
    return client;
}
