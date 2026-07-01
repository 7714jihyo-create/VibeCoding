// DOM 요소들
const timerContainer = document.getElementById('timerContainer');
const timerTitle = document.getElementById('timerTitle');
const timerSubtitle = document.getElementById('timerSubtitle');
const progressCircle = document.getElementById('progressCircle');

const timeSettings = document.getElementById('timeSettings');
const digitalDisplay = document.getElementById('digitalDisplay');
const digitalTime = document.getElementById('digitalTime');
const digitalState = document.getElementById('digitalState');

const inputHours = document.getElementById('inputHours');
const inputMinutes = document.getElementById('inputMinutes');
const inputSeconds = document.getElementById('inputSeconds');

const presetsContainer = document.getElementById('presetsContainer');
const presetButtons = document.querySelectorAll('.preset-btn');

const btnStart = document.getElementById('btnStart');
const btnReset = document.getElementById('btnReset');
const pastaContainer = document.getElementById('pastaContainer');
const btnPasta = document.getElementById('btnPasta');
const emojiArea = document.getElementById('emojiArea');

// 타이머 상태 상수 정의
const STATES = {
  IDLE: 'IDLE',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED',
  FINISHED: 'FINISHED'
};

// 애플리케이션 상태 변수
let currentState = STATES.IDLE;
let totalDurationMs = 0;
let timeRemainingMs = 0;
let endTime = 0;
let timerIntervalId = null;
let isPastaMode = false;
let emojiRainIntervalId = null;

// 알람 소리 합성을 위한 Audio Context
let audioCtx = null;
let alarmIntervalId = null;

// SVG 진행률 링 계산
const radius = progressCircle ? progressCircle.r.baseVal.value : 0;
const circumference = 2 * Math.PI * radius;

// SVG 원형의 stroke dash 속성 초기화
if (progressCircle) {
  progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
  progressCircle.style.strokeDashoffset = 0; // 가득 찬 상태
}

/* ==========================================================================
   입력 처리 및 유효성 검사
   ========================================================================== */

function validateInput(input, max) {
  try {
    let value = parseInt(input.value, 10);
    if (isNaN(value) || value < 0) {
      value = 0;
    } else if (value > max) {
      value = max;
    }
    input.value = String(value).padStart(2, '0');
  } catch (error) {
    console.error("Input validation failed:", error);
    input.value = "00";
  }
}

// 각 입력 필드에 유효성 검사 등록
if (inputHours && inputMinutes && inputSeconds) {
  [inputHours, inputMinutes, inputSeconds].forEach(input => {
    input.addEventListener('focus', () => {
      if (input.value === '00' || input.value === '0') {
        input.value = '';
      }
    });

    input.addEventListener('blur', () => {
      const max = input === inputHours ? 23 : 59;
      validateInput(input, max);
    });

    // 키 누름 시 숫자만 입력 가능하도록 제어
    input.addEventListener('keypress', (e) => {
      if (e.key < '0' || e.key > '9') {
        e.preventDefault();
      }
    });

    // 입력값 길이를 최대 2자리로 제한
    input.addEventListener('input', () => {
      if (input.value.length > 2) {
        input.value = input.value.slice(0, 2);
      }
    });
  });
}

/* ==========================================================================
   오디오 합성 (알람음 생성)
   ========================================================================== */

function playAlarmSound() {
  try {
    // 사용자 인터랙션 발생 시 AudioContext 지연 초기화
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(err => console.warn("Failed to resume AudioContext:", err));
    }

    let beepCount = 0;
    
    // 이미 재생 중인 알람이 있다면 먼저 정지
    if (alarmIntervalId) {
      clearInterval(alarmIntervalId);
    }

    // 주기적으로 부드러운 차임벨 소리 재생
    alarmIntervalId = setInterval(() => {
      if (currentState !== STATES.FINISHED || beepCount >= 10) {
        clearInterval(alarmIntervalId);
        alarmIntervalId = null;
        return;
      }

      const now = audioCtx.currentTime;
      
      // 고음과 저음이 교차하는 2톤 차임벨음 생성
      playChimeNote(880, now, 0.15);      // A5 음계
      playChimeNote(1109.73, now + 0.1, 0.2); // C#6 음계
      
      beepCount++;
    }, 1500);

  } catch (e) {
    console.warn("Audio Context initialization failed or is not supported: ", e);
  }
}

