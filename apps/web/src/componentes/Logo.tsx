/** Símbolo de AyniSafe sobre contenedor blanco. Decorativo: el nombre siempre va escrito al lado. */
export function Logo() {
  return (
    <span className="brand-symbol" aria-hidden="true">
      <img className="brand-symbol__logo" src="/logo.svg" alt="" width={40} height={40} />
    </span>
  );
}
