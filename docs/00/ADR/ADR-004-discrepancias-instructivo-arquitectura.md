# ADR-004 — Discrepancias entre el Instructivo SRHDS y la Arquitectura v2.1

- **Fecha:** 2026-12-11
- **Autor:** revisor-especificaciones · bfp_coding_team
- **Decisor:** supervisor (lead) y responsable — **estado: registro normativo RATIFICADO**
  (2026-12-11) y **resoluciones R-1…R-9 e interpretaciones A-01…A-14 ratificadas por el
  responsable el 2026-12-12 (vinculantes, no se reabren)**; implementación P1 en §10–§11;
  **adenda A-03 (O-01) ratificada en §12**
- **Ámbito:** fase P0 (rama `p0/scaffold`) y planificación P1–P4
- **Norma de precedencia:** DA-BFP-1 (Arquitectura §2) y TEAM.md §4 — *ante discrepancia de
  contenido o dibujo, manda el Instructivo SRHDS*.
- **No modifica código:** este ADR es un documento de dictamen; solo registra hallazgos y
  resoluciones propuestas.

---

## 0. Fuentes y método

| Fuente | Versión / ubicación |
|---|---|
| Instructivo para la Elaboración del Diagrama de Bloques de Agua (SRHDS/SDFI, diciembre 2026) | `docs/00/Instructivo-BFD-SRHDS.pdf` (13 páginas), texto extraído en `bfp_coding_team/Instructivo-BFD-SRHDS.txt` (páginas citadas según los marcadores `===== PAGINA n =====` del PDF) |
| Arquitectura BFP OHI | `docs/00/Arquitectura_BFP_OHI.md` **v2.1** (2026-12-08) |
| Contrato de API P0 | `docs/00/API-P0.md` (vinculante para P0) |
| Gobierno del equipo | `bfp_coding_team/TEAM.md` v2.0 (§4 invariables: manda el Instructivo) |
| Plan de fases / pruebas | Arquitectura §10, §11.3 y §12 |

**Método**

1. Lectura íntegra del Instructivo (texto extraído, 409 líneas / 13 páginas) y de la
   Arquitectura v2.1 (469 líneas), cotejados por materia: modelo de datos mínimo (§2.2, §4.1),
   balance (§3.5, §8.1-6), convenciones de dibujo (§3.6, §4.2), verificación (§8.1), entrega
   documental (§3.7, §8.1-10) y codificación/categorías (§2.1, §3.3).
2. Verificación aritmética de los tres ejemplos del Instructivo (Tablas 3, 4 y 5, pp. 8–11):
   todos cierran al 100 % y los conteos de bloques y porcentajes citados son correctos (§6).
3. Clasificación de hallazgos: **discrepancia material** (el Instructivo exige algo distinto o
   más de lo que la Arquitectura contempla), **ambigüedad** (ambos documentos son compatibles
   pero la implementación debe elegir y documentar) e **inconsistencia interna** (contradicción
   dentro de un documento o entre documentos del propio equipo).
4. Para cada discrepancia se indica la resolución conforme a DA-BFP-1, la fase afectada y la
   severidad (Alta / Media / Baja).

**Limitación declarada:** las Figuras 1–4 del Instructivo son imágenes dentro del PDF; este
ADR se basa en el texto (incluidas las tablas y la descripción de §4.1) y **no sustituye el
cotejo visual** de las figuras contra los PNG generados, que corresponde a P2 (fixtures E2E).

---

## 1. Resultado ejecutivo

1. **En P0 no hay discrepancia material entre el Instructivo y la Arquitectura v2.1.** P0
   (Arquitectura §10) entrega repo/ruleset, scaffold PWA, migración D1 que replica §4.2,
   Pages Functions con bindings, CI y smoke. El Instructivo regula *contenido y dibujo*
   (bloques, corrientes, categorías, balance, convenciones, verificación y entrega), que P0 no
   implementa. Lo poco que el Instructivo sí toca en P0 —la unidad canónica m³/d y la
   conversión 1 L/s = 86.4, las entidades del modelo y el rotulado de marca— está alineado
   (§2). **No hay, por tanto, fundamento normativo para un VETO de P0 por este ADR.**
2. Se identifican **7 discrepancias materiales** que afectan **P1–P4** (D-01…D-07); ninguna
   exige cambiar la migración ni el contrato de API de P0, que replican fielmente §4.2 y
   §4.3. Las más costosas de corregir tarde son D-01 (PDF/editable obligatorio) y D-05
   (campo de trazabilidad del dato).
3. Se identifican **14 ambigüedades** de implementación (A-01…A-14) y **1 inconsistencia
   interna del propio Instructivo** (I-01: nombres de 2–5 palabras vs. «PTAR»), que deben
   resolverse en P1/P2 para no producir diagramas no conformes o tests que rechacen los
   propios ejemplos del Instructivo.
4. Los **tres ejemplos del Instructivo son íntegros aritméticamente** y sirven como fixtures
   de P1/P2/P3 sin corrección de cifras (§6); sí requieren las interpretaciones A-01 (venteos
   y vapor), A-02 (bloques EVA) e I-01 (nombre «PTAR»).
5. **Recomendación:** ratificar las resoluciones R-1…R-9 (§7) antes de iniciar P1. El dictamen
   P0 puede cerrarse con los criterios actuales; ADR-004 no bloquea P0.

---

## 2. Conformidad de lo que P0 sí toca

