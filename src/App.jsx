import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowRight, Flame, Plus, Minus, ShoppingBag, X, Menu as MenuIcon, MapPin, Clock3, Instagram, MessageCircle, CheckCircle2 } from "lucide-react";
import { supabase, OUTLET_ID, UPI_ID, UPI_NAME, WHATSAPP } from "./lib/supabase";

const money = (paise) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format((paise || 0) / 100);
const demoItems = [
  { id:"demo-1", name:"The OG Smash", description:"Double smashed patties, American cheese, pickles, house sauce.", price_paise:24900, image_url:"https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1000&q=85", is_vegetarian:false, category_id:"smash" },
  { id:"demo-2", name:"Firebird Chicken", description:"Crispy chicken, chilli honey glaze, slaw, smoked mayo.", price_paise:27900, image_url:"https://images.unsplash.com/photo-1606755962773-d324e0a13086?auto=format&fit=crop&w=1000&q=85", is_vegetarian:false, category_id:"chicken" },
  { id:"demo-3", name:"Triple Threat", description:"Three juicy layers, molten cheese, caramelised onions.", price_paise:34900, image_url:"https://images.unsplash.com/photo-1553979459-d2229ba7433a?auto=format&fit=crop&w=1000&q=85", is_vegetarian:false, category_id:"smash" },
  { id:"demo-4", name:"Crispy Paneer Riot", description:"Crisp paneer, mint mayo, onion crunch, toasted bun.", price_paise:22900, image_url:"https://images.unsplash.com/photo-1520072959219-c595dc870360?auto=format&fit=crop&w=1000&q=85", is_vegetarian:true, category_id:"veg" }
];

