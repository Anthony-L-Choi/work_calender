// 설정 화면: 연차(leave-view.js), 백업(backup-view.js), 사용자 휴일. 라우터 없이 섹션 show/hide로 전환한다.
// 내장 공휴일은 항상 휴일로 계산하므로 고르지 않고, 데이터가 들어 있는 기간만 알려준다
import { addCustomHoliday, loadData, removeCustomHoliday } from './store.js';
import { daysInMonth, monthIndex, pad, parseKey, toKey, todayKey, viewRange } from './date.js';
import { HOLIDAY_RANGE } from './holidays.js';
import { renderLeavePanel } from './leave-view.js';
import { renderBackupPanel } from './backup-view.js';

const $ = (id) => document.getElementById(id);
const dateInput = /** @type {HTMLInputElement} */ ($('custom-date'));
const nameInput = /** @type {HTMLInputElement} */ ($('custom-name'));
const yearSelect = /** @type {HTMLSelectElement} */ ($('custom-year'));
const monthSelect = /** @type {HTMLSelectElement} */ ($('custom-month'));
const daySelect = /** @type {HTMLSelectElement} */ ($('custom-day'));

/** @param {HTMLSelectElement} select @param {number} from @param {number} to @param {string} unit */
function fillOptions(select, from, to, unit) {
  const keep = select.value;
  select.replaceChildren();
  for (let n = from; n <= to; n += 1) select.add(new Option(`${n}${unit}`, String(n)));
  select.value = keep;
}

/** 고른 연·월의 일수에 맞춰 일 목록을 다시 채운다. 고른 일이 없으면 마지막 날로 맞춘다 */
function fillDays() {
  const last = daysInMonth(Number(yearSelect.value), Number(monthSelect.value));
  const day = Math.min(Number(daySelect.value) || 1, last);
  fillOptions(daySelect, 1, last, '일');
  daySelect.value = String(day);
}

/** 드롭다운 값으로 'YYYY-MM-DD'를 만든다 */
function selectedDate() {
  return toKey(Number(yearSelect.value), Number(monthSelect.value), Number(daySelect.value));
}

/** 연도는 볼 수 있는 3년(3월~2월)이 걸친 해만 고른다. 달력 창도 같은 범위로 막는다 */
function setDate(key) {
  const { min, max } = viewRange(todayKey());
  fillOptions(yearSelect, min.year, max.year, '년');
  dateInput.min = toKey(min.year, 1, 1);
  dateInput.max = toKey(max.year, 12, 31);
  const { year, month, day } = parseKey(key);
  yearSelect.value = String(Math.min(Math.max(year, min.year), max.year));
  monthSelect.value = String(month);
  fillDays();
  daySelect.value = String(Math.min(day, daySelect.options.length));
  dateInput.value = selectedDate();
}

fillOptions(monthSelect, 1, 12, '월');
for (const select of [yearSelect, monthSelect, daySelect]) {
  select.addEventListener('change', () => {
    fillDays();
    dateInput.value = selectedDate();
  });
}
// 달력에서 고르면 드롭다운도 바꾼다. PC 브라우저는 칸을 눌러도 창이 안 열리므로 직접 연다
dateInput.addEventListener('change', () => {
  if (dateInput.value) setDate(dateInput.value);
});
dateInput.addEventListener('click', () => {
  try {
    dateInput.showPicker();
  } catch {
    // showPicker가 없거나 막히면 브라우저 기본 동작에 맡긴다
  }
});

/** @type {{onChange: () => void} | null} */
let current = null;

function item(text, control) {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('span'), { textContent: text }), control);
  return li;
}

function render() {
  if (!current) return;
  const data = loadData();

  $('custom-list').replaceChildren(...data.customHolidays.map((h) => {
    const del = Object.assign(document.createElement('button'), { type: 'button', textContent: '삭제' });
    del.className = 'danger';
    del.addEventListener('click', () => changed(() => removeCustomHoliday(h.date)));
    return item(`${h.date} ${h.name}`, del);
  }));
  if (data.customHolidays.length === 0) {
    $('custom-list').append(Object.assign(document.createElement('li'), { className: 'empty', textContent: '없음' }));
  }
}

/** 내장 공휴일이 들어 있는 기간. 볼 수 있는 달보다 짧으면 경고로 바꾼다 */
function renderHolidayRange() {
  const label = (m) => `${m.year}.${pad(m.month)}`;
  const { min, max } = HOLIDAY_RANGE;
  const range = viewRange(todayKey());
  const short = monthIndex(range.min) < monthIndex(min) || monthIndex(range.max) > monthIndex(max);
  const note = $('holiday-range');
  note.classList.toggle('warn', short);
  note.textContent = `내장 공휴일: ${label(min)} ~ ${label(max)}`
    + (short ? ' — 이 기간 밖의 달에는 공휴일이 없어요. 앱을 업데이트하거나 사용자 휴일로 넣어 주세요.' : '');
}

/** 저장 데이터가 바뀐 뒤 설정 화면을 다시 그린다 */
export function refreshSettings() {
  render();
  renderLeavePanel();
}

function changed(action) {
  action();
  refreshSettings();
  current?.onChange();
}

function show(settings) {
  $('settings').hidden = !settings;
  $('home').hidden = settings;
  $('topbar').hidden = !settings;
  window.scrollTo(0, 0);
}

/** @param {{onChange: () => void}} options */
export function openSettings({ onChange }) {
  current = { onChange };
  $('custom-error').textContent = '';
  setDate(todayKey());
  refreshSettings();
  renderHolidayRange();
  renderBackupPanel();
  show(true);
  // 휴대폰 뒤로가기(APK는 MainActivity가 웹 뒤로가기로 넘긴다)로 달력에 돌아오도록 기록을 하나 쌓는다
  history.pushState({ settings: true }, '');
}

function closeSettings() {
  show(false);
  current = null;
}

// ← 버튼은 쌓은 기록을 되돌려 뒤로가기와 같은 길로 닫는다
$('settings-back').addEventListener('click', () => {
  if (history.state?.settings) history.back();
  else closeSettings();
});

// 설정 위에 뜬 창을 닫은 뒤로가기면(아직 settings 기록에 있으면) 설정은 그대로 둔다
window.addEventListener('popstate', () => {
  if (!$('settings').hidden && !history.state?.settings) closeSettings();
});

$('custom-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const date = selectedDate();
  const name = nameInput.value.trim();
  if (!name) {
    $('custom-error').textContent = '이름을 입력하세요';
    return;
  }
  $('custom-error').textContent = '';
  changed(() => addCustomHoliday(date, name));
  nameInput.value = '';
});
