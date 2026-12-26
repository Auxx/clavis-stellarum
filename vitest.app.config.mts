import { defineConfig } from 'vitest/config';
import { LOCAL_WORKERS } from './vitest.workers.mjs';

// What `ng test` adds to its own settings. `angular.json` names this file.
export default defineConfig({ test: { ...LOCAL_WORKERS } });
