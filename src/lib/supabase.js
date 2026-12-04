import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && anonKey && !anonKey.includes("PASTE_")
  ? createClient(url, anonKey)
  : null;

export const OUTLET_ID = import.meta.env.VITE_OUTLET_ID || "d4432454-a167-48ee-aad1-f5e4c45adf39";
export const UPI_ID = import.meta.env.VITE_UPI_ID || "";
export const UPI_NAME = import.meta.env.VITE_UPI_NAME || "PAVLOVS";
export const WHATSAPP = import.meta.env.VITE_WHATSAPP_NUMBER || "";