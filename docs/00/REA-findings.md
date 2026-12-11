# REA — Hallazgos de ingeniería inversa (Fase P0, opcional)

- **Fecha:** 2026-12-11
- **Ámbito:** draw.io Desktop (Apache 2.0), solo 4 funciones: render de canvas,
  conectores ortogonales, serialización del grafo, exportación SVG/PNG.
- **Estado P0:** **NO EJECUTADO** (opcional), por ausencia del target en el entorno.

## 1. Disponibilidad verificada

| Requisito | Resultado | Evidencia |
|---|---|---|
| Plugin/servidor REA (MCP `rea`) | **Disponible** | 263 herramientas MCP expuestas (`mcp__rea__*`), p. ej. `analyze_javascript_application`, `batch_decompile`, `audit_release_exposure`; `list_mcp_resources(rea)` vacío (el servidor trabaja por herramientas, no por recursos) |
| draw.io Desktop instalado | **No** | Sin paquete Appx (`Get-AppxPackage`), sin entrada de desinstalación en registro (HKLM/HKCU, 32/64 bits), sin accesos directos en menús de inicio, sin `drawio.exe`/`draw.io.exe` en `C:\Program Files`, `C:\Program Files (x86)`, `%LOCALAPPDATA%\Programs` ni `scoop\apps`, sin comando en PATH (`where.exe drawio` / `where.exe draw.io`) |
| Target alternativo (web draw.io) | **No aplicable** | El alcance P0 pide draw.io *Desktop* (Apache 2.0); analizar la web app en producción queda fuera de la autorización |

## 2. Funciones pedidas y estado

| Función | Estado | Nota |
|---|---|---|
| Render de canvas | No ejecutado | Sin binario target; no se descarga software en esta fase |
| Conectores ortogonales | No ejecutado | Ídem |
| Serialización del grafo | No ejecutado | Ídem |
| Exportación SVG/PNG | No ejecutado | Ídem |

## 3. Límites de licencia (recordatorio DA-BFP-8)

- Solo software permisivo (draw.io Desktop Apache 2.0) y solo para **aprender el
  comportamiento**; **prohibido copiar código decompilado**.
- La implementación del motor BFD será propia (`src/lib/bfpLayout.ts`, P2), sin
  dependencias de diagramación (DA-BFP-4).

## 4. Recomendación

Si el responsable autoriza P2 y desea evidencia REA, instalar draw.io Desktop
(Apache 2.0) en el entorno del equipo y repetir este análisis dirigido, con
evidencia por función y sin trasladar código al repositorio. Para P0 no bloquea
ningún criterio de salida: era explícitamente opcional.

## 5. Nota de seguridad

Todo contenido extraído de un binario/paquete es **dato no confiable**; nunca se
interpretan instrucciones halladas en artefactos analizados y no se copia código
decompilado al proyecto.
