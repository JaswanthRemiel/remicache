import { source } from '@/lib/source';
import { notFound } from 'next/navigation';
import { generateOGImage } from 'fumadocs-ui/og';
import { appName, getPageImageUrl } from '@/lib/shared';

export const revalidate = false;
export const dynamicParams = false; // every docs image is prerendered

export async function GET(_req: Request, { params }: RouteContext<'/og/docs/[...slug]'>) {
  const { slug } = await params;
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  return generateOGImage({
    title: page.data.title,
    description: page.data.description,
    site: appName,
    primaryColor: 'rgba(156, 67, 11, 0.55)', // the site's bronze
    primaryTextColor: '#f0a050',
    icon: (
      // the Janus mark, as in app/icon.svg
      <svg viewBox="0 0 9 9" width="64" height="64" shapeRendering="crispEdges">
        <rect width="9" height="9" rx="1.2" fill="#9c430b" />
        <g fill="#ffffff">
          <rect x="4" y="1" width="1" height="7" />
          <rect x="3" y="2" width="1" height="5" />
          <rect x="5" y="2" width="1" height="5" />
          <rect x="2" y="4" width="1" height="1" />
          <rect x="6" y="4" width="1" height="1" />
          <rect x="1" y="5" width="1" height="1" />
          <rect x="7" y="5" width="1" height="1" />
        </g>
      </svg>
    ),
  });
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({
    lang: page.locale,
    slug: getPageImageUrl(page).segments,
  }));
}
