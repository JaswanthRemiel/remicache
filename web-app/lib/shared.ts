import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'RemiCache';
export const siteUrl = 'https://remicache.remiel.in';
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';
export const npmUrl = 'https://www.npmjs.com/package/remicache';

export const gitConfig = {
  user: 'JaswanthRemiel',
  repo: 'remicache',
  branch: 'main',
};
export const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
