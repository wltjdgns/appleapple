// Settings scene

const SETTINGS_FIELD = {
  width: '100%', minWidth: 0, minHeight: 48, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--hairline)',
  background: 'var(--surface)', color: 'var(--ink)', fontFamily: 'var(--font-body)', fontSize: 16, boxSizing: 'border-box'
};

function SettingField({ label, children, wide }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, gridColumn: wide ? '1 / -1' : undefined }}>
      <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)' }}>{label}</span>
      {children}
    </label>
  );
}

function SettingsScreen({ config, onChange, theme, onThemeChange, customColor, onCustomColorChange, appleShape, onAppleShapeChange, stylePresets, musicEnabled, onMusicToggle, onStart, onBack, breakpoint }) {
  const swatch = (active, color) => ({
    minWidth: 48, minHeight: 48, padding: '0 12px', borderRadius: 12, cursor: 'pointer',
    border: `2px solid ${active ? color : 'var(--hairline)'}`, background: 'var(--surface)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxSizing: 'border-box'
  });
  const dot = (bg) => ({ width: 24, height: 24, borderRadius: '50%', background: bg, flexShrink: 0 });
  const numInput = { ...SETTINGS_FIELD, flex: 1, textAlign: 'center', fontVariantNumeric: 'tabular-nums', padding: '12px 6px' };

  return (
    <div style={{
      width: '100%', minHeight: '100%', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
      display: 'flex', flexDirection: 'column', padding: '24px 16px', boxSizing: 'border-box'
    }}>
      <div style={{ width: 'min(560px, 100%)', margin: 'auto' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>게임 설정</h1>
        <p style={{ fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0' }}>규칙과 사과 모양을 고르세요</p>

        <div style={{
          marginTop: 20, padding: 'clamp(16px, 4vw, 24px)', background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16,
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 16
        }}>
          <SettingField label="시간 모드">
            <select value={config.timeMode} onChange={(e) => onChange('timeMode', e.target.value)} style={SETTINGS_FIELD}>
              <option value="120">제한 있음</option>
              <option value="infinite">제한 없음</option>
            </select>
          </SettingField>

          <SettingField label="배열 크기 (가로 × 세로)">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <input type="number" aria-label="가로" value={config.cols} onChange={(e) => onChange('cols', parseInt(e.target.value))} min="5" max="50" style={numInput} />
              <span style={{ color: 'var(--ink-mute)', fontWeight: 600 }}>×</span>
              <input type="number" aria-label="세로" value={config.rows} onChange={(e) => onChange('rows', parseInt(e.target.value))} min="5" max="50" style={numInput} />
            </div>
          </SettingField>

          <SettingField label="클리어 방식">
            <select value={config.seedType} onChange={(e) => onChange('seedType', e.target.value)} style={SETTINGS_FIELD}>
              <option value="random">랜덤 생성</option>
              <option value="perfect">퍼펙트 보장</option>
            </select>
          </SettingField>

          <SettingField label="클리어 타입">
            <select value={config.clearType} onChange={(e) => onChange('clearType', e.target.value)} style={SETTINGS_FIELD}>
              <option value="original">오리지널</option>
              <option value="multiples">10의 배수</option>
            </select>
          </SettingField>

          <SettingField label="모양">
            <select value={appleShape} onChange={(e) => onAppleShapeChange(e.target.value)} style={SETTINGS_FIELD}>
              <option value="round">동그라미</option>
              <option value="realistic">사과</option>
            </select>
          </SettingField>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)' }}>미리보기</span>
            <div style={{
              minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--surface)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              '--apple': theme === 'custom' ? customColor : (theme === 'warm' ? '#d97757' : '#e8575d'),
              '--apple-deep': theme === 'custom' ? '#8B0000' : undefined,
              '--apple-text': theme === 'custom' ? AppleStyles.textOn(customColor) : undefined
            }}>
              <AppleCell n={1} size={32} shape={appleShape} />
              <AppleCell n={5} size={32} shape={appleShape} />
              <AppleCell n={9} size={32} shape={appleShape} />
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)' }}>사과 색상</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button aria-label="기본 빨강" onClick={() => onThemeChange('original')} style={swatch(theme === 'original', '#e8575d')}>
                <div style={dot('#e8575d')}></div>
              </button>
              <button aria-label="주황" onClick={() => onThemeChange('warm')} style={swatch(theme === 'warm', '#d97757')}>
                <div style={dot('#d97757')}></div>
              </button>
              <div onClick={() => onThemeChange('custom')} style={{ ...swatch(theme === 'custom', customColor), flex: '1 1 auto' }}>
                <div style={{ ...dot('conic-gradient(#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)'), position: 'relative', overflow: 'hidden' }}>
                  <input
                    type="color"
                    value={customColor}
                    onChange={(e) => {
                      onCustomColorChange(e.target.value);
                      onThemeChange('custom');
                    }}
                    style={{ position: 'absolute', top: -10, left: -10, width: 44, height: 44, opacity: 0, cursor: 'pointer' }}
                  />
                </div>
                <span style={{ fontSize: 15, fontWeight: theme === 'custom' ? 600 : 400, color: 'var(--ink)', whiteSpace: 'nowrap' }}>사용자 지정</span>
              </div>
            </div>
          </div>

          <div style={{ gridColumn: '1 / -1' }}>
            <AppleStyleSlots {...stylePresets} />
          </div>

          <button role="switch" aria-checked={!!musicEnabled} onClick={() => onMusicToggle()} style={{
            gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            minHeight: 48, padding: '0 14px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--surface)',
            fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--ink)', cursor: 'pointer'
          }}>
            <span>배경 음악</span>
            <span style={{
              width: 44, height: 24, flexShrink: 0, background: musicEnabled ? 'var(--apple)' : 'var(--hairline)',
              borderRadius: 999, position: 'relative', transition: 'background 0.2s'
            }}>
              <span style={{
                position: 'absolute', top: 2, left: musicEnabled ? 22 : 2, width: 20, height: 20,
                background: '#fff', borderRadius: '50%', transition: 'left 0.2s'
              }}/>
            </span>
          </button>
        </div>

        <div style={{ marginTop: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <PrimaryButton onClick={onStart} variant="primary">게임 시작</PrimaryButton>
          <PrimaryButton onClick={onBack} variant="secondary">뒤로 가기</PrimaryButton>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { SettingsScreen });
