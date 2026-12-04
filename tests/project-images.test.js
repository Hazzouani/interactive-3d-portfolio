import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getProjects, getProjectImages } from '../src/content/index.js';

const root = path.resolve(__dirname, '..');

describe('project screenshots (T07.4a)', () => {
  it('every screenshot file exists in public/ and has alt text', () => {
    for (const project of getProjects()) {
      for (const image of getProjectImages(project.id)) {
        expect(image.src.startsWith('/'), `${image.src} must be a relative path`).toBe(false);
        expect(existsSync(path.join(root, 'public', image.src)), `${image.src} is missing`).toBe(true);
        expect(image.alt.length, `${project.id} needs alt text`).toBeGreaterThan(10);
      }
    }
  });

  it('lets search engines in (robots.txt)', () => {
    const robots = readFileSync(path.join(root, 'public/robots.txt'), 'utf8');
    expect(robots).toMatch(/User-agent: \*/);
    expect(robots).not.toMatch(/Disallow: \/\s*$/m);
  });
});