function playChimeNote(frequency, startTime, duration) {
  try {
    if (!audioCtx) {
      return;
    }
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startTime);
    
    // 뚝 끊기는 소리를 방지하기 위한 볼륨 페이드아웃 적용
    gainNode.gain.setValueAtTime(0.12, startTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start(startTime);
    osc.stop(startTime + duration);
  } catch (e) {
    console.error("Failed to play chime note:", e);
  }
}

function stopAlarmSound() {
  if (alarmIntervalId) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}

/* ==========================================================================
   파스타 타이머용 이모지 파티클 효과
   ========================================================================== */

function spawnEmoji(emojiText) {
  try {
    if (!emojiArea) {
      return;
    }
    const emoji = document.createElement('div');
    emoji.className = 'emoji-particle';
    emoji.textContent = emojiText;
    
    // 화면상의 랜덤 가로 위치, 회전각, 크기 및 애니메이션 속도 설정
    const startX = Math.random() * 100; // vw 단위
    const rotateAngle = (Math.random() - 0.5) * 720; // -360 ~ 360도 회전
    const scaleFactor = 0.6 + Math.random() * 0.8; // 0.6 ~ 1.4 배율
    const duration = 3 + Math.random() * 2; // 3 ~ 5초 지속
    
    emoji.style.left = `${startX}vw`;
    emoji.style.setProperty('--rotate-angle', `${rotateAngle}deg`);
    emoji.style.setProperty('--scale-factor', String(scaleFactor));
    emoji.style.animationDuration = `${duration}s`;
    
    emojiArea.appendChild(emoji);
    
    // 애니메이션이 끝나면 DOM에서 요소를 확실히 제거하여 메모리 누수 방지
    setTimeout(() => {
      emoji.remove();
    }, duration * 1000);
  } catch (error) {
    console.error("Failed to spawn emoji particle:", error);
  }
}

// 클릭 시 대량의 이모지가 분수처럼 솟구치는 효과
function triggerEmojiBurst() {
  const emojis = ['🍝', '🍅'];
  for (let i = 0; i < 35; i++) {
    setTimeout(() => {
      const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
      spawnEmoji(randomEmoji);
    }, i * 40); // 40ms 간격으로 자연스럽게 생성
  }
}

// 타이머 동작 중 지속적으로 이모지가 흘러내리는 효과 시작
function startEmojiRain() {
  if (emojiRainIntervalId) {
    clearInterval(emojiRainIntervalId);
  }
  
  const emojis = ['🍝', '🍅'];
  emojiRainIntervalId = setInterval(() => {
    if (currentState !== STATES.RUNNING || !isPastaMode) {
      stopEmojiRain();
      return;
    }
    const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
    spawnEmoji(randomEmoji);
  }, 600); // 600ms 마다 1개씩 위로 플로팅
}

// 타이머 일시정지, 종료 또는 리셋 시 이모지 생성을 정지
function stopEmojiRain() {
  if (emojiRainIntervalId) {
    clearInterval(emojiRainIntervalId);
    emojiRainIntervalId = null;
  }
}

/* ==========================================================================
   타이머 핵심 메커니즘
   ========================================================================== */

function getMsFromInputs() {
  const hours = parseInt(inputHours.value, 10) || 0;
  const minutes = parseInt(inputMinutes.value, 10) || 0;
  const seconds = parseInt(inputSeconds.value, 10) || 0;
  return ((hours * 3600) + (minutes * 60) + (seconds)) * 1000;
}