| Materia | Instructivo | Arquitectura / contrato P0 | Resultado |
|---|---|---|---|
| Unidad única del diagrama m³/d y factor 1 L/s = 86.4 | §2.2 p. 4; §3.4 p. 6; §4.2 p. 7 | DA-BFP-6; §3 Paso 1 y 3; API-P0 §3 (factores 1 / 86.4 / 24 / 5.45099296896) | **Conforme.** El smoke de P0 usa 10 L/s → 864 m³/d (API-P0 §4-4), consistente con §4.2 |
| Entidades y campos mínimos (proyecto, bloques, corrientes) | §2.2 p. 4 (flujo de entrada, nombre/descripción, flujo de salida, categoría/unidad/periodo); §3.3 p. 5; §4.1 p. 7 | §4.2 DDL (3 tablas), §4.3 API, API-P0 §2–§3; migración `migrations/0001_init.sql` | **Conforme en P0.** Los campos del modelo cubren los datos mínimos; las carencias detectadas (D-05 fuente del dato, D-04 obligatoriedad de responsable) son extensiones P1, no errores de la réplica §4.2 |
| Códigos por categoría (CAP/ALM/PRE/PRO/TRA/EVA + 2 dígitos) | §2.1 p. 4; §3.3 p. 5; §8.1-2/3 p. 12 | RB-BFP-2; §4.2 DDL; API-P0 §3 (`^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$`) | **Conforme.** La no reutilización de códigos se difiere a P1 en API-P0 (A-14) |
| Nombre de la app, PWA y marca | No regulado por el Instructivo | DA-BFP-9; §10 (párrafo «Marca») y §11.1-2 del prompt P0 | **No aplica discrepancia.** Es decisión del usuario; P0 debe verificarlo contra la Arquitectura, no contra el Instructivo |
| Scaffold, D1, API, CI, seguridad ligera | No regulado por el Instructivo | §4.3, §4.4, §10, §12; API-P0 | **No aplica discrepancia.** P0 se dictamina contra Arquitectura/API-P0/plan de pruebas |
| Aspectos de dibujo y verificación (columnas, flechas, balance, checklist) | §3.6, §4.2, §8.1 | §6, RB-BFP-6…15, `/verificar` | **No implementados en P0.** Son materia de P1–P3; sus hallazgos están en §3–§5 |

---

## 3. Discrepancias materiales (P1–P4)

Cada ficha cita la evidencia del Instructivo y de la Arquitectura. La resolución propuesta
aplica DA-BFP-1 y requiere ratificación del supervisor (R-1…R-9, §7).

### D-01 — La entrega en PDF y en formato editable está diferida al roadmap (Severidad: **Alta**)

- **Instructivo:** §3.7 (p. 6): «La entrega incluye el diagrama **en PDF** —para lectura y
  archivo— y **en su formato editable** —para actualizarlo—, la tabla de entradas y salidas
  por bloque y el control documental con versión, fecha y responsable». §8.1 punto 10 (p. 12):
  «Hay versión, fecha y responsable; **se entrega en PDF y en formato editable**, y se lee al
  imprimirse en tamaño carta».
- **Arquitectura:** §1.4 inciso 6: «Exportación del BFD completo como **PNG** (y, en el
  roadmap, PDF para lectura/archivo y JSON como formato editable, conforme a la entrega del
  Instructivo §3.7)». §7: «El Instructivo §3.7 pide entregar también PDF y formato editable:
  ambos van al roadmap (§9)». §9.1 lista PDF y SVG como post-v1.0; §10 coloca el «dump/export
  JSON» en P4 y en P3 sólo el PNG. Además, el JSON **no es hoy un archivo entregable**: sólo
  existe la tabla/BD, sin export.
- **Conflicto:** el Instructivo hace **obligatoria** la entrega PDF + formato editable; la
  Arquitectura la difiere. Un BFD generado y exportado únicamente en PNG no cumple §3.7 ni el
  punto 10 del checklist. La afirmación de §7 («el JSON ya sirve como formato editable desde
  v1.0») es contradictoria: la exportación JSON está en P4.
- **Resolución (DA-BFP-1):** PDF y formato editable son requisitos de v1.0, no roadmap.
  Mínimo razonable: en **P3** añadir exportación PDF a partir del mismo SVG (impresión a carta
  o generador con licencia permisiva) y exportación JSON descargable del proyecto; **P4**
  cierra formato/paleta. Actualizar §9, §11.3 y el plan de pruebas en consecuencia.
  *Alternativa admitida sólo si el lead la ratifica explícitamente:* declarar desviación en el
  reporte de cierre como deuda normativa; nunca dejarlo silencioso.
- **Impacto:** P0, P1 y P2: ninguno. P3/P4: alcance adicional de exportación.

### D-02 — La tabla de entradas y salidas por bloque no forma parte de la entrega (Severidad: **Media**)

- **Instructivo:** §3.7 (p. 6): «…**la tabla de entradas y salidas por bloque** y el control
  documental…»; §8.1-10 (p. 12) remite a la entrega completa.
- **Arquitectura:** el modelo y la UI capturan las tablas (§3 Pasos 2–3, §8 rutas), y
  §6.1.6 define el panel de balance por bloque con su ecuación, pero **el alcance de
  exportación** (§1.4, §7) sólo contempla el PNG del diagrama; no hay export ni impresión de
  la tabla por bloque.
- **Conflicto:** falta un artefacto exigido por la entrega del Instructivo.
- **Resolución (DA-BFP-1):** incluir en P3/P4 una vista imprimible/exportable de la tabla de
  entradas y salidas por bloque (puede derivarse de `/diagrama` + `/verificar`; PDF/CSV/JSON
  según R-2). Es trabajo pequeño si se planifica.
- **Impacto:** P0/P1/P2: ninguno. P3/P4.

### D-03 — «Todo el diagrama en m³/d» vs. catálogo de unidades del proyecto (Severidad: **Media**)

- **Instructivo:** §4.2 (p. 7): «**Una sola unidad.** Todo el diagrama en m³/d; si la planta
  mide en litros por segundo, convierta antes de dibujar: 1 L/s equivale a 86.4 m³/d».
  §2.2 (p. 4): «una sola unidad para todo el diagrama y el periodo de los caudales declarado
  en la leyenda». §8.2 (p. 13): mezclar unidades «no se puede auditar».
- **Arquitectura:** §3 Paso 1: `unidad` del proyecto es una lista con `m³/d, l/s, m³/h, gpm`,
  «default m³/d … todo se convierte a m³/d para el dibujo». §6.1.7 dice que el pie es
  «Caudales en m³/d». API-P0 §3 expone `ProyectoInput.unidad` con el mismo catálogo.
- **Conflicto potencial:** si `unidad` se interpreta como la unidad **del documento**, el
  encabezado/leyenda podría rotularse en l/s y violar §4.2, aunque los caudales se dibujen
  convertidos. El Instructivo admite captura en otra unidad sólo si se convierte antes de
  dibujar.
- **Resolución (DA-BFP-1):** `bfp_proyectos.unidad` = **unidad por defecto de captura**, nunca
  la unidad del diagrama. El BFD, su encabezado, su leyenda y su pie se rotulan **siempre en
  m³/d** (la unidad de captura puede mostrarse como anotación secundaria: «capturado en L/s»).
  El dibujo y el balance usan exclusivamente `caudal_m3d`. Reflejarlo en la documentación de
  API-P0 §3 y en la UI de P1/P2; cubrirlo con tests de `bfpUnits`.
