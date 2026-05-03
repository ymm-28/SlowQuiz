(() => {
  const DEFAULTS = {
    charTime: 200,
    fadeTime: 400,
    fadeEnabled: true,
    fontSize: 48,
    theme: 'dark',
    shuffle: true,
    autoAnswer: false,
  };
  const STORAGE_KEY = 'slowquiz-settings';

  let settings = loadSettings();
  let currentQuestions = [];
  let currentIndex = 0;
  let displayTimer = null;
  let isPaused = false;
  let charsState = []; // {el, shownAt}

  // ---------- Settings ----------
  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch (e) {}
    return { ...DEFAULTS };
  }
  function saveSettings() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    applySettings();
  }
  function applySettings() {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.style.setProperty('--fade-time', settings.fadeTime + 'ms');
    const qd = document.getElementById('question-display');
    qd.style.fontSize = settings.fontSize + 'px';
    qd.classList.toggle('fade', settings.fadeEnabled);
  }

  function bindSettingsUI() {
    const map = [
      ['set-char-time', 'charTime', 'val-char-time', v => parseInt(v)],
      ['set-fade-time', 'fadeTime', 'val-fade-time', v => parseInt(v)],
      ['set-font-size', 'fontSize', 'val-font-size', v => parseInt(v)],
    ];
    map.forEach(([id, key, valId, parser]) => {
      const el = document.getElementById(id);
      const valEl = document.getElementById(valId);
      el.value = settings[key];
      valEl.textContent = settings[key];
      el.addEventListener('input', () => {
        settings[key] = parser(el.value);
        valEl.textContent = el.value;
        saveSettings();
      });
    });
    const cb = (id, key) => {
      const el = document.getElementById(id);
      el.checked = settings[key];
      el.addEventListener('change', () => { settings[key] = el.checked; saveSettings(); });
    };
    cb('set-fade-enabled', 'fadeEnabled');
    cb('set-shuffle', 'shuffle');
    cb('set-auto-answer', 'autoAnswer');

    const themeEl = document.getElementById('set-theme');
    themeEl.value = settings.theme;
    themeEl.addEventListener('change', () => { settings.theme = themeEl.value; saveSettings(); });

    document.getElementById('reset-settings').addEventListener('click', () => {
      settings = { ...DEFAULTS };
      saveSettings();
      bindSettingsUI();
    });
  }

  // ---------- View routing ----------
  function showView(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + id).classList.add('active');
  }

  // ---------- Home ----------
  document.querySelectorAll('.menu-btn[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (mode === 'preset') startQuiz(window.PRESET_QUESTIONS.slice());
      else showView('custom');
    });
  });
  document.getElementById('open-settings').addEventListener('click', () => showView('settings'));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => {
    stopDisplay();
    showView('home');
  }));

  // ---------- Custom input ----------
  document.getElementById('csv-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const text = await f.text();
    document.getElementById('custom-text').value = text;
  });

  document.getElementById('custom-start').addEventListener('click', () => {
    const text = document.getElementById('custom-text').value.trim();
    const errEl = document.getElementById('custom-error');
    errEl.textContent = '';
    if (!text) { errEl.textContent = '問題を入力してください'; return; }
    const qs = parseCustom(text);
    if (qs.length === 0) { errEl.textContent = '有効な問題が見つかりません'; return; }
    startQuiz(qs);
  });

  function parseCustom(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l);
    const out = [];
    for (const line of lines) {
      // skip header
      if (/^(問題|question|q)\b/i.test(line) && /(答え|answer|a)/i.test(line)) continue;
      const parts = line.split(/\t|,/).map(s => s.trim()).filter(s => s !== '');
      if (parts.length === 0) continue;
      const q = parts[0];
      const a = parts.slice(1).join(', ') || '';
      if (q) out.push({ q, a });
    }
    return out;
  }

  // ---------- Quiz flow ----------
  function startQuiz(questions) {
    if (settings.shuffle) shuffle(questions);
    currentQuestions = questions;
    currentIndex = 0;
    showView('quiz');
    applySettings();
    showQuestion();
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }

  function showQuestion() {
    stopDisplay();
    const q = currentQuestions[currentIndex];
    document.getElementById('quiz-counter').textContent =
      `${currentIndex + 1} / ${currentQuestions.length}`;
    document.getElementById('answer-display').textContent = '';
    const qd = document.getElementById('question-display');
    qd.innerHTML = '';
    charsState = [];
    [...q.q].forEach(ch => {
      const span = document.createElement('span');
      span.className = 'char';
      span.textContent = ch;
      qd.appendChild(span);
      charsState.push(span);
    });
    isPaused = false;
    document.getElementById('btn-pause').textContent = '一時停止';
    runDisplay(0);
  }

  function runDisplay(startFrom) {
    let i = startFrom;
    const tick = () => {
      if (isPaused) return;
      if (i >= charsState.length) {
        if (settings.autoAnswer) showAnswer();
        return;
      }
      charsState[i].classList.add('show');
      i++;
      displayTimer = setTimeout(tick, settings.charTime);
    };
    tick();
  }

  function stopDisplay() {
    if (displayTimer) { clearTimeout(displayTimer); displayTimer = null; }
  }

  function showAnswer() {
    const q = currentQuestions[currentIndex];
    document.getElementById('answer-display').textContent =
      q.a ? '答え: ' + q.a : '（解答なし）';
    // reveal all
    charsState.forEach(c => c.classList.add('show'));
    stopDisplay();
  }

  function nextQuestion() {
    if (currentIndex < currentQuestions.length - 1) {
      currentIndex++;
      showQuestion();
    } else {
      // finished
      document.getElementById('answer-display').textContent = '🎉 全問終了！';
      charsState.forEach(c => c.classList.add('show'));
    }
  }

  document.getElementById('btn-pause').addEventListener('click', (e) => {
    isPaused = !isPaused;
    e.target.textContent = isPaused ? '再開' : '一時停止';
    if (!isPaused) {
      const next = charsState.findIndex(c => !c.classList.contains('show'));
      if (next >= 0) runDisplay(next);
    } else {
      stopDisplay();
    }
  });
  document.getElementById('btn-show-answer').addEventListener('click', showAnswer);
  document.getElementById('btn-next').addEventListener('click', nextQuestion);

  // keyboard
  document.addEventListener('keydown', (e) => {
    if (!document.getElementById('view-quiz').classList.contains('active')) return;
    if (e.key === ' ') { e.preventDefault(); document.getElementById('btn-pause').click(); }
    else if (e.key === 'Enter' || e.key === 'ArrowRight') nextQuestion();
    else if (e.key === 'a' || e.key === 'A') showAnswer();
  });

  // init
  bindSettingsUI();
  applySettings();
})();
