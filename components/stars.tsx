import { Star } from "lucide-react";

/** Star rating display — synthetic seeded ratings, disclosed in the UI. */
export function Stars({ value, size = 14 }: { value: number | null; size?: number }) {
  if (value == null) return <span className="stars muted">No ratings yet</span>;
  return <span className="stars" aria-label={`Rated ${value} out of 5`}>
    {[1, 2, 3, 4, 5].map(step => (
      <Star key={step} size={size} className={step <= Math.round(value) ? "star filled" : "star"} strokeWidth={1.6} />
    ))}
    <small>{value.toFixed(1)}</small>
  </span>;
}
