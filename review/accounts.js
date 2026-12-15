// The review app shares test data, never a production login or directory.
import {matches,accountVersion} from '../server/workflow-platform.mjs';
import {demoVerifier,extraAliasVerifier} from './demo-verifiers.js';

const normalize = value => String(value ?? '').trim().toLowerCase();
const extraId = 'review-extra@example.invalid';
const isExtra = value => matches(normalize(value),extraAliasVerifier);

// A different verifier can be supplied by the isolated build test.
export function reviewAccounts(initialHash = demoVerifier) {
  return {
    initialHash,
    async initialize(state, nextId, createCase) {
      if (state.reviewAccountVersion === accountVersion) return;
      // Upgrade old browser profiles without replacing edited cases, files or templates.
      for (const user of state.users) {
        user.password_hash = initialHash;
        user.must_change = 0;
      }
      state.sessions = {};
      state.resets = [];
      const admin = state.users.find(u=>u.role==='ADMIN' && Number(u.active));
      let extra = state.users.find(u=>u.login===extraId);
      for (const user of state.users.filter(u=>u.role==='CUSTOMER' && u.id>200000)) {
        if (await isExtra(user.login)) { extra=user; break; }
      }
      // Only a new, empty demonstration case is created. No local contact or tax data is bundled.
      if (!extra && admin) {
        const id = nextId();
        extra = {id,role:'CUSTOMER',active:1,name:'추가 검토 고객',email:extraId,login:extraId,
          staff_id:2,customer_code:'I-2026'+String(id).padStart(6,'0'),phone:'',office_memo:'',
          memo_revision:0,must_change:0,password_hash:initialHash,reviewAlias:true};
        state.users.push(extra);
        createCase(admin,{customer_id:id,business_year:2026,kind:'REGULAR',name:'2026 정기신고'});
      }
      state.reviewAccountVersion=accountVersion;
    },
    async find(users, value) {
      const key = normalize(value);
      if (!key) return;
      const login = users.find(u=>normalize(u.login)===key);
      if (login) return login;
      const byEmail = users.filter(u=>u.role==='CUSTOMER' && normalize(u.email)===key);
      if (byEmail.length===1) return byEmail[0];
      if (key.includes('@') && await isExtra(key)) return users.find(u=>u.reviewAlias);
    }
  };
}

export function setUpAccountForm(form,customer,displayPassword = '') {
  const password = form.elements.namedItem('password');
  if (!password) return;
  const field = password.closest('.ws-field');
  const label = field?.querySelector('label') || password.labels?.[0];
  if (label) {
    if (label.contains(password)) {
      const caption = label.querySelector('span');
      if (caption) caption.textContent = '로그인 비밀번호';
    } else label.textContent = '로그인 비밀번호';
  }
  password.type = 'text';
  password.value = displayPassword || '공통 비밀번호 자동 적용';
  password.readOnly = true;
  password.required = false;
  password.removeAttribute('name');
  password.removeAttribute('minlength');
  password.autocomplete = 'off';
  if (customer) {
    field.querySelector('.account-field-help').textContent = '첫 로그인 때 비밀번호를 변경할 필요가 없습니다.';
    const heading = document.querySelector('.account-page-head p');
    if (heading) heading.textContent = '등록한 이메일과 공통 테스트 비밀번호로 다른 PC에서도 로그인할 수 있습니다.';
  }
}
