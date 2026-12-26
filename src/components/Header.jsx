export default function Header() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-14 max-w-[1000px] items-center px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="text-[19px] font-bold tracking-[-0.03em] text-ink">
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
