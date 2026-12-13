let cache={tok:null,exp:0};
async function getToken(shop){
  if(process.env.SHOPIFY_TOKEN)return process.env.SHOPIFY_TOKEN;
  const id=process.env.SHOPIFY_CLIENT_ID,secret=process.env.SHOPIFY_CLIENT_SECRET;
  if(!id||!secret)return null;
  if(cache.tok&&Date.now()<cache.exp)return cache.tok;
  const r=await fetch(`https://${shop}/admin/oauth/access_token`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:id,client_secret:secret})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.access_token)throw new Error('Token exchange failed ('+r.status+')');
  cache={tok:j.access_token,exp:Date.now()+((j.expires_in||86400)-300)*1000};
  return cache.tok;
}
const FP='displayName numberOfOrders amountSpent{amount} phone defaultAddress{city phone}';
const FN='displayName numberOfOrders amountSpent{amount} defaultAddress{city}';
const digits=s=>String(s||'').replace(/\D/g,'').slice(-10);
export default async function handler(req,res){
  const store=(process.env.SHOPIFY_STORE||'').replace(/^https?:\/\//,'').replace(/\/$/,'');
  if(!store)return res.status(503).json({code:'not_configured'});
  try{
    const tok=await getToken(store);
    if(!tok)return res.status(503).json({code:'not_configured'});
    const run=async(f,after)=>{const q=`query($after:String){ customers(first:100, after:$after, query:"orders_count:>=1"){ pageInfo{hasNextPage endCursor} nodes{${f}} } }`;
      const r=await fetch(`https://${store}/admin/api/2025-07/graphql.json`,{method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':tok},body:JSON.stringify({query:q,variables:{after}})});
      return {r,j:await r.json().catch(()=>({}))}};
    let f=FP,noPhone=false,after=null,all=[];
    for(let i=0;i<80;i++){
      let {r,j}=await run(f,after);
      if((!r.ok||j.errors)&&f===FP&&/phone|protected|access/i.test(JSON.stringify(j.errors||''))){f=FN;noPhone=true;all=[];after=null;i=-1;continue}
      if(!r.ok||j.errors)return res.status(502).json({error:(j.errors&&j.errors[0].message)||('Shopify HTTP '+r.status)});
      const c=j.data.customers;all.push(...c.nodes);
      if(!c.pageInfo.hasNextPage)break;after=c.pageInfo.endCursor;
    }
    const g=new Map();let k=0;
    for(const c of all){
      const d=digits(c.phone||(c.defaultAddress&&c.defaultAddress.phone));
      const key=d.length===10?'p'+d:'c'+(k++);
      const o=g.get(key)||{name:c.displayName||'Guest',city:(c.defaultAddress&&c.defaultAddress.city)||'',n:0,v:0,rec:0,best:0};
      const n=+c.numberOfOrders||0;o.n+=n;o.v+=+(c.amountSpent&&c.amountSpent.amount)||0;o.rec++;
      if(n>o.best){o.best=n;o.name=c.displayName||o.name;o.city=(c.defaultAddress&&c.defaultAddress.city)||o.city}
      g.set(key,o);
    }
    const list=[...g.values()];
    const merged=list.filter(x=>x.rec>1).length;
    const mk=x=>({name:x.name,city:x.city,n:x.n,v:Math.round(x.v),rec:x.rec});
    const topV=[...list].sort((a,b)=>b.v-a.v||b.n-a.n).slice(0,30).map(mk);
    list.sort((a,b)=>b.n-a.n||b.v-a.v);
    res.setHeader('Cache-Control','s-maxage=1800, stale-while-revalidate=86400');
    res.status(200).json({asOf:new Date().toISOString(),customerRecords:all.length,people:list.length,repeat:list.filter(x=>x.n>1).length,mergedByPhone:merged,noPhone,top:list.slice(0,30).map(mk),topV});
  }catch(e){res.status(502).json({error:String(e.message||e)})}
}
