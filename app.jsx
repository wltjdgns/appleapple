const { useState, useEffect, useRef } = React;

const PALETTES = {
  original: {
    '--paper': '#F8FBF2', '--paper-warm': '#EAF2DA', '--paper-dark': '#D6E4B8', '--hairline': '#C3D2A4',
    '--apple': '#e8575d', '--apple-deep': '#8f2428', '--apple-bright': '#FF6B6B',
    '--leaf': '#1B4332', '--leaf-light': '#74C69D', '--gold': '#F4A261', '--honey': '#FFD166',
    '--ink': '#1B2410', '--ink-soft': '#3D4C24', '--ink-mute': '#7B8868'
  },
  warm: {
    '--paper': '#F8FBF2', '--paper-warm': '#EAF2DA', '--paper-dark': '#D6E4B8', '--hairline': '#C3D2A4',
    '--apple': '#d97757', '--apple-deep': '#8a3d24', '--apple-bright': '#FF6B6B',
    '--leaf': '#1B4332', '--leaf-light': '#74C69D', '--gold': '#F4A261', '--honey': '#FFD166',
    '--ink': '#1B2410', '--ink-soft': '#3D4C24', '--ink-mute': '#7B8868'
  },
  custom: {
    '--paper': '#F8FBF2', '--paper-warm': '#EAF2DA', '--paper-dark': '#D6E4B8', '--hairline': '#C3D2A4',
    '--apple': '#ff3333', '--apple-deep': '#A91D29', '--apple-bright': '#FF6B6B',
    '--leaf': '#1B4332', '--leaf-light': '#74C69D', '--gold': '#F4A261', '--honey': '#FFD166',
    '--ink': '#1B2410', '--ink-soft': '#3D4C24', '--ink-mute': '#7B8868'
  }
};

