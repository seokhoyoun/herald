# Herald

Herald는 Qwik 기반 개인 기록 블로그입니다.  
기술 글(MDX), 댓글, 방문자 집계, 운동일지 같은 개인 데이터 기록 기능을 Firebase(Auth + Firestore)와 함께 운영합니다.

## 핵심 기능

- MDX 기반 포스트 작성 및 자동 목록화 (`src/routes/posts/*/index.mdx`)
- 홈에서 포스트 검색/카테고리/태그 필터/페이지네이션
- Firebase Auth(Google OAuth 팝업) 로그인
- 포스트 댓글 조회/등록
- 일간 방문자 수(Asia/Seoul 기준) 및 누적 방문자 수 표시
- 운동일지 조회/등록 (`/workouts`)
- 에세이/노트/소개 페이지 라우팅

## 기술 스택

- Frontend: Qwik + QwikCity + TypeScript + Tailwind CSS + DaisyUI
- Backend(BaaS): Firebase (Authentication, Cloud Firestore, Security Rules)
- Content: MDX (frontmatter 메타데이터 기반)
- Test: Node 내장 test runner (`node:test`)

## 시작하기

### 1) 요구사항

- Node.js: `^20.3.0 || >=21.0.0`

### 2) 설치

```bash
npm install
```

### 3) Firebase 설정 및 환경 변수

Firebase Console에서 프로젝트를 만들고 아래 2가지를 활성화합니다.

1. **Authentication → Sign-in method**: `Google` 활성화, **Settings → Authorized domains**에 배포 도메인(예: `<username>.github.io`) 추가
2. **Firestore Database**: 프로덕션 모드로 생성 후 [firestore.rules](firestore.rules) 적용 (`firebase deploy --only firestore` 또는 콘솔 Rules 탭에 복사)

`.env.local` 파일을 만들고 Firebase 웹 앱 설정값을 입력합니다.

```env
VITE_FIREBASE_API_KEY=YOUR_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT_ID.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_FIREBASE_APP_ID
```

GitHub Pages 배포 시 저장소의 **Settings → Secrets and variables → Actions**에도 동일한 4개 시크릿을 등록합니다.

### 4) 개발 서버 실행

```bash
npm run dev
```

Tailscale 등 외부 디바이스에서 접속하려면:

```bash
npm start
```

기본 포트는 `5173`입니다.

## 자주 쓰는 명령어

- `npm run dev`: SSR 개발 서버 실행
- `npm start`: `0.0.0.0:5173`으로 개발 서버 실행 (원격 접속용)
- `npm run build`: 프로덕션 빌드
- `npm run preview`: 빌드 결과 프리뷰
- `npm run build.types`: 타입 체크
- `npm run lint`: ESLint 검사
- `npm run fmt` / `npm run fmt.check`: 포맷 적용 / 검사
- `npm test`: 테스트 실행
- `npm run migrate:supabase`: 기존 Supabase 데이터를 Firestore로 이관

## Supabase 데이터 이관

기존 Supabase(`blog_daily_views`, `post_comments`, `workout_logs`) 데이터를 Firestore로 옮기려면 Firebase Console **프로젝트 설정 → 서비스 계정**에서 비공개 키 JSON을 발급한 뒤 실행합니다.

먼저 `--dry-run`으로 건수를 확인할 수 있습니다.

```powershell
$env:SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
$env:SUPABASE_KEY="YOUR_SUPABASE_ANON_OR_SERVICE_ROLE_KEY"
npm run migrate:supabase -- --dry-run
```

문제가 없으면 실제 이관을 실행합니다. (문서 ID를 고정하므로 재실행해도 중복 생성되지 않습니다.)

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\serviceAccountKey.json"
npm run migrate:supabase
```

## 디렉터리 구조

```text
src/
  routes/        # QwikCity 라우트 및 페이지
  components/    # 공통 컴포넌트
  data/          # 포스트 메타데이터 로딩 유틸
  lib/           # Firebase 클라이언트 등
scripts/         # 데이터 마이그레이션 스크립트
firestore.rules  # Firestore 보안 규칙
automator/       # .NET 기반 포스트 자동 생성 워커(선택)
tests/           # node:test 기반 테스트
```

## Automator (선택)

`automator/Herald.Automator`는 AI 기반으로 MDX 포스트를 생성해 `src/routes/posts/...`에 반영하는 별도 워커입니다.  
상세 내용은 `automator/Herald.Automator/README.md`를 참고하세요.
