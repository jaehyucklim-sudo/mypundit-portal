# Prototype Instructions

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

## Local quote email design (2026-12-14)

- From this point, edit and test locally only; do not modify the original hosted portal.
- The user-provided quote email reference is the layout target: Pundit branding and assigned staff, personalized consultation text in a pale blue panel, automatic quote totals/deposit/VAT and selected services, portal CTA, and closing text.
- Keep customer-specific drafts separate from the reusable default template. Persist an immutable rendered message for each local delivery. Actual external email delivery remains excluded.
- Email templates must use the same Pretendard Regular (400) and Bold (700) assets as the Mypundit website. Keep email previews sandboxed; provide font loading without enabling scripts or same-origin access.
- Manage reusable named email templates under Settings → 이메일 템플릿. Only administrators manage the library; the customer-specific composer selects/applies templates and edits that case's wording. Preserve saved drafts and immutable sent emails when a template changes or is disabled.
- Provide a separate general notification template without quote totals or service tables. Keep Pundit branding/Pretendard; allow an editable heading, body, optional highlighted text, closing, and optional button text/link. Sender address configuration is explicitly deferred. Do not automatically trigger the five proposed notification types as part of this template-only change.
- Body/consultation/section/closing fields in template settings and customer composers support rich editing: photos, tables, bold/italic/underline, text color/size/highlight, lists, alignment, links and undo/redo. Keep formatting through save/reopen/preview/local delivery, sanitize on the server, and preserve legacy plain text and immutable mail.
- Add separate reference-based presets for 자료 제출 완료 안내 and 임시 비밀번호 발급 안내. Keep customer/staff/login values variable. A reusable password template stores only the placeholder; the customer composer accepts an already-issued value and never changes account credentials. Sender selection, password issuance and automatic notification triggers remain outside this change.
- In notification composers, let staff search the recipient list by customer/case name. Filtering must preserve the selected recipient and unsaved draft; changing recipients still uses the existing discard confirmation.
- Keep separate reference-based presets for 신고서 초안 완료 안내 (three editable numbered steps) and 세금 신고 최종 완료 안내 (separate optional additional-notice panel). Step bodies and additional notices use the shared rich editor. Keep customer-specific bank, payment amount and schedule wording editable instead of hardcoding the reference example. Adding presets must preserve all existing template edits and customer drafts.
- REVIEW notification steps can be added/deleted in both template settings and customer composers (up to 20). Preserve legacy three-step content, surviving rich formatting, customer drafts and immutable sent mail; renumber after removal and confirm before removing nonempty content.
