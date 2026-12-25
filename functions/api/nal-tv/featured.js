// Read-only NAL homepage feature. Never expose unpublished or subscriber-only media.
export async function onRequestGet({env, request}) {
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  if (!env.NAL_FEATURED_DB) return Response.json({error:'Featured program unavailable'},{status:503,headers});
  try {
    const rows=await env.NAL_FEATURED_DB.prepare(`
      SELECT m.title,m.episode,m.description,m.url,c.art_id,c.thumbnail_url,
        json_extract(c.organization,'$.air_date') AS air_date
      FROM tv_media m JOIN media_catalog c ON c.source_url=m.url
      JOIN media_catalog_grants g ON g.media_id=c.id AND g.network='nal'
      WHERE m.folder='NAL Network/Around the NAL' AND m.vod=1 AND m.access='Free'
        AND EXISTS(SELECT 1 FROM json_each(m.channels) WHERE value='nal-network')
        AND NOT EXISTS(SELECT 1 FROM hidden_channels WHERE channel='nal-network')
        AND NOT EXISTS(SELECT 1 FROM json_each(m.channels) j JOIN tv_access a ON a.channel=j.value WHERE a.level!='Free')
        AND EXISTS(SELECT 1 FROM tv_vod_settings WHERE id=1 AND enabled=1)
        AND COALESCE(json_extract(c.organization,'$.tags'),'') NOT LIKE '%IN SEASON%'
        AND (COALESCE(json_extract(c.organization,'$.air_date'),'')='' OR json_extract(c.organization,'$.air_date')<=date('now'))
      ORDER BY CAST(COALESCE(json_extract(c.organization,'$.year'),'0') AS INTEGER) DESC,
        CAST(m.episode AS INTEGER) DESC, c.updated_at DESC
      LIMIT 20`).all();
    for(const item of rows.results||[]){
      let u;try{u=new URL(item.url)}catch{continue}
      if(u.protocol!=='https:'||u.username||u.password)continue;
      if(!(u.hostname==='media.mntrplus.com' && u.pathname.startsWith('/media/') && u.pathname.toLowerCase().endsWith('.mp4')) &&
         !(['dropbox.com','www.dropbox.com'].includes(u.hostname) && u.pathname.toLowerCase().endsWith('.mp4')))continue;
      if(['dropbox.com','www.dropbox.com'].includes(u.hostname)){u.searchParams.delete('dl');u.searchParams.set('raw','1');}
      const title=String(item.title||'Around the NAL');
      const episode=String(item.episode||'');
      const name=episode&&!/episode\s*\d+/i.test(title)?title+' (Episode '+episode+')':title;
      const poster=/^[a-f0-9-]{36}$/.test(item.art_id||'')?'/api/nal-tv/artwork?id='+item.art_id:'';
      return Response.json({title:name,description:item.description||'',url:u.href,poster},{headers});
    }
    return Response.json({error:'No published program'},{status:404,headers});
  } catch { return Response.json({error:'Featured program unavailable'},{status:503,headers}); }
}
