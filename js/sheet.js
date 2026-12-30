// 달력 아래에 늘 두는 날짜 입력 시트: 날짜 바꾸기, 기존 기록 채우기, 연차·휴가, 기본값, 지난달 잠금, 지금 시각, 검증, 저장
import { parseKey, weekdayOf, minutesToTime, normalizeTime, nowTime, timeToMinutes, todayKey } from './date.js';
import { LEAVE_LABELS, defaultTimes, isDayOff, leaveMinutesOf, requiredEndMinutes } from './calc.js';
import { getRecord, saveRecord } from './store.js';
import { validateRecord } from './validate.js';
import { currentText, initTimeInputs } from './time-input.js';
import { initLeavePicker, openLeavePicker } from './leave-picker.js';
import { renderHint } from './sheet-hint.js';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const $ = (id) => document.getElementById(id);
const sheet = $('sheet');
const form = /** @type {HTMLFormElement} */ ($('sheet-form'));
const startInput = /** @type {HTMLInputElement} */ ($('in-start'));
const endInput = /** @type {HTMLInputElement} */ ($('in-end'));
const excludeInput = /** @type {HTMLInputElement} */ ($('in-exclude'));
const leaveButton = /** @type {HTMLButtonElement} */ ($('btn-leave'));
const saveButton = /** @type {HTMLButtonElement} */ ($('btn-save'));
const timeInputs = [startInput, endInput, excludeInput];
const nowButtons = /** @type {HTMLButtonElement[]} */ ([...sheet.querySelectorAll('.now-btn')]);

/** @typedef {{holidayName?: string, isDDay?: boolean, onChange: () => void, onShow?: (date: string) => void}} SheetOptions */

/** @type {{date: string, isDDay: boolean, onChange: () => void} | null} */
let current = null;
/** 불러오거나 저장한 직후의 칸 값. 지금 값과 다르면 저장하지 않은 변경이 있다 */
let loaded = '';
/** 저장하지 않은 변경이 있을 때 하려던 일(다른 날짜 띄우기, 달 옮기기). [저장]이나 [버리기]를 고르면 한다 */
let pending = /** @type {(() => void) | null} */ (null);
let savedTimer = 0;
/** 잠금을 푼 지난달 'YYYY-MM'. 다른 달의 날짜를 띄우면 다시 잠근다 */
let unlockedMonth = '';
/** 고른 연차·휴가·D-Day와 쓴 시간(분). 없으면 leave가 null @typedef {{leave: string|null, leaveMinutes: number|null}} Leave */
const NO_LEAVE = /** @type {Leave} */ ({ leave: null, leaveMinutes: null });
let chosen = NO_LEAVE;

function readForm() {
  return { start: startInput.value, end: endInput.value, exclude: excludeInput.value, ...chosen };
}

/** 비교용 칸 값. 칸을 눌러 비운 동안에는 원래 값을, '930'처럼 친 값은 '09:30'으로 본다 */
function snapshot() {
  const value = (el) => normalizeTime(currentText(el)) || currentText(el);
  return JSON.stringify([value(startInput), value(endInput), value(excludeInput), chosen.leave, leaveMinutesOf(chosen)]);
}

function showErrors(errors) {
  for (const el of form.querySelectorAll('[data-error-for]')) {
    const field = /** @type {HTMLElement} */ (el).dataset.errorFor;
    el.textContent = errors[field] ?? '';
  }
}

/** 세 칸 아래 안내: 자동으로 빠지는 휴게와 그날 근무시간. 하루를 쉬는 날이거나 시각을 읽을 수 없으면 비운다 */
function updateHint() {
  const start = normalizeTime(currentText(startInput));
  const end = normalizeTime(currentText(endInput));
  const exclude = timeToMinutes(normalizeTime(currentText(excludeInput)) || '00:00');
  $('sheet-hint').hidden = Boolean(isDayOff(chosen) || !start || !end || exclude === null);
  if (start && end && exclude !== null) renderHint({ start, end, excludeMinutes: exclude, ...chosen });
}

/** 저장 버튼: 고친 값이 있을 때만 켠다 (기록이 없는 날은 저장하지 않아도 기본값으로 계산한다). 다시 고치면 '저장됨'을 바로 내린다 */
function updateSaveButton() {
  saveButton.disabled = !current || snapshot() === loaded;
  if (!saveButton.disabled) saveButton.classList.remove('saved');
}

