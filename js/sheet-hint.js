// 시트의 세 칸 아래 안내: 자동 휴게와 그날 근무시간, 시간으로 쓴 연차·휴가
import { formatMinutes } from './date.js';
import { breakMinutes, dayTone, leaveLabel, leaveMinutesOf, recordMinutes, stayMinutes } from './calc.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, textContent) => Object.assign(document.createElement(tag), { className, textContent });

/** @param {{start: string, end: string, excludeMinutes: number, leave: string|null, leaveMinutes: number|null}} record 시각이 있는 기록 */
export function renderHint(record) {
  const work = recordMinutes(record);
  const used = leaveMinutesOf(record);
  // 연차·휴가가 붙으면 줄이 길어 '자동'을 뺀다
  $('hint-rest').textContent = `휴게 ${formatMinutes(breakMinutes(stayMinutes(record.start, record.end)))}${used > 0 ? '' : ' 자동'}`;
  $('hint-work').className = `hint-work ${dayTone(work, used)}`;
  $('hint-work').replaceChildren('근무', el('strong', '', formatMinutes(work)));
  if (used > 0) $('hint-work').append(el('span', 'hint-leave', ` + ${leaveLabel(record)}`));
}
