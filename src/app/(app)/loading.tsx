export default function AppLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className="h-3 w-20 rounded bg-[#E7E5E4]" />
        <div className="h-8 w-56 rounded-lg bg-[#E7E5E4]" />
        <div className="h-4 w-80 max-w-full rounded bg-[#E7E5E4]/80" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5"
          >
            <div className="h-3 w-24 rounded bg-[#E7E5E4]" />
            <div className="mt-4 h-7 w-16 rounded bg-[#E7E5E4]" />
          </div>
        ))}
      </div>

      <div className="h-48 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]" />
    </div>
  );
}
