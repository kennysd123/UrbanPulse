import { useRef, type FormEvent } from "react";
import accessArt from "../../../assets/states/inicio-sesion.webp";

export function OwnerLoginView({
  expired,
  onEnter,
}: {
  expired: boolean;
  onEnter: (bearer: string) => boolean;
}) {
  const secret = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = secret.current?.value ?? "";
    if (!secret.current) return;
    if (onEnter(raw)) {
      secret.current.value = "";
    }
  }

  return (
    <section className="panel owner-access">
      <img src={accessArt} alt="" width="88" height="88" />
      <h1>Acceso del propietario</h1>
      <p>Usa una credencial temporal de la demostración.</p>
      {expired && <p role="alert">La credencial es inválida o ha caducado.</p>}
      <form onSubmit={submit}>
        <label htmlFor="owner-access">Credencial temporal</label>
        <input id="owner-access" ref={secret} type="password" autoComplete="off" required pattern={"\\S+"} />
        <button className="button primary">Entrar al panel</button>
      </form>
    </section>
  );
}