- **Impacto:** P0: ninguno (el smoke captura en m³/d y la etiqueta `unidad` no se dibuja).
  P1: validación/UI; P2: encabezado.

### D-04 — El responsable es opcional en el modelo, pero obligatorio en la entrega (Severidad: **Media**)

- **Instructivo:** §3.7 (p. 6): «control documental con versión, fecha **y responsable**»;
  §8.1-10 (p. 12): «**Hay versión, fecha y responsable**; se entrega en PDF y en formato
  editable…».
- **Arquitectura:** §3 Paso 1 lista `responsable` como texto, **sin obligatoriedad**; §4.2 DDL
  `responsable TEXT` (nullable); API-P0 §3 `responsable` opcional; RB-BFP-13 exige que el BFD
  lleve responsable, pero no liga esa exigencia a una validación concreta.
- **Conflicto:** un documento sin responsable no cumple el control documental exigido, y el
  modelo lo permite sin aviso.
- **Resolución (DA-BFP-1):** mantener la columna nullable (permite borradores), pero P1 debe
  validar y la UI marcarlo como requisito para que el BFD cuente como **completo/exportable**
  (extensión de RB-BFP-15 en P3: sin `responsable` no se exporta). No requiere cambio de la
  migración P0.
- **Impacto:** P0: ninguno. P1 validación; P3 candado de exportación.

### D-05 — Falta el campo de trazabilidad del dato medido (Severidad: **Media-Alta**)

- **Instructivo:** §8.1 punto 8 (p. 12): «Cada caudal puede rastrearse a **un medidor, un
  recibo o una estimación con método declarado**». §2.1 (p. 4) cat. 1: «Caudal de entrada por
  fuente y **punto donde se mide**». §3.4 (p. 6): «anote **la fuente de cada cifra** en la hoja
  de respaldo del diagrama». §8.1-9: correspondencia de códigos y caudales con inventario y
  balance.
- **Arquitectura:** sólo se modela la rama «estimación»: `es_estimado` + `metodo_estimacion`
  (§3 Paso 3 campos 8–9; §4.2 DDL; API-P0 §3). **No hay campo para la fuente de un caudal
  medido** (identificador de medidor, recibo, bitácora) ni para el punto de medición.
- **Conflicto:** el checklist punto 8 y el rastreo del expediente no se pueden cumplir con el
  modelo actual; la mitad «medido» de la frase del Instructivo queda sin soporte.
- **Resolución (DA-BFP-1):** añadir en P1, mediante **migración aditiva 0002**, una columna
  `fuente_dato TEXT` en `bfp_corrientes` (referencia libre: «Medidor M-12», «Recibo CFE
  2026-03», «Bitácora bombeo P-3») y, si se ratifica, `punto_medicion TEXT` opcional. Regla de
  validación propuesta: `fuente_dato` obligatorio salvo que el caudal sea `es_estimado=1`, en
  cuyo caso manda `metodo_estimacion`; o bien `fuente_dato` obligatorio siempre con valor
  declarativo «medición directa» cuando no haya referencia. Alternativa mínima sin cambio de
  esquema: reutilizar `metodo_estimacion` como «fuente/método del dato» para todos los
  caudales, renombrándolo en la UI —más barato, pero degrada el significado del campo—.
  Decisión del lead (R-5).
- **Impacto:** P0: ninguno (la migración de P0 replica §4.2). P1: migración + validación +
  tests; P3: checklist punto 8.

### D-06 — El checklist §8.1 se promete «automático con semáforo», pero 5 de sus 10 puntos no son decidibles con los datos (Severidad: **Media**)

- **Instructivo:** §8.1 (p. 12) Tabla 6, 10 puntos con criterio de aceptación.
- **Arquitectura:** §3 Paso 6: «**Checklist de verificación** (los 10 puntos del Instructivo
  §8.1) ejecutado automáticamente, con semáforo por punto»; §4.3: `POST /api/proyectos/:id/
  verificar` «devuelve semáforo por bloque y por punto del checklist»; RB-BFP-15 usa el
  checklist para habilitar DIBUJAR/exportar.
- **Análisis de verificabilidad con el modelo actual:**

  | Punto §8.1 | ¿Automatizable? | Observación |
  |---|---|---|
  | 1 Frontera | Parcial | Se puede exigir `frontera_sistema` no vacío y rotulado de corrientes externas (D-07); la *completitud* de la frontera es declarativa |
  | 2 Categorías | Sí | `cat_bloque` 1–6, una sola por bloque |
  | 3 Código y nombre | Sí | regex de código + longitud y (con I-01) conteo de palabras como aviso |
  | 4 Entradas y salidas | Parcial | Se verifica ≥1 entrada y ≥1 salida por bloque; «todas las salidas están dibujadas» es declarativo |
  | 5 Unidad y periodo | Sí | Unidad del documento m³/d (D-03) + `anio_base` + `periodo` no vacíos |
  | 6 Cierre por bloque | Sí | Balance RB-BFP-6 con tolerancia 5 % (A-04) |
  | 7 Pérdidas y consumos | Parcial | Sólo heurística por categoría; la declaración de evaporación/arrastre/producto/lodos no es deducible |
  | 8 Trazabilidad del dato | Parcial | Requiere D-05; sin campo, no decidible |
  | 9 Correspondencia documental | No | Depende del inventario de infraestructura y del balance hídrico, externos a la app (integración prevista recién en el roadmap §9.3) |
  | 10 Control documental | Parcial | Versión/fecha/responsable verificables (D-04); PDF/formato editable dependen de D-01 |

- **Conflicto:** la Arquitectura promete un semáforo automático para los 10 puntos; el
  Instructivo exige el criterio de aceptación, no que la app lo compute. Prometer automatismo
  inexistente sería una inexactitud documental y un riesgo de falsa conformidad.
- **Resolución (DA-BFP-1):** `/verificar` debe devolver por punto un estado
  `pasa | falla | manual | no_aplica` con detalle, y `ChecklistPanel` mostrar los puntos
  manuales como «requieren revisión declarada» (checkbox del usuario con registro de fecha y
  responsable), nunca como verdes automáticos. El bloqueo de exportación (RB-BFP-15) se aplica
  sobre `falla`; los `manual` exigen confirmación explícita. Actualizar §3 Paso 6, §4.3 y
  RB-BFP-15 con esta semántica (ADR de P3 o enmienda de la arquitectura).
- **Impacto:** P0: ninguno. P3: contrato de `/verificar`, UI y tests.

