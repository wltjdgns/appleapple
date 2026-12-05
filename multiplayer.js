/**
 * multiplayer.js - Firebase Realtime Database 기반 멀티플레이 기능
 * 순수 JavaScript (no JSX). window에 함수를 할당하여 전역 사용.
 *
 * Firebase RTDB 구조:
 * rooms/{roomId}/
 *   host: string
 *   status: "waiting"|"playing"|"finished"
 *   seed: number
 *   config: { timeMode, rows, cols, seedType, clearType, coinsAllowed }  (coinsAllowed 없으면 불가)
 *   startTime: number
 *   isPublic: boolean
 *   boardData: number[][] (2D 배열 - 호스트가 생성)
 *   players/{userId}/
 *     displayName: string
 *     score: number
 *     status: "waiting"|"playing"|"finished"
 *     joinedAt: number
 *     extra: number (코인으로 더한 시간(초), 코인 사용 가능 방에서만)
 */

function generateRoomId() {
  return Math.random().toString(36).substr(2, 6).toUpperCase();
}

/**
 * 방 생성
 * @param {Object} config - 게임 설정
 * @param {boolean} isPublic - 공개방 여부
 * @param {string} userId - 유저 ID
 * @param {string} displayName - 유저 닉네임
 * @returns {Promise<{ roomId: string, cleanup: Function }>}
 */
window.createRoom = async function(config, isPublic, userId, displayName, poolKey, password, title) {
  const roomId = generateRoomId();
  const seed = Math.floor(Math.random() * 1000000);

  const roomRef = rtdb.ref('rooms/' + roomId);

  await roomRef.set({
    host: userId,
    status: 'waiting',
    seed: seed,
    config: config,
    startTime: null,
    isPublic: isPublic,
    boardData: null,
    poolKey: poolKey || null,
    password: password || null,
    title: title || null,
    players: {
      [userId]: {
        displayName: displayName,
        score: 0,
        status: 'waiting',
        joinedAt: Date.now()
      }
    }
  });

  const playerRef = rtdb.ref('rooms/' + roomId + '/players/' + userId);
  playerRef.onDisconnect().remove();

  const cleanup = () => {
    playerRef.onDisconnect().cancel();
  };

  return { roomId, cleanup };
};

/**
 * 방 참가
 * @param {string} roomId - 방 코드
 * @param {string} userId - 유저 ID
 * @param {string} displayName - 유저 닉네임
 * @returns {Promise<{ config: Object, cleanup: Function }>}
 */
window.joinRoom = async function(roomId, userId, displayName, password) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const snapshot = await roomRef.once('value');

  if (!snapshot.exists()) {
    throw new Error('존재하지 않는 방입니다.');
  }

  const roomData = snapshot.val();

  if (roomData.status !== 'waiting') {
    throw new Error('이미 시작된 게임입니다.');
  }

  if (roomData.password && roomData.password !== password) {
    throw new Error('비밀번호가 틀렸습니다.');
  }

  const players = roomData.players || {};
  const playerCount = Object.keys(players).length;

  if (playerCount >= 10) {
    throw new Error('방이 꽉 찼습니다.');
  }

  const playerRef = rtdb.ref('rooms/' + roomId + '/players/' + userId);
  await playerRef.set({
    displayName: displayName,
    score: 0,
    status: 'waiting',
    joinedAt: Date.now()
  });

  playerRef.onDisconnect().remove();

  const cleanup = () => {
    playerRef.onDisconnect().cancel();
  };

  return { config: roomData.config, cleanup };
};

/**
 * 랜덤 매칭 - 공개 방 탐색 또는 새 방 생성
 * @param {Object} config - 게임 설정
 * @param {string} userId - 유저 ID
 * @param {string} displayName - 유저 닉네임
 * @returns {Promise<{ roomId: string, isHost: boolean, cleanup: Function }>}
 */
