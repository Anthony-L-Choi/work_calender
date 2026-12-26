// 연차 화면: 메인 요약 카드의 잔여 연차, 설정의 입사일 칸, 연차 계산 과정 창
import { fiscalYear, pad, parseKey, todayKey, viewRange } from './date.js';
import { BUILTIN_HOLIDAYS } from './holidays.js';
import { holidayMap } from './calc.js';
import { annualLeave, usedLeave } from './leave.js';
import { loadData, saveHireDate } from './store.js';
import { initDialog, openDialog } from './dialog.js';

const $ = (id) => document.getElementById(id);
const hireInput = /** @type {HTMLInputElement} */ ($('hire-date'));
const dialog = /** @type {HTMLDialogElement} */ ($('leave-dialog'));

const el = (tag, className, textContent = '') => Object.assign(document.createElement(tag), { className, textContent });
const daysText = (n) => `${n < 0 ? '−' : ''}${Math.abs(n)}일`;
const shortMonth = (key) => key.slice(2, 7).replace('-', '.');

function currentFiscalYear() {
  const { year, month } = parseKey(todayKey());
  return fiscalYear(year, month);
}

/** 그 연도의 발생·사용·잔여. 입사일이 없으면 null */
function balance(fy) {
  const data = loadData();
  if (!data.hireDate) return null;
  const grant = annualLeave(data.hireDate, fy);
  const used = usedLeave(fy, data.records, holidayMap(BUILTIN_HOLIDAYS, data.customHolidays));
  return { grant, used, left: grant.total - used };
}

/** 요약 카드 둘째 줄 오른쪽의 `연차 잔여 11일`. 누르면 계산 과정이 열린다. 입사일이 없거나 그 연도에 생기는 연차가 없으면 숨긴다 */
export function renderLeaveLine(fy) {
  const b = balance(fy);
  const line = $('leave-line');
  line.hidden = !b || (b.grant.total === 0 && b.used === 0);
  if (!b || line.hidden) return;
  line.title = `${fy}년도 ${b.grant.total}일 중 ${b.used}일 사용`;
  $('leave-line-left').textContent = `잔여 ${daysText(b.left)}`;
  $('leave-line-left').classList.toggle('minus', b.left < 0);
}

/** 설정의 연차 칸 */
export function renderLeavePanel() {
  const fy = currentFiscalYear();
  const b = balance(fy);
  hireInput.value = loadData().hireDate ?? '';
  $('hire-field').classList.toggle('empty', !hireInput.value);
  $('hire-error').textContent = '';
  $('leave-result').hidden = !b;
  if (!b) return;
  $('leave-total-label').textContent = `${fy}년도 발생`;
  $('leave-total').textContent = daysText(b.grant.total);
  $('leave-used').textContent = daysText(b.used);
  $('leave-left').textContent = daysText(b.left);
  $('leave-left').classList.toggle('minus', b.left < 0);
}

/** 그 연도 연차가 생긴 까닭 */
function reason({ monthly, base, prorated, years }) {
  const parts = [];
  if (prorated) parts.push(`첫해 비례분 ${base}일`);
  else if (base > 0) parts.push(`근속 ${years}년${base > 15 ? ` (15일 + ${base - 15}일)` : ''}`);
  if (monthly.length > 0) {
    parts.push(`월차 ${monthly.length}일 (${shortMonth(monthly[0])}~${shortMonth(monthly[monthly.length - 1])}, 한 달 채울 때마다 1일)`);
  }
  return parts.join(' + ') || '입사 전이에요';
}

function step(n, label, value) {
  const li = el('li', 'leave-step');
  const text = el('div', '');
  text.append(el('span', 'step-label', label), el('strong', '', value));
  li.append(el('span', 'step-no', String(n)), text);
  return li;
}

/** 비례분 계산 단계. 볼 수 있는 3년 안에 비례분을 받는 해가 없으면 숨긴다 */
function renderSteps(hireDate, years) {
  const fy = years.find((y) => annualLeave(hireDate, y).prorated);
  $('leave-steps-box').hidden = fy === undefined;
  if (fy === undefined) return;
  const { workedDays, base } = annualLeave(hireDate, fy);
  const exact = (15 * workedDays) / 365;
  $('leave-steps-title').textContent = `${fy}년도 첫해 비례분`;
  $('leave-steps').replaceChildren(
    step(1, `재직일수 (${hireDate.replaceAll('-', '.')} ~ ${fy}.02 말일)`, `${workedDays}일`),
    step(2, `15일 × ${workedDays} ÷ 365`, `${Number(exact.toFixed(2))}일`),
    step(3, '소수는 1일 단위로 올림 (최대 15일)', `${base}일`),
  );
}

function openDetail() {
  const { hireDate } = loadData();
  if (!hireDate) return;
  const first = viewRange(todayKey()).min.year;
  const years = [first, first + 1, first + 2];
  $('leave-basis').textContent = `입사 ${hireDate.replaceAll('-', '.')} · 회계연도 기준(매년 3월 1일)`;
  renderSteps(hireDate, years);
  const now = currentFiscalYear();
  $('leave-years').replaceChildren(...years.map((fy) => {
    const li = el('li', fy === now ? 'leave-year now' : 'leave-year');
    const b = balance(fy);
    if (!b) return li;
    const head = el('div', 'leave-year-head');
    head.append(
      el('strong', '', `${fy}년도`),
      el('span', 'leave-year-period', `${pad(fy % 100)}.03~${pad((fy + 1) % 100)}.02`),
      el('span', '', `${b.grant.total}일 − ${b.used}일 = `),
      el('strong', b.left < 0 ? 'left minus' : 'left', daysText(b.left)),
    );
    li.append(head, el('p', '', reason(b.grant)));
    return li;
  }));
  openDialog(dialog);
}

/** @param {{onChange: () => void}} options 입사일이 바뀌면 메인 화면을 다시 그린다 */
export function initLeave({ onChange }) {
  initDialog(dialog);
  $('leave-line').addEventListener('click', openDetail);
  $('leave-detail').addEventListener('click', openDetail);
  hireInput.min = '1960-01-01';
  hireInput.addEventListener('change', () => {
    const { max } = viewRange(todayKey());
    const value = hireInput.value;
    // 날짜를 치는 중이거나(연도 0002 등) 범위 밖이면 저장하지 않는다. 비우면 연차 계산을 끈다
    if (hireInput.validity.badInput || (value && (value < hireInput.min || value >= `${max.year}-03-01`))) {
      $('hire-error').textContent = '입사일을 다시 확인해 주세요';
      return;
    }
    saveHireDate(value || null);
    renderLeavePanel();
    onChange();
  });
}