### D-07 — Las corrientes externas pueden guardarse sin rótulo de origen/destino (Severidad: **Media**)

- **Instructivo:** §3.1 (p. 5): «toda corriente que la cruce se dibuja como una flecha externa
  **rotulada con su origen o destino**». §4.1 (p. 7): «La flecha de entrada, con el caudal y su
  procedencia. Las flechas de salida, cada una con su caudal y su destino». §8.1-1 (p. 12):
  «Todas las corrientes externas están identificadas y rotuladas».
- **Arquitectura / API-P0:** `origen_texto` y `destino_texto` son opcionales; el contrato P0
  dice explícitamente «`origen_texto` **recomendado** no vacío» y no exige `destino_texto` para
  salidas/pérdidas/retiros.
- **Conflicto:** un BFD puede guardarse y, en P2/P3, dibujarse con flechas externas sin rótulo,
  incumpliendo el punto 1 del checklist.
- **Resolución (DA-BFP-1):** en P1 la validación (Worker) debe exigir: `origen_texto` no vacío
  para `entrada_externa`; `destino_texto` no vacío para `salida_sistema`, `perdida_evap` y
  `retiro_lodos`. La etiqueta de `recirculacion` («recirculación/reuso») se deriva del tipo y
  se dibuja siempre. P0 puede mantener el contrato actual (el smoke no depende de esto).
- **Impacto:** P0: ninguno. P1: validación + tests; P3: checklist punto 1.

---

## 4. Ambigüedades a vigilar (compatibles con DA-BFP-1, requieren decisión documentada)

| ID | Materia | Evidencia | Resolución propuesta | Fase |
|---|---|---|---|---|
| A-01 | **Venteos y vapor** del ciclo agua-vapor: el Instructivo los trata como pérdida atmosférica (Ej. 3, Tabla 5 p. 11: «Venteos y vapor 84»), pero el catálogo de `tipo` sólo tiene `perdida_evap` («evaporación y arrastre») | Inst. §4.2 p. 7 (pérdidas hacia la atmósfera hacia arriba); §7 p. 11; Arq. §4.2 DDL catálogo | Interpretar `perdida_evap` como **toda salida atmosférica** (evaporación, arrastre, venteos, vapor) y usar `destino_texto` para precisar («Atmósfera — venteos y vapor»); dibujar hacia arriba. No cambiar el CHECK; no añadir tipos en v1.0 | P1 validación / P2 dibujo |
| A-02 | **Bloques EVA como terminales**: los ejemplos tienen EVA-01 (descarga) y EVA-02 (lodos) como bloques con entrada y **una salida externa**; EVA-02 recibe de TRA y, en el Ej. 3, también de PRE-01 | Inst. §2.1 p. 4 (cat. 6 = salidas del sistema); §5–§7 Tablas 3–5; Arq. RB-BFP-11, §6.1.3 | `salida_sistema` sólo puede originarse en `cat_bloque=6` (así se hace cumplir RB-BFP-11); el retiro de lodos de EVA-02 se modela `retiro_lodos` (flecha hacia abajo, `destino_texto` = «Retiro a confinamiento autorizado»); EVA puede recibir corrientes internas de cualquier categoría. Validarlo en P1 | P1 validación / P2 dibujo |
| A-02b | **Excepción «agua incorporada al producto»**: el Instructivo (Ej. 1, Tabla 3, p. 8) hace salir 96 m³/d de **PRO-01 (cat. 4)** como salida del sistema; la regla general A-02 («salida_sistema sólo desde EVA»), aplicada literalmente, **rechazaría un ejemplo normativo** | Inst. §5 p. 8 Tabla 3 («Agua incorporada al producto 96»; cierre 300 = 96 + 24 + 180); §4.1 p. 7 (todas las salidas se dibujan); glosario p. 13; Arq. RB-BFP-11; ADR-007 D5 | `salida_sistema` desde categoría ≠ 6 se acepta **sólo** si `destino_texto` declara producto/agua incorporada (`/producto\|incorporad[oa]s?/i`); en cualquier otro caso → 400. Cuenta como salida del bloque y del sistema, **nunca** como pérdida atmosférica. Ratificada 2026-12-12; contrato en API-P1 §4.4 | P1 validación / P2 dibujo |
| A-03 | **«El último bloque es siempre una evacuación»** en grafos ramificados: ¿qué es «último» si hay varias ramas? | Inst. §8.2 p. 13; Arq. RB-BFP-11 | Interpretación: **todo camino que continúe por bloques termina en categoría 6**; las flechas terminales externas (pérdida, producto) no cuentan como bloque final. Implementarlo en la verificación de P1/P3 | P1/P3 |
| A-04 | **Denominador del 5 %** del balance | Inst. §3.5 p. 6, §8.1-6 p. 12; Arq. RB-BFP-6 | Δ% = valor absoluto de (Σentradas − Σsalidas) / Σentradas × 100; si Σentradas = 0, el bloque falla (RB-BFP-5); justificación obligatoria cuando 0 < Δ < 5 %; Δ ≥ 5 % rojo. Documentar en `bfpGraph` y en sus tests | P1 |
| A-05 | **Factores de conversión no normados**: el Instructivo sólo fija 1 L/s = 86.4 m³/d; el catálogo añade m³/h y gpm | Inst. §4.2 p. 7; Arq. DA-BFP-6; API-P0 §3 | Adoptar **galón estadounidense** (3.785411784 L ⇒ 5.45099296896 m³/d) y m³/h = 24; `caudal_m3d = round(caudal × factor, 6)`; rotular «galón EE. UU.» en la UI. Tests en P1 | P1 |
| A-06 | **Volumen del periodo → caudal diario**: §3.4 da como conversión «más frecuente» 60,000 m³/año ÷ 300 días = 200 m³/d, pero el catálogo no incluye m³/año ni m³/mes y `periodo` es texto libre | Inst. §3.4 p. 6; Arq. §3 Paso 1; API-P0 §3 | v1.0: el usuario convierte y declara `periodo` en la leyenda (no hay conversión de volumen). Evaluar en P1 captura opcional «volumen del periodo × días de operación»; si no se ratifica, declararlo como mejora futura | P1 (decisión lead) |
| A-07 | **Disposición del código y el nombre**: «el código va antes del nombre» (ej. «CAP-01 · Toma de la red municipal») vs. la Arquitectura, que dibuja el código arriba-izquierda y el nombre centrado | Inst. §2.2 p. 4, §4.1 p. 7; Arq. §6.1.5 | Cualquier disposición **dentro** del cuadro es admisible; P2 puede usar «CAP-01 · Nombre» en una línea para máxima fidelidad. El checklist sólo exige código + nombre dentro del cuadro | P2 |
| A-08 | **«Borde izquierdo»**: ¿borde del bloque o del lienzo?; ¿las entradas externas deben ir sólo a Captación? | Inst. §3.6 p. 6, §4.2 p. 7; Arq. §6.1.3 («borde izquierdo del bloque destino, a cualquier columna») | Se interpreta borde izquierdo del bloque, ruteado desde el margen izquierdo. En P1, avisar (no bloquear) si una `entrada_externa` no apunta a categoría 1, porque §2.1 agrupa las fuentes en Captación | P1/P2 |
| A-09 | **Leyenda vs. encabezado/pie**: el Instructivo pide categoría/unidad/periodo «en la leyenda» y el rotulado en el encabezado; la Arquitectura usa encabezado + pie | Inst. §2.2 p. 4, §4.2 p. 7; Arq. §6.1.7 | Encabezado + pie + encabezados de columna (categorías) cubren funcionalmente la leyenda si incluyen título, planta, año base, unidad, versión, fecha y periodo. Verificarlo en P2 | P2 |
| A-10 | **Fecha del documento**: `version` + `created_at/updated_at` en el modelo; el Instructivo exige fecha en el documento | Inst. §4.2 p. 7, §3.7 p. 6; Arq. §4.2 DDL | La fecha impresa es la de **emisión/exportación** (no `created_at`); la versión es la del proyecto. Decidir en P2/P3 y probarlo | P2/P3 |
| A-11 | **Datos de categorías no modelados**: punto de medición (cat. 1), volumen útil/variación de nivel/autonomía (cat. 2), permiso de descarga (cat. 6) | Inst. §2.1 p. 4; §2.2 p. 4 (sólo 4 datos mínimos); Arq. §3 Paso 2–3 | Fuera del alcance v1.0 (el Instructivo §1 declara el requisito austero). Si se capturan, que sea texto libre (`descripcion_bloque`, `origen_texto`, `destino_texto`); recomendar que `destino_texto` de los EVA incluya el permiso cuando aplique | P1 (longitudes) / P4 (documentación) |
| A-12 | **`estado_fisico` S/L/V**: el Instructivo no rotula estado físico ni calidad; la Arquitectura lo conserva opcional y no dibujado (nota §2) | Inst. §4.1 p. 7, §2.3 p. 5; Arq. §2 (nota), §3 Paso 2–3, §4.2 DDL | Se mantiene opcional, **nunca se dibuja, no entra al checklist**; la UI de P1 no debe mostrarlo en el BFD y los tests no deben exigirlo | P1/P2 |
| A-13 | **`caudal >= 0` en el DDL vs. RB-BFP-5 «caudal > 0»** (inconsistencia interna de la Arquitectura; el Instructivo exige cifras) | Inst. §4.2 p. 7 («Sin cifras no hay bloque»); Arq. §4.2 DDL, RB-BFP-5; API-P0 §3 admite ≥ 0 | Validación del Worker: rechazar `caudal = 0` para corrientes en P1 (el CHECK del DDL queda como cota estructural); tests que lo cubran | P1 |
| A-14 | **No reutilización de códigos eliminados**: el Instructivo exige códigos estables para conciliar y rastrear; la Arquitectura lo manda (RB-BFP-2) pero **P0 no tiene contador persistente** y API-P0 lo difiere a P1 | Inst. §3.3 p. 5, §8.1-9 p. 12; Arq. RB-BFP-2; API-P0 §3 | P1: migración aditiva con tabla de contadores por proyecto/prefijo (o registro histórico de códigos usados) y tests de que tras borrar PRO-02 el siguiente es PRO-03. Sin esto, el autogenerado «sobre códigos existentes» reutiliza códigos | P1 |

