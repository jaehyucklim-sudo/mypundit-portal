# My Pundit 공개 검토본

- [GitHub Pages 로그인](https://jaehyucklim-sudo.github.io/mypundit-portal/)
- [관리자 이메일 템플릿](https://jaehyucklim-sudo.github.io/mypundit-portal/sub/portal/admin/index.html?view=settings&tab=email)

공개된 가상 테스트 자료만 사용하는 정적 시제품입니다. 로그인 화면에 표시된 테스트 계정으로 접속하세요. 검토용 로그인은 권한별 화면을 체험하는 기능입니다. 누구나 공개 파일을 읽을 수 있으니 실제 고객 자료나 비밀번호를 입력하지 마세요.

## 동작 방식

같은 브라우저 프로필의 관리자와 고객 화면은 IndexedDB의 검토 데이터를 공유합니다. 다른 브라우저나 다른 PC, 기존 로컬 서버와 동기화하지 않습니다. 사이트 저장소 삭제나 시크릿 창 종료 시 변경 내역이 사라질 수 있습니다. 사용자별 작업을 초기화하려면 이 검토본의 IndexedDB 데이터베이스 `mypundit-portal:public-review:v1`과 저장된 검토 세션 `mypundit-portal:review-session`만 삭제합니다. 같은 GitHub 계정의 다른 Pages 사이트도 같은 출처를 쓰므로 출처 전체 데이터 삭제에 주의하세요.

테스트 메일은 [브라우저 내 메일함](https://jaehyucklim-sudo.github.io/mypundit-portal/local-mail.html)에만 기록됩니다. 실제 메일 전송, 결제, 신고서 제출은 수행하지 않습니다. 브라우저 저장소 용량은 환경에 따라 달라집니다.

## 빌드 및 배포

Node.js 22 이상에서 `node scripts/build-review.mjs`를 실행하고 `node --test review/verify.mjs`로 확인합니다. 결과물은 `dist/github-pages/mypundit-portal/`입니다. 검토 주소는 `/mypundit-portal/` 아래에서 동작합니다. 서버 코드의 파일 저장과 암호 처리는 브라우저 전용 모듈로 교체됩니다. Git에 공개된 테스트 초기 자료와 `review/templates.json`의 검토용 공통 문구를 사용하며 개인 작업 폴더를 읽지 않습니다.

새 버전이 필요할 때 GitHub Actions의 **Publish portal review**를 main에서 수동 실행합니다. 로컬 포털을 수정하거나 코드를 push하는 것만으로는 공개판이 바뀌지 않습니다. 이미 검토한 브라우저의 편집 내용은 새 빌드를 배포해도 유지합니다.
