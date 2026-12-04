// Vercel Web Analytics (DEC-072): visitors, page views, referrers, countries and
// devices, without cookies. The script is served by Vercel itself at
// /_vercel/insights/ once Analytics is enabled for the project, so it is only
// added to production builds; the dev server has no such route.

/** The two tags Vercel documents for plain HTML sites (quickstart, "html").
 * @returns {Array<{ tag: string, attrs?: Record<string, string | boolean>, children?: string, injectTo: 'body' }>}
 */
export function analyticsTags() {
  return [
    { tag: 'script', children: 'window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };', injectTo: 'body' },
    { tag: 'script', attrs: { defer: true, src: '/_vercel/insights/script.js' }, injectTo: 'body' },
  ];
}

/** Vite plugin: adds the analytics tags to the built index.html only (`vite build`).
 * @returns {import('vite').Plugin}
 */
export function vercelAnalytics() {
  return { name: 'vercel-analytics', apply: 'build', transformIndexHtml: () => analyticsTags() };
}