---

## 5. Inconsistencias internas del propio Instructivo

### I-01 — «Nombre de dos a cinco palabras» vs. el nombre «PTAR» (Severidad: **Media**, afecta validación y fixtures)

- **Evidencia:** §2.2 (p. 4) y §3.3 (p. 5) y §8.1-3 (p. 12) exigen nombre de **dos a cinco
  palabras**; sin embargo, las Tablas 3, 4 y 5 (pp. 8–11) usan «TRA-01 · **PTAR**», que es una
  sola palabra (sigla). El resto de los nombres de los tres ejemplos cumple 2–5 palabras.
- **Riesgo:** una validación estricta de 2–5 palabras rechazaría los **propios fixtures** del
  Instructivo (los tres ejemplos) que el plan de pruebas (§12, E2E-BFP-01..10) manda usar.
- **Resolución propuesta:** en P1 el conteo de palabras es **aviso**, no bloqueo (semáforo
  ámbar), contando siglas como palabra válida; el checklist punto 3 pasa con código correcto y
  nombre presente. Documentar la interpretación en `bfpGraph`/UI y en el plan de pruebas.
  No se modifica el Instructivo (es normativo); se registra la interpretación.

---

## 6. Verificación aritmética de los tres ejemplos (fixtures)

Verificación manual del revisor sobre las Tablas 3, 4 y 5 del Instructivo y sus totales:

| Ejemplo | Bloques declarados / en tabla | Balance global | Cierre por bloque | Porcentajes citados |
|---|---|---|---|---|
| 1 · Industria química (p. 8–9) | 10 / 10 ✓ | 800 m³/d = 342 descarga + 96 producto + 342 pérdidas (24 + 318) + 20 lodos ✓ | Todos los bloques cierran exacto (p. ej. PRE-01: 800 = 300+380+92+28; TRA-01: 362 = 342+20) ✓ | «342, el 43 %» → 42.75 % ✓ |
| 2 · Maquiladora (p. 9–10) | 11 / 11 ✓ | 640 = 402 descarga + 208 evaporación + 30 lodos ✓ | Todos cierran exacto (p. ej. TRA-01: 432 = 402+30) ✓ | «402, el 63 %» → 62.8 % ✓ |
| 3 · Central termoeléctrica (p. 10–11) | 10 / 10 ✓ | 9,850 = 8,610 evaporación/arrastre + 84 venteos/vapor + 780 descarga + 376 residuos ✓ | Todos cierran exacto (p. ej. PRE-01: 9,850 = 320+9,210+60+260) ✓ | «780, el 8 %» → 7.92 % ✓ |