window.findOrCreatePublicRoom = async function(config, userId, displayName) {
  // 설정별 매칭 풀 키 (같은 설정끼리 매칭)
  const poolKey = `${config.timeMode}_${config.cols}x${config.rows}_${config.clearType}`;
  const poolRef = rtdb.ref('matchmaking_pools/' + poolKey);

  let isHost = false;
  let roomId = null;

  // 트랜잭션으로 원자적으로 호스트/참가자 결정 (레이스 컨디션 방지)
  const txResult = await poolRef.transaction((current) => {
    if (!current || current.count >= 10) {
      // 풀이 없거나 꽉 참 → 새 풀 생성 (내가 호스트)
      isHost = true;
      return { hostId: userId, roomId: null, count: 1, createdAt: Date.now() };
    }
    // 기존 풀에 참가
    return { ...current, count: current.count + 1 };
  });

  const poolData = txResult.snapshot.val();

  if (isHost) {
    // 방 생성 후 풀에 roomId 등록
    const { roomId: rid, cleanup } = await window.createRoom({ ...config, coinsAllowed: false }, true, userId, displayName, poolKey);
    await poolRef.update({ roomId: rid });
    // 연결 끊기면 풀 삭제
    poolRef.onDisconnect().remove();
    return {
      roomId: rid, isHost: true,
      cleanup: () => { poolRef.onDisconnect().cancel(); cleanup(); }
    };
  } else {
    // 호스트가 roomId를 설정할 때까지 대기
    roomId = poolData ? poolData.roomId : null;
    if (!roomId) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          poolRef.off('value', handler);
          reject(new Error('매칭 시간이 초과되었습니다.'));
        }, 10000);
        function handler(snap) {
          const d = snap.val();
          if (d && d.roomId) {
            clearTimeout(timer);
            poolRef.off('value', handler);
            roomId = d.roomId;
            resolve();
          } else if (!d) {
            clearTimeout(timer);
            poolRef.off('value', handler);
            reject(new Error('호스트가 연결을 끊었습니다. 다시 시도해주세요.'));
          }
        }
        poolRef.on('value', handler);
      });
    }
    const { cleanup } = await window.joinRoom(roomId, userId, displayName);
    return { roomId, isHost: false, cleanup };
  }
};

/**
 * 게임 시작 (호스트만 호출)
 * @param {string} roomId - 방 코드
 * @param {Array} boardData - 호스트가 생성한 2D 보드 데이터
 */
window.startMultiGame = async function(roomId, boardData) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const snapshot = await roomRef.once('value');

  if (!snapshot.exists()) throw new Error('방이 존재하지 않습니다.');

  const roomData = snapshot.val();
  const players = roomData.players || {};

  const updates = {};
  const startTime = Date.now();
  updates['status'] = 'playing';
  updates['startTime'] = startTime;
  updates['boardData'] = boardData;

  for (const uid of Object.keys(players)) {
    updates['players/' + uid + '/status'] = 'playing';
  }

  await roomRef.update(updates);

  // 랜덤 매칭 풀이 있으면 게임 시작과 동시에 정리 (다음 매칭자들이 새 풀을 만들도록)
  const poolKey = roomData.poolKey;
  if (poolKey) {
    await rtdb.ref('matchmaking_pools/' + poolKey).remove();
  }
  return startTime;
};

/**
 * 코인 사용 가능 방: 내 시간 추가를 알림 (다른 사람 결과 화면이 이만큼 더 기다림)
 */
window.markMultiExtra = async function(roomId, userId, seconds) {
  await rtdb.ref('rooms/' + roomId + '/players/' + userId + '/extra').set(seconds);
};

/**
 * 코인 사용 가능 방: 내 판이 끝났음을 알림. 이미 나간 사람의 노드를 다시 만들지 않게 있을 때만 쓴다
 */
window.finishMultiPlayer = async function(roomId, userId) {
  const ref = rtdb.ref('rooms/' + roomId + '/players/' + userId);
  const snap = await ref.once('value');
  if (snap.exists()) await ref.child('status').set('finished');
};

