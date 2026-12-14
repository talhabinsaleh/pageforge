import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-display text-2xl font-semibold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-paper" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="3" width="11" height="14" rx="1.5" /><path d="M9 21h10a1 1 0 0 0 1-1V8" /><path d="M7 7h5M7 10h5M7 13h3" /></svg>
      </span>
      Page<span className="italic text-brand">Forge</span>
    </Link>
  );
}
