// Diagnóstico saneado de una respuesta de error del proveedor (TARGETED-PAYMENT-RECOVERY-01): message, error,
// status, cause[].code/description y el identificador de solicitud. El adaptador retira correos, credenciales,
// tokens y secuencias numéricas largas antes de construirlo. Es evidencia de operación, no autoridad financiera.
// Módulo hoja: sin dependencias, para que preferencias y pagos-api lo compartan sin ciclos.
export type CausaProveedor = Readonly<{ codigo: string; descripcion: string | null }>;
export type DiagnosticoProveedor = Readonly<{ estadoHttp: number; mensaje: string | null; error: string | null;
  estado: string | null; causas: readonly CausaProveedor[]; solicitud: string | null }>;

// Lectura defensiva del diagnóstico que transporta un error de infraestructura, sin depender de su clase.
export function diagnosticoDe(e: unknown): DiagnosticoProveedor | null {
  const d = e !== null && typeof e === "object" ? (e as { diagnostico?: unknown }).diagnostico : undefined;
  if (d === null || typeof d !== "object") return null;
  const v = d as Partial<DiagnosticoProveedor>;
  return Number.isSafeInteger(v.estadoHttp) && Array.isArray(v.causas) ? v as DiagnosticoProveedor : null;
}
