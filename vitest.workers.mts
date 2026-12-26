/**
 * How many files with unit tests run at a time on a developer's computer. Vitest would take every
 * core but one, and leave nothing for what else is running. CI has its cores to itself.
 */
export const LOCAL_WORKERS = process.env['CI'] ? {} : { maxWorkers: 6 };
