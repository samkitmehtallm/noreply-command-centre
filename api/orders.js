const F='name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus paymentGatewayNames totalPriceSet{shopMoney{amount}} totalDiscountsSet{shopMoney{amount}} totalRefundedSet{shopMoney{amount}} shippingAddress{city province} customer{id displayName} lineItems(first:15){nodes{title quantity originalUnitPriceSet{shopMoney{amount}}}}';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const store=process.env.SHOPIFY_STORE,token=process.env.SHOPIFY_TOKEN;
  if(!store||!token)return res.status(503).json({code:'not_configured',error:'Shopify is not configured'});
  const body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
  const since=String(body.since||'');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(since))return res.status(400).json({error:'bad since'});
  const q=`query($after:String){ orders(first:100, after:$after, query:"created_at:>='${since}'", sortKey:CREATED_AT, reverse:true){ pageInfo{hasNextPage endCursor} nodes{${F}} } }`;
  try{
    const r=await fetch(`https://${store.replace(/^https?:\/\//,'')}/admin/api/2025-07/graphql.json`,{method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':token},body:JSON.stringify({query:q,variables:{after:body.after||null}})});
    const j=await r.json();
    if(!r.ok||j.errors)return res.status(502).json({error:(j.errors&&(j.errors[0].message||String(j.errors)))||('Shopify HTTP '+r.status)});
    res.status(200).json({data:j.data});
  }catch(e){res.status(502).json({error:String(e.message||e)})}
}
