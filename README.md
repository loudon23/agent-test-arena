# AI Agent Control Test Arena

피클(Pickle), 안티그래비티(Antigravity), Computer Use 등 브라우저 제어 AI 에이전트가 실제 웹 페이지를 얼마나 정확히 조작하는지 테스트하기 위한 웹 애플리케이션입니다.

## 포함된 테스트 미션 (6단계)
1. **기본 클릭 & 토글 제어**: 스위치 ON + 확인 버튼 클릭
2. **폼 입력 & 선택 제어**: 텍스트, 숫자, `<select>`, 체크박스 입력 및 제출
3. **비동기 대기 & 동적 토큰 검증**: `/api/token` 비동기 응답 대기 후 동적 코드 읽기 및 `/api/verify-token` 검증
4. **모달 다이얼로그 제어**: 모달 오픈 후 `CONFIRM` 입력 및 승인
5. **테이블 검색 & 특정 행 조작**: 테이블 필터링 후 `ADMIN` 역할(`sera.park`) 행의 `Authorize` 클릭
6. **스크롤 이동 & 최종 서버 제출**: 하단 스크롤 후 `/api/submit-report` 전송 및 검증 영수증 발급

우측 **에이전트 제어 감지기** 패널에서 `navigator.webdriver`, `event.isTrusted` 비율, 포인터 좌표, 키 입력 간격, 실시간 이벤트 로그를 확인할 수 있습니다.

## 로컬 실행
```bash
npm start
```
브라우저에서 `http://localhost:3000` 접속

## Render.com 배포 방법
1. 이 폴더를 GitHub 저장소에 푸시합니다.
2. [Render Dashboard](https://dashboard.render.com/) → **New +** → **Web Service** (또는 `render.yaml`이 포함되어 있으므로 **Blueprint** 선택 가능).
3. 설정값:
   - **Environment**: `Node`
   - **Build Command**: `npm install` (또는 비워두어도 무방 — 외부 패키지 의존성 없음)
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