/**
 * 점수 업데이트 (게임 중 실시간)
 * @param {string} roomId - 방 코드
 * @param {string} userId - 유저 ID
 * @param {number} score - 현재 점수
 */
window.updateMultiScore = async function(roomId, userId, score) {
  await rtdb.ref('rooms/' + roomId + '/players/' + userId + '/score').set(score);
};

/**
 * 게임 종료 처리 - infinite 모드에서 한 명이 클리어 시 전체 종료
 * @param {string} roomId - 방 코드
 * @param {string} userId - 클리어한 유저 ID
 */
window.finishMultiGame = async function(roomId, userId) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const snapshot = await roomRef.once('value');
  if (!snapshot.exists()) return;

  const roomData = snapshot.val();
  if (roomData.status === 'finished') return;

  const updates = {};
  updates['status'] = 'finished';

  const players = roomData.players || {};
  for (const uid of Object.keys(players)) {
    updates['players/' + uid + '/status'] = 'finished';
  }

  await roomRef.update(updates);
};

/**
 * 방 나가기/정리
 * @param {string} roomId - 방 코드
 * @param {string} userId - 유저 ID
 * @param {boolean} isHost - 호스트 여부
 */
window.leaveRoom = async function(roomId, userId, isHost) {
  const playerRef = rtdb.ref('rooms/' + roomId + '/players/' + userId);
  playerRef.onDisconnect().cancel();
  await playerRef.remove();

  if (isHost) {
    const roomRef = rtdb.ref('rooms/' + roomId);
    const snapshot = await roomRef.once('value');
    if (snapshot.exists()) {
      const players = (snapshot.val().players) || {};
      if (Object.keys(players).length === 0) {
        await roomRef.remove();
      } else {
        const newHostId = Object.keys(players)[0];
        await roomRef.update({ host: newHostId });
      }
    }
  }
};

/**
 * 방 상태 실시간 리스너 (로비에서 사용)
 * @param {string} roomId - 방 코드
 * @param {Function} callback - (roomData) => void
 * @returns {Function} unsubscribe 함수
 */
window.listenRoom = function(roomId, callback) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const handler = (snapshot) => {
    if (snapshot.exists()) {
      callback(snapshot.val());
    } else {
      callback(null);
    }
  };
  roomRef.on('value', handler);
  return () => roomRef.off('value', handler);
};

/**
 * 재대결을 위해 방 상태 초기화 (호스트가 호출)
 * @param {string} roomId - 방 코드
 */
window.resetRoomForRematch = async function(roomId) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const snapshot = await roomRef.once('value');
  if (!snapshot.exists()) throw new Error('방이 존재하지 않습니다.');

  const players = snapshot.val().players || {};
  const updates = { status: 'waiting', startTime: null, boardData: null, countdown: null };
  for (const uid of Object.keys(players)) {
    updates['players/' + uid + '/score'] = 0;
    updates['players/' + uid + '/status'] = 'waiting';
    updates['players/' + uid + '/ready'] = false;
    updates['players/' + uid + '/extra'] = null;
  }
  await roomRef.update(updates);
};

/**
 * 레디 상태 설정
 * @param {string} roomId
 * @param {string} userId
 * @param {boolean} ready
 */
window.setPlayerReady = async function(roomId, userId, ready) {
  await rtdb.ref('rooms/' + roomId + '/players/' + userId + '/ready').set(ready);
};

/**
 * 카운트다운 값을 RTDB에 broadcast (host 전용)
 * @param {string} roomId
 * @param {number|null} count - 양수면 숫자 표시, null이면 필드 삭제
 */
window.setRoomCountdown = async function(roomId, count) {
  await rtdb.ref('rooms/' + roomId + '/countdown').set(count > 0 ? count : null);
};

/**
 * 플레이어 강퇴 (호스트만 호출)
 * @param {string} roomId
 * @param {string} targetUserId
 */
window.kickPlayer = async function(roomId, targetUserId) {
  await rtdb.ref('rooms/' + roomId + '/players/' + targetUserId).remove();
};

