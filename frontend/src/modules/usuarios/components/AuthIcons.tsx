import candadoIcon from "../../../assets/auth/iconos/candado.svg";
import correoIcon from "../../../assets/auth/iconos/correo.svg";
import crearCuentaIcon from "../../../assets/auth/iconos/crear-cuenta.svg";
import iniciarSesionIcon from "../../../assets/auth/iconos/iniciar-sesion.svg";
import ojoOcultoIcon from "../../../assets/auth/iconos/ojo-oculto.svg";
import ojoIcon from "../../../assets/auth/iconos/ojo.svg";
import usuarioIcon from "../../../assets/auth/iconos/usuario.svg";
import volverIcon from "../../../assets/auth/iconos/volver.svg";

const map = {
  candado: candadoIcon,
  correo: correoIcon,
  "crear-cuenta": crearCuentaIcon,
  "iniciar-sesion": iniciarSesionIcon,
  "ojo-oculto": ojoOcultoIcon,
  ojo: ojoIcon,
  usuario: usuarioIcon,
  volver: volverIcon,
} as const;

export type AuthIconName = keyof typeof map;

export function AuthIcon({
  name,
  size = 18,
  className,
}: {
  name: AuthIconName;
  size?: number;
  className?: string;
}) {
  return (
    <img
      src={map[name]}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={className}
    />
  );
}
