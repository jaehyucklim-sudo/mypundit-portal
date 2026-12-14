# 견적 이메일 작성 화면 QA

2026-12-14. Final result: passed. 로컬 구현 및 확인한 브라우저 화면·상호작용에 대한 판정이다.

기준은 사용자가 제공한 견적 이메일 캡처이며 [reference-email.png](qa/quote-email/reference-email.png)에 보관했다. 분류는 기존 폼·대화상자의 Variant다. Pundit 가이드의 색상·입력·모달 관련 규칙을 참고했으며, 이메일 구성은 사용자 캡처가 우선한다. Punditapp 전체 디자인 가이드를 완독했다고 주장하지 않는다.

## 결과와 증거

- [변경 전 견적 화면](qa/quote-email/before-quote.jpg): 기존 버튼에서 바로 전송.
- [작성·미리보기 결과](qa/quote-email/composer-desktop.jpg): 작성과 미리보기를 나란히 배치. 데스크톱 CSS 1440×900에서 검증.
- [모바일 작성](qa/quote-email/composer-mobile-edit.jpg), [모바일 미리보기](qa/quote-email/composer-mobile-preview.jpg): CSS 390×844, 작성/미리보기 전환과 고정 하단 행동.
- [발송된 견적 표](qa/quote-email/sent-email-services.jpg): 선택 서비스·총액·VAT·계약금 확인.
- 원본 캡처와 브라우저 결과는 다른 크기의 참고/구현 이미지다. 픽셀 100% 동일 복제나 같은 배율의 이미지 측정으로 판정하지 않았다.

글꼴은 편집기에 기존 Pretendard, 이메일에는 Arial/Malgun Gothic 대체 글꼴을 적용했다. 이메일 수신 환경의 웹폰트 의존을 피했다. 로고는 기존 자산을 사용했다. 진한 파랑 제목·CTA, 옅은 파랑 상담 상자, 금액 강조, 서비스 표, 안내 문구의 계층을 캡처에 맞췄다. 제목·긴 문구의 줄바꿈과 양쪽 패널 스크롤을 확인했다.

## 발견 및 수정 이력

- 로컬 호스트 차이로 미리보기 로고가 CSP에 막힘 → 미리보기 자산 주소를 현재 로컬 출처로 처리. 수신 미리보기의 로고 naturalWidth 200 확인.
- textarea의 초기 본문이 접근성 이름에 섞임 → 각 필드에 명시적 접근성 이름 적용. 라벨로 입력하는 실제 UI 검사 통과.
- 서비스 미선택 상태 → 전송 버튼 비활성화와 선택 안내 추가. 본 실행본에서 비활성 상태 확인.

## 동작 확인

고객별 초안 저장·재열기, 공통 템플릿 저장과 고객명/담당자명/케이스명 치환, 미저장 닫기 취소, 빈 제목 전송 차단, 견적·메일 전송 후 동일 내용의 로컬 수신 기록을 확인했다. 자동 검사는 버전 충돌, 권한, 재시작 보존, 서버 계산 금액, 수정·재발송, HTML 이스케이프, 중복 요청 방지와 발송 이력 불변성을 포함한다.

전체 검사 41/41 통과, 추가 이메일 전용 검사 3/3 통과, 빌드 통과. 새 UI·메일함 console error 0. 모바일 대화상자와 이메일 body의 scrollWidth/clientWidth가 각각 357/357, 342/342로 가로 넘침이 없었다. [검증 기록](qa/quote-email/ui-verification.json).

실제 외부 발송 및 실제 이메일 클라이언트 호환성 검사는 수행하지 않았다. 원본 홈페이지 변경·외부 배포 없음. 기존 포털 복제 감사는 [이전 보고서](qa/design-qa.before-quote-email.md)에 보존했다.

[사용 방법과 개발사 연결 설명](docs/quote-email-template.md)
## 2026-12-14 — Settings email template library

