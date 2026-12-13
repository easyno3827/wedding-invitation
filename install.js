/* Installation prompt is optional: Safari uses its native Share menu. */
(() => {
  let promptEvent;
  const buttons = [document.getElementById('installBtn'),document.getElementById('appInstallBtn')].filter(Boolean);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const toggle = show => buttons.forEach(b => b.hidden = !show);
  if (installed()) document.getElementById('installHelp').textContent = '홈 화면 앱으로 실행 중입니다.';
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;if(!installed())toggle(true);});
  for (const button of buttons) button.addEventListener('click',async()=>{if(!promptEvent)return;const e=promptEvent;promptEvent=null;toggle(false);try{await e.prompt();await e.userChoice;}catch(_){} });
  window.addEventListener('appinstalled',()=>{promptEvent=null;toggle(false);});
  if ('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(e=>console.warn('PWA service worker registration failed:',e.message));
  }
})();
