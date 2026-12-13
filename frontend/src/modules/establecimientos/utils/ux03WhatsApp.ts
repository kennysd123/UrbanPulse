import type { M02Contacto } from "../types/establecimiento.https";

export const PREFIJOS_PAIS_WHATSAPP: ReadonlyArray<{ codigo: string; etiqueta: string }> = [
  { codigo: "+51", etiqueta: "Perú (+51)" },
  { codigo: "+54", etiqueta: "Argentina (+54)" },
  { codigo: "+591", etiqueta: "Bolivia (+591)" },
  { codigo: "+55", etiqueta: "Brasil (+55)" },
  { codigo: "+56", etiqueta: "Chile (+56)" },
  { codigo: "+57", etiqueta: "Colombia (+57)" },
  { codigo: "+593", etiqueta: "Ecuador (+593)" },
  { codigo: "+34", etiqueta: "España (+34)" },
  { codigo: "+1", etiqueta: "EE. UU. / Canadá (+1)" },
  { codigo: "+52", etiqueta: "México (+52)" },
];

export type EstadoVisualWhatsApp = "activado" | "desactivado" | "eliminado";

const E164_WHATSAPP_RE = /^\+[1-9][0-9]{7,14}$/;

/**
 * Descompone un número internacional E.164 almacenado (p. ej. `+51966123456`)
 * en código de país (`+51` por defecto) y número nacional editable.
 */
export function descomponerNumeroWhatsApp(numeroCompleto?: string | null): {
  codigoPais: string;
  numeroNacional: string;
} {
  const raw = (numeroCompleto ?? "").trim();
  if (!raw) {
    return { codigoPais: "+51", numeroNacional: "" };
  }
  const clean = raw.replace(/[ ()-]/g, "");
  // Ordenar prefijos conocidos de mayor a menor longitud para coincidir +591 antes que +5
  const ordenados = [...PREFIJOS_PAIS_WHATSAPP].sort((a, b) => b.codigo.length - a.codigo.length);
  for (const item of ordenados) {
    if (clean.startsWith(item.codigo)) {
      return {
        codigoPais: item.codigo,
        numeroNacional: clean.slice(item.codigo.length),
      };
    }
  }
  const generic = /^(\+[1-9][0-9]{0,2})([0-9]{6,14})$/.exec(clean);
  if (generic) {
    return {
      codigoPais: generic[1],
      numeroNacional: generic[2],
    };
  }
  return {
    codigoPais: "+51",
    numeroNacional: raw.startsWith("+") ? raw.slice(1) : raw,
  };
}

/**
 * Reconoce el pegado de un número internacional completo (p. ej. `+51 966 123 456` o `+34 600 111 222`)
 * en el campo nacional sin duplicar el prefijo seleccionado.
 */
export function aplicarEntradaNumeroWhatsApp(
  codigoPaisActual: string,
  entradaUsuario: string,
): { codigoPais: string; numeroNacional: string } {
  const trimmed = entradaUsuario.trimStart();
  if (trimmed.startsWith("+")) {
    const sinSeparadores = trimmed.replace(/[ ()-]/g, "");
    const ordenados = [...PREFIJOS_PAIS_WHATSAPP].sort((a, b) => b.codigo.length - a.codigo.length);
    for (const item of ordenados) {
      if (sinSeparadores.startsWith(item.codigo)) {
        return {
          codigoPais: item.codigo,
          numeroNacional: trimmed.replace(/[ ()-]/g, "").slice(item.codigo.length),
        };
      }
    }
    if (codigoPaisActual && sinSeparadores.startsWith(codigoPaisActual)) {
      return {
        codigoPais: codigoPaisActual,
        numeroNacional: sinSeparadores.slice(codigoPaisActual.length),
      };
    }
  }
  return {
    codigoPais: codigoPaisActual || "+51",
    numeroNacional: entradaUsuario,
  };
}

/**
 * Normaliza y valida el contacto WhatsApp conforme al contrato ratificado R1.1:
 * - Quita espacios, guiones y paréntesis.
 * - Rechaza letras, URLs, extensiones (`ext`, `#`, `/`, `:`) y prefijos ambiguos (`00...`, `+0...`).
 * - Valida una sola vez contra `^\+[1-9][0-9]{7,14}$`.
 */