**Conclusión:** las tablas del Instructivo son internamente consistentes y utilizables como
fixtures de P1/P2/P3 sin corregir cifras. Para implementarlos hay que resolver A-01 (venteos y
vapor), A-02 (EVA-02 y PRE-01→EVA-02) e I-01 («PTAR»). El cotejo visual de las Figuras 2–4
queda para P2.

---

## 7. Resoluciones solicitadas al supervisor (ratificación)

| Resolución | Contenido | Discrepancia / ambigüedad | Necesaria antes de |
|---|---|---|---|
| R-1 | `unidad` del proyecto = unidad de captura; el documento siempre m³/d | D-03 | P1 (API/UI) |
| R-2 | PDF + JSON exportables son requisito de v1.0 (P3/P4), no roadmap | D-01 | Planificación P3 |
| R-3 | Export/imprimir la tabla de entradas y salidas por bloque | D-02 | P3/P4 |
| R-4 | `responsable` obligatorio para que el BFD sea exportable | D-04 | P1 validación / P3 candado |
| R-5 | Añadir `fuente_dato` (y opcional `punto_medicion`) en migración 0002 | D-05 | P1 (migración) |
| R-6 | `/verificar` con estados `pasa/falla/manual/no_aplica`; puntos manuales declarados por el usuario | D-06 | P3 |
| R-7 | Rótulo obligatorio de corrientes externas en la validación | D-07 | P1 |
| R-8 | Conteo de palabras 2–5 como aviso, no bloqueo (siglas válidas) | I-01 | P1 |
| R-9 | Contador persistente de códigos en P1 (no reutilización) | A-14 | P1 (migración) |

**Ratificación (2026-12-11):** el supervisor ratificó este ADR como **registro normativo**:
las discrepancias D-01…D-07 y las ambigüedades A-01…A-14 quedan registradas como deuda de
P1–P4 y **ninguna es bloqueante de P0**. Las resoluciones R-1…R-9 **no se consideran
ratificadas todavía**: son propuestas que el lead decidirá al inicio de P1. Para cada R no
ratificada debe quedar registrada la decisión alternativa y su consecuencia normativa (p. ej.,
aceptar la desviación de §3.7 en el reporte de cierre). Este ADR se actualizará con el estado
final de cada R antes de implementar la materia correspondiente.

**Actualización 2026-12-12:** el responsable ratificó R-1…R-9 y A-01…A-14 (vinculantes, no
se reabren). La implementación P1 de cada una se registra en §10 y la excepción normativa
«agua incorporada al producto» (A-02b) en §11. Las resoluciones diferidas a P3/P4 siguen
siendo obligaciones normativas, no deuda opcional.

---

## 8. Impacto en el dictamen P0

- **No hay fundamento para VETO de P0 por fidelidad normativa.** Los criterios de P0
  (Arquitectura §10, §11.1, API-P0 y plan §12) son verificables contra la Arquitectura y el
  contrato, no contra materias del Instructivo que P0 no implementa. El dictamen P0
  (`docs/00/P0-dictamen.md`) se centra en scaffold/PWA/marca, D1/migración §4.2, API/seguridad/
  `bfpUnits`, tests/CI, ausencia de secretos y aislamiento de HIDRIA/Supabase.
- **D-01…D-07 y A-01…A-14 no exigen cambios en P0:** la migración `0001_init.sql` replica
  §4.2 y el contrato API-P0 es vinculante para la fase. Las extensiones (D-04, D-05, D-07,
  A-14) son aditivas y pertenecen a P1.
- **Riesgo si no se ratifica antes de P1:** P1 podría implementar validaciones que rechacen
  los fixtures del propio Instructivo (I-01), un encabezado en unidades no conformes (D-03), o
  un checklist aparentemente automático que oculte la falta de trazabilidad (D-05/D-06). Es
  más barato decidirlo ahora que corregirlo en P3.

---

## 9. Limitaciones y evidencia

- El análisis se basa en el texto extraído del PDF (13 páginas) y en la Arquitectura v2.1. Las
  Figuras 1–4 **no se inspeccionaron visualmente**; su cotejo contra los PNG generados es
  materia de P2.
- La verificación aritmética de §6 se hizo manualmente sobre las tablas del Instructivo.
- Al redactar este ADR el árbol de P0 estaba en construcción (existían `wrangler.toml`,
  `migrations/0001_init.sql`, `.github/workflows/ci.yml` y ADR-001; el scaffold, Functions y
  tests aún no estaban completos). Este ADR no depende del código; el dictamen P0 sí. El
  dictamen se emitió el 2026-12-11 sobre el commit `6176d48` en `docs/00/P0-dictamen.md`
  (v1.0 con VETO por H-01, un hallazgo de configuración del repositorio —el ruleset protegía
  la rama por defecto `bootstrap` y no `main`— **ajeno a la fidelidad normativa**; v1.1 con
  **SIN VETO** tras la corrección de H-01 verificada por API). ADR-004 no es fundamento de
  ningún VETO de P0.
- No se modificó ningún archivo de código ni de configuración; el único producto de este
  trabajo son este ADR y el dictamen `docs/00/P0-dictamen.md`.

---

## 10. Ratificación del responsable (2026-12-12) e implementación en P1

El **2026-12-12** el responsable **ratificó R-1…R-9 y A-01…A-14** como decisiones
vinculantes (no se reabren) y ordenó además: (i) mantener el `database_id` literal en
`wrangler.toml` (enmienda ADR-001; no revertir a `.env`; `account_id` sigue fuera del repo) y
(ii) corregir H-03, H-04 y H-06 en P1. Esta sección registra la implementación de cada
decisión con su contrato/ADR de referencia; la comprobación de que el código la cumple es
materia del dictamen P1.

### 10.1 Resoluciones R-1…R-9

