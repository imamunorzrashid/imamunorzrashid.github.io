import { describe, expect, test } from 'vitest';
import { groupByYear, splitAuthors, toBibtex } from '../../src/lib/pubs';
import type { Pub } from '../../src/lib/pubs';

const p = (o: Partial<Pub>): Pub => ({
  title: 'Untitled',
  authors: [],
  venue: 'V',
  type: 'journal',
  status: 'published',
  featured: false,
  ...o,
} as Pub);

describe('groupByYear', () => {
  test('newest year first, Forthcoming first, titles sorted within a year', () => {
    const groups = groupByYear([
      p({ title: 'b', year: 2025 }),
      p({ title: 'd', status: 'in_preparation' }),
      p({ title: 'a', year: 2026 }),
      p({ title: 'c', year: 2026 }),
      p({ title: 'e', year: 2024 }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Forthcoming', '2026', '2025', '2024']);
    expect(groups.map((g) => g.year)).toEqual([undefined, 2026, 2025, 2024]);
    expect(groups[1].items.map((i) => i.title)).toEqual(['a', 'c']);
  });

  test('no Forthcoming group when every paper has a year', () => {
    const groups = groupByYear([p({ year: 2025 })]);
    expect(groups.map((g) => g.label)).toEqual(['2025']);
  });

  test('empty input gives no groups', () => {
    expect(groupByYear([])).toEqual([]);
  });
});

describe('toBibtex', () => {
  test('journal with note and doi, exact output', () => {
    const pub = p({
      title: 'Enhancing Cyber-resilient Frequency Control of Isolated Microgrids',
      authors: ['M. O. Rashid', 'T. Sultana'],
      venue: 'Next Energy',
      type: 'journal',
      year: 2027,
      note: 'vol. 14, Art. no. 101200',
      doi: '10.1016/j.nxener.2026.101200',
    });
    expect(toBibtex(pub)).toBe(
      [
        '@article{rashid2027enhancing,',
        '  title = {{Enhancing Cyber-resilient Frequency Control of Isolated Microgrids}},',
        '  author = {M. O. Rashid and T. Sultana},',
        '  journal = {Next Energy},',
        '  year = {2027},',
        '  note = {vol. 14, Art. no. 101200},',
        '  doi = {10.1016/j.nxener.2026.101200}',
        '}',
      ].join('\n'),
    );
  });

  test('conference uses @inproceedings and booktitle', () => {
    const out = toBibtex(
      p({
        title: 'An Optimized Switching Scheme',
        authors: ['S. Mondal', 'M. O. Rashid'],
        venue: 'Proc. 2025 IEEE ICM',
        type: 'conference',
        year: 2025,
      }),
    );
    expect(out.startsWith('@inproceedings{mondal2025optimized,\n')).toBe(true);
    expect(out).toContain('  booktitle = {Proc. 2025 IEEE ICM},');
    expect(out).not.toContain('doi');
    expect(out).not.toContain('note');
  });

  test('no-year in-preparation entry has no year field and a key without a year', () => {
    const out = toBibtex(
      p({
        title: 'Domain adaptation for microgrids',
        authors: ['M. O. Rashid'],
        venue: 'Energy',
        status: 'in_preparation',
      }),
    );
    expect(out.startsWith('@article{rashiddomain,\n')).toBe(true);
    expect(out).not.toContain('year');
  });

  test('escapes ampersands in text values', () => {
    const out = toBibtex(p({ title: 'Grid & Load', authors: ['A. B. Smith'], venue: 'R&D Journal', year: 2026 }));
    expect(out).toContain(String.raw`  title = {{Grid \& Load}},`);
    expect(out).toContain(String.raw`  journal = {R\&D Journal},`);
  });

  test('puts the status in the note for unpublished papers, so a citation is not read as published', () => {
    const out = toBibtex(p({ title: 'Grid', authors: ['A. Smith'], status: 'under_review', note: 'Second round' }));
    expect(out).toContain('  note = {Under review, Second round}');
    expect(toBibtex(p({ title: 'Grid', status: 'accepted' }))).toContain('  note = {Accepted}');
  });

  test('falls back to key "pub" when there is nothing to build a key from', () => {
    expect(toBibtex(p({ title: 'a', authors: [] })).startsWith('@article{pub,\n')).toBe(true);
  });
});

describe('splitAuthors', () => {
  test('marks self ignoring dots, spaces and case', () => {
    expect(splitAuthors(['M. O. Rashid', 'S. K. Sarker'], 'M.O. Rashid')).toEqual([
      { name: 'M. O. Rashid', self: true },
      { name: 'S. K. Sarker', self: false },
    ]);
  });
  test('does not match a different initial layout', () => {
    expect(splitAuthors(['Mo Rashid', 'M. Orashid'], 'M. O. Rashid')).toEqual([
      { name: 'Mo Rashid', self: false },
      { name: 'M. Orashid', self: false },
    ]);
  });
});
