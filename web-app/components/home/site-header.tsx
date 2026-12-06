import Link from 'next/link';
import { SearchTrigger } from 'fumadocs-ui/layouts/shared/slots/search-trigger';
import { Logo } from '@/components/logo';
import { githubUrl, npmUrl } from '@/lib/shared';

const links = [
  { href: '/docs', label: 'Docs', show: 'hidden sm:block' },
  { href: '/docs/benchmark/results', label: 'Results', show: 'hidden md:block' },
  { href: '/docs/changelog', label: 'Changelog', show: 'hidden md:block' },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/20 bg-[var(--brand)] text-white">
      <nav className="mx-auto flex h-14 w-full max-w-6xl items-center gap-1 border-x border-white/20 px-3 sm:px-4">
        <Link href="/" aria-label="RemiCache home" className="press mr-2 flex items-center gap-2 py-1 font-display text-xl">
          <Logo />
          RemiCache
        </Link>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={`px-3 py-2 text-sm text-white/85 transition-colors hover:text-white ${l.show}`}>
            {l.label}
          </Link>
        ))}
        <a href={npmUrl} className="hidden px-3 py-2 text-sm text-white/85 transition-colors hover:text-white lg:block">
          npm
        </a>
        <span className="flex-1" />
        <SearchTrigger className="text-white/85 hover:bg-white/10 hover:text-white" />
        <a href={githubUrl} aria-label="GitHub" className="press grid size-9 place-items-center text-white/85 transition-colors hover:text-white">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
            <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.3v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3" />
          </svg>
        </a>
        <Link href="/docs/quickstart" className="press ml-1 bg-white px-4 py-2 font-mono text-xs text-[var(--brand-ink)] transition-colors hover:bg-white/90">
          Get started
        </Link>
      </nav>
    </header>
  );
}