| R | Decisión ratificada | Implementación P1 (referencia) | Estado en P1 |
|---|---|---|---|
| R-1 | `unidad` = unidad de **captura**; el documento/BD siempre m³/d | API-P1 §2 (`unidad` no se usa para dibujar); ADR-008 G3 (`ProjectForm` con nota); rotulado del BFD en m³/d es P2 | implementada en contrato y UI de captura; rotulado P2 |
| R-2 | PDF + JSON exportables son requisito de v1.0 (P3/P4), no roadmap | API-P1 §6 los excluye de P1; ADR-007 D7; Arquitectura §7/§9/§10 | **diferida a P3/P4 (obligatoria)** |
| R-3 | Export/imprimir la tabla de entradas y salidas por bloque | ADR-008 G2 define sólo el panel «Validación del BFD» de P1 (subconjunto); el export es P3/P4 | **diferida a P3/P4 (obligatoria)** |
| R-4 | `responsable` obligatorio para que el BFD sea exportable | API-P1 §2 y §5.2: `exportable = valido && responsable`; ADR-007 D7; el candado definitivo es P3 | implementada en P1 como bandera `exportable` |
| R-5 | Añadir `fuente_dato` (y `punto_medicion` opcional) en migración 0002 | Migración 0002 (ADR-007 D1); API-P1 §4.2: obligatorio si `es_estimado=false`; `punto_medicion` diferido (ratificado como opcional) | implementada en P1 |
| R-6 | `/verificar` con estados `pasa/falla/manual/no_aplica` y puntos manuales declarados | P1 implementa el subconjunto de balance/reglas (ADR-007 D7, ADR-008 G2); checklist completo con estados manuales es P3 | implementación parcial P1; completa P3 |
| R-7 | Rótulo obligatorio de corrientes externas | API-P1 §4.3: `origen_texto` en entradas externas; `destino_texto` en salidas/pérdidas/retiros | implementada en P1 |
| R-8 | Conteo de palabras 2–5 como **aviso**, no bloqueo (siglas válidas) | API-P1 §3.2; ADR-007 D3: `advertencias` con código `I-01`, nunca 400 | implementada en P1 |
| R-9 | Contador persistente de códigos (no reutilización) | API-P1 §3.3; ADR-007 D1/D2: `bfp_contadores_codigo` + `bfp_codigos_historicos`, batch transaccional, histórico permanente | implementada en P1 |

### 10.2 Interpretaciones A-01…A-14 (y A-02b)

| A | Decisión ratificada | Implementación P1 / fase |
|---|---|---|
| A-01 | `perdida_evap` = **toda** salida atmosférica (evaporación, arrastre, venteos, vapor); `destino_texto` precisa | API-P1 §4.3; ADR-007 D4. Fixture Ej. 3 modela «Venteos y vapor» como `perdida_evap` |
| A-02 | `salida_sistema` y `retiro_lodos` sólo desde categoría 6 (EVA); EVA puede recibir corrientes internas de cualquier categoría | API-P1 §4.3; ADR-007 D4 |
| A-02b | **Excepción «agua incorporada al producto»** (ver §11) | API-P1 §4.4; ADR-007 D5; ratificada 2026-12-12 |
| A-03 | Todo camino que continúe por bloques termina en EVA o en salida atmosférica | `bfpGraph` (ADR-007 D7, ADR-008 G1); verificación P1 |
| A-04 | Δ% = \|Σentradas − Σsalidas\| / Σentradas × 100; sin entradas ⇒ incumplido | API-P1 §5.2; ADR-007 D7; tests de `bfpGraph` P1 |
| A-05 | Factores 1 / 86.4 / 24 / 5.45099296896 (galón EE. UU.); redondeo a 6 decimales | API-P1 §4.2; `src/lib/bfpUnits.ts` (P0) sin cambios |
| A-06 | v1.0 no convierte volumen del periodo; el usuario convierte y declara `periodo` | ratificada; sin cambio de alcance P1 (mejora futura) |
| A-07 | Código y nombre **dentro** del cuadro; disposición exacta es P2 | P1 sólo valida nombre/código; dibujo P2 |
| A-08 | Entrada externa a categoría ≠ 1 ⇒ **advertencia**, no bloqueo | API-P1 §4.3; ADR-007 D3 |
| A-09 | Encabezado + pie + columnas equivalen funcionalmente a la leyenda | P2 (rotulado del BFD) |
| A-10 | Fecha impresa = emisión/exportación; versión = del proyecto | P2/P3 |
| A-11 | Datos de categorías no modelados (punto de medición, volumen útil, permiso) fuera del mínimo; si se capturan, texto libre | P1 valida longitudes; P4 documentación |
| A-12 | `estado_fisico` opcional, **nunca se dibuja** ni entra al balance/checklist | API-P1 §4.2; ADR-007 D4 |
| A-13 | `caudal > 0` en corrientes (el CHECK del DDL admite ≥0 como cota) | API-P1 §4.2; ADR-007 D4; tests P1 |
| A-14 | No reutilización de códigos eliminados | Implementada vía R-9 (misma maquinaria) |

### 10.3 Correcciones H-03/H-04/H-06 y enmienda `database_id`

| Orden del responsable | Implementación ordenada | Verificación |
|---|---|---|
| H-03: referencias v2.0 → v2.1 del documento rector | ADR-008 G5: corregir TEAM.md §2 y Arquitectura §11.1/§11.2 (sin tocar la sección histórica «Cambios v2.0»); reportes cerrados no se reescriben | dictamen P1: búsqueda de `v2.0` y revisión de citas |
| H-04: type-check de `functions/**` | ADR-008 G5: `tsconfig.functions.json` + `tsc -p tsconfig.functions.json` dentro de `npm run build` | dictamen P1: `npm run build`, existencia/cobertura del tsconfig, CI |
| H-06: SW precachea `/` (no `/index.html`) | ADR-008 G5: `public/sw.js` con `'/'` en `APP_SHELL` y fallback de navegación | dictamen P1: contenido de `public/sw.js` y e2e |
| Enmienda ADR-001: `database_id` literal permanece | ADR-007 D6 / ADR-008 G6: se corrige la documentación de ADR-001/ADR-002; no se revierte a `.env`; `account_id` fuera del repo | dictamen P1: `wrangler.toml`, ADR-001/002 |

---

## 11. Excepción normativa «agua incorporada al producto» (A-02b)

**Evidencia normativa.** Instructivo §5, Ejemplo 1 (p. 8), Tabla 3: `PRO-01 · Reactores de
síntesis` recibe 300 m³/d de PRE-01 y entrega **96 m³/d de agua incorporada al producto**,
24 m³/d evaporados y 180 m³/d a TRA-01; el propio Instructivo cierra `300 = 96 + 24 + 180`.
§4.1 (p. 7) exige que **todas** las flechas de salida se dibujen, y el glosario (p. 13)
define el agua incorporada al producto como «agua que forma parte del producto y sale del
sistema sin ser descarga ni pérdida».

