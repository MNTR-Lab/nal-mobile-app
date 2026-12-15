import { connect } from 'cloudflare:sockets';

const applications = 18442103637;
const requests = 18442103752;
const sender = 'media@thenationalarenaleague.com';
const origin = 'https://nal-network.com';
const allowedOrigins = new Set([origin, 'https://www.nal-network.com']);
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const applicationId = 'text_mm9k9qen';
const requestId = 'text_mm9km97n';
const approved = 'Approved';
const ttl = 600;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return Response.json(data, {status, headers: {'Cache-Control':'no-store', ...headers}});
}
function requireValue(value, max = 4000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('invalid');
  return value.trim();
}
function emailAddress(value) {
  const email = requireValue(value, 254).toLowerCase();
  if (!emailPattern.test(email)) throw new Error('invalid');
  return email;
}
const organizations=new Set(["NAL Front Office","Amarillo Warbirds","Colorado Spartans","Dallas Apex","Louisiana Rouxgaroux","Omaha Beef","Pueblo Punishers","Salina Liberty","Sioux City Bandits","Southwest Kansas Storm","Wheeling Miners"]);
function selectedOrganizations(value){
 if(typeof value!=='string'||value.length>300)return null;
 const names=value.split(',').map(x=>x.trim());
 if(!names.length||names.some(x=>!organizations.has(x)))return null;
 return [...new Set(names)].join(', ');
}
function numberList(value, size) {
  if (!Array.isArray(value) || !value.length || value.some(n=>!Number.isInteger(n)||n<1||n>size)) throw new Error('invalid');
  return [...new Set(value)];
}
function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n=>n.toString(16).padStart(2,'0')).join('');
}
async function digest(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))), n=>n.toString(16).padStart(2,'0')).join('');
}
async function allow(db, key, limit, seconds) {
  const block = Math.floor(Date.now()/1000/seconds)*seconds;
  const row = await db.prepare('INSERT INTO limits(key, block, hits) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN block=excluded.block THEN hits+1 ELSE 1 END, block=excluded.block RETURNING hits').bind(key,block).first();
  return row.hits <= limit;
}
async function monday(env, query, variables) {
  const response = await fetch('https://api.monday.com/v2',{
    method:'POST',headers:{Authorization:env.NAL_MEDIA_MONDAY_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query,variables}), signal:AbortSignal.timeout(10000)
  });
  const data = await response.json();
  if (!response.ok || data.errors || !data.data) throw new Error('monday');
  return data.data;
}
async function find(env, board, column, value, fields) {
  const query = 'query($board:ID!,$column:String!,$value:String!,$fields:[String!]){items_page_by_column_values(board_id:$board,limit:100,columns:[{column_id:$column,column_values:[$value]}]){items{id name column_values(ids:$fields){id text}}}}';
  const data = await monday(env,query,{board:String(board),column,value,fields});
  return data.items_page_by_column_values.items.map(item=>({name:item.name, fields:Object.fromEntries(item.column_values.map(field=>[field.id,field.text]))}));
}
async function create(env, board, name, values) {
  await monday(env,'mutation($board:ID!,$name:String!,$values:JSON!){create_item(board_id:$board,item_name:$name,column_values:$values){id}}',{board:String(board),name,values:JSON.stringify(values)});
}
async function sendLink(password, recipient, token) {
  const socket = connect({hostname:'smtp.ionos.com',port:465},{secureTransport:'on'});
  socket.closed.catch(()=>{});
  socket.opened.catch(()=>{});
  const reader = socket.readable.getReader(), writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  let pending = '';
  const timeout = setTimeout(()=>socket.close().catch(()=>{}),12000);
  async function reply(code) {
    while (true) {
      const newline = pending.indexOf('\r\n');
      if (newline < 0) {
        const part = await reader.read();
        if (part.done) throw new Error('smtp');
        pending += decoder.decode(part.value,{stream:true});
        if (pending.length > 16384) throw new Error('smtp');
        continue;
      }
      const line = pending.slice(0,newline);
      pending = pending.slice(newline+2);
      if (line.startsWith(code+'-')) continue;
      if (!line.startsWith(code+' ')) throw new Error('smtp');
      return;
    }
  }
  async function command(line, code) {
    await writer.write(encoder.encode(line+'\r\n'));
    await reply(code);
  }
  const base64 = value=>btoa(String.fromCharCode(...encoder.encode(value)));
  try {
    await socket.opened;
    await reply('220');
    await command('EHLO nal-network.com','250');
    await command('AUTH LOGIN','334');
    await command(base64(sender),'334');
    await command(base64(password),'235');
    await command('MAIL FROM:<'+sender+'>','250');
    await command('RCPT TO:<'+recipient+'>','250');
    await command('DATA','354');
    await command(['From: NAL Media Access <'+sender+'>','To: '+recipient,'Subject: Your NAL Media Access sign-in link','Date: '+new Date().toUTCString(),'Message-ID: <'+crypto.randomUUID()+'@thenationalarenaleague.com>','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','','Confirm sign-in to NAL Media Access:','',''+origin+'/media/#sign-in='+token,'','This link expires in 10 minutes. If you did not request it, you can ignore this message.','.'].join('\r\n'),'250');
  } finally {
    clearTimeout(timeout);
    reader.releaseLock(); writer.releaseLock();
    await socket.close().catch(()=>{});
  }
}
const fields = [applicationId,'color_mm9k4npd','dropdown_mm9ktfdg','long_text_mm9k5fwj','date_mm9kq5qz','email_mm9kz2vb'];
const eventFields = [requestId,'text_mm9kzp7b','color_mm9kmcea','date_mm9krwfm','long_text_mm9kg79h','long_text_mm9kt7p0','email_mm9kt39x','dropdown_mm9ktd2k'];
const cookie = '__Host-nal-media';
const today = ()=>new Date().toISOString().slice(0,10);

