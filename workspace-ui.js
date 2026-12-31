/* Consistent navigation and utilities for the local journal workspace. */
(function(){
  'use strict';
  if(new URLSearchParams(location.search).get('broadcast')==='1')return;
  document.documentElement.dataset.workspace='soft-professional';
  let currentPanel='calendar';
  const icons={schedule:'M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16',spwn:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',match:'M4 4h5v5H4z M15 15h5v5h-5z M9 6h7v9 M6 9v9h9',roulette:'M12 3a9 9 0 1 0 9 9 M12 3v9l6-6 M8 8l4 4-4 4',prediction:'M4 5h16v14H4z M8 10l3 3 5-6',party:'M8 7h8l4 9-3 2-4-4h-2l-4 4-3-2z M8 9v4 M6 11h4 M16 10h.1',settlement:'M5 3h14v18H5z M9 7h6 M9 11h1 M14 11h1 M9 15h1 M14 15h1'};
  function install(){
    const shell=document.querySelector('.schedule-shell');
    if(shell){
      shell.dataset.mobilePanel=currentPanel;
      let panels=shell.querySelector('.workspace-mobile-panels');
      if(!panels){panels=document.createElement('div');panels.className='workspace-mobile-panels';panels.setAttribute('role','group');panels.setAttribute('aria-label','스케줄 보기');panels.innerHTML=[['calendar','달력'],['edit','일정 추가'],['agenda','월간 목록'],['detail','선택일 상세']].map(([key,label])=>`<button type="button" data-workspace-panel="${key}">${label}</button>`).join('');shell.querySelector('.schedule-main-layout').before(panels)}
      for(const button of panels.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.workspacePanel===currentPanel));
    }
    const head=document.querySelector('#app>.head'),nav=document.querySelector('#app>.app-tabs');if(!head||!nav)return;
    for(const button of nav.querySelectorAll('[data-tab]')){
      if(button.dataset.tab==='tier'||button.dataset.tab==='tiers'){button.remove();continue;}
      const selected=button.classList.contains('active');
      if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
      if(!button.querySelector('svg')&&icons[button.dataset.tab])button.insertAdjacentHTML('afterbegin',`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[button.dataset.tab]}"></path></svg>`);
    }
    const actions=head.querySelector('.actions');if(!actions)return;
    let tools=actions.querySelector('.workspace-utilities');
    if(!tools){tools=document.createElement('details');tools.className='workspace-utilities';tools.innerHTML='<summary aria-label="화면과 백업 도구">도구</summary><div class="workspace-utility-items"></div>';actions.appendChild(tools)}
    const items=tools.querySelector('div');
    for(const node of Array.from(actions.children))if(node!==tools&&(node.matches('[data-act="export"],[data-act="import"],[data-act="fullscreen"],[data-app-update],.screen-mode-controls')))items.appendChild(node);
    if(!items.querySelector('.workspace-tools-version')){const version=document.createElement('small');version.className='workspace-tools-version';version.textContent='v'+(window.INTEGRATED_APP_VERSION||'');items.appendChild(version)}
    const search=actions.querySelector('[data-open-search]');if(search&&search.textContent!=='통합 검색')search.textContent='통합 검색';
    const logo=head.querySelector('.harina-signature');if(logo)logo.setAttribute('aria-label','made by 라비c');
  }
  window.WorkspaceUI={showSchedulePanel(panel){if(['calendar','edit','agenda','detail'].includes(panel)){currentPanel=panel;install()}}};
  document.addEventListener('click',event=>{
    const panel=event.target.closest('[data-workspace-panel]');
    if(panel){currentPanel=panel.dataset.workspacePanel;install()}
    const action=event.target.closest('[data-act]')?.dataset.act;
    if(matchMedia('(max-width:760px)').matches){
      if(action==='schedule-date'||action==='schedule-agenda-date'||action==='schedule-save'||action==='schedule-cancel')currentPanel='detail';
      else if(action==='schedule-edit')currentPanel='edit';
      else if(['schedule-prev','schedule-next','schedule-today'].includes(action))currentPanel='calendar';
      if(action?.startsWith('schedule-'))install();
    }

    if(event.target.closest('[data-journal-new]'))window.openIntegratedJournal?.();
    if(!event.target.closest('.workspace-utilities'))document.querySelectorAll('.workspace-utilities[open]').forEach(node=>node.open=false);
  });
  new MutationObserver(install).observe(document.getElementById('app'),{childList:true,subtree:true});
  install();
})();
