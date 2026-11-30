'use strict';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sb=window.supabase?.createClient(window.NAL_CONFIG.url,window.NAL_CONFIG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let invitationFlow=location.pathname==='/accept-invite';
let current=null,section=(location.pathname==='/social'?'social':location.pathname.includes('transactions')?'transactions':'polls'),viewGeneration=0,transactions=[],assets=[],members=[],fcfGames=[],fcfPolls=[],fcfCurrent=null;
const sectionInfo={social:['Social Media Schedule','Plan NAL posts, prepare captions, and track the publishing schedule.'],polls:['Polls','Create fan polls and manage voting on the website.'],friday:['Fan Choice Friday','Manage the weekly replay poll and approved games from Monday.'],transactions:['Transactions','Review the live transaction dashboard and update player roster status.'],suspensions:['Suspensions','Add or remove entries on the 2027 league suspension list.'],assets:['Digital Assets','Graphics and files from your Digital Asset Management board.'],connections:['Connected Workspaces','Manage connected records and files here.'],staff:['Staff & Permissions','Manage NAL Verified staff and invitations.'],activity:['Activity Log','Activity from November 6, 2026 onward (Eastern time).']};

const suspensionColumns = [
  ['first_name', 'First Name', 80],
  ['last_name', 'Last Name', 80],
  ['suspension_term', 'Return Date / Suspension', 160],
  ['suspension_information', 'Suspension Information', 240],
  ['details', 'Details', 1000],
  ['current_organization', 'Current Organization', 120],
];
let adminSuspensions = [];

function suspensionDisplayValue(key,value){
  return key === 'current_organization' && value === 'Free Agent' ? '' : value;
}

async function enableSuspensions(me){
  const {data} = await sb.from('nal_super_admins').select('user_id').eq('is_active', true).maybeSingle();
  if(data && !me.sections.includes('suspensions')){
    const position = me.sections.indexOf('transactions');
    me.sections.splice(position < 0 ? me.sections.length : position + 1, 0, 'suspensions');
  }
}

async function renderAdminSuspensions(gen){
  const columns = suspensionColumns.map(([key]) => key);
  const {data,error} = await sb.from('nal_portal_suspensions')
    .select(['id', ...columns].join(',')).eq('archived', false).order('sort_order');
  if(gen !== viewGeneration) return;
  if(error) throw error;
  adminSuspensions = data;
  const headings = suspensionColumns.map(([,label]) => '<th scope="col" style="text-align:center">'+esc(label)+'</th>').join('');
  const rows = data.map(row => '<tr>'+columns.map(key => '<td style="text-align:center">'+esc(suspensionDisplayValue(key,row[key]))+'</td>').join('')+
    '<td style="text-align:center"><span style="display:inline-flex;gap:4px;white-space:nowrap">'+action('suspension-edit','Edit','data-id="'+esc(row.id)+'" aria-label="Edit '+esc(row.first_name+' '+row.last_name)+'" style="padding:4px 7px;font-size:12px;line-height:1.25"')+action('suspension-remove','Remove','data-id="'+esc(row.id)+'" aria-label="Remove '+esc(row.first_name+' '+row.last_name)+'" style="padding:4px 7px;font-size:12px;line-height:1.25"')+'</span></td></tr>').join('');
  $('#page').innerHTML = '<div class="actions">'+action('suspension-add','Add Suspension','','primary')+'</div>'+
    (rows ? '<div class="table-wrap"><table><thead><tr>'+headings+'<th scope="col" style="text-align:center">Actions</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
      : '<p class="empty">No active suspensions.</p>');
}

function openSuspensionEditor(id){
  const row = id ? adminSuspensions.find(record => record.id === id) : null;
  if(id && !row) return;
  const record = row || {};
  const fields = suspensionColumns.map(([key,label,length],index) => {
    const attrs = ' name="'+key+'" maxlength="'+length+'"'+(index < 4 ? ' required' : '');
    const control = key === 'details' ? '<textarea'+attrs+'>'+esc(record[key])+'</textarea>'
      : '<input'+attrs+' value="'+esc(suspensionDisplayValue(key,record[key]))+'"'+'>';
    return '<label>'+esc(label)+control+'</label>';
  }).join('');
  showEditor(row ? 'Edit Suspension' : 'Add Suspension','<form id="suspension-editor" data-id="'+esc(id)+'">'+fields+'<button type="submit" class="primary">Save Suspension</button></form>');
}

async function removeAdminSuspension(id){
  const row = adminSuspensions.find(record => record.id === id);
  if(!row) return;
  if(!confirm('Remove '+row.first_name+' '+row.last_name+' from the public suspension list?')) return;
  const {data,error} = await sb.from('nal_portal_suspensions').update({archived:true})
    .eq('id',id).eq('archived',false).select('id').maybeSingle();
  if(error) throw error;
  if(section !== 'suspensions') return;
  await renderAdminSuspensions(viewGeneration);
  if(section === 'suspensions') message(data ? 'Suspension removed.' : 'This suspension was already removed.');
}

document.addEventListener('submit', event => {
  if(event.target.id !== 'suspension-editor') return;
  event.preventDefault();
  busy(event.submitter, async () => {
    const input = new FormData(event.target);
    const values = Object.fromEntries(suspensionColumns.map(([key]) => [key, input.get(key).trim()]));
    values.current_organization ||= 'Free Agent';
    const id = event.target.dataset.id;
    const table = sb.from('nal_portal_suspensions');
    const {data,error} = id
      ? await table.update(values).eq('id',id).eq('archived',false).select('id').maybeSingle()
      : await table.insert(values);
    if(error) throw error;
    if(id && !data) throw new Error('This suspension is no longer on the active list. Close this form and refresh.');
    closeEditor();
    if(section !== 'suspensions') return;
    await renderAdminSuspensions(viewGeneration);
    if(section === 'suspensions') message(id ? 'Suspension updated.' : 'Suspension added.');
  });
});

const safeLink=v=>{try{const u=new URL(String(v));return ['https:','http:'].includes(u.protocol)?u.href:'#';}catch{return '#';}};
const date=v=>v?new Date(v).toLocaleString():'—';
function message(t,error=false){$('#message').textContent=t;$('#message').className=error?'error':'success';}
function editorMessage(t,error=false){$('#editor-message').textContent=t;$('#editor-message').className=error?'error':'success';}
function showEditor(title,html){$('#editor-title').textContent=title;$('#editor-body').innerHTML=html;editorMessage('');$('#editor').showModal();}
function closeEditor(){$('#editor').close();}
async function api(path,body){const {data:{session}}=await sb.auth.getSession();if(!session)throw new Error('Sign in again to continue.');const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});let j;try{j=await r.json();}catch{throw new Error('The server did not respond. Please try again.');}if(!r.ok||j.error||j.success===false)throw new Error(j.error||'The request failed.');return j;}
function bridge(type,session){for(const name of ['root','www']){const frame=$('#forum-'+name);frame.contentWindow?.postMessage({type,...(session?{session:{access_token:session.access_token,refresh_token:session.refresh_token}}:{})},name==='root'?'https://nal-network.com':'https://www.nal-network.com');}}
async function enter(){if(!sb){$('#login-message').textContent='Sign-in could not load. Please refresh the page.';return;}try{const me=await api('me');if(me.invitation_pending){showInvitationSetup(me);return;}if(me.verified_only){showVerifiedReady();return;}await enableSuspensions(me);$('#invite-setup').hidden=true;current=me;$('#login').hidden=true;$('#dashboard').hidden=false;$('#signout').hidden=false;$('#identity').innerHTML='<strong>'+esc(me.user.name)+'</strong>'+esc(me.user.email)+'<br>'+esc(me.user.role.replaceAll('_',' '));$('nav').innerHTML=me.sections.map(k=>'<button data-section="'+k+'">'+sectionInfo[k][0]+'</button>').join('');await navigate(me.sections.includes(location.hash.slice(1))?location.hash.slice(1):(me.sections.includes(section)?section:me.sections[0]));}catch(e){current=null;$('#login').hidden=false;$('#dashboard').hidden=true;$('#signout').hidden=false;$('#login-message').textContent=e.message;$('#login-message').className='error';}}
async function navigate(next){section=next;location.hash=next;viewGeneration++;const gen=viewGeneration;$('#page-title').textContent=sectionInfo[next][0];$('#page-description').textContent=sectionInfo[next][1];document.querySelectorAll('[data-section]').forEach(b=>{if(b.dataset.section===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});message('');$('#page').innerHTML='<p class="muted">Loading…</p>';try{await render(next,gen);}catch(e){if(gen===viewGeneration){$('#page').innerHTML='<div class="empty">This section could not be loaded. Use Refresh to try again.</div>';message(e.message,true);}}}
async function busy(button,fn){if(button.disabled)return;button.disabled=true;try{await fn();}catch(e){if($('#editor').open)editorMessage(e.message,true);else message(e.message,true);}finally{button.disabled=false;}}
function action(name,label,extra='',cls=''){return '<button type="button" class="'+cls+'" data-action="'+name+'" '+extra+'>'+label+'</button>';}
function results(options,nameKey='option_name'){const total=options.reduce((n,o)=>n+(o.votes||0),0);return '<p class="muted">'+total+' total votes</p>'+options.map(o=>{const pct=total?(o.votes*100/total).toFixed(1):'0.0';return '<div class="result"><div class="result-line"><span>'+esc(o[nameKey])+'</span><span>'+o.votes+' · '+pct+'%</span></div><div class="track"><div class="fill" style="width:'+pct+'%"></div></div></div>';}).join('');}
async function render(k,gen){
 if(k==='social'){await renderSocial(gen);}
 if(k==='polls'){const data=await api('polls');if(gen!==viewGeneration)return;$('#page').innerHTML='<div class="actions">'+action('new-poll','Create poll','','primary')+'</div>'+(data.polls.length?data.polls.map(p=>'<article class="panel"><div class="panel-head"><h2>'+esc(p.question)+'</h2><span class="status '+esc(p.status)+'">'+esc(p.status)+'</span></div>'+results(p.options)+'<div class="actions">'+(p.status==='active'?action('poll-status','Close voting','data-id="'+p.id+'" data-status="closed"'):action('poll-status','Activate poll','data-id="'+p.id+'" data-status="active"'))+'</div></article>').join(''):'<p class="empty">No active or draft polls. Create a draft to get started.</p>');}
 if(k==='friday'){const [p,g]=await Promise.allSettled([api('fcf/admin/polls'),api('fcf/admin/library')]);if(gen!==viewGeneration)return;if(p.status==='rejected')throw p.reason;fcfPolls=p.value.polls;fcfGames=g.status==='fulfilled'?g.value.games:[];$('#page').innerHTML='<div class="actions">'+action('new-friday','Create weekly poll','','primary')+''+action('library-open','Game library')+'</div><div class="filters"><label>Poll<select id="friday-select"><option value="">Choose a poll</option>'+fcfPolls.map(p=>'<option value="'+p.id+'">'+esc(p.title)+' — '+esc(p.status)+'</option>').join('')+'</select></label></div><div id="friday-detail"></div>';if(g.status==='rejected')message('Polls are available, but the Monday game library could not load: '+g.reason.message,true);if(fcfPolls.length){$('#friday-select').value=fcfPolls[0].id;await loadFriday(fcfPolls[0].id);}else $('#friday-detail').innerHTML='<p class="empty">No Fan Choice Friday polls yet.</p>';}
 if(k==='transactions'){const data=await api('transactions');if(gen!==viewGeneration)return;initTransactions(data);}
 if(k==='suspensions'){await renderAdminSuspensions(gen);}
 if(k==='assets'){const data=await api('assets');if(gen!==viewGeneration)return;assets=data.items;assetGroups=data.groups;$('#page').innerHTML='<div class="actions">'+action('asset-new','Add digital asset','','primary')+'</div><div class="filters"><input id="asset-search" type="search" aria-label="Search assets" placeholder="Search assets"><select id="asset-group" aria-label="Asset group"><option value="">All groups</option>'+[...new Set(assets.map(a=>a.group))].map(g=>'<option>'+esc(g)+'</option>').join('')+'</select></div><div id="asset-list"></div>';drawAssets();}
 if(k==='connections'){await renderConnections(gen);}
 if(k==='staff'){const data=await api('staff');if(gen!==viewGeneration)return;members=data.members;$('#page').innerHTML='<div class="actions staff-banner">'+action('invite-staff','Create account & invite','','primary')+'</div><p class="muted">Only accounts ending in @mntrlab.com or @thenationalarenaleague.com appear here. You choose their access; an approved email domain alone grants no dashboard permissions. Use Change access to choose each person’s dashboard sections. Forum badges and roles are managed separately.</p><div class="filters"><input id="staff-search" type="search" placeholder="Search name or email" aria-label="Search accounts"></div><div id="staff-list"></div>';drawStaff();}
 if(k==='activity'){const d=await api('activity');if(gen!==viewGeneration)return;$('#page').innerHTML=d.activity.length?'<div class="table-wrap"><table><thead><tr><th>When</th><th>Action</th><th>Details</th></tr></thead><tbody>'+d.activity.map(a=>'<tr><td>'+esc(date(a.created_at))+'</td><td>'+esc(a.action_type.replaceAll('_',' '))+'</td><td>'+esc(a.details)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="empty">No admin activity yet.</p>';}
}

let galleryUrls=[];
function clearGalleryUrls(){galleryUrls.forEach(u=>URL.revokeObjectURL(u));galleryUrls=[];}
async function loadGalleryFiles(list,gen){
 clearGalleryUrls();
 const queue=list.slice();async function worker(){while(queue.length){const asset=queue.shift();const thumb=document.getElementById('asset-thumb-'+asset.id),actions=document.getElementById('asset-actions-'+asset.id);if(!thumb||gen!==viewGeneration)return;
 try{const data=await api('assets/files?item='+encodeURIComponent(asset.id));if(gen!==viewGeneration||!thumb.isConnected)return;const files=data.files||[];thumb.replaceChildren();if(!files.length){thumb.textContent='No attachments';continue;}
 const first=files.find(f=>f.downloadable&&/^(png|jpe?g|webp|gif)$/i.test(f.extension||''));if(first){const response=await workspaceFetch('assets/download?item='+encodeURIComponent(asset.id)+'&asset='+encodeURIComponent(first.id));const blob=await response.blob();if(gen!==viewGeneration||!thumb.isConnected)return;if(blob.type.startsWith('image/')&&!blob.type.includes('svg')){const url=URL.createObjectURL(blob);galleryUrls.push(url);const img=document.createElement('img');img.src=url;img.alt=first.name||asset.name;img.loading='lazy';thumb.append(img);}else thumb.textContent='File attachments';}else thumb.textContent=files.some(f=>/pdf/i.test(f.extension||''))?'PDF document':'File attachments';
 files.filter(f=>f.downloadable).forEach(f=>{const attrs='data-item="'+esc(asset.id)+'" data-asset="'+esc(f.id)+'" data-name="'+esc(f.name)+'"';if(/^(png|jpe?g|webp|gif|pdf)$/i.test(f.extension||''))actions.insertAdjacentHTML('beforeend',action('file-preview','View '+f.name,attrs));actions.insertAdjacentHTML('beforeend',action('file-download','Download '+f.name,attrs));});
 }catch(e){if(thumb.isConnected)thumb.textContent='Preview unavailable';}
 }}await Promise.all(Array.from({length:Math.min(3,list.length)},()=>worker()));
}

function drawAssets(){
 const search=$('#asset-search').value.toLowerCase(),selected=$('#asset-group').value;
 const list=assets.filter(a=>(!selected||a.group===selected)&&(a.name+' '+a.details).toLowerCase().includes(search));
 const groups=[...new Set(list.map(a=>a.group||'Other assets'))];
 $('#asset-list').innerHTML=groups.length?groups.map(group=>{
  const items=list.filter(a=>(a.group||'Other assets')===group);
  return '<details class="asset-group asset-name-group" '+(search||selected?'open':'')+'><summary><span>'+esc(group)+'</span><span class="asset-group-count">'+items.length+' '+(items.length===1?'asset':'assets')+'</span></summary><div class="asset-name-list">'+items.map(a=>'<button type="button" class="asset-name-row" data-action="asset-open" data-id="'+esc(a.id)+'">'+esc(a.name)+'</button>').join('')+'</div></details>';
 }).join(''):'<p class="empty">No matching assets.</p>';
}
function drawStaff(){const q=$('#staff-search').value.toLowerCase();const list=members.filter(m=>(m.display_name+' '+m.email).toLowerCase().includes(q));$('#staff-list').innerHTML='<div class="table-wrap"><table><thead><tr><th>Account</th><th>Access</th><th>Status</th><th>Action</th></tr></thead><tbody>'+list.map(m=>'<tr><td>'+esc(m.display_name)+'<br><small>'+esc(m.email)+'</small></td><td>'+esc(m.super_admin?'Super admin — all sections':accessLabels(m.sections||[]))+'</td><td>'+esc(m.invitation_pending?'Invitation pending':m.account_status)+'</td><td>'+(m.super_admin||m.id===current.user.id?'Protected':(action('staff-role','Change access','data-id="'+m.id+'"'))+' '+action('staff-link','Send access link','data-id="'+m.id+'"'))+'</td></tr>').join('')+'</tbody></table></div>';}
function newPoll(){showEditor('Create fan poll','<form id="poll-form"><label>Question<input name="question" maxlength="500" required></label><div id="poll-choices"></div><div class="actions">'+action('add-choice','Add choice')+'<button type="submit" name="save" value="draft">Save draft</button><button type="submit" name="save" value="active" class="primary">Publish poll</button></div></form>');addChoice();addChoice();}
function addChoice(){const n=$('#poll-choices').children.length+1;if(n>20)return;const d=document.createElement('div');d.className='choice';d.innerHTML='<label>Choice '+n+'<input class="poll-choice" maxlength="120" required></label><label>Image URL (optional)<input class="poll-image" type="url"></label>';$('#poll-choices').append(d);}
async function loadFriday(id){const d=await api('fcf/admin/poll?id='+encodeURIComponent(id));if(section!=='friday')return;fcfCurrent=d;if(!d.poll){$('#friday-detail').innerHTML='<p>No poll found.</p>';return;}$('#friday-detail').innerHTML='<article class="panel"><div class="panel-head"><h2>'+esc(d.poll.title)+'</h2><span class="status '+esc(d.poll.status)+'">'+esc(d.poll.status)+'</span></div><p>'+esc(d.poll.question)+'</p><p class="muted">Opens: '+esc(date(d.poll.opens_at))+' · Closes: '+esc(date(d.poll.closes_at))+'</p>'+results(d.results,'matchup')+'<div class="actions">'+action('edit-friday','Edit poll')+(d.poll.status==='active'?action('close-friday','Close voting'):action('activate-friday','Activate voting','','primary'))+'</div></article>';}
function localTime(v){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function fridayEditor(existing=false){const p=existing?fcfCurrent.poll:null;const options=existing?fcfCurrent.options:[];showEditor(existing?'Edit Fan Choice Friday':'Create Fan Choice Friday','<form id="friday-form" data-id="'+(p?.id||'')+'"><label>Title<input name="title" value="'+esc(p?.title||'Fan Choice Friday')+'" required maxlength="200"></label><label>Question<input name="question" value="'+esc(p?.question||'Which game should we replay this Friday?')+'" required maxlength="500"></label><div class="columns"><label>Voting opens (your local time)<input name="opens" type="datetime-local" value="'+localTime(p?.opens_at)+'"></label><label>Voting closes (your local time)<input name="closes" type="datetime-local" value="'+localTime(p?.closes_at)+'"></label></div><div id="friday-games"></div><div class="actions">'+action('add-friday-game','Add game')+'<button type="submit" name="save" value="draft">Save draft</button><button type="submit" name="save" value="active" class="primary">Save & activate</button></div><p class="muted">Choices come from approved Monday games. Existing votes are preserved. Close an active poll before changing its game choices.</p></form>');const available=[...fcfGames];for(const o of options)if(!available.some(g=>g.matchup===o.matchup))available.push({...o,monday_id:'saved-'+o.id});$('#friday-form')._games=available;for(const o of options.length?options:[{},{},{}])addFridayGame(o);}
function addFridayGame(selected={}){const host=$('#friday-games');if(host.children.length>=4)return;const games=$('#friday-form')._games;const d=document.createElement('label');d.textContent='Game '+(host.children.length+1);const s=document.createElement('select');s.className='friday-game';s.required=host.children.length<2;s.innerHTML='<option value="">Choose an approved game</option>'+games.map((g,i)=>'<option value="'+i+'" '+(g.matchup===selected.matchup?'selected':'')+'>'+esc(g.matchup)+(g.game_date?' · '+esc(g.game_date):'')+'</option>').join('');d.append(s);host.append(d);}
async function fridayStatus(status){const d=fcfCurrent;if(!confirm((status==='active'?'Activate':'Close')+' voting for '+d.poll.title+'?'))return;if(status==='closed')await api('fcf/admin/archive',{id:d.poll.id});else await api('fcf/admin/poll',{...d.poll,status,games:d.options});await navigate('friday');message('Fan Choice Friday voting '+(status==='active'?'activated.':'closed.'));}
function rosterEditor(id,status){
 if(current.user.role!=='super_admin')throw new Error('Super admin access required.');
 const t=transactions.find(t=>String(t.id)===String(id));if(!t)throw new Error('Player record could not be found. Refresh and try again.');
 const labels={active:'Active Roster',injuredReserve:'Injured Reserve',commissionersExempt:"Commissioner's Exempt List",suspended:'Suspended',released:'Released'};
 showEditor('Manage player roster','<form id="roster-form" data-id="'+esc(t.id)+'"><h3>'+esc(t.player)+'</h3><p>'+esc(t.organization)+' · '+esc(t.position||'Position not set')+'</p><label>New roster status<select name="rosterStatus">'+['Active Roster','Injured Reserve',"Commissioner's Exempt List",'Suspended','Released'].map(s=>'<option '+(s===labels[status]?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label><label id="roster-injury">Injury designation<select name="injuryLength"><option value="">Select an injury designation</option>'+['Short Term','Long Term','Season Ending','Physically Unable to Perform'].map(s=>'<option '+(s===t.injuryLength?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label id="roster-reason">Suspension reason<textarea name="reason" maxlength="5000">'+esc(t.suspensionReason||'')+'</textarea></label><p class="muted">Saving creates a new approved roster transaction and preserves the player’s existing history.</p><button class="primary" type="submit">Update player</button></form>');
 updateRosterFields();
}
function updateRosterFields(){const f=$('#roster-form');if(!f)return;const status=f.elements.rosterStatus.value;$('#roster-injury').hidden=status!=='Injured Reserve';f.elements.injuryLength.required=status==='Injured Reserve';$('#roster-reason').hidden=status!=='Suspended';f.elements.reason.required=status==='Suspended';}
document.addEventListener('change',e=>{if(e.target.name==='rosterStatus'&&e.target.closest('#roster-form'))updateRosterFields();});
function staffEditor(id){const m=members.find(m=>m.id===id);showEditor('Choose dashboard access','<form id="staff-form" data-id="'+m.id+'"><p>'+esc(m.display_name)+' · '+esc(m.email)+'</p>'+permissionCheckboxes(m.sections||[])+'<p class="muted">These choices control dashboard access only. Their Forum role and NAL Employee badge stay unchanged.</p><button class="primary" type="submit">Save access</button></form>');}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.section){navigate(b.dataset.section);return;}if(b.id==='refresh'){navigate(section);return;}if(b.id==='close-editor'){closeEditor();return;}if(!b.dataset.action)return;busy(b,async()=>{switch(b.dataset.action){case 'suspension-add':openSuspensionEditor();break;case 'suspension-edit':openSuspensionEditor(b.dataset.id);break;case 'suspension-remove':await removeAdminSuspension(b.dataset.id);break;case 'tx-filter':$('#tx-status').value=b.dataset.status;drawTransactions();break;case 'tx-all':txShowAll=true;drawTransactions();break;case 'tx-recent':txShowAll=false;drawTransactions();break;case 'view-transaction':transactionDetail(b.dataset.id);break;case 'roster-from-detail':closeEditor();rosterEditor(b.dataset.id);break;case 'invite-staff':inviteEditor();break;case 'staff-link':inviteEditor(b.dataset.id);break;case 'new-poll':newPoll();break;case 'add-choice':addChoice();break;case 'poll-status':if(confirm('Set this poll to '+b.dataset.status+'?')){await api('polls',{action:'status',id:b.dataset.id,status:b.dataset.status});await navigate('polls');message('Poll updated.');}break;case 'new-friday':fridayEditor();break;case 'edit-friday':fridayEditor(true);break;case 'add-friday-game':addFridayGame();break;case 'close-friday':await fridayStatus('closed');break;case 'activate-friday':await fridayStatus('active');break;case 'edit-asset':await openAssetEditor(b.dataset.id);break;case 'roster':rosterEditor(b.dataset.id);break;case 'staff-role':staffEditor(b.dataset.id);break;}});});
document.addEventListener('input',e=>{if(e.target.id==='tx-search')drawTransactions();if(e.target.id==='asset-search')drawAssets();if(e.target.id==='staff-search')drawStaff();});
document.addEventListener('change',e=>{if(['tx-status','tx-org','tx-type'].includes(e.target.id))drawTransactions();if(e.target.id==='asset-group')drawAssets();if(e.target.id==='friday-select'&&e.target.value)loadFriday(e.target.value).catch(e=>message(e.message,true));});
document.addEventListener('submit',e=>{if(['login-form','invitation-form'].includes(e.target.id))return;const f=e.target;if(!['poll-form','friday-form','asset-form','roster-form','staff-form','invite-form'].includes(f.id))return;e.preventDefault();const b=e.submitter,values=new FormData(f);busy(b,async()=>{
 if(f.id==='invite-form'){await submitInvitation(f,b);return;}
 if(f.id==='poll-form'){const status=b.value;if(status==='active'&&!confirm('Publish this poll on the website?'))return;const choices=[...f.querySelectorAll('.choice')].map(d=>({option_name:d.querySelector('.poll-choice').value,image_url:d.querySelector('.poll-image').value}));await api('polls',{action:'create',question:values.get('question'),status,options:choices});}
 if(f.id==='friday-form'){const selected=[...f.querySelectorAll('.friday-game')].filter(s=>s.value!=='').map(s=>Number(s.value));if(new Set(selected).size!==selected.length)throw new Error('Choose different games for each option.');if(b.value==='active'&&!confirm('Save and activate this weekly poll?'))return;const payload={title:values.get('title'),question:values.get('question'),status:b.value,opens_at:values.get('opens')?new Date(values.get('opens')).toISOString():null,closes_at:values.get('closes')?new Date(values.get('closes')).toISOString():null,games:selected.map(i=>f._games[i])};if(f.dataset.id)payload.id=Number(f.dataset.id);await api('fcf/admin/poll',payload);}
 if(f.id==='asset-form')await api('assets',{id:f.dataset.id,details:values.get('details'),link:values.get('link'),date:values.get('date'),usage:values.getAll('usage')});
 if(f.id==='roster-form'){const t=transactions.find(t=>String(t.id)===String(f.dataset.id));if(!confirm('Create an approved '+values.get('rosterStatus')+' transaction for '+t.player+'?'))return;await api('roster',{player:t,rosterStatus:values.get('rosterStatus'),injuryLength:values.get('injuryLength'),reason:values.get('reason')});}
 if(f.id==='staff-form'){const sections=values.getAll('sections');if(!confirm('Save dashboard access: '+accessLabels(sections)+'?'))return;await api('staff',{user_id:f.dataset.id,sections});}
 closeEditor();await navigate(section);message('Saved successfully.');});});
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;await busy(b,async()=>{const r=await sb.auth.signInWithPassword({email:$('#email').value.trim(),password:$('#password').value});$('#password').value='';if(r.error){$('#login-message').textContent=r.error.message;$('#login-message').className='error';return;}bridge('nal-admin-session-set',r.data.session);await enter();});});
$('#signout').addEventListener('click',async()=>{bridge('nal-admin-session-clear');await sb.auth.signOut();current=null;$('#dashboard').hidden=true;$('#invite-setup').hidden=true;$('#login').hidden=false;$('#signout').hidden=true;$('#login-message').textContent='Signed out.';$('#login-message').className='';$('#page').replaceChildren();});
let importing=false;
window.addEventListener('message',async e=>{if(!['https://nal-network.com','https://www.nal-network.com'].includes(e.origin)||![$('#forum-root').contentWindow,$('#forum-www').contentWindow].includes(e.source))return;if(invitationFlow)return;if(e.data?.type==='nal-admin-bridge-ready'){const {data:{session}}=await sb.auth.getSession();if(session)bridge('nal-admin-session-set',session);else e.source.postMessage({type:'nal-admin-session-get'},e.origin);}if(e.data?.type==='nal-admin-session'&&e.data.session&&!current&&!importing){importing=true;try{const r=await sb.auth.setSession(e.data.session);if(!r.error)await enter();}finally{importing=false;}}});
window.addEventListener('hashchange',()=>{const k=location.hash.slice(1);if(current?.sections.includes(k)&&section!==k)navigate(k);});
$('#invitation-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;const out=$('#invite-setup-message');try{const password=$('#invite-password').value;if(password!==$('#invite-password-confirm').value)throw new Error('Passwords must match.');const r=await sb.auth.updateUser({password});$('#invite-password').value='';$('#invite-password-confirm').value='';if(r.error)throw r.error;const result=await api('staff/accept',{});await sb.auth.refreshSession();const fresh=await sb.auth.getSession();if(fresh.data.session)bridge('nal-admin-session-set',fresh.data.session);if(!result.sections?.length)showVerifiedReady();else await enter();}catch(err){out.textContent=err.message;out.className='error';}finally{b.disabled=false;}});
(async()=>{if(!sb){$('#login-message').textContent='Sign-in could not load. Refresh to try again.';return;}if(await startInvitation())return;const {data:{session}}=await sb.auth.getSession();if(session)await enter();else{bridge('nal-admin-session-get');$('#login-message').textContent='Sign in below, or use your active Forum session when available.';}})();
