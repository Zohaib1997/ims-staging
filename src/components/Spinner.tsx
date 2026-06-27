// Small inline spinner that inherits the current text colour. Pair with a label
// inside a button to show in-flight state (e.g. <Spinner /> Saving…).
export default function Spinner({ size = 15 }: { size?: number }) {
  return <span className="rp-spin" style={{ width: size, height: size }} aria-hidden="true" />
}
