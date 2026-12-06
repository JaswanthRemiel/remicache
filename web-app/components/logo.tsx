/**
 * Janus mark: two profiles back to back, one facing the cached request and one the new one.
 * Drawn on a 7x7 pixel grid to match the pixel display face.
 */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`grid size-7 place-items-center bg-white ${className}`}>
      <svg viewBox="0 0 7 7" className="size-4" fill="var(--brand)" shapeRendering="crispEdges">
        <rect x="3" y="0" width="1" height="7" />
        <rect x="2" y="1" width="1" height="5" />
        <rect x="4" y="1" width="1" height="5" />
        <rect x="1" y="3" width="1" height="1" />
        <rect x="5" y="3" width="1" height="1" />
        <rect x="0" y="4" width="1" height="1" />
        <rect x="6" y="4" width="1" height="1" />
      </svg>
    </span>
  );
}
