import Link from 'next/link';
import { Logo } from '@/components/logo';
import { githubUrl, npmUrl } from '@/lib/shared';

export function SiteFooter() {
  return (
    <footer className="border-t border-fd-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 border-x border-fd-border px-6 py-10 text-sm text-fd-muted-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Logo />
          <span>RemiCache: similar is not the same. MIT licensed.</span>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/docs" className="hover:text-fd-foreground">Docs</Link>
          <Link href="/docs/benchmark/results" className="hover:text-fd-foreground">Results</Link>
          <Link href="/docs/limitations" className="hover:text-fd-foreground">Limitations</Link>
          <a href={githubUrl} className="hover:text-fd-foreground">GitHub</a>
          <a href={npmUrl} className="hover:text-fd-foreground">npm</a>
        </nav>
      </div>
    </footer>
  );
}
