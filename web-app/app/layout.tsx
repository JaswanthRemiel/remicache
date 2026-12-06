import { RootProvider } from 'fumadocs-ui/provider/next';
import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import localFont from 'next/font/local';
import { appName, siteUrl } from '@/lib/shared';
import './global.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });
// only the Square cut: importing geist/font/pixel would preload all five pixel fonts
const pixel = localFont({
  src: '../node_modules/geist/dist/fonts/geist-pixel/GeistPixel-Square.woff2',
  variable: '--font-pixel',
  weight: '500',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'RemiCache: similar is not the same', template: '%s | RemiCache' },
  description:
    'A small, local checker that sits inside any semantic cache and decides whether reusing a cached LLM answer is actually safe.',
  // icons and the default social image come from app/icon.svg, favicon.ico, apple-icon.png,
  // opengraph-image.png and twitter-image.png (Next.js file conventions)
  openGraph: { type: 'website', siteName: appName, url: siteUrl, locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#120a05', colorScheme: 'dark' };

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrains.variable} ${pixel.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col font-sans">
        <RootProvider theme={{ forcedTheme: 'dark', defaultTheme: 'dark', enableSystem: false, hotKey: false }}>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