function formatTime(ms) {
  const totalSecs = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateProgressCircle(percent) {
  if (!progressCircle) {
    return;
  }
  // percent는 1.0(시작)에서 0.0(종료) 사이의 실수값
  // stroke-dashoffset의 경우: 0은 가득 찬 상태, circumference는 비어 있는 상태를 의미합니다.
  const offset = circumference - (percent * circumference);
  progressCircle.style.strokeDashoffset = String(offset);
}

function updateUI() {
  if (digitalTime) {
    digitalTime.textContent = formatTime(timeRemainingMs);
  }
  
  // 0으로 나누는 오류 방지
  const percent = totalDurationMs > 0 ? (timeRemainingMs / totalDurationMs) : 0;
  updateProgressCircle(percent);
}

function timerTick() {
  const now = Date.now();
  timeRemainingMs = endTime - now;

  if (timeRemainingMs <= 0) {
    timeRemainingMs = 0;
    updateUI();
    finishTimer();
  } else {
    updateUI();
  }
}

/* ==========================================================================
   상태 전이 (State Transitions)
   ========================================================================== */

function setPreset(seconds) {
  if (currentState !== STATES.IDLE) {
    return;
  }
  
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  if (inputHours && inputMinutes && inputSeconds) {
    inputHours.value = String(h).padStart(2, '0');
    inputMinutes.value = String(m).padStart(2, '0');
    inputSeconds.value = String(s).padStart(2, '0');
  }

  // 프리셋 클릭 시 입력창에 은은하게 커지는 애니메이션 효과 부여
  if (timeSettings) {
    timeSettings.style.transform = 'scale(1.05)';
    setTimeout(() => {
      timeSettings.style.transform = 'scale(1)';
    }, 150);
  }
}

function startTimer() {
  if (currentState === STATES.IDLE) {
    totalDurationMs = getMsFromInputs();
    if (totalDurationMs <= 0) {
      // 00:00:00인 상태에서 시작을 누르면 입력창 흔들기 애니메이션 동작
      if (timeSettings) {
        timeSettings.style.animation = 'shake 0.4s ease';
        setTimeout(() => {
          timeSettings.style.animation = '';
        }, 400);
      }
      return;
    }
    timeRemainingMs = totalDurationMs;
  }

  currentState = STATES.RUNNING;
  endTime = Date.now() + timeRemainingMs;
  
  // 화면 표시 요소 전환
  if (timeSettings) {
    timeSettings.classList.add('hidden');
  }
  if (presetsContainer) {
    presetsContainer.classList.add('hidden');
  }
  if (pastaContainer) {
    pastaContainer.classList.add('hidden');
  }
  if (digitalDisplay) {
    digitalDisplay.classList.remove('hidden');
  }
  
  // 라벨 및 안내 문구 설정
  if (timerTitle) {
    timerTitle.textContent = "Timer Active";
  }
  if (timerSubtitle) {
    timerSubtitle.textContent = "Stay Focused";
  }
  if (digitalState) {
    digitalState.textContent = "Running";
    digitalState.style.color = "var(--accent-secondary)";
  }
  
  // 원형 링 색상 및 그림자 효과 설정
  if (progressCircle) {
    progressCircle.style.stroke = "url(#ringGradient)";
    progressCircle.style.filter = "drop-shadow(0 0 6px var(--accent-secondary))";
  }

  // 버튼 상태 관리
  if (btnStart) {
    btnStart.textContent = "Pause";
    btnStart.classList.add('btn-pause-active');
  }
  if (btnReset) {
    btnReset.disabled = false;
  }

  // 정밀한 타이머 업데이트 루프 시작 (50ms 주기)
  timerIntervalId = setInterval(timerTick, 50);
  
  // 파스타 모드일 경우 이모지 흘러내리는 효과 활성화
  if (isPastaMode) {
    startEmojiRain();
  }
  
  updateUI();
}

function pauseTimer() {
  currentState = STATES.PAUSED;
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  stopEmojiRain(); // 일시정지 시 흘러내림 효과 멈춤
  
  // 일시정지 버튼을 누른 정확한 시점의 남은 밀리초 계산
  timeRemainingMs = Math.max(0, endTime - Date.now());
  
  // UI 라벨 및 스타일 수정
  if (digitalState) {
    digitalState.textContent = "Paused";
    digitalState.style.color = "var(--accent-orange)";
  }
  if (progressCircle) {
    progressCircle.style.filter = "drop-shadow(0 0 6px var(--accent-orange))";
  }
  
  if (btnStart) {
    btnStart.textContent = "Resume";
    btnStart.classList.remove('btn-pause-active');
  }
}

function resetTimer() {
  currentState = STATES.IDLE;
  isPastaMode = false;
  stopEmojiRain(); // 이모지 효과 정리
  
  // 실행 중인 인터벌 타이머 및 알람 소리 정지
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  stopAlarmSound();
  
  // 배경 펄스 알람 효과 제거
  if (timerContainer) {
    timerContainer.classList.remove('alarm-active');
  }
  
  // 화면 표시 요소 복구
  if (timeSettings) {
    timeSettings.classList.remove('hidden');
  }
  if (presetsContainer) {
    presetsContainer.classList.remove('hidden');
  }
  if (pastaContainer) {
    pastaContainer.classList.remove('hidden');
  }
  if (digitalDisplay) {
    digitalDisplay.classList.add('hidden');
  }
  
  // 텍스트 타이틀 초기화
  if (timerTitle) {
    timerTitle.textContent = "Focus Timer";
  }
  if (timerSubtitle) {
    timerSubtitle.textContent = "Maximize Productivity";
  }

  // 진행률 링 다시 채우기
  if (progressCircle) {
    progressCircle.style.stroke = "url(#ringGradient)";
    progressCircle.style.strokeDashoffset = "0";
    progressCircle.style.filter = "drop-shadow(0 0 6px var(--accent-secondary))";
  }

  // 제어 버튼 상태 초기화
  if (btnStart) {
    btnStart.textContent = "시작";
    btnStart.disabled = false;
    btnStart.classList.remove('btn-pause-active');
  }
  if (btnReset) {
    btnReset.disabled = true;
  }
}

function finishTimer() {
  currentState = STATES.FINISHED;
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  stopEmojiRain(); // 완료 시 이모지 배경 효과 정지

  // 파스타 모드 완료 축하 이모지 분수 효과
  if (isPastaMode) {
    triggerEmojiBurst();
  }
  isPastaMode = false;

  // 타이머 종료 상태에 맞게 UI 변경
  if (digitalState) {
    digitalState.textContent = "Finished!";
    digitalState.style.color = "var(--accent-rose)";
  }
  
  if (progressCircle) {
    progressCircle.style.stroke = "var(--accent-rose)";
    progressCircle.style.strokeDashoffset = String(circumference); // 비어 있는 상태
    progressCircle.style.filter = "drop-shadow(0 0 8px var(--accent-rose))";
  }

  if (timerContainer) {
    timerContainer.classList.add('alarm-active');
  }
  
  if (btnStart) {
    btnStart.textContent = "Restart";
    btnStart.disabled = true; // 다시 시작하려면 먼저 Reset을 누르도록 비활성화
  }

  playAlarmSound();
}

/* ==========================================================================
   이벤트 리스너 등록
   ========================================================================== */

if (btnStart) {
  btnStart.addEventListener('click', () => {
    if (currentState === STATES.IDLE || currentState === STATES.PAUSED) {
      startTimer();
    } else if (currentState === STATES.RUNNING) {
      pauseTimer();
    }
  });
}

if (btnReset) {
  btnReset.addEventListener('click', () => {
    resetTimer();
  });
}

// 단축 시간 프리셋 버튼 클릭 이벤트 설정
if (presetButtons) {
  presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const secs = parseInt(btn.getAttribute('data-seconds'), 10);
      setPreset(secs);
    });
  });
}

// 특별 파스타 타이머 버튼 클릭 이벤트 설정
if (btnPasta) {
  btnPasta.addEventListener('click', () => {
    if (currentState !== STATES.IDLE) {
      return;
    }
    
    setPreset(480); // 8분 (480초) 설정
    isPastaMode = true;
    triggerEmojiBurst(); // 이모지 뿜어내기 효과
    startTimer();
  });
}

// 흔들림(shake) 애니메이션 스타일을 CSS에 동적으로 주입
try {
  const styleSheet = document.createElement("style");
  styleSheet.innerText = `
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-6px); }
  40%, 80% { transform: translateX(6px); }
}
`;
  document.head.appendChild(styleSheet);
} catch (error) {
  console.error("Failed to inject shake styleSheet:", error);
}
