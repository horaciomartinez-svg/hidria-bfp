import { defineConfig } from 'vitest/config';

/**
 * SnapFlowH2O — configuración de pruebas unitarias (Vitest)
 * =============================================================================
 * Cubre los módulos puros compartidos (`src/lib/bfpUnits.ts`, `src/lib/bfpGraph.ts`)
 * sin DOM ni Workers: environment `node`, sin globals (imports explícitos).
 *
 * Script: `npm run test:unit` (= `vitest run`), ejecutado por el job
 * `d1-tests` del CI después de `npm run test:d1`.
 * ADR: docs/00/ADR/ADR-005-estrategia-pruebas-p0.md §P1.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    reporters: process.env.CI ? ['default'] : ['default'],
    clearMocks: true,
  },
});
