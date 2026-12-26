import { validMeasurement } from "./metrics-core.js";
import { sessionUser, isOwner } from "./auth.js";
export const metricsStub = env => env.METRICS?.get(env.METRICS.idFromName("product-v1"));
export async function metrics(req, env, url, ip, strict, json) {
  const stub = metricsStub(env);
  if (url.pathname === "/api/admin/metrics") {
    if (req.method !== "GET") return json({error:"Use GET."},405);
    let user;
    try { user = await sessionUser(req, env); } catch { return json({error:"Try again when online."},503); }
    if (!user) return json({error:"Sign in."},401);
    if (!isOwner(user, env)) return json({error:"Not allowed."},403);
    if (!stub) return json({error:"Dashboard unavailable."},503);
    return json(await stub.snapshot());
  }
  if (!["POST","DELETE"].includes(req.method)) return json({error:"Use POST or DELETE."},405);
  if (req.headers.get("origin") !== url.origin) return json({error:"Not allowed."},403);
  if (!stub) return json({error:"Unavailable."},503);
  if (!(await strict(env,req.method==="DELETE"?"product-measurement-delete":"product-measurement",ip,120,3600000,true))) return json({error:"Try later."},429);
  if (req.method==="POST" && !(await strict(env,"product-measurement-all","all",2000,3600000,true))) return json({error:"Try later."},429);
  if (Number(req.headers.get("content-length") || 0) > 256) return json({error:"Invalid request."},400);
  // Bound actual body even without Content-Length.
  const reader = req.body?.getReader();
  if (!reader) return json({error:"Invalid request."},400);
  let size=0; const decoder=new TextDecoder(); let raw="";
  try {
    for (;;) {
      const {done,value}=await reader.read(); if (done) break;
      size+=value.byteLength; if(size>256){await reader.cancel();return json({error:"Invalid request."},400);}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    const body=JSON.parse(raw), remove=req.method==="DELETE";
    if(!validMeasurement(body,remove)) return json({error:"Invalid request."},400);
    if(remove) await stub.forget(body.id); else await stub.track(body.id,body.event);
    return json({ok:true});
  } catch { return json({error:"Invalid or unavailable."},400); }
}
