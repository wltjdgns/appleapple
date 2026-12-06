// screens-coop.jsx — 2인 협력 모드 전체 UI
// step: 'setup' | 'waiting' | 'playing' | 'result'

const COOP_COLORS = {
  host: 'var(--coop-host-fill)',
  guest: 'var(--coop-guest-fill)',
  both: 'var(--coop-both-fill)',
  hostBorder: 'var(--coop-host)',
  guestBorder: 'var(--coop-guest)',
};

// ─── 게임 밖 화면 공용 스타일 ───────────────────────────────────────────────
const coopUI = {
  page: {
    width: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column',
    padding: '24px 16px', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)'
  },
  block: { margin: 'auto', width: 'min(380px, 100%)', display: 'flex', flexDirection: 'column', gap: 24 },
  title: {
    fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em',
    color: 'var(--ink)', margin: 0
  },
  sub: { fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0', lineHeight: 1.5 },
  btn: {
    display: 'block', width: '100%', minHeight: 48, padding: 14, borderRadius: 12, border: 'none',
    fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, cursor: 'pointer',
    background: 'var(--accent)', color: '#fff'
  },
  link: {
    alignSelf: 'center', minHeight: 44, padding: '0 12px', background: 'none', border: 'none', cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: 'var(--ink-mute)',
    textDecoration: 'underline', textUnderlineOffset: 3
  },
  row: {
    display: 'flex', alignItems: 'center', gap: 12, minHeight: 56,
    background: 'var(--paper)', borderRadius: 12, padding: '10px 14px', border: '1px solid var(--hairline)'
  },
  name: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--ink)' },
};
coopUI.secondary = { ...coopUI.btn, background: 'var(--paper)', color: 'var(--ink)', border: '1px solid var(--hairline)' };
coopUI.disabled = (b, off) => (off ? { ...b, opacity: 0.5, cursor: 'default' } : b);

function CoopBadge({ index, empty }) {
  return (
    <span style={{
      width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
      background: empty ? 'var(--hairline)' : index === 0 ? COOP_COLORS.hostBorder : COOP_COLORS.guestBorder,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: empty ? 'var(--ink-mute)' : '#fff', fontWeight: 700, fontSize: 13
    }}>{index === 0 ? 'P1' : 'P2'}</span>
  );
}

// ─── 보드 렌더 (협력 모드 전용: 두 플레이어 selection 동시 표시) ───────────
// transposed: 세로로 긴 화면에서 판을 돌려 그림 (selection 은 엔진 좌표 그대로 받음)
function CoopGrid({ board, cellSize, mySelection, otherSelection, isHost, appleShape, transposed }) {
  const GAP = 2;
  const PADDING = 4;
  if (transposed) {
    const flip = (s) => s && { r1: s.c1, c1: s.r1, r2: s.c2, c2: s.r2 };
    board = board[0].map((_, c) => board.map(row => row[c]));
    mySelection = flip(mySelection);
    otherSelection = flip(otherSelection);
  }
  const rows = board.length;
  const cols = board[0].length;

  const myColor   = isHost ? COOP_COLORS.host  : COOP_COLORS.guest;
  const otherColor = isHost ? COOP_COLORS.guest : COOP_COLORS.host;

  const inSel = (sel, r, c) =>
    sel && r >= sel.r1 && r <= sel.r2 && c >= sel.c1 && c <= sel.c2;

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
      gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
      gap: GAP, padding: PADDING,
      background: 'var(--paper-warm)',
      borderRadius: 12,
    }}>
      {board.map((row, r) => row.map((apple, c) => {
        const isMine  = inSel(mySelection, r, c);
        const isOther = inSel(otherSelection, r, c);
        const bg = isMine && isOther
          ? COOP_COLORS.both  // 겹침 → 보라
          : isMine   ? myColor
          : isOther  ? otherColor
          : 'transparent';

        return (
          <div key={`${r}-${c}`} style={{
            position: 'relative',
            background: bg,
            borderRadius: 4,
            transition: 'background 0.05s',
          }}>
            {apple > 0 ? (
              <AppleCell n={apple} size={cellSize} shape={appleShape || 'realistic'} selected={false} />
            ) : (
              <div style={{ width: cellSize, height: cellSize }} />
            )}
          </div>
        );
      }))}
    </div>
  );
}

