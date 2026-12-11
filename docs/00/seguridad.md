# Seguridad ligera por diseño — SnapFlowH2O (P0)

- **Fecha:** 2026-12-11 · **Ámbito:** API P0 (`functions/api/*`), fase P0
- **Normativa:** Arquitectura BFP-OHI v2.0 §4.4 (DA-BFP-3b) · contrato
  `docs/00/API-P0.md` §1 · decisión registrada en
  `docs/00/ADR/ADR-003-seguridad-ligera.md`
- **Estado:** vigente para P0; sujeto a revisión al desplegar (P4)

## 1. Modelo adoptado

La v1.0 **no tiene autenticación de usuarios.** La app no captura datos
personales ni distingue roles: cualquier persona con acceso a la URL puede crear
y editar los diagramas de la organización. Es una decisión del usuario
(DA-BFP-3b) para una herramienta de captura normativa, no un sistema
multiinquilino.

Sobre esa base se aplica **seguridad ligera**:

1. **Token Bearer opcional.** Si la variable de entorno `BFP_API_TOKEN` existe y
   no está vacía, **todas** las rutas `/api/*` exigen
   `Authorization: Bearer <token>`. Si no existe o está vacía, el acceso es
   abierto.
2. **Validación de entrada en el Worker.** Todos los cuerpos y parámetros se
   validan antes de tocar D1 (rangos, catálogos, longitudes, coherencia
   origen/destino, pertenencia de ids al proyecto).
3. **SQL siempre parametrizado.** `prepare(...).bind(...)`; nunca se concatena
   entrada del usuario. D1 solo se accede por el binding `DB` del entorno.
4. **Sin rate limiting ni auditoría en v1.0** (§4.4). Se valorará en P4 junto
   con R2 y el despliegue definitivo.

## 2. Comportamiento exacto del token

| Situación | Comportamiento |
|---|---|
| `BFP_API_TOKEN` ausente o `""`/espacios | Acceso abierto; `GET /api/health` responde `"auth":"abierto"` |
| `BFP_API_TOKEN` definido | Todas las rutas `/api/*` exigen `Authorization: Bearer <token>`; health responde `"auth":"bearer"` |
| Token ausente o mal formado | `401 {"error":"no_autorizado","mensaje":"..."}` |
| Token incorrecto | `401 {"error":"no_autorizado","mensaje":"..."}` (mismo cuerpo; no se distingue ausente de inválido) |
| Token correcto | La petición continúa al handler |

Detalles de implementación:

- La comprobación vive en `functions/api/_middleware.ts` (cubre todo el prefijo
  `/api/*`, no la app estática) y se **reaplica** en `_lib/router.ts` como
  defensa en profundidad.
- La comparación del token es en tiempo (casi) constante (`_lib/auth.ts`).
- El token **nunca** se registra en logs ni se devuelve en respuestas. `401`
  nunca revela si el token existe o cuál es su valor.
- No se emiten cookies ni sesiones; no hay CORS: la API es del mismo origen que
  la app.

## 3. Configuración de variables (fuera del repositorio)

| Entorno | Cómo se define `BFP_API_TOKEN` |
|---|---|
| Local (`wrangler pages dev`) | Archivo `.dev.vars` (ignorado por git) o bandera `--binding BFP_API_TOKEN=...` usada por el script de pruebas |
| CI | **No se define**: los jobs `d1-tests`/`e2e` usan acceso abierto contra D1 local |
| Cloudflare Pages | Variable de entorno del proyecto (Settings → Environment variables), nunca en `wrangler.toml` |

Reglas inquebrantables:

- `.env` / `.dev.vars` viven fuera del control de versiones (`.gitignore`).
- `.env.example` documenta **nombres** de variables, nunca valores.
- Prohibido hardcodear tokens, IDs de cuenta o de base de datos en el código, en
  `wrangler.toml`, en tests o en la documentación.

## 4. Validación de entrada (resumen)

Toda validación de dominio se hace en TypeScript, en el Worker, no en `CHECK`
de SQL (Arquitectura §4.2):

- **Proyectos:** `empresa` 1–200, `planta` ≤200, `descripcion_proceso` ≤300
  (default del DDL), `anio_base` entero 1900–2100, `periodo` 1–120,
  `unidad` ∈ {`m3/d`,`l/s`,`m3/h`,`gpm`} normalizando `m³/d`→`m3/d`,
  `frontera_sistema` ≤1000, `responsable` ≤200.
- **Bloques:** `cat_bloque` entero 1–6, `nombre_bloque` 2–120,
  `codigo` con formato `^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$` y prefijo
  coherente con la categoría; autogenerado si se omite; único por proyecto.
- **Corrientes:** `tipo` del catálogo, `caudal` finito ≥ 0, `unidad` del
  catálogo, `caudal_m3d` calculado en el Worker, `es_estimado` booleano que
  exige `metodo_estimacion`, coherencia origen/destino por tipo y bloques
  referenciados **del mismo proyecto**.
- Errores: `{"error":"<codigo>","mensaje":"<texto>"}` con status `400|401|404|405|500`.

## 5. Amenazas residuales aceptadas en P0

1. **Token único compartido**, sin usuarios ni revocación selectiva; rotarlo
   implica actualizar la variable de entorno y reiniciar el despliegue.
2. **Sin rate limiting** ni protección contra fuerza bruta del token (§4.4). Si
   el despliegue es público, el token debe tener suficiente entropía.
3. **Sin auditoría** de quién hizo qué cambio (no hay identidad de usuario).
4. **Sin CORS explícito**: la API asume el mismo origen; añadir otro cliente
   requeriría revisar esta decisión.
5. Si el despliegue es interno (intranet / Zero Trust), el token puede no
   configurarse y la superficie queda acotada por la red.

## 6. Verificación

El smoke test del contrato (API-P0 §4, paso 7) valida el comportamiento:

1. Servidor **sin** `BFP_API_TOKEN`: `GET /api/health` → `200`,
   `"auth":"abierto"`.
2. Servidor **con** `BFP_API_TOKEN`: petición sin Bearer → `401`
   `no_autorizado`; con `Authorization: Bearer <token>` → `200`.
