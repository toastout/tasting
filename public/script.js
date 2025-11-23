// public/script.js (v11.0 - 시즌2: 상태 우선 플로우)
const db = firebase.firestore();
const functions = firebase.functions();

document.addEventListener('DOMContentLoaded', () => {
    // DOM 요소
    const statusButtons = document.querySelectorAll('.status-btn');
    const modelButtons = document.querySelectorAll('.model-btn');
    const statusSection = document.getElementById('status-selection');
    const modelSection = document.getElementById('model-selection');
    const backToStatusBtn = document.getElementById('back-to-status');
    const selectedStatusName = document.getElementById('selected-status-name');
    const logList = document.getElementById('log-list');
    const mainLinkBtn = document.getElementById('main-link-btn');
    const adminResetBtn = document.getElementById('admin-reset-btn');
    const toggleTimeBtn = document.getElementById('toggle-time-analysis');
    const timeAnalysisContent = document.getElementById('time-analysis-content');
    const timeToggleIcon = document.getElementById('time-toggle-icon');

    let selectedStatus = null; // 'yay' or 'nay'
    let selectedModel = null;  // 'jaem25', 'bjaem25', 'jaem3', 'bjaem3'
    let archiveLogs = [];

    // 모델 이름 매핑
    const modelNames = {
        jaem25: '일잼 2.5',
        bjaem25: '버잼 2.5',
        jaem3: '일잼 3',
        bjaem3: '버잼 3'
    };

    const statusNames = {
        yay: '🥳⚡️ 달릴 때',
        nay: '🧱🥱 zZz'
    };

    // === 1단계: 상태 선택 ===
    statusButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            selectedStatus = btn.dataset.status;
            statusButtons.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');

            // 2단계로 이동
            setTimeout(() => {
                statusSection.style.display = 'none';
                modelSection.style.display = 'block';
                selectedStatusName.textContent = statusNames[selectedStatus];
            }, 200);
        });
    });

    // === 2단계: 모델 선택 ===
    modelButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            selectedModel = btn.dataset.model;
            modelButtons.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');

            // 투표 제출
            submitVote(selectedStatus, selectedModel);
        });
    });

    // 뒤로가기 버튼
    backToStatusBtn.addEventListener('click', () => {
        modelSection.style.display = 'none';
        statusSection.style.display = 'block';
        selectedStatus = null;
        selectedModel = null;
        statusButtons.forEach(b => b.classList.remove('selected'));
        modelButtons.forEach(b => b.classList.remove('selected'));
    });

    // === 투표 제출 함수 ===
    const submitVote = (status, model) => {
        const VOTE_PASSWORD = "1008";
        const password = prompt("투표 비밀번호를 입력하세요:");
        if (password === null) return;
        if (password !== VOTE_PASSWORD) {
            alert('비밀번호가 틀렸습니다.');
            return;
        }

        // 10분 제한 체크
        const TEN_MINUTES_IN_MS = 10 * 60 * 1000;
        const lastVoteTimestamp = localStorage.getItem('lastVoteTimestamp');
        if (lastVoteTimestamp && (Date.now() - lastVoteTimestamp < TEN_MINUTES_IN_MS)) {
            const timeLeft = Math.ceil((TEN_MINUTES_IN_MS - (Date.now() - lastVoteTimestamp)) / 1000 / 60);
            alert(`이미 투표했습니다. 약 ${timeLeft}분 후에 다시 시도해주세요.`);
            return;
        }

        // 한마디 입력
        let message = prompt("하고 싶은 말을 6자 이내로 입력하세요 (미입력 시 🐱):");
        if (message === null) return;

        if (message.length > 6) {
            alert('6자를 초과했습니다! 6자 이내로 다시 작성해주세요.');
            return;
        }

        if (message.trim() === "") {
            message = "🐱";
        }

        // Cloud Function 호출
        const addVoteFunction = functions.httpsCallable('addVote');
        addVoteFunction({ vote: status, model: model, text: message })
            .then(() => {
                localStorage.setItem('lastVoteTimestamp', Date.now());
                alert('투표가 완료되었습니다! 🎉');
                
                // 초기 화면으로 리셋
                modelSection.style.display = 'none';
                statusSection.style.display = 'block';
                selectedStatus = null;
                selectedModel = null;
                statusButtons.forEach(b => b.classList.remove('selected'));
                modelButtons.forEach(b => b.classList.remove('selected'));
            })
            .catch(error => {
                console.error('Cloud Function 호출 오류:', error);
                alert('투표 중 오류가 발생했습니다.');
            });
    };

    // === 과거 기록 불러오기 ===
    async function fetchArchives() {
        try {
            const todayDate = new Date(new Date().getTime() + 9 * 60 * 60 * 1000);
            const yesterdayDate = new Date(todayDate.getTime() - 24 * 60 * 60 * 1000);
            const dayBeforeYesterdayDate = new Date(yesterdayDate.getTime() - 24 * 60 * 60 * 1000);
            const yesterdayId = yesterdayDate.toISOString().slice(0, 10);
            const dayBeforeYesterdayId = dayBeforeYesterdayDate.toISOString().slice(0, 10);
            const archiveRef1 = db.collection('archives').doc(yesterdayId);
            const archiveRef2 = db.collection('archives').doc(dayBeforeYesterdayId);

            const [archiveDoc1, archiveDoc2] = await Promise.all([
                archiveRef1.get(), archiveRef2.get()
            ]);

            if (archiveDoc1.exists) archiveLogs.push(...archiveDoc1.data().log);
            if (archiveDoc2.exists) archiveLogs.push(...archiveDoc2.data().log);
        } catch (error) {
            console.error("과거 기록을 불러오는 데 실패했습니다:", error);
        }
    }

    // === Firestore 실시간 업데이트 ===
    db.collection('votes').doc('today').onSnapshot((todayDoc) => {
        logList.innerHTML = '';
        let todayLogs = [];

        if (todayDoc.exists) {
            const data = todayDoc.data();
            todayLogs = data.log || [];
			
			// [수정] 모델별 집계 (초기화 먼저!)
			const modelStats = {
				jaem25: { yay: 0, nay: 0 },
				bjaem25: { yay: 0, nay: 0 },
				jaem3: { yay: 0, nay: 0 },
				bjaem3: { yay: 0, nay: 0 }
			};
	
			// [수정] log 배열을 순회하면서 집계
			todayLogs.forEach(log => {
				const model = log.model;
				const vote = log.vote;
            
            // 모델과 투표 타입이 유효한 경우만 카운트
				if (model && modelStats[model] && (vote === 'yay' || vote === 'nay')) {
					modelStats[model][vote]++;
				}
			});

			// [수정] 결과를 화면에 표시
			Object.keys(modelStats).forEach(model => {
				const yaySpan = document.getElementById(`${model}-yay`);
				const naySpan = document.getElementById(`${model}-nay`);
				
				if (yaySpan) yaySpan.textContent = modelStats[model].yay;
				if (naySpan) naySpan.textContent = modelStats[model].nay;
			});

            // 시간대별 분석
            const periods = data.periods || {};
            for (let i = 1; i <= 4; i++) {
                const periodData = periods[`p${i}`] || { yay: 0, nay: 0 };
                document.getElementById(`p${i}-yay`).textContent = periodData.yay;
                document.getElementById(`p${i}-nay`).textContent = periodData.nay;
            }
        }

        // 투표 기록 표시
        const allLogs = [...todayLogs, ...archiveLogs];
        allLogs.sort((a, b) => b.timestamp.toDate() - a.timestamp.toDate());

        let lastDate = '';
        allLogs.forEach(item => {
            const dateObj = item.timestamp.toDate();
            const dateStr = dateObj.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
            
            if (dateStr !== lastDate) {
                const dateHeader = document.createElement('li');
                dateHeader.className = 'log-date-header';
                dateHeader.textContent = dateStr;
                logList.appendChild(dateHeader);
                lastDate = dateStr;
            }

            const li = document.createElement('li');
            const timeStr = dateObj.toLocaleTimeString('ko-KR');
            const voteEmoji = item.vote === 'yay' ? '🥳⚡️' : '🧱🥱';
            const message = item.text || '🐱';
            const modelTag = item.model ? `<span class="log-model">${modelNames[item.model]}</span>` : '';

            li.innerHTML = `
                <span class="log-message">
                    <span class="log-message-quote">"</span>
                    <span class="log-message-text">${message}</span>
                    <span class="log-message-quote">"</span>
                </span>
                <span class="log-meta">[${timeStr}] ${item.nickname}의 소중한 한 표 ${voteEmoji} ${modelTag}</span>
            `;
            logList.appendChild(li);
        });
    });

    fetchArchives();

    // === 시간대별 분석 토글 ===
    toggleTimeBtn.addEventListener('click', () => {
        if (timeAnalysisContent.style.display === 'none') {
            timeAnalysisContent.style.display = 'block';
            toggleTimeBtn.classList.add('active');
        } else {
            timeAnalysisContent.style.display = 'none';
            toggleTimeBtn.classList.remove('active');
        }
    });

    // === 메인 링크 버튼 ===
    mainLinkBtn.addEventListener('click', () => {
        window.location.href = 'https://toastout.github.io/toast/';
    });

    // === 관리자 초기화 ===
    adminResetBtn.addEventListener('click', () => {
        const password = prompt('관리자 비밀번호를 입력하세요:');
        if (password) {
            const resetFunction = functions.httpsCallable('resetVotesAdmin');
            resetFunction({ password: password })
                .then(result => {
                    if (result.data.success) {
                        localStorage.removeItem('lastVoteTimestamp');
                        alert('초기화 및 투표 제한이 해제되었습니다.');
                    }
                })
                .catch(error => {
                    alert('초기화 실패: ' + error.message);
                });
        }
    });
});