import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Content-Type":"application/json"};
const reply = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const isText=(v:unknown):v is string=>typeof v==="string";
const money=(v:unknown)=>Number.isFinite(Number(v))&&Number(v)>0&&Math.round(Number(v)*100)===Number(v)*100;
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(!["GET","POST"].includes(req.method))return reply({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const auth=req.headers.get("Authorization")??"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!anon||!service||!token)return reply({error:"Authentication required"},401);
 const identity=await createClient(url,anon,{auth:{persistSession:false}}).auth.getUser(token);
 if(identity.error||!identity.data.user)return reply({error:"Invalid session"},401);
 const user=identity.data.user,db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const profile=await db.from("profiles").select("id,role,is_active").eq("id",user.id).maybeSingle();
 if(profile.error||!profile.data?.is_active)return reply({error:"Active VTG profile required"},403);
 const admin=profile.data.role==="admin",rider=profile.data.role==="rider";
 if(req.method==="GET"){
  if(!admin&&!rider)return reply({error:"Rider or administrator access required"},403);
  const [deliveries,earnings,payouts,settings]=await Promise.all([
   (admin?db.from("vtg_rider_deliveries").select("id,order_id,rider_id,buyer_id,delivery_fee,currency,status,delivery_note,proof_url,created_at,completed_at,buyer_confirmed_at").order("created_at",{ascending:false}).limit(200):db.from("vtg_rider_deliveries").select("id,order_id,rider_id,buyer_id,delivery_fee,currency,status,delivery_note,proof_url,created_at,completed_at,buyer_confirmed_at").eq("rider_id",user.id).order("created_at",{ascending:false}).limit(200)),
   db.from("vtg_rider_earnings").select("id,delivery_id,rider_id,gross_amount,commission_percent,commission_amount,net_amount,currency,status,created_at,available_at,paid_at").eq(admin?"status":"rider_id",admin?"pending":user.id).order("created_at",{ascending:false}).limit(200),
   db.from("vtg_rider_payout_requests").select("id,rider_id,amount,currency,bank_name,account_name,account_number_last4,status,admin_note,created_at,reviewed_at,paid_at").eq(admin?"status":"rider_id",admin?"pending":user.id).order("created_at",{ascending:false}).limit(200),
   db.from("vtg_rider_settings").select("commission_percent,currency,updated_at").eq("id",true).single()
  ]);
  if(deliveries.error||earnings.error||payouts.error||settings.error)return reply({error:"Rider records unavailable"},500);
  const total=(rows:any[],status:string)=>rows.filter(x=>x.status===status).reduce((n,x)=>n+Number(x.net_amount||0),0);
  return reply({deliveries:deliveries.data??[],earnings:earnings.data??[],payouts:payouts.data??[],settings:settings.data,summary:{pending:total(earnings.data??[],"pending"),available:total(earnings.data??[],"available"),requested:total(earnings.data??[],"requested"),paid:total(earnings.data??[],"paid")}});
 }
 const body=await req.json().catch(()=>({})),action=body.action;
 if(action==="assign_delivery"){
  if(!admin)return reply({error:"Administrator access required"},403);
  const orderId=body.order_id,riderId=body.rider_id,fee=Number(body.delivery_fee),currency=body.currency||"NGN";
  if(!isText(orderId)||!isText(riderId)||!money(fee)||!["NGN","USD","CNY"].includes(currency))return reply({error:"A valid order, rider, delivery fee and currency are required"},400);
  const [order,target]=await Promise.all([db.from("trade_orders").select("id,buyer_id,status").eq("id",orderId).maybeSingle(),db.from("profiles").select("id,role,is_active").eq("id",riderId).maybeSingle()]);
  if(!order.data)return reply({error:"Order not found"},404);
  if(!target.data?.is_active||target.data.role!=="rider")return reply({error:"Select an active VTG rider account"},400);
  const saved=await db.from("vtg_rider_deliveries").upsert({order_id:orderId,rider_id:riderId,buyer_id:order.data.buyer_id,delivery_fee:fee,currency,status:"assigned",assigned_by:user.id},{onConflict:"order_id"}).select().single();
  if(saved.error)return reply({error:saved.error.message},400);
  return reply({delivery:saved.data},201);
 }
 if(action==="update_delivery"){
  if(!rider)return reply({error:"Rider account required"},403);
  const id=body.delivery_id,status=body.status;
  if(!isText(id)||!["picked_up","delivered_pending_confirmation"].includes(status))return reply({error:"Invalid delivery update"},400);
  const patch:any={status,updated_at:new Date().toISOString()};
  if(isText(body.delivery_note))patch.delivery_note=body.delivery_note.slice(0,1000);
  if(isText(body.proof_url))patch.proof_url=body.proof_url.slice(0,1000);
  const saved=await db.from("vtg_rider_deliveries").update(patch).eq("id",id).eq("rider_id",user.id).in("status",status==="picked_up"?["assigned"]:["picked_up"]).select().maybeSingle();
  if(saved.error||!saved.data)return reply({error:"Delivery not found or status transition not allowed"},409);
  return reply({delivery:saved.data});
 }
 if(action==="confirm_delivery"){
  const id=body.delivery_id;
  if(!isText(id))return reply({error:"Delivery reference required"},400);
  const delivery=await db.from("vtg_rider_deliveries").select("*").eq("id",id).maybeSingle();
  if(!delivery.data)return reply({error:"Delivery not found"},404);
  if(!admin&&delivery.data.buyer_id!==user.id)return reply({error:"Only the buyer or an administrator can confirm delivery"},403);
  if(!["delivered_pending_confirmation","completed"].includes(delivery.data.status))return reply({error:"Rider has not marked this delivery as delivered"},409);
  if(delivery.data.status==="completed")return reply({message:"Delivery already confirmed"});
  const settings=await db.from("vtg_rider_settings").select("commission_percent").eq("id",true).single();
  if(settings.error)return reply({error:"Commission settings unavailable"},500);
  const rate=Number(settings.data.commission_percent),gross=Number(delivery.data.delivery_fee),commission=Math.round(gross*rate)/100,net=Math.round((gross-commission)*100)/100;
  const [updated,earning]=await Promise.all([
   db.from("vtg_rider_deliveries").update({status:"completed",completed_at:new Date().toISOString(),buyer_confirmed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).eq("status","delivered_pending_confirmation").select().maybeSingle(),
   db.from("vtg_rider_earnings").upsert({delivery_id:id,rider_id:delivery.data.rider_id,gross_amount:gross,commission_percent:rate,commission_amount:commission,net_amount:net,currency:delivery.data.currency,status:"available",available_at:new Date().toISOString()},{onConflict:"delivery_id"}).select().single()
  ]);
  if(updated.error||!updated.data||earning.error)return reply({error:"Could not finalise delivery earnings; contact VTG support"},500);
  return reply({message:"Delivery confirmed and rider earnings released",earning:earning.data});
 }
 if(action==="request_payout"){
  if(!rider)return reply({error:"Rider account required"},403);
  const amount=Number(body.amount),currency=body.currency,bank=body.bank_name,name=body.account_name,last4=body.account_number_last4;
  if(!money(amount)||!["NGN","USD","CNY"].includes(currency)||!isText(bank)||!isText(name)||!/^\d{4}$/.test(last4||""))return reply({error:"Enter amount, currency, bank name, account name and final four account digits"},400);
  const earnings=await db.from("vtg_rider_earnings").select("id,net_amount").eq("rider_id",user.id).eq("currency",currency).eq("status","available");
  const available=(earnings.data??[]).reduce((n:any,x:any)=>n+Number(x.net_amount),0);
  if(Math.abs(amount-available)>0.009)return reply({error:"Payout requests must cover the full available balance in the selected currency in this initial release."},409);
  const created=await db.from("vtg_rider_payout_requests").insert({rider_id:user.id,amount,currency,bank_name:bank.slice(0,120),account_name:name.slice(0,120),account_number_last4:last4}).select().single();
  if(created.error)return reply({error:created.error.message},400);
  const ids=(earnings.data??[]).map((x:any)=>x.id);
  let left=amount;
  for(const row of earnings.data??[]){if(left<=0)break;await db.from("vtg_rider_earnings").update({status:"requested"}).eq("id",row.id);left-=Number(row.net_amount);}
  return reply({message:"Payout request submitted for administrator review",payout:created.data},201);
 }
 if(action==="review_payout"){
  if(!admin)return reply({error:"Administrator access required"},403);
  const id=body.payout_id,decision=body.decision,note=isText(body.admin_note)?body.admin_note.slice(0,500):null;
  if(!isText(id)||!["paid","rejected"].includes(decision))return reply({error:"Choose paid or rejected"},400);
  const payout=await db.from("vtg_rider_payout_requests").select("*").eq("id",id).eq("status","pending").maybeSingle();
  if(!payout.data)return reply({error:"Pending payout request not found"},404);
  const result=await db.from("vtg_rider_payout_requests").update({status:decision,admin_note:note,reviewed_by:user.id,reviewed_at:new Date().toISOString(),paid_at:decision==="paid"?new Date().toISOString():null}).eq("id",id).eq("status","pending").select().maybeSingle();
  if(result.error||!result.data)return reply({error:"Payout review could not be saved"},409);
  if(decision==="paid"){
   const rows=await db.from("vtg_rider_earnings").select("id").eq("rider_id",payout.data.rider_id).eq("currency",payout.data.currency).eq("status","requested").order("created_at");
   for(const row of rows.data??[])await db.from("vtg_rider_earnings").update({status:"paid",paid_at:new Date().toISOString()}).eq("id",row.id);
  }else{
   const rows=await db.from("vtg_rider_earnings").select("id").eq("rider_id",payout.data.rider_id).eq("currency",payout.data.currency).eq("status","requested");
   for(const row of rows.data??[])await db.from("vtg_rider_earnings").update({status:"available"}).eq("id",row.id);
  }
  return reply({message:decision==="paid"?"Payout marked paid. Complete the actual bank transfer separately.":"Payout rejected and earnings returned to available balance.",payout:result.data});
 }
 if(action==="update_settings"){
  if(!admin)return reply({error:"Administrator access required"},403);
  const rate=Number(body.commission_percent),currency=body.currency||"NGN";
  if(!Number.isFinite(rate)||rate<0||rate>100||!["NGN","USD","CNY"].includes(currency))return reply({error:"Commission must be 0–100% and currency must be supported"},400);
  const saved=await db.from("vtg_rider_settings").update({commission_percent:rate,currency,updated_by:user.id,updated_at:new Date().toISOString()}).eq("id",true).select().single();
  if(saved.error)return reply({error:saved.error.message},400);
  return reply({settings:saved.data});
 }
 return reply({error:"Unknown rider earnings action"},400);
});