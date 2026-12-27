// 키보드가 열리고 닫힐 때 입력 시트만 부드럽게 옮긴다.
// 메인 화면 높이(--app-height)와 화면 위치는 키보드가 닫혀 있을 때 그대로 두고, 키보드가 열리면
// 입력 시트만 0.3초 동안 키보드 위로 올려 달력 아래쪽에 겹친다. 닫히면 반대로 제자리로 내린다.
// 시트 시각 칸을 누르는 순간(키보드가 뜨기 전) 지난번 키보드 높이로 미리 올리기 시작해,
// 키보드가 칸을 가려 브라우저가 화면을 툭 스크롤하는 일(깜빡임)이 없고, 시스템 애니메이션을 꺼 키보드가 바로 떠도 함께 움직인다.
// 실제 화면 크기가 바뀌면 그 값으로 이어서 맞춘다. 시트가 올라가 있는 동안은 메인 화면을 고정해 브라우저가 창을 스크롤하지 못하게 한다

const DURATION = 300;
/** 화면 높이가 이만큼 넘게 줄면 키보드가 열린 것으로 본다 */
const KEYBOARD_MIN = 120;
/** 키보드를 아직 본 적이 없을 때 어림하는 키보드 높이 (화면 높이에 대한 비율) */
const KEYBOARD_GUESS = 0.45;
/** 올린 시트와 키보드(또는 화면 위 끝) 사이 간격 */
const GAP = 8;
const INPUTS = '#sheet input[inputmode="numeric"]';

const root = document.documentElement;
const home = /** @type {HTMLElement} */ (document.getElementById('home'));
const calendar = /** @type {HTMLElement} */ (document.getElementById('calendar'));
const sheet = /** @type {HTMLElement} */ (document.getElementById('sheet'));
// 내비게이션 바 높이(--inset-bottom)를 재는 보이지 않는 막대
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:var(--inset-bottom);visibility:hidden;pointer-events:none';
document.body.append(probe);

/** 지금 시트를 올린 만큼(px) */
let lift = 0;
/** 메인 화면을 고정해 둔 창 스크롤 위치 (고정하지 않았으면 -1) */
let lockY = -1;
let anim = 0;
let guard = 0;
let revert = 0;
let fullWidth = 0;
let fullHeight = 0;
let navInset = 0;
let keyboardHeight = 0;

const keyboardOpen = () => window.innerHeight < fullHeight - KEYBOARD_MIN;
const isInput = (el) => el instanceof HTMLElement && el.matches(INPUTS);

/** 달력 칸이 최소 높이(--cell-min)일 때의 메인 화면 높이. 화면이 이보다 작으면 나머지는 스크롤된다 */
function minHomeHeight() {
  const style = getComputedStyle(calendar);
  const rows = Math.ceil(calendar.children.length / 7);
  const calMin = rows * parseFloat(style.getPropertyValue('--cell-min')) + (rows - 1) * parseFloat(style.rowGap);
  return home.offsetHeight - calendar.offsetHeight + calMin;
}

/**
 * 키보드가 닫혀 있을 때 높이와 아래 여백을 정한다. 키보드가 열려도 이 값을 그대로 둬 화면이 줄거나 튀지 않게 한다
 * (키보드가 열리면 내비게이션 바 여백이 0이 된다). 달을 옮겨 달력의 주 수가 바뀌었을 때도 부른다
 */
export function syncSize() {
  if (!fullHeight || keyboardOpen()) return;
  navInset = Math.max(navInset, probe.offsetHeight);
  root.style.setProperty('--home-inset', `${navInset}px`);
  root.style.setProperty('--app-height', `${Math.max(fullHeight, minHomeHeight())}px`);
}

/**
 * 시트를 올리는 동안 메인 화면을 지금 자리에 고정(position: fixed)해 창에 스크롤할 거리를 없앤다.
 * 그냥 두면 키보드가 열릴 때 브라우저가 입력 칸을 보이게 하려고 창을 스크롤해, 달력이 올라갔다 돌아오는 게 보인다
 */
function lock() {
  if (lockY >= 0) return;
  lockY = window.scrollY;
  Object.assign(home.style, { position: 'fixed', top: `${-lockY}px`, left: '0', right: '0' });
}

