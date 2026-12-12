/**
 * Primitivos de lectura/validación de campos JSON.
 * Todos lanzan `HttpError` 400 (`datos_invalidos`) con un mensaje por campo.
 */

import { HttpError } from "./http";
import { esEstadoFisico, type EstadoFisico } from "./catalogo";

function errorCampo(campo: string, detalle: string): HttpError {
  return new HttpError(400, "datos_invalidos", `El campo "${campo}" ${detalle}.`);
}

/** Texto obligatorio, recortado, con longitud entre `min` y `max`. */
export function leerTextoObligatorio(
  valor: unknown,
  campo: string,
  min: number,
  max: number,
): string {
  if (typeof valor !== "string") throw errorCampo(campo, "es obligatorio y debe ser texto");
  const texto = valor.trim();
  if (texto.length < min || texto.length > max) {
    throw errorCampo(
      campo,
      `debe tener entre ${min} y ${max} caracteres (recibidos ${texto.length})`,
    );
  }
  return texto;
}

/** Texto opcional (`null`/vacío → `null`), con longitud máxima. */
export function leerTextoOpcional(
  valor: unknown,
  campo: string,
  max: number,
): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") throw errorCampo(campo, "debe ser texto o null");
  const texto = valor.trim();
  if (texto === "") return null;
  if (texto.length > max) {
    throw errorCampo(campo, `no debe superar ${max} caracteres (recibidos ${texto.length})`);
  }
  return texto;
}

/** Entero obligatorio dentro de `[min, max]`; acepta number o string numérico. */
export function leerEntero(
  valor: unknown,
  campo: string,
  min: number,
  max: number,
): number {
  let numero: number;
  if (typeof valor === "number") {
    numero = valor;
  } else if (typeof valor === "string" && /^-?\d+$/.test(valor.trim())) {
    numero = Number(valor.trim());
  } else {
    throw errorCampo(campo, "es obligatorio y debe ser un número entero");
  }
  if (!Number.isInteger(numero) || numero < min || numero > max) {
    throw errorCampo(campo, `debe ser un entero entre ${min} y ${max}`);
  }
  return numero;
}

/** Número obligatorio finito y ≥ 0; acepta number o string numérico. */
export function leerNumeroNoNegativo(valor: unknown, campo: string): number {
  let numero: number;
  if (typeof valor === "number") {
    numero = valor;
  } else if (typeof valor === "string" && valor.trim() !== "") {
    numero = Number(valor.trim());
  } else {
    throw errorCampo(campo, "es obligatorio y debe ser un número");
  }
  if (!Number.isFinite(numero)) throw errorCampo(campo, "debe ser un número finito");
  if (numero < 0) throw errorCampo(campo, "no puede ser negativo");
  return numero;
}

/** Número obligatorio finito y **> 0** (A-13/RB-BFP-5: «sin cifras no hay bloque»). */
export function leerNumeroPositivo(valor: unknown, campo: string): number {
  const numero = leerNumeroNoNegativo(valor, campo);
  if (numero === 0) {
    throw errorCampo(
      campo,
      "debe ser mayor que 0 (RB-BFP-5: sin cifras no hay bloque)",
    );
  }
  return numero;
}

/** Booleano con `default`; acepta `true/false`, `0/1` y `"true"/"false"/"1"/"0"`. */
export function leerBooleano(
  valor: unknown,
  campo: string,
  porDefecto: boolean,
): boolean {
  if (valor === undefined || valor === null) return porDefecto;
  if (typeof valor === "boolean") return valor;
  if (valor === 0 || valor === 1) return valor === 1;
  if (typeof valor === "string") {
    const texto = valor.trim().toLowerCase();
    if (texto === "true" || texto === "1") return true;
    if (texto === "false" || texto === "0") return false;
  }
  throw errorCampo(campo, "debe ser booleano (true/false o 0/1)");
}

/** Id de bloque opcional: entero ≥ 1, `null`/ausente → `null`. */
export function leerIdOpcional(valor: unknown, campo: string): number | null {
  if (valor === undefined || valor === null) return null;
  let numero: number;
  if (typeof valor === "number") {
    numero = valor;
  } else if (typeof valor === "string" && /^-?\d+$/.test(valor.trim())) {
    numero = Number(valor.trim());
  } else {
    throw errorCampo(campo, "debe ser un id entero o null");
  }
  if (!Number.isInteger(numero) || numero <= 0) {
    throw errorCampo(campo, "debe ser un id entero mayor o igual a 1");
  }
  return numero;
}

/** Estado físico opcional (`"S"|"L"|"V"|null`); vacío → `null`. */
export function leerEstadoFisicoOpcional(
  valor: unknown,
  campo: string,
): EstadoFisico | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") throw errorCampo(campo, 'debe ser "S", "L", "V" o null');
  const texto = valor.trim().toUpperCase();
  if (texto === "") return null;
  if (!esEstadoFisico(texto)) throw errorCampo(campo, 'debe ser "S", "L", "V" o null');
  return texto;
}
