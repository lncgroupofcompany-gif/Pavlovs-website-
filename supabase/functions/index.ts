import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS" };
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers:{...cors,"Content-Type":"application/json"} });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers:cors });
  if (req.method !== "POST") return json({error:"Method not allowed"},405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!url || !key) return json({error:"Server configuration missing"},500);
  const db = createClient(url,key);
  try {
    const b = await req.json();
    const outlet_id = Deno.env.get("OUTLET_ID") || "d4432454-a167-48ee-aad1-f5e4c45adf39";
    if (b.outlet_id !== outlet_id) return json({error:"Invalid outlet"},400);
    if (!["cash","upi"].includes(b.payment_method)) return json({error:"Invalid payment method"},400);
    if (!b.customer_name?.trim() || !/^[6-9]\d{9}$/.test(String(b.customer_phone).replace(/\D/g,"").slice(-10))) return json({error:"Valid name and Indian mobile number required"},400);
    if (!Array.isArray(b.items) || !b.items.length || b.items.length>30) return json({error:"Invalid cart"},400);

    const ids = [...new Set(b.items.map((x:any)=>x.menu_item_id))];
    const {data: products,error:pe} = await db.from("menu_items").select("id,name,price_paise,is_available,outlet_id").eq("outlet_id",outlet_id).eq("is_available",true).in("id",ids);
    if (pe) throw pe;
    if (!products || products.length !== ids.length) return json({error:"One or more menu items are unavailable"},400);
    const byId = new Map(products.map((p:any)=>[p.id,p]));
    let subtotal=0;
    const prepared:any[]=[];
    for (const line of b.items) {
      const p:any=byId.get(line.menu_item_id), qty=Number(line.quantity);
      if (!p || !Number.isInteger(qty) || qty<1 || qty>20) return json({error:"Invalid item quantity"},400);
      const addons = Array.isArray(line.addons) ? line.addons : [];
      let addonTotal=0;
      let lineAddonTotal=0;
      if (addons.length) {
        const addonIds=addons.map((a:any)=>a.addon_id);
        const {data: rows,error:ae}=await db.from("item_addons").select("id,name,price_paise,is_available,menu_item_id").eq("outlet_id",outlet_id).eq("is_available",true).eq("menu_item_id",p.id).in("id",addonIds);
        if (ae) throw ae;
        if (!rows || rows.length!==addonIds.length) return json({error:"Invalid add-on"},400);
        for (const a of addons) {
          const row:any=rows.find((r:any)=>r.id===a.addon_id), aq=Number(a.quantity||1);
          if (!row || !Number.isInteger(aq) || aq<1 || aq>10) return json({error:"Invalid add-on quantity"},400);
          addonTotal += row.price_paise*aq;
        }
        lineAddonTotal = addonTotal;
        prepared.push({product:p,qty,addons,addonRows:rows,addonTotal:lineAddonTotal});
      } else prepared.push({product:p,qty,addons:[],addonRows:[],addonTotal:0});
      subtotal += (p.price_paise+lineAddonTotal)*qty;
    }
    const {data:settings}=await db.from("delivery_settings").select("is_enabled,default_delivery_fee_paise,free_delivery_threshold_paise").eq("outlet_id",outlet_id).maybeSingle();
    if (settings && !settings.is_enabled) return json({error:"Delivery is currently unavailable"},400);
    const deliveryFee = settings?.free_delivery_threshold_paise && subtotal>=settings.free_delivery_threshold_paise ? 0 : (settings?.default_delivery_fee_paise || 0);
    const idempotency_key = crypto.randomUUID();
    const {data:order,error:oe}=await db.from("orders").insert({
      outlet_id, idempotency_key, channel:"delivery", status:"pending",
      payment_method:b.payment_method, payment_status:b.payment_method==="upi"?"pending":"unpaid",
      customer_name:b.customer_name.trim(), customer_phone:String(b.customer_phone).trim(),
      delivery_address:b.delivery_address || {}, delivery_fee_paise:deliveryFee,
      subtotal_paise:subtotal, discount_paise:0, total_paise:subtotal+deliveryFee,
      customer_notes:b.customer_notes || null
    }).select("id,total_paise").single();
    if (oe) throw oe;
    for (const line of prepared) {
      const {data:oi,error:ie}=await db.from("order_items").insert({
        order_id:order.id, menu_item_id:line.product.id, item_name_snapshot:line.product.name,
        unit_price_paise:line.product.price_paise, quantity:line.qty,
        line_total_paise:(line.product.price_paise+line.addonTotal)*line.qty
      }).select("id").single();
      if (ie) throw ie;
      for (const a of line.addons) {
        const ar:any=line.addonRows.find((x:any)=>x.id===a.addon_id);
        const {error:ae}=await db.from("order_item_addons").insert({
          order_item_id:oi.id, addon_id:ar.id, addon_name_snapshot:ar.name,
          unit_price_paise:ar.price_paise, quantity:Number(a.quantity||1)
        });
        if (ae) throw ae;
      }
    }
    const {error:payErr}=await db.from("payments").insert({
      order_id:order.id, method:b.payment_method, status:b.payment_method==="upi"?"pending":"unpaid",
      amount_paise:order.total_paise, provider_reference:b.payment_method==="upi"?(b.upi_reference||null):null
    });
    if (payErr) throw payErr;
    return json({order_id:order.id,total_paise:order.total_paise,message:"Order received"});
  } catch (e) {
    console.error(e);
    return json({error:"Order could not be placed. Please retry or contact the restaurant."},500);
  }
});