export default function App() {
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [addons, setAddons] = useState({});
  const [cart, setCart] = useState([]);
  const [activeCategory, setActiveCategory] = useState("all");
  const [drawer, setDrawer] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [upiRef, setUpiRef] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [orderForm, setOrderForm] = useState({ name:"", phone:"", address:"", area:"", landmark:"", pincode:"", notes:"" });
  const [bookingForm, setBookingForm] = useState({ name:"", phone:"", guests:"2", date:"", time:"", notes:"" });

  useEffect(() => { loadMenu(); }, []);
  async function loadMenu() {
    if (!supabase) { setMenuItems(demoItems); setLoading(false); return; }
    const [{ data: cats, error: ce }, { data: items, error: ie }] = await Promise.all([
      supabase.from("categories").select("id,name,display_order").eq("outlet_id", OUTLET_ID).eq("is_active", true).order("display_order"),
      supabase.from("menu_items").select("id,name,description,image_url,price_paise,is_vegetarian,category_id").eq("outlet_id", OUTLET_ID).eq("is_available", true).order("display_order")
    ]);
    if (ce || ie) { setMessage("Menu load nahi hua. Supabase URL/key aur public read policies check karein."); setMenuItems(demoItems); }
    else { setCategories(cats || []); setMenuItems(items || []); }
    setLoading(false);
    if (items?.length) {
      const { data: ad } = await supabase.from("item_addons").select("id,menu_item_id,name,price_paise").eq("outlet_id", OUTLET_ID).eq("is_available", true);
      const grouped = {};
      (ad || []).forEach(a => { (grouped[a.menu_item_id] ||= []).push(a); });
      setAddons(grouped);
    }
  }
  const visibleItems = useMemo(() => activeCategory === "all" ? menuItems : menuItems.filter(x => x.category_id === activeCategory), [menuItems, activeCategory]);
  const subtotal = cart.reduce((s, x) => s + x.price_paise * x.quantity, 0);
  const cartCount = cart.reduce((s, x) => s + x.quantity, 0);
  function addItem(item) {
    setCart(old => {
      const key = item.id;
      const found = old.find(x => x.id === key);
      return found ? old.map(x => x.id === key ? { ...x, quantity:x.quantity+1 } : x) : [...old, { ...item, quantity:1 }];
    });
    setDrawer(true);
  }
  function changeQty(id, diff) {
    setCart(old => old.map(x => x.id === id ? { ...x, quantity:x.quantity+diff } : x).filter(x => x.quantity > 0));
  }
  function updateOrder(k,v) { setOrderForm(p => ({...p,[k]:v})); }
  async function submitOrder(e) {
    e.preventDefault(); setMessage("");
    if (!cart.length) return;
    if (!/^[6-9]\d{9}$/.test(orderForm.phone.replace(/\D/g,"").slice(-10))) { setMessage("Valid 10-digit mobile number daalein."); return; }
    if (paymentMethod === "upi" && !upiRef.trim()) { setMessage("UPI payment ke baad UTR / transaction reference daalein."); return; }
    if (!supabase) { setMessage("Supabase configure karne ke baad live orders enable honge."); return; }
    const payload = {
      outlet_id: OUTLET_ID,
      channel: "delivery",
      payment_method: paymentMethod,
      customer_name: orderForm.name.trim(),
      customer_phone: orderForm.phone.trim(),
      delivery_address: { address_line:orderForm.address, area:orderForm.area, landmark:orderForm.landmark, city:"Pune", pincode:orderForm.pincode },
      customer_notes: orderForm.notes,
      items: cart.map(x => ({ menu_item_id:x.id, quantity:x.quantity, addons:[] })),
      upi_reference: paymentMethod === "upi" ? upiRef.trim() : null
    };
    try {
      const { data, error } = await supabase.functions.invoke("create-order", { body:payload });
      if (error) throw error;
      if (!data?.order_id) throw new Error(data?.error || "Order create nahi hua.");
      setMessage(`Order received! Order ID: ${data.order_id}`);
      setCart([]); setCheckout(false); setDrawer(false); setUpiRef("");
    } catch (err) { setMessage(err.message || "Order submit nahi hua. Please retry."); }
  }
  async function submitBooking(e) {
    e.preventDefault(); setMessage("");
    if (!supabase) { setMessage("Booking ke liye Supabase configure karein."); return; }
    try {
      const { data, error } = await supabase.functions.invoke("create-booking", { body:{
        outlet_id:OUTLET_ID, customer_name:bookingForm.name, customer_phone:bookingForm.phone,
        guest_count:Number(bookingForm.guests), date:bookingForm.date, time:bookingForm.time, notes:bookingForm.notes
      }});
      if (error) throw error;
      setMessage(data?.message || "Booking request sent. Team will confirm shortly.");
      setBookingOpen(false);
    } catch (err) { setMessage(err.message || "Booking request failed."); }
  }
  const upiLink = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(UPI_NAME)}&am=${(subtotal/100).toFixed(2)}&cu=INR&tn=${encodeURIComponent("PAVLOVS food order")}`;

  return <div className="app-shell">
    <div className="announcement"><Flame size={14}/> FRESH OFF THE FLAME · KOREGAON PARK, PUNE <Flame size={14}/></div>
    <header className="nav">
      <a className="brand" href="#top">PAVLOVS<span>®</span><small>BURGERS, UNLEASHED.</small></a>
      <nav><a href="#menu">THE MENU</a><a href="#story">OUR FIRE</a><a href="#visit">FIND US</a></nav>
      <div className="nav-actions"><button className="book-link" onClick={()=>setBookingOpen(true)}>BOOK A TABLE</button><button className="cart-button" onClick={()=>setDrawer(true)}><ShoppingBag size={17}/> BAG <b>{cartCount}</b></button><button className="mobile-menu" onClick={()=>setBookingOpen(true)}><MenuIcon/></button></div>
    </header>

    <main id="top">
      <section className="hero">
        <div className="hero-grain"></div><div className="hero-copy">
          <p className="eyebrow"><span></span> NOT YOUR EVERYDAY BURGER JOINT</p>
          <h1>BUILT<br/>BY <em>FIRE.</em><br/>MADE TO<br/>BE <em>WILD.</em></h1>
          <p className="hero-sub">Big flavour. Loud crunch. No apologies.<br/>Your next obsession is one bite away.</p>
          <a className="primary-cta" href="#menu">EXPLORE THE MENU <ArrowDown size={17}/></a>
        </div>
        <div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="hero-stamp">100%<br/><small>FLAME<br/>DRIVEN</small></div><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=90" alt="Juicy double cheeseburger" /><div className="hero-caption">THE<br/>SMASH<br/>CULTURE <ArrowRight/></div></div>
        <div className="hero-bottom"><span>01 / 03 — THE SMASH ERA</span><span>SCROLL TO GET SAUCY ↓</span></div>
      </section>

      <section className="ticker"><div>SMASHED FRESH <b>✳</b> NEVER FROZEN <b>✳</b> SAUCE BOSS <b>✳</b> BIG BUN ENERGY <b>✳</b> SMASHED FRESH <b>✳</b> NEVER FROZEN <b>✳</b></div></section>

      <section className="menu-section section-pad" id="menu">
        <div className="section-head"><div><p className="eyebrow">THE GOOD STUFF</p><h2>MEET YOUR<br/><em>NEW CRUSH.</em></h2></div><p className="section-intro">No sad bites. No boring buns. Just proper burgers with attitude, built fresh when you order.</p></div>
        <div className="filters"><button className={activeCategory==="all"?"active":""} onClick={()=>setActiveCategory("all")}>ALL BURGERS</button>{categories.map(c=><button key={c.id} className={activeCategory===c.id?"active":""} onClick={()=>setActiveCategory(c.id)}>{c.name.toUpperCase()}</button>)}</div>
        {loading ? <div className="loading">FIRING UP THE GRILL…</div> : <div className="product-grid">{visibleItems.map((item,i)=><article className="product-card" key={item.id}><div className="product-image"><img src={item.image_url || demoItems[i%demoItems.length].image_url} alt={item.name}/><span className="product-number">0{i+1}</span><button onClick={()=>addItem(item)} aria-label={`Add ${item.name}`}><Plus/></button></div><div className="product-info"><div><h3>{item.name}</h3><p>{item.description}</p></div><strong>{money(item.price_paise)}</strong></div>{item.is_vegetarian && <span className="veg-tag">VEG</span>}</article>)}</div>}
        {!loading && !visibleItems.length && <p className="empty">Menu items yahan show honge jab Supabase mein available items add honge.</p>}
      </section>

      <section className="manifesto" id="story"><div className="manifesto-image"></div><div className="manifesto-copy"><p className="eyebrow">WE DON'T DO BLAND</p><h2>THIS IS<br/>A <em>FLAME</em><br/>THING.</h2><p>We chase the crust, the melt, the crunch and that first ridiculous bite. Made fresh, stacked loud and served with zero compromise.</p><a href="#menu" className="text-link">FIND YOUR FAVOURITE <ArrowRight size={17}/></a></div><div className="manifesto-side">PATTY. SEAR. REPEAT.</div></section>

      <section className="visit section-pad" id="visit"><div><p className="eyebrow">YOUR TABLE IS WAITING</p><h2>COME HUNGRY.<br/><em>LEAVE HAPPY.</em></h2><p>Koregaon Park, Pune · Maharashtra</p><button className="primary-cta" onClick={()=>setBookingOpen(true)}>BOOK A TABLE <ArrowRight size={17}/></button></div><div className="visit-card"><MapPin/><h3>PAVLOVS KOREGAON PARK</h3><p>Pune, Maharashtra, India</p><small>Exact street address can be added in outlet settings.</small><button onClick={()=>setBookingOpen(true)}>RESERVE YOUR SPOT</button></div></section>
    </main>

    <footer><a className="brand" href="#top">PAVLOVS<span>®</span><small>BURGERS, UNLEASHED.</small></a><p>GOOD BURGERS. BAD INFLUENCE.</p><div><a href="#menu">MENU</a><a href="#visit">VISIT</a>{WHATSAPP && <a href={`https://wa.me/${WHATSAPP}`}><MessageCircle size={15}/> WHATSAPP</a>}<a href="#"><Instagram size={15}/></a></div><small>© {new Date().getFullYear()} PAVLOVS. ALL BUNS RESERVED.</small></footer>

    {drawer && <div className="overlay" onClick={()=>setDrawer(false)}><aside className="drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><h2>YOUR BAG <span>({cartCount})</span></h2><button onClick={()=>setDrawer(false)}><X/></button></div>{!cart.length ? <p className="empty">Your bag is hungry. Add a burger.</p> : <><div className="cart-lines">{cart.map(x=><div className="cart-line" key={x.id}><img src={x.image_url || demoItems[0].image_url}/><div><b>{x.name}</b><small>{money(x.price_paise)}</small><div className="qty"><button onClick={()=>changeQty(x.id,-1)}><Minus size={13}/></button>{x.quantity}<button onClick={()=>changeQty(x.id,1)}><Plus size={13}/></button></div></div><strong>{money(x.price_paise*x.quantity)}</strong></div>)}</div><div className="cart-total"><span>SUBTOTAL</span><b>{money(subtotal)}</b></div><button className="primary-cta full" onClick={()=>setCheckout(true)}>CHECKOUT <ArrowRight/></button></>}</aside></div>}

    {checkout && <div className="overlay" onClick={()=>setCheckout(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="drawer-head"><h2>CHECKOUT</h2><button onClick={()=>setCheckout(false)}><X/></button></div><form onSubmit={submitOrder} className="form-grid"><label>FULL NAME<input required value={orderForm.name} onChange={e=>updateOrder("name",e.target.value)}/></label><label>MOBILE NUMBER<input required inputMode="tel" value={orderForm.phone} onChange={e=>updateOrder("phone",e.target.value)}/></label><label className="wide">ADDRESS<input required value={orderForm.address} onChange={e=>updateOrder("address",e.target.value)}/></label><label>AREA<input required value={orderForm.area} onChange={e=>updateOrder("area",e.target.value)}/></label><label>PINCODE<input value={orderForm.pincode} onChange={e=>updateOrder("pincode",e.target.value)}/></label><label className="wide">LANDMARK<input value={orderForm.landmark} onChange={e=>updateOrder("landmark",e.target.value)}/></label><label className="wide">NOTES<textarea value={orderForm.notes} onChange={e=>updateOrder("notes",e.target.value)}/></label><div className="wide payment-choice"><b>PAYMENT METHOD</b><label><input type="radio" checked={paymentMethod==="cash"} onChange={()=>setPaymentMethod("cash")}/> Cash on Delivery</label><label><input type="radio" checked={paymentMethod==="upi"} onChange={()=>setPaymentMethod("upi")}/> UPI (pay now)</label></div>{paymentMethod==="upi" && <div className="wide upi-box"><b>UPI PAYMENT</b><p>UPI ID: <strong>{UPI_ID || "Set VITE_UPI_ID in .env"}</strong></p><a className="upi-link" href={upiLink}>OPEN UPI APP · {money(subtotal)}</a><label>UTR / TRANSACTION REFERENCE<input required value={upiRef} onChange={e=>setUpiRef(e.target.value)} placeholder="Enter 12-digit UTR after payment"/></label><small>Payment admin verification ke baad confirmed hoga. Screenshot/UTR safe rakhein.</small></div>}<div className="wide total-row"><span>ORDER SUBTOTAL</span><b>{money(subtotal)}</b></div><button className="primary-cta full wide" type="submit">PLACE ORDER <ArrowRight/></button></form></div></div>}

    {bookingOpen && <div className="overlay" onClick={()=>setBookingOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="drawer-head"><h2>BOOK A TABLE</h2><button onClick={()=>setBookingOpen(false)}><X/></button></div><form className="form-grid" onSubmit={submitBooking}><label>YOUR NAME<input required value={bookingForm.name} onChange={e=>setBookingForm(p=>({...p,name:e.target.value}))}/></label><label>MOBILE<input required inputMode="tel" value={bookingForm.phone} onChange={e=>setBookingForm(p=>({...p,phone:e.target.value}))}/></label><label>GUESTS<input type="number" min="1" max="20" required value={bookingForm.guests} onChange={e=>setBookingForm(p=>({...p,guests:e.target.value}))}/></label><label>DATE<input type="date" required value={bookingForm.date} onChange={e=>setBookingForm(p=>({...p,date:e.target.value}))}/></label><label>TIME<input type="time" required value={bookingForm.time} onChange={e=>setBookingForm(p=>({...p,time:e.target.value}))}/></label><label className="wide">NOTES<input value={bookingForm.notes} onChange={e=>setBookingForm(p=>({...p,notes:e.target.value}))}/></label><button className="primary-cta full wide">REQUEST BOOKING <ArrowRight/></button></form></div></div>}

    {message && <div className="toast" onClick={()=>setMessage("")}><CheckCircle2 size={18}/>{message}<X size={16}/></div>}
  </div>;
}