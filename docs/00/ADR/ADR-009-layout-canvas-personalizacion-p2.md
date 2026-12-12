# ADR-009 — Motor de dibujo, lienzo, personalización y verificación visual (P2)

- **Fecha:** 2026-12-12 · **Estado:** aceptado
- **Decisor:** supervisor (lead) · `bfp_coding_team`
- **Ámbito:** fase P2 — `bfpLayout.ts`, `DiagramCanvas`, pantallas `/personalizar/:id` y `/diagrama/:id`,
  migración 0003 `bfp_disenos`, API `/diseno`, verificación visual contra las Figuras 2–4 del Instructivo.
- **Norma de precedencia:** Instructivo SRHDS > Arquitectura v2.1 (DA-BFP-1). Ratificaciones del
  responsable 2026-12-12: A-02b («agua incorporada al producto») queda ratificada; O-01 (adenda A-03 en
  ADR-004 v1.3); O-02 (texto de ayuda «|Δ%| < 5»); migración 0002 y CRUD de P1 no se tocan salvo bug
  bloqueante.

## Contexto

P1 dejó el modelo de datos, la captura y la validación. P2 añade el **documento**: layout determinista por
seis columnas, rutas ortogonales, lienzo carta horizontal, SVG propio y personalización del diseño
(DA-BFP-4/10/11). El Instructivo fija el contenido y las convenciones de dibujo; las Figuras 2–4 muestran
el estilo de los ejemplos, pero no son plantillas pixel-perfect (son ilustraciones recortadas).

## Decisiones

### L1 — Lienzo y layout (`src/lib/bfpLayout.ts`, puro)

1. **Lienzo fijo 1056 × 816 px lógicos** (proporción carta horizontal 11 × 8.5 in, DA-BFP-11); margen 24.
   `bfpLayout` es puro (sin DOM/Node/Worker) y determinista: la misma entrada produce el mismo `LayoutBFD`.
2. **Encabezado** (RB-BFP-13): título (`descripcion_proceso`), empresa/planta, año base, unidad **m³/d**,
   versión, fecha de emisión, período y responsable. **Pie**: «Caudales en m³/d».
3. **Seis columnas iguales** 1 Captación · 2 Almacenamiento · 3 Pretratamiento · 4 Proceso · 5 Tratamiento ·
   6 Evacuación, con barra de encabezado (marca SnapFlowH2O, fondo azul océano) y etiqueta de categoría.
   Bloques asignados a su columna, apilados por código, **sin solapamientos**; el lienzo se autoajusta
   reduciendo tamaño de texto (mínimo 9 px lógicos, RB-BFP-19) y, si hace falta, altura de bloque — nunca
   recorta información.
4. **Rutas ortogonales** (segmentos horizontales/verticales) con canales en los espacios entre columnas y
   corredores superior/inferior para saltos de varias columnas:
   - `entrada_externa` por el borde izquierdo del lienzo → borde izquierdo del bloque destino;
   - `salida_bloque` borde derecho → borde izquierdo del destino;
   - `salida_sistema` borde derecho → borde derecho del lienzo (desde EVA; producto por A-02b);
   - `perdida_evap` borde superior → hacia arriba; `retiro_lodos` borde inferior → hacia abajo;
   - `recirculacion` **discontinua**, rotulada, sin contarse como entrada nueva (RB-BFP-9).
5. **Etiquetado automático**: código y nombre dentro de cada bloque; cada corriente con su caudal en m³/d
   y, por R-7, `origen_texto` (entradas externas) o `destino_texto` (salidas del sistema, pérdidas y
   retiros). Etiquetas dentro del lienzo; el texto se ajusta (2 líneas y minúsculas antes que desbordar).
6. **Sin drag-and-drop**; no hay posiciones editables (RB-BFP-16).

**Simplificación declarada:** no se dibujan nodos explícitos de mezcla/bifurcación en P2. En este modelo
cada fila de `bfp_corrientes` **es** una flecha del diagrama (entrada de una fuente, salida hacia un
destino) y los ejemplos del Instructivo dibujan esas flechas por separado hacia el bloque (p. ej. ALM-01
recibe 620 y 180 como dos flechas). La suma se refleja en el balance (`/verificar`, P1) y en P3 el
`BalancePanel` la mostrará. Queda como extensión futura si el responsable quiere nodos gráficos.

### L2 — Paleta por categoría y presentación por defecto

- Colores por categoría (relleno tenue + borde/acento; el color **nunca** sustituye información, RB-BFP-17),
  fijados en código para P2 (la paleta definitiva se valida en P4):
  1 CAP `#EEF5FC`/`#0E4E8A` · 2 ALM `#E8F7FB`/`#0F6E7E` · 3 PRE `#EAF8F1`/`#157A58` ·
  4 PRO `#FFF5E8`/`#8A5300` · 5 TRA `#F3EEFB`/`#5B3F8A` · 6 EVA `#EEF1F4`/`#2E3A46`.
  Encabezado de columnas: barras azul océano `#0E4E8A` con texto blanco (marca), igual en las seis.
- **Defaults neutros** (DA-BFP-10/RB-BFP-18): líneas negras `#000000`, cuadros rectos, Arial, texto negro
  `#000000`, tamaño automático. La personalización cambia solo esos parámetros de presentación; la paleta
  por categoría y el contenido obligatorio se conservan siempre.

### L3 — Persistencia del diseño (migración 0003 + API)

- El responsable fijó la estructura de `bfp_disenos`: `id`, `proyecto_id` (FK `ON DELETE CASCADE`),
  **parámetros JSON**, `created_at`/`updated_at`. Se añade `UNIQUE(proyecto_id)` (un diseño por proyecto) y
  `CHECK (json_valid(parametros))` si D1 lo admite. Esta estructura sustituye a las columnas fijas de
  Arquitectura §4.2b para P2 por decisión del responsable; el JSON validado en el Worker contiene
  `color_linea`, `estilo_cuadro`, `fuente`, `color_fuente` y `tamano_texto: "auto"`.
- API `GET/PUT /api/proyectos/:id/diseno` (contrato `docs/00/API-P2.md` §1): GET devuelve defaults si no
  hay fila; PUT valida hex/catálogos y hace upsert. Sin autenticación adicional (seguridad ligera).
- Los **presets por empresa** (`proyecto_id` nulo) de §4.2b quedan fuera de P2 (P4); P2 persiste el diseño
  del proyecto.

### L4 — `DiagramCanvas` (React + SVG propio)

- Sin librerías de diagramación (DA-BFP-4): el componente pinta el `LayoutBFD` con `<svg viewBox="0 0 1056 816">`,
  paths ortogonales con marcadores de flecha, `stroke-dasharray` para recirculación, estilos de cuadro
  recto/redondeado/sombra y tipografía/fuente/colores del diseño activo.
- Responsive (escala al ancho del contenedor), sin pérdida de proporción. No hay edición ni posicionamiento
  manual. La marca SnapFlowH2O se mantiene en el encabezado de la app; el lienzo es el documento neutro.
- `data-*`/roles estables para E2E (`data-codigo`, `data-tipo-corriente`, `data-testid="bfd-svg"`).

### L5 — Pantallas

- `/personalizar/:id` entre la captura y el dibujo: controles de color de líneas, estilo de cuadro, fuente y
  color de fuente, con **vista previa en vivo**; Guardar (PUT), Restablecer defaults, Ir al diagrama.
- `/diagrama/:id`: render del BFD desde las tablas + diseño guardado; sin drag-and-drop; enlaces a
  personalizar/editar. La validación/exportación pertenecen a P3 y no se muestran como si existieran.
- Flujo de pasos actualizado: Datos → Bloques → Corrientes → Personalizar → Diagrama.

### L6 — Verificación visual contra las Figuras 2–4 (Instructivo)

- Método: cargar los 3 fixtures del Instructivo (P1), renderizar `/diagrama/:id` con el diseño por defecto,
  capturar **screenshot 2× (2112×1632)** y **SVG** generado; comparar contra las Figuras 2–4 en:
  estructura (6 columnas y bloques por categoría), convenciones (entradas izquierda, salidas derecha,
  pérdidas arriba, lodos abajo, flechas ortogonales, último bloque EVA), rotulación (códigos, nombres,
  caudales y destinos) y legibilidad (cabe en carta, texto ≥9 px). Las **capturas y SVG** se guardan en
  `reports/evidencias/` y se citan en `reports/coding_team_report03.md`; el revisor emite su dictamen.
- **Desviaciones esperadas y declaradas:** (a) las figuras usan un estilo monocromo rojo institucional del
  documento SRHDS; la app aplica marca SnapAzul/categorías (DA-BFP-9/RB-BFP-17); (b) las figuras no
  muestran encabezado documental y están recortadas, la app añade el encabezado RB-BFP-13 y el lienzo
  carta completo; (c) las figuras dibujan el retiro de lodos hacia la derecha, pero §4.2 del Instructivo
  (texto) manda «lodos y retiros, hacia abajo» — se implementa hacia abajo (DA-BFP-1: texto normativo) y
  se registra la diferencia; (d) la ecuación de balance bajo cada bloque (Figura 1) y el panel de balance
  son P3; en P2 el caudal se rotula en las flechas. Ninguna desviación altera información obligatoria.

### L7 — Correcciones del responsable

- **O-01:** la adenda A-03 se registra en ADR-004 v1.3 (revisor): todo camino interno puede terminar en un
  bloque no-EVA si este emite salida externa; `RB-BFP-11` solo ante dead-end interno o ciclo.
- **O-02:** el texto de ayuda de `BlocksTable` usa «|Δ%| < 5».

## Consecuencias y riesgos

- Añadir `bfp_disenos` no modifica tablas P1; migración 0003 aditiva y aplicada local+remoto.
- El layout es determinista y testeable; los tests unitarios cubren posiciones, ortogonalidad, no
  solapamientos, etiquetas, EVA y personalización. E2E cubre captura → personalizar → dibujo con un
  fixture completo; si los cambios de UI rompen selectores P1 se actualizan en el mismo PR (riesgo ADR-005).
- Riesgo de etiquetas densas en diagramas con muchas corrientes: mitigado con ajuste de tamaño y
  posicionamiento en canales; el cotejo visual lo verifica en los 3 fixtures (máx. 21 corrientes).
- Las Figuras 2–4 son ilustrativas: el dictamen compara estructura/convenciones/rotulación, no igualdad
  pixel a pixel; cualquier desviación debe quedar declarada en el reporte.
- No se inicia P3 (checklist, BalancePanel/ChecklistPanel, RB-BFP-15, exportación PNG/PDF/JSON y tabla por
  bloque) ni R2.

## Evidencia prevista

- `docs/00/Instructivo-BFD-SRHDS.pdf` Figuras 1–4 (pp. 7–11), §3.6, §4.1, §4.2, §8.1.
- `docs/00/Arquitectura_BFP_OHI.md` §3 Paso 4, §4.2b, §6, §7, §8, §10 (P2), §11.2 (P2), §12.
- `docs/00/API-P2.md`, `reports/evidencias/` (capturas/SVG de los 3 fixtures), dictamen P2.
