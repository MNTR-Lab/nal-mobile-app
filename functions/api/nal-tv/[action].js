// Same-origin proxy for the public, read-only NAL broadcast endpoints.
export async function onRequestGet({request,params}){
 const action=params.action;
 if(!['guide','tune'].includes(action))return new Response('Not found',{status:404});
 const src=new URL(request.url),url=new URL('/api/'+action,'https://nal-network-broadcast.bikard.workers.dev');
 url.search=src.search;
 try{const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)});return new Response(r.body,{status:r.status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
 catch{return Response.json({error:'Programming feed unavailable'},{status:502,headers:{'Cache-Control':'no-store'}})}
}