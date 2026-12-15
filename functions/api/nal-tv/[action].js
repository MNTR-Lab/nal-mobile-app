// Same-origin proxy for the public, read-only NAL broadcast endpoints.
export async function onRequestGet({request,params}){
 const action=params.action;
 if(!['guide','tune','artwork'].includes(action))return new Response('Not found',{status:404});
 const src=new URL(request.url),url=new URL('/api/'+action,'https://nal-network-broadcast.bikard.workers.dev');
 url.search=src.search;
 try{const r=await fetch(url,{headers:{Accept:action==='artwork'?'image/jpeg':'application/json'},signal:AbortSignal.timeout(12000)});return new Response(r.body,{status:r.status,headers:{'Content-Type':action==='artwork'&&r.ok?'image/jpeg':'application/json; charset=utf-8','Cache-Control':action==='artwork'&&r.ok?'public, max-age=86400':'no-store','X-Content-Type-Options':'nosniff'}})}
 catch{return Response.json({error:'Programming feed unavailable'},{status:502,headers:{'Cache-Control':'no-store'}})}
}
export async function onRequestPost({request,params}){
 if(params.action!=='activity')return new Response('Not found',{status:404});
 const origin=request.headers.get('Origin'),src=new URL(request.url);
 if(origin!==src.origin||!['https://nal-network.com','https://www.nal-network.com'].includes(origin))return new Response('Forbidden',{status:403});
 const body=await request.text();if(body.length>2048)return new Response('Too large',{status:413});
 try{const r=await fetch('https://nal-network-broadcast.bikard.workers.dev/api/activity',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(5000)});return new Response(r.status===204?null:r.body,{status:r.status,headers:{'Cache-Control':'no-store'}})}catch{return new Response('Unavailable',{status:502})}
}
