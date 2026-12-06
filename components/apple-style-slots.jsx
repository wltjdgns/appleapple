// 내 조합 3칸 — 게임 중 사과 색 창과 게임 설정 화면이 함께 쓴다.

const APPLE_SLOT_FAIL = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';

function AppleStyleSlots({ styles, enabled = false, activeIndex = null, onApply, onSave, onClear }) {
  const slots = (styles && styles.slots) || [null, null, null];
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const busyRef = React.useRef(false);
  const msgTimer = React.useRef(null);

  const run = async (fn, okMsg) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    clearTimeout(msgTimer.current);
    setMsg('');
    try {
      await fn();
      if (okMsg) {
        setMsg(okMsg);
        msgTimer.current = setTimeout(() => setMsg(''), 2000);
      }
    } catch (e) {
      console.warn('내 조합 저장 실패:', e && (e.code || e.message));
      setMsg(APPLE_SLOT_FAIL);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const off = !enabled || busy;
  const small = {
    minHeight: 44, borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper)',
    color: 'var(--ink)', fontSize: 14, fontWeight: 600, cursor: off ? 'default' : 'pointer', padding: '0 4px'
  };

  return (
    <div data-nodrag style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: 14 }}>내 조합</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, opacity: enabled ? 1 : 0.5 }}>
        {slots.map((p, i) => (
          <div key={i} data-slot={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <button
              aria-label={`내 조합 ${i + 1} 적용`}
              aria-pressed={activeIndex === i}
              disabled={off || !p}
              onClick={() => { if (!busyRef.current && activeIndex !== i) onApply(i); }}
              style={{
                minHeight: 56, borderRadius: 12, background: 'var(--surface)', padding: 4,
                border: `2px solid ${activeIndex === i ? 'var(--ink)' : 'var(--hairline)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: off || !p ? 'default' : 'pointer', color: 'var(--ink-mute)', fontSize: 13
              }}>
              {p ? (
                <span style={{ '--apple': p.color, '--apple-text': AppleStyles.textOn(p.color), display: 'block' }}>
                  <AppleCell n={i + 1} size={36} shape={p.shape} />
                </span>
              ) : '비어 있음'}
            </button>
            <button disabled={off} onClick={() => run(() => onSave(i), '저장했습니다')} style={small}>저장</button>
            {p && <button disabled={off} onClick={() => run(() => onClear(i))} style={{ ...small, color: 'var(--ink-mute)' }}>비우기</button>}
          </div>
        ))}
      </div>
      {!enabled && <div style={{ fontSize: 13, color: 'var(--ink-mute)', lineHeight: 1.4 }}>로그인하면 내 조합 3개를 저장할 수 있습니다.</div>}
      {enabled && msg && <div role="status" style={{ fontSize: 13, color: msg === APPLE_SLOT_FAIL ? 'var(--danger-text)' : 'var(--leaf-text)', lineHeight: 1.4 }}>{msg}</div>}
    </div>
  );
}

Object.assign(window, { AppleStyleSlots });
