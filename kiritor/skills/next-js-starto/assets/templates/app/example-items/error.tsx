"use client";
// Next 16.3+: `retry` re-fetches and re-renders the segment.
// Older Next versions only have `reset` (re-render without re-fetch): use that there.

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert">
      <p>Could not load items.</p>
      <button type="button" onClick={() => retry()}>Try again</button>
    </div>
  );
}
