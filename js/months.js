// 달 이동: 월 제목 양옆 ◀ ▶, 달력 쓸어 넘기기, [오늘], 3년 달 고르기 창.
// 볼 수 있는 달은 오늘이 속한 연도(3월~2월)와 앞뒤 1년이다
import { addMonths, fiscalYear, formatSignedMinutes, monthIndex, pad, todayKey, viewRange } from './date.js';
import { BUILTIN_HOLIDAYS } from './holidays.js';
import { holidayMap, monthRecords, monthSummary } from './calc.js';
import { loadData } from './store.js';
import { initDialog, openDialog } from './dialog.js';

/** @typedef {import('./date.js').YearMonth} YearMonth */

const $ = (id) => document.getElementById(id);
const dialog = /** @type {HTMLDialogElement} */ ($('month-dialog'));
const prevButton = /** @type {HTMLButtonElement} */ ($('month-prev'));
const nextButton = /** @type {HTMLButtonElement} */ ($('month-next'));

/** 가로로 이만큼(px) 넘게 쓸면 달을 넘긴다 */
const SWIPE_MIN = 50;

/** @type {YearMonth} */
let view = { year: 0, month: 1 };
/** @type {YearMonth} */
let now = view;
/** @type {(target: YearMonth) => void} */
let onMove = () => {};

export function inRange(target, today = todayKey()) {
  const { min, max } = viewRange(today);
  return monthIndex(target) >= monthIndex(min) && monthIndex(target) <= monthIndex(max);
}

/** 연도 이름과 기간. 2026 → ['2026년도', '26.03~27.02'] */
function fiscalLabel(fy) {
  return [`${fy}년도`, `${pad(fy % 100)}.03~${pad((fy + 1) % 100)}.02`];
}

/** 월 제목 줄을 그린다. 범위 끝에서는 화살표를 끄고, 다른 달을 볼 때만 [오늘]을 보인다 */
export function renderMonthHead(nextView, thisMonth) {
  view = nextView;
  now = thisMonth;
  const [name, period] = fiscalLabel(fiscalYear(view.year, view.month));
  $('month-title').textContent = `${view.year}년 ${view.month}월`;
  $('month-fiscal').textContent = `${name} (${period})`;
  prevButton.disabled = !inRange(addMonths(view.year, view.month, -1));
  nextButton.disabled = !inRange(addMonths(view.year, view.month, 1));
  $('month-today').hidden = monthIndex(view) === monthIndex(now);
}

function step(delta) {
  const target = addMonths(view.year, view.month, delta);
  if (inRange(target)) onMove(target);
}

const el = (tag, className, textContent = '') => Object.assign(document.createElement(tag), { className, textContent });
const tone = (minutes) => (minutes > 0 ? 'plus' : minutes < 0 ? 'minus' : '');

/** 달 고르기 창의 한 해: 제목 줄(연도 합계)과 3월~2월 12칸 */
function yearBlock(fy, data, holidays, today) {
  const block = el('section', 'year-block');
  const grid = el('div', 'year-grid');
  let total = 0;
  let counted = 0;
  for (let i = 0; i < 12; i += 1) {
    const target = addMonths(fy, 3, i);
    const button = /** @type {HTMLButtonElement} */ (el('button', 'month-cell'));
    button.type = 'button';
    const value = el('span', 'month-value', '—');
    // 아직 오지 않은 달은 값 대신 —. 입력한 날이 없는 달은 회색으로 보이고 합계에서 뺀다
    if (monthIndex(target) <= monthIndex(now)) {
      const records = monthRecords(target.year, target.month, data.records, holidays);
      const s = monthSummary({ ...target, records, holidays, today });
      value.textContent = formatSignedMinutes(s.overtimeMinutes);
      if (s.enteredDays > 0) {
        value.className = `month-value ${tone(s.overtimeMinutes)}`;
        total += s.overtimeMinutes;
        counted += 1;
      } else {
        value.classList.add('none');
      }
    }
    button.append(el('span', 'month-name', `${target.month}월`), value);
    if (monthIndex(target) === monthIndex(now)) button.classList.add('now');
    if (monthIndex(target) === monthIndex(view)) {
      button.classList.add('viewing');
      button.autofocus = true;
    }
    button.addEventListener('click', () => {
      dialog.close();
      onMove(target);
    });
    grid.append(button);
  }
  const [name, period] = fiscalLabel(fy);
  const head = el('div', 'year-head');
  head.append(el('h3', '', name), el('span', 'year-period', period));
  if (counted > 0) head.append(el('span', `year-total ${tone(total)}`, `합계 ${formatSignedMinutes(total)}`));
  block.append(head, grid);
  return block;
}

function openPicker() {
  const today = todayKey();
  const data = loadData();
  const holidays = holidayMap(BUILTIN_HOLIDAYS, data.customHolidays);
  const first = viewRange(today).min.year;
  $('month-years').replaceChildren(...[0, 1, 2].map((i) => yearBlock(first + i, data, holidays, today)));
  openDialog(dialog);
}

/** @param {{onMove: (target: YearMonth) => void}} options */
export function initMonths(options) {
  onMove = options.onMove;
  prevButton.addEventListener('click', () => step(-1));
  nextButton.addEventListener('click', () => step(1));
  $('month-today').addEventListener('click', () => onMove(now));
  $('month-pick').addEventListener('click', openPicker);

  $('month-dialog-now').addEventListener('click', () => {
    dialog.close();
    onMove(now);
  });
  initDialog(dialog);

  // 달력을 옆으로 쓸면 달을 넘긴다. 위아래로 더 많이 움직였으면 스크롤로 본다
  const calendar = $('calendar');
  let x = 0;
  let y = 0;
  calendar.addEventListener('touchstart', (event) => {
    x = event.touches[0].clientX;
    y = event.touches[0].clientY;
  }, { passive: true });
  calendar.addEventListener('touchend', (event) => {
    const dx = event.changedTouches[0].clientX - x;
    const dy = event.changedTouches[0].clientY - y;
    if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
  });
}
