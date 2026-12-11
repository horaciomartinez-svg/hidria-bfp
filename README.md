# SnapFlowH2O — App del Diagrama de Bloques de Agua (BFD) · MD-OHI

Aplicación web PWA para elaborar el **Diagrama de Bloques de Agua (BFD)** de la
Metodología de Diagnóstico para la Optimización Hídrica Industrial (MD-OHI):

**Tablas → Registros → BFD → PNG.**

- Documento rector: [`docs/00/Arquitectura_BFP_OHI.md`](docs/00/Arquitectura_BFP_OHI.md) v2.1
- Normativo de contenido y dibujo: `docs/00/Instructivo-BFD-SRHDS.pdf` (ante discrepancia, manda el Instructivo — DA-BFP-1)
- Stack: React 18 + TypeScript + Vite + Tailwind + PWA · Cloudflare Pages Functions + D1

## Desarrollo local

> Requiere Node.js 20+ y `npx wrangler` autenticado (Cloudflare).

```bash
npm install
npm run dev            # frontend Vite
npm run build          # build de producción
npm run lint           # ESLint
npm run test:d1        # migraciones D1 locales + smoke test de la API
npm run test:e2e       # Playwright (smoke)
```

La base D1 `bfp-db` se declara en `wrangler.toml`; `CLOUDFLARE_DATABASE_ID` y
`CLOUDFLARE_ACCOUNT_ID` se toman del entorno (`.env` local, jamás commiteado).

## Seguridad

Seguridad ligera por diseño (DA-BFP-3b): sin autenticación de usuarios en v1.0.
Si existe `BFP_API_TOKEN` en el entorno, la API exige `Authorization: Bearer <token>`;
si no existe, el acceso es abierto. Ver [`docs/00/seguridad.md`](docs/00/seguridad.md).

## Gobierno

Equipo autónomo `bfp_coding_team` (TEAM.md). Fases cerradas con reporte y
suspensión. Reportes en [`reports/`](reports/).
