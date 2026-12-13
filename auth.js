/* Google OAuth token flow + Apps Script Execution API. No token or records are persisted. */
const WeddingAuth = (() => {
  const cfg = window.WEDDING_CONFIG || {};
  const byId = id => document.getElementById(id);
  let accessToken = '', expiresAt = 0, generation = 0, expiryTimer, popupTimer, connecting = false;
  const scopes = String(cfg.scopes || '').trim().split(/\s+/).filter(Boolean);
  const validConfig = () => !String(cfg.clientId || '').includes('YOUR_') && /\.apps\.googleusercontent\.com$/.test(cfg.clientId || '') && /^[A-Za-z0-9_-]+$/.test(cfg.apiDeploymentId || '') && !String(cfg.apiDeploymentId || '').includes('YOUR_') && scopes.length > 0;
  function status(message) { byId('loginStatus').textContent = message; }
  function setConnecting(value) {
    connecting = value; byId('loginBtn').disabled = value || !validConfig();
    byId('loginBtn').textContent = value ? 'Google 연결 중…' : 'Google 계정으로 연결';
  }
  function lock(message = '연결이 해제되었습니다. 다시 연결할 수 있습니다.') {
    ++generation; accessToken = ''; expiresAt = 0;
    clearTimeout(expiryTimer); clearTimeout(popupTimer); setConnecting(false);
    // Invalidate pending responses and erase private DOM and JS state.
    data = []; people.splice(0, people.length, '공동', '신랑', '신부');
    page = 'dashboard'; query = ''; filter = ''; sideFilter = ''; month = new Date();
    busy = false; loading = false; editing = null; disposeChart(); chartData = [];
    byId('appShell').hidden = true; byId('skipLink').hidden = true;
    byId('modal').classList.remove('open'); byId('dialog').replaceChildren();
    for (const id of ['content','nav','title','notice','sync','toast']) byId(id).replaceChildren();
    byId('toast').classList.remove('on'); clearTimeout(toastTimer);
    byId('loginGate').hidden = false; document.title = 'Our Wedding | 결혼 준비';
    status(message);
  }
  function ready() {
    if (!accessToken) return false;
    if (Date.now() >= expiresAt) { lock('Google 연결 시간이 만료되었습니다. 다시 연결하세요. 저장하지 않은 편집 내용은 유지되지 않습니다.'); return false; }
    return true;
  }
  function init() {
    setConnecting(false);
    status(validConfig() ? 'Google Sheets 공동 저장 · 로그인 후 기록이 표시됩니다.' : '초기 설정 필요: config.js에 OAuth 웹 클라이언트 ID와 API 실행 파일 배포 ID를 입력하세요.');
  }
  function showApp() {
    if (!ready()) return;
    setConnecting(false); byId('loginGate').hidden = true;
    byId('appShell').hidden = false; byId('skipLink').hidden = false;
  }
  function login() {
    if (connecting || !validConfig()) return;
    if (!navigator.onLine) { status('인터넷 연결 후 다시 시도하세요.'); return; }
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) { status('Google 로그인 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하고 페이지를 새로고침하세요.'); return; }
    const attempt = ++generation;
    setConnecting(true); status('공유된 Google 계정을 선택하고 스프레드시트 권한을 승인하세요.');
    const fail = message => { if (attempt === generation) lock(message); };
    try {
      const client = oauth.initTokenClient({
        client_id: cfg.clientId,
        scope: scopes.join(' '),
        include_granted_scopes: false,
        callback: async response => {
          if (attempt !== generation) return;
          clearTimeout(popupTimer);
          if (response.error || !response.access_token) { fail('Google 연결이 완료되지 않았습니다: ' + (response.error || '토큰 없음')); return; }
          if (!oauth.hasGrantedAllScopes(response, ...scopes)) { fail('필수 Google 권한이 승인되지 않았습니다. 다시 연결해 주세요.'); return; }
          const seconds = Number(response.expires_in);
          if (!Number.isFinite(seconds) || seconds <= 0) { fail('Google 연결 유효 시간을 확인할 수 없습니다.'); return; }
          accessToken = response.access_token; expiresAt = Date.now() + Math.max(1, seconds - 30) * 1000;
          expiryTimer = setTimeout(() => { if (attempt === generation) lock('Google 연결 시간이 만료되었습니다. 다시 연결하세요. 저장하지 않은 편집 내용은 유지되지 않습니다.'); }, Math.max(1, expiresAt-Date.now()));
          status('공동 기록을 불러오는 중입니다.');
          await refresh(true);
        },
        error_callback: e => fail('Google 로그인 창이 닫혔거나 열리지 않았습니다. 다시 연결해 주세요. (' + (e.type || 'popup') + ')')
      });
      // Must be called directly from the user's click, not after an await.
      client.requestAccessToken({prompt:'select_account'});
      popupTimer = setTimeout(() => fail('로그인 시간이 초과되었습니다. 다시 연결하세요.'), 120000);
    } catch (e) { fail('Google 연결 실패: ' + (e.message || e)); }
  }
  async function rpc(name, parameters) {
    if (!ready()) throw Error('Google 계정을 다시 연결하세요.');
    if (!['pwaGetRecords','mutateRecord'].includes(name)) throw Error('지원하지 않는 서버 함수입니다.');
    const epoch = generation;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    let response, payload;
    try {
      response = await fetch('https://script.googleapis.com/v1/scripts/' + encodeURIComponent(cfg.apiDeploymentId) + ':run', {
        method:'POST', headers:{Authorization:'Bearer '+accessToken, 'Content-Type':'application/json'},
        body:JSON.stringify({function:name,parameters,devMode:false}),
        cache:'no-store', credentials:'omit', signal:controller.signal
      });
      try { payload = await response.json(); } catch (_) { throw Error('Google API 응답을 읽지 못했습니다.'); }
    } catch (e) {
      throw Error(e.name==='AbortError' ? '응답 시간이 초과되었습니다. 저장 요청은 새로고침하여 실제 반영 여부를 확인하세요.' : 'Google API에 연결하지 못했습니다. 인터넷 및 API 설정을 확인하세요.');
    } finally { clearTimeout(timer); }
    if (epoch !== generation || !ready()) throw Error('연결이 종료되었습니다.');
    if (response.status === 401) { lock('Google 인증이 만료되었거나 취소되었습니다. 다시 연결하세요.'); throw Error('인증 만료'); }
    if (response.status === 403) { lock('접근이 거부되었습니다 (403). Google Cloud 프로젝트 일치 여부, API 실행 배포, OAuth 테스트 사용자 및 시트 권한을 확인하세요.'); throw Error('접근 거부'); }
    if (!response.ok || payload?.error) {
      const message = payload?.error?.details?.[0]?.errorMessage || payload?.error?.message || 'HTTP '+response.status;
      if (/permission to access|access denied|not have permission|권한이 없/i.test(message)) { lock('스프레드시트 접근 권한을 확인하세요.'); throw Error('접근 거부'); }
      if (response.status === 404) throw Error('API 실행 파일 배포 ID를 확인하세요. 웹 앱 /exec URL이나 스크립트 ID가 아닙니다.');
      throw Error(message);
    }
    if (payload?.done !== true || !payload.response || !Object.prototype.hasOwnProperty.call(payload.response,'result')) throw Error('Google API 실행 결과를 확인할 수 없습니다. 새로고침 후 확인하세요.');
    return payload.response.result;
  }
  function logout() {
    if ((editing || busy) && !confirm('저장되지 않은 내용은 사라질 수 있습니다. 연결을 해제할까요? 진행 중인 저장은 이후 반영될 수 있습니다.')) return;
    lock(); // Does not revoke the Google OAuth grant; no access token remains in the app.
  }
  return {init, login, logout, ready, showApp, lock, rpc, epoch:()=>generation};
})();
