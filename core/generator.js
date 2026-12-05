/**
 * SeedGenerator - 사과게임의 보드 생성을 담당하는 클래스
 */
class SeedGenerator {
    /**
     * Rejection Sampling 방식을 이용한 보드 생성 (표준 모드)
     */
    static randomGen(rows, cols) {
        while (true) {
            let sum = 0;
            const board = [];
            for (let r = 0; r < rows; r++) {
                const row = [];
                for (let c = 0; c < cols; c++) {
                    const val = Math.floor(Math.random() * 9) + 1;
                    row.push(val);
                    sum += val;
                }
                board.push(row);
            }

            if (sum % 10 === 0) {
                return board;
            }
        }
    }

    /**
     * 가변 크기에 대응하는 퍼펙트 시드 생성 (n-Sum Partitioning)
     */
    static perfectGen(rows, cols) {
        const board = Array.from({ length: rows }, () => new Array(cols).fill(0));
        const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!visited[r][c]) {
                    this.fillRandomPartition(board, visited, r, c, rows, cols);
                }
            }
        }

        return board;
    }

    static fillRandomPartition(board, visited, r, c, maxR, maxC) {
        // 랜덤한 직사각형 크기 결정 (최대 2x2 — 더 큰 파티션은 숫자가 1 투성이 됨)
        let w = Math.floor(Math.random() * 2) + 1;
        let h = Math.floor(Math.random() * 2) + 1;
        
        // 실제 가능한 영역 크기 계산
        let actualW = 0;
        let actualH = 0;

        for (let i = 0; i < h && r + i < maxR; i++) {
            let canExtendRow = true;
            for (let j = 0; j < w && c + j < maxC; j++) {
                if (visited[r + i][c + j]) {
                    if (j === 0) {
                        canExtendRow = false;
                        break;
                    }
                    w = j;
                    break;
                }
                if (i === 0) actualW = j + 1;
            }
            if (!canExtendRow) break;
            actualH = i + 1;
        }

        const area = actualW * actualH;
        const numbers = this.getNumbersSummingTo10(area);

        let idx = 0;
        for (let i = 0; i < actualH; i++) {
            for (let j = 0; j < actualW; j++) {
                board[r + i][c + j] = numbers[idx++];
                visited[r + i][c + j] = true;
            }
        }
    }

    /**
     * count개의 숫자(각 1~9)의 합이 정확히 10이 되도록 생성 — 고르게 분포
     */
    static getNumbersSummingTo10(count) {
        if (count === 1) return [5];

        // sequential pick: 각 자리마다 유효 범위[minVal, maxVal]에서 균일 랜덤
        for (let attempt = 0; attempt < 200; attempt++) {
            const nums = [];
            let remaining = 10;
            let ok = true;
            for (let i = 0; i < count - 1; i++) {
                const left = count - 1 - i; // 이 자리 이후 남은 자리 수
                const minVal = Math.max(1, remaining - 9 * left);
                const maxVal = Math.min(9, remaining - left);
                if (maxVal < minVal) { ok = false; break; }
                nums.push(Math.floor(Math.random() * (maxVal - minVal + 1)) + minVal);
                remaining -= nums[nums.length - 1];
            }
            if (ok && remaining >= 1 && remaining <= 9) {
                nums.push(remaining);
                return nums.sort(() => Math.random() - 0.5);
            }
        }

        // fallback (거의 발생하지 않음)
        const nums = new Array(count).fill(1);
        let s = count;
        while (s < 10) { const i = Math.floor(Math.random() * count); if (nums[i] < 9) { nums[i]++; s++; } }
        return nums.sort(() => Math.random() - 0.5);
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SeedGenerator;
} else {
    window.SeedGenerator = SeedGenerator;
}
