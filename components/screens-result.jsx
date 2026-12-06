// Result & Records components

const RS_BTN = {
  width: '100%', minHeight: 48, padding: '12px 10px', borderRadius: 12, border: '1px solid var(--hairline)',
  background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, cursor: 'pointer'
};
const RS_RANK = (i) => ({
  minWidth: 28, textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: i < 3 ? 700 : 500,
  color: i < 3 ? 'var(--apple)' : 'var(--ink-mute)'
});

const RS_GRACE = 5; // 초: 기기 시계 차이와 늦게 도착한 알림을 기다리는 여유
const RS_matchDone = new Set();

// 코인 사용 가능 방(시간제)에서는 시간을 더 쓴 사람이 끝날 때까지 결과를 확정하지 않는다.
// 기다리는 사람: status 가 playing 이고 시작 시각 + 제한 시간 + 더한 시간 + 여유가 아직 안 지난 사람 (나간 사람은 노드가 지워져 빠진다)
function useMatchResult(multiState, timeMode) {
  const limit = parseInt(timeMode);
  const waits = !!(multiState && multiState.coinsAllowed && limit > 0 && multiState.startTime);
  const [players, setPlayers] = React.useState(multiState ? multiState.finalPlayers : null);
  const [final, setFinal] = React.useState(!waits);
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!waits || final) return;
    const off = window.listenPlayers(multiState.roomId, p => setPlayers(prev => (Object.keys(p).length ? p : prev)));
    const iv = setInterval(() => setTick(t => t + 1), 1000);
    return () => { off(); clearInterval(iv); };
  }, [waits, final]);
  const pending = waits && !final && Object.entries(players || {}).some(([uid, p]) =>
    uid !== multiState.userId && p.status === 'playing' && Date.now() < multiState.startTime + (limit + (p.extra || 0) + RS_GRACE) * 1000);
  React.useEffect(() => { if (waits && !final && !pending) setFinal(true); }, [waits, final, pending]);
  return { players: waits ? players : multiState && multiState.finalPlayers, final };
}