Moved reusable template management into Settings → 이메일 템플릿 using the existing tabs and panel structure. Added named templates, copy, default selection, disable/restore, sample preview and administrator-only writes. Customer composers now select/apply templates; existing drafts and sent emails remain independent. Fixed the new email tab route to reuse the Settings shell rather than the dashboard shell.

Verified desktop and 390px mobile UI and the full local compose/save/reopen/send flow in an isolated data directory. Keyboard tab navigation, unsaved edit cancel, invalid variable errors, default-template disabled action and narrow preview overflow were checked. All 44 automated tests, syntax checks and final build passed. See qa/email-template-settings/verification.md and before/after screenshots for evidence. Actual external email delivery remains outside this local feature.

## 2026-12-14 — General notification template

Added a GENERAL template alongside QUOTE using the same Pundit logo, Pretendard, blue actions, Settings forms and email preview shell. Editable heading/body/optional highlight/closing/optional button replace quote-only content. Optional sections disappear when empty. The new manual composer selects a customer/case, preserves per-template drafts and records an immutable local notification without advancing the case or changing its quote.

Verified the existing UI before changes and desktop/390px editor, preview and compose flow afterward. Customer-change cancellation preserves recipient and text. Invalid links retain input; missing required fields switch the mobile preview back to editing. Full suite 47/47 passed. Isolated QA data only. Sender settings and workflow-triggered notifications remain deferred. Evidence: qa/general-email/verification.md.
# 2026-12-14 — Rich email editing and reference notification presets

Settings and both customer composers now share a self-hosted rich editor. Photo/table insertion, formatting, expanded editing, save/reopen, customer substitution and immutable local delivery were exercised. Added separate 자료 제출 완료 안내 / 임시 비밀번호 발급 안내 presets from the user's screenshots; existing template/customer/mail data retained.

Desktop 1280px and mobile 390×844 checks covered editor/modal, rich table/photo preview and both new layouts; measured page overflow was zero. Full suite 51/51, email suites 13/13, final persistence/security regression 4/4, syntax and build passed. Details and before/after screenshots: [verification](qa/rich-email-editor/verification.md). Usage and external-mail limitations: [rich editor guide](docs/rich-email-editor.md).

## 2026-12-14 — Customer/case search in notification composer

Reused the existing Pretendard form controls, focus ring and help/status styles. A search field above the recipient select filters customer and case names immediately, ignores case and extra spaces, and supports multiple words. The current recipient remains in a separate option group if outside the results. Search text stays outside the email form and cannot change or dirty its draft.

Verified desktop and 390×844 mobile: partial names, case-name/multiple-word search, no results, clear, keyboard Tab to selection, selected customer preview, and canceling a recipient change with unsaved text. Search/no-results preserved the recipient and draft; mobile dialog/edit scroll widths matched client widths (357/342px), with no horizontal overflow. Syntax and production build passed. Evidence and checked limits: [verification](qa/customer-search/verification.md).
## 2026-12-14 — Filing notification presets

Added 신고서 초안 완료 안내 with three editable numbered steps and 세금 신고 최종 완료 안내 with an optional additional-notice panel, following the supplied references. Both reuse Pretendard, rich editing, customer variables, drafts and immutable local delivery. Existing templates are preserved; new presets seed only once. Customer-specific bank/amount/schedule text is edited per customer.

Verified desktop/390px layouts, step rich editing and save/reopen, notice hide/show, customer draft save/reopen/local delivery, and mobile preview. Full 54/54 tests, syntax and build passed. [Visual and interaction evidence](qa/filing-email/verification.md).

## 2026-12-14 — Dynamic notification steps

Extended REVIEW steps from a fixed three to an editable list (0–20), reusing fields, secondary buttons and confirmation dialogs. Template settings and customer composers both support add/remove, automatic numbering and rich content preservation. Existing three-step data stays compatible without rewriting saved templates or mail.

Verified desktop and 390×844: add a fourth rich step, save/reopen, cancel/confirm middle deletion, all-delete/add recovery, customer draft reopen and local send. Mobile editor/preview widths 342/342. Full 57/57 tests, syntax and build passed. [Before/after and checks](qa/email-steps/verification.md).
