# ADR-003 — Seguridad ligera con Bearer opcional (P0)

- **Fecha:** 2026-12-11
- **Estado:** aceptado
- **Decisor:** supervisor (lead) · bfp_coding_team
- **Ámbito:** API P0 de SnapFlowH2O (`functions/api/*`)
- **Referencias:** DA-BFP-3b · Arquitectura `docs/00/Arquitectura_BFP_OHI.md`
  §4.4 · contrato `docs/00/API-P0.md` §1 · `docs/00/seguridad.md`

## Contexto

1. La v1.0 es una app de captura y dibujo del Diagrama de Bloques de Agua para
   una organización; **no captura datos personales** ni requiere identidad de
   usuario (decisión del usuario, DA-BFP-3b).
2. El despliegue objetivo (P4) puede ser **público** en `*.pages.dev` o quedar en
   **intranet / detrás de Zero Trust**. El mismo binario debe servir a ambos sin
   recompilar.
3. La API es pequeña (10 rutas P0) y de un único origen: la propia app.
4. El ruleset `proteccion-main` y el CI no deben requerir secretos de Cloudflare:
   los tests usan D1 local.
5. La arquitectura §4.4 descarta explícitamente cuentas de usuario, rate
   limiting y auditoría en v1.0.

## Decisión

Se implementa **seguridad ligera** en dos capas:

1. **Token Bearer opcional por variable de entorno.** Si `BFP_API_TOKEN` existe
   y no está vacía, `functions/api/_middleware.ts` exige
   `Authorization: Bearer <token>` en **todas** las rutas `/api/*`; si no,
   acceso abierto. El token se compara en tiempo casi constante y nunca se
   registra ni se versiona.
2. **Validación estricta de entrada en el Worker** (dominio, longitudes,
   catálogos, coherencia por tipo de corriente, pertenencia de ids al proyecto)
   + SQL parametrizado + acceso a D1 solo por el binding `DB`.

El comportamiento se publica sin ambigüedad en `GET /api/health` con el campo
`auth: "abierto" | "bearer"`.

## Alternativas descartadas

| Alternativa | Motivo del descarte |
|---|---|
| Sin ninguna protección | Un despliegue público quedaría abierto a escritura anónima; el token opcional no cuesta nada y es exigible por contrato (API-P0 §1). |
| Autenticación de usuarios (login, sesiones, JWT) | Fuera de alcance de v1.0 (DA-BFP-3b): no hay identidad ni datos personales que proteger; añade complejidad de UI, recuperación de contraseñas y almacenamiento de credenciales. |
| Basic Auth | Pensado para credenciales por usuario, que no existen; el navegador cachea credenciales y complica el uso en PWA/API. |
| OAuth / JWT firmados (p. ej. Cloudflare Access JWT) | Cloudflare Access exige dominio propio/Zero Trust; no aplica a `*.pages.dev`. Verificar JWT añade dependencia y rotación de claves sin necesidad P0. |
| Rate limiting / WAF / auditoría | Descartados explícitamente en v1.0 (§4.4). Se reevalúan en P4 junto con el despliegue definitivo. |
| Token en `wrangler.toml` | Viola la invariante "nunca secretos en el repo"; además wrangler no interpola variables de entorno en el config (ADR-001). |

## Consecuencias

- **Positivas:** despliegue flexible (abierto en intranet, protegido en público)
  sin cambios de código; cero dependencias nuevas; CI sin secretos; una sola
  comprobación centralizada por middleware y reaplicada en el router.
- **Negativas / riesgos aceptados:**
  - Token **único y compartido**: sin trazabilidad por usuario ni revocación
    selectiva; rotación manual en la configuración del despliegue.
  - Sin rate limiting: si se elige token con baja entropía, es adivinable por
    fuerza bruta.
  - Sin auditoría: no se puede saber quién editó qué.
  - El comportamiento "abierto" es intencional: la seguridad real de un
    despliegue público depende de **configurar** `BFP_API_TOKEN`.
- **Operativas:** la variable se define en la configuración del proyecto de
  Cloudflare Pages (o `.dev.vars` en local) y jamás se versiona. Cualquier
  cambio de token obliga a reiniciar/redeployar el entorno.

## Evidencia de implementación

- `functions/api/_middleware.ts` — gate Bearer para `/api/*`.
- `functions/_lib/auth.ts` — `tokenConfigurado`, `modoAuth`, comparación en
  tiempo constante, `respuestaSiNoAutorizado`.
- `functions/_lib/router.ts` — reaplica la comprobación (defensa en profundidad).
- `functions/api/health.ts` — publica `auth: "abierto" | "bearer"`.
- Smoke test API-P0 §4 paso 7: sin Bearer → `401`; con Bearer → `200`.
