/**
 * 영상 강의로 취급하는 LMS 활동 모듈
 * - vod: 동영상
 * - xncommons: 콘텐츠제작도구
 * - econtents: 이러닝콘텐츠 (실제 HTML 미확인 — 다른 모듈과 구조가 같다고 가정)
 */
const VIDEO_MODULES = ['vod', 'xncommons', 'econtents'];

/** 강좌 메인에서 숨김 처리되지 않은 영상 강의 활동 */
export const VIDEO_ACTIVITY_SELECTOR = VIDEO_MODULES.map(
  (name) => `li.modtype_${name}:not(.dimmed) .activityinstance`
).join(', ');

/** 진도 표에서 영상 강의 행을 구분하는 모듈 아이콘 */
export const VIDEO_ICON_SELECTOR = VIDEO_MODULES.map((name) => `img[src*="${name}"]`).join(', ');
