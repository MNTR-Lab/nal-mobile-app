// Public NAL show archives. Central source preferred, with legacy publication evidence
// for coach episodes already public on NAL but not enabled in MNTR's VOD catalog.
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(x,status=200)=>Response.json(x,{status,headers});
function key(value){const t=String(value||'').toLowerCase().replace(/sound the sirens?\b/g,'sound the sirens');const n=t.match(/episode\s*[-:#]?\s*(\d+)/);const show=t.includes('inside the slaughterhouse')?'inside the slaughterhouse':t.includes('sound the sirens')?'sound the sirens':t.includes('around the nal')?'around the nal':'';return show&&n?show+':'+Number(n[1]):t.replace(/[^a-z0-9]/g,'');}
function videoURL(raw){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return '';if(u.hostname==='media.mntrplus.com'&&u.pathname.startsWith('/media/')&&u.pathname.toLowerCase().endsWith('.mp4'))return u.href;if(['dropbox.com','www.dropbox.com'].includes(u.hostname)&&u.pathname.toLowerCase().endsWith('.mp4')){u.searchParams.delete('dl');u.searchParams.delete('st');u.searchParams.set('raw','1');return u.href;}}catch{}return '';}
export async function onRequestGet({env,request}){
 const kind=new URL(request.url).searchParams.get('kind');if(!['around','coaches'].includes(kind))return json({error:'Unknown archive'},404);
 if(!env.NAL_FEATURED_DB)return json({error:'Catalog unavailable'},503);
 const art=new URL(request.url).searchParams.get('art');
 if(art){
   const slots={'inside-the-slaughterhouse':'series:nal-network/Inside the Slaughterhouse','sound-the-siren':'series:nal-team-southwest-kansas/Sound the Siren'};
   if(kind!=='coaches'||!Object.hasOwn(slots,art))return json({error:'Artwork not found'},404);
   try{
     const row=await env.NAL_FEATURED_DB.prepare('SELECT image FROM tv_feature WHERE slot=?').bind(slots[art]).first();
     const data=String(row?.image||'').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
     if(!data)return json({error:'Artwork not found'},404);
     return new Response(Uint8Array.from(atob(data[2]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/'+data[1],'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
   }catch{return json({error:'Artwork unavailable'},503);}
 }
 try{
 const isAround=kind==='around';
 const legacy= isAround?Promise.resolve([]):fetch('https://nal-network-video-api.bikard.workers.dev/videos?category=Coaches%20Shows',{signal:AbortSignal.timeout(6000)}).then(async r=>{if(!r.ok)return [];const p=await r.json();return p.ok&&Array.isArray(p.videos)?p.videos.filter(v=>v.status==='Published'&&v.category==='Coaches Shows'&&/^\d{4}-\d{2}-\d{2}$/.test(v.publishDate)&&v.publishDate<=new Date().toISOString().slice(0,10)):[]}).catch(()=>[]);
 const sql=`
 SELECT c.id,c.title,c.description,c.source_url,c.art_id,c.thumbnail_url,m.channels,
   json_extract(c.organization,'$.show') AS show,json_extract(c.organization,'$.episode') AS episode,json_extract(c.organization,'$.teams') AS teams,
   json_extract(c.organization,'$.air_date') AS air_date,json_extract(c.organization,'$.year') AS year,
   m.episode AS tv_episode,m.vod,
   (m.vod=1 AND EXISTS(SELECT 1 FROM json_each(m.channels) WHERE value='nal-network')
      AND EXISTS(SELECT 1 FROM tv_vod_settings WHERE id=1 AND enabled=1)) AS public_vod
 FROM media_catalog c JOIN media_catalog_grants g ON g.media_id=c.id AND g.network='nal'
 JOIN tv_media m ON m.url=c.source_url
 WHERE m.access='Free'
 AND NOT EXISTS(SELECT 1 FROM hidden_channels WHERE channel='nal-network')
 AND NOT EXISTS(SELECT 1 FROM json_each(m.channels) j JOIN tv_access a ON a.channel=j.value WHERE a.level!='Free')
 AND COALESCE(json_extract(c.organization,'$.tags'),'') NOT LIKE '%IN SEASON%'
 AND (COALESCE(json_extract(c.organization,'$.air_date'),'')='' OR json_extract(c.organization,'$.air_date')<=date('now'))
 AND ${isAround?"(m.folder='NAL Network/Around the NAL' OR lower(json_extract(c.organization,'$.show'))='around the nal')":"(lower(json_extract(c.organization,'$.show')) IN ('inside the slaughterhouse','sound the sirens','sound the siren') OR lower(m.folder) LIKE 'nal network/coaches shows/%' OR lower(json_extract(c.organization,'$.category')) LIKE '%coaches shows%')"}
 ORDER BY c.updated_at DESC LIMIT 200`;
 const [{results},published]=await Promise.all([env.NAL_FEATURED_DB.prepare(sql).all(),legacy]);
 const old=new Map(published.map(v=>[key(v.title),v]));
 const data=[],seen=new Set();
 for(const item of results||[]){
   const match=old.get(key(item.title));
   if(!item.public_vod&&(!match||isAround))continue;
   const url=videoURL(item.source_url);if(!url)continue;
   const episode=Number(String(item.tv_episode||item.episode||'').match(/\d+/)?.[0])||0;
   const k=key(item.title);if(seen.has(k))continue;seen.add(k);
   const image=/^[a-f0-9-]{36}$/.test(item.art_id||'')?'/api/nal-tv/artwork?id='+item.art_id:match?.thumbnailUrl||'';
   let teamSlugs=[];try{teamSlugs=JSON.parse(item.channels||'[]').filter(x=>typeof x==='string'&&x.startsWith('nal-team-')).map(x=>x.slice(9));}catch{}
   const show=String(item.show||'').toLowerCase();
   if(show==='inside the slaughterhouse')teamSlugs.push('omaha-beef');
   if(['sound the siren','sound the sirens'].includes(show))teamSlugs.push('southwest-kansas-storm');
   data.push({id:String(match?.id||item.id),title:item.title,description:item.description||match?.description||'',url,image,episode,year:Number(item.year)||0,airDate:item.air_date||match?.publishDate||'',central:true,showName:item.show||'',teamSlugs:[...new Set(teamSlugs)],team:match?.team||item.teams||''});
 }
 data.sort((a,b)=>isAround?(b.year-a.year||b.episode-a.episode||b.airDate.localeCompare(a.airDate)):(b.episode-a.episode||b.airDate.localeCompare(a.airDate)||a.title.localeCompare(b.title)));
 return json({success:true,data});
 }catch{return json({error:'Catalog unavailable'},503);}
}
