// 달 넘기기 움직임: 달력을 옆으로 밀면 손가락을 따라 움직이고 옆 달이 붙어 온다.
// 3분의 1 넘게 밀거나 빠르게 튕기고 놓으면 넘어가고, 아니면 제자리로 돌아온다. 더 갈 달이 없으면 조금만 끌려온다.
// ◀ ▶처럼 밀지 않고 달을 바꿀 때도 같은 방향으로 미끄러진다

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const stage = $('calendar-stage');
const calendar = $('calendar');

/** 이만큼(px) 움직이면 옆으로 미는지 위아래로 스크롤하는지 정한다 */
const SLOP = 6;
/** 놓았을 때 화면 폭의 이 비율을 넘게 밀었으면 넘긴다 */
const PASS_RATIO = 1 / 3;
/** 이보다 빠르게(px/ms) 튕기면 짧게 밀어도 넘긴다 */
const FLICK_SPEED = 0.35;
/** 속도를 재는 구간(ms) */
const SPEED_WINDOW = 100;
/** 더 갈 달이 없을 때 끌려오는 최대 거리(px) */
const EDGE_MAX = 60;
const DURATION = 260;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

/** @typedef {{neighbor: (delta: number) => HTMLElement|null, onStep: (delta: number) => void}} SwipeOptions */
/** @type {SwipeOptions} */
let options = { neighbor: () => null, onStep: () => {} };

/** 달력이 제자리에서 벗어난 거리(px) */
let x = 0;
/** 달력 옆에 붙어 함께 움직이는 달. sideDir은 붙은 쪽(1 오른쪽, -1 왼쪽) */
let side = /** @type {HTMLElement|null} */ (null);
let sideDir = 0;
/** 움직이는 중이면 바로 끝내는 함수 */
let finish = /** @type {(() => void)|null} */ (null);
/** 밀다가 놓아 달을 넘기는 중. 이때는 '애니메이션 줄이기'여도 놓은 자리에서 이어서 움직인다 */
let released = false;
/** @type {{x: number, y: number, dx: number, locked: boolean, log: [number, number][]}|null} */
let drag = null;

function place(px) {
  x = px;
  calendar.style.transform = px ? `translate3d(${px}px, 0, 0)` : '';
  if (side) side.style.transform = `translate3d(${px + sideDir * stage.clientWidth}px, 0, 0)`;
}

/** @param {HTMLElement|null} pane @param {number} dir */
function setSide(pane, dir) {
  side?.remove();
  side = pane;
  sideDir = dir;
  if (!pane) return;
  // 보이기만 하고 누르거나 읽히지 않는다
  pane.inert = true;
  pane.setAttribute('aria-hidden', 'true');
  pane.classList.add('side');
  stage.append(pane);
}

/** 달력을 제자리로 미끄러뜨린다. 끝나기 전에 다시 밀거나 달을 바꾸면 finish로 바로 끝낸다 */
function settle() {
  const from = x;
  const time = Math.max(160, DURATION * Math.min(1, Math.abs(from) / stage.clientWidth + 0.2));
  let raf = 0;
  let start = -1;
  finish = () => {
    cancelAnimationFrame(raf);
    finish = null;
    setSide(null, 0);
    place(0);
  };
  const frame = (now) => {
    if (start < 0) start = now;
    const t = Math.min(1, (now - start) / time);
    place(from * (1 - t) ** 3);
    if (t < 1) raf = requestAnimationFrame(frame);
    else finish?.();
  };
  raf = requestAnimationFrame(frame);
}

/** 월 제목·요약 숫자·시트는 움직이지 않고 새 달 값이 부드럽게 나타난다 */
function fadeIn() {
  for (const el of document.querySelectorAll('#month-pick, .summary-sub, .summary-grid, #sheet-form')) {
    el.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }
}

/**
 * update로 달력을 새 달로 다시 그리고, 지금 자리에서 이어서 그 달이 들어오게 한다
 * @param {number} delta 1 다음 달 쪽, -1 이전 달 쪽, 0 그 자리에서 다시 그리기
 * @param {() => void} update
 */
export function slide(delta, update) {
  finish?.();
  if (!delta || (reduced.matches && !released)) {
    setSide(null, 0);
    place(0);
    update();
    return;
  }
  const from = x;
  const old = /** @type {HTMLElement} */ (calendar.cloneNode(true));
  old.removeAttribute('id');
  update();
  setSide(old, -delta);
  place(from + delta * stage.clientWidth);
  settle();
  fadeIn();
}

function onStart(event) {
  if (event.touches.length > 1) {
    onCancel();
    return;
  }
  finish?.();
  const { clientX, clientY } = event.touches[0];
  drag = { x: clientX, y: clientY, dx: 0, locked: false, log: [[event.timeStamp, clientX]] };
}

function onMove(event) {
  if (!drag) return;
  const { clientX, clientY } = event.touches[0];
  const dx = clientX - drag.x;
  const dy = clientY - drag.y;
  if (!drag.locked) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
    if (Math.abs(dx) <= Math.abs(dy)) {
      drag = null;
      return;
    }
    drag.locked = true;
  }
  drag.dx = dx;
  drag.log = [...drag.log.filter(([time]) => event.timeStamp - time < SPEED_WINDOW), [event.timeStamp, clientX]];
  const dir = dx < 0 ? 1 : -1;
  if (dir !== sideDir) setSide(options.neighbor(dir), dir);
  place(side ? dx : Math.sign(dx) * EDGE_MAX * (1 - Math.exp(-Math.abs(dx) / 140)));
}

function onEnd(event) {
  if (!drag) return;
  const { dx, locked, log } = drag;
  drag = null;
  if (!locked) return;
  const dir = dx < 0 ? 1 : -1;
  const [time, startX] = log[0];
  const elapsed = event.timeStamp - time;
  // 멈췄다가 놓으면 마지막 움직임이 오래되어 속도로 넘기지 않는다
  const speed = elapsed > 0 && elapsed < SPEED_WINDOW * 1.5 ? (log[log.length - 1][1] - startX) / elapsed : 0;
  const pass = Math.abs(speed) > FLICK_SPEED ? Math.sign(speed) === -dir : Math.abs(dx) > stage.clientWidth * PASS_RATIO;
  if (side && pass) {
    released = true;
    options.onStep(dir);
    released = false;
  }
  // 넘기지 않았거나, 저장하지 않은 변경을 시트가 먼저 묻는 동안에는 제자리로 돌아온다
  if (!finish) settle();
}

function onCancel() {
  drag = null;
  if (!finish && x) settle();
}

/** @param {SwipeOptions} o neighbor는 옆에 붙일 달(더 갈 수 없으면 null), onStep은 그쪽 달로 옮기기 */
export function initSwipe(o) {
  options = o;
  stage.addEventListener('touchstart', onStart, { passive: true });
  stage.addEventListener('touchmove', onMove, { passive: true });
  stage.addEventListener('touchend', onEnd);
  stage.addEventListener('touchcancel', onCancel);
}