export function normalizarYValidarWhatsApp(
  codigoPais: string,
  numeroNacional: string,
): { valido: true; normalizado: string } | { valido: false; error: string } {
  const prefijoRaw = codigoPais.trim();
  const nacionalRaw = numeroNacional.trim();

  if (!nacionalRaw) {
    return { valido: false, error: "Ingresa un número de WhatsApp válido." };
  }

  if (/https?:\/\/|wa\.me|whatsapp/i.test(nacionalRaw) || /[a-zA-Z#/:;@]/.test(nacionalRaw)) {
    return {
      valido: false,
      error: "Ingresa únicamente el número telefónico, sin enlaces, letras ni extensiones.",
    };
  }

  if (!/^\+[1-9][0-9]{0,3}$/.test(prefijoRaw)) {
    return {
      valido: false,
      error: "Selecciona un código de país válido que inicie con + (por ejemplo, +51).",
    };
  }

  if (!/^[+0-9 ()-]+$/.test(nacionalRaw)) {
    return {
      valido: false,
      error: "El número solo puede contener dígitos, espacios, guiones o paréntesis.",
    };
  }

  let limpioNacional = nacionalRaw.replace(/[ ()-]/g, "");
  if (limpioNacional.startsWith("00")) {
    return {
      valido: false,
      error: "No uses prefijo 00; elige el código de país con + e ingresa el número local.",
    };
  }

  let candidato: string;
  if (limpioNacional.startsWith("+")) {
    candidato = limpioNacional;
  } else {
    if (limpioNacional.startsWith("0")) {
      return {
        valido: false,
        error: "Ingresa el número sin 0 inicial delante del código nacional.",
      };
    }
    candidato = `${prefijoRaw}${limpioNacional}`;
  }

  if (!E164_WHATSAPP_RE.test(candidato)) {
    return {
      valido: false,
      error: "El número completo debe tener entre 8 y 15 dígitos internacionales (por ejemplo, +51 966 123 456).",
    };
  }

  return { valido: true, normalizado: candidato };
}

export function clasificarEstadoWhatsApp(contacto?: M02Contacto | null): EstadoVisualWhatsApp {
  if (!contacto || !contacto.numero.trim()) return "eliminado";
  return contacto.autorizarPublicacion ? "activado" : "desactivado";
}

export function describirEstadoWhatsApp(
  contacto: M02Contacto | null | undefined,
  estadoPublicacion: "borrador" | "publicado" | "retirado",
  suspendidoAdmin = false,
): {
  estado: EstadoVisualWhatsApp;
  titulo: string;
  detalle: string;
} {
  const estado = clasificarEstadoWhatsApp(contacto);
  if (estado === "eliminado") {
    return {
      estado,
      titulo: "WhatsApp eliminado",
      detalle: "No hay un número de WhatsApp activo registrado actualmente.",
    };
  }
  if (estado === "desactivado") {
    return {
      estado,
      titulo: "WhatsApp desactivado",
      detalle: "El número permanece guardado de forma privada y no aparece en la ficha pública.",
    };
  }
  if (suspendidoAdmin) {
    return {
      estado,
      titulo: "WhatsApp activado (ficha suspendida)",
      detalle: "Autorizaste su publicación, pero mientras el establecimiento esté suspendido no se muestra en el portal.",
    };
  }
  if (estadoPublicacion === "borrador") {
    return {
      estado,
      titulo: "WhatsApp activado (en borrador)",
      detalle: "El contacto autorizado aparecerá en la ficha pública cuando el establecimiento sea publicado.",
    };
  }
  if (estadoPublicacion === "retirado") {
    return {
      estado,
      titulo: "WhatsApp inactivo por retiro",
      detalle: "El establecimiento está retirado y no tiene ficha pública activa.",
    };
  }
  return {
    estado,
    titulo: "WhatsApp activado",
    detalle: "El contacto autorizado aparece en la ficha pública para consultas directas.",
  };
}
