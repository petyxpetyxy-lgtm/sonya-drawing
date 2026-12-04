(() => {
  const canvas = document.querySelector('#drawingCanvas');
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const paper = document.querySelector('#paper');
  const toolButtons = [...document.querySelectorAll('.tool-button')];
  const sizeControl = document.querySelector('#sizeControl');
  const opacityControl = document.querySelector('#opacityControl');
  const hardnessControl = document.querySelector('#hardnessControl');
  const grainControl = document.querySelector('#grainControl');
  const pressureToggle = document.querySelector('#pressureToggle');
  const colorPicker = document.querySelector('#colorPicker');
  const toolPanel = document.querySelector('.tool-panel');
  const mobilePaletteToggle = document.querySelector('#mobilePaletteToggle');
  const mobilePaletteBackdrop = document.querySelector('#mobilePaletteBackdrop');
  const closeMobilePalette = document.querySelector('#closeMobilePalette');
  const clearButton = document.querySelector('#clearButton');
  const mobileClearButton = document.querySelector('#mobileClearButton');
  const defaultColor = '#514a46';
  const toolInfo = {
    pencil: { name: 'Простой карандаш', badge: 'HB', description: 'Мягкий графитовый штрих с живой фактурой и изменением нажима.', size: 12, opacity: 48 },
    mechanical: { name: 'Механический карандаш', badge: '0.5', description: 'Ровная тонкая линия для деталей и аккуратного контура.', size: 2, opacity: 78 },
    pen: { name: 'Ручка', badge: 'INK', description: 'Чёткая линия с плотным, ровным цветом.', size: 3, opacity: 90 },
    marker: { name: 'Фломастер', badge: 'FELT', description: 'Широкий мягкий штрих с цветным краем.', size: 17, opacity: 78 },
    highlighter: { name: 'Выделитель', badge: 'SOFT', description: 'Полупрозрачные цветные полосы поверх рисунка.', size: 25, opacity: 36 },
    chalk: { name: 'Мел / уголь', badge: 'GRAIN', description: 'Шероховатая линия с заметной пыльной фактурой.', size: 19, opacity: 54 },
    eraser: { name: 'Ластик', badge: 'ERASE', description: 'Аккуратно стирает штрихи с листа.', size: 24, opacity: 100 },
  };
  const compliments = [
    'Ты самая красивая. Не забывай об этом, даже в самый обычный день.',
    'Ты самая любимая — просто за то, что ты есть.',
    'Не сдавайся. Продолжай, у тебя обязательно получится.',
    'Твоя улыбка умеет делать день светлее.',
    'Ты сильнее, чем тебе иногда кажется.',
    'Пусть сегодня у тебя всё получится. Я в тебя верю.',
    'Сонька, ты очень дорогой и особенный человек.',
    'У тебя получается больше, чем ты успеваешь заметить.',
    'Ты заслуживаешь доброты, тепла и самых хороших слов.',
    'Даже маленький шаг вперёд — это уже победа. Продолжай.'
  ];
  let activeTool = 'pencil';
  let activeColor = defaultColor;
  let drawing = false;
  let previousPoint = null;
  let pointIndex = 0;
  let undoStack = [];
  let redoStack = [];
  let complimentIndex = 0;
  let complimentTimer = 0;
  let toastTimer = 0;
  let drawBounds = null;

  function resizeCanvas(preserve = true) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const old = document.createElement('canvas');
    if (preserve && canvas.width && canvas.height) {
      old.width = canvas.width;
      old.height = canvas.height;
      old.getContext('2d').drawImage(canvas, 0, 0);
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (preserve && old.width && old.height) ctx.drawImage(old, 0, 0, old.width, old.height, 0, 0, rect.width, rect.height);
    drawBounds = { width: rect.width, height: rect.height };
  }
  const resizeObserver = new ResizeObserver(() => resizeCanvas(true));
  resizeObserver.observe(paper);
  requestAnimationFrame(() => resizeCanvas(false));

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, pressure: event.pressure || 0.5, time: performance.now() };
  }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function seededNoise(seed) {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }
  function activeStyle() {
    return {
      size: Number(sizeControl.value), opacity: Number(opacityControl.value) / 100,
      hardness: Number(hardnessControl.value) / 100, grain: Number(grainControl.value) / 100,
      pressure: pressureToggle.checked, color: activeColor
    };
  }
  function strokeLine(from, to, style, final = false) {
    const tool = activeTool;
    const dx = to.x - from.x, dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const elapsed = Math.max(1, to.time - from.time);
    const speed = distance / elapsed;
    const inputPressure = to.pressure > 0.05 ? to.pressure : 0.5;
    const pressure = style.pressure ? 0.58 + inputPressure * 0.66 : 1;
    const speedScale = tool === 'pencil' || tool === 'chalk' ? clamp(1.12 - speed * 0.17, 0.56, 1.12) : 1;
    let width = style.size * pressure * speedScale;
    let alpha = style.opacity;
    let composite = 'source-over';
    let cap = 'round';
    if (tool === 'mechanical') { width = Math.max(.75, style.size * pressure); alpha *= .86; }
    if (tool === 'pen') { width = Math.max(.8, style.size * (.94 + inputPressure * .11)); alpha = Math.min(1, alpha * 1.08); }
    if (tool === 'marker') { width = style.size * (1.04 + inputPressure * .08); alpha *= .82; }
    if (tool === 'highlighter') { width = style.size * 1.55; alpha *= .53; cap = 'square'; composite = 'multiply'; }
    if (tool === 'eraser') { width = style.size * pressure; composite = 'destination-out'; }
    if (tool === 'chalk') { width = style.size * (0.8 + inputPressure * .32); alpha *= .72; }

    ctx.save();
    ctx.globalCompositeOperation = tool === 'pencil' ? 'multiply' : composite;
    ctx.globalAlpha = tool === 'pencil' ? alpha * (0.18 + style.hardness * .24) : alpha;
    ctx.strokeStyle = tool === 'pencil' ? graphiteColor(style.color, style.hardness) : style.color;
    ctx.lineWidth = Math.max(.6, width);
    ctx.lineCap = cap;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(from.x + dx * .45, from.y + dy * .45, to.x, to.y);
    ctx.stroke();

    if ((tool === 'pencil' || tool === 'chalk') && style.grain > .03 && distance > .1) {
      const step = Math.max(2.2, width * .28);
      const count = Math.min(220, Math.ceil(distance / step));
      ctx.globalCompositeOperation = 'multiply';
      for (let i = 0; i <= count; i++) {
        const t = count ? i / count : 0;
        const seed = ++pointIndex;
        const jitter = (seededNoise(seed) - .5) * width * style.grain * .78;
        const side = (seededNoise(seed + 13.9) - .5) * width * style.grain * .95;
        const x = from.x + dx * t - (dy / (distance || 1)) * side;
        const y = from.y + dy * t + (dx / (distance || 1)) * side;
        const radius = .28 + seededNoise(seed + 7.6) * Math.max(.5, width * .075);
        ctx.globalAlpha = alpha * style.grain * (tool === 'chalk' ? .24 : .13) * (.5 + seededNoise(seed + 29) * .8);
        ctx.fillStyle = graphiteColor(style.color, style.hardness);
        ctx.beginPath();
        ctx.arc(x + jitter * .16, y + jitter, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tool === 'pencil' && !final && distance > 1) {
      const taper = width * .18;
      ctx.globalAlpha = alpha * .08;
      ctx.lineWidth = Math.max(.4, taper);
      ctx.strokeStyle = graphiteColor(style.color, style.hardness);
      ctx.beginPath(); ctx.moveTo(from.x + .45, from.y - .35); ctx.lineTo(to.x + .45, to.y - .35); ctx.stroke();
    }
    ctx.restore();
  }
  function graphiteColor(hex, hardness) {
    if (hex.toLowerCase() !== defaultColor) return hex;
    const v = Math.round(63 + hardness * 42);
    return `rgb(${v},${Math.round(v - 4)},${Math.round(v - 7)})`;
  }
  function drawDot(point, style) {
    const width = Number(sizeControl.value);
    const dotPoint = { ...point, x: point.x + .01, y: point.y + .01, time: point.time + 1 };
    strokeLine(point, dotPoint, style, true);
    if (activeTool !== 'pencil' && activeTool !== 'chalk' && activeTool !== 'eraser') {
      ctx.save(); ctx.globalAlpha = style.opacity; ctx.fillStyle = style.color; ctx.beginPath(); ctx.arc(point.x, point.y, Math.max(.5, width / 2), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  function snapshot() {
    if (!canvas.width || !canvas.height) return;
    undoStack.push(canvas.toDataURL('image/png'));
    if (undoStack.length > 18) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }
  function restoreSnapshot(data) {
    const image = new Image();
    image.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.clientWidth, canvas.clientHeight); updateHistoryButtons(); };
    image.src = data;
  }
  function updateHistoryButtons() {
    document.querySelector('#undoButton').disabled = undoStack.length === 0;
    document.querySelector('#redoButton').disabled = redoStack.length === 0;
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(canvas.toDataURL('image/png'));
    restoreSnapshot(undoStack.pop());
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(canvas.toDataURL('image/png'));
    restoreSnapshot(redoStack.pop());
  }
  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    snapshot();
    drawing = true;
    previousPoint = canvasPoint(event);
    drawDot(previousPoint, activeStyle());
    document.querySelector('#paperStatus').textContent = 'РИСУНОК В ПРОЦЕССЕ';
  }
  function pointerMove(event) {
    if (!drawing) return;
    const point = canvasPoint(event);
    const style = activeStyle();
    strokeLine(previousPoint, point, style);
    previousPoint = point;
  }
  function pointerUp(event) {
    if (!drawing) return;
    drawing = false;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    previousPoint = null;
    document.querySelector('#paperStatus').textContent = 'РИСУНОК ГОТОВ';
  }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  function selectTool(name) {
    activeTool = name;
    toolButtons.forEach(button => {
      const selected = button.dataset.tool === name;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const info = toolInfo[name];
    document.querySelector('#activeToolName').textContent = info.name;
    document.querySelector('#toolBadge').textContent = info.badge;
    document.querySelector('#toolDescription').textContent = info.description;
    sizeControl.value = info.size;
    opacityControl.value = info.opacity;
    document.querySelector('#pencilOptions').hidden = name !== 'pencil';
    updateOutputs();
    canvas.style.cursor = name === 'eraser' ? 'cell' : 'crosshair';
  }
  toolButtons.forEach(button => button.addEventListener('click', () => selectTool(button.dataset.tool)));
  function updateOutputs() {
    document.querySelector('#sizeValue').textContent = `${sizeControl.value} px`;
    document.querySelector('#opacityValue').textContent = `${opacityControl.value}%`;
    document.querySelector('#hardnessValue').textContent = `${hardnessControl.value}%`;
    document.querySelector('#grainValue').textContent = `${grainControl.value}%`;
  }
  [sizeControl, opacityControl, hardnessControl, grainControl].forEach(input => input.addEventListener('input', updateOutputs));
  function setColor(color) {
    activeColor = color;
    colorPicker.value = color;
    document.querySelector('#colorPreview').style.background = color;
    document.querySelector('#colorHex').textContent = color.toUpperCase();
    document.querySelector('#mobilePaletteCurrent').style.background = color;
    document.querySelector('#mobilePaletteHex').textContent = color.toUpperCase();
    document.querySelectorAll('.swatch').forEach(button => button.classList.toggle('selected', button.dataset.color.toLowerCase() === color.toLowerCase()));
  }
  function setMobilePaletteOpen(open) {
    toolPanel.classList.toggle('mobile-palette-open', open);
    mobilePaletteToggle.setAttribute('aria-expanded', String(open));
    mobilePaletteBackdrop.setAttribute('aria-hidden', String(!open));
  }
  mobilePaletteToggle.addEventListener('click', () => setMobilePaletteOpen(!toolPanel.classList.contains('mobile-palette-open')));
  mobilePaletteBackdrop.addEventListener('click', () => setMobilePaletteOpen(false));
  closeMobilePalette.addEventListener('click', () => setMobilePaletteOpen(false));
  document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => { setColor(button.dataset.color); setMobilePaletteOpen(false); }));
  colorPicker.addEventListener('input', () => setColor(colorPicker.value));
  colorPicker.addEventListener('change', () => setMobilePaletteOpen(false));
  document.querySelector('#resetColor').addEventListener('click', () => setColor(defaultColor));

  document.querySelector('#undoButton').addEventListener('click', undo);
  document.querySelector('#redoButton').addEventListener('click', redo);
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
  });

  const dialog = document.querySelector('#clearDialog');
  let clearDialogTrigger = clearButton;
  function openClearDialog(event) { clearDialogTrigger = event.currentTarget; dialog.classList.add('open'); dialog.setAttribute('aria-hidden', 'false'); document.querySelector('#cancelClear').focus(); }
  clearButton.addEventListener('click', openClearDialog);
  mobileClearButton.addEventListener('click', openClearDialog);
  function closeDialog() { dialog.classList.remove('open'); dialog.setAttribute('aria-hidden', 'true'); clearDialogTrigger.focus(); }
  document.querySelector('#cancelClear').addEventListener('click', closeDialog);
  document.querySelector('#confirmClear').addEventListener('click', () => { snapshot(); ctx.clearRect(0, 0, canvas.width, canvas.height); document.querySelector('#paperStatus').textContent = 'ЛИСТ ГОТОВ'; closeDialog(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && dialog.classList.contains('open')) closeDialog(); });

  document.querySelector('#saveButton').addEventListener('click', () => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width; exportCanvas.height = canvas.height;
    const exportCtx = exportCanvas.getContext('2d');
    exportCtx.fillStyle = '#fffefa'; exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    exportCtx.drawImage(canvas, 0, 0);
    const link = document.createElement('a');
    link.download = 'соньке-рисунок.png'; link.href = exportCanvas.toDataURL('image/png'); link.click();
    document.querySelector('#paperStatus').textContent = 'РИСУНОК СКАЧАН';
    window.setTimeout(() => { document.querySelector('#paperStatus').textContent = 'РИСУНОК ГОТОВ'; }, 2600);
  });

  function showCompliment() {
    const toast = document.querySelector('#compliment');
    document.querySelector('#complimentText').textContent = compliments[complimentIndex % compliments.length];
    complimentIndex++;
    toast.classList.add('visible'); toast.setAttribute('aria-hidden', 'false');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.classList.remove('visible'); toast.setAttribute('aria-hidden', 'true'); }, 8500);
  }
  document.querySelector('#closeCompliment').addEventListener('click', () => {
    const toast = document.querySelector('#compliment');
    toast.classList.remove('visible'); toast.setAttribute('aria-hidden', 'true'); window.clearTimeout(toastTimer);
  });
  complimentTimer = window.setInterval(showCompliment, 180000);

  updateOutputs();
  setColor(defaultColor);
  updateHistoryButtons();
  document.querySelector('#zoomLabel').textContent = `${Math.round((window.devicePixelRatio || 1) * 100)}% · холст подстроен под экран`;
})();