function unlock() {
  if (lockY < 0) return;
  Object.assign(home.style, { position: '', top: '', left: '', right: '' });
  window.scrollTo(0, lockY);
  lockY = -1;
}

function draw(y) {
  lift = y;
  sheet.style.transform = y ? `translateY(${-y}px)` : '';
  sheet.classList.toggle('lifted', y > 0);
}

/**
 * 보이는 높이가 vh일 때 시트를 올릴 만큼.
 * 키보드가 열려 시트 칸에 입력 중이면 시트 아래 끝을 키보드 바로 위에 두되, 화면이 아주 낮으면 입력 칸이 위로 잘리지 않게 한다
 * @param {number} vh @param {boolean} keyboard
 */
function target(vh, keyboard) {
  const el = document.activeElement;
  if (!keyboard || !el || !isInput(el)) return 0;
  const bottom = sheet.getBoundingClientRect().bottom + lift;
  const top = el.getBoundingClientRect().top + lift;
  return Math.max(0, Math.min(bottom - (vh - GAP), top - GAP));
}

/** 지금 높이에서 (보이는 높이 vh에 맞춘) 목표 높이로 0.3초 동안 옮긴다. 움직이는 중이면 그 자리에서 이어 간다 */
function animate(vh, keyboard) {
  const from = lift;
  cancelAnimationFrame(anim);
  anim = 0;
  if (keyboard && !home.hidden) lock();
  const to = target(vh, keyboard);
  if (home.hidden || to === from) {
    finish(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / DURATION);
    const e = t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2;
    draw(from + (to - from) * e);
    if (t < 1) anim = requestAnimationFrame(step);
    else finish(to);
  };
  anim = requestAnimationFrame(step);
  // 화면이 가려져 프레임이 멈춰도 끝 높이로 맞춘다
  clearTimeout(guard);
  guard = window.setTimeout(() => {
    if (anim) finish(to);
  }, DURATION + 200);
}

function finish(y) {
  cancelAnimationFrame(anim);
  anim = 0;
  draw(y);
  if (!y) unlock();
}

function onResize() {
  if (window.innerWidth !== fullWidth) {
    fullWidth = window.innerWidth;
    fullHeight = 0;
    navInset = 0;
    keyboardHeight = 0;
  }
  fullHeight = Math.max(fullHeight, window.innerHeight);
  syncSize();
  if (keyboardOpen()) keyboardHeight = fullHeight - window.innerHeight;
  clearTimeout(revert);
  animate(window.innerHeight, keyboardOpen());
}

/** 처음 그린 뒤 한 번 부른다. 이후 화면 크기가 바뀌거나 시트 칸을 누르고 벗어날 때 부드럽게 맞춘다 */
export function initViewport() {
  fullWidth = window.innerWidth;
  fullHeight = window.innerHeight;
  syncSize();
  window.addEventListener('resize', onResize);
  // 안드로이드는 내비게이션 바 여백을 처음 그린 뒤에 알려 주기도 한다. 화면 크기는 그대로라 resize가 오지 않으므로 여백이 바뀌면 다시 맞춘다
  new ResizeObserver(syncSize).observe(probe);

  // 시트 칸을 누르면 키보드가 뜨기 전에 미리 올리기 시작한다. 키보드가 끝내 뜨지 않으면(외장 키보드 등) 되돌린다
  document.addEventListener('focusin', (event) => {
    if (!isInput(event.target) || keyboardOpen() || home.hidden) return;
    animate(fullHeight - (keyboardHeight || Math.round(fullHeight * KEYBOARD_GUESS)), true);
    clearTimeout(revert);
    revert = window.setTimeout(() => {
      if (!keyboardOpen()) animate(window.innerHeight, false);
    }, 1200);
  });
  // 시트 칸에서 벗어나 키보드가 닫히게 되면, 닫히기 전에 미리 내리기 시작한다 (다른 시트 칸으로 옮길 때는 그대로)
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (isInput(document.activeElement) || !keyboardOpen() || home.hidden) return;
      animate(fullHeight, false);
    }, 0);
  });
}
