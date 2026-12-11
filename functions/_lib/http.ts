/**
 * Utilidades HTTP de la API P0: respuestas JSON, errores normalizados y
 * lectura/validación del cuerpo JSON.
 *
 * Formato de error del contrato (docs/00/API-P0.md §1):
 *   `{"error":"<codigo>","mensaje":"<texto>"}`
 */

/** Error controlado que se traduce a una respuesta JSON del contrato. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, mensaje: string) {
    super(mensaje);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

const CABECERAS_JSON: Readonly<Record<string, string>> = Object.freeze({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
});

/** Respuesta JSON UTF-8 con `no-store`. */
export function json(
  cuerpo: unknown,
  status = 200,
  cabecerasExtra: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CABECERAS_JSON, ...cabecerasExtra },
  });
}

/** Respuesta de error con el formato exigido por el contrato. */
export function errorJson(
  status: number,
  code: string,
  mensaje: string,
  cabecerasExtra: Readonly<Record<string, string>> = {},
): Response {
  return json({ error: code, mensaje }, status, cabecerasExtra);
}

/** `400` de validación de entrada. */
export function errorValidacion(mensaje: string): Response {
  return errorJson(400, "datos_invalidos", mensaje);
}

/** `404` de recurso inexistente. */
export function errorNoEncontrado(mensaje: string): Response {
  return errorJson(404, "no_encontrado", mensaje);
}

/** `401` de seguridad ligera (Bearer ausente o incorrecto). */
export function errorNoAutorizado(): Response {
  return errorJson(401, "no_autorizado", "Se requiere Authorization: Bearer <token>.");
}

/** `405` con cabecera `Allow`. */
export function errorMetodoNoPermitido(permitidos: readonly string[]): Response {
  return errorJson(
    405,
    "metodo_no_permitido",
    `Método no permitido. Métodos admitidos: ${permitidos.join(", ")}.`,
    { allow: permitidos.join(", ") },
  );
}

/** `500` genérico; nunca expone detalles internos al cliente. */
export function errorInterno(): Response {
  return errorJson(500, "error_interno", "Error interno del servidor.");
}

/** Traduce cualquier excepción a una respuesta JSON del contrato. */
export function respuestaDeError(error: unknown): Response {
  if (error instanceof HttpError) {
    return errorJson(error.status, error.code, error.message);
  }
  // No se registran cuerpos de petición ni secretos: solo el mensaje del error.
  console.error(
    "[api] error no controlado:",
    error instanceof Error ? `${error.name}: ${error.message}` : String(error),
  );
  return errorInterno();
}

/** Lee el cuerpo de la petición y exige un objeto JSON (no array, no vacío). */
export async function leerCuerpoJson(request: Request): Promise<Record<string, unknown>> {
  let texto: string;
  try {
    texto = await request.text();
  } catch {
    throw new HttpError(400, "datos_invalidos", "No se pudo leer el cuerpo de la petición.");
  }
  if (texto.trim() === "") {
    throw new HttpError(400, "datos_invalidos", "El cuerpo JSON es obligatorio.");
  }
  let parseado: unknown;
  try {
    parseado = JSON.parse(texto);
  } catch {
    throw new HttpError(400, "datos_invalidos", "El cuerpo no es JSON válido.");
  }
  if (typeof parseado !== "object" || parseado === null || Array.isArray(parseado)) {
    throw new HttpError(400, "datos_invalidos", "El cuerpo debe ser un objeto JSON.");
  }
  return parseado as Record<string, unknown>;
}
