# My Pundit 로컬 검토본

원본 화면을 유지하면서 관리자와 고객이 같은 로컬 데이터를 사용하는 업무 시제품입니다. 견적, 제출·검토, 파일, 서명, 입금 확인과 완료 상태가 다음 화면까지 연결됩니다. 원본 PHP/DB를 받은 프로젝트는 아니며 실제 외부 업무 서버와는 독립적입니다.

## 공개 검토본

[GitHub Pages에서 바로 열기](https://jaehyucklim-sudo.github.io/mypundit-portal/) · [저장 방식과 배포 방법](docs/pages-review.md)

공개 검토본은 공유받은 공통 테스트 비밀번호를 사용합니다. 로컬 개발 서버의 초기값과 별도로 관리합니다. 테스트 고객, 케이스, 견적, 이메일 템플릿은 공용 서버에 저장합니다. 다른 PC에서 확인하려면 새로고침하세요. 실제 개인정보나 비밀번호는 입력하지 마세요.

## 실행

이 저장소 폴더에서 `npm run dev`를 실행합니다. Node.js 22 이상이 필요하고 패키지 설치는 필요하지 않습니다. 기본 주소는 http://127.0.0.1:4173 입니다. 기존 작업 PC에서는 상위 폴더의 `로컬 포털 시작.cmd`도 사용할 수 있습니다.

- [로그인](http://127.0.0.1:4173/sub/portal/app/index.php)
- [관리자](http://127.0.0.1:4173/sub/portal/admin/index.php)
- [고객](http://localhost:4173/sub/portal/app/dashboard.php)
- [로컬 메일함](http://127.0.0.1:4173/local-mail.html)

GitHub에서 처음 내려받아 실행하면 테스트 관리자 `admin`과 테스트 고객 `bomoon1234@gmail.com`의 초기 비밀번호는 모두 `MypunditLocal!2026`입니다. 이는 시제품용 공개된 테스트 기본값이며 운영용 비밀번호가 아닙니다. 기존 작업 PC의 계정 비밀번호, 비밀번호 해시, 로그인 세션은 저장소에 포함하지 않습니다. 이미 존재하는 로컬 데이터의 비밀번호는 그대로 유지됩니다.

관리자·고객을 동시에 비교하려면 관리자는 127.0.0.1:4173, 고객은 localhost:4173을 사용합니다. 같은 호스트의 탭은 로그인 세션을 공유하고 두 호스트의 업무 데이터는 같습니다. 세션은 최대 12시간이며 서버 재시작 후에도 유효한 세션과 저장 자료가 유지됩니다.
## 연결된 업무

- 고객·직원 계정 생성/수정/사용중지, 고객 담당자 배정, 케이스 생성/수정, 설정·서비스·서류 목록 관리.
- 견적 버전 저장/발송, 동의·보완 요청, 증빙 요청, 계약금 확인과 다음 단계 개방.
- 가족·연도·항목별 워크시트 저장/가져오기, XLSX 가져오기·내보내기, 제출/회수/반려/재제출/승인.
- 파일 업로드·교체 버전·미리보기·다운로드·삭제, 구비자료 확인, 고객/담당자 검토. 자료와 워크시트가 모두 승인돼야 신고서 작성으로 이동합니다.
- 신고서 공개와 고객 확인, PDF 위 직접 서명과 새 PDF 저장, 모든 서명 대상 완료 후 잔금 단계 이동.
- 잔금 조정 견적과 입금 확인, 최종 신고서·제출 증빙 공개, FBAR 승인 내역, 완료 후 고객 서류함과 읽기 전용 상태.
- 고객/담당자 대화, 내부 메모, 이력, 비밀번호 변경/재설정과 로컬 메일함.

## 저장 위치와 수정 파일

GitHub에는 실행 코드·화면 자산과 사용자가 가상 정보라고 확인한 테스트 초기 자료를 포함합니다. `.local-data*`, 현재 업로드 파일, 로그, 대부분의 QA 기록과 캡처는 제외합니다. 다른 개발자가 내려받으면 자신의 PC에 별도 데이터가 생성되며 현재 공유 사이트의 작업 데이터와 연결되지 않습니다. 공유 방법과 포함 범위는 [코드 공유 안내](docs/code-sharing.md)를 참고하세요.

업무 상태는 `.local-data/state.json`, 실제 업로드 파일은 `.local-data/files/`에 저장합니다. 이 폴더를 지우면 로컬 변경이 사라집니다. 서버를 종료한 상태에서 폴더 전체를 복사해 보관할 수 있습니다. `.local-data-qa`는 별도 검증 데이터입니다.

- `src/main.js`, `src/routes.js`: 화면 선택과 초기화.
- `src/client-runtime.js`: 고객 화면과 버튼 처리.
- `src/app-runtime.js`, `src/office-runtime.js`: 관리자 화면과 버튼 처리.
- `src/local-api.js`, `server/workflow.mjs`, `server/http.mjs`: 로컬 인증·공유 데이터·상태 전환·파일 API.
- `server/excel.mjs`: XLSX 처리.
- `public/pages/`, `public/sub/portal/css/`: 원본 화면 양식과 스타일.
- `public/workflow-seed.json`: 기존 계정·27개 케이스의 초기 자료와 파일 메타데이터.
- `reference/`와 예전 저장 모듈: 참조 자료이며 현재 화면에서 예전 범용 버튼 처리는 실행하지 않습니다.

## 검증과 전달

`npm test`, `npm run check`, `node scripts/audit-routes.mjs`, `npm run build`로 확인합니다. 빌드된 화면은 `dist/client`, 로컬 API는 `server`에 있으므로 전달할 때 프로젝트 전체가 필요합니다. 기본 빌드는 Node.js 서버가 필요합니다. GitHub Pages용 별도 빌드는 브라우저 안에서 업무 기능을 실행합니다. `npm run preview`는 빌드된 화면과 같은 로컬 API를 함께 실행합니다. 로컬 서버용 빌드와 Pages용 검토본은 별도로 관리합니다.

[검증 보고서](design-qa.md)와 [개발사 전달 안내](개발사-전달-안내.md)를 참고하세요.

실제 이메일은 보내지 않고 로컬 메일함에 기록합니다. 실제 은행 이체, 세무기관 제출, 외부 전자서명 인증은 수행하지 않습니다. 원본 고객의 비공개 첨부 원문은 포함하지 않았으며 파일 목록만 보존했습니다. 새로 올리는 로컬 파일은 실제 파일로 저장·다운로드됩니다. 공통 증빙 가이드 ZIP과 원본 XLSX 양식은 포함했습니다. 주소 검색과 외부 지식창고는 원본 외부 서비스를 엽니다.

사용자가 테스트 데이터 복사·저장을 승인하여 27개 케이스의 저장된 워크시트 200개와 과거 제출 본문 10건을 모두 반영했습니다. 원본 본문 및 실제 실행 데이터 전수 대조가 통과했고, 자동 테스트는 38/38 통과했습니다. 추가로 실제 390px 화면 28쌍과 관리자·고객의 버튼 이후 저장·재열기·취소·로그아웃·이동 흐름을 대조해 발견한 차이를 수정했습니다. 검증 범위와 남은 검증 한계는 [검증 보고서](design-qa.md)를 확인하세요.

페이지 이동 성능도 개선했습니다. 일반 조회의 전체 데이터 저장을 없애고 정적 파일 캐시를 적용해, 대표5화면의 반복 이동 평균이1.704초에서0.674초로 줄었습니다. 측정 조건은 검증 보고서를 참고하세요.


Subsequent navigation improvement (2026-12-11): internal menu and worksheet links now reuse the loaded document and fetch fresh API data. Measured customer menus 203–352 ms, worksheets 218–368 ms, administrator menus 106–169 ms. Initial entry/explicit refresh still boot the document. Refresh once after application/template code changes. See qa/navigation-verification.json for measurement boundaries and verified safeguards.
