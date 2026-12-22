import type { Scenario } from './scenario';

/**
 * Takes the place of `dev-scenarios.ts` in the production build (`angular.json`),
 * so that nothing in development scenarios is shipped.
 */
export const DEV_SCENARIOS: Record<string, Scenario> = {};
