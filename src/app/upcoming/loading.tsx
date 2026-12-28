export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading interviews">
      <div className="h-8 w-48 bg-ink-soft" />
      <div className="h-9 w-full max-w-md bg-surface-muted" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-5 w-32 bg-ink-soft" />
          <div className="h-20 bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}
