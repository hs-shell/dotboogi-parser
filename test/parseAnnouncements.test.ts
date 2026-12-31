import { describe, expect, it, vi } from 'vitest';

import { scrapeCourseData } from '../src/fetchCourseData.js';
import { getIndexPageLink } from '../src/links.js';
import { parseAnnouncements } from '../src/parseAnnouncements.js';

const LINK = getIndexPageLink('1');
const item = (id: number, date: string, title: string) =>
  `<li><a href="https://learn.hansung.ac.kr/mod/ubboard/article.php?id=7&amp;bwid=${id}">
    <span class="date" title="${date}">${date}</span><h5 title="${title}">${title}</h5></a></li>`;
const page = (items: string) =>
  new DOMParser().parseFromString(
    `<html><body><div class="col-sm-4 upcommings hidden-xs">
      <div class="pull-right"><a href="https://learn.hansung.ac.kr/mod/ubboard/view.php?id=7" class="more">More</a></div>
      <h4>Notices</h4><ul>${items}</ul></div></body></html>`,
    'text/html'
  );

describe('parseAnnouncements', () => {
  it('reads the title, link and date of each entry', () => {
    expect(
      parseAnnouncements(page(item(12, '26/06/05', 'Final exam') + item(11, '26/04/16', 'Midterm')), LINK)
    ).toEqual([
      {
        title: 'Final exam',
        url: 'https://learn.hansung.ac.kr/mod/ubboard/article.php?id=7&bwid=12',
        date: '2026-06-05',
      },
      { title: 'Midterm', url: 'https://learn.hansung.ac.kr/mod/ubboard/article.php?id=7&bwid=11', date: '2026-04-16' },
    ]);
  });

  it('skips entries without an article link or a readable date', () => {
    expect(parseAnnouncements(page('<li>No posts</li>' + item(1, 'today', 'Odd date')), LINK)).toEqual([]);
  });

  it('is empty on a page without the block', () => {
    expect(
      parseAnnouncements(new DOMParser().parseFromString('<html><body></body></html>', 'text/html'), LINK)
    ).toEqual([]);
  });
});

describe('scrapeCourseData', () => {
  it('returns announcements and loads the course page once', async () => {
    const fetchHtml = vi.fn(async (url: string) => {
      if (url !== LINK) throw new Error('HTTP 404');
      return page(item(12, '26/06/05', 'Final exam'));
    });
    const { announcementArray } = await scrapeCourseData(fetchHtml, '1');
    expect(announcementArray.map((a) => a.title)).toEqual(['Final exam']);
    expect(fetchHtml.mock.calls.filter(([url]) => url === LINK)).toHaveLength(1);
  });

  it('returns no announcements when only the course page fails, and reports it once', async () => {
    const errors: Error[] = [];
    const fetchHtml = async (url: string) => {
      if (url === LINK) throw new Error('HTTP 500');
      return page('');
    };
    const { announcementArray, vodDataArray } = await scrapeCourseData(fetchHtml, '1', {
      onError: (e) => errors.push(e as Error),
    });
    expect(announcementArray).toEqual([]);
    expect(vodDataArray).toEqual([]);
    expect(errors.filter((e) => (e.cause as Error | undefined)?.message === 'HTTP 500')).toHaveLength(1);
  });
});
