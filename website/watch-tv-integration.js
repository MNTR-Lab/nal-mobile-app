/* NAL live television integration. The existing Watch routes and archives stay intact. */
(()=>{
const page=document.getElementById('watchPage'),tabs=page?.querySelector('.network-tabs');
const oldHome=page?.querySelector('[data-network-panel="home"]');
if(!page||!tabs||!oldHome||document.getElementById('nalTvIntegratedPanel'))return;
const home=tabs.querySelector('[data-network-tab="home"]'),oldLive=tabs.querySelector('[data-network-tab="live-channel"]'),games=tabs.querySelector('[data-network-tab="team-channels"]'),shows=tabs.querySelector('[data-network-tab="shows"]');
const activeTab=tabs.querySelector('.network-tab.active')?.dataset.networkTab;
home.textContent='LIVE TV';home.classList.add('network-live-channel-tab');if(shows)shows.textContent='ON DEMAND';
if(oldLive){oldLive.hidden=true;oldLive.setAttribute('aria-hidden','true')}if(games){games.hidden=true;games.setAttribute('aria-hidden','true')}
oldHome.dataset.networkPanel='legacy-home';oldHome.classList.remove('active');
const panel=document.createElement('div');panel.id='nalTvIntegratedPanel';panel.className='network-tab-panel';panel.dataset.networkPanel='home';
const frame=document.createElement('iframe');frame.id='nalTvIntegratedPlayer';frame.title='NAL Network live television and programming guide';frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';frame.style.cssText='display:block;width:100%;height:1000px;border:0;background:#06172b;';
panel.append(frame);oldHome.before(panel);
const css=document.createElement('style');css.textContent='#watchPage .network-tabs [hidden]{display:none!important}#watchPage #nalTvIntegratedPanel{padding:0!important;width:100%;min-width:0}#watchPage #nalTvIntegratedPlayer{max-width:100%;border:0!important}';document.head.append(css);
let loaded=false;
function sync(){const visible=page.classList.contains('active')&&page.style.display!=='none'&&panel.classList.contains('active');if(visible&&!loaded){loaded=true;frame.src='/tv/'}else if(!visible&&loaded){loaded=false;frame.src='about:blank'}}
window.addEventListener('message',e=>{if(!loaded||e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='nal-tv-height')return;const h=Number(e.data.height);if(Number.isFinite(h)&&h>=300&&h<=10000)frame.style.height=h+'px'});
const originalSwitch=window.switchNetworkTab;
if(typeof originalSwitch==='function'){window.switchNetworkTab=function(name){const result=originalSwitch.call(this,name==='live-channel'?'home':name);sync();return result;};if(activeTab==='home'||activeTab==='live-channel'||!activeTab)window.switchNetworkTab('home')}
new MutationObserver(sync).observe(page,{attributes:true,subtree:true,attributeFilter:['class','style']});sync();
})();