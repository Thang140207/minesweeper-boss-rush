const boardEl = document.getElementById('board');
const levelGrid = document.getElementById('level-grid');
const menuLevels = document.getElementById('menu-levels');
const statusText = document.getElementById('status-text');
const statusDot = document.getElementById('status-dot');
const mineCountEl = document.getElementById('mine-count');
const flagCountEl = document.getElementById('flag-count');
const timerEl = document.getElementById('timer');
const comboEl = document.getElementById('combo');
const bossHpEl = document.getElementById('boss-hp');
const shieldHpEl = document.getElementById('shield-hp');
const toastEl = document.getElementById('toast');
const menuEl = document.getElementById('menu');
const bossBarEl = document.getElementById('boss-bar');
const bossShieldEl = document.getElementById('boss-shield');
const pulseBtns = [document.getElementById('pulse'), document.getElementById('pulse-side')];
const megaFlagBtns = [document.getElementById('mega-flag'), document.getElementById('mega-flag-side')];

const levels = [
  { id: 1, size: 6, mines: 5, shield: 4 },
  { id: 2, size: 8, mines: 10, shield: 6 },
  { id: 3, size: 10, mines: 15, shield: 8 },
  { id: 4, size: 12, mines: 22, shield: 10 },
  { id: 5, size: 14, mines: 30, shield: 12 },
  { id: 6, size: 16, mines: 42, shield: 14 },
  { id: 7, size: 18, mines: 56, shield: 16 },
  { id: 8, size: 20, mines: 72, shield: 18 },
  { id: 9, size: 22, mines: 90, shield: 20 }
];

let currentLevel = levels[2];
let board = [];
let revealed = 0;
let flags = 0;
let timer = 0;
let timerId = null;
let bossHp = 100;
let bossShield = 0;
let gameOver = false;
let streak = 0;
let combo = 1;
let pulseCharges = 1;
let megaFlagCharges = 1;
let shieldInterval = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function renderLevels(container, isMenu) {
  container.innerHTML = '';
  levels.forEach(lvl => {
    const btn = document.createElement('div');
    btn.className = 'level' + (lvl.id === currentLevel.id ? ' active' : '');
    btn.textContent = lvl.id;
    btn.title = `Size ${lvl.size}x${lvl.size}, Mines ${lvl.mines}, Shield ${lvl.shield}%`;
    btn.onclick = () => {
      currentLevel = lvl;
      renderLevels(levelGrid);
      renderLevels(menuLevels, true);
      if (!isMenu) resetGame();
    };
    container.appendChild(btn);
  });
}

function createBoard() {
  const size = currentLevel.size;
  boardEl.style.gridTemplateColumns = `repeat(${size}, 32px)`;
  boardEl.style.gridTemplateRows = `repeat(${size}, 32px)`;
  boardEl.innerHTML = '';
  board = [];
  revealed = 0;
  flags = 0;
  bossHp = 100;
  bossShield = currentLevel.shield;
  gameOver = false;
  streak = 0;
  combo = 1;
  pulseCharges = 1;
  megaFlagCharges = 1;
  updatePowerButtons();
  updateStats();

  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) {
      row.push({ mine: false, adjacent: 0, revealed: false, flagged: false });
    }
    board.push(row);
  }

  let remaining = currentLevel.mines;
  while (remaining > 0) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (!board[r][c].mine) {
      board[r][c].mine = true;
      remaining--;
    }
  }

  const dirs = [-1, 0, 1];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c].mine) continue;
      let count = 0;
      dirs.forEach(dr => dirs.forEach(dc => {
        if (dr === 0 && dc === 0) return;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc].mine) count++;
      }));
      board[r][c].adjacent = count;
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.oncontextmenu = e => { e.preventDefault(); toggleFlag(r, c); };
      cell.onclick = () => reveal(r, c);
      boardEl.appendChild(cell);
    }
  }
}

function updateStats() {
  mineCountEl.textContent = currentLevel.mines;
  flagCountEl.textContent = flags;
  bossHpEl.textContent = bossHp.toFixed(0) + '%';
  shieldHpEl.textContent = bossShield.toFixed(0) + '%';
  comboEl.textContent = 'x' + combo.toFixed(1);
  bossBarEl.style.width = bossHp + '%';
  bossShieldEl.style.width = bossShield + '%';
}

function startTimer() {
  clearInterval(timerId);
  timer = 0;
  timerEl.textContent = '0s';
  timerId = setInterval(() => {
    timer++;
    timerEl.textContent = timer + 's';
  }, 1000);
}

function stopTimer() {
  clearInterval(timerId);
  timerId = null;
  clearInterval(shieldInterval);
  shieldInterval = null;
}

function setStatus(text, danger = false) {
  statusText.textContent = text;
  statusDot.classList.toggle('danger', danger);
}

function toggleFlag(r, c) {
  if (gameOver) return;
  const cell = board[r][c];
  if (cell.revealed) return;
  cell.flagged = !cell.flagged;
  flags += cell.flagged ? 1 : -1;
  const el = getCellEl(r, c);
  el.classList.toggle('flag', cell.flagged);
  el.textContent = cell.flagged ? '⚑' : '';
  updateStats();
}

function getCellEl(r, c) {
  return boardEl.querySelector(`[data-r="${r}"][data-c="${c}"]`);
}

function damageBoss(amount) {
  if (bossShield > 0) {
    const absorbed = Math.min(bossShield, amount);
    bossShield -= absorbed;
    amount -= absorbed;
  }
  if (amount > 0) {
    bossHp = Math.max(0, bossHp - amount);
  }
  updateStats();
  phaseCheck();
  checkWin();
}

function reveal(r, c) {
  if (gameOver) return;
  const cell = board[r][c];
  if (cell.revealed || cell.flagged) return;
  cell.revealed = true;
  revealed++;
  const el = getCellEl(r, c);
  el.classList.add('revealed');

  if (cell.mine) {
    el.textContent = '💥';
    el.classList.add('mine');
    gameOver = true;
    setStatus('You hit a mine! Boss wins.', true);
    streak = 0;
    combo = 1;
    stopTimer();
    boardEl.style.transform = 'translateX(-6px)';
    setTimeout(() => boardEl.style.transform = '', 140);
    showToast('Defeat! Try a lower level or be more careful.');
    revealAllMines();
    updateStats();
    return;
  }

  const safeTiles = currentLevel.size * currentLevel.size - currentLevel.mines;
  streak++;
  combo = Math.min(3.5, 1 + streak / 10);
  const damage = (100 / safeTiles) * combo;
  damageBoss(damage);

  if (cell.adjacent > 0) {
    el.textContent = cell.adjacent;
    el.style.color = [null, '#76f7ff', '#5bffb5', '#ffd166', '#ff8bd1', '#ff4d6d', '#ffd166', '#b3a1ff', '#ffffff'][cell.adjacent];
  } else {
    floodReveal(r, c);
  }

  updateStats();
}

function floodReveal(r, c) {
  const queue = [[r, c]];
  const dirs = [-1, 0, 1];
  while (queue.length) {
    const [cr, cc] = queue.shift();
    dirs.forEach(dr => dirs.forEach(dc => {
      if (dr === 0 && dc === 0) return;
      const nr = cr + dr, nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= currentLevel.size || nc >= currentLevel.size) return;
      const neighbor = board[nr][nc];
      if (neighbor.revealed || neighbor.flagged || neighbor.mine) return;
      neighbor.revealed = true;
      revealed++;
      const el = getCellEl(nr, nc);
      el.classList.add('revealed');
      if (neighbor.adjacent > 0) {
        el.textContent = neighbor.adjacent;
        el.style.color = [null, '#76f7ff', '#5bffb5', '#ffd166', '#ff8bd1', '#ff4d6d', '#ffd166', '#b3a1ff', '#ffffff'][neighbor.adjacent];
      } else {
        queue.push([nr, nc]);
      }
    }));
  }
}

function revealAllMines() {
  for (let r = 0; r < currentLevel.size; r++) {
    for (let c = 0; c < currentLevel.size; c++) {
      const cell = board[r][c];
      if (cell.mine) {
        const el = getCellEl(r, c);
        el.textContent = '💣';
        el.classList.add('mine', 'revealed');
      }
    }
  }
}