// ─── 협력 게임 화면 ──────────────────────────────────────────────────────────
function CoopGame({ roomId, roomData, userId, isHost, config, appleShape, onFinish, onLeave, breakpoint }) {
  React.useEffect(() => { GameHub.setPlaying(true); return () => GameHub.setPlaying(false); }, []);
  const GAP = 2;
  const PADDING = 4;

  const { isMobile, isTablet, isShortScreen } = breakpoint || {};
  const compact = isMobile || isShortScreen;
  const hudFontSize = compact ? 22 : isTablet ? 30 : 36;
  const playerFontSize = compact ? 16 : 22;

  // board: 2D array (로컬 렌더용)
  const [board, setBoard] = React.useState([]);
  const [mySelection, setMySelection] = React.useState(null);
  const [otherSelection, setOtherSelection] = React.useState(null);
  const [myScore, setMyScore] = React.useState(0);
  const [otherScore, setOtherScore] = React.useState(0);
  const [timeLeft, setTimeLeft] = React.useState(parseInt(config.timeMode) || 120);
  const [isDragging, setIsDragging] = React.useState(false);
  const [dragStart, setDragStart] = React.useState({ x: 0, y: 0 });
  const [cellSize, setCellSize] = React.useState(40);
  const [transposed, setTransposed] = React.useState(false);
  const [floatingTexts, setFloatingTexts] = React.useState([]);
  const [flashMsg, setFlashMsg] = React.useState('');

  const containerRef = React.useRef(null);
  const engineRef    = React.useRef(null);  // host 전용
  const selThrottle  = React.useRef(null);
  const timerRef     = React.useRef(null);
  const unsubRef     = React.useRef(null);
  const finishedRef  = React.useRef(false);
  React.useEffect(() => () => clearTimeout(selThrottle.current), []);

  const rows = config.rows || 10;
  const cols = config.cols || 17;

  // 플레이어 목록에서 상대방 uid 파악
  const otherUid = Object.keys(roomData.players || {}).find(uid => uid !== userId);

  // ── 보드 flat ↔ 2D 변환 ────────────────────────────────────────────────
  const flatTo2D = (flat) => {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      grid.push(flat.slice(r * cols, r * cols + cols));
    }
    return grid;
  };

  const boardTo2D = (flat) => flatTo2D(flat.map(v => v || 0));

  // ── 셀 크기 자동 조절 (판이 들어갈 영역을 ResizeObserver 로 측정) ─────────
  React.useEffect(() => {
    const area = containerRef.current && containerRef.current.parentElement;
    if (!area) return;
    const updateSize = () => {
      const rect = area.getBoundingClientRect();
      const maxW = rect.width  - PADDING * 2;
      const maxH = rect.height - PADDING * 2;
      const fit = (c, r) => Math.min((maxW - (c - 1) * GAP) / c, (maxH - (r - 1) * GAP) / r);
      const normal = fit(cols, rows);
      const turned = fit(rows, cols);
      // 세로로 긴 화면에서는 판을 돌려 사과를 더 크게
      const useTurned = turned > normal * 1.15;
      setTransposed(useTurned);
      setCellSize(Math.floor(Math.max(16, Math.min(useTurned ? turned : normal, 60))));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(area);
    return () => ro.disconnect();
  }, [cols, rows]);

  // ── RTDB 구독 (상태 동기화) ──────────────────────────────────────────
  React.useEffect(() => {
    const unsub = window.listenCoopRoom(roomId, (data) => {
      if (!data) return;

      // 보드 동기화
      if (data.board) {
        const grid = boardTo2D(data.board);
        setBoard(grid);
        // host 엔진도 RTDB board와 동기화 (충돌 방지)
        if (isHost && engineRef.current) {
          engineRef.current.board = grid.map(r => [...r]);
          engineRef.current.score = (data.scores && data.scores[userId]) || 0;
          engineRef.current.updateSumTable();
        }
      }

      // 점수
      if (data.scores) {
        setMyScore(data.scores[userId] || 0);
        if (otherUid) setOtherScore(data.scores[otherUid] || 0);
      }

      // 타이머 (guest는 RTDB timeLeft를 보고 렌더)
      if (!isHost && data.timeLeft !== undefined) {
        setTimeLeft(data.timeLeft);
      }

      // 상대방 selection
      if (data.selections && otherUid && data.selections[otherUid]) {
        setOtherSelection(data.selections[otherUid]);
      } else {
        setOtherSelection(null);
      }

      // guest의 pendingMove 처리 (host만)
      if (isHost && data.pendingMove && otherUid && data.pendingMove[otherUid]) {
        handleGuestMove(data.pendingMove[otherUid]);
      }

      // 종료
      if (data.status === 'finished' && !finishedRef.current) {
        finishedRef.current = true;
        onFinish(data);
      }
    });
    unsubRef.current = unsub;
    return () => { unsub(); };
  }, [roomId, otherUid]);

  // ── Host: GameEngine 초기화 + 보드 push ──────────────────────────────
  React.useEffect(() => {
    if (!isHost) return;

    let boardData;
    if (config.seedType === 'perfect') {
      boardData = SeedGenerator.perfectGen(rows, cols);
    } else {
      boardData = SeedGenerator.randomGen(rows, cols);
    }

    const engine = new GameEngine(rows, cols);
    engine.initBoard(boardData);
    engineRef.current = engine;

    const flat = engine.getBoard().flat();
    setBoard(engine.getBoard().map(r => [...r]));

    window.startCoopGame(roomId, flat, config.timeMode);
  }, []);

  // ── Host: 타이머 ─────────────────────────────────────────────────────
  React.useEffect(() => {
    if (!isHost) return;

    timerRef.current = setInterval(async () => {
      setTimeLeft(prev => {
        const next = prev - 1;
        window.updateCoopTimeLeft(roomId, next);
        if (next <= 0) {
          clearInterval(timerRef.current);
          if (!finishedRef.current) {
            finishedRef.current = true;
            const engine = engineRef.current;
            const total = engine ? engine.getScore() : 0;
            window.finishCoopGame(roomId, total);
          }
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [isHost]);

  // ── Host: guest move 처리 ────────────────────────────────────────────
  const handleGuestMove = async (move) => {
    const engine = engineRef.current;
    if (!engine) return;

    await window.clearCoopPendingMove(roomId, otherUid);

    const { r1, c1, r2, c2 } = move;
    const beforeApples = engine.getRemainingApples();
    const ok = engine.evaluateSelection(r1, c1, r2, c2, config.clearType || 'original');

    if (ok) {
      const removed = beforeApples - engine.getRemainingApples();
      const flat = engine.getBoard().flat();
      const guestScore = (roomData.scores && roomData.scores[otherUid] || 0) + removed;
      await window.updateCoopBoard(roomId, flat, userId, engine.getScore(), otherUid, guestScore);

      if (engine.getRemainingApples() === 0) {
        if (!finishedRef.current) {
          finishedRef.current = true;
          await window.finishCoopGame(roomId, engine.getScore() + guestScore);
        }
      }
    }
  };

  // ── 드래그 선택 계산 (공통) ──────────────────────────────────────────
  const computeSelection = (start, end) => {
    const left   = Math.min(start.x, end.x);
    const right  = Math.max(start.x, end.x);
    const top    = Math.min(start.y, end.y);
    const bottom = Math.max(start.y, end.y);
    const HIT = cellSize * 0.28;

    let r1 = 9999, c1 = 9999, r2 = -1, c2 = -1;
    let found = false;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dc = transposed ? r : c, dr = transposed ? c : r;
        const cx = PADDING + dc * (cellSize + GAP) + cellSize / 2;
        const cy = PADDING + dr * (cellSize + GAP) + cellSize / 2;
        if (cx >= left - HIT && cx <= right + HIT && cy >= top - HIT && cy <= bottom + HIT) {
          r1 = Math.min(r1, r); c1 = Math.min(c1, c);
          r2 = Math.max(r2, r); c2 = Math.max(c2, c);
          found = true;
        }
      }
    }
    return found ? { r1, c1, r2, c2 } : null;
  };

  // 로컬 sum 계산 (UX 피드백용)
  const localSum = (sel) => {
    if (!sel || !board.length) return 0;
    let s = 0;
    for (let r = sel.r1; r <= sel.r2; r++) {
      for (let c = sel.c1; c <= sel.c2; c++) {
        s += (board[r] && board[r][c]) || 0;
      }
    }
    return s;
  };

  // ── 포인터 이벤트 ────────────────────────────────────────────────────
  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, input, textarea, select, a, label, [data-nodrag]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setIsDragging(true);
    setDragStart({ x, y });
    const sel = computeSelection({ x, y }, { x, y });
    setMySelection(sel);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sel = computeSelection(dragStart, { x, y });
    setMySelection(sel);

    // selection throttle: 80ms마다 RTDB 업데이트
    if (!selThrottle.current) {
      selThrottle.current = setTimeout(async () => {
        selThrottle.current = null;
        if (sel) await window.updateCoopSelection(roomId, userId, sel);
      }, 80);
    }
  };

  const handlePointerUp = async () => {
    if (!isDragging) return;
    setIsDragging(false);
    clearTimeout(selThrottle.current);
    selThrottle.current = null;
    await window.updateCoopSelection(roomId, userId, null);

    if (!mySelection) { setMySelection(null); return; }

    if (isHost) {
      // host: 직접 엔진 적용
      const engine = engineRef.current;
      if (!engine) { setMySelection(null); return; }

      const beforeApples = engine.getRemainingApples();
      const ok = engine.evaluateSelection(
        mySelection.r1, mySelection.c1, mySelection.r2, mySelection.c2,
        config.clearType || 'original'
      );

      if (ok) {
        const removed = beforeApples - engine.getRemainingApples();
        const flat = engine.getBoard().flat();
        const guestScore = roomData.scores && otherUid ? (roomData.scores[otherUid] || 0) : undefined;
        await window.updateCoopBoard(roomId, flat, userId, engine.getScore(), otherUid, guestScore);
        showCombo(removed);

        if (engine.getRemainingApples() === 0 && !finishedRef.current) {
          finishedRef.current = true;
          const total = engine.getScore() + (guestScore || 0);
          await window.finishCoopGame(roomId, total);
        }
      }
    } else {
      // guest: pendingMove 전송
      const sum = localSum(mySelection);
      const isMatch = config.clearType === 'multiples'
        ? (sum % 10 === 0 && sum > 0 && sum <= 50)
        : (sum === 10);

      if (isMatch) {
        await window.sendCoopMove(
          roomId, userId,
          mySelection.r1, mySelection.c1, mySelection.r2, mySelection.c2
        );
      }
    }

    setMySelection(null);
  };

  const showCombo = (removed) => {
    let msg = '';
    if (removed >= 4) msg = 'Excellent!!';
    else if (removed === 3) msg = 'Great!';
    else if (removed === 2) msg = 'Good!';
    if (!msg) return;
    const id = Date.now();
    setFloatingTexts(p => [...p, { id, text: `${msg} +${removed}` }]);
    setTimeout(() => setFloatingTexts(p => p.filter(t => t.id !== id)), 900);
  };

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const players = roomData.players || {};
  const myName    = players[userId]    ? players[userId].displayName    : 'P1';
  const otherName = otherUid && players[otherUid] ? players[otherUid].displayName : 'P2';
  const totalScore = myScore + otherScore;
  const warn = timeLeft <= 10;

  const myDot    = isHost ? COOP_COLORS.hostBorder : COOP_COLORS.guestBorder;
  const otherDot = isHost ? COOP_COLORS.guestBorder : COOP_COLORS.hostBorder;
  const label = { fontSize: 12, color: 'var(--ink-mute)' };
  const bigNum = { fontSize: hudFontSize, fontFamily: 'var(--font-num)', fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums' };
  const playerStat = (name, dot, score) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 0 }}>
      <span style={{ ...label, display: 'flex', alignItems: 'center', gap: 4, maxWidth: compact ? 76 : 140 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: dot, flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
      </span>
      <span style={{ ...bigNum, fontSize: playerFontSize, fontWeight: 700, marginTop: 2 }}>{score}</span>
    </div>
  );

  return (
    <div
      style={{
        width: '100%', height: '100%',
        background: 'var(--paper)',
        display: 'flex', flexDirection: 'column', gap: compact ? 6 : 12,
        padding: compact ? 8 : isTablet ? '16px 20px' : '24px 32px',
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        fontFamily: 'var(--font-body)', position: 'relative', overflow: 'hidden'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* HUD */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
        padding: compact ? '4px 8px' : '8px 12px', color: 'var(--ink)', whiteSpace: 'nowrap', flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 12 : 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={label}>합계</span>
            <span style={bigNum}>{totalScore}</span>
          </div>
          <div style={{ width: 1, height: 32, background: 'var(--hairline)' }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={label}>남은 시간</span>
            <span style={{
              ...bigNum,
              color: warn ? 'var(--apple)' : 'var(--ink)',
              animation: warn ? 'pulse 0.8s infinite' : 'none'
            }}>{formatTime(timeLeft)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 12 : 20, minWidth: 0 }}>
          {playerStat(myName, myDot, myScore)}
          {playerStat(otherName, otherDot, otherScore)}
          <button
            onClick={() => { if (window.confirm(isHost ? '나가면 방이 닫힙니다. 나갈까요?' : '게임에서 나갈까요?')) onLeave(); }}
            style={{ ...coopUI.secondary, width: 'auto', minHeight: 40, padding: compact ? '6px 12px' : '8px 16px', fontSize: compact ? 13 : 15 }}
          >나가기</button>
        </div>
      </div>

      {/* 보드 영역 (크기 측정 대상) */}
      <div style={{
        flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', cursor: 'crosshair',
        display: 'flex', justifyContent: 'center', alignItems: 'center'
      }}>
        <div ref={containerRef} style={{ position: 'relative' }}>
          {board.length > 0 && (
            <CoopGrid
              board={board}
              cellSize={cellSize}
              mySelection={mySelection}
              otherSelection={otherSelection}
              isHost={isHost}
              appleShape={appleShape}
              transposed={transposed}
            />
          )}
        </div>

        {/* 드래그 합계 표시 */}
        {mySelection && (() => {
          const sum = isHost
            ? (engineRef.current ? engineRef.current.getAreaSum(mySelection.r1, mySelection.c1, mySelection.r2, mySelection.c2) : localSum(mySelection))
            : localSum(mySelection);
          const isMatch = config.clearType === 'multiples'
            ? (sum % 10 === 0 && sum > 0 && sum <= 50)
            : (sum === 10);
          return (
            <div style={{
              position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
              background: isMatch ? 'var(--apple)' : 'var(--ink)',
              color: isMatch ? '#fff' : 'var(--paper)', borderRadius: 10, padding: '4px 12px',
              fontFamily: 'var(--font-num)', fontSize: compact ? 16 : 20, fontWeight: 700,
              fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 100
            }}>
              {sum}
            </div>
          );
        })()}

        {/* 콤보 텍스트 */}
        {floatingTexts.map(t => (
          <div key={t.id} className="combo-text" style={{ top: '40%', left: 0, right: 0, textAlign: 'center', fontSize: compact ? 24 : 32, whiteSpace: 'nowrap' }}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 방 대기실 ─────────────────────────────────────────────────────────────
function CoopWaiting({ roomId, roomData, userId, isHost, onStartGame, onLeave }) {
  const players = roomData.players || {};
  const uids = Object.keys(players);
  const canStart = isHost && uids.length === 2;

  const copyCode = () => {
    if (navigator.clipboard) navigator.clipboard.writeText(roomId);
  };

  return (
    <div style={coopUI.page}>
      <div style={coopUI.block}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={coopUI.title}>대기 중</h1>
          <p style={coopUI.sub}>친구에게 방 코드를 알려주세요. 2명이 모이면 시작할 수 있어요.</p>
        </div>

        {/* 방 코드 */}
        <div style={{ ...coopUI.row, cursor: 'pointer', justifyContent: 'space-between' }} onClick={copyCode} title="클릭해서 복사">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: 'var(--ink-mute)', marginBottom: 2 }}>방 코드</div>
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 700, color: 'var(--ink)', letterSpacing: '0.08em',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
            }}>
              {roomId}
            </div>
          </div>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)', flexShrink: 0 }}>복사</span>
        </div>

        {/* 플레이어 목록 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {uids.map((uid, i) => (
            <div key={uid} style={{ ...coopUI.row, borderColor: uid === userId ? 'var(--leaf-text)' : 'var(--hairline)' }}>
              <CoopBadge index={i} />
              <span style={coopUI.name}>{players[uid].displayName}</span>
              {uid === userId && <span style={{ fontSize: 12, color: 'var(--ink-mute)', flexShrink: 0 }}>나</span>}
            </div>
          ))}
          {uids.length < 2 && (
            <div style={{ ...coopUI.row, borderStyle: 'dashed', background: 'transparent' }}>
              <CoopBadge index={1} empty />
              <span style={{ color: 'var(--ink-mute)', fontSize: 14 }}>친구를 기다리는 중...</span>
            </div>
          )}
        </div>

        {/* 버튼 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isHost && (
            <button onClick={onStartGame} disabled={!canStart} style={coopUI.disabled(coopUI.btn, !canStart)}>
              {canStart ? '게임 시작' : '친구를 기다리는 중...'}
            </button>
          )}
          {!isHost && (
            <div style={{ padding: 14, textAlign: 'center', color: 'var(--ink-mute)', fontSize: 14 }}>
              방장이 게임을 시작하길 기다리는 중...
            </div>
          )}
          <button onClick={onLeave} style={coopUI.secondary}>나가기</button>
        </div>
      </div>
    </div>
  );
}

// ─── 결과 화면 ─────────────────────────────────────────────────────────────
function CoopResult({ roomData, userId, earned, onBack }) {
  const players = roomData.players || {};
  const scores  = roomData.scores  || {};
  const result  = roomData.result  || {};
  const uids = Object.keys(players);
  const totalScore = result.totalScore || Object.values(scores).reduce((a, b) => a + b, 0);

  return (
    <div style={coopUI.page}>
      <div style={{ ...coopUI.block, textAlign: 'center' }}>
        <div>
          <h1 style={coopUI.title}>협력 완료</h1>
          <p style={coopUI.sub}>두 사람이 힘을 합쳐 수확했어요</p>
        </div>

        {/* 합산 점수 */}
        <div style={{ background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16, padding: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-mute)', marginBottom: 6 }}>함께 딴 사과</div>
          <div style={{ fontSize: 48, fontFamily: 'var(--font-num)', fontWeight: 800, lineHeight: 1, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
            {totalScore}
          </div>
        </div>

        {/* 개인 기여 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
          {uids.map((uid, i) => (
            <div key={uid} style={{ ...coopUI.row, borderColor: uid === userId ? 'var(--leaf-text)' : 'var(--hairline)' }}>
              <CoopBadge index={i} />
              <span style={coopUI.name}>
                {players[uid].displayName}
                {uid === userId && <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>나</span>}
              </span>
              <span style={{ fontFamily: 'var(--font-num)', fontSize: 20, fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                {scores[uid] || 0}
              </span>
            </div>
          ))}
        </div>

        {earned && (earned.lines.length > 0 || earned.error) && <CoinEarned earned={earned} />}

        <button onClick={onBack} style={coopUI.btn}>메인으로 돌아가기</button>
        <AdSlot place="result" style={{ marginTop: 16 }} />
      </div>
    </div>
  );
}

// ─── 방 참가 (코드 입력) ───────────────────────────────────────────────────
function CoopJoin({ userId, displayName, onJoined, onBack }) {
  const [code, setCode] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleJoin = async () => {
    const id = code.trim();
    if (!id) return;
    setLoading(true); setError('');
    try {
      const { cleanup } = await window.joinCoopRoom(id, userId, displayName);
      onJoined(id, cleanup);
    } catch (e) {
      setError(e.message || '참가에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const off = !code.trim() || loading;

  return (
    <div style={coopUI.page}>
      <div style={{ ...coopUI.block, gap: 16 }}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={coopUI.title}>코드로 참가</h1>
          <p style={coopUI.sub}>친구에게 받은 방 코드를 입력하세요</p>
        </div>

        <input
          type="text"
          value={code}
          onChange={e => { setCode(e.target.value); setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter') handleJoin(); }}
          placeholder="방 코드"
          style={{
            width: '100%', minHeight: 48, padding: '12px 16px', borderRadius: 12,
            border: error ? '1px solid var(--apple)' : '1px solid var(--hairline)',
            fontFamily: 'var(--font-mono)', fontSize: 18, textAlign: 'center',
            background: 'var(--surface)', color: 'var(--ink)',
            outline: 'none', boxSizing: 'border-box', letterSpacing: '0.05em'
          }}
          autoFocus
        />
        {error && <div style={{ color: 'var(--danger-text)', fontSize: 14, textAlign: 'center' }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button onClick={handleJoin} disabled={off} style={coopUI.disabled(coopUI.btn, off)}>
            {loading ? '참가 중...' : '참가하기'}
          </button>
          <button onClick={onBack} style={coopUI.link}>뒤로</button>
        </div>
      </div>
    </div>
  );
}

// ─── 최상위 CoopScreen ──────────────────────────────────────────────────────
function CoopScreen({ user, config, appleShape, onBack, breakpoint }) {
  // step: 'select' | 'waiting' | 'playing' | 'result'
  const [step, setStep]       = React.useState('select');
  const [roomId, setRoomId]   = React.useState('');
  const [roomData, setRoomData] = React.useState(null);
  const [isHost, setIsHost]   = React.useState(false);
  const [error, setError]     = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [subStep, setSubStep] = React.useState('menu'); // 'menu' | 'join'

  const cleanupRef   = React.useRef(null);
  const unsubRef     = React.useRef(null);

  // 협력은 코인을 쓰지 않고, 끝까지 한 판에 오늘의 첫 판 보너스만 준다 (방·시작 시각마다 한 번)
  const [coopEarned, setCoopEarned] = React.useState(null);
  React.useEffect(() => {
    if (step !== 'result' || !roomId) return;
    let alive = true;
    const key = 'coop:' + roomId + ':' + (roomData && roomData.startedAt);
    grantCoins(key, '오늘의 첫 판', claimDailyCoins).then(e => alive && setCoopEarned(e));
    return () => { alive = false; };
  }, [step, roomId]);

  const userId      = user ? user.uid : null;
  const displayName = user ? (user.displayName || user.name || '플레이어') : '플레이어';

  // ── 방 리스닝 시작 ──
  const startListening = (rid) => {
    if (unsubRef.current) unsubRef.current();
    const unsub = window.listenCoopRoom(rid, (data) => {
      if (!data) {
        if (unsubRef.current) { unsubRef.current(); unsubRef.current = null; }
        if (cleanupRef.current) { cleanupRef.current(); cleanupRef.current = null; }
        setStep('select'); setSubStep('menu'); setRoomId(''); setRoomData(null);
        setError('방장이 나가서 방이 닫혔습니다.');
        return;
      }
      setRoomData(data);
      if (data.status === 'playing' && step !== 'playing' && step !== 'result') {
        setStep('playing');
      }
      if (data.status === 'finished' && step !== 'result') {
        setStep('result');
      }
    });
    unsubRef.current = unsub;
  };

  // ── 방 만들기 ──
  const handleCreate = async () => {
    if (!userId) { setError('로그인이 필요합니다.'); return; }
    setLoading(true); setError('');
    try {
      const { roomId: rid, cleanup } = await window.createCoopRoom(config, userId, displayName);
      cleanupRef.current = cleanup;
      setRoomId(rid);
      setIsHost(true);
      startListening(rid);
      setStep('waiting');
    } catch (e) {
      setError(e.message || '방 생성에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // ── 방 참가 완료 ──
  const handleJoined = (rid, cleanup) => {
    cleanupRef.current = cleanup;
    setRoomId(rid);
    setIsHost(false);
    startListening(rid);
    setStep('waiting');
  };

  // ── 게임 시작 (host) ──
  const handleStartGame = () => {
    // CoopGame 컴포넌트 내부에서 board 생성 및 startCoopGame 호출
    setStep('playing');
  };

  // ── 종료 처리 ──
  const handleFinish = (data) => {
    setRoomData(data);
    setStep('result');
  };

  // ── 나가기 ──
  const handleLeave = async () => {
    if (unsubRef.current) { unsubRef.current(); unsubRef.current = null; }
    if (cleanupRef.current) { cleanupRef.current(); cleanupRef.current = null; }
    if (roomId && userId) {
      try { await window.leaveCoopRoom(roomId, userId, isHost); } catch (e) {}
    }
    setStep('select');
    setSubStep('menu');
    setRoomId('');
    setRoomData(null);
  };

  // ── 언마운트 정리 ──
  React.useEffect(() => {
    return () => {
      if (unsubRef.current) unsubRef.current();
      if (cleanupRef.current) cleanupRef.current();
    };
  }, []);

  // ── 렌더 ──
  if (step === 'select') {
    if (subStep === 'join') {
      return (
        <CoopJoin
          userId={userId}
          displayName={displayName}
          onJoined={handleJoined}
          onBack={() => setSubStep('menu')}
        />
      );
    }

    return (
      <div style={coopUI.page}>
        <div style={{ ...coopUI.block, textAlign: 'center' }}>
          <div>
            <h1 style={{ ...coopUI.title, fontSize: 26 }}>협력 모드</h1>
            <p style={coopUI.sub}>친구와 같은 판을 함께 비워요</p>
            <p style={{ ...coopUI.sub, fontSize: 13, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: COOP_COLORS.hostBorder }} /> 초록 P1
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: COOP_COLORS.guestBorder, marginLeft: 8 }} /> 파랑 P2
            </p>
          </div>

          {error && (
            <div style={{ padding: '10px 14px', background: 'var(--paper)', borderRadius: 12, border: '1px solid var(--hairline)', color: 'var(--danger-text)', fontSize: 14 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button onClick={handleCreate} disabled={loading} style={coopUI.disabled(coopUI.btn, loading)}>
              {loading ? '생성 중...' : '방 만들기'}
            </button>
            <button onClick={() => setSubStep('join')} disabled={loading} style={coopUI.secondary}>
              코드로 참가
            </button>
            <button onClick={onBack} style={coopUI.link}>
              뒤로
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'waiting' && roomData) {
    return (
      <CoopWaiting
        roomId={roomId}
        roomData={roomData}
        userId={userId}
        isHost={isHost}
        onStartGame={handleStartGame}
        onLeave={handleLeave}
      />
    );
  }

  if (step === 'playing' && roomData) {
    return (
      <CoopGame
        roomId={roomId}
        roomData={roomData}
        userId={userId}
        isHost={isHost}
        config={config}
        appleShape={appleShape}
        onFinish={handleFinish}
        onLeave={handleLeave}
        breakpoint={breakpoint}
      />
    );
  }

  if (step === 'result' && roomData) {
    return (
      <CoopResult
        roomData={roomData}
        userId={userId}
        earned={coopEarned}
        onBack={() => { handleLeave(); onBack(); }}
      />
    );
  }

  // 로딩 중
  return (
    <div style={coopUI.page}>
      <div style={{ margin: 'auto', color: 'var(--ink-mute)', fontSize: 16 }}>로딩 중...</div>
    </div>
  );
}