/**
 * 플레이어 점수 실시간 리스너 (게임 중 미니 리더보드용)
 * @param {string} roomId - 방 코드
 * @param {Function} callback - (playersObject) => void
 * @returns {Function} unsubscribe 함수
 */
window.listenPlayers = function(roomId, callback) {
  const playersRef = rtdb.ref('rooms/' + roomId + '/players');
  const handler = (snapshot) => {
    callback(snapshot.val() || {});
  };
  playersRef.on('value', handler);
  return () => playersRef.off('value', handler);
};

/**
 * 채팅 메시지 전송
 * @param {string} roomId
 * @param {string} userId
 * @param {string} displayName
 * @param {string} text
 */
/**
 * 라운드 종료 후 전적 기록 (호스트 호출) - 재대결 전 resetRoomForRematch 직전에 호출
 * @param {string} roomId
 */
window.recordRoundResults = async function(roomId) {
  const roomRef = rtdb.ref('rooms/' + roomId);
  const snapshot = await roomRef.once('value');
  if (!snapshot.exists()) return;

  const players = snapshot.val().players || {};
  const coinsAllowed = !!(snapshot.val().config && snapshot.val().config.coinsAllowed);
  const sorted = Object.entries(players).sort((a, b) => (b[1].score || 0) - (a[1].score || 0));

  const updates = {};
  sorted.forEach(([uid, p], i) => {
    updates['players/' + uid + '/roundsPlayed'] = (p.roundsPlayed || 0) + 1;
    // 코인 사용 가능 방의 판은 전적(승수)을 올리지 않는다
    if (i === 0 && !coinsAllowed) {
      updates['players/' + uid + '/wins'] = (p.wins || 0) + 1;
    }
  });
  await roomRef.update(updates);
};

/**
 * 채팅 메시지 전송
 * @param {string} roomId
 * @param {string} userId
 * @param {string} displayName
 * @param {string} text
 */
window.sendChatMessage = async function(roomId, userId, displayName, text) {
  if (!text || !text.trim()) return;
  await rtdb.ref('rooms/' + roomId + '/chat').push({
    userId,
    displayName,
    text: text.trim().slice(0, 120),
    timestamp: Date.now()
  });
};

/**
 * 채팅 메시지 실시간 리스너
 * @param {string} roomId
 * @param {Function} callback - (messages: Array) => void
 * @returns {Function} unsubscribe 함수
 */
window.listenChat = function(roomId, callback) {
  const chatRef = rtdb.ref('rooms/' + roomId + '/chat').limitToLast(60);
  const handler = (snapshot) => {
    const msgs = [];
    snapshot.forEach(child => {
      msgs.push({ id: child.key, ...child.val() });
    });
    callback(msgs);
  };
  chatRef.on('value', handler);
  return () => chatRef.off('value', handler);
};

/**
 * 공개 대기 중인 방 목록 실시간 리스너
 * @param {Function} callback - (rooms: Array<{roomId, host, playerCount, config}>) => void
 * @returns {Function} unsubscribe 함수
 */
window.listenRooms = function(callback) {
  const roomsRef = rtdb.ref('rooms').limitToLast(50);
  const handler = (snapshot) => {
    const rooms = [];
    if (snapshot.exists()) {
      snapshot.forEach(child => {
        const data = child.val();
        const players = data.players || {};
        const playerList = Object.entries(players);
        if (data.status === 'waiting' && playerList.length > 0) {
          const host = playerList.find(([uid]) => uid === data.host);
          rooms.push({
            roomId: child.key,
            title: data.title || null,
            hostName: host ? host[1].displayName : '알 수 없음',
            playerCount: playerList.length,
            config: data.config || {},
            hasPassword: !!data.password
          });
        }
      });
    }
    rooms.reverse();
    callback(rooms);
  };
  roomsRef.on('value', handler);
  return () => roomsRef.off('value', handler);
};
