// 연간 요약: 한 연도(3월~2월) 12달의 필수·근무·초과·연차·휴가와 합계를 표로 보인다. 달을 누르면 그 달 달력으로 간다
import { fiscalYear, formatLeave, formatMinutes, formatSignedMinutes, parseKey, todayKey } from './date.js';
import { BUILTIN_HOLIDAYS } from './holidays.js';
import { holidayMap, yearSummary } from './calc.js';
import { loadData } from './store.js';
import { initDialog, openDialog } from './dialog.js';
import { el, fiscalLabel, tone } from './months.js';

/** @typedef {import('./date.js').YearMonth} YearMonth */

const $ = (id) => document.getElementById(id);
const dialog = /** @type {HTMLDialogElement} */ ($('year-dialog'));
const prevButton = /** @type {HTMLButtonElement} */ ($('year-prev'));
const nextButton = /** @type {HTMLButtonElement} */ ($('year-next'));

/** 보고 있는 연도 */
let fy = 0;
/** @type {(target: YearMonth) => void} */
let onMove = () => {};

const leaveCell = (minutes, unit) => el('td', minutes > 0 ? 'leave' : '', minutes > 0 ? formatLeave(minutes, unit, 'h') : '0');

/** 필수·근무·초과·연차·휴가 다섯 칸 */
function valueCells(s) {
  return [
    el('td', '', formatMinutes(s.requiredMinutes)),
    el('td', '', formatMinutes(s.filledMinutes)),
    el('td', tone(s.overtimeMinutes), formatSignedMinutes(s.overtimeMinutes)),
    leaveCell(s.annualMinutes, '개'),
    leaveCell(s.vacationMinutes, '일'),
  ];
}

const rowHead = (...children) => {
  const th = /** @type {HTMLTableCellElement} */ (el('th', ''));
  th.scope = 'row';
  th.append(...children);
  return th;
};

function monthRow(s) {
  const row = el('tr', `${s.phase === 'now' ? 'now' : ''} ${s.counted ? '' : 'none'}`);
  const button = /** @type {HTMLButtonElement} */ (el('button', '', `${s.month}월`));
  button.type = 'button';
  button.setAttribute('aria-label', `${s.year}년 ${s.month}월 달력으로 가기`);
  row.append(rowHead(button), ...valueCells(s));
  // 줄 어디를 눌러도 그 달로 간다. 이름 버튼을 누른 것도 여기로 올라온다
  row.addEventListener('click', () => {
    dialog.close();
    onMove({ year: s.year, month: s.month });
  });
  return row;
}

function render() {
  const today = todayKey();
  const { records, customHolidays } = loadData();
  const holidays = holidayMap(BUILTIN_HOLIDAYS, customHolidays);
  const { months, total } = yearSummary(fy, { records, holidays, today });
  const { year, month } = parseKey(today);
  const thisFy = fiscalYear(year, month);

  $('year-name').textContent = fiscalLabel(fy)[0];
  $('year-range').textContent = `${fy}.03 ~ ${fy + 1}.02`;
  prevButton.disabled = fy <= thisFy - 1;
  nextButton.disabled = fy >= thisFy + 1;

  const none = total.months === 0;
  $('year-over').textContent = none ? '—' : formatSignedMinutes(total.overtimeMinutes);
  $('year-over').className = tone(total.overtimeMinutes);
  $('year-over-label').textContent = none ? '누적 초과' : `누적 초과 (${total.months}개월)`;
  $('year-leave').textContent = formatLeave(total.annualMinutes, '개');
  $('year-vacation').textContent = formatLeave(total.vacationMinutes, '일');

  $('year-rows').replaceChildren(...months.map(monthRow));
  const sum = el('tr', '');
  sum.append(rowHead('합계'), ...valueCells(total));
  $('year-total').replaceChildren(sum);
}

function step(delta) {
  fy += delta;
  render();
}

/** @param {{onMove: (target: YearMonth) => void, currentView: () => YearMonth}} options */
export function initYear(options) {
  onMove = options.onMove;
  // 처음엔 달력에서 보던 달의 연도를 연다
  const open = () => {
    const view = options.currentView();
    fy = fiscalYear(view.year, view.month);
    render();
    openDialog(dialog);
  };
  $('year-open').addEventListener('click', open);
  // 요약 카드의 '연차 2개 3시간'을 눌러도 연다
  $('leave-line').addEventListener('click', open);
  prevButton.addEventListener('click', () => step(-1));
  nextButton.addEventListener('click', () => step(1));
  initDialog(dialog);
}
