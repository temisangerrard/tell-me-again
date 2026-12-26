// Front door. Static files are served by the platform; this Worker only handles /api/*.
import { DurableObject } from "cloudflare:workers";
import { lore } from "./lore.js";
import { story } from "./story.js";
import { memoir } from "./memoir.js";
import { followup } from "./followup.js";
import { illustrate } from "./illustrate.js";
import { auth } from "./auth.js";
export { Account } from "./account.js";
export { ProductMetrics } from "./metrics.js";
import { metrics } from "./metrics-api.js";

// Exact, serialised rate counter (Cloudflare's built-in limiter is approximate across locations).
// One instance per hashed address; it stores only timestamps and erases itself shortly after the window.
export class Limiter extends DurableObject {
  async hit(limit, windowMs) {
    const now = Date.now(); let t = ((await this.ctx.storage.get("t")) || []).filter((x) => now - x < windowMs);
    const ok = t.length < limit; if (ok) t.push(now);
    await this.ctx.storage.put("t", t); await this.ctx.storage.setAlarm(now + windowMs + 5000); return ok;
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
const ipKey = async (ip) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("family-sitting:" + ip))).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
const strict = async (env, name, who, limit, windowMs, failClosed = false) => { try { return await env.LIMITER.get(env.LIMITER.idFromName(name + ":" + (await ipKey(who)))).hit(limit, windowMs); } catch { return !failClosed; } };

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/* ---------- Transcription ----------
 * The browser posts one recording; we pass it to Cloudflare's speech model and return the words. Nothing is stored and the audio
 * is never logged. Cloudflare's docs describe this model as zero data retention. vad_filter stays ON: without it the model
 * invents words on silence ("Thank you.") and noise, which has no place in a family's record. */
const MAX_AUDIO = 14 * 1024 * 1024; // about 12 minutes at phone-recording bitrates
const LANGS = new Set(["en", "fr", "pt", "ar", "yo", "ha", "sw"]);
const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
async function transcribe(req, env, url, ip) {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (!env.AI) return json({ error: "Transcription isn't available right now." }, 503);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_AUDIO) return json({ error: "That recording is too long to turn into text in one go. Try a shorter answer." }, 413);
  const type = req.headers.get("content-type") || "";
  if (!/^(audio|video)\//.test(type) && type !== "application/octet-stream") return json({ error: "That doesn't look like audio." }, 415);
  if (!(await strict(env, "tx-ip", ip, 60, 3600 * 1000))) return json({ error: "That's a lot of transcriptions. Try again in a little while." }, 429);
  if (!(await strict(env, "tx-all", "all", 1000, 24 * 3600 * 1000))) return json({ error: "Transcription is busy today. Please try again tomorrow." }, 429);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json({ error: "No audio came through." }, 400);
  if (buf.byteLength > MAX_AUDIO) return json({ error: "That recording is too long to turn into text in one go. Try a shorter answer." }, 413);
  const lang = (url.searchParams.get("lang") || "").toLowerCase(), names = (() => { try { return decodeURIComponent(req.headers.get("x-names") || ""); } catch { return ""; } })().replace(/[\u0000-\u001f<>]/g, "").slice(0, 180).trim();  // from a header; older cached pages may still send them in the query, which is simply ignored now
  try {
    const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
      audio: b64(buf), task: "transcribe", vad_filter: true,
      ...(LANGS.has(lang) ? { language: lang } : {}),
      ...(names ? { initial_prompt: `A family conversation. Names and places: ${names}.` } : {}) // helps with names, which the model otherwise spells by sound
    });
    return json({ text: String((r && r.text) || "").trim(), words: (r && r.word_count) || 0 });
  } catch (e) { console.error("transcribe failed:", e && e.message); return json({ error: "The speech service had a problem. Please try again in a minute." }, 502); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // Browsers attach Origin to POST requests. Refuse other sites so a random page can't spend our limits.
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json({ error: "Not allowed." }, 403);

    const ip = req.headers.get("cf-connecting-ip") || "unknown";
    if (url.pathname.startsWith("/api/auth/") || url.pathname === "/api/me" || url.pathname === "/api/account/delete") return auth(req, env, url, ip, strict, json);
    if (url.pathname === "/api/metrics" || url.pathname === "/api/admin/metrics") return metrics(req, env, url, ip, strict, json);
    if (url.pathname === "/api/transcribe") return transcribe(req, env, url, ip);
    if (url.pathname === "/api/lore") return lore(req, env, ip, strict, json);
    if (url.pathname === "/api/story") return story(req, env, ip, strict, json);
    if (url.pathname === "/api/memoir") return memoir(req, env, ip, strict, json);
    if (url.pathname === "/api/followup") return followup(req, env, ip, strict, json);
    if (url.pathname === "/api/illustrate") return illustrate(req, env, ip, strict, json);
    return json({ error: "Not found." }, 404);
  }
};
