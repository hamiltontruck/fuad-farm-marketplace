(()=>{
  if(window.__fuadNativeLayout)return;
  window.__fuadNativeLayout=true;
  let viewport=document.querySelector('meta[name=viewport]');
  if(!viewport){viewport=document.createElement('meta');viewport.name='viewport';document.head.append(viewport);}
  viewport.content='width=device-width,initial-scale=1,viewport-fit=cover';
  const style=document.createElement('style');style.id='fuad-native-layout';
  style.textContent=`
    html{max-width:100%;scroll-padding-bottom:110px;}
    body{min-height:100dvh;overflow-wrap:break-word;}
    *,*::before,*::after{box-sizing:border-box;}
    input,textarea,.field-grid select,.ops-field select{max-width:100%;font-size:16px!important;}
    img,video{max-width:100%;}
    .flow-modal,.listing-detail{max-height:calc(100dvh - 16px)!important;overflow-y:auto;overscroll-behavior:contain;}
    .flow-layer{padding:8px!important;}
    .fuad-mobile-bottom-nav{padding-bottom:4px!important;bottom:0!important;}
    html.fuad-native-keyboard .fuad-mobile-bottom-nav{display:none!important;}
    html.fuad-native-keyboard body{padding-bottom:20px!important;}
    @media(max-width:480px){
      .market-header .mobile-header-language{width:132px!important;font-size:12px!important;flex:none;}
      .market-header .market-actions{gap:6px!important;flex-shrink:0;}
      .market-header .esmart-brand{min-width:0;gap:6px!important;}
      .market-header .fuad-reference-wordmark strong{font-size:13px!important;}
      .market-header .fuad-reference-wordmark small{font-size:12px!important;}
    }
    @media(max-width:340px){
      .market-header .mobile-header-language{width:122px!important;font-size:11px!important;}
      .market-header .fuad-reference-wordmark strong{font-size:11px!important;}
      .market-header .fuad-reference-wordmark small{font-size:10px!important;}
    }
    @media(max-width:360px){.fuad-mobile-bottom-nav a{font-size:11px!important;padding-inline:1px!important;}}
  `;document.head.append(style);
  let baseline=innerHeight;
  const keyboard=()=>{
    baseline=Math.max(baseline,innerHeight);
    const focused=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
    const shown=focused&&innerHeight<baseline*0.78;
    document.documentElement.classList.toggle('fuad-native-keyboard',shown);
    if(shown)setTimeout(()=>document.activeElement?.scrollIntoView({block:'nearest',behavior:'smooth'}),100);
  };
  window.addEventListener('resize',keyboard);
  document.addEventListener('focusin',keyboard);document.addEventListener('focusout',()=>setTimeout(keyboard,100));
  window.__fuadNativeBack=()=>{
    const modal=document.querySelector('.flow-layer,.listing-detail-layer,.dashboard-layer,dialog[open]');
    const close=modal?.querySelector('.flow-close,.detail-close,.dashboard-close,[aria-label="Close"],button[aria-label="Cufi"]');
    if(close){close.click();return true;}
    return false;
  };
})();
