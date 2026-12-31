/** 강좌 메인(`course/view.php`) 출석 상자의 결석 수. 읽지 못하면 결석이 없다는 뜻이 되지 않게 null */
export function parseAbsenceCount(doc: Document): number | null {
  // 라벨 글자는 LMS 언어에 따라 바뀌므로 클래스로 찾는다
  const text = doc.querySelector('.user_attendance .att_count .count02 span')?.textContent?.trim();
  return text && /^\d+$/.test(text) ? Number(text) : null;
}