function App() {
  const [screen, setScreen] = useState('main');
  const [theme, setTheme] = useState('original');
  const [customColor, setCustomColor] = useState('#ff3333');
  const [appleShape, setAppleShape] = useState('round');
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [musicKey, setMusicKey] = useState(0);
  const [user, setUser] = useState(null);
  const [gameConfig, setGameConfig] = useState({
    timeMode: '120',
    cols: 17,
    rows: 10,
    seedType: 'random',
    clearType: 'original'
  });
  const [engine, setEngine] = useState(null);
  const [multiState, setMultiState] = useState(null);
  const [records, setRecords] = useState({});
  const [leaderboard, setLeaderboard] = useState([]);
  const [lbFilters, setLbFilters] = useState({ time: '120', size: '17x10', sort: 'highScore', clearType: 'original' });
  const [finalScore, setFinalScore] = useState(0);
  const [finishReason, setFinishReason] = useState('quit');
  const [finalHelped, setFinalHelped] = useState(false);
  const [earned, setEarned] = useState(null);
  const gameSeqRef = useRef(0); // 판(혼자 하기)·대결마다 하나씩, 코인을 한 번만 주는 key
  const helpedRef = useRef(false);

  const breakpoint = useBreakpoint();

  // 내 조합: Google 로그인 사용자만. 게스트·로그아웃은 빈 슬롯.
  const memberUid = user && !isGuest ? user.uid : null;
  const memberUidRef = useRef(null);
  const [appleStyles, setAppleStyles] = useState(() => AppleStyles.normalize(null));
  const currentStyle = { shape: appleShape, color: theme === 'custom' ? customColor : PALETTES[theme]['--apple'] };
  const activeIndex = AppleStyles.samePreset(appleStyles.slots[appleStyles.active], currentStyle) ? appleStyles.active : null;

  const applyStyle = (p) => {
    setAppleShape(p.shape);
    const named = Object.keys(PALETTES).find(k => k !== 'custom' && PALETTES[k]['--apple'] === p.color);
    if (named) {
      setTheme(named);
    } else {
      setTheme('custom');
      setCustomColor(p.color);
    }
  };

  useEffect(() => {
    if (!memberUid) {
      if (memberUidRef.current) {
        setAppleShape('round');
        setTheme('original');
        setCustomColor('#ff3333');
      }
      memberUidRef.current = null;
      setAppleStyles(AppleStyles.normalize(null));
      return;
    }
    memberUidRef.current = memberUid;
    window.loadAppleStyles(memberUid).then((loaded) => {
      if (memberUidRef.current !== memberUid) return;
      setAppleStyles(loaded);
      if (loaded.active !== null) applyStyle(loaded.slots[loaded.active]);
    }).catch((e) => console.warn('내 조합 불러오기 실패:', e.code || e.message));
  }, [memberUid]);

  const saveStyles = async (next) => {
    const uid = memberUid;
    await window.saveAppleStyles(uid, next);
    if (memberUidRef.current === uid) setAppleStyles(next);
  };
  const shownStyles = { ...appleStyles, active: activeIndex };
  const stylePresets = {
    styles: appleStyles,
    enabled: !!memberUid,
    activeIndex,
    onApply: (i) => {
      const next = { ...appleStyles, active: i };
      applyStyle(appleStyles.slots[i]);
      setAppleStyles(next);
      window.saveAppleStyles(memberUid, next).catch((e) => console.warn('내 조합 저장 실패:', e.code || e.message));
    },
    onSave: (i) => saveStyles(AppleStyles.setSlot(shownStyles, i, currentStyle)),
    onClear: (i) => saveStyles(AppleStyles.clearSlot(shownStyles, i))
  };

  // 히스토리에 쌓는 화면 전환 (뒤로가기로 돌아올 수 있음)
  const navigateTo = (nextScreen) => {
    window.history.pushState({ screen: nextScreen }, '');
    setScreen(nextScreen);
  };

  // 히스토리를 교체하는 화면 전환 (뒤로가기로 돌아오면 안 되는 경우)
  const replaceScreenTo = (nextScreen) => {
    window.history.replaceState({ screen: nextScreen }, '');
    setScreen(nextScreen);
  };

  // 초기 히스토리 항목 등록 + popstate 리스너
  useEffect(() => {
    window.history.replaceState({ screen: 'main' }, '');

    const handlePop = (e) => {
      const s = e.state?.screen || 'main';
      // game 화면에서 뒤로가기 시 게임 종료 처리
      if (screen === 'game') {
        setFinalScore(engine ? engine.getScore() : 0);
        setFinishReason('quit');
        setMultiState(null);
        window.history.replaceState({ screen: s }, '');
      }
      setScreen(s);
    };

    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [screen, engine]);

  useEffect(() => { GameHub.setPlaying(screen === 'game'); }, [screen]);

  // Apply theme to :root
  useEffect(() => {
    const activeTheme = screen === 'game' ? theme : 'original';
    const vars = PALETTES[activeTheme] || PALETTES['original'];
    for (const [k, v] of Object.entries(vars)) {
      document.documentElement.style.setProperty(k, v);
    }
    document.documentElement.style.setProperty('--apple-text', activeTheme === 'custom' ? AppleStyles.textOn(customColor) : '#fff');
    if (activeTheme === 'custom') {
      document.documentElement.style.setProperty('--apple', customColor);
      document.documentElement.style.setProperty('--apple-deep', '#8B0000');
    }
  }, [theme, customColor, screen]);

  // Firebase Auth integration
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((u) => {
      Coins.refresh();
      if (u && !u.isAnonymous) {
        setUser(u);
      } else {
        if (isGuest && currentUser) {
          setUser(currentUser);
        } else {
          setUser(null);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      await login();
    } catch (e) {
      console.error(e);
    }
  };

  const handleLoginAsGuest = async (name) => {
    const nickname = name?.trim() || "Guest_" + Math.floor(Math.random() * 9000 + 1000);
    if (window.resetGuestSession) window.resetGuestSession();
    isGuest = true;
    // 게스트도 방을 만들 수 있게 Firebase 익명 로그인으로 고유 uid 를 받는다.
    // 익명 로그인이 꺼져 있으면 임시 uid 로 혼자 하기만 가능.
    let uid = 'guest-' + Math.random().toString(36).slice(2, 10);
    try {
      uid = (await auth.signInAnonymously()).user.uid;
    } catch (e) {
      console.warn('익명 로그인 실패:', e.code || e.message);
    }
    currentUser = { uid, displayName: nickname };
    Coins.refresh();
    setUser(currentUser);
    replaceScreenTo('main');
  };

  const handleLogout = async () => {
    await logout();
    Coins.refresh();
    setUser(null);
    replaceScreenTo('main');
  };

  const startGame = () => {
    const newEngine = new GameEngine(gameConfig.rows, gameConfig.cols);
    let boardData;
    if (gameConfig.seedType === 'perfect') {
      boardData = SeedGenerator.perfectGen(gameConfig.rows, gameConfig.cols);
    } else {
      boardData = SeedGenerator.randomGen(gameConfig.rows, gameConfig.cols);
    }
    newEngine.initBoard(boardData);
    gameSeqRef.current += 1;
    helpedRef.current = false;
    setEngine(newEngine);
    setMusicKey(k => k + 1);
    navigateTo('game');
  };

  // 혼자 하기 보상: 시간제는 시간이 끝나거나(더 묶을 사과가 없어도) 판을 비웠을 때, 무한 모드는 판을 비웠을 때만. 그만하기는 없음
  const grantSoloCoins = (score, reason) => {
    const seq = gameSeqRef.current;
    const key = 'solo:' + seq;
    const earns = reason !== 'quit' && (gameConfig.timeMode !== 'infinite' || reason === 'clear');
    if (earns) {
      const amount = CoinRules.reward('apple', { score });
      if (amount > 0) grantCoins(key, '점수 보상', earnCoins(amount, 'apple-score'));
      grantCoins(key, '오늘의 첫 판', claimDailyCoins);
    }
    setEarned(earns ? undefined : null);
    grantCoins(key, null).then(e => { if (gameSeqRef.current === seq) setEarned(e); });
  };

  const finishGame = (score, reason = 'quit', finalPlayers = null) => {
    setFinalScore(score);
    setFinishReason(reason);
    const playTime = 120;
    const helped = !multiState && helpedRef.current;
    setFinalHelped(helped);
    // 시간 추가(도움)를 쓴 판은 최고 기록·랭킹에 반영하지 않으려고 기록 저장을 통째로 건너뛴다
    if (window.saveGameRecord && !multiState && !helped) {
      window.saveGameRecord(gameConfig, score, playTime);
    }
    if (!multiState) grantSoloCoins(score, reason);
    if (multiState && multiState.coinsAllowed && gameConfig.timeMode !== 'infinite') {
      window.finishMultiPlayer(multiState.roomId, multiState.userId).catch(e => console.error('finishMultiPlayer failed:', e));
    }
    if (multiState && finalPlayers && Object.keys(finalPlayers).length > 0) {
      setMultiState(prev => prev ? { ...prev, finalPlayers } : null);
    } else {
      setMultiState(null);
    }
    replaceScreenTo('result');
  };

  const handleMultiRematch = async () => {
    if (!multiState) return;
    try {
      if (multiState.isHost) {
        if (window.recordRoundResults) await window.recordRoundResults(multiState.roomId);
        if (window.resetRoomForRematch) await window.resetRoomForRematch(multiState.roomId);
      }
    } catch (e) { console.error(e); }
    navigateTo('lobby');
  };

  const handleMultiLeave = async () => {
    if (!multiState) return;
    try {
      if (window.leaveRoom) {
        await window.leaveRoom(multiState.roomId, multiState.userId, multiState.isHost);
      }
    } catch (e) { console.error(e); }
    setMultiState(null);
    replaceScreenTo('main');
  };

  const fetchRecords = async () => {
    if (!user) return;
    if (isGuest) {
      setRecords(guestRecords);
    } else {
      const userRef = db.collection('users').doc(user.uid);
      const userSnap = await userRef.get();
      if (userSnap.exists) {
        setRecords(userSnap.data().records || {});
      }
    }
    navigateTo('records');
  };

  const fetchLeaderboard = async () => {
    const targetModeKey = `${lbFilters.time}_${lbFilters.size}_random_${lbFilters.clearType}`;
    try {
      const usersSnap = await db.collection('users').get();
      let rankingData = [];
      usersSnap.forEach(doc => {
        const data = doc.data();
        if (data.records && data.records[targetModeKey]) {
          const record = data.records[targetModeKey];
          rankingData.push({
            name: data.gameNickname || '익명',
            highScore: record.highScore || 0,
            playCount: record.playCount || 0
          });
        }
      });
      rankingData.sort((a, b) => b[lbFilters.sort] - a[lbFilters.sort]);
      setLeaderboard(rankingData);
    } catch (e) {
      console.error(e);
    }
    navigateTo('leaderboard');
  };

  const screenComponent = (() => {
    switch (screen) {
      case 'main':
        return (
          <MainScreen
            user={user}
            appleShape={appleShape}
            onStart={() => navigateTo('settings')}
            onRecords={fetchRecords}
            onLeaderboard={fetchLeaderboard}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onLoginAsGuest={handleLoginAsGuest}
            onMultiplayer={() => navigateTo('lobby')}
            breakpoint={breakpoint}
          />
        );
      case 'coop':
        return (
          <CoopScreen
            user={user}
            config={gameConfig}
            appleShape={appleShape}
            onBack={() => navigateTo('main')}
            breakpoint={breakpoint}
          />
        );
      case 'lobby':
        return (
          <LobbyScreen
            user={user}
            config={gameConfig}
            onConfigChange={(key, val) => setGameConfig(prev => ({ ...prev, [key]: val }))}
            initialRoomId={multiState ? multiState.roomId : null}
            initialIsHost={multiState ? multiState.isHost : false}
            onGameStart={(ms) => {
              gameSeqRef.current += 1;
              setMultiState({ ...ms, matchKey: 'match:' + gameSeqRef.current });
              const newEngine = new GameEngine(gameConfig.rows, gameConfig.cols);
              newEngine.initBoard(ms.boardData);
              setEngine(newEngine);
              navigateTo('game');
            }}
            onCoopMode={() => navigateTo('coop')}
            onBack={() => navigateTo('main')}
            breakpoint={breakpoint}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            config={gameConfig}
            onChange={(key, val) => setGameConfig(prev => ({ ...prev, [key]: val }))}
            theme={theme}
            onThemeChange={(val) => setTheme(val)}
            customColor={customColor}
            onCustomColorChange={(val) => setCustomColor(val)}
            appleShape={appleShape}
            onAppleShapeChange={(val) => setAppleShape(val)}
            stylePresets={stylePresets}
            musicEnabled={musicEnabled}
            onMusicToggle={() => setMusicEnabled(!musicEnabled)}
            onStart={startGame}
            onBack={() => navigateTo('main')}
            breakpoint={breakpoint}
          />
        );
      case 'game':
        return (
          <GameScreen
            engine={engine}
            config={gameConfig}
            theme={theme}
            onThemeToggle={(val) => setTheme(val || (theme === 'original' ? 'warm' : 'original'))}
            customColor={customColor}
            onCustomColorChange={(val) => setCustomColor(val)}
            appleShape={appleShape}
            onAppleShapeChange={(val) => setAppleShape(val)}
            stylePresets={stylePresets}
            musicEnabled={musicEnabled}
            onMusicToggle={() => setMusicEnabled(!musicEnabled)}
            onQuit={() => replaceScreenTo('main')}
            onFinish={(score, reason, finalPlayers) => finishGame(score, reason, finalPlayers)}
            onRestart={startGame}
            multiState={multiState}
            onHelp={() => { helpedRef.current = true; }}
            breakpoint={breakpoint}
          />
        );
      case 'result':
        return (
          <ResultScreen
            score={finalScore}
            config={gameConfig}
            reason={finishReason}
            helped={finalHelped}
            earned={earned}
            appleShape={appleShape}
            onRestart={startGame}
            onNewSettings={() => navigateTo('settings')}
            onMain={() => navigateTo('main')}
            onLeaderboard={fetchLeaderboard}
            multiState={multiState}
            onMultiRematch={handleMultiRematch}
            onMultiLeave={handleMultiLeave}
            breakpoint={breakpoint}
          />
        );
      case 'records':
        return <RecordsScreen records={records} appleShape={appleShape} onMain={() => navigateTo('main')} breakpoint={breakpoint} />;
      case 'leaderboard':
        return (
          <LeaderboardScreen
            leaderboard={leaderboard}
            filters={lbFilters}
            onFilterChange={(k, v) => setLbFilters(prev => ({...prev, [k]: v}))}
            onRefresh={fetchLeaderboard}
            onMain={() => navigateTo('main')}
            breakpoint={breakpoint}
          />
        );
      default:
        return <MainScreen user={user} appleShape={appleShape} onStart={() => navigateTo('settings')} onLogin={handleLogin} breakpoint={breakpoint} />;
    }
  })();

  return (
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--paper)'
    }}>
      {musicEnabled && screen === 'game' && (
        <iframe
          key={musicKey}
          width="1"
          height="1"
          src="https://www.youtube.com/embed/ni1iFd-qhZI?autoplay=1&loop=1&playlist=ni1iFd-qhZI&list=PLNO8mbP5cc3EWK2anVhCoRTz5ggHUyRNn"
          allow="autoplay"
          style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
        />
      )}
      <div style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: 'var(--paper)',
        overflowX: 'hidden', overflowY: screen === 'game' ? 'hidden' : 'auto'
      }}>
        {screenComponent}
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
