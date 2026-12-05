/**
 * coop-multiplayer.js - 2인 협력 모드 Firebase RTDB 로직
 * Host-authoritative: host가 GameEngine을 보유하고 board를 RTDB로 broadcast.
 */

function coopRoomId() {
  return 'coop_' + Math.random().toString(36).slice(2, 9);
}

/**
 * 협력 방 생성 (host)
 * @returns {{ roomId, cleanup }}
 */
window.createCoopRoom = async function(config, userId, displayName) {
  const roomId = coopRoomId();
  const roomRef = rtdb.ref('coop-rooms/' + roomId);

  await roomRef.set({
    config,
    status: 'waiting',
    host: userId,
    board: null,
    timeLeft: parseInt(config.timeMode) || 120,
    scores: { [userId]: 0 },
    result: null,
    players: {
      [userId]: { displayName, ready: false, joinedAt: Date.now() }
    }
  });

  const playerRef = rtdb.ref('coop-rooms/' + roomId + '/players/' + userId);
  playerRef.onDisconnect().remove();

  const cleanup = () => {
    playerRef.onDisconnect().cancel();
  };

  return { roomId, cleanup };
};

/**
 * 협력 방 참가 (guest)
 * @returns {{ cleanup }}
 */
window.joinCoopRoom = async function(roomId, userId, displayName) {
  const roomRef = rtdb.ref('coop-rooms/' + roomId);
  const snap = await roomRef.once('value');
  if (!snap.exists()) throw new Error('방을 찾을 수 없습니다.');

  const data = snap.val();
  if (data.status !== 'waiting') throw new Error('이미 게임이 시작된 방입니다.');

  const players = data.players || {};
  if (Object.keys(players).length >= 2 && !players[userId]) {
    throw new Error('방이 가득 찼습니다. (최대 2인)');
  }

  await rtdb.ref('coop-rooms/' + roomId + '/players/' + userId).set({
    displayName, ready: false, joinedAt: Date.now()
  });
  await rtdb.ref('coop-rooms/' + roomId + '/scores/' + userId).set(0);

  const playerRef = rtdb.ref('coop-rooms/' + roomId + '/players/' + userId);
  playerRef.onDisconnect().remove();

  const cleanup = () => { playerRef.onDisconnect().cancel(); };
  return { cleanup };
};

/**
 * 방 상태 리스닝
 * @returns {Function} unsubscribe
 */
window.listenCoopRoom = function(roomId, callback) {
  const ref = rtdb.ref('coop-rooms/' + roomId);
  const handler = ref.on('value', snap => {
    callback(snap.exists() ? snap.val() : null);
  });
  return () => ref.off('value', handler);
};

/**
 * 게임 시작 (host) — board flat array와 함께 status를 'playing'으로 변경
 */
window.startCoopGame = async function(roomId, boardFlat, timeMode) {
  await rtdb.ref('coop-rooms/' + roomId).update({
    board: boardFlat,
    status: 'playing',
    timeLeft: parseInt(timeMode) || 120,
    startedAt: Date.now()
  });
};

/**
 * host: 보드 + 점수 갱신 (이동 적용 후)
 */
window.updateCoopBoard = async function(roomId, boardFlat, hostUid, hostScore, guestUid, guestScore) {
  const update = { board: boardFlat };
  if (hostUid) update['scores/' + hostUid] = hostScore;
  if (guestUid !== undefined && guestScore !== undefined) {
    update['scores/' + guestUid] = guestScore;
  }
  await rtdb.ref('coop-rooms/' + roomId).update(update);
};

/**
 * host: 타이머 갱신
 */
window.updateCoopTimeLeft = async function(roomId, timeLeft) {
  await rtdb.ref('coop-rooms/' + roomId + '/timeLeft').set(timeLeft);
};

/**
 * host: 게임 종료
 */
window.finishCoopGame = async function(roomId, totalScore) {
  await rtdb.ref('coop-rooms/' + roomId).update({
    status: 'finished',
    result: { totalScore, endTime: Date.now() }
  });
};

/**
 * guest: 이동 요청 (pendingMove 에 write)
 */
window.sendCoopMove = async function(roomId, userId, r1, c1, r2, c2) {
  await rtdb.ref('coop-rooms/' + roomId + '/pendingMove/' + userId).set({
    r1, c1, r2, c2, timestamp: Date.now()
  });
};

/**
 * host: guest의 pendingMove 처리 후 초기화
 */
window.clearCoopPendingMove = async function(roomId, userId) {
  await rtdb.ref('coop-rooms/' + roomId + '/pendingMove/' + userId).remove();
};

/**
 * 드래그 selection 공유 (throttle은 컴포넌트에서 처리)
 */
window.updateCoopSelection = async function(roomId, userId, sel) {
  // sel: { r1, c1, r2, c2 } | null
  await rtdb.ref('coop-rooms/' + roomId + '/selections/' + userId).set(sel);
};

/**
 * 방 나가기
 */
window.leaveCoopRoom = async function(roomId, userId, isHost) {
  const playerRef = rtdb.ref('coop-rooms/' + roomId + '/players/' + userId);
  playerRef.onDisconnect().cancel();
  await playerRef.remove();

  if (isHost) {
    // host가 나가면 방 전체 삭제
    await rtdb.ref('coop-rooms/' + roomId).remove();
  }
};
