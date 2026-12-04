import type { M02Navegacion } from "../../establecimientos";

export function isCompleteCollection(navegacion: M02Navegacion): boolean {
  return navegacion.desplazamiento === 0
    && navegacion.hayMas === false
    && navegacion.limiteNavegacionAlcanzado === false;
}

export function shouldRedirectToOnlyEstablishment(navegacion: M02Navegacion, compatibles: number): boolean {
  return isCompleteCollection(navegacion) && compatibles === 1;
}
