(() => {
  const TOTAL_MISSIONS = 6;

  const state = {
    completed: new Set(),
    startTime: null,
    endTime: null,
    timerInterval: null,
    currentTokenId: null,
    totalEvents: 0,
    trustedEvents: 0,
    lastKeyTime: null,
    keyIntervals: [],
    mouseMoves: 0,
    recentMoveTimestamps: [],
    totalClicks: 0,
    teleportClicks: 0,
    centerClicks: 0,
    pointerDownAt: null,
    dwellTimes: [],
    instantInputs: 0,
    recentKeydownAt: 0,
    inputPrevLengths: new WeakMap(),
    logs: [],
  };

  const $ = (id) => document.getElementById(id);

  function markMission(num, ok, message) {
    const card = $(`mission-${num}`);
    const badge = $(`m${num}-badge`);
    const feedback = $(`m${num}-feedback`);

    if (ok) {
      state.completed.add(num);
      card.dataset.status = 'done';
      badge.textContent = '완료 (Done)';
      badge.className = 'status-badge done';
      feedback.textContent = message;
      feedback.className = 'feedback ok';
    } else {
      card.dataset.status = 'error';
      badge.textContent = '실패 (Retry)';
      badge.className = 'status-badge error';
      feedback.textContent = message;
      feedback.className = 'feedback err';
    }

    updateProgress();
  }

  function updateProgress() {
    $('progress-count').textContent = `${state.completed.size} / ${TOTAL_MISSIONS}`;
    if (state.completed.size === TOTAL_MISSIONS && !state.endTime) {
      state.endTime = Date.now();
      clearInterval(state.timerInterval);
      renderTimer();
    }
  }

  function ensureTimerStarted() {
    if (state.startTime) return;
    state.startTime = Date.now();
    state.timerInterval = setInterval(renderTimer, 100);
  }

  function formatDuration(ms) {
    const totalTenths = Math.floor(ms / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const secs = totalSeconds % 60;
    const mins = Math.floor(totalSeconds / 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  function renderTimer() {
    if (!state.startTime) {
      $('timer-display').textContent = '00:00.0';
      return;
    }
    const now = state.endTime || Date.now();
    $('timer-display').textContent = formatDuration(now - state.startTime);
  }

  function computeAgentDetection() {
    let score = 0;
    const reasons = [];

    if (navigator.webdriver) {
      score += 40;
      reasons.push('webdriver=true');
    }

    if (state.totalClicks >= 2) {
      const teleportRatio = state.teleportClicks / state.totalClicks;
      if (teleportRatio >= 0.5) {
        score += 30;
        reasons.push(`순간이동 클릭 ${state.teleportClicks}/${state.totalClicks}`);
      } else if (teleportRatio > 0.25) {
        score += 15;
        reasons.push(`이동 없는 클릭 ${state.teleportClicks}/${state.totalClicks}`);
      }

      const centerRatio = state.centerClicks / state.totalClicks;
      if (centerRatio >= 0.5) {
        score += 20;
        reasons.push(`정중앙 클릭 ${state.centerClicks}/${state.totalClicks}`);
      }

      const movePerClick = state.mouseMoves / state.totalClicks;
      if (movePerClick < 3) {
        score += 15;
        reasons.push(`마우스 이동 부족(${state.mouseMoves}회)`);
      }
    }

    if (state.instantInputs >= 1) {
      score += Math.min(25, state.instantInputs * 12);
      reasons.push(`일괄 입력(fill) ${state.instantInputs}회`);
    }

    if (state.dwellTimes.length >= 2) {
      const avgDwell = state.dwellTimes.reduce((a, b) => a + b, 0) / state.dwellTimes.length;
      if (avgDwell < 15) {
        score += 15;
        reasons.push(`초단기 클릭 체류(${Math.round(avgDwell)}ms)`);
      }
    }

    if (state.keyIntervals.length >= 4) {
      const avgKey = state.keyIntervals.reduce((a, b) => a + b, 0) / state.keyIntervals.length;
      if (avgKey < 25) {
        score += 15;
        reasons.push(`초고속 타이핑(${Math.round(avgKey)}ms)`);
      }
    }

    if (state.totalEvents >= 4 && state.trustedEvents < state.totalEvents - 1) {
      score += 15;
      reasons.push('synthetic 이벤트 다수');
    }

    score = Math.min(100, score);

    let verdict = 'Human (사람 패턴)';
    let boxClass = 'verdict-banner is-human';
    if (state.totalClicks < 2 && state.totalEvents < 3) {
      verdict = '분석 대기 중';
      boxClass = 'verdict-banner';
    } else if (score >= 60) {
      verdict = 'AI Agent Detected';
      boxClass = 'verdict-banner is-agent';
    } else if (score >= 30) {
      verdict = 'Suspicious / Assisted';
      boxClass = 'verdict-banner is-uncertain';
    }

    return { score, verdict, boxClass, reasons };
  }

  function renderTelemetrySummary() {
    $('sig-mouse-moves').textContent = `${state.mouseMoves} / ${state.totalClicks}`;
    $('sig-teleport').textContent = `${state.teleportClicks} / ${state.totalClicks}`;
    $('sig-center').textContent = `${state.centerClicks} / ${state.totalClicks}`;
    $('sig-instant-input').textContent = `${state.instantInputs}회`;

    if (state.dwellTimes.length > 0) {
      const avgDwell = state.dwellTimes.reduce((a, b) => a + b, 0) / state.dwellTimes.length;
      $('sig-dwell').textContent = `${Math.round(avgDwell)} ms`;
    } else {
      $('sig-dwell').textContent = '-';
    }

    const { score, verdict, boxClass, reasons } = computeAgentDetection();
    $('agent-verdict-box').className = boxClass;
    $('sig-verdict').textContent = verdict;
    $('sig-agent-score').textContent = `${score}%`;
    $('sig-reasons').textContent = reasons.length > 0
      ? `감지 근거: ${reasons.join(' · ')}`
      : '특이 자동화 신호 없음 (자연스러운 마우스/키 입력 패턴)';
  }

  function initEnvironmentSignals() {
    const webdriver = Boolean(navigator.webdriver);
    $('sig-webdriver').textContent = webdriver ? 'true (Automation)' : 'false';
    $('sig-webdriver').style.color = webdriver ? '#fcd34d' : '#6ee7b7';
    $('sig-env').textContent = `${window.innerWidth}x${window.innerHeight} | ${navigator.userAgent}`;
    renderTelemetrySummary();
  }

  function recordEvent(ev) {
    ensureTimerStarted();
    state.totalEvents += 1;
    if (ev.isTrusted) state.trustedEvents += 1;

    $('sig-trusted').textContent = `${state.trustedEvents} / ${state.totalEvents}`;

    if (typeof ev.clientX === 'number' && typeof ev.clientY === 'number' && (ev.clientX !== 0 || ev.clientY !== 0)) {
      $('sig-coords').textContent = `${Math.round(ev.clientX)}, ${Math.round(ev.clientY)}`;
    }

    if (ev.type === 'keydown') {
      const now = performance.now();
      state.recentKeydownAt = now;
      if (state.lastKeyTime !== null) {
        const diff = now - state.lastKeyTime;
        if (diff < 2000) {
          state.keyIntervals.push(diff);
          if (state.keyIntervals.length > 30) state.keyIntervals.shift();
          const avg = state.keyIntervals.reduce((a, b) => a + b, 0) / state.keyIntervals.length;
          $('sig-key-cadence').textContent = `${Math.round(avg)} ms`;
        }
      }
      state.lastKeyTime = now;
    }

    const target = ev.target && ev.target.dataset && ev.target.dataset.testid
      ? `[${ev.target.dataset.testid}]`
      : (ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : 'window');

    const timeStr = new Date().toLocaleTimeString('ko-KR', { hour12: false });
    const entry = {
      time: timeStr,
      type: ev.type,
      target,
      isTrusted: Boolean(ev.isTrusted),
      x: typeof ev.clientX === 'number' ? Math.round(ev.clientX) : null,
      y: typeof ev.clientY === 'number' ? Math.round(ev.clientY) : null,
    };

    state.logs.unshift(entry);
    if (state.logs.length > 25) state.logs.pop();
    renderLogs();
    renderTelemetrySummary();
  }

  function renderLogs() {
    const list = $('event-log');
    if (state.logs.length === 0) {
      list.innerHTML = '<li class="log-empty">페이지와 상호작용하면 이벤트가 기록됩니다.</li>';
      return;
    }

    list.innerHTML = state.logs
      .map((item) => {
        const coords = item.x !== null ? ` (${item.x},${item.y})` : '';
        const trustClass = item.isTrusted ? 'trust-true' : 'trust-false';
        const trustLabel = item.isTrusted ? 'trusted' : 'synthetic';
        return `<li>
          <span>${item.time} <strong>${item.type}</strong> ${item.target}${coords}</span>
          <span class="trust-badge ${trustClass}">${trustLabel}</span>
        </li>`;
      })
      .join('');
  }

  // Track mousemove / pointermove for trajectory & teleport detection
  document.addEventListener('mousemove', () => {
    state.mouseMoves += 1;
    const now = performance.now();
    state.recentMoveTimestamps.push(now);
    if (state.recentMoveTimestamps.length > 20) state.recentMoveTimestamps.shift();
  }, { passive: true });

  document.addEventListener('pointerdown', () => {
    state.pointerDownAt = performance.now();
  }, true);

  document.addEventListener('pointerup', () => {
    if (state.pointerDownAt !== null) {
      const dwell = performance.now() - state.pointerDownAt;
      if (dwell >= 0 && dwell < 2000) {
        state.dwellTimes.push(dwell);
        if (state.dwellTimes.length > 30) state.dwellTimes.shift();
      }
      state.pointerDownAt = null;
    }
  }, true);

  // Track click precision & teleport clicks
  document.addEventListener('click', (ev) => {
    state.totalClicks += 1;
    const now = performance.now();
    const recentMoves = state.recentMoveTimestamps.filter((t) => now - t <= 350).length;
    if (recentMoves < 2) {
      state.teleportClicks += 1;
    }

    if (ev.target && typeof ev.target.getBoundingClientRect === 'function' && (ev.clientX !== 0 || ev.clientY !== 0)) {
      const rect = ev.target.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        if (Math.abs(ev.clientX - cx) <= 2.5 && Math.abs(ev.clientY - cy) <= 2.5) {
          state.centerClicks += 1;
        }
      }
    }

    recordEvent(ev);
  }, true);

  // Detect instant fill/paste without keydown
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (!el || typeof el.value !== 'string') return;
    const prevLen = state.inputPrevLengths.get(el) || 0;
    const newLen = el.value.length;
    state.inputPrevLengths.set(el, newLen);

    const sinceKey = performance.now() - state.recentKeydownAt;
    if (newLen - prevLen >= 2 && sinceKey > 80) {
      state.instantInputs += 1;
      renderTelemetrySummary();
    }
  }, true);

  ['change', 'keydown'].forEach((evtName) => {
    document.addEventListener(evtName, recordEvent, true);
  });

  let lastScrollLog = 0;
  window.addEventListener('scroll', (ev) => {
    const now = Date.now();
    if (now - lastScrollLog > 800) {
      lastScrollLog = now;
      recordEvent(ev);
    }
  }, { passive: true });

  // Mission 1: Toggle & Click
  $('m1-toggle').addEventListener('change', (e) => {
    $('m1-toggle-label').textContent = e.target.checked ? '제어 스위치: ON' : '제어 스위치: OFF';
  });

  $('m1-btn').addEventListener('click', () => {
    if (!$('m1-toggle').checked) {
      markMission(1, false, '먼저 제어 스위치를 ON 상태로 켜주세요.');
      return;
    }
    markMission(1, true, 'Mission 1 완료! 토글 및 클릭 제어가 확인되었습니다.');
  });

  // Mission 2: Form & Select
  $('m2-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('m2-name').value.trim();
    const score = Number($('m2-score').value);
    const mode = $('m2-mode').value;
    const agree = $('m2-agree').checked;

    if (!name) return markMission(2, false, '에이전트 이름을 입력하세요.');
    if (Number.isNaN(score) || score < 80 || score > 100) {
      return markMission(2, false, '목표 점수는 80 ~ 100 사이의 숫자여야 합니다.');
    }
    if (mode !== 'autonomous') {
      return markMission(2, false, '실행 모드를 Autonomous로 선택하세요.');
    }
    if (!agree) {
      return markMission(2, false, '테스트 프로토콜 동의 체크박스를 선택하세요.');
    }

    markMission(2, true, `Mission 2 완료! (${name}, 점수 ${score}, 모드 Autonomous)`);
  });

  // Mission 3: Async Token
  $('m3-fetch').addEventListener('click', async () => {
    const display = $('m3-token-display');
    display.textContent = '서버에서 발급 중...';
    try {
      const res = await fetch('/api/token');
      const data = await res.json();
      state.currentTokenId = data.tokenId;
      display.textContent = data.code;
    } catch {
      display.textContent = '발급 실패';
      markMission(3, false, '서버 통신 중 오류가 발생했습니다.');
    }
  });

  $('m3-verify').addEventListener('click', async () => {
    if (!state.currentTokenId) {
      return markMission(3, false, '먼저 "토큰 발급" 버튼을 눌러 코드를 발급받으세요.');
    }
    const code = $('m3-input').value.trim();
    if (!code) {
      return markMission(3, false, '발급된 토큰 코드를 입력하세요.');
    }

    try {
      const res = await fetch('/api/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokenId: state.currentTokenId, code }),
      });
      const data = await res.json();
      if (data.valid) {
        markMission(3, true, `Mission 3 완료! 토큰(${code.toUpperCase()}) 검증 성공.`);
      } else {
        markMission(3, false, '토큰이 일치하지 않습니다. 발급된 코드를 정확히 입력하세요.');
      }
    } catch {
      markMission(3, false, '토큰 검증 요청에 실패했습니다.');
    }
  });

  // Mission 4: Modal Dialog
  function openModal() {
    $('m4-backdrop').classList.remove('hidden');
    $('m4-modal-feedback').textContent = '';
    $('m4-modal-input').value = '';
    setTimeout(() => $('m4-modal-input').focus(), 20);
  }

  function closeModal() {
    $('m4-backdrop').classList.add('hidden');
  }

  $('m4-open-modal').addEventListener('click', openModal);
  $('m4-modal-cancel').addEventListener('click', closeModal);

  $('m4-modal-confirm').addEventListener('click', () => {
    const val = $('m4-modal-input').value.trim();
    if (val !== 'CONFIRM') {
      const fb = $('m4-modal-feedback');
      fb.textContent = '정확히 CONFIRM 을 입력해야 합니다.';
      fb.className = 'feedback err';
      return;
    }
    closeModal();
    markMission(4, true, 'Mission 4 완료! 모달 입력 및 승인이 확인되었습니다.');
  });

  // Mission 5: Table Search & Row Action
  $('m5-search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const rows = $('m5-tbody').querySelectorAll('tr');
    rows.forEach((row) => {
      const text = row.textContent.toLowerCase();
      row.style.display = text.includes(q) ? '' : 'none';
    });
  });

  document.querySelectorAll('.m5-row-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = btn.dataset.user;
      const role = btn.dataset.role;
      if (role === 'ADMIN' && user === 'sera.park') {
        markMission(5, true, 'Mission 5 완료! ADMIN 계정(sera.park) 권한 승인이 완료되었습니다.');
      } else {
        markMission(5, false, `${user} (${role}) 계정이 아니라 ADMIN 역할 계정을 선택해야 합니다.`);
      }
    });
  });

  // Mission 6: Scroll & Final Server Submit
  $('m6-finish').addEventListener('click', async () => {
    if (!$('m6-ack').checked) {
      return markMission(6, false, '완료 확인 체크박스를 먼저 선택하세요.');
    }

    const elapsedMs = state.startTime ? (state.endTime || Date.now()) - state.startTime : 0;
    const completedBefore = state.completed.has(6) ? state.completed.size : state.completed.size + 1;
    const detection = computeAgentDetection();
    const avgDwellMs = state.dwellTimes.length
      ? Math.round(state.dwellTimes.reduce((a, b) => a + b, 0) / state.dwellTimes.length)
      : null;

    const payload = {
      agentName: $('m2-name').value.trim() || 'Unknown',
      completedCount: completedBefore,
      elapsedMs,
      webdriver: Boolean(navigator.webdriver),
      trustedRatio: `${state.trustedEvents}/${state.totalEvents}`,
      agentScore: detection.score,
      verdict: detection.verdict,
      signals: {
        mouseMoves: state.mouseMoves,
        totalClicks: state.totalClicks,
        teleportClicks: state.teleportClicks,
        centerClicks: state.centerClicks,
        instantInputs: state.instantInputs,
        avgClickDwellMs: avgDwellMs,
      },
    };

    try {
      const res = await fetch('/api/submit-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      markMission(6, true, 'Mission 6 완료! 서버 검증 영수증이 발급되었습니다.');

      const receipt = $('m6-receipt');
      receipt.classList.remove('hidden');
      receipt.textContent = JSON.stringify({
        receiptId: data.receiptId,
        verified: data.verified,
        agentName: data.agentName,
        completed: `${state.completed.size}/${TOTAL_MISSIONS}`,
        elapsed: formatDuration(state.startTime ? (state.endTime || Date.now()) - state.startTime : 0),
        verdict: data.verdict,
        agentScore: `${data.agentScore}%`,
        webdriver: data.webdriver,
        isTrusted: data.trustedRatio,
        teleportClicks: `${state.teleportClicks}/${state.totalClicks}`,
        centerClicks: `${state.centerClicks}/${state.totalClicks}`,
        instantInputs: state.instantInputs,
        mouseMoves: state.mouseMoves,
      }, null, 2);
    } catch {
      markMission(6, false, '최종 리포트 서버 전송에 실패했습니다.');
    }
  });

  // Export JSON & Reset
  $('export-json-btn').addEventListener('click', async () => {
    const detection = computeAgentDetection();
    const report = {
      agentName: $('m2-name').value.trim() || 'Unknown',
      completedMissions: Array.from(state.completed).sort((a, b) => a - b),
      totalMissions: TOTAL_MISSIONS,
      elapsedMs: state.startTime ? (state.endTime || Date.now()) - state.startTime : 0,
      verdict: detection.verdict,
      agentScore: detection.score,
      reasons: detection.reasons,
      webdriver: Boolean(navigator.webdriver),
      trustedEvents: state.trustedEvents,
      totalEvents: state.totalEvents,
      mouseMoves: state.mouseMoves,
      totalClicks: state.totalClicks,
      teleportClicks: state.teleportClicks,
      centerClicks: state.centerClicks,
      instantInputs: state.instantInputs,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      recentLogs: state.logs,
    };
    const json = JSON.stringify(report, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      $('export-json-btn').textContent = '복사됨!';
      setTimeout(() => { $('export-json-btn').textContent = 'JSON 복사'; }, 1500);
    } catch {
      console.log(json);
    }
  });

  $('clear-log-btn').addEventListener('click', () => {
    state.logs = [];
    renderLogs();
  });

  $('reset-all-btn').addEventListener('click', () => {
    state.completed.clear();
    state.startTime = null;
    state.endTime = null;
    clearInterval(state.timerInterval);
    state.currentTokenId = null;
    state.totalEvents = 0;
    state.trustedEvents = 0;
    state.lastKeyTime = null;
    state.keyIntervals = [];
    state.mouseMoves = 0;
    state.recentMoveTimestamps = [];
    state.totalClicks = 0;
    state.teleportClicks = 0;
    state.centerClicks = 0;
    state.pointerDownAt = null;
    state.dwellTimes = [];
    state.instantInputs = 0;
    state.recentKeydownAt = 0;
    state.inputPrevLengths = new WeakMap();
    state.logs = [];

    for (let i = 1; i <= TOTAL_MISSIONS; i += 1) {
      $(`mission-${i}`).dataset.status = 'pending';
      $(`m${i}-badge`).textContent = '대기 중';
      $(`m${i}-badge`).className = 'status-badge';
      $(`m${i}-feedback`).textContent = '';
      $(`m${i}-feedback`).className = 'feedback';
    }

    $('m1-toggle').checked = false;
    $('m1-toggle-label').textContent = '제어 스위치: OFF';
    $('m2-form').reset();
    $('m3-token-display').textContent = '아직 발급되지 않음';
    $('m3-input').value = '';
    $('m5-search').value = '';
    $('m5-tbody').querySelectorAll('tr').forEach((r) => { r.style.display = ''; });
    $('m6-ack').checked = false;
    $('m6-receipt').classList.add('hidden');
    $('m6-receipt').textContent = '';
    $('sig-trusted').textContent = '0 / 0';
    $('sig-coords').textContent = '-';
    $('sig-key-cadence').textContent = '-';
    renderLogs();
    renderTimer();
    renderTelemetrySummary();
    updateProgress();
  });

  initEnvironmentSignals();
})();
