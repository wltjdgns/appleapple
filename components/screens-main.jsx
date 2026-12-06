// Main scene components with Feedback Modal

function FeedbackModal({ isOpen, onClose, type }) {
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) {
      alert('제목과 내용을 모두 입력해주세요.');
      return;
    }
    const prefix = type === 'bug' ? '[버그제보]' : '[문의/개선점]';
    const fullSubject = `${prefix} ${title}`;

    setIsSending(true);
    try {
      const res = await fetch('https://formspree.io/f/xgoqepkg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ _subject: fullSubject, message: content })
      });
      setIsSending(false);
      if (res.ok) {
        alert('소중한 의견 감사합니다. 성공적으로 전송되었습니다.');
        setTitle('');
        setContent('');
        onClose();
      } else {
        alert('전송에 실패했습니다. 나중에 다시 시도해주세요.');
      }
    } catch (e) {
      setIsSending(false);
      alert('전송에 실패했습니다. 나중에 다시 시도해주세요.');
    }
  };

  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(4px)'
    }}>
      <div style={{
        width: '90%', maxWidth: 500, background: 'var(--paper-warm)', borderRadius: 24,
        padding: 32, boxShadow: '0 20px 40px rgba(0,0,0,0.12)',
        position: 'relative'
      }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginBottom: 20, color: 'var(--ink)' }}>
          {type === 'bug' ? '버그 제보' : '의견 보내기'}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <input 
            type="text" 
            placeholder="제목을 입력하세요" 
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              padding: '14px', borderRadius: 12, border: '1px solid var(--hairline)',
              fontFamily: 'var(--font-body)', fontSize: 16
            }}
          />
          <textarea 
            placeholder="상세 내용을 입력하세요" 
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            style={{
              padding: '14px', borderRadius: 12, border: '1px solid var(--hairline)',
              fontFamily: 'var(--font-body)', fontSize: 16, resize: 'none'
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <button 
            onClick={onClose}
            style={{
              flex: 1, padding: '14px', borderRadius: 12, border: '1px solid var(--hairline)',
              background: 'var(--paper)', cursor: 'pointer', fontWeight: 600
            }}
          >취소</button>
          <button 
            onClick={handleSubmit}
            disabled={isSending}
            style={{
              flex: 1, padding: '14px', borderRadius: 12, border: 'none',
              background: 'var(--accent)', color: '#fff', cursor: 'pointer', fontWeight: 600,
              opacity: isSending ? 0.7 : 1
            }}
          >{isSending ? '전송 중...' : '전송하기'}</button>
        </div>
      </div>
    </div>
  );
}

function PrimaryButton({ children, variant = "primary", disabled = false, icon = null, onClick }) {
  const styles = {
    primary: { bg: 'var(--accent)', color: '#fff', border: 'transparent' },
    secondary: { bg: 'var(--paper)', color: 'var(--ink)', border: 'var(--hairline)' },
    ghost: { bg: 'transparent', color: 'var(--ink-soft)', border: 'var(--hairline)' },
    dark: { bg: 'var(--ink)', color: 'var(--paper)', border: 'transparent' },
  };
  const s = styles[variant] || styles.primary;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      padding: '14px 18px', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 12, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1, minHeight: 48, width: '100%'
    }}>
      {icon}{children}
    </button>
  );
}

function useCoins() {
  const [coins, setCoins] = React.useState(Coins.balance());
  React.useEffect(() => Coins.subscribe(setCoins), []);
  return coins;
}

function CoinPill() {
  const coins = useCoins();
  return (
    <span data-coins data-nodrag style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '3px 8px', borderRadius: 999,
      border: '1px solid var(--hairline)', background: 'var(--paper)', color: 'var(--ink)',
      fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, lineHeight: '20px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'
    }}>
      <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--coin)', flexShrink: 0 }} />
      코인 {coins}
    </span>
  );
}

// Coins.lastError() belongs to the operation whose promise just resolved, so read it in the first then
const coinStatus = p => p.then(value => ({ value, ok: !Coins.lastError() }));
const CN_grants = {};
// key 하나(한 판)마다 label 별로 한 번만 실행. label 이 null 이면 지금까지 받은 것만 돌려준다
function grantCoins(key, label, run) {
  const g = CN_grants[key] || (CN_grants[key] = { lines: [], error: false, seen: {}, chain: Promise.resolve() });
  if (label && !g.seen[label]) {
    g.seen[label] = true;
    g.chain = g.chain.then(async () => {
      const { value, ok } = await run();
      if (!ok) g.error = true;
      else if (value > 0) g.lines.push([label, value]);
    });
  }
  return g.chain.then(() => ({ lines: [...g.lines], error: g.error }));
}
const earnCoins = (amount, reason) => () => coinStatus(Coins.earn(amount, reason)).then(r => ({ ok: r.ok, value: amount }));
const claimDailyCoins = () => coinStatus(Coins.claimDaily());

function CoinEarned({ earned }) {
  if (!earned) return <div style={{ fontSize: 14, color: 'var(--ink-mute)' }}>코인 받는 중</div>;
  return (
    <div data-earned style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {earned.lines.map(([label, n]) => <div key={label} style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-soft)' }}>{label} +{n}</div>)}
      {earned.error && <div style={{ fontSize: 14, color: 'var(--danger-text)' }}>코인을 저장하지 못했습니다.</div>}
      <CoinPill />
    </div>
  );
}

// a 2x3 corner of a board: the drag box holds 1+4+3+2 = 10
function MS_HowTo() {
  const cell = 26, nums = [1, 4, 8, 3, 2, 6];
  return (
    <div data-howto style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px', borderRadius: 14,
      background: 'var(--paper)', border: '1px solid var(--hairline)', textAlign: 'left' }}>
      <div aria-hidden="true" style={{ position: 'relative', flexShrink: 0, display: 'grid', gridTemplateColumns: `repeat(3, ${cell}px)`, gap: 2,
        padding: 4, borderRadius: 8, background: 'var(--board)' }}>
        {nums.map((n, i) => <AppleCell key={i} n={n} size={cell} />)}
        <div style={{ position: 'absolute', left: 2, top: 2, width: cell * 2 + 6, height: cell * 2 + 6, borderRadius: 6,
          border: '2px solid var(--select)', background: 'var(--select-fill)', boxSizing: 'border-box' }} />
      </div>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink-soft)', wordBreak: 'keep-all' }}>
        드래그로 사과를 네모나게 묶어 합이 10이면 따요. 많이 딸수록 점수가 올라요.
      </p>
    </div>
  );
}

function MainScreen({ onStart, onRecords, onLeaderboard, user, onLogin, onLogout, onLoginAsGuest, onMultiplayer, onNicknameEdit }) {
  const [modalOpen, setModalOpen] = React.useState(false);
  const [askName, setAskName] = React.useState(false);
  const [guestName, setGuestName] = React.useState('');

  const soloStart = async () => {
    if (!user) await onLoginAsGuest('');
    onStart();
  };
  const multiStart = async () => {
    if (user) return onMultiplayer();
    if (!askName) return setAskName(true);
    await onLoginAsGuest(guestName);
    onMultiplayer();
  };

  const btn = { display: 'block', width: '100%', padding: 15, borderRadius: 12, border: 'none', cursor: 'pointer',
    fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, background: 'var(--paper)', color: 'var(--ink)' };
  const small = { ...btn, flex: 1, fontSize: 15, fontWeight: 500, padding: '15px 4px', whiteSpace: 'nowrap' };
  const link = { background: 'none', border: 'none', padding: 0, marginLeft: 8, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 13, fontWeight: 600, color: 'var(--ink)', textDecoration: 'underline', textUnderlineOffset: 3 };

  return (
    <div style={{ width: '100%', minHeight: '100%', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 0' }}>
      <div style={{ width: 'min(340px, 88vw)', textAlign: 'center' }}>
        <img src="face.png?v=2" alt="" style={{ display: 'block', margin: '0 auto', width: 'min(168px, 24vh)', height: 'auto' }} />
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: '6px 0 0' }}>멀티 사과게임</h1>
        <p style={{ fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0' }}>숫자 사과를 묶어 10 만들기</p>
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <CoinPill />
          {!Coins.persistent() && <p style={{ fontSize: 13, color: 'var(--ink-mute)', margin: 0 }}>로그인하면 코인이 저장됩니다</p>}
        </div>

        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button onClick={soloStart} style={{ ...btn, background: 'var(--accent)', color: '#fff' }}>싱글플레이</button>
          {askName && !user && (
            <input autoFocus value={guestName} maxLength={12} placeholder="닉네임 (비우면 자동)"
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') multiStart(); }}
              style={{ padding: 14, borderRadius: 12, border: '1px solid var(--hairline)', fontSize: 16,
                fontFamily: 'inherit', textAlign: 'center', background: 'var(--surface)' }} />
          )}
          <button onClick={multiStart} style={btn}>{askName && !user ? '이 닉네임으로 멀티플레이' : '멀티플레이'}</button>
          <div style={{ display: 'flex', gap: 10 }}>
            {user && <button onClick={onRecords} style={small}>기록</button>}
            <button onClick={onLeaderboard} style={small}>랭킹</button>
            <button onClick={() => setModalOpen(true)} style={small}>의견 보내기</button>
          </div>
        </div>

        <MS_HowTo />

        <p style={{ marginTop: 28, fontSize: 13, color: 'var(--ink-mute)' }}>
          {!user ? (<>로그인하면 기록이 남습니다<button onClick={onLogin} style={link}>구글 로그인</button></>)
            : (<>{user.displayName || user.name}
                {!isGuest && onNicknameEdit && <button onClick={onNicknameEdit} style={link}>닉네임 변경</button>}
                <button onClick={onLogout} style={link}>{isGuest ? '나가기' : '로그아웃'}</button></>)}
        </p>
        <AdSlot place="main" style={{ marginTop: 16 }} />
      </div>
      <FeedbackModal isOpen={modalOpen} onClose={() => setModalOpen(false)} type="suggestion" />
    </div>
  );
}

Object.assign(window, { MainScreen, PrimaryButton, useCoins, CoinPill, coinStatus, grantCoins, earnCoins, claimDailyCoins, CoinEarned });
