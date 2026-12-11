import { test, expect } from './fixtures';
import { readFileSync, readdirSync } from 'node:fs';
import { load } from 'js-yaml';

const research = load(readFileSync(new URL('../../src/content/pages/research.yaml', import.meta.url), 'utf8')) as {
  questions?: string[];
  themes?: { title: string }[];
};

type PubYaml = {
  title: string;
  year?: number;
  type: 'journal' | 'conference' | 'preprint' | 'thesis';
  status: 'published' | 'accepted' | 'under_review' | 'in_preparation';
  doi?: string;
  abstract?: string;
  plain?: string;
  slides?: string;
  video?: string;
};

const dir = new URL('../../src/content/publications/', import.meta.url);
const pubs = readdirSync(dir)
  .filter((f) => f.endsWith('.yaml'))
  .map((f) => load(readFileSync(new URL(f, dir), 'utf8')) as PubYaml);

const TYPE_LABEL: Record<PubYaml['type'], string> = {
  journal: 'Journal',
  conference: 'Conference',
  preprint: 'Preprint',
  thesis: 'Thesis',
};
const STATUS_LABEL: Partial<Record<PubYaml['status'], string>> = {
  accepted: 'Accepted',
  under_review: 'Under review',
  in_preparation: 'In preparation',
};

// The <li> that holds one paper, found by its title in an h3.
const itemFor = (page: import('@playwright/test').Page, title: string) =>
  page.locator('li').filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) });

test('one h1 "<n> publications" where n is the number of YAML entries', async ({ page }) => {
  await page.goto('/publications/');
  const h1 = page.locator('h1');
  await expect(h1).toHaveCount(1);
  const n = pubs.length;
  await expect(h1).toHaveText(n === 1 ? '1 publication' : `${n} publications`);
});

test('a small label reads "Publications" above the h1', async ({ page }) => {
  await page.goto('/publications/');
  await expect(page.locator('.eyebrow')).toHaveText('Publications');
});

test('h2s are years newest first, Forthcoming first, each with its count', async ({ page }) => {
  await page.goto('/publications/');
  const counts = new Map<string, number>();
  for (const pub of pubs) {
    const label = pub.year === undefined ? 'Forthcoming' : String(pub.year);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const labels = [...counts.keys()].sort((a, b) => {
    if (a === 'Forthcoming') return -1;
    if (b === 'Forthcoming') return 1;
    return Number(b) - Number(a);
  });
  await expect(page.locator('main h2')).toHaveText(labels.map((l) => `${l} (${counts.get(l)})`));
});

test('each YAML publication is in exactly one li, with its type pill and a status pill only when not published', async ({
  page,
}) => {
  await page.goto('/publications/');
  for (const pub of pubs) {
    const item = itemFor(page, pub.title);
    await expect(item, pub.title).toHaveCount(1);
    await expect(item.locator('.pill-type')).toHaveText(TYPE_LABEL[pub.type]);
    const status = item.locator('.pill:not(.pill-type)');
    if (pub.status === 'published') await expect(status).toHaveCount(0);
    else await expect(status).toHaveText(STATUS_LABEL[pub.status] ?? '');
  }
});

test('DOI link points to https://doi.org/<doi> when the YAML sets doi', async ({ page }) => {
  await page.goto('/publications/');
  for (const pub of pubs) {
    const item = itemFor(page, pub.title);
    const doi = item.getByRole('link', { name: 'DOI', exact: true });
    if (pub.doi) await expect(doi).toHaveAttribute('href', `https://doi.org/${pub.doi}`);
    else await expect(doi).toHaveCount(0);
  }
});

test('every DOI link has a non-empty path', async ({ page }) => {
  await page.goto('/publications/');
  const hrefs = await page
    .locator('a[href^="https://doi.org/"]')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  for (const href of hrefs) expect(new URL(href).pathname.length).toBeGreaterThan(1);
});

test('each paper has a Copy BibTeX button that is shown and carries a BibTeX entry', async ({ page }) => {
  await page.goto('/publications/');
  for (const pub of pubs) {
    const button = itemFor(page, pub.title).getByRole('button', { name: 'Copy BibTeX' });
    await expect(button).toBeVisible();
    expect(await button.getAttribute('data-bibtex')).toMatch(/^@/);
  }
});

test('Next Energy (2027) is the first paper under the 2027 heading', async ({ page }) => {
  await page.goto('/publications/');
  const section = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name: /^2027 / }) });
  await expect(section.locator('li').first()).toContainText('Next Energy');
});

test('a paper with no year sits under Forthcoming and its venue line has no 4-digit year', async ({ page }) => {
  await page.goto('/publications/');
  const undated = pubs.filter((p) => p.year === undefined);
  test.skip(undated.length === 0, 'No undated publications right now');
  const section = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name: /^Forthcoming / }) });
  await expect(section).toHaveCount(1);
  for (const pub of undated) {
    await expect(section.getByRole('heading', { level: 3, name: pub.title, exact: true })).toHaveCount(1);
    await expect(itemFor(page, pub.title).locator('.venue')).not.toHaveText(/\b\d{4}\b/);
  }
});

test('no publication text contains "undefined" or "null"', async ({ page }) => {
  await page.goto('/publications/');
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/undefined|null/);
});

test('each publication shows an Abstract fold-out only when its YAML has an abstract', async ({ page }) => {
  await page.goto('/publications/');
  for (const pub of pubs) {
    const entry = itemFor(page, pub.title);
    await expect(entry).toHaveCount(1);
    const details = entry.locator('details');
    if (pub.abstract) {
      await expect(details).toHaveCount(1);
      await expect(details.locator('summary')).toHaveText('Abstract');
    } else {
      await expect(details).toHaveCount(0);
    }
  }
});

test('plain line, Slides and Video show only when the YAML sets them', async ({ page }) => {
  await page.goto('/publications/');
  for (const pub of pubs) {
    const entry = itemFor(page, pub.title);
    await expect(entry).toHaveCount(1);
    const plain = entry.locator('.plain');
    if (pub.plain) await expect(plain).toHaveText(pub.plain);
    else await expect(plain).toHaveCount(0);
    const slides = entry.getByRole('link', { name: 'Slides', exact: true });
    if (pub.slides) await expect(slides).toHaveAttribute('href', pub.slides);
    else await expect(slides).toHaveCount(0);
    const video = entry.getByRole('link', { name: 'Video', exact: true });
    if (pub.video) await expect(video).toHaveAttribute('href', pub.video);
    else await expect(video).toHaveCount(0);
  }
});

test('publications do not scroll horizontally at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/publications/');
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(375);
});

test('research has one h1 "Research"', async ({ page }) => {
  await page.goto('/research/');
  const h1 = page.locator('h1');
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText('Research');
});

test('research has one h2 per theme, in order, after the questions h2 when there are questions', async ({ page }) => {
  const themes = research.themes ?? [];
  test.skip(themes.length === 0, 'research themes empty until Task 9');
  await page.goto('/research/');
  const headings = [
    ...((research.questions ?? []).length > 0 ? ["Questions I'm working on"] : []),
    ...themes.map((t) => t.title),
  ];
  const h2s = page.locator('main h2');
  await expect(h2s).toHaveCount(headings.length);
  await expect(h2s).toHaveText(headings);
});
