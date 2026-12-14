# 코드 공유 안내

이 저장소는 Mypundit 로컬 검토본의 코드 전달용입니다. 현재 화면과 기능을 유지하며 원본 PHP 서버를 변경하거나 실제 외부 이메일을 보내지 않습니다.

## 처음 실행

Node.js 22 이상에서 저장소 폴더를 열고 실행합니다. 외부 패키지 설치는 필요하지 않습니다.

```sh
npm run dev
```

로그인: http://127.0.0.1:4173/sub/portal/app/index.php

새 환경의 테스트 계정:

| 구분 | 아이디 | 초기 비밀번호 |
| --- | --- | --- |
| 관리자 | admin | MypunditLocal!2026 |
| 고객 | bomoon1234@gmail.com | MypunditLocal!2026 |

위 비밀번호는 코드에서 새 테스트 환경을 만들 때 쓰는 기본값입니다. 기존 작업 PC의 로그인 정보와는 별개입니다.

## 포함 범위

- `src/`, `server/`, `worker/`, `scripts/`: 화면, 로컬 업무 처리, 실행·빌드 도구.
- `public/`: 화면 양식, 이미지·폰트·라이브러리, 양식 파일, 테스트 초기 자료.
- `tests/`: 자동 테스트.
- `reference/approved-source-inputs.json`, `qa/workflow-seed.before-approved-inputs.json`: 원본 대조·이전 데이터 보존 테스트에 필요한 가상 데이터 표본.
- `docs/`: 견적 이메일 템플릿과 개발사 전달 문서.

사용자가 가상 테스트 정보라고 확인한 초기 자료를 포함합니다. 원본 첨부파일 본문과 실제 외부 서비스 인증정보는 포함하지 않습니다.

## 제외 범위

- `.local-data*`: 현재 작업 상태, 계정 비밀번호 해시, 로그인 세션, 업로드 파일, 로컬 메일.
- `dist/`, 로그, 환경변수 파일, 임시 공유 세션 기록.
- 대부분의 QA 캡처·실행 기록과 이전 코드 백업. 기존 검증 보고서의 일부 증거 링크는 원 작업 폴더에만 있습니다.

새로 내려받은 저장소는 초기 테스트 자료로 시작합니다. 현재 PC에서 수정한 견적·초안·공통 이메일 템플릿 등 저장 데이터는 자동으로 옮겨지지 않습니다. 직접 실행하는 로컬 사이트와 공유 터널은 현재 PC의 데이터를 계속 사용합니다.

## 검증

```sh
npm run check
npm test
```

`npm test`는 먼저 빌드한 뒤 전체 테스트를 실행합니다. 화면과 Sites 전달용 파일만 만들려면 `npm run build`를 실행하세요.

정적 파일만 배포하면 로그인·저장 기능은 작동하지 않습니다. `npm run preview`는 빌드된 화면과 Node.js 로컬 API를 함께 실행합니다. `worker/`의 Sites 어댑터는 정적 화면 전달용이며 전체 업무 API를 대체하지 않습니다.

## 다른 개발자에게 공유

이 저장소는 공개되어 있어 계정 초대 없이 아래 링크로 코드를 열람하거나 내려받을 수 있습니다.

- [GitHub 저장소](https://github.com/jaehyucklim-sudo/mypundit-portal)
- [최신 코드 ZIP 다운로드](https://github.com/jaehyucklim-sudo/mypundit-portal/archive/refs/heads/main.zip)

저장소에 직접 변경사항을 올릴 개발자는 Settings → Collaborators에서 별도로 초대합니다. 공개 열람·다운로드만으로 쓰기 권한이 생기지는 않습니다. 저장소 링크와 실행 사이트 링크는 서로 다릅니다.
