export default function Loading() {
  return (
    <div className="mx-auto max-w-[1240px] space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-48 animate-pulse rounded bg-sunken" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-sunken/70" />
      <div className="h-40 animate-pulse rounded-lg bg-sunken/60" />
    </div>
  )
}
