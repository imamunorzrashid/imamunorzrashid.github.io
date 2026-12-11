import type { z } from 'astro/zod';
import type { publication } from './schema';

export type Pub = z.infer<typeof publication>;

export type YearGroup = { label: string; year: number | undefined; items: Pub[] };

// Newest year first. Papers with no year (Forthcoming) come first, titles sort within a year.
// Array sort moves undefined to the end without calling the comparator, so a numeric key is used instead.
export function groupByYear(pubs: Pub[]): YearGroup[] {
  const key = (p: Pub) => p.year ?? Infinity;
  const keys = [...new Set(pubs.map(key))].sort((a, b) => b - a);
  return keys.map((k) => {
    const year = k === Infinity ? undefined : k;
    return {
      label: year === undefined ? 'Forthcoming' : String(year),
      year,
      items: pubs.filter((p) => key(p) === k).sort((a, b) => a.title.localeCompare(b.title)),
    };
  });
}

// Dots become spaces and runs of spaces collapse, so "M. O. Rashid" matches "M.O. Rashid" but not "Mo Rashid".
const norm = (s: string) => s.toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim();

export function splitAuthors(authors: string[], self: string): { name: string; self: boolean }[] {
  const me = norm(self);
  return authors.map((name) => ({ name, self: norm(name) === me }));
}

const ascii = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toLowerCase();

// Escapes BibTeX specials in text values. Not used for doi, where they are literal.
const esc = (s: string) => s.replace(/[&%#_$]/g, (c) => `\\${c}`);

export const STATUS_LABEL: Partial<Record<Pub['status'], string>> = {
  accepted: 'Accepted',
  under_review: 'Under review',
  in_preparation: 'In preparation',
};

export function toBibtex(pub: Pub): string {
  const surname = ascii(pub.authors[0]?.trim().split(/\s+/).pop() ?? '');
  const word = pub.title
    .split(/\s+/)
    .map(ascii)
    .find((w) => w.length >= 4);
  const key = [surname, pub.year ?? '', word ?? ''].join('') || 'pub';

  const entry =
    pub.type === 'journal'
      ? { type: 'article', venueField: 'journal' }
      : pub.type === 'conference'
        ? { type: 'inproceedings', venueField: 'booktitle' }
        : { type: 'misc', venueField: 'howpublished' };

  // Unpublished papers carry their status, so a copied citation is not read as published.
  const note = [STATUS_LABEL[pub.status], pub.note].filter(Boolean).join(', ');
  const fields = [
    `title = {{${esc(pub.title)}}}`,
    pub.authors.length > 0 ? `author = {${pub.authors.map(esc).join(' and ')}}` : null,
    pub.venue ? `${entry.venueField} = {${esc(pub.venue)}}` : null,
    pub.year !== undefined ? `year = {${pub.year}}` : null,
    note ? `note = {${esc(note)}}` : null,
    pub.doi ? `doi = {${pub.doi}}` : null,
  ].filter((f): f is string => f !== null);

  return `@${entry.type}{${key},\n${fields.map((f) => `  ${f}`).join(',\n')}\n}`;
}