/** 지난달은 정산이 끝나 실수로 바뀌지 않게 잠근다. [잠금 풀기]를 누르면 그 달만 푼다 */
function isLocked() {
  const month = current?.date.slice(0, 7) ?? '';
  return month < todayKey().slice(0, 7) && month !== unlockedMonth;
}

/** 하루를 쉬면(하루 연차·휴가, D-Day) 근무 시각 칸을 비우고 막는다. 잠긴 달은 모든 칸을 막는다 */
function syncLeave() {
  const off = isDayOff(chosen);
  const hours = off ? '' : ` ${leaveMinutesOf(chosen) / 60}시간`;
  $('btn-leave-text').textContent = chosen.leave ? LEAVE_LABELS[chosen.leave] + hours : '연차·휴가';
  leaveButton.classList.toggle('on', chosen.leave !== null);
  if (off) {
    startInput.value = '';
    endInput.value = '';
    excludeInput.value = '';
  }
  const locked = isLocked();
  for (const input of timeInputs) input.disabled = off || locked;
  leaveButton.disabled = locked;
  sheet.classList.toggle('locked', locked);
  // [지금]은 오늘 날짜에서만 보인다
  const isToday = current?.date === todayKey();
  sheet.classList.toggle('is-today', isToday);
  for (const button of nowButtons) button.disabled = off || !isToday;
}

/**
 * 시트에 그 날짜를 띄운다 (주말·휴일 칸은 달력에서 누를 수 없다).
 * 저장하지 않은 변경이 있으면 바로 바꾸지 않고 [저장]·[버리기]를 묻는다
 * @param {string} date
 * @param {SheetOptions} options
 */
export function openSheet(date, options) {
  if (current?.date === date) return;
  leaveSheet(() => load(date, options));
}

