import { isMonth, thisMonth } from './dates.js';

export const pageMonth = (value) => (isMonth(value) && value <= thisMonth() ? value : thisMonth());
