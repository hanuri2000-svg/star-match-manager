/* Same-origin My Starlog: shares records with the standalone sponsor notebook. */
(function () {
  window.mountSpwnNoteNative = function (host) {
    if (!host || host.querySelector('iframe')) return;
    document.body.classList.remove('journal-editor-active');
    const frame = document.createElement('iframe');
    frame.src = './starlog/index.html?v=3.0.1';
    frame.title = '마이 스타로그 · 스폰노트';
    frame.style.cssText = 'display:block;width:100%;height:100%;min-height:0;border:0;background:#f3f4f0';
    frame.addEventListener('load',()=>{
      if(window.__journalIntent==='add'){
        window.__journalIntent='';
        try{frame.contentWindow.openForm()}catch{}
      }
    });
    host.replaceChildren(frame);
  };
  window.addEventListener('message',event=>{
    const frame=document.querySelector('[data-spwn-native-host] iframe');
    if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow||event.data?.type!=='dorang:journal-editor'||typeof event.data.open!=='boolean')return;
    document.body.classList.toggle('journal-editor-active',event.data.open);
  });
  window.mountSpwnNoteNative(document.querySelector('[data-spwn-native-host]'));
})();