function ResultScreen({ score, config, reason, helped, earned, appleShape, onRestart, onNewSettings, onMain, onLeaderboard, multiState, onMultiRematch, onMultiLeave, breakpoint }) {
  const isMulti = !!(multiState && multiState.finalPlayers && Object.keys(multiState.finalPlayers).length > 0);
  const match = useMatchResult(isMulti ? multiState : null, config.timeMode);

  const rankedPlayers = isMulti
    ? Object.entries(match.players || {})
        .sort((a, b) => (b[1].score || 0) - (a[1].score || 0))
    : [];

  // 대결 보상: 결과가 확정된 뒤 한 번만. 2명 이상에서 점수가 2등보다 높은 1등 +10, 끝까지 한 사람은 오늘의 첫 판
  const [matchEarned, setMatchEarned] = React.useState(null);
  const matchKey = isMulti ? multiState.matchKey : null;
  React.useEffect(() => {
    if (!matchKey || !match.final) return;
    if (!RS_matchDone.has(matchKey)) {
      RS_matchDone.add(matchKey);
      if (reason !== 'quit') {
        const [first, second] = rankedPlayers;
        if (second && first[0] === multiState.userId && (first[1].score || 0) > (second[1].score || 0)) {
          grantCoins(matchKey, '대결 1등', earnCoins(CoinRules.MATCH_WIN, 'apple-match-win'));
        }
        grantCoins(matchKey, '오늘의 첫 판', claimDailyCoins);
      }
    }
    let alive = true;
    grantCoins(matchKey, null).then(e => alive && setMatchEarned(e));
    return () => { alive = false; };
  }, [matchKey, match.final]);

  const title = isMulti
    ? (!match.final ? '다른 플레이어를 기다리는 중' : rankedPlayers[0] && rankedPlayers[0][0] === multiState.userId ? '1등이에요' : '게임 끝')
    : (reason === 'clear' ? '모두 땄어요' : (reason === 'nomoves' ? '더 묶을 수 있는 사과가 없어요' : '게임 끝'));

  return (
    <div style={{
      width: '100%', minHeight: '100%', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
      display: 'flex', flexDirection: 'column', padding: '16px', boxSizing: 'border-box'
    }}>
      <div style={{ width: 'min(440px, 100%)', margin: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0, textAlign: 'center' }}>{title}</h1>

        {isMulti ? (
          <>
            <div style={{ background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16, overflow: 'hidden' }}>
              {rankedPlayers.map(([uid, p], i) => {
                const me = uid === multiState.userId;
                return (
                  <div key={uid} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', minHeight: 52, boxSizing: 'border-box',
                    background: me ? 'var(--paper-warm)' : 'transparent',
                    borderTop: i > 0 ? '1px solid var(--hairline)' : 'none'
                  }}>
                    <span style={{ ...RS_RANK(i), fontSize: 18 }}>{i + 1}</span>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 16, fontWeight: me ? 700 : 500, color: 'var(--ink)' }}>
                      {p.displayName || '플레이어'}
                      {me && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>(나)</span>}
                    </span>
                    {p.extra > 0 && <span data-extra style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)', background: 'var(--paper-dark)', borderRadius: 6, padding: '2px 6px' }}>+{p.extra}초</span>}
                    <span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: i === 0 ? 'var(--apple)' : 'var(--ink)' }}>
                      {p.score || 0}
                    </span>
                  </div>
                );
              })}
            </div>

            {!match.final && <p data-match-wait style={{ fontSize: 13, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 }}>시간을 더 쓴 플레이어가 끝나면 순위가 정해집니다.</p>}
            {matchEarned && (matchEarned.lines.length > 0 || matchEarned.error) && (
              <div style={{ background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16, padding: '12px 20px', textAlign: 'center' }}><CoinEarned earned={matchEarned} /></div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
              <PrimaryButton onClick={onMultiRematch} variant="primary" disabled={!match.final}>
                {multiState.isHost ? '한 판 더 (같은 방)' : '한 판 더 (대기)'}
              </PrimaryButton>
              <PrimaryButton onClick={onMultiLeave} variant="secondary">나가기</PrimaryButton>
            </div>

            {!multiState.isHost && (
              <p style={{ fontSize: 13, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 }}>
                "한 판 더"를 누르면 대기실로 이동합니다. 호스트가 게임을 시작하면 자동으로 시작됩니다.
              </p>
            )}
          </>
        ) : (
          <>
            <div style={{ background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16, padding: '16px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: 'var(--ink-mute)' }}>점수</div>
              <div style={{
                fontFamily: 'var(--font-num)', fontSize: 'clamp(56px, 14vw, 88px)', fontWeight: 800, lineHeight: 1.05,
                color: 'var(--apple)', letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums'
              }}>{score}</div>
              {helped && <div data-helped style={{ fontSize: 14, color: 'var(--ink-mute)', marginTop: 6 }}>도움을 써서 최고 기록과 랭킹에는 반영되지 않았습니다.</div>}
            </div>

            {earned !== null && (
              <div style={{ background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16, padding: '12px 20px', textAlign: 'center' }}><CoinEarned earned={earned} /></div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <PrimaryButton onClick={onRestart} variant="primary">같은 설정으로 한 번 더</PrimaryButton>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <button onClick={onNewSettings} style={RS_BTN}>다른 설정</button>
                <button onClick={onMain} style={RS_BTN}>메인으로</button>
                <button onClick={onLeaderboard} style={RS_BTN}>랭킹</button>
              </div>
            </div>
          </>
        )}
        <AdSlot place="result" style={{ marginTop: 16 }} />
      </div>
    </div>
  );
}

const RS_PAGE = {
  width: '100%', minHeight: '100%', background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
  padding: 'clamp(20px, 4vw, 40px) 16px', boxSizing: 'border-box'
};
const RS_INNER = { width: 'min(880px, 100%)', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 };
const RS_CARD = { background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 16 };
const RS_LABEL = { fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)' };
const RS_BACK = {
  minHeight: 44, padding: '0 16px', background: 'var(--paper)', border: '1px solid var(--hairline)', borderRadius: 12,
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
};
const RS_TH = { padding: '12px clamp(8px, 2vw, 20px)', fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)', textAlign: 'left' };
const RS_TD = { padding: '12px clamp(8px, 2vw, 20px)', fontVariantNumeric: 'tabular-nums' };
const RS_ELLIPSIS = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

function RsPageHeader({ title, subtitle, onMain }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>{title}</h1>
        <p style={{ fontSize: 14, color: 'var(--ink-mute)', margin: '6px 0 0' }}>{subtitle}</p>
      </div>
      <button onClick={onMain} style={RS_BACK}>메인으로</button>
    </div>
  );
}

function RecordsScreen({ records, appleShape, onMain, breakpoint }) {
  const { isMobile } = breakpoint || {};
  const [activeTab, setActiveTab] = React.useState('all');

  const allEntries = Object.entries(records);

  // ── Summary 계산 ──
  const totalPlays   = allEntries.reduce((s, [, r]) => s + (r.playCount  || 0), 0);
  const totalScore   = allEntries.reduce((s, [, r]) => s + (r.totalScore || 0), 0);
  const bestScore    = allEntries.reduce((s, [, r]) => Math.max(s, r.highScore || 0), 0);
  const overallAvg   = totalPlays > 0 ? (totalScore / totalPlays) : 0;

  // 모드별 평균: 2분 / 무한 각각
  const byTime = (prefix) => {
    const entries = allEntries.filter(([k]) => k.startsWith(prefix));
    const plays = entries.reduce((s, [, r]) => s + (r.playCount  || 0), 0);
    const score = entries.reduce((s, [, r]) => s + (r.totalScore || 0), 0);
    return plays > 0 ? (score / plays) : null;
  };
  const avg2min    = byTime('120');
  const avgInfin   = byTime('infinite');

  // 모드별 최고: 2분 / 무한
  const best2min  = allEntries.filter(([k]) => k.startsWith('120')).reduce((s, [, r]) => Math.max(s, r.highScore || 0), 0);
  const bestInfin = allEntries.filter(([k]) => k.startsWith('infinite')).reduce((s, [, r]) => Math.max(s, r.highScore || 0), 0);

  const filteredRecords = activeTab === 'all'
    ? allEntries
    : allEntries.filter(([k]) => k.startsWith(activeTab === '2min' ? '120' : 'infinite'));

  const modeLabelOf = (key) => {
    const parts = key.split('_');
    const timeLabel = parts[0] === '120' ? '2분' : '무한';
    return `${timeLabel} · ${parts[1]} · ${parts[3] === 'original' ? '오리지널' : '10의 배수'}`;
  };

  const StatTile = ({ label, value, accent }) => (
    <div style={{ background: 'var(--paper-warm)', borderRadius: 12, padding: '12px 14px', minWidth: 0 }}>
      <div style={{ fontSize: 13, color: 'var(--ink-mute)' }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2, marginTop: 4, fontVariantNumeric: 'tabular-nums', color: accent || 'var(--ink)', ...RS_ELLIPSIS }}>{value}</div>
    </div>
  );

  const ModeAvg = ({ name, best, avg }) => (
    <div style={{ background: 'var(--paper-warm)', borderRadius: 12, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--ink)', whiteSpace: 'nowrap' }}>{name}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 2, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>최고 {best.toLocaleString()}</div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 12, color: 'var(--ink-mute)' }}>평균</div>
        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--leaf-text)', fontVariantNumeric: 'tabular-nums' }}>{avg.toFixed(1)}</div>
      </div>
    </div>
  );

  const tabBtn = (id, label) => (
    <button onClick={() => setActiveTab(id)} style={{
      minHeight: 40, padding: '0 14px', borderRadius: 10, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600,
      background: activeTab === id ? 'var(--paper)' : 'transparent', color: activeTab === id ? 'var(--ink)' : 'var(--ink-mute)',
      border: activeTab === id ? '1px solid var(--hairline)' : '1px solid transparent'
    }}>{label}</button>
  );

  const empty = <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-mute)' }}>기록이 없습니다.</div>;

  return (
    <div style={RS_PAGE}>
      <div style={RS_INNER}>
        <RsPageHeader title="내 기록" subtitle="모드별 점수와 판수" onMain={onMain} />

        {totalPlays > 0 && (
          <div style={{ ...RS_CARD, padding: 'clamp(14px, 3vw, 20px)', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={RS_LABEL}>요약</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              <StatTile label="총 판수"  value={totalPlays.toLocaleString()} />
              <StatTile label="총 점수"  value={totalScore.toLocaleString()} accent="var(--apple)" />
              <StatTile label="최고 점수" value={bestScore.toLocaleString()} accent="var(--apple)" />
              <StatTile label="전체 평균" value={overallAvg.toFixed(1)} />
            </div>

            {(avg2min !== null || avgInfin !== null) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={RS_LABEL}>모드별 평균</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  {avg2min !== null && <ModeAvg name="2분 모드" best={best2min} avg={avg2min} />}
                  {avgInfin !== null && <ModeAvg name="무한 모드" best={bestInfin} avg={avgInfin} />}
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={RS_LABEL}>모드별 기록</div>
            <div style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 12, background: 'var(--paper-warm)', border: '1px solid var(--hairline)' }}>
              {tabBtn('all', '전체')}
              {tabBtn('2min', '2분')}
              {tabBtn('infinite', '무한')}
            </div>
          </div>
          <div style={{ ...RS_CARD, overflow: 'hidden' }}>
            {isMobile ? (
              filteredRecords.length === 0 ? empty : filteredRecords.map(([key, r], i) => (
                <div key={key} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px',
                  borderTop: i > 0 ? '1px solid var(--hairline)' : 'none'
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15, ...RS_ELLIPSIS }}>{modeLabelOf(key)}</div>
                    <div style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                      {r.playCount}판 · 평균 {(r.totalScore / r.playCount).toFixed(1)}
                    </div>
                  </div>
                  <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--apple)', fontVariantNumeric: 'tabular-nums' }}>{(r.highScore ?? 0).toLocaleString()}</span>
                </div>
              ))
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--paper-warm)', borderBottom: '1px solid var(--hairline)' }}>
                    <th style={RS_TH}>모드</th>
                    <th style={{ ...RS_TH, textAlign: 'right' }}>판수</th>
                    <th style={{ ...RS_TH, textAlign: 'right' }}>최고</th>
                    <th style={{ ...RS_TH, textAlign: 'right' }}>평균</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.length === 0 ? (
                    <tr><td colSpan="4">{empty}</td></tr>
                  ) : filteredRecords.map(([key, r]) => (
                    <tr key={key} style={{ borderBottom: '1px solid var(--hairline)' }}>
                      <td style={{ ...RS_TD, fontWeight: 600, fontSize: 15 }}>{modeLabelOf(key)}</td>
                      <td style={{ ...RS_TD, textAlign: 'right', fontSize: 16 }}>{r.playCount}</td>
                      <td style={{ ...RS_TD, textAlign: 'right', fontSize: 18, fontWeight: 700, color: 'var(--apple)' }}>{r.highScore}</td>
                      <td style={{ ...RS_TD, textAlign: 'right', fontSize: 16, color: 'var(--ink-soft)' }}>{(r.totalScore / r.playCount).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


function LeaderboardScreen({ leaderboard, onMain, onRefresh, filters, onFilterChange, breakpoint }) {
  const { isMobile } = breakpoint || {};
  const sel = {
    width: '100%', minWidth: 0, minHeight: 44, padding: '0 10px', borderRadius: 12, border: '1px solid var(--hairline)',
    background: 'var(--surface)', color: 'var(--ink)', fontFamily: 'var(--font-body)', fontSize: 16, boxSizing: 'border-box'
  };
  return (
    <div style={RS_PAGE}>
      <div style={RS_INNER}>
        <RsPageHeader title="랭킹" subtitle="모드별 최고 점수 순위" onMain={onMain} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
          <select aria-label="시간 모드" value={filters.time} onChange={(e) => onFilterChange('time', e.target.value)} style={sel}>
            <option value="120">2분 모드</option>
            <option value="infinite">무한 모드</option>
          </select>
          <select aria-label="배열 크기" value={filters.size} onChange={(e) => onFilterChange('size', e.target.value)} style={sel}>
            <option value="17x10">17x10</option>
            <option value="50x50">50x50</option>
          </select>
          <select aria-label="클리어 타입" value={filters.clearType} onChange={(e) => onFilterChange('clearType', e.target.value)} style={sel}>
            <option value="original">오리지널</option>
            <option value="multiples">10의 배수</option>
          </select>
          <select aria-label="정렬" value={filters.sort} onChange={(e) => onFilterChange('sort', e.target.value)} style={sel}>
            <option value="highScore">최고 점수 순</option>
            <option value="playCount">판수 순</option>
          </select>
          <button onClick={onRefresh} style={{
            minHeight: 44, padding: '0 16px', background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 12,
            fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, cursor: 'pointer', gridColumn: isMobile ? '1 / -1' : undefined
          }}>조회</button>
        </div>

        <div style={{ ...RS_CARD, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: isMobile ? 44 : 72 }} />
              <col />
              <col style={{ width: isMobile ? 84 : 140 }} />
              <col style={{ width: isMobile ? 60 : 100 }} />
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--paper-warm)', borderBottom: '1px solid var(--hairline)' }}>
                <th style={{ ...RS_TH, textAlign: 'center' }}>순위</th>
                <th style={RS_TH}>이름</th>
                <th style={{ ...RS_TH, textAlign: 'right' }}>점수</th>
                <th style={{ ...RS_TH, textAlign: 'right' }}>판수</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.length === 0 ? (
                <tr><td colSpan="4" style={{ padding: 40, textAlign: 'center', color: 'var(--ink-mute)' }}>데이터를 불러오거나 기록이 없습니다.</td></tr>
              ) : leaderboard.map((data, i) => (
                <tr key={data.uid || data.name || i} style={{ borderBottom: '1px solid var(--hairline)' }}>
                  <td style={{ ...RS_TD, ...RS_RANK(i), fontSize: 17 }}>{i + 1}</td>
                  <td style={{ ...RS_TD, ...RS_ELLIPSIS, fontWeight: 600, fontSize: 15, color: 'var(--ink)' }}>{data.name}</td>
                  <td style={{ ...RS_TD, ...RS_ELLIPSIS, textAlign: 'right', fontSize: isMobile ? 18 : 20, fontWeight: 700, color: 'var(--apple)' }}>{(data.highScore ?? 0).toLocaleString()}</td>
                  <td style={{ ...RS_TD, ...RS_ELLIPSIS, textAlign: 'right', fontSize: 14, color: 'var(--ink-mute)' }}>{data.playCount}회</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { ResultScreen, RecordsScreen, LeaderboardScreen });