async function ownApplications(env,email) {
  return (await find(env,applications,'email_mm9kz2vb',email,fields)).filter(item=>item.fields.email_mm9kz2vb?.trim().toLowerCase()===email);
}
function mayRequest(item) {
  return item.fields.color_mm9k4npd===approved && (!item.fields.date_mm9kq5qz || item.fields.date_mm9kq5qz>=today());
}
function reference(value) {
  if (!/^NAL-[A-Z0-9-]{36,39}$/i.test(value??'')) throw new Error('invalid');
  return value;
}
async function getSession(request,db) {
  const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-nal-media=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  return db.prepare('SELECT hash,email,application_id FROM sessions WHERE hash=? AND expires>unixepoch()').bind(await digest(token)).first();
}
export async function onRequest({request,env,params}) {
  const action = Array.isArray(params.action) ? params.action.join('/') : params.action;
  if (request.method !== 'POST' || !allowedOrigins.has(request.headers.get('Origin')) || request.headers.get('Origin') !== new URL(request.url).origin) return json({error:'Request not allowed.'},405);
  if (!env.NAL_MEDIA_DB || !env.NAL_MEDIA_MONDAY_TOKEN) return json({error:'Media Access is temporarily unavailable.'},503);
  const db = env.NAL_MEDIA_DB;
  try {
    const raw = await request.text();
    if (raw.length > 20000) throw new Error('invalid');
    let body;
    try { body=JSON.parse(raw); } catch { throw new Error('invalid'); }
    if (!body || typeof body !== 'object') throw new Error('invalid');
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!await allow(db,await digest('ip:'+ip),60,600)) return json({error:'Try again in a few minutes.'},429);
    if (action==='apply') {
      const email=emailAddress(body.email);
      const id=reference(body.id);
      const key=body.key;
      if(key!==undefined && !/^[a-f0-9]{64}$/.test(key)) throw new Error('invalid');
      const website=new URL(requireValue(body.profile,1000));
      if (!['http:','https:'].includes(website.protocol) || body.agreed!==true) throw new Error('invalid');
      const selectedTeams=selectedOrganizations(body.teams);if(!selectedTeams)return json({error:'Select at least one NAL organization.'},400);
      const values={
        [applicationId]:id,color_mm9k4npd:{label:'Submitted'},date_mm9kdrva:{date:today()},
        text_mm9kf89t:requireValue(body.person,180),email_mm9kz2vb:{email,text:email},
        text_mm9kxs9a:website.href,text_mm9kdhvb:requireValue(body.frequency,120),
        dropdown_mm9ks398:{ids:numberList(body.formats,8)},dropdown_mm9k1cgv:{ids:numberList(body.access,6)},
        long_text_mm9kfvtn:{text:[body.sample,body.sample2,body.sample3].filter(Boolean).map(x=>requireValue(x,1000)).join('\n')},
        long_text_mm9k5sxk:{text:requireValue(body.coverage)},text_mm9kf3jc:selectedTeams,
        text_mm9ks3nr:[body.assignment,body.assign_contact].filter(Boolean).map(x=>requireValue(x,500)).join(' — '),
        text_mm9krjm4:[body.relationship,body.relation_detail].filter(Boolean).map(x=>requireValue(x,1000)).join(' — '),
        boolean_mm9kzn2y:{checked:'true'}
      };
      if(body.phone) values.phone_mm9k6ttb={phone:requireValue(body.phone,40),countryShortName:'US'};
      const outlet=requireValue(body.outlet,180);
      if (!await allow(db,await digest('apply:'+email),5,3600)) return json({error:'Try again later.'},429);
      const existing=(await find(env,applications,applicationId,id,[applicationId,'email_mm9kz2vb']))[0];
      if (existing && existing.fields.email_mm9kz2vb?.toLowerCase()!==email) throw new Error('invalid');
      if (key!==undefined) {
        const hash=await digest(key);
        if(!existing) await db.prepare('INSERT OR IGNORE INTO application_keys(application_id,hash,email) VALUES(?,?,?)').bind(id,hash,email).run();
        const reserved=await db.prepare('SELECT hash,email FROM application_keys WHERE application_id=?').bind(id).first();
        if(!reserved || reserved.hash!==hash || reserved.email!==email) throw new Error('invalid');
      } else {
        // Do not let a legacy client bypass an existing access-key reservation.
        const reserved=await db.prepare('SELECT application_id FROM application_keys WHERE application_id=?').bind(id).first();
        if(reserved) throw new Error('invalid');
      }
      if (!existing) await create(env,applications,outlet,values);
      return json({id});
    }
    if (action==='key-sign-in') {
      const email=emailAddress(body.email);
      const key=typeof body.key==='string'?body.key.trim().toLowerCase():'';
      const standardKey=/^[a-f0-9]{64}$/.test(key);
      // Temporary, app-scoped login code for the Commissioner's demonstration only.
      const frontOfficeDemo=email==='frontoffice@thenationalarenaleague.com';
      const demoId=frontOfficeDemo?'NAL-07f35e12-4b33-4191-a480-4647da3042f3':'NAL-6872302e-1ed2-4906-ac8a-12c62c253eff';
      const demoKey=!standardKey&&(frontOfficeDemo||email==='brandon@thenationalarenaleague.com')&&/^[a-z0-9]{7,16}$/.test(key);
      if(!standardKey&&!demoKey) throw new Error('invalid');
      if(!await allow(db,await digest('key:'+email),10,600)) return json({error:'Try again in a few minutes.'},429);
      if(demoKey&&!await allow(db,await digest('demo-key:'+email),5,3600)) return json({error:'Too many attempts. Try again in an hour.'},429);
      const record=await db.prepare('SELECT application_id,email FROM application_keys WHERE hash=? AND email=?').bind(await digest(demoKey&&frontOfficeDemo?'demo-key:'+email+':'+key:key),email).first();
      if(!record || (demoKey&&record.application_id!==demoId)) return json({error:'Check your email and private access key.'},401);
      const account=(await ownApplications(env,email)).find(item=>item.fields[applicationId]===record.application_id);
      if(!account || (demoKey&&((frontOfficeDemo?account.fields.color_mm9k4npd!=='Declined':!mayRequest(account))||today()>'2026-12-22'))) return json({error:'Check your email and private access key.'},401);
      const token=randomToken();
      await db.prepare('INSERT INTO sessions(hash,email,expires,application_id) VALUES(?,?,unixepoch()+3600,?)').bind(await digest(token),email,record.application_id).run();
      return json({ok:true},200,{'Set-Cookie':cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600'});
    }
    if (action==='email') {
      if(!env.NAL_MEDIA_SMTP_PASSWORD) return json({error:'Email sign-in is currently unavailable. Use your private access key.'},503);
      const email=emailAddress(body.email);
      if (await allow(db,await digest('email:'+email),3,1800) && (await ownApplications(env,email)).length) {
        const token=randomToken(), hash=await digest(token);
        await db.prepare('INSERT INTO links(hash,email,expires) VALUES(?,?,unixepoch()+?)').bind(hash,email,ttl).run();
        try { await sendLink(env.NAL_MEDIA_SMTP_PASSWORD,email,token); }
        catch (error) { await db.prepare('DELETE FROM links WHERE hash=?').bind(hash).run(); throw error; }
      }
      return json({ok:true});
    }
    if (action==='sign-in') {
      if (!/^[a-f0-9]{64}$/.test(body.token??'')) throw new Error('invalid');
      const row=await db.prepare('DELETE FROM links WHERE hash=? AND expires>unixepoch() RETURNING email').bind(await digest(body.token)).first();
      if (!row) return json({error:'This link has expired or was already used. Request a new one.'},400);
      const token=randomToken();
      await db.prepare('INSERT INTO sessions(hash,email,expires) VALUES(?,?,unixepoch()+3600)').bind(await digest(token),row.email).run();
      return json({ok:true},200,{'Set-Cookie':cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600'});
    }
    const session=await getSession(request,db);
    if (action==='sign-out') {
      if (session) await db.prepare('DELETE FROM sessions WHERE hash=?').bind(session.hash).run();
      return json({ok:true},200,{'Set-Cookie':cookie+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'});
    }
    if (!session) return json({error:'Sign in to view your application.'},401);
    const rows=(await ownApplications(env,session.email)).filter(item=>!session.application_id || item.fields[applicationId]===session.application_id);
    if (action==='status') {
      const events=(await find(env,requests,'email_mm9kt39x',session.email,eventFields)).filter(item=>item.fields.email_mm9kt39x?.trim().toLowerCase()===session.email && (!session.application_id || item.fields.text_mm9kzp7b===session.application_id));
      return json({applications:rows.map(({name,fields:f})=>({name,id:f[applicationId],status:f.color_mm9k4npd==='Declined'?'Not Approved':f.color_mm9k4npd,access:f.color_mm9k4npd==='Declined'?'':f.dropdown_mm9ktfdg,message:f.color_mm9k4npd==='Declined'?"At this time, your media application has not been approved. However, you are more than welcome to apply again at a later date.":f.long_text_mm9k5fwj,expires:f.date_mm9kq5qz,mayRequest:mayRequest({fields:f})})),events:events.map(({name,fields:f})=>({name,id:f[requestId],application:f.text_mm9kzp7b,status:f.color_mm9kmcea,date:f.date_mm9krwfm,message:f.long_text_mm9kg79h,access:f.long_text_mm9kt7p0,type:f.dropdown_mm9ktd2k}))});
    }
    if (action==='event' || action==='request') {
      const app=rows.find(item=>item.fields[applicationId]===body.application && mayRequest(item));
      if (!app) return json({error:'Active media approval is required.'},403);
      const legacy=action==='event';
      const access=numberList([body.access],legacy?4:6);
      const eventBased=legacy || [1,2,3].includes(access[0]);
      const id=reference(body.id);
      const date=eventBased?requireValue(body.date,10):(body.date?requireValue(body.date,10):'');
      if (date && (!/^\d{4}-\d\d-\d\d$/.test(date) || date<today() || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)) throw new Error('invalid');
      const name=requireValue(body.event,180);
      const crew=eventBased?requireValue(body.crew):(body.crew?requireValue(body.crew):'');
      const details=legacy?'':requireValue(body.details);
      const host=selectedOrganizations(body.host);if(!host)return json({error:'Select at least one NAL organization.'},400);
      if (!await allow(db,await digest('event:'+session.email),10,3600)) return json({error:'Try again later.'},429);
      const existing=(await find(env,requests,requestId,id,[requestId,'email_mm9kt39x','text_mm9kzp7b']))[0];
      if (existing && (existing.fields.email_mm9kt39x?.toLowerCase()!==session.email || existing.fields.text_mm9kzp7b!==body.application)) throw new Error('invalid');
      const values={[requestId]:id,text_mm9kzp7b:body.application,text_mm9kpxta:app.name,date_mm9k2v95:{date:today()},color_mm9kmcea:{label:'Submitted'},dropdown_mm9ktd2k:{ids:access},email_mm9kt39x:{email:session.email,text:session.email}};
      if(date) values.date_mm9krwfm={date};
      if(crew) values.long_text_mm9kcfez={text:crew};
      if(details) values.long_text_mma28r20={text:details};
      if(host) values.text_mm9kxss7=host;
      if (!existing) await create(env,requests,name,values);
      return json({id});
    }
    return json({error:'Page not found.'},404);
  } catch(error) {
    if (error.message==='invalid' || error.name==='TypeError' && error.message.includes('URL')) return json({error:'Check the information entered and try again.'},400);
    console.error('NAL Media endpoint failed',action,error.message==='smtp'?'smtp':error.message==='monday'?'monday':'runtime');
    return json({error:'We could not complete that request. Please try again.'},502);
  }
}
