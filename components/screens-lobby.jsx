// screens-lobby.jsx - 멀티플레이 로비 화면

function LobbyScreen({ user, config, onConfigChange, onGameStart, onBack, onCoopMode, initialRoomId, initialIsHost, breakpoint }) {
  // step: 'select' | 'create' | 'waiting' | 'matching' | 'browse'
  const { isDesktop, isShortScreen } = breakpoint || {};
  const [step, setStep] = React.useState(initialRoomId ? 'waiting' : 'select');
  const [roomTitle, setRoomTitle] = React.useState('');
  const [roomPassword, setRoomPassword] = React.useState('');
  const [coinsAllowed, setCoinsAllowed] = React.useState(false);
  const [roomId, setRoomId] = React.useState(initialRoomId || '');
  const [roomData, setRoomData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [isHost, setIsHost] = React.useState(initialIsHost || false);
  const [cleanupFn, setCleanupFn] = React.useState(null);
  const [chatMessages, setChatMessages] = React.useState([]);
  const [chatInput, setChatInput] = React.useState('');
  const [chatVisible, setChatVisible] = React.useState(true);
  const [lobbyTab, setLobbyTab] = React.useState('waiting');
  const [allRooms, setAllRooms] = React.useState([]);
  const [passwordPrompt, setPasswordPrompt] = React.useState(null); // { roomId, hostName }
  const [passwordInput, setPasswordInput] = React.useState('');
  const unsubscribeRef = React.useRef(null);
  const chatUnsubRef = React.useRef(null);
  const browseUnsubRef = React.useRef(null);
  const chatBottomRef = React.useRef(null);
  const hasJoinedRef = React.useRef(!!initialRoomId);

  const userId = user ? user.uid : null;
  const displayName = user ? (user.displayName || user.name || '플레이어') : '플레이어';

  // 로비 내부 스텝 전환 (히스토리에 추가)
  const goToStep = (nextStep) => {
    if (nextStep !== 'matching') {
      window.history.pushState({ screen: 'lobby', step: nextStep }, '');
    }
    setStep(nextStep);
  };

  React.useEffect(() => {
    if (initialRoomId) {
      listenToRoom(initialRoomId);
      listenToChat(initialRoomId);
    }

    // 로비 내부 뒤로가기 처리
    const handlePop = (e) => {
      const state = e.state || {};
      if (state.screen === 'lobby' && state.step) {
        if (state.step === 'waiting') {
          // waiting으로 뒤로가기 시 방 나가기
          handleLeave();
        } else {
          setStep(state.step);
          setError('');
        }
      } else if (state.screen !== 'lobby') {
        // 로비 밖으로 나가는 경우 onBack 호출
        onBack();
      }
    };

    window.addEventListener('popstate', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
    };
  }, []);

  const listenToChat = (rid) => {
    if (chatUnsubRef.current) chatUnsubRef.current();
    chatUnsubRef.current = window.listenChat(rid, (msgs) => {
      setChatMessages(msgs);
      setTimeout(() => {
        if (chatBottomRef.current) chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    });
  };

  const listenToRoom = (rid) => {
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
    }
    const unsub = window.listenRoom(rid, (data) => {
      if (!data) {
        setError('방이 사라졌습니다.');
        setStep('select');
        return;
      }

      // 강퇴 감지: 이미 방에 입장한 상태에서 내 uid가 사라진 경우
      const players = data.players || {};
      if (hasJoinedRef.current && userId && !players[userId]) {
        if (unsubscribeRef.current) { unsubscribeRef.current(); unsubscribeRef.current = null; }
        if (chatUnsubRef.current) { chatUnsubRef.current(); chatUnsubRef.current = null; }
        hasJoinedRef.current = false;
        setRoomData(null);
        setRoomId('');
        setIsHost(false);
        setChatMessages([]);
        setError('방장에 의해 강퇴되었습니다.');
        setStep('select');
        return;
      }
      if (userId && players[userId]) hasJoinedRef.current = true;

      // 호스트 이양 감지: Firebase의 host 필드가 나로 바뀐 경우
      if (userId && data.host === userId) {
        setIsHost(true);
      }

      setRoomData(data);

      if (data.status === 'playing' && data.boardData) {
        // 게스트는 boardData를 받아서 게임 시작
        const players = data.players || {};
        const meIsHost = data.host === userId;
        if (!meIsHost) {
          if (unsubscribeRef.current) {
            unsubscribeRef.current();
            unsubscribeRef.current = null;
          }
          onGameStart({
            roomId: rid,
            players: players,
            boardData: data.boardData,
            isHost: false,
            userId: userId,
            coinsAllowed: !!(data.config && data.config.coinsAllowed),
            startTime: data.startTime
          });
        }
      }

      if (data.status === 'finished') {
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }
      }
    });
    unsubscribeRef.current = unsub;
  };

  const handleCreateRoom = async () => {
    if (!userId) { setError('로그인 정보가 없습니다. 새로고침 후 다시 시도해주세요.'); return; }
    setLoading(true);
    setError('');
    try {
      const pw = roomPassword.trim();
      const title = roomTitle.trim() || `${displayName}의 방`;
      const isPublic = !pw;
      const { roomId: rid, cleanup } = await window.createRoom({ ...config, coinsAllowed }, isPublic, userId, displayName, null, pw || null, title);
      setRoomId(rid);
      setIsHost(true);
      setCleanupFn(() => cleanup);
      hasJoinedRef.current = true;
      listenToRoom(rid);
      listenToChat(rid);
      goToStep('waiting');
    } catch (e) {
      setError(e.message || '방 생성에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleRandomMatch = async () => {
    if (!userId) { setError('로그인 정보가 없습니다. 새로고침 후 다시 시도해주세요.'); return; }
    setStep('matching');
    setError('');
    try {
      const { roomId: rid, isHost: iAmHost, cleanup } = await window.findOrCreatePublicRoom(config, userId, displayName);
      setRoomId(rid);
      setIsHost(iAmHost);
      setCleanupFn(() => cleanup);
      hasJoinedRef.current = true;
      listenToRoom(rid);
      listenToChat(rid);
      goToStep('waiting');
    } catch (e) {
      setError(e.message || '매칭에 실패했습니다.');
      setStep('select');
    }
  };

  const handleStartGame = async () => {
    if (!isHost || !roomId) return;
    const players = roomData ? (roomData.players || {}) : {};
    if (Object.keys(players).length < 2) {
      setError('2명 이상이어야 게임을 시작할 수 있습니다.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      let boardData;
      if (config.seedType === 'perfect') {
        boardData = SeedGenerator.perfectGen(config.rows, config.cols);
      } else {
        boardData = SeedGenerator.randomGen(config.rows, config.cols);
      }

      // 3초 카운트다운 (모든 플레이어에게 broadcast)
      await window.setRoomCountdown(roomId, 3);
      await new Promise(resolve => {
        let count = 3;
        const iv = setInterval(async () => {
          count--;
          if (count > 0) {
            await window.setRoomCountdown(roomId, count);
          } else {
            clearInterval(iv);
            await window.setRoomCountdown(roomId, null);
            resolve();
          }
        }, 1000);
      });

      const startTime = await window.startMultiGame(roomId, boardData);

      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }

      onGameStart({
        roomId: roomId,
        players: players,
        boardData: boardData,
        isHost: true,
        userId: userId,
        coinsAllowed: !!(roomData && roomData.config && roomData.config.coinsAllowed),
        startTime
      });
    } catch (e) {
      setError(e.message || '게임 시작에 실패했습니다.');
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    hasJoinedRef.current = false;
    if (roomId && userId) {
      try {
        await window.leaveRoom(roomId, userId, isHost);
      } catch (e) {
        console.error('leaveRoom error:', e);
      }
    }
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
    if (chatUnsubRef.current) {
      chatUnsubRef.current();
      chatUnsubRef.current = null;
    }
    if (browseUnsubRef.current) {
      browseUnsubRef.current();
      browseUnsubRef.current = null;
    }
    if (cleanupFn) cleanupFn();
    setRoomId('');
    setRoomData(null);
    setIsHost(false);
    setChatMessages([]);
    setChatInput('');
    setRoomTitle('');
    setRoomPassword('');
    setPasswordPrompt(null);
    setStep('select');
  };

  const copyRoomCode = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(roomId);
    }
  };

  const pageStyle = {
    width: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column',
    background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
    padding: '32px 16px', boxSizing: 'border-box'
  };

  const cardStyle = {
    width: 'min(480px, 100%)', margin: 'auto', boxSizing: 'border-box',
    background: 'var(--paper)', borderRadius: 16,
    border: '1px solid var(--hairline)',
    padding: 'clamp(18px, 5vw, 28px)',
    display: 'flex', flexDirection: 'column', gap: 20
  };

  const sectionTitle = {
    fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700,
    letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0
  };

  const subtitleStyle = { fontSize: 14, color: 'var(--ink-mute)', lineHeight: 1.5, margin: '6px 0 0' };

  const labelStyle = {
    fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)',
    marginBottom: 6, display: 'block'
  };

  const inputStyle = {
    width: '100%', minWidth: 0, padding: '13px 14px',
    borderRadius: 12, border: '1px solid var(--hairline)',
    fontFamily: 'var(--font-body)', fontSize: 16,
    background: 'var(--surface)', color: 'var(--ink)',
    outline: 'none', boxSizing: 'border-box'
  };

  const segmentBase = {
    flex: '1 1 0', minWidth: 0, minHeight: 44, padding: '10px 6px', borderRadius: 10,
    border: '1px solid var(--hairline)',
    cursor: 'pointer', fontFamily: 'var(--font-body)',
    fontSize: 14, fontWeight: 600, transition: 'background 0.15s'
  };

  const linkButton = {
    alignSelf: 'center', minHeight: 44, padding: '0 12px',
    background: 'transparent', border: 'none', cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)',
    textDecoration: 'underline', textUnderlineOffset: 3
  };

  const errorBox = (fontSize = 14) => (
    <div style={{
      padding: '12px 14px', background: 'var(--danger-bg)', borderRadius: 10,
      border: '1px solid var(--danger-line)', color: 'var(--danger)', fontSize
    }}>{error}</div>
  );

  const segmentGroup = (label, options) => (
    <div>
      <span style={labelStyle}>{label}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        {options.map(({ key, text, on, pick }) => (
          <button key={key} onClick={pick} style={{
            ...segmentBase,
            background: on ? 'var(--ink)' : 'var(--surface)',
            color: on ? 'var(--paper)' : 'var(--ink)',
            borderColor: on ? 'var(--ink)' : 'var(--hairline)'
          }}>{text}</button>
        ))}
      </div>
    </div>
  );

  if (step === 'select') {
    return (
      <div style={pageStyle}>
        <div style={{ width: 'min(340px, 100%)', margin: 'auto', textAlign: 'center' }}>
          <h1 style={{ ...sectionTitle, fontSize: 26 }}>멀티플레이</h1>
          <p style={subtitleStyle}>방을 만들거나 열린 방에 들어가세요</p>

          {error && <div style={{ marginTop: 20, textAlign: 'left' }}>{errorBox()}</div>}

          <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <window.PrimaryButton variant="primary" onClick={() => goToStep('create')}>
              방 만들기
            </window.PrimaryButton>
            <window.PrimaryButton
              variant="secondary"
              onClick={() => {
                if (browseUnsubRef.current) browseUnsubRef.current();
                browseUnsubRef.current = window.listenRooms(setAllRooms);
                goToStep('browse');
              }}
            >
              방 목록 보기
            </window.PrimaryButton>
            <window.PrimaryButton variant="secondary" onClick={handleRandomMatch}>
              랜덤 매칭
            </window.PrimaryButton>
            {onCoopMode && (
              <window.PrimaryButton variant="secondary" onClick={onCoopMode}>
                협력 모드
              </window.PrimaryButton>
            )}
          </div>

          <button onClick={onBack} style={{ ...linkButton, marginTop: 16 }}>처음으로</button>
        </div>
      </div>
    );
  }

  if (step === 'create') {
    return (
      <div style={pageStyle}>
        <div style={cardStyle}>
          <h1 style={sectionTitle}>방 만들기</h1>

          {error && errorBox()}

          {segmentGroup('시간 모드', [['120', '2분'], ['infinite', '무한']].map(([val, text]) => ({
            key: val, text, on: config.timeMode === val, pick: () => onConfigChange('timeMode', val)
          })))}

          {segmentGroup('보드 크기', [
            { cols: 17, rows: 10, label: '17×10' },
            { cols: 14, rows: 8, label: '14×8' },
            { cols: 10, rows: 6, label: '10×6' }
          ].map(({ cols, rows, label }) => ({
            key: label, text: label, on: config.cols === cols && config.rows === rows,
            pick: () => { onConfigChange('cols', cols); onConfigChange('rows', rows); }
          })))}

          {segmentGroup('보드 타입', [['random', '랜덤'], ['perfect', '퍼펙트']].map(([val, text]) => ({
            key: val, text, on: config.seedType === val, pick: () => onConfigChange('seedType', val)
          })))}

          {segmentGroup('클리어 조건', [['original', '오리지널(10)'], ['multiples', '10의 배수']].map(([val, text]) => ({
            key: val, text, on: config.clearType === val, pick: () => onConfigChange('clearType', val)
          })))}

          {segmentGroup('코인 사용', [[false, '불가능'], [true, '가능']].map(([val, text]) => ({
            key: text, text, on: coinsAllowed === val, pick: () => setCoinsAllowed(val)
          })))}

          <div>
            <span style={labelStyle}>방 제목</span>
            <input
              style={inputStyle}
              type="text"
              maxLength={30}
              placeholder={`${displayName}의 방`}
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
            />
          </div>

          <div>
            <span style={labelStyle}>비밀번호 (선택, 입력하면 비밀방)</span>
            <input
              style={inputStyle}
              type="text"
              maxLength={20}
              placeholder="비워두면 공개방"
              value={roomPassword}
              onChange={(e) => setRoomPassword(e.target.value)}
            />
          </div>

          <window.PrimaryButton
            variant="primary"
            onClick={handleCreateRoom}
            disabled={loading}
          >
            {loading ? '생성 중...' : '방 만들기'}
          </window.PrimaryButton>

          <button onClick={() => { setError(''); goToStep('select'); }} style={{ ...linkButton, marginTop: -8 }}>뒤로</button>
        </div>
      </div>
    );
  }

  if (step === 'browse') {
    const handleJoinPublicRoom = async (rid, pw) => {
      if (!userId) return;
      setLoading(true);
      setError('');
      try {
        const { config: roomConfig, cleanup } = await window.joinRoom(rid, userId, displayName, pw || null);
        if (onConfigChange) Object.entries(roomConfig).forEach(([k, v]) => onConfigChange(k, v));
        setRoomId(rid);
        setIsHost(false);
        setCleanupFn(() => cleanup);
        hasJoinedRef.current = true;
        listenToRoom(rid);
        listenToChat(rid);
        if (browseUnsubRef.current) { browseUnsubRef.current(); browseUnsubRef.current = null; }
        setPasswordPrompt(null);
        goToStep('waiting');
      } catch (e) {
        setError(e.message || '입장에 실패했습니다.');
      } finally {
        setLoading(false);
      }
    };

    const modeLabel = { '120': '2분', '60': '1분', 'infinite': '무한' };

    return (
      <div style={pageStyle}>
        <div style={{ ...cardStyle, width: 'min(560px, 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h1 style={sectionTitle}>공개 방 목록</h1>
            <button
              onClick={() => {
                if (browseUnsubRef.current) browseUnsubRef.current();
                browseUnsubRef.current = window.listenRooms(setAllRooms);
              }}
              style={{ minHeight: 40, background: 'var(--surface)', border: '1px solid var(--hairline)', borderRadius: 10, padding: '0 14px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)' }}
            >새로고침</button>
          </div>

          {error && errorBox()}

          {allRooms.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--ink-mute)', fontSize: 15 }}>
              현재 대기 중인 방이 없어요
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {allRooms.map(room => (
                <div key={room.roomId} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '14px 16px', borderRadius: 12,
                  background: 'var(--surface)', border: '1px solid var(--hairline)',
                  gap: 12
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, minWidth: 0 }}>
                      {room.hasPassword && (
                        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)', background: 'var(--paper-dark)', borderRadius: 6, padding: '2px 7px' }}>비밀방</span>
                      )}
                      <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {room.title || `${room.hostName}의 방`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, minWidth: 0 }}>
                      <span style={{ flexShrink: 0, fontFamily: 'var(--font-num)', fontSize: 13, color: 'var(--ink-mute)', letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums' }}>{room.roomId}</span>
                      <span style={{ fontSize: 12, color: 'var(--ink-mute)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        · 방장 {room.hostName}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-mute)', display: 'flex', flexWrap: 'wrap', columnGap: 8, rowGap: 2, fontVariantNumeric: 'tabular-nums' }}>
                      <span>{modeLabel[room.config.timeMode] || room.config.timeMode}</span>
                      <span>{room.config.cols}×{room.config.rows}</span>
                      <span>{room.config.clearType === 'original' ? '오리지널' : '10배수'}</span>
                      <span>{room.playerCount}/10명</span>
                      <span>{room.config.coinsAllowed ? '코인 사용 가능' : '코인 사용 불가'}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (room.playerCount >= 10) return;
                      if (room.hasPassword) {
                        setPasswordPrompt({ roomId: room.roomId, hostName: room.hostName });
                        setPasswordInput('');
                        setError('');
                      } else {
                        handleJoinPublicRoom(room.roomId);
                      }
                    }}
                    disabled={loading || room.playerCount >= 10}
                    style={{
                      minHeight: 44, padding: '0 18px', borderRadius: 10, border: 'none',
                      background: room.playerCount >= 10 ? 'var(--hairline)' : 'var(--accent)',
                      color: '#fff', fontFamily: 'inherit', fontWeight: 600, fontSize: 14,
                      cursor: room.playerCount >= 10 ? 'default' : 'pointer',
                      flexShrink: 0
                    }}
                  >{room.playerCount >= 10 ? '꽉 참' : '입장'}</button>
                </div>
              ))}
            </div>
          )}

          <button onClick={() => {
            if (browseUnsubRef.current) { browseUnsubRef.current(); browseUnsubRef.current = null; }
            goToStep('select');
          }} style={{ ...linkButton, marginTop: -8 }}>뒤로</button>
        </div>

        {/* 비밀번호 모달 */}
        {passwordPrompt && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <div style={{
              background: 'var(--paper)', borderRadius: 16, padding: 24,
              border: '1px solid var(--hairline)', boxSizing: 'border-box',
              width: 'min(400px, calc(100% - 32px))', maxHeight: 'calc(100% - 32px)', overflowY: 'auto',
              display: 'flex', flexDirection: 'column', gap: 16
            }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)' }}>
                비밀방 입장
              </div>
              <div style={{ fontSize: 13, color: 'var(--ink-mute)', overflowWrap: 'anywhere' }}>
                {passwordPrompt.hostName}의 방 · {passwordPrompt.roomId}
              </div>
              {error && errorBox(13)}
              <input
                style={inputStyle}
                type="text"
                placeholder="비밀번호 입력"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleJoinPublicRoom(passwordPrompt.roomId, passwordInput); }}
                autoFocus
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => handleJoinPublicRoom(passwordPrompt.roomId, passwordInput)}
                  disabled={loading || !passwordInput.trim()}
                  style={{
                    flex: 1, minHeight: 48, borderRadius: 12, border: 'none',
                    background: passwordInput.trim() ? 'var(--accent)' : 'var(--hairline)',
                    color: '#fff', fontFamily: 'inherit', fontWeight: 600, fontSize: 15, cursor: passwordInput.trim() ? 'pointer' : 'default'
                  }}
                >{loading ? '입장 중...' : '입장'}</button>
                <button
                  onClick={() => { setPasswordPrompt(null); setPasswordInput(''); setError(''); }}
                  style={{ flex: 1, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--surface)', fontFamily: 'inherit', fontWeight: 600, fontSize: 15, cursor: 'pointer', color: 'var(--ink-soft)' }}
                >취소</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (step === 'matching') {
    return (
      <div style={pageStyle}>
        <div style={{ margin: 'auto', width: 'min(340px, 100%)', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ ...sectionTitle, animation: 'pulse 1.5s ease-in-out infinite' }}>매칭 중...</div>
          <div style={{ fontSize: 14, color: 'var(--ink-mute)' }}>공개 방을 찾고 있습니다</div>
          {error && <div style={{ marginTop: 12, textAlign: 'left' }}>{errorBox()}</div>}
        </div>
      </div>
    );
  }

  if (step === 'waiting') {
    const players = roomData ? (roomData.players || {}) : {};
    const playerList = Object.entries(players).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
    const hostId = roomData ? roomData.host : null;
    const nonHostPlayers = playerList.filter(([uid]) => uid !== hostId);
    const allReady = nonHostPlayers.length > 0 && nonHostPlayers.every(([, p]) => p.ready === true);
    const canStart = isHost && playerList.length >= 2 && allReady;

    const handleKick = async (targetUid) => {
      if (!isHost || !roomId) return;
      try {
        await window.kickPlayer(roomId, targetUid);
      } catch (e) {
        console.error('kick error:', e);
      }
    };

    const handleReadyToggle = async () => {
      const myReady = players[userId]?.ready || false;
      try {
        await window.setPlayerReady(roomId, userId, !myReady);
      } catch (e) {
        console.error('ready error:', e);
      }
    };

    const handleSendChat = async () => {
      if (!chatInput.trim() || !roomId) return;
      const text = chatInput;
      setChatInput('');
      await window.sendChatMessage(roomId, userId, displayName, text);
    };

    const handleChatKey = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendChat();
      }
    };

    const formatTime = (ts) => {
      const d = new Date(ts);
      return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    };

    const countdown = roomData ? roomData.countdown : null;

    const myReady = players[userId]?.ready || false;
    const smallBadge = { fontSize: 11, fontWeight: 600, borderRadius: 6, padding: '3px 8px', flexShrink: 0 };

    const waitingPanel = (
      <>
        <div>
          <h1 style={sectionTitle}>대기실</h1>
          <p style={{ ...subtitleStyle, fontSize: 13 }}>
            {isHost ? '게스트를 기다리는 중...' : '호스트가 게임을 시작할 때까지 대기하세요.'}
          </p>
          <p data-coin-rule style={{ ...subtitleStyle, fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)' }}>
            {roomData && roomData.config && roomData.config.coinsAllowed ? '코인 사용 가능' : '코인 사용 불가'}
          </p>
        </div>

        {/* 방 코드 */}
        <div style={{
          background: 'var(--surface)', borderRadius: 12,
          border: '1px solid var(--hairline)', padding: '14px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: 'var(--ink-mute)', marginBottom: 2 }}>방 코드</div>
            <div style={{
              fontFamily: 'var(--font-num)', fontSize: 'clamp(24px, 7vw, 32px)', fontWeight: 700,
              color: 'var(--ink)', letterSpacing: '0.08em', fontVariantNumeric: 'tabular-nums',
              overflowWrap: 'anywhere'
            }}>{roomId}</div>
          </div>
          <button onClick={copyRoomCode} style={{
            minHeight: 44, padding: '0 18px', borderRadius: 10, flexShrink: 0,
            background: 'var(--paper)', color: 'var(--ink)', border: '1px solid var(--hairline)',
            cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, fontSize: 14
          }}>복사</button>
        </div>

        {error && errorBox()}

        {/* 참가자 목록 */}
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 8, fontVariantNumeric: 'tabular-nums' }}>
            참가자 ({playerList.length}/10)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {playerList.map(([uid, p]) => (
              <div key={uid} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                minHeight: 52, padding: '6px 8px 6px 14px', borderRadius: 12, boxSizing: 'border-box',
                background: uid === userId ? 'var(--paper-warm)' : 'var(--surface)',
                border: '1px solid var(--hairline)'
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}>
                    <span style={{
                      fontWeight: uid === userId ? 700 : 500, color: 'var(--ink)', fontSize: 15,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                    }}>{p.displayName}</span>
                    {uid === userId && <span style={{ fontSize: 11, color: 'var(--ink-mute)', flexShrink: 0 }}>(나)</span>}
                  </div>
                  {(p.roundsPlayed > 0) && (
                    <div style={{ fontSize: 11, color: 'var(--ink-mute)', marginTop: 1, fontVariantNumeric: 'tabular-nums' }}>
                      {p.wins || 0}승 · {p.roundsPlayed}회
                    </div>
                  )}
                </div>
                {/* 레디 상태 표시 (호스트 제외) */}
                {uid !== hostId && (
                  <span style={{
                    ...smallBadge,
                    background: p.ready ? 'var(--ok-bg)' : 'var(--wait-bg)',
                    color: p.ready ? 'var(--ok-text)' : 'var(--wait-text)'
                  }}>
                    {p.ready ? '레디' : '대기 중'}
                  </span>
                )}
                <span style={{ ...smallBadge, color: 'var(--ink-soft)', background: 'var(--paper-dark)' }}>
                  {uid === hostId ? '호스트' : '게스트'}
                </span>
                {isHost && uid !== userId && (
                  <button
                    onClick={() => handleKick(uid)}
                    title="강퇴"
                    style={{
                      minHeight: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--danger-line)',
                      background: 'var(--danger-bg)', color: 'var(--danger)', flexShrink: 0,
                      fontFamily: 'inherit', fontWeight: 600, fontSize: 12, cursor: 'pointer'
                    }}
                  >강퇴</button>
                )}
              </div>
            ))}
          </div>
        </div>

        {isHost && (
          <window.PrimaryButton
            variant="primary"
            onClick={handleStartGame}
            disabled={loading || !canStart}
          >
            {loading ? '시작 중...' : playerList.length < 2 ? '2명 이상 필요' : !allReady ? '모두 레디 대기 중...' : '게임 시작'}
          </window.PrimaryButton>
        )}

        {!isHost && (
          <button
            onClick={handleReadyToggle}
            style={{
              minHeight: 48, padding: '12px 14px', borderRadius: 12, cursor: 'pointer',
              background: myReady ? 'var(--ok-bg)' : 'var(--accent)',
              color: myReady ? 'var(--ok-text)' : '#fff',
              fontFamily: 'inherit', fontWeight: 600, fontSize: 16, width: '100%',
              border: myReady ? '1px solid var(--ok-line)' : '1px solid transparent',
              transition: 'background 0.15s'
            }}
          >
            {myReady ? '레디 완료 (누르면 취소)' : '레디하기'}
          </button>
        )}

        <button onClick={handleLeave} style={{ ...linkButton, marginTop: -8 }}>나가기</button>
      </>
    );

    const chatList = (emptyText) => (
      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 4px',
        display: 'flex', flexDirection: 'column', gap: 10
      }}>
        {chatMessages.length === 0 && (
          <div style={{ color: 'var(--ink-mute)', fontSize: 13, textAlign: 'center', marginTop: 20 }}>
            {emptyText}
          </div>
        )}
        {chatMessages.map((msg) => {
          const isMe = msg.userId === userId;
          return (
            <div key={msg.id} style={{
              display: 'flex', flexDirection: 'column',
              alignItems: isMe ? 'flex-end' : 'flex-start'
            }}>
              {!isMe && (
                <span style={{ fontSize: 11, color: 'var(--ink-mute)', marginBottom: 3, paddingLeft: 4, maxWidth: '85%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {msg.displayName}
                </span>
              )}
              <div style={{
                maxWidth: '85%', padding: '8px 12px', borderRadius: 14,
                background: isMe ? 'var(--leaf)' : 'var(--surface)',
                color: isMe ? '#fff' : 'var(--ink)',
                fontSize: 14, lineHeight: 1.4, overflowWrap: 'anywhere',
                border: isMe ? 'none' : '1px solid var(--hairline)',
                borderBottomRightRadius: isMe ? 4 : 14,
                borderBottomLeftRadius: isMe ? 14 : 4
              }}>
                {msg.text}
              </div>
              <span style={{ fontSize: 10, color: 'var(--ink-mute)', marginTop: 3, paddingLeft: 4, paddingRight: 4, fontVariantNumeric: 'tabular-nums' }}>
                {formatTime(msg.timestamp)}
              </span>
            </div>
          );
        })}
        <div ref={chatBottomRef} />
      </div>
    );

    const chatInputRow = (
      <div style={{ display: 'flex', gap: 8, paddingTop: 10, borderTop: '1px solid var(--hairline)', flexShrink: 0 }}>
        <input
          style={{ ...inputStyle, flex: 1, padding: '10px 12px', borderRadius: 10 }}
          type="text"
          maxLength={120}
          placeholder="메시지 입력..."
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyDown={handleChatKey}
        />
        <button
          onClick={handleSendChat}
          disabled={!chatInput.trim()}
          style={{
            minHeight: 44, padding: '0 16px', borderRadius: 10, flexShrink: 0,
            background: chatInput.trim() ? 'var(--leaf)' : 'var(--hairline)',
            color: '#fff', border: 'none', cursor: chatInput.trim() ? 'pointer' : 'default',
            fontFamily: 'inherit', fontWeight: 600, fontSize: 14, transition: 'background 0.15s'
          }}
        >전송</button>
      </div>
    );

    const tabButton = (key, text) => (
      <button
        onClick={() => setLobbyTab(key)}
        style={{
          flex: 1, minHeight: 48, border: 'none', background: 'none', cursor: 'pointer',
          fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 15,
          color: lobbyTab === key ? 'var(--ink)' : 'var(--ink-mute)',
          borderBottom: lobbyTab === key ? '2px solid var(--apple)' : '2px solid transparent',
          marginBottom: -1
        }}
      >{text}</button>
    );

    const tabLayout = !(isDesktop && !isShortScreen);

    return (
      <div style={{
        width: '100%', display: 'flex', flexDirection: 'column',
        ...(tabLayout ? { height: '100%' } : { minHeight: '100%', padding: '32px 24px' }),
        background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
        position: 'relative', boxSizing: 'border-box'
      }}>

        {/* 카운트다운 오버레이 */}
        {countdown > 0 && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'rgba(27,36,16,0.85)',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center'
          }}>
            <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.75)', marginBottom: 16 }}>
              게임 시작까지
            </div>
            <div key={countdown} style={{
              fontFamily: 'var(--font-num)', fontSize: 'clamp(88px, 28vmin, 140px)', fontWeight: 700,
              color: '#fff', lineHeight: 1, fontVariantNumeric: 'tabular-nums',
              animation: 'countdownPop 0.95s ease-out forwards'
            }}>
              {countdown}
            </div>
          </div>
        )}

        {!tabLayout ? (
          /* 데스크탑: 2열 레이아웃 (폭이 모자라면 채팅이 아래로 내려감) */
          <div style={{
            margin: 'auto', width: '100%', display: 'flex', flexWrap: 'wrap',
            alignItems: 'flex-start', justifyContent: 'center', gap: 20
          }}>
            {/* 왼쪽: 대기실 패널 */}
            <div style={{ ...cardStyle, width: 'min(440px, 100%)', margin: 0 }}>
              {waitingPanel}
            </div>

            {/* 오른쪽: 채팅 패널 */}
            <div style={{
              width: chatVisible ? 'min(300px, 100%)' : 'auto',
              height: chatVisible ? 'min(520px, calc(100vh - 64px))' : 'auto',
              boxSizing: 'border-box',
              background: 'var(--paper)',
              borderRadius: 16, border: '1px solid var(--hairline)',
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden', padding: chatVisible ? '0 14px 14px' : 0
            }}>
              {/* 채팅 헤더 */}
              <div style={{
                minHeight: 52, padding: chatVisible ? '0 0 0 4px' : '0 6px',
                borderBottom: chatVisible ? '1px solid var(--hairline)' : 'none',
                fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16,
                color: 'var(--ink)', display: 'flex', alignItems: 'center',
                justifyContent: 'space-between', gap: 8, flexShrink: 0
              }}>
                {chatVisible && <span>채팅</span>}
                <button
                  onClick={() => setChatVisible(v => !v)}
                  style={{
                    minHeight: 44, padding: '0 10px', background: 'none', border: 'none', cursor: 'pointer',
                    fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)',
                    textDecoration: chatVisible ? 'underline' : 'none', textUnderlineOffset: 3
                  }}
                  title={chatVisible ? '채팅 숨기기' : '채팅 열기'}
                >
                  {chatVisible ? '숨기기' : '채팅 열기'}
                </button>
              </div>

              {chatVisible && chatList('아직 메시지가 없어요')}
              {chatVisible && chatInputRow}
            </div>
          </div>
        ) : (
          /* 모바일·태블릿·가로 휴대폰: 탭 전환 레이아웃 */
          <>
            {/* 탭 바 */}
            <div style={{
              display: 'flex', borderBottom: '1px solid var(--hairline)',
              background: 'var(--paper)', flexShrink: 0
            }}>
              {tabButton('waiting', '대기실')}
              {tabButton('chat', '채팅')}
            </div>

            {/* 탭 콘텐츠: 대기실은 이 영역이 스크롤, 채팅은 메시지 목록만 스크롤 */}
            <div style={{
              flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
              overflowY: lobbyTab === 'waiting' ? 'auto' : 'hidden', padding: 16
            }}>
              {lobbyTab === 'waiting' ? (
                <div style={{ ...cardStyle, margin: '0 auto', flexShrink: 0 }}>
                  {waitingPanel}
                </div>
              ) : (
                <div style={{ flex: 1, minHeight: 0, width: 'min(560px, 100%)', margin: '0 auto', display: 'flex', flexDirection: 'column' }}>
                  {chatList('대기 중에 채팅할 수 있어요')}
                  {chatInputRow}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return null;
}

Object.assign(window, { LobbyScreen });