**Conflicto.** La interpretación A-02, derivada de RB-BFP-11 («el último bloque del recorrido
es siempre una evacuación»), restringe `salida_sistema` a bloques de categoría 6 (EVA).
Aplicada literalmente, el caudal de 96 m³/d del Ejemplo 1 sería rechazado y un ejemplo
normativo del propio Instructivo quedaría inválido. DA-BFP-1 (manda el Instructivo) obliga a
resolver la contradicción a favor del Instructivo.

**Resolución ratificada (2026-12-12) — A-02b.** `salida_sistema` desde un bloque que **no**
es categoría 6 se acepta **sólo** si `destino_texto` declara producto/agua incorporada
(patrón `/producto|incorporad[oa]s?/i`); en cualquier otro caso la API responde
`400 datos_invalidos`. El agua incorporada al producto:

1. cuenta como **salida del bloque** (balance: 300 = 96 + 24 + 180) y como salida del
   sistema (balance global);
2. se clasifica como `salida_sistema`, **nunca** como `perdida_evap` (no es atmósfera) ni
   como `retiro_lodos` (no es residuo sólido);
3. se dibuja en P2 por el borde derecho con rótulo de producto y caudal (p. ej.
   «Producto — agua incorporada 96 m³/d»), sin alterar la categoría del bloque origen
   (PRO-01 sigue en la columna 4);
4. no autoriza salidas arbitrarias desde cualquier bloque: descargas y retiros siguen
   exigiendo EVA, y las pérdidas atmosféricas siguen siendo `perdida_evap`.

**Implementación.** `docs/00/API-P1.md` §4.4 (regla de aceptación/rechazo), ADR-007 D5
(decisión), validación del Worker en P1 y fixture del Ejemplo 1; P2 dibujo; tests unitarios
de aceptación/rechazo y E2E del fixture. El catálogo de tipos y la migración **no** cambian.

**Verificación.** El dictamen P1 comprobará: (i) el fixture del Ejemplo 1 modela la corriente
de 96 m³/d como `salida_sistema` desde PRO-01 con `destino_texto` de producto; (ii) `verificar`
cierra el bloque y el global; (iii) una `salida_sistema` desde categoría ≠ 6 sin producto es
rechazada con 400; (iv) los E2E usan el mismo fixture. Cualquier desviación se registrará como
hallazgo con severidad en `docs/00/P1-dictamen.md`.

---

## 12. Adenda ratificada A-03 (O-01) — rutas terminales y RB-BFP-11

- **Fecha:** 2026-12-12 · **Ratificación:** responsable (orden O-01 al arrancar P2)
- **Estado:** **vinculante**; precisa la interpretación A-03 sin reabrir ninguna R/A ratificada.

**Contexto.** El responsable ratificó A-03 el 2026-12-12 (v1.2 §4 y §10). Al integrar P1 se
detectó (dictamen P1, observación O-01) que la redacción literal —«todo camino que continúe por
bloques termina en categoría 6»— podía leerse de forma más estricta que el propio Instructivo y
que la implementación de `bfpGraph`. El supervisor ratificó la adenda de ADR-007 («Adendas de
implementación», punto 1) y el responsable ordenó su registro formal como O-01. Esta sección la
incorpora como **interpretación de registro**; no cambia el catálogo de tipos, las migraciones ni
ninguna R/A.

**Adenda (texto vinculante).**

1. Un **camino interno** (cadena de corrientes `salida_bloque`) puede terminar en un bloque
   **no-EVA** si ese bloque emite una **salida externa**: `perdida_evap` (atmósfera, A-01),
   producto/agua incorporada (`salida_sistema` por A-02b) o, cuando corresponda, un retiro que
   parta de EVA.
2. `RB-BFP-11` se marca **solo** ante: (a) un **dead-end interno sin ninguna salida declarada**,
   o (b) un **ciclo** que no alcance un terminal EVA/atmósfera/producto. **No se exige que todo
   camino termine en un bloque EVA.**
3. Se conservan las reglas de categoría ya ratificadas: `salida_sistema` y `retiro_lodos` sólo
   desde categoría 6, salvo la excepción A-02b (§11); `perdida_evap` puede partir de cualquier
   bloque (A-01). La **última etapa con descarga/retiro externo** sigue siendo una evacuación.

**Sin reapertura.** A-03 sigue ratificada; esta adenda es su lectura de registro para la
implementación y el checklist. Los tres fixtures del Instructivo cumplen ambas lecturas (todas
sus rutas internas alcanzan un terminal válido y/o emiten salidas externas), por lo que no se
modifica ningún dato normativo ni fixture.

**Implementación y verificación.** Ya implementada en `src/lib/bfpGraph.ts` (verificación de
rutas A-03: un nodo no-EVA es terminal válido si emite salida externa; ciclo/dead-end ⇒
`RB-BFP-11`), cubierta por los tests unitarios (p. ej. «circuito cerrado … error A-03») y
verificada en el dictamen P1 (O-01). P2 no debe alterar esta semántica; P3 la usará en el
checklist §8.1. Trazabilidad: ADR-007 adenda 1; ADR-009 L7 (O-01); dictamen P1 §7 O-01;
task-21 (P2-F).

**Relación con O-02.** O-02 («texto de ayuda de `BlocksTable` con \|Δ%\| < 5») es una corrección
de UI (ADR-009 L7) y no forma parte de este ADR; se verifica en el dictamen P2.

---

## 13. Control de cambios

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-11 | revisor-especificaciones | Borrador inicial para ratificación del lead (P0 en curso) |
| 1.0 | 2026-12-11 | revisor-especificaciones | Ratificado por el supervisor como registro normativo; R-1…R-9 pendientes de decisión en P1; añadida referencia al dictamen P0 emitido sobre `6176d48` |
| 1.1 | 2026-12-11 | revisor-especificaciones | Actualizada la referencia al dictamen P0 v1.1 (**SIN VETO** tras corrección verificada de H-01); contenido normativo sin cambios |
| 1.2 | 2026-12-12 | revisor-especificaciones | **Ratificación del responsable (2026-12-12)** de R-1…R-9 y A-01…A-14 (vinculantes) e implementación P1 de cada una (§10); nueva excepción normativa «agua incorporada al producto» A-02b (§11); órdenes H-03/H-04/H-06 y enmienda `database_id` (§10.3) |
| 1.3 | 2026-12-12 | revisor-especificaciones | **O-01:** registrada la adenda ratificada A-03 (§12): camino interno puede terminar en bloque no-EVA con salida externa; RB-BFP-11 sólo dead-end interno o ciclo. Sin reapertura de R/A ni cambios de datos |
