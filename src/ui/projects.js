import { getProject, getProjects, getProjectFields, getProjectImages, t } from '../content/index.js';
import { h, icon } from './dom.js';

export const projectHref = (id) => `#right-arm/${id}`;

/** The project grid (User Flow §3): 2 columns on desktop, 1 on mobile.
 *  Visible projects only (REQ-020a). */
export function renderProjectGrid() {
  return h('ul', { class: 'project-grid' }, getProjects().map((project) => h('li', {}, tile(project))));
}

function tile(project) {
  const [image] = getProjectImages(project.id);
  const title = h('span', { class: 'project-tile__title', text: project.name });
  // No screenshot yet (OPEN-06): the title sits on a facet pattern instead of a fake image.
  const visual = image
    ? h('span', { class: 'project-tile__visual' }, h('img', { src: image.src, alt: '', loading: 'lazy', decoding: 'async' }))
    : h('span', { class: 'project-tile__visual project-tile__visual--facets' }, facets(project.id), title);
  return h('a', { class: 'project-tile', href: projectHref(project.id), 'data-project': project.id },
    visual,
    image ? title : null,
    h('span', { class: 'project-tile__line', text: t(`projects.${project.id}.line`) }),
    h('span', { class: 'project-tile__tags' }, project.tech.map((name) => h('span', { class: 'tag', text: name }))),
  );
}

/** The body of a project detail: a cover, then only fields with real content
 *  (REQ-021), then the other images. The title and one-line description are
 *  in the panel header. */
export function renderProjectDetail(id, { headingLevel = 2 } = {}) {
  if (!getProject(id)) return h('div');
  const fields = getProjectFields(id);
  const lead = fields.find((f) => f.kind === 'lead');
  const short = fields.filter((f) => f.kind === 'text' || f.kind === 'list' || f.kind === 'number');
  const long = fields.filter((f) => f.kind === 'long');
  const links = fields.filter((f) => f.kind === 'link');
  const [cover, ...images] = getProjectImages(id);

  return h('div', { class: 'project-detail' },
    // The first screenshot is the cover. Until there is one (OPEN-06), the same
    // facet pattern as the project's tile, so tile and detail clearly belong together.
    h('div', { class: 'project-detail__cover' },
      cover ? h('img', { src: cover.src, alt: cover.alt, decoding: 'async' }) : facets(id)),
    lead ? h('p', { class: 'project-detail__lead', text: lead.value }) : null,
    short.length ? h('dl', { class: 'facts' }, short.map((f) => h('div', { class: 'facts__row' },
      h('dt', { class: 'facts__label', text: f.label }),
      h('dd', { class: `facts__value${f.kind === 'number' ? ' facts__value--number' : ''}` },
        f.kind === 'list' ? h('span', { class: 'project-tile__tags' }, f.value.map((name) => h('span', { class: 'tag', text: name }))) : f.value),
    ))) : null,
    long.map((f) => h('section', { class: 'project-detail__section' },
      h(`h${headingLevel}`, { class: 'project-detail__heading', text: f.label }),
      h('p', { class: 'project-detail__text', text: f.value }))),
    links.length ? h('p', { class: 'project-detail__links' }, links.map((f) => h('a', { class: 'button button--link', href: f.value, target: '_blank', rel: 'noopener' }, f.label, h('span', { class: 'visually-hidden', text: ` ${t('a11y.newTab')}` }), icon('external', 14)))) : null,
    images.length ? h('div', { class: 'project-detail__images' }, images.map((img) => h('img', { src: img.src, alt: img.alt, loading: 'lazy', decoding: 'async' }))) : null,
  );
}

/** A deterministic low-poly pattern per project (light grays only, so the
 *  title on top stays readable). 160 × 90 = 16:9. */
function facets(seedText) {
  const NS = 'http://www.w3.org/2000/svg';
  const random = seeded(seedText);
  const cols = 5, rows = 3, w = 160, hgt = 90;
  const pts = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const edgeX = c === 0 || c === cols, edgeY = r === 0 || r === rows;
      pts.push([
        (c / cols) * w + (edgeX ? 0 : (random() - 0.5) * (w / cols) * 0.7),
        (r / rows) * hgt + (edgeY ? 0 : (random() - 0.5) * (hgt / rows) * 0.7),
      ]);
    }
  }
  const tones = ['#e4e8ee', '#dce1e8', '#e8ecf1', '#f3f5f8', '#edf1f6'];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'facets');
  svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const at = (r, c) => pts[r * (cols + 1) + c];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [a, b, d, e] = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
      const tris = random() > 0.5 ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      for (const tri of tris) {
        const poly = document.createElementNS(NS, 'polygon');
        poly.setAttribute('points', tri.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' '));
        poly.setAttribute('fill', tones[Math.floor(random() * tones.length)]);
        svg.append(poly);
      }
    }
  }
  return svg;
}

function seeded(text) {
  let a = 0;
  for (const ch of text) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 0x9e3779b9) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
