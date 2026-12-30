// The F is a stack of hinged leaves. Lowercase counters echo the lens.
export function Identity() {
  return (
    <svg viewBox="0 0 148 60" className="identity" role="img" aria-label="Fold">
      <g fill="none" stroke="#ff582e" strokeWidth="1.6" strokeLinejoin="round">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M${2 + 1.7 * i} ${54 - i * 0.54} V${5 + i * 1.35} L${48 - i * 0.62} ${5 + i * 1.35}`}
          />
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={`M19 ${25 + i * 1.7} L${41 - i * 0.9} ${25 + i * 1.7}`} />
        ))}
      </g>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M64 16a20.5 20.5 0 1 0 .01 41A20.5 20.5 0 0 0 64 16Zm0 10a10.5 10.5 0 1 0 .01 21A10.5 10.5 0 0 0 64 26ZM89 4h11.5v52H89zM134 3h11.5v53h-11v-4.1q-4 5-11.8 5c-10 0-18-8.4-18-20.5 0-12 8-20.4 18-20.4q7.4 0 11.3 4.7zm-9.1 23.1a9.9 10.4 0 1 0 .01 20.8 9.9 10.4 0 0 0-.01-20.8"
      />
    </svg>
  )
}
