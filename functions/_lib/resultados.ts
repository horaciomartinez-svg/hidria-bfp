/**
 * Advertencias no bloqueantes que devuelven las rutas de escritura de la API
 * (docs/00/API-P1.md §1: `{"codigo":"I-01","mensaje":"..."}`).
 *
 * La severidad de un hallazgo bloqueante es implícita (HTTP 400/404); este tipo
 * solo modela avisos informativos y se comparte entre validadores.
 */

export interface Advertencia {
  readonly codigo: string;
  readonly mensaje: string;
  /** Código del bloque al que se refiere, si aplica. */
  readonly bloque?: string;
  /** Id de la corriente a la que se refiere, si aplica. */
  readonly corriente_id?: number;
}
