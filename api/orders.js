const F='name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus paymentGatewayNames totalPriceSet{shopMoney{amount}} totalDiscountsSet{shopMoney{amount}} totalRefundedSet{shopMoney{amount}} shippingAddress{city province} lineItems(first:15){nodes{title quantity originalUnitPriceSet{shopMoney{amount}}}}';
const FC=F.replace('shippingAddress{city province}','shippingAddress{city province} customer{id displayName}');
let cache={tok:null,exp:0};
async function getToken(shop){
  if(process.env.SHOPIFY_TOKEN)return process.env.SHOPIFY_TOKEN;
  const id=process.env.SHOPIFY_CLIENT_ID,secret=process.env.SHOPIFY_CLIENT_SECRET;
  if(!id||!secret)return null;
  if(cache.tok&&Date.now()<cache.exp)return cache.tok;
  const r=await fetch(`https://${shop}/admin/oauth/access_token`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:id,client_secret:secret})});
  const raw=await r.text();let j={};try{j=JSON.parse(raw)}catch(e){}
  if(!r.ok||!j.access_token)throw new Error('Token exchange failed ('+r.status+') at '+shop+': '+raw.replace(/\s+/g,' ').slice(0,240)+' [id length '+id.length+', secret length '+secret.length+']');
  cache={tok:j.access_token,exp:Date.now()+((j.expires_in||86400)-300)*1000};
  return cache.tok;
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const store=(process.env.SHOPIFY_STORE||'').replace(/^https?:\/\//,'').replace(/\/$/,'');
  if(!store||!(process.env.SHOPIFY_TOKEN||(process.env.SHOPIFY_CLIENT_ID&&process.env.SHOPIFY_CLIENT_SECRET)))return res.status(503).json({code:'not_configured',error:'Shopify is not configured'});
  const body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
  const since=String(body.since||'');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(since))return res.status(400).json({error:'bad since'});
  const mk=f=>`query($after:String){ orders(first:100, after:$after, query:"created_at:>='${since}'", sortKey:CREATED_AT, reverse:true){ pageInfo{hasNextPage endCursor} nodes{${f}} } }`;
  try{
    const tok=await getToken(store);
    const run=async f=>{const r=await fetch(`https://${store}/admin/api/2025-07/graphql.json`,{method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':tok},body:JSON.stringify({query:mk(f),variables:{after:body.after||null}})});const j=await r.json().catch(()=>({}));return {r,j}};
    let {r,j}=await run(FC);
    if((!r.ok||j.errors)&&/customer|protected|access denied/i.test(JSON.stringify(j.errors||''))){({r,j}=await run(F));if(r.ok&&!j.errors)j.noCustomer=true}
    if(!r.ok||j.errors)return res.status(502).json({error:(j.errors&&(j.errors[0].message||String(j.errors)))||('Shopify HTTP '+r.status)});
    res.status(200).json({data:j.data,noCustomer:!!j.noCustomer});
  }catch(e){res.status(502).json({error:String(e.message||e)})}
}
