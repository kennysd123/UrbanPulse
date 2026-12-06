import { ApiError, call } from "../../../shared/api/httpClient";
import type {
  AdelantoConfigGras,
  FranjaTarifaGras,
  ModalidadPagoGras,
} from "../../establecimientos";

export type ConfiguracionGrasBloque = {
  modalidadPago: ModalidadPagoGras;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[];
};

export type ConfiguracionGrasEspecifica = {
  modalidadPago: ModalidadPagoGras | null;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[] | null;
};

export type ConfiguracionComercialGras = {
  recursoId: string;
  revision: number;
  vigenteDesde: string;
  heredado: ConfiguracionGrasBloque;
  especifico: ConfiguracionGrasEspecifica;
};

export type ConfiguracionComercialGrasPut = {
  revisionEsperada: number | null;
  vigenteDesde: string;
  modalidadPago: ModalidadPagoGras | null;
  adelanto: AdelantoConfigGras | null;
  franjas: FranjaTarifaGras[] | null;
};

export async function getConfiguracionComercialGrasHttps(
  recursoId: string,
  signal?: AbortSignal,
): Promise<ConfiguracionComercialGras | null> {
  try {
    return await call<ConfiguracionComercialGras>(
      `/v1/recursos/${encodeURIComponent(recursoId)}/configuracion-comercial-gras`,
      200,
      {
        method: "GET",
        credentials: "include",
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
      },
    );
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status === 404 &&
      (err.code === "configuracion_no_registrada" || err.code === "politica_no_registrada")
    ) {
      return null;
    }
    throw err;
  }
}

export async function putConfiguracionComercialGrasHttps(
  recursoId: string,
  payload: ConfiguracionComercialGrasPut,
  signal?: AbortSignal,
): Promise<ConfiguracionComercialGras> {
  return call<ConfiguracionComercialGras>(
    `/v1/recursos/${encodeURIComponent(recursoId)}/configuracion-comercial-gras`,
    [200, 201],
    {
      method: "PUT",
      credentials: "include",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    },
  );
}