function checkWin() {
  const safeTiles = currentLevel.size * currentLevel.size - currentLevel.mines;
  if (bossHp <= 0 || revealed >= safeTiles) {
    bossHp = 0;
    bossShield = 0;
    updateStats();
    gameOver = true;
    stopTimer();
    setStatus('Victory! Boss defeated.', false);
    showToast('You beat the boss! Try a higher level.');
  }
}

function resetGame() {
  setStatus('Ready');
  stopTimer();
  timerEl.textContent = '0s';
  createBoard();
  startTimer();
  startShieldCycle();
  updateStats();
}

function startShieldCycle() {
  clearInterval(shieldInterval);
  shieldInterval = setInterval(() => {
    if (gameOver) return;
    const gain = Math.min(12, 2 + currentLevel.id);
    bossShield = Math.min(25, bossShield + gain);
    showToast('Boss raises a shield! +' + gain.toFixed(0) + '%');
    setStatus('Boss shielded! Break it.', true);
    updateStats();
  }, 18000);
}

function usePulse() {
  if (gameOver || pulseCharges <= 0) return showToast('No Pulse Scans left.');
  const hiddenSafe = [];
  for (let r = 0; r < currentLevel.size; r++) {
    for (let c = 0; c < currentLevel.size; c++) {
      const cell = board[r][c];
      if (!cell.revealed && !cell.flagged && !cell.mine) hiddenSafe.push([r, c]);
    }
  }
  if (!hiddenSafe.length) return showToast('No safe tiles to ping.');
  pulseCharges--;
  updatePowerButtons();
  const [r, c] = hiddenSafe[Math.floor(Math.random() * hiddenSafe.length)];
  const el = getCellEl(r, c);
  el.classList.add('pulse');
  showToast('Pulse Scan: safe tile highlighted.');
  setTimeout(() => { el.classList.remove('pulse'); reveal(r, c); }, 350);
}

function useMegaFlag() {
  if (gameOver || megaFlagCharges <= 0) return showToast('No Mega Flags left.');
  const hiddenMines = [];
  for (let r = 0; r < currentLevel.size; r++) {
    for (let c = 0; c < currentLevel.size; c++) {
      const cell = board[r][c];
      if (!cell.revealed && !cell.flagged && cell.mine) hiddenMines.push([r, c]);
    }
  }
  if (!hiddenMines.length) return showToast('No hidden mines left to flag.');
  megaFlagCharges--;
  updatePowerButtons();
  const [r, c] = hiddenMines[Math.floor(Math.random() * hiddenMines.length)];
  const el = getCellEl(r, c);
  board[r][c].flagged = true;
  flags++;
  el.classList.add('flag');
  el.textContent = '⚑';
  showToast('Mega Flag planted on a mine!');
  updateStats();
}

function updatePowerButtons() {
  pulseBtns.forEach(btn => btn.textContent = `Pulse Scan (${pulseCharges})`);
  megaFlagBtns.forEach(btn => btn.textContent = `Mega Flag (${megaFlagCharges})`);
}

function phaseCheck() {
  if (bossHp <= 66 && bossHp > 33 && !phaseCheck.one) {
    phaseCheck.one = true;
    bossShield = Math.min(25, bossShield + 6);
    showToast('Phase 2: Boss enrages, shield +6%!');
    setStatus('Phase 2: faster shields!', true);
  } else if (bossHp <= 33 && !phaseCheck.two) {
    phaseCheck.two = true;
    bossShield = Math.min(25, bossShield + 8);
    showToast('Final Phase: Boss panic shield +8%!');
    setStatus('Final Phase: finish it!', true);
  }
  updateStats();
}

document.getElementById('open-menu').onclick = () => menuEl.style.display = 'grid';
document.getElementById('close-menu').onclick = () => menuEl.style.display = 'none';
document.getElementById('start-game').onclick = () => { menuEl.style.display = 'none'; resetGame(); };
document.getElementById('restart').onclick = resetGame;
pulseBtns.forEach(btn => btn.onclick = usePulse);
megaFlagBtns.forEach(btn => btn.onclick = useMegaFlag);

renderLevels(levelGrid);
renderLevels(menuLevels, true);
resetGame();
menuEl.style.display = 'grid';