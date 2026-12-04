import { Component, Suspense, type ErrorInfo, type ReactNode } from "react";
import { Loading, ReadError } from "./States";

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
];

/**
 * Distingue fallos de descarga de módulos dinámicos o de red respecto de
 * errores de programación dentro de los componentes ya cargados.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "ChunkLoadError") return true;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(error.message));
}

interface ChunkErrorBoundaryProps {
  children: ReactNode;
  loadingText?: string;
  resetKey?: string;
  onRetry?: () => void;
}

interface ChunkErrorBoundaryState {
  error: Error | null;
}

/**
 * Captura fallos al descargar chunks diferidos dentro de un layout persistente.
 * Los errores de programación no relacionados con chunks se relanzan para no
 * enmascararlos como fallos de red.
 *
 * El reintento ejecuta una recarga explícita de la URL actual (sin bucles
 * automáticos) porque la especificación del navegador cachea en el module map
 * de la ventana los fallos de import() y además permite recuperar despliegues
 * con hashes de chunks renovados conservando ruta, query params y sesión.
 */
export class ChunkErrorBoundary extends Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  state: ChunkErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ChunkErrorBoundaryState {
    if (!isChunkLoadError(error)) {
      throw error;
    }
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (!isChunkLoadError(error)) {
      throw error;
    }
    void info;
  }

  componentDidUpdate(prevProps: ChunkErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private handleRetry = () => {
    if (this.props.onRetry) {
      this.setState({ error: null });
      this.props.onRetry();
      return;
    }
    window.location.assign(window.location.href);
  };

  render() {
    if (this.state.error) {
      return <ReadError error={this.state.error} retry={this.handleRetry} />;
    }
    return (
      <Suspense fallback={<Loading text={this.props.loadingText ?? "Cargando vista…"} />}>
        {this.props.children}
      </Suspense>
    );
  }
}
