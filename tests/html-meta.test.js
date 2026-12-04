import { describe, expect, it } from 'vitest';
import { headTags } from '../scripts/html-meta.js';

const meta = { title: 'Hicham Azzouani — Student Software Development', description: 'Interactive 3D portfolio.' };
const find = (tags, key, value) => tags.find((t) => t.attrs?.[key] === value);

describe('head tags from the content (T12.2)', () => {
  it('writes the title and description from the locale texts', () => {
    const tags = headTags(meta, { locale: 'en' });
    expect(tags.find((t) => t.tag === 'title').children).toBe(meta.title);
    expect(find(tags, 'name', 'description').attrs.content).toBe(meta.description);
    expect(find(tags, 'property', 'og:title').attrs.content).toBe(meta.title);
    expect(find(tags, 'property', 'og:description').attrs.content).toBe(meta.description);
  });

  it('leaves out every full address while the site has none', () => {
    const tags = headTags(meta, { locale: 'en' });
    expect(find(tags, 'property', 'og:url')).toBeUndefined();
    expect(find(tags, 'property', 'og:image')).toBeUndefined();
    expect(tags.find((t) => t.attrs?.rel === 'canonical')).toBeUndefined();
  });

  it('builds the preview image and page addresses from the one site address', () => {
    const tags = headTags({ ...meta, previewAlt: 'The figure' }, { locale: 'en', url: 'https://example.vercel.app/', previewImage: 'social-preview.png' });
    expect(find(tags, 'property', 'og:url').attrs.content).toBe('https://example.vercel.app/');
    expect(find(tags, 'property', 'og:image').attrs.content).toBe('https://example.vercel.app/social-preview.png');
    expect(find(tags, 'property', 'og:image:alt').attrs.content).toBe('The figure');
    expect(find(tags, 'name', 'twitter:card').attrs.content).toBe('summary_large_image');
  });

  it('refuses a missing title or description instead of shipping an empty tag', () => {
    expect(() => headTags({ title: '', description: 'x' }, { locale: 'en' })).toThrow(/meta\.title/);
    expect(() => headTags({ title: 'x' }, { locale: 'en' })).toThrow(/meta\.description/);
  });
});