/** 지금 날짜를 떠나 next를 한다. 저장하지 않은 변경이 있으면 [저장]·[버리기]를 먼저 묻는다 */
export function leaveSheet(next) {
  if (!current || snapshot() === loaded) {
    next();
    return;
  }
  pending = next;
  $('sheet-pending').hidden = false;
  sheet.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** @param {string} date @param {SheetOptions} options */
function load(date, { holidayName, isDDay = false, onChange, onShow }) {
  current = { date, isDDay, onChange };
  if (date.slice(0, 7) !== unlockedMonth) unlockedMonth = '';
  pending = null;
  $('sheet-pending').hidden = true;
  $('sheet-empty').hidden = true;
  form.hidden = false;
  const { month, day } = parseKey(date);
  const suffix = holidayName ? ` · ${holidayName}` : '';
  $('sheet-title').textContent = `${month}월 ${day}일 (${WEEKDAYS[weekdayOf(date)]})${suffix}`;

  const record = getRecord(date);
  if (record) {
    startInput.value = record.start ?? '';
    endInput.value = record.end ?? '';
    excludeInput.value = record.excludeMinutes ? minutesToTime(record.excludeMinutes) : '';
    chosen = record.leave ? { leave: record.leave, leaveMinutes: leaveMinutesOf(record) || null } : NO_LEAVE;
    syncLeave();
  } else {
    fillDefaults();
  }
  showErrors({});
  updateHint();
  loaded = snapshot();
  updateSaveButton();
  onShow?.(date);
}

/** 띄울 근무일이 없을 때(오늘이 주말·휴일) 입력 칸 대신 안내 글만 보인다 */
export function showSheetMessage(text) {
  current = null;
  pending = null;
  form.hidden = true;
  const empty = $('sheet-empty');
  empty.hidden = false;
  empty.textContent = text;
}

/**
 * 기본값으로 채운다: 출근 08:00, 제외 00:00, 퇴근은 하루 8시간을 채우는 시각(휴게 1h 포함 17:00). 연차·휴가는 푼다.
 * 그 달 D-Day는 기본값이 D-Day다
 */
function fillDefaults() {
  chosen = current?.isDDay ? { leave: 'dday', leaveMinutes: null } : NO_LEAVE;
  if (!chosen.leave) fillDefaultTimes();
  syncLeave();
}

function fillDefaultTimes() {
  const times = defaultTimes();
  startInput.value = times.start;
  endInput.value = times.end;
  excludeInput.value = minutesToTime(times.excludeMinutes);
}

/**
 * 연차·휴가를 고르거나 푼다. 쉬는 날이었으면 기본 시각을 채우고, 퇴근이 자동으로 채운 시각 그대로면
 * 쓴 시간만큼 줄인 근무시간에 맞춘다 (2시간 → 14:30). 직접 넣은 퇴근 시각은 바꾸지 않는다
 * @param {Leave} next
 */
function chooseLeave(next) {
  if (isDayOff(chosen)) fillDefaultTimes();
  const start = timeToMinutes(normalizeTime(startInput.value));
  const exclude = timeToMinutes(normalizeTime(excludeInput.value)) ?? 0;
  const autoEnd = (leave) => minutesToTime(requiredEndMinutes(start ?? 0, exclude, leaveMinutesOf(leave)));
  const isAuto = isDayOff(chosen) || endInput.value === autoEnd(chosen);
  chosen = next;
  syncLeave();
  if (!isDayOff(next) && start !== null && isAuto) endInput.value = autoEnd(next);
  showErrors({});
  updateHint();
  updateSaveButton();
}

initLeavePicker(chooseLeave);
leaveButton.addEventListener('click', () => {
  if (!current) return;
  // D-Day는 그 달 D-Day에서만 고른다. 예전에 D-Day로 저장한 날도 다시 고를 수 있게 보인다
  const showDDay = current.isDDay || chosen.leave === 'dday' || getRecord(current.date)?.leave === 'dday';
  openLeavePicker({ date: current.date, showDDay, leave: chosen.leave, minutes: leaveMinutesOf(chosen) });
});

form.addEventListener('input', () => {
  updateHint();
  updateSaveButton();
});

initTimeInputs(timeInputs, {
  onLeave: () => {
    updateHint();
    updateSaveButton();
  },
  onDone: save,
});

// [지금]: 누른 칸에 현재 시각을 넣는다. 저장은 하지 않는다
nowButtons.forEach((button, i) => button.addEventListener('click', () => {
  // 앱을 켜 둔 채 자정이 지났으면 이 날짜는 더 이상 오늘이 아니다
  if (current?.date !== todayKey()) {
    syncLeave();
    return;
  }
  timeInputs[i].value = nowTime();
  showErrors({});
  updateHint();
  updateSaveButton();
}));

$('btn-unlock').addEventListener('click', () => {
  unlockedMonth = current?.date.slice(0, 7) ?? '';
  syncLeave();
});

/** 검증을 통과하면 저장하고 요약·달력을 다시 그린다. 시트는 닫지 않는다 */
function save() {
  if (!current || saveButton.disabled) return false;
  const input = readForm();
  const errors = validateRecord(input);
  showErrors(errors);
  if (Object.keys(errors).length > 0) return false;
  saveRecord({
    date: current.date,
    start: normalizeTime(input.start) || null,
    end: normalizeTime(input.end) || null,
    // 하루를 쉬는 날은 근무 시각이 없으므로 제외 시간도 null로 둔다
    excludeMinutes: isDayOff(input) ? null : (timeToMinutes(normalizeTime(input.exclude)) ?? 0),
    leave: input.leave,
    leaveMinutes: input.leaveMinutes,
  });
  loaded = snapshot();
  current.onChange();
  // 버튼을 끄고 잠깐 '저장됨'을 보인다
  updateSaveButton();
  saveButton.classList.add('saved');
  clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => { saveButton.classList.remove('saved'); }, 1200);
  return true;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  save();
});

// 기본값 버튼: 칸만 다시 채우고 저장은 하지 않는다 (저장을 눌러야 반영)
$('btn-reset').addEventListener('click', () => {
  fillDefaults();
  showErrors({});
  updateHint();
  updateSaveButton();
});

/** 묻는 줄을 먼저 치운다. 남아 있는 채로 달을 다시 그리면 화면 높이를 그 줄만큼 길게 잰다 */
function takePending() {
  const next = pending;
  pending = null;
  $('sheet-pending').hidden = true;
  return next;
}

// 저장하지 않은 변경 묻기: [저장]은 저장에 성공하면 하려던 일로, 실패하면 오류를 보이고 지금 날짜에 머문다
$('pending-save').addEventListener('click', () => {
  const next = takePending();
  if (save()) next?.();
});

// [버리기]: 고친 값을 버리고 하려던 일을 한다
$('pending-discard').addEventListener('click', () => {
  const next = takePending();
  current = null;
  next?.();
});
