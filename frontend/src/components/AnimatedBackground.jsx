/**
 * Soft blurred color blobs (indigo, teal, amber) drifting slowly behind every page.
 * Animation is automatically disabled when `prefers-reduced-motion: reduce` is set.
 */
export default function AnimatedBackground() {
  return (
    <div className="bg-blobs" aria-hidden="true">
      <div className="bg-blob bg-blob-indigo" />
      <div className="bg-blob bg-blob-teal" />
      <div className="bg-blob bg-blob-amber" />
    </div>
  );
}
