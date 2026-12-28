import { describe, it, expect } from 'vitest';
import { fetchVodList } from '../src/fetchVodList.js';
import { fetchVodProgress } from '../src/fetchVodProgress.js';
import type { FetchHtml } from '../src/types.js';

const LINK = 'https://learn.hansung.ac.kr/course/view.php?id=1';
const serve =
  (html: string): FetchHtml =>
  async () =>
    new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html');
const section = (activities: string) =>
  serve(`<ul><li id="section-1"><span class="sectionname">1주차</span><ul>${activities}</ul></li></ul>`);

// 실제 강좌 페이지에서 가져온 HTML
const XNCOMMONS = `<li class="activity xncommons modtype_xncommons " id="module-54992"><div class=""><div class="mod-indent-outer"><div class="mod-indent"></div><div><div class="activityinstance"><a class="" onclick="window.open('/mod/xncommons/viewer.php?i=5679', 'xncommons5679', 'width=900,height=600'); return false;" href="https://learn.hansung.ac.kr/mod/xncommons/view.php?id=54992"><img src="https://learn.hansung.ac.kr/theme/image.php?theme=coursemosv2&amp;component=xncommons&amp;rev=1798405201&amp;image=icon" alt="콘텐츠제작도구" class="activityicon"><span class="instancename">영작문Skillup 01 청킹해석<span class="accesshide "> 콘텐츠제작도구</span></span></a> <span class="displayoptions"><span class="text-ubstrap">&nbsp;2020-03-23 00:00:00 ~ 2020-04-03 23:59:59</span><span class="text-info">, 18:26</span></span></div></div></div></div></li>`;

// 실제 HTML 미확인 — 다른 영상 모듈과 같은 구조로 가정
const ECONTENTS = `<li class="activity econtents modtype_econtents"><div class="activityinstance"><a href="https://learn.hansung.ac.kr/mod/econtents/view.php?id=7"><span class="instancename">이러닝 1강</span></a><span class="text-ubstrap">2020-03-23 00:00:00 ~ 2020-04-03 23:59:59</span></div></li>`;

describe('동영상 외 영상 모듈', () => {
  it('콘텐츠제작도구(xncommons)를 재생 창 주소와 함께 수집', async () => {
    expect(await fetchVodList(section(XNCOMMONS), LINK)).toEqual([
      {
        week: 1,
        subject: '1주차',
        title: '영작문Skillup 01 청킹해석',
        url: 'https://learn.hansung.ac.kr/mod/xncommons/view.php?id=54992',
        viewerUrl: 'https://learn.hansung.ac.kr/mod/xncommons/viewer.php?i=5679',
        range: '2020-03-23 00:00:00 ~ 2020-04-03 23:59:59',
        length: ' 18:26',
      },
    ]);
  });

  it('이러닝콘텐츠(econtents)를 수집하고, 재생 창 주소가 없으면 viewerUrl 을 넣지 않음', async () => {
    const [vod] = await fetchVodList(section(ECONTENTS), LINK);
    expect(vod).toMatchObject({ title: '이러닝 1강', url: 'https://learn.hansung.ac.kr/mod/econtents/view.php?id=7' });
    expect(vod).not.toHaveProperty('viewerUrl');
  });

  it('숨김(dimmed) 활동은 제외', async () => {
    const hidden = XNCOMMONS.replace('modtype_xncommons ', 'modtype_xncommons dimmed');
    expect(await fetchVodList(section(hidden), LINK)).toEqual([]);
  });

  it('재생 창 주소가 LMS 밖이면 버림', async () => {
    const external = XNCOMMONS.replace('/mod/xncommons/viewer.php', 'https://evil.com/viewer.php');
    const [vod] = await fetchVodList(section(external), LINK);
    expect(vod).not.toHaveProperty('viewerUrl');
  });

  it('진도 표에서 세 모듈의 행만 읽음', async () => {
    const row = (component: string) =>
      `<tr><td><img src="/theme/image.php?component=${component}&amp;image=icon">${component}</td><td>10:00</td><td>12:00</td></tr>`;
    const table = `<table class="user_progress"><tbody>${['vod', 'xncommons', 'econtents', 'url'].map(row).join('')}</tbody></table>`;
    const progress = await fetchVodProgress(serve(table), LINK);
    expect(progress.map((p) => p.title)).toEqual(['vod', 'xncommons', 'econtents']);
  });
});
