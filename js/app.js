// 메인 화면: 요약 카드, 한 달 달력, 달력 아래 입력 시트. 처음엔 이번 달을 보여주고 앞뒤 1년까지 옮길 수 있다
import { addMonths, fiscalYear, monthIndex, monthKeys, parseKey, todayKey } from './date.js';
import { BUILTIN_HOLIDAYS } from './holidays.js';
import { dDayKey, holidayMap, isBusinessDay, monthRecords, monthSummary, yearSummary } from './calc.js';
import { monthCells } from './calendar.js';
import { loadData } from './store.js';
import { leaveSheet, openSheet, showSheetMessage } from './sheet.js';
import { openSettings, refreshSettings } from './settings.js';
import { onOpenDate, pushWidget } from './widget.js';
import { initViewport, syncSize } from './viewport.js';
import { initTips } from './tips.js';
import { renderSummary } from './summary.js';
import { inRange, initMonths, renderMonthHead, step } from './months.js';
import { initSwipe, slide } from './swipe.js';
import { initBackup } from './backup-view.js';
import { initYear } from './year.js';

const $ = (id) => document.getElementById(id);

/** @typedef {import('./date.js').YearMonth} YearMonth */

/** 다른 달을 보는 중이면 그 달. null이면 이번 달이고, 앱을 켜 둔 채 달이 바뀌어도 다음 그리기 때 따라간다 */
let moved = /** @type {YearMonth|null} */ (null);
/** 달력 아래 시트에 띄운 날짜. 달력에서 그 칸에 진한 테두리를 그린다 */
let selected = /** @type {string|null} */ (null);

/** @returns {YearMonth} */
function thisMonth() {
  const { year, month } = parseKey(todayKey());
  return { year, month };
}

const loadHolidays = () => holidayMap(BUILTIN_HOLIDAYS, loadData().customHolidays);

function render() {
  const today = todayKey();
  const now = thisMonth();
  // 3월이 되어 볼 수 있는 범위가 밀렸으면 이번 달로 돌아간다
  if (moved && !inRange(moved, today)) moved = null;
  const view = moved ?? now;
  const saved = loadData().records;
  const holidays = loadHolidays();
  // 기록이 없는 근무일은 기본 8:00(D-Day는 D-Day)으로 채워 계산한다. 저장하지는 않는다
  const records = monthRecords(view.year, view.month, saved, holidays);
  renderMonthHead(view, now);
  const year = yearSummary(fiscalYear(view.year, view.month), { records: saved, holidays, today }).total;
  renderSummary(monthSummary({ ...view, records, holidays, today }), year);
  $('calendar').replaceChildren(...monthCells(view, { records, holidays, today, onSelect: select }));
  syncSize();
  // 설정에서 휴일을 더해 띄운 날짜가 휴일이 되면 다시 고른다
  if (selected && !isBusinessDay(selected, holidays)) selectFirst();
  else markSelected(selected);
  // 위젯은 늘 이번 달만 보인다
  pushWidget({ ...now, records: monthRecords(now.year, now.month, saved, holidays), holidays, today });
}

/** 그 달로 미끄러지며 옮겨 다시 그리고 then을 한다. 저장하지 않은 변경이 있으면 시트가 먼저 묻는다 */
function goMonth(target, then = selectFirst) {
  leaveSheet(() => {
    slide(Math.sign(monthIndex(target) - monthIndex(moved ?? thisMonth())), () => {
      moved = monthIndex(target) === monthIndex(thisMonth()) ? null : { year: target.year, month: target.month };
      render();
      then();
    });
  });
}

/** 달을 열 때 처음 띄울 날: 이번 달은 오늘(쉬는 날이면 없음), 다른 달은 첫 근무일 @param {YearMonth} view */
function firstDay(view, holidays) {
  const today = todayKey();
  if (monthIndex(view) === monthIndex(thisMonth())) return isBusinessDay(today, holidays) ? today : undefined;
  return monthKeys(view.year, view.month).find((key) => isBusinessDay(key, holidays));
}

function selectFirst() {
  if (!moved) {
    selectToday();
    return;
  }
  const first = firstDay(moved, loadHolidays());
  if (first) select(first);
}

/** 달을 밀 때 옆에 붙어 오는 달. 볼 수 있는 달이 아니면 null @param {number} delta */
function neighbor(delta) {
  const view = moved ?? thisMonth();
  const target = addMonths(view.year, view.month, delta);
  if (!inRange(target)) return null;
  const holidays = loadHolidays();
  const pane = Object.assign(document.createElement('div'), { className: 'calendar' });
  pane.append(...monthCells(target, {
    records: monthRecords(target.year, target.month, loadData().records, holidays),
    holidays, today: todayKey(), picked: firstDay(target, holidays),
  }));
  return pane;
}

/** 시트에 그 근무일을 띄운다. 실제로 바뀌면(저장 안 한 변경을 묻는 동안은 아직) 칸 테두리를 옮긴다 */
function select(key) {
  const holidays = loadHolidays();
  const { year, month } = parseKey(key);
  openSheet(key, {
    holidayName: holidays.get(key), isDDay: key === dDayKey(year, month, holidays), onChange: render, onShow: markSelected,
  });
}

/** @param {string|null} key */
function markSelected(key) {
  selected = key;
  for (const cell of $('calendar').querySelectorAll('.cell')) {
    cell.classList.toggle('picked', /** @type {HTMLElement} */ (cell).dataset.date === key);
  }
}

/** 처음엔 오늘을 띄운다. 오늘이 주말·휴일이면 입력 칸 대신 안내를 보인다 */
function selectToday() {
  const today = todayKey();
  if (isBusinessDay(today, loadHolidays())) {
    select(today);
    return;
  }
  markSelected(null);
  const { month, day } = parseKey(today);
  showSheetMessage(`오늘(${month}월 ${day}일)은 쉬는 날이에요. 달력에서 근무일을 누르면 입력할 수 있어요.`);
}

// 위젯에서 날짜를 누르면 시트에 그날을 띄운다 (화면이 작아 시트가 가려 있으면 보이게 내린다) (주말·휴일은 앱 달력처럼 열지 않는다)
onOpenDate((date) => {
  render();
  if (!isBusinessDay(date, loadHolidays())) return;
  const open = () => {
    select(date);
    $('sheet').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // 다른 달을 보던 중이면 누른 날짜의 달로 먼저 옮긴다
  if (monthIndex(parseKey(date)) === monthIndex(moved ?? thisMonth())) open();
  else goMonth(parseKey(date), open);
});

$('settings-open').addEventListener('click', () => openSettings({ onChange: render }));

// APK(Capacitor)에서는 앱 파일이 이미 APK 안에 있어 오프라인 캐시가 필요 없다
if ('serviceWorker' in navigator && !('Capacitor' in window)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // 등록 실패(예: http 원격 주소)해도 앱은 그대로 동작한다
  });
}

// 설정이나 창을 연 채 새로고침하면 그 표시가 history에 남는다. 처음엔 늘 달력 화면이므로 지운다 (남으면 설정이 뒤로가기로 닫히지 않는다)
if (history.state) history.replaceState(null, '');

initMonths({ onMove: goMonth });
initSwipe({ neighbor, onStep: step });
initYear({ onMove: goMonth, currentView: () => moved ?? thisMonth() });
initBackup({
  onReplace: () => {
    // 시트에 떠 있던 옛 기록을 버리고 이번 달부터 새로 그린다
    showSheetMessage('');
    selected = null;
    moved = null;
    render();
    selectFirst();
    refreshSettings();
  },
});
render();
selectToday();
initViewport();
initTips();
