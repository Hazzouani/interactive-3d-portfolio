import { describe, expect, it } from 'vitest';
import { analyticsTags, vercelAnalytics } from '../scripts/analytics.js';

describe('visitor statistics (DEC-072)', () => {
  it('only runs for the production build, not the dev server', () => {
    expect(vercelAnalytics().apply).toBe('build');
  });

  it('loads Vercel\'s own script from the site itself, deferred', () => {
    const script = analyticsTags().find((tag) => tag.attrs?.src);
    expect(script.attrs).toEqual({ defer: true, src: '/_vercel/insights/script.js' });
    expect(analyticsTags()[0].children).toContain('window.va');
  });
});
