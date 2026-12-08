import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const origin="https://plantillazalla.netlify.app";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type, apikey","Cache-Control":"no-store","Vary":"Origin"};
const respond=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function hex(bytes:Uint8Array){return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 if(req.headers.get("Origin")!==origin)return respond(403,{error:"Pareja no autorizada"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return respond(405,{error:"Método no admitido"});
 try{
   if(!req.headers.get("Content-Type")?.startsWith("application/json")||Number(req.headers.get("Content-Length")||0)>1024)return respond(400,{error:"Código inválido"});
   const body=await req.text();
   if(body.length>1024)return respond(400,{error:"Código inválido"});
   const code=JSON.parse(body)?.code;
   if(typeof code!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(code))return respond(400,{error:"Código inválido"});
   const hash=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code))));
   const url=Deno.env.get("SUPABASE_URL");
   const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
   const anon=Deno.env.get("SUPABASE_ANON_KEY");
   if(!url||!service||!anon)return respond(503,{error:"Servicio temporalmente no disponible"});
   const admin=createClient(url,service,opts);
   const client=createClient(url,anon,opts);
   const claimed=await admin.rpc("parte_device_take",{p_hash:hash});
   if(claimed.error)return respond(503,{error:"Servicio temporalmente no disponible"});
   const invite=claimed.data?.[0];
   if(!invite)return respond(403,{error:"Código vencido o no válido"});
   const owner=invite.owner_id, email=invite.email;
   if(invite.bootstrap!==false||!owner||typeof email!=="string")return respond(403,{error:"Código inválido"});
   // Supabase issues and refreshes normal per-device sessions; the invitation only authorizes this one login.
   const link=await admin.auth.admin.generateLink({type:"magiclink",email});
   if(link.error||link.data?.user?.id!==owner||!link.data?.properties?.hashed_token)return respond(503,{error:"No se pudo completar la vinculación"});
   const checked=await client.auth.verifyOtp({token_hash:link.data.properties.hashed_token,type:"email"});
   if(checked.error||checked.data?.user?.id!==owner||!checked.data?.session)return respond(503,{error:"No se pudo completar la vinculación"});
   return respond(200,{access_token:checked.data.session.access_token,refresh_token:checked.data.session.refresh_token});
 }catch(_){return respond(400,{error:"No se pudo completar la vinculación"});}
});
