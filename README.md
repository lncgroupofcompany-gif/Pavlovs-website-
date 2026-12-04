# PAVLOVS starter website

Cinematic React + Vite storefront for the existing PAVLOVS Supabase outlet.

## Included
- Animated/graphic burger landing page and responsive layout
- Live menu, categories and add-on reads from existing tables
- Cart and checkout UI
- Cash on Delivery and UPI checkout
- Server-side price validation and order creation Edge Function
- Dine-in booking request Edge Function
- No new database tables or schema migrations in this starter

## 1. Configure frontend
```bash
npm install
cp .env.example .env
```
Set `VITE_SUPABASE_ANON_KEY` to the Supabase **publishable/anon key**. Never put the service-role key in `.env` or frontend code.
Set `VITE_UPI_ID` to the restaurant's real UPI ID and optionally update `VITE_WHATSAPP_NUMBER`.

## 2. Deploy Edge Functions
Install Supabase CLI and sign in:
```bash
supabase login
supabase link --project-ref jefohroxrvquoytgjtul
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY OUTLET_ID=d4432454-a167-48ee-aad1-f5e4c45adf39
supabase functions deploy create-order --no-verify-jwt
supabase functions deploy create-booking --no-verify-jwt
```
The service-role key is a server-side secret. Enter it only into the CLI secret prompt/secure environment, never into chat or a VITE_ variable.

## 3. Run locally
```bash
npm run dev
```

## Important checks before going live
1. The project reads public menu and outlet data using the existing anon SELECT policies.
2. Orders/bookings are created only through Edge Functions, because the supplied policy export did not show public INSERT policies for those tables.
3. UPI is **manual verification**, not an automatic payment confirmation. Set the real UPI ID. Customer enters the UTR; staff must verify payment before marking paid.
4. The order function trusts neither browser item prices nor browser totals; it recalculates prices from `menu_items` and `item_addons`.
5. This starter creates delivery orders. It uses the outlet's default delivery fee. Delivery-zone selection and minimum-order rules should be added once the desired customer address-to-zone mapping is decided.
6. Booking requests are inserted as `requested`; restaurant staff should confirm them in the admin system. A full staff admin panel/auth flow is not included in this starter yet.
7. Test with a staging outlet or test menu before accepting real customer payments/orders. Verify that your existing database constraints and triggers match the exported schema.

## Existing outlet
- Outlet: PAVLOV'S Koregaon Park
- Outlet ID: `d4432454-a167-48ee-aad1-f5e4c45adf39`
- Currency: INR
- Existing enums include `cash`, `upi`, `online`, `unpaid`, `pending`, `paid`.
