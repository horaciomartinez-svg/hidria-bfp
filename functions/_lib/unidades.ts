/**
 * Puente entre las Pages Functions y el módulo puro compartido
 * `src/lib/bfpUnits.ts` (fuente única de factores, DA-BFP-6).
 *
 * Las Functions NO redefinen factores: reexportan el mismo módulo que usan
 * el frontend y los tests, de modo que `1 l/s = 86.4 m³/d` se cumple en un
 * solo lugar.
 */

export {
  CATALOGO_UNIDADES,
  DECIMALES_CAUDAL_M3D,
  FACTORES_A_M3D,
  FACTORES_CONVERSION_A_M3D,
  UNIDAD_CANONICA,
  UNIDADES,
  UNIDADES_CAUDAL,
  caudalAM3d,
  convertirAM3d,
  esCaudalValido,
  esUnidadCaudalValida,
  esUnidadValida,
  normalizarCaudal,
  normalizarUnidad,
  redondear6,
} from "../../src/lib/bfpUnits";

export type {
  CaudalNormalizado,
  UnidadCaudal,
  UnidadCaudalInfo,
} from "../../src/lib/bfpUnits";
