import {openFile} from './api.js';
try {
  await openFile(location.href);
  document.body.textContent = '문서 다운로드가 시작되었습니다.';
} catch (error) {
  document.body.textContent = error.message;
}
