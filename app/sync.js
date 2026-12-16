// 주피터 웹판 로그인 · PC 저장 (2026-12-16 지시: "등록 로그인 기능, 입력한 정보는 우리 컴에도 저장되서 캐시 지워도 남아있게")
// - 계정은 관리자가 만들어 준다 (가입 버튼 없음)
// - 로그인하면 이 휴대폰 저장소(명단·기록·문구)를 통째로 PC 서버에 올리고, 고칠 때마다 2초 뒤 다시 올린다
// - 캐시를 지웠거나 새 휴대폰이면 로그인할 때 PC에 있는 자료를 내려받는다
// - 인터넷이 없으면 휴대폰에 그대로 쓰고, 연결되면 올린다. 다른 기기에서 먼저 바뀌었으면 어느 쪽을 남길지 묻는다
// index.html·web.js 보다 먼저 불린다 (머리말 첫 스크립트)
(function(){
  const API = 'https://sera.tail7207b5.ts.net:8443/jupiter/api';
  const LS = window.localStorage;
  const setRaw = Storage.prototype.setItem, delRaw = Storage.prototype.removeItem, clearRaw = Storage.prototype.clear;
  const K = {tok:'__syncTok', rev:'__syncRev', dirty:'__syncDirty', who:'__syncWho', at:'__syncAt', admin:'__syncAdmin'};
  const skip = k => k.startsWith('__sync') || k === 'nav';
  const get = k => LS.getItem(k);
  const put = (k, v) => setRaw.call(LS, k, v);
  const del = k => delRaw.call(LS, k);
  let timer = null, busy = false, lastPull = 0, seq = 0;

  // ---------- 저장할 때마다 올리기 예약 ----------
  function changed(k){ if(skip(String(k)) || !get(K.tok)) return; seq++; put(K.dirty, '1'); badge(); clearTimeout(timer); timer = setTimeout(push, 2000); }
  Storage.prototype.setItem = function(k, v){ setRaw.call(this, k, v); if(this === LS) changed(k); };
  Storage.prototype.removeItem = function(k){ delRaw.call(this, k); if(this === LS) changed(k); };

  function snapshot(){ const o = {}; for(let i = 0; i < LS.length; i++){ const k = LS.key(i); if(!skip(k)) o[k] = LS.getItem(k); } return o; }
  function apply(data){   // PC 자료로 바꾸기 (로그인 정보는 남김)
    const keep = {}; Object.values(K).forEach(k => { if(get(k) !== null) keep[k] = get(k); });
    clearRaw.call(LS);
    Object.entries(keep).forEach(([k, v]) => put(k, v));
    Object.entries(data || {}).forEach(([k, v]) => { if(!skip(k)) put(k, String(v)); });
  }
  async function call(method, path, bodyObj){
    const r = await fetch(API + path, {method, headers: Object.assign({'Content-Type':'application/json'}, get(K.tok) ? {Authorization:'Bearer ' + get(K.tok)} : {}), body: bodyObj ? JSON.stringify(bodyObj) : undefined, cache:'no-store'});
    let j = {}; try{ j = await r.json(); }catch(e){}
    return {status: r.status, j};
  }
  function expired(){ del(K.tok); badge(); loginBox('로그인 시간이 지났습니다. 다시 로그인해 주세요.'); }

  async function push(force){
    if(busy || !get(K.tok) || get(K.dirty) !== '1'){ return; }
    busy = true; badge('올리는 중'); const s0 = seq;
    try{
      const {status, j} = await call('PUT', '/data', {baseRev: +(get(K.rev) || 0), data: snapshot(), force: !!force});
      if(status === 200){ put(K.rev, String(j.rev)); put(K.at, j.at); if(seq === s0) del(K.dirty); else { clearTimeout(timer); timer = setTimeout(push, 2000); } }
      else if(status === 409){ busy = false; return conflict(); }
      else if(status === 401){ busy = false; return expired(); }
    }catch(e){ /* 인터넷 없음: 나중에 */ }
    busy = false; badge();
  }
  async function pull(reloadIfNew){
    if(!get(K.tok) || busy) return;
    lastPull = Date.now();
    try{
      const {status, j} = await call('GET', '/data');
      if(status === 401) return expired();
      if(status !== 200) return;
      if(j.data && j.rev > +(get(K.rev) || 0)){
        if(get(K.dirty) === '1') return conflict(j);
        apply(j.data); put(K.rev, String(j.rev)); put(K.at, j.at);
        if(reloadIfNew) location.reload();
      } else if(get(K.dirty) === '1') push();
    }catch(e){}
    badge();
  }
  async function conflict(server){
    server = server || (await call('GET', '/data')).j;
    const mine = confirm('다른 기기에서 먼저 바뀐 내용이 PC에 있습니다.\n\n[확인] 이 휴대폰 내용으로 PC를 덮기\n[취소] PC 내용을 이 휴대폰으로 받기\n\n(어느 쪽이든 PC에 이전판이 남습니다)');
    if(mine){ put(K.dirty, '1'); return push(true); }
    apply(server.data); put(K.rev, String(server.rev)); del(K.dirty); location.reload();
  }

  // ---------- 화면: 로그인 창 · 상태 표시 ----------
  const css = `#syncBox{position:fixed;inset:0;z-index:99999;background:#0b1026;display:flex;align-items:center;justify-content:center;font-family:-apple-system,'Malgun Gothic',sans-serif}
#syncBox form{width:min(86vw,340px);background:#fff;border-radius:18px;padding:26px 22px;box-shadow:0 10px 40px rgba(0,0,0,.4)}
#syncBox h2{margin:0 0 4px;font-size:22px;color:#0b1026}#syncBox p{margin:0 0 16px;font-size:13px;color:#667;line-height:1.5}
#syncBox input{width:100%;box-sizing:border-box;font-size:17px;padding:12px;margin:0 0 10px;border:1px solid #ccd;border-radius:10px}
#syncBox button{width:100%;font-size:17px;padding:13px;border:0;border-radius:10px;background:#c9a227;color:#111;font-weight:700}
#syncBox .alt{background:#eef0f6;color:#0b1026;margin-top:8px;font-weight:600}#syncBox .err{color:#c0392b;min-height:18px;font-size:13px;margin:4px 0 8px}
#syncBadge{position:fixed;left:8px;bottom:8px;z-index:9999;font-size:11px;padding:4px 8px;border-radius:12px;background:rgba(11,16,38,.75);color:#fff;font-family:sans-serif}`;
  function addCss(){ if(document.getElementById('syncCss')) return; const s = document.createElement('style'); s.id = 'syncCss'; s.textContent = css; document.head.appendChild(s); }
  function whenBody(f){ if(document.body) f(); else document.addEventListener('DOMContentLoaded', f); }
  function loginBox(msg){
    whenBody(() => {
      addCss(); if(document.getElementById('syncBox')) return;
      const d = document.createElement('div'); d.id = 'syncBox';
      d.innerHTML = `<form autocomplete="on"><h2>주피터 로그인</h2>${msg ? `<p>${msg}</p>` : '<div style="height:12px"></div>'}
        <input name="id" placeholder="아이디" autocapitalize="off" autocomplete="username" required>
        <input name="pw" type="password" placeholder="비밀번호" autocomplete="current-password" required>
        <div class="err"></div><button>로그인</button><button type="button" class="alt">사용자 등록</button></form>`;
      d.querySelector('.alt').onclick = () => { d.remove(); regBox(); };
      document.body.appendChild(d);
      d.querySelector('form').onsubmit = async e => {
        e.preventDefault(); const f = e.target, err = d.querySelector('.err'); err.textContent = '확인 중…';
        try{
          const {status, j} = await call('POST', '/login', {id: f.id.value.trim(), pw: f.pw.value});
          if(status !== 200){ err.textContent = j.error || '로그인하지 못했습니다'; return; }
          // 2.6.4 (2026-12-16 지시: "test에 왜 고객정보가 있어, 정보 섞이는 거 아냐?"): 다른 계정·로그인 전 자료는 절대 묻지 않고 올리지 않는다
          const before = get(K.who), hasLocal = Object.keys(snapshot()).length > 0;
          if(hasLocal && before && before !== j.id) apply({});   // 다른 사람이 쓰던 자료 → 지우고 시작
          put(K.tok, j.token); put(K.who, j.id); if(j.admin) put(K.admin, '1'); else del(K.admin);
          const s = await call('GET', '/data');
          if(s.j && s.j.data){
            if(hasLocal && !before && !confirm('이 휴대폰에 로그인 전부터 있던 자료는 지우고, PC에 저장된 ' + j.name + '님 자료를 불러옵니다.')){ del(K.tok); del(K.who); err.textContent = ''; return; }
            apply(s.j.data); put(K.rev, String(s.j.rev)); del(K.dirty);
          } else {
            let up = before === j.id && Object.keys(snapshot()).length > 0;   // 같은 사람이 쓰던 자료만 그대로 올림
            if(!before && hasLocal) up = confirm('이 휴대폰에 로그인 전부터 있던 자료가 있습니다.\n본인 자료라면 ' + j.name + '님 계정으로 옮길까요?\n\n[확인] 내 계정으로 옮기기\n[취소] 지우고 빈 계정으로 시작');
            if(!up) apply({});
            put(K.rev, '0');
            if(up){ put(K.dirty, '1'); await push(); }
          }
          location.reload();
        }catch(x){ err.textContent = '연결되지 않습니다. 인터넷 연결을 확인해 주세요 (PC가 꺼져 있을 수도 있습니다)'; }
      };
    });
  }
  // 사용자 등록 신청 (2026-12-16 지시: "로그인 옆에 사용자 등록") — 관리자가 승인하면 로그인된다
  function regBox(){
    whenBody(() => {
      addCss(); if(document.getElementById('syncBox')) return;
      const d = document.createElement('div'); d.id = 'syncBox';
      d.innerHTML = `<form><h2>사용자 등록</h2><p>신청하시면 관리자 승인 뒤에 로그인할 수 있습니다.</p>
        <input name="name" placeholder="이름" required maxlength="20">
        <input name="id" placeholder="아이디 (영문·숫자)" autocapitalize="off" autocomplete="username" required pattern="[A-Za-z0-9_.\\-]{2,30}">
        <input name="pw" type="password" placeholder="비밀번호 (6자 이상)" autocomplete="new-password" required minlength="6">
        <input name="pw2" type="password" placeholder="비밀번호 한 번 더" autocomplete="new-password" required minlength="6">
        <div class="err"></div><button>등록 신청</button><button type="button" class="alt">로그인으로 돌아가기</button></form>`;
      document.body.appendChild(d);
      d.querySelector('.alt').onclick = () => { d.remove(); loginBox(); };
      d.querySelector('form').onsubmit = async e => {
        e.preventDefault(); const f = e.target, err = d.querySelector('.err');
        if(f.pw.value !== f.pw2.value){ err.textContent = '비밀번호가 서로 다릅니다'; return; }
        err.textContent = '신청 중…';
        try{
          const {status, j} = await call('POST', '/register', {name: f.name.value.trim(), id: f.id.value.trim(), pw: f.pw.value});
          if(status !== 200){ err.textContent = j.error || '신청하지 못했습니다'; return; }
          d.remove(); loginBox('등록 신청을 보냈습니다. 관리자가 승인하면 같은 아이디로 로그인하실 수 있습니다.');
        }catch(x){ err.textContent = '연결되지 않습니다. 인터넷 연결을 확인해 주세요'; }
      };
    });
  }
  async function approveMenu(){
    try{
      const {status, j} = await call('GET', '/pending');
      if(status !== 200){ alert(j.error || '목록을 받지 못했습니다'); return; }
      if(!j.length){ alert('승인 기다리는 신청이 없습니다'); return; }
      for(const u of j){
        const a = prompt(`등록 신청: ${u.name} (아이디 ${u.id})\n${new Date(u.at).toLocaleString()}\n\n1 = 승인  2 = 거절  빈칸 = 나중에`, '');
        if(a === '1' || a === '2'){ const r = await call('POST', '/approve', {id: u.id, ok: a === '1'}); alert(r.status === 200 ? (a === '1' ? '승인했습니다: ' : '거절했습니다: ') + u.name : '처리하지 못했습니다'); }
      }
    }catch(x){ alert('연결되지 않습니다'); }
  }
  function badge(txt){
    whenBody(() => {
      addCss(); let b = document.getElementById('syncBadge');
      if(!get(K.tok)){ if(b) b.remove(); return; }
      if(!b){ b = document.createElement('div'); b.id = 'syncBadge'; document.body.appendChild(b); b.onclick = menu; }
      b.textContent = '☁ ' + (txt || (get(K.dirty) === '1' ? '올릴 내용 있음' : 'PC 저장됨'));
    });
  }
  async function menu(){
    const a = prompt(`${get(K.who)} 로그인 중 · 마지막 저장 ${get(K.at) ? new Date(get(K.at)).toLocaleString() : '-'}\n\n1 = 지금 PC와 맞추기\n2 = 로그아웃 (이 휴대폰 자료 지움, PC에는 남음)${get(K.admin) ? '\n3 = 등록 신청 승인' : ''}`, '1');
    if(a === '3' && get(K.admin)) return approveMenu();
    if(a === '1'){ await pull(true); await push(); }
    if(a === '2'){
      if(get(K.dirty) === '1'){ await push(); if(get(K.dirty) === '1'){ alert('PC에 아직 못 올린 내용이 있어 로그아웃하지 않았습니다. 인터넷 연결 후 다시 해 주세요.'); return; } }
      clearRaw.call(LS); location.reload();
    }
  }

  // ---------- 시작 ----------
  if(!get(K.tok)) loginBox();
  else { badge(); pull(true); }
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && Date.now() - lastPull > 60000) pull(true); else if(document.visibilityState === 'hidden') push(); });
  addEventListener('online', () => push());
  setInterval(() => push(), 60000);
})();
