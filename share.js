// ============================================================
// 자료 함께 쓰기 (share.js)   버전: v20261215-01   ← 날짜-일련번호
// 하는 일 (쉬운 말)
//  1) CSV를 올리면, 이 컴퓨터의 브라우저 안 '보관함'에 하루치씩 저장합니다. (인터넷으로 보내지 않습니다)
//  2) 사내규정판(index.html)이나 간결판(simple.html)을 열면 보관함에서 꺼내 자동으로 분석합니다.
//  3) [저장한 CSV 지우기] 단추로 보관함을 비웁니다.
// 같은 노선의 같은 날짜를 다시 올리면 새것으로 바뀝니다.
// ============================================================
(function () {
  var 버전 = 'v20261215-01';
  var 보관함이름 = 'bis_자료함', 칸이름 = 'csv';
  var 간결판 = typeof window.CSV들읽기 === 'function';     // 이 함수가 있으면 간결판, 없으면 사내규정판

  // ---------- 보관함 열기 (브라우저에 들어 있는 저장 공간: IndexedDB) ----------
  function 열기() {
    return new Promise(function (ok, no) {
      var 요청 = indexedDB.open(보관함이름, 1);
      요청.onupgradeneeded = function () { 요청.result.createObjectStore(칸이름, { keyPath: '열쇠' }); };
      요청.onsuccess = function () { ok(요청.result); };
      요청.onerror = function () { no(요청.error); };
    });
  }
  // 보관함에 한 가지 일을 시킵니다 (넣기, 모두 꺼내기, 비우기)
  function 일(방식, 할일) {
    return 열기().then(function (db) {
      return new Promise(function (ok, no) {
        var 묶음 = db.transaction(칸이름, 방식), 결과 = 할일(묶음.objectStore(칸이름));
        묶음.oncomplete = function () { db.close(); ok(결과 && 결과.result); };
        묶음.onerror = 묶음.onabort = function () { db.close(); no(묶음.error); };
      });
    });
  }

  // 파일을 글자로 읽습니다. utf-8로 안 되면 윈도우 한글(euc-kr)로 읽습니다.
  function 글자(파일) {
    return 파일.arrayBuffer().then(function (b) {
      try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
      catch (e) { return new TextDecoder('euc-kr').decode(b); }
    });
  }
  // 파일 글자를 '운행일' 줄 기준으로 하루씩 자릅니다. 원본 글자는 바꾸지 않습니다.
  function 하루로자르기(text) {
    var 줄 = text.replace(/^﻿/, '').split(/\r?\n/), 덩이 = [], 지금 = null;
    줄.forEach(function (l) {
      if (/^"?\s*운행일\s*"?\s*[,;\t]/.test(l)) { 지금 = []; 덩이.push(지금); }
      if (지금 && l !== '') 지금.push(l);
    });
    return 덩이.map(function (d) {
      var 구분 = [',', ';', '\t'].sort(function (a, b) { return d[0].split(b).length - d[0].split(a).length; })[0];
      function 둘째칸(l) { return String((l || '').split(구분)[1] || '').replace(/"/g, '').trim(); }
      var m = 둘째칸(d[0]).match(/(\d{4})\D*(\d{1,2})\D*(\d{1,2})/);
      var 날짜 = m ? m[1] + ('0' + m[2]).slice(-2) + ('0' + m[3]).slice(-2) : 둘째칸(d[0]);
      var 노선 = 둘째칸(d[1]);
      return { 열쇠: 노선 + '|' + 날짜, 노선: 노선, 날짜: 날짜, 글: d.join('\n') };
    }).filter(function (x) { return x.노선 && x.날짜; });
  }

  // ---------- 올린 파일 저장 ----------
  function 저장(파일들) {
    var 올린때 = Date.now();                        // 이번에 함께 올린 것끼리 같은 번호표
    Promise.all(파일들.map(글자)).then(function (글들) {
      var 날들 = [];
      글들.forEach(function (t) { 날들 = 날들.concat(하루로자르기(t)); });
      if (!날들.length) return;
      return 일('readwrite', function (칸) { 날들.forEach(function (x) { x.올린때 = 올린때; 칸.put(x); }); }).then(상태보이기);
    }).catch(function () { 알림('자료를 보관함에 저장하지 못했습니다. (분석은 그대로 됩니다)'); });
  }
  // 화면의 원래 코드보다 먼저 파일을 받아 둡니다 (true = 먼저 받기)
  document.addEventListener('change', function (e) {
    if (e.target.id === 'file' && e.target.files.length) 저장(Array.from(e.target.files));
  }, true);
  document.addEventListener('drop', function (e) {
    if (!e.target.closest || !e.target.closest('#drop') || !e.dataTransfer.files.length) return;
    var 파일들 = Array.from(e.dataTransfer.files);
    저장(간결판 ? 파일들 : 파일들.slice(0, 1));       // 사내규정판은 첫 파일만 읽으므로 똑같이 맞춥니다
  }, true);

  // ---------- 안내 줄과 지우기 단추 ----------
  var 줄 = document.createElement('div');
  줄.className = 'row';
  줄.innerHTML = '<span class="note" id="share_state" style="margin:0"></span>' +
                 '<button type="button" id="share_clear" class="ghost small" hidden>저장한 CSV 지우기</button>';
  document.getElementById('drop').insertAdjacentElement('afterend', 줄);
  function 알림(말) { document.getElementById('share_state').textContent = 말; }
  function 상태보이기() {
    return 일('readonly', function (칸) { return 칸.getAll(); }).then(function (전부) {
      전부 = 전부 || [];
      var 노선 = {};
      전부.forEach(function (x) { 노선[x.노선] = (노선[x.노선] || 0) + 1; });
      알림(전부.length ? '이 컴퓨터에 저장된 자료: ' + Object.keys(노선).sort().map(function (n) { return n + ' ' + 노선[n] + '일'; }).join(', ') : '');
      document.getElementById('share_clear').hidden = !전부.length;
      return 전부;
    });
  }
  document.getElementById('share_clear').addEventListener('click', function () {
    if (!confirm('이 컴퓨터에 저장한 CSV를 모두 지울까요? (원본 파일은 지워지지 않습니다)')) return;
    일('readwrite', function (칸) { 칸.clear(); }).then(function () { location.reload(); });
  });

  // 제목 옆에 이 파일의 버전을 표시합니다
  var 제목 = document.querySelector('h1');
  if (제목) 제목.insertAdjacentHTML('beforeend', ' <span style="font-size:.85rem;font-weight:400;opacity:.7">· 자료공유 ' + 버전 + '</span>');

  // ---------- 화면을 열 때 꺼내서 분석 ----------
  상태보이기().then(function (전부) {
    if (!전부.length) return;
    전부.sort(function (a, b) { return a.날짜 < b.날짜 ? -1 : a.날짜 > b.날짜 ? 1 : 0; });
    var 노선들 = Array.from(new Set(전부.map(function (x) { return x.노선; }))).sort();
    if (간결판) {
      // 간결판은 쌓아서 보는 화면이라 저장된 날을 모두 넣습니다
      window.CSV들읽기([new File([전부.map(function (x) { return x.글; }).join('\n')], '저장자료.csv')]);
      return;
    }
    // 사내규정판은 원래 '파일 하나'를 점검합니다. 그래서 노선마다 '가장 최근에 함께 올린 날들'만 넣습니다.
    var 마지막올림 = Math.max.apply(null, 전부.map(function (x) { return x.올린때; }));
    var 마지막노선 = 전부.filter(function (x) { return x.올린때 === 마지막올림; })[0].노선;
    노선들.sort(function (a, b) { return (a === 마지막노선) - (b === 마지막노선); });   // 마지막에 올린 노선을 맨 끝에 → 화면에 남음
    노선들.forEach(function (n) {
      var 것 = 전부.filter(function (x) { return x.노선 === n; });
      var 최근 = Math.max.apply(null, 것.map(function (x) { return x.올린때; }));
      window.마지막텍스트 = 것.filter(function (x) { return x.올린때 === 최근; }).map(function (x) { return x.글; }).join('\n');
      window.실행('저장된 ' + n + ' 자료');
    });
  }).catch(function () { 알림('이 브라우저에서는 자료 보관함을 쓸 수 없습니다.'); });
})();
