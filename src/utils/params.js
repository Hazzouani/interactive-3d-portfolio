/** URL switches for testing. `quality` works everywhere; the others only in development.
 *  ?quality=low|high · ?webgl=off · ?model=missing · ?drop=<part> ·
 *  ?delay=<ms> (simulate a slow load) · ?slow=<ms> (when the "View 2D version" link appears) */
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const param = (name) => {
  if (name !== 'quality' && !import.meta.env.DEV) return null;
  return params.get(name);
};
