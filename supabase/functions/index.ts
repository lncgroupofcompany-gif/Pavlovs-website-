import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({error:"Method not allowed"},405);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try{
    const b=await req.json(), outlet_id=Deno.env.get("OUTLET_ID")||"d4432454-a167-48ee-aad1-f5e4c45adf39";
    if(b.outlet_id!==outlet_id) return json({error:"Invalid outlet"},400);
    if(!b.customer_name?.trim()||!/^[6-9]\d{9}$/.test(String(b.customer_phone).replace(/\D/g,"").slice(-10))) return json({error:"Valid name and mobile number required"},400);
    const guests=Number(b.guest_count);
    if(!Number.isInteger(guests)||guests<1||guests>20) return json({error:"Invalid guest count"},400);
    const starts=new Date(`${b.date}T${b.time}:00+05:30`);
    if(!b.date||!b.time||Number.isNaN(starts.getTime())||starts<=new Date()) return json({error:"Choose a future date and time"},400);
    const {data:settings}=await db.from("booking_settings").select("is_enabled,slot_minutes,booking_fee_paise,min_notice_minutes,max_advance_days").eq("outlet_id",outlet_id).maybeSingle();
    if(settings?.is_enabled===false) return json({error:"Table booking is currently unavailable"},400);
    const now=Date.now(), startMs=starts.getTime();
    if(startMs-now < (settings?.min_notice_minutes||60)*60000) return json({error:"Booking notice period not met"},400);
    if(startMs-now > (settings?.max_advance_days||60)*86400000) return json({error:"Date is too far in advance"},400);
    const {data:tables,error:te}=await db.from("restaurant_tables").select("id,capacity").eq("outlet_id",outlet_id).eq("is_active",true).gte("capacity",guests).order("capacity");
    if(te) throw te;
    if(!tables?.length) return json({error:"No table can accommodate this guest count"},400);
    const duration=(settings?.slot_minutes||90)*60000, ends=new Date(startMs+duration).toISOString();
    for(const table of tables){
      const {data:conflict,error:ce}=await db.from("table_bookings").select("id").eq("table_id",table.id).in("status",["requested","confirmed","seated"]).lt("starts_at",ends).gt("ends_at",starts.toISOString()).limit(1);
      if(ce) throw ce;
      if(!conflict?.length){
        const {error:be}=await db.from("table_bookings").insert({
          outlet_id,table_id:table.id,customer_name:b.customer_name.trim(),customer_phone:String(b.customer_phone).trim(),
          guest_count:guests,starts_at:starts.toISOString(),ends_at,booking_fee_paise:settings?.booking_fee_paise||0,status:"requested",notes:b.notes||null
        });
        if(be) throw be;
        return json({message:"Booking request received. Our team will confirm shortly."});
      }
    }
    return json({error:"No table available for this time. Please choose another slot."},409);
  }catch(e){console.error(e);return json({error:"Booking request failed. Please contact the restaurant."},500);}
});