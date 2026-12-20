export function StorySkeletonList() {
  return (
    <div className="space-y-2 py-2">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.04] animate-pulse space-y-2"
        >
          <div className="flex justify-between">
            <div className="h-3 w-28 bg-white/[0.08] rounded" />
            <div className="h-3 w-16 bg-white/[0.06] rounded" />
          </div>
          <div className="h-4 w-5/6 bg-white/[0.05] rounded" />
        </div>
      ))}
    </div>
  );
}

