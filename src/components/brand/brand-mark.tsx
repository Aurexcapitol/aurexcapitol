import keystone from "./keystone.json";

// The Aurex Capitol mark: two leaning stones that stand only because of the
// keystone at their crown. Geometry lives in keystone.json (shared with
// scripts/generate-icons.mjs). Draws in currentColor; decorative, so pair it
// with visible or sr-only text.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox={keystone.viewBox} className={className} fill="currentColor" aria-hidden="true">
      {keystone.legs.map((d) => (
        <path key={d} d={d} />
      ))}
      <path d={keystone.keystone} />
    </svg>
  );
}
