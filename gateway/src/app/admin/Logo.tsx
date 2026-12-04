/** Icono de la marca Bi-Agents (la misma forma que el favicon). */
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <img
      src="/logo.png"
      width={size}
      height={size}
      alt=""
      aria-hidden
      draggable={false}
      style={{ display: "block", flex: "none", width: size, height: size, objectFit: "contain" }}
    />
  );
}
