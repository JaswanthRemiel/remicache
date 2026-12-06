import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { Logo } from '@/components/logo';
import { appName, githubUrl, npmUrl } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="flex items-center gap-2 font-display text-lg">
          <Logo />
          {appName}
        </span>
      ),
    },
    githubUrl,
    links: [{ text: 'npm', url: npmUrl, external: true }],
    themeSwitch: { enabled: false },
  };
}
