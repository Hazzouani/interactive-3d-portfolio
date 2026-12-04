/** URL switches for testing. `quality` works everywhere; the others only in development.
 *  ?quality=low|high · ?webgl=off · ?model=missing · ?drop=<part> ·
 *  ?delay=<ms> (simulate a slow load) · ?slow=<ms> (when the "View 2D version" link appears) ·
 *  ?motion=reduce (behave as if the visitor asked for reduced motion) ·
 *  ?loadtime=<ms> (how long the head takes to draw; 0 = only the real download) ·
 *  ?skeleton=missing (the skeleton file fails to load, F-05: parts must stay closed) */
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const param = (name) => {
  if (name !== 'quality' && !import.meta.env.DEV) return null;
  return params.get(name);
};
