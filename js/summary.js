// 요약 카드: 필수·근무일수와 그 연도에 쓴 연차 한 줄, 다섯 칸. 지난달은 끝난 결과를, 이번 달과 앞으로 올 달은 남은 날을 보여준다
import { formatLeave, formatMinutes, formatSignedMinutes } from './date.js';
import { tipContent, updateTips } from './tips.js';

const $ = (id) => document.getElementById(id);
const stats = /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll('.stat')]);

const PAST = ['final', 'filled', 'annual', 'vacation', 'entered'];
const NOW = ['current', 'today', 'overtime', 'open', 'average'];

/** 초과 근무: 양수는 +파랑, 음수는 −빨강, 0은 기본색, 값이 없으면(지난 근무일 없음) — */
function signed(minutes) {
  if (minutes === null) return { text: '—', tone: '' };
  return { text: formatSignedMinutes(minutes), tone: minutes > 0 ? 'plus' : minutes < 0 ? 'minus' : '' };
}

const days = (n) => ({ text: `${n}일`, tone: '' });
const hours = (minutes) => ({ text: minutes === null ? '—' : formatMinutes(minutes), tone: '' });

/** @param {string} key @param {Record<string, any>} s */
function statValue(key, s) {
  switch (key) {
    case 'current': return signed(s.currentOvertimeMinutes);
    case 'today': return signed(s.todayOvertimeMinutes);
    case 'overtime':
    case 'final': return signed(s.overtimeMinutes);
    // 미입력일: 남은 근무일 중 수정 안 한 날. 하루 평균은 이 날들에만 나눈다
    case 'open': return days(s.openDays);
    case 'average': return hours(s.dailyAverage);
    case 'filled': return hours(s.filledMinutes);
    case 'annual': return { text: formatLeave(s.annualMinutes, '개', 'h'), tone: '' };
    case 'vacation': return { text: formatLeave(s.vacationMinutes, '일', 'h'), tone: '' };
    default: return days(s.enteredDays);
  }
}

/**
 * @param {Record<string, any>} s monthSummary 결과
 * @param {{annualMinutes: number}} year 보고 있는 달이 속한 연도의 합계 (yearSummary의 total)
 */
export function renderSummary(s, year) {
  $('leave-line-total').textContent = formatLeave(year.annualMinutes, '개');
  $('sum-days').textContent = `필수 ${formatMinutes(s.requiredMinutes)} · 근무 ${s.businessDays}일`
    + (s.phase === 'now' ? ` · 남은 ${s.remainingDays}일` : '')
    + (s.enteredDays === 0 && s.phase !== 'now' ? ' · 모두 기본값' : '');
  const keys = s.phase === 'past' ? PAST : NOW;
  stats.forEach((button, i) => {
    const { text, tone } = statValue(keys[i], s);
    button.dataset.tip = keys[i];
    button.children[0].textContent = tipContent(keys[i], s).title;
    button.children[1].textContent = text;
    button.children[1].className = `stat-value ${tone}`;
  });
  updateTips(s);
}
