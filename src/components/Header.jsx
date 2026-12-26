export default function Header() {
  return (
    <header className="border-t-[3px] border-t-accent border-b border-b-border bg-surface/95">
      <div className="mx-auto flex h-14 max-w-[1000px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[19px] font-bold tracking-[-0.03em] text-ink">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-[2px] bg-accent"
            />
            filesure
          </span>
          <span aria-hidden="true" className="h-4 w-px bg-border" />
          <span className="text-[13px] font-medium text-muted">
            Company search
          </span>
        </div>
      </div>
    </header>
  );
}
