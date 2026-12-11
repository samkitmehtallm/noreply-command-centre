import {get,put} from '@vercel/blob';
import seed from '../seed.json' with {type:'json'};
const P='noreply/data.json';
async function load(){
  let d=null;
  try{const r=await get(P,{access:'private'});if(r&&r.statusCode===200){const t=await new Response(r.stream).text();d=JSON.parse(t)}}catch(e){}
  if(!d)return {costs:seed.costs,rates:seed.rates};
  d.costs=d.costs||{};
  for(const k of Object.keys(seed.costs)){const c=d.costs[k];if(!c||c.source!=='Edited in app')d.costs[k]=seed.costs[k]}
  if(!d.rates||(d.rates.v||0)<(seed.rates.v||0))d.rates=seed.rates;
  return d;
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method==='GET')return res.status(200).json(await load());
    if(req.method==='POST'){
      const b=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
      const d=await load();const p=String(b.path||'');
      if(p==='settings/rates'&&b.data&&typeof b.data==='object'){
        const o={};for(const k of Object.keys(seed.rates))o[k]=Number(b.data[k])>=0?Number(b.data[k]):seed.rates[k];o.v=seed.rates.v||0;d.rates=o;
      }else if(/^costs\/[a-z0-9]{1,120}$/.test(p)&&b.data){
        const c=b.data;d.costs[p.slice(6)]={key:p.slice(6),name:String(c.name||'').slice(0,200),cost:c.cost===null?null:(Number(c.cost)>=0?Number(c.cost):null),source:String(c.source||'Edited in app').slice(0,100),...(c.price!=null?{price:Number(c.price)}:{})};
      }else return res.status(400).json({error:'bad path'});
      await put(P,JSON.stringify(d),{access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json'});
      return res.status(200).json({ok:true});
    }
    res.status(405).json({error:'method'});
  }catch(e){res.status(500).json({error:String(e.message||e)})}
}
