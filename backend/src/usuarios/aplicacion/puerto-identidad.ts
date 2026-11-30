export type RolUsuario = "cliente" | "propietario" | "administrador";

export interface PrincipalAutenticado {
  readonly usuarioId: string;
  readonly roles: readonly RolUsuario[];
}

export type ResultadoPrincipal =
  | { readonly estado: "autenticado"; readonly principal: PrincipalAutenticado }
  | { readonly estado: "credencial-invalida" }
  | { readonly estado: "fallo-tecnico" };

export interface PuertoElegibilidadPropietario {
  esPropietarioElegible(usuarioId: string): boolean;
}

export interface PuertoIdentidad extends PuertoElegibilidadPropietario {
  resolverPrincipal(credencial: string | undefined): ResultadoPrincipal;
}
