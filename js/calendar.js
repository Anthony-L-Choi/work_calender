// 한 달 달력의 칸을 만든다. 메인 달력과, 달을 넘길 때 옆에 붙어 오는 달(js/swipe.js)이 함께 쓴다
import { formatMinutes, monthKeys, parseKey, weekdayOf } from './date.js';
import { dDayKey, dayTone, isBusinessDay, isDefaultRecord, leaveLabel, leaveMinutesOf, recordMinutes } from './calc.js';

/** @typedef {import('./date.js').YearMonth} YearMonth */

/**
 * @param {YearMonth} view
 * @param {{records: Record<string, any>, holidays: Map<string,string>, today: string, onSelect?: (key: string) => void, picked?: string|null}} p
 *   records는 빈 날을 채운 기록(monthRecords), picked는 진한 테두리를 그릴 날
 * @returns {HTMLElement[]}
 */
export function monthCells(view, { records, holidays, today, onSelect, picked }) {
  const keys = monthKeys(view.year, view.month);
  const dday = dDayKey(view.year, view.month, holidays);
  /** @type {HTMLElement[]} */
  const cells = [];

  for (let i = 0; i < weekdayOf(keys[0]); i += 1) {
    cells.push(Object.assign(document.createElement('span'), { className: 'cell empty' }));
  }

  for (const key of keys) {
    const wd = weekdayOf(key);
    const holidayName = holidays.get(key);
    const record = records[key];
    const businessDay = isBusinessDay(key, holidays);

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.date = key;
    if (wd === 0) cell.classList.add('sun');
    if (wd === 6) cell.classList.add('sat');
    if (holidayName) cell.classList.add('holiday');
    if (key === today) cell.classList.add('today');
    if (key === picked) cell.classList.add('picked');
    if (businessDay && isDefaultRecord(record, key === dday)) cell.classList.add('default');

    const lines = [[ 'day', String(parseKey(key).day) ]];
    if (holidayName) lines.push(['name', holidayName]);
    // 근무시간은 8h(시간연차·휴가를 썼으면 그만큼 뺀 시간)보다 많으면 파랑, 적으면 빨강
    if (businessDay && record?.start && record?.end) {
      const minutes = recordMinutes(record);
      lines.push([`work ${dayTone(minutes, leaveMinutesOf(record))}`, formatMinutes(minutes)]);
    }
    if (businessDay && record?.leave) lines.push(['leave', leaveLabel(record)]);
    for (const [cls, text] of lines) {
      cell.append(Object.assign(document.createElement('span'), { className: cls, textContent: text }));
    }

    // 주말·휴일은 누를 수 없다
    if (businessDay) {
      cell.addEventListener('click', () => onSelect?.(key));
    } else {
      cell.disabled = true;
      cell.classList.add('off');
    }
    cells.push(cell);
  }
  return cells;
}
