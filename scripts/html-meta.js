// Writes the page's head tags (title, description, link previews) into
// index.html from the content, at build time and in the dev server (T12.2).
// The texts live in src/content/locales/<defaultLocale>.json under `meta`, and
// the one full site address lives in site.json (`url`), so a Dutch version or
// a custom domain changes data, not HTML or code.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The head tags for one language.
 * @param {{ title?: string, description?: string, previewAlt?: string }} meta locale texts (`meta` in the locale file)
 * @param {{ locale: string, url?: string, previewImage?: string }} site site address and preview image (both optional)
 * @returns {Array<{ tag: string, attrs?: Record<string, string>, children?: string }>} tags for Vite's transformIndexHtml
 */
export function headTags(meta, { locale, url, previewImage }) {
  if (!meta?.title) throw new Error('html-meta: meta.title is missing in the locale file');
  if (!meta?.description) throw new Error('html-meta: meta.description is missing in the locale file');
  const named = (name, content) => ({ tag: 'meta', attrs: { name, content } });
  const prop = (property, content) => ({ tag: 'meta', attrs: { property, content } });
  const tags = [
    { tag: 'title', children: meta.title },
    named('description', meta.description),
    prop('og:type', 'website'),
    prop('og:title', meta.title),
    prop('og:description', meta.description),
    named('twitter:card', previewImage && url ? 'summary_large_image' : 'summary'),
  ];
  if (url) {
    const base = url.endsWith('/') ? url : `${url}/`;
    tags.push(prop('og:url', base), { tag: 'link', attrs: { rel: 'canonical', href: base } });
    if (previewImage) {
      tags.push(prop('og:image', new URL(previewImage, base).href));
      if (meta.previewAlt) tags.push(prop('og:image:alt', meta.previewAlt));
    }
  }
  return tags;
}

/**
 * Vite plugin: sets <html lang> and adds the head tags from the content.
 * The preview image is only announced once the file exists in public/.
 * @param {{ root?: string }} [options] the Website folder
 * @returns {import('vite').Plugin}
 */
export function htmlMeta({ root = process.cwd() } = {}) {
  const read = (file) => JSON.parse(readFileSync(path.join(root, 'src/content', file), 'utf8'));
  return {
    name: 'html-meta',
    transformIndexHtml(html) {
      const site = read('data/site.json');
      const locale = site.defaultLocale ?? 'en';
      const { meta } = read(`locales/${locale}.json`);
      const previewImage = site.previewImage && existsSync(path.join(root, 'public', site.previewImage)) ? site.previewImage : undefined;
      return {
        html: html.replace(/<html lang="[^"]*">/, `<html lang="${locale}">`),
        tags: headTags(meta, { locale, url: site.url || undefined, previewImage }),
      };
    },
  };
}
