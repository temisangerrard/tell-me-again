"use strict";
// The microphone: say what actually went wrong, and where to switch it back on.
function inAppBrowser(ua = navigator.userAgent) {
  if (/(FBAN|FBAV|FB_IAB|Instagram|Twitter|Snapchat|TikTok|MicroMessenger|LinkedInApp|Line\/|GSA\/)/i.test(ua)) return true;
  if (/; wv\)/.test(ua)) return true; // Android WebView
  return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua); // iOS web views leave Safari out of the user agent
}
// Where to switch the microphone back on, for the phone or computer this is.
function micSteps(ua = navigator.userAgent) {
  if (/iPhone|iPad|iPod/.test(ua)) return /CriOS/.test(ua) ? "Open Settings, find Chrome, and switch Microphone on. Then reload this page." : /FxiOS/.test(ua) ? "Open Settings, find Firefox, and switch Microphone on. Then reload this page." : "Open Settings, then Safari, then Microphone, and choose Ask or Allow. Then reload this page.";
  if (/Android/.test(ua)) return "Tap the lock icon in the address bar, then Permissions, and allow Microphone. Then reload this page.";
  return "Click the lock icon in the address bar, allow the microphone for this site, then reload this page.";
}
// `state` is what the browser says about the permission after a refusal: "denied" means it remembered a No and will not ask again.
function micMessage(e, state) {
  const n = e && e.name;
  if (inAppBrowser()) return "This in-app browser can't use the microphone. Tap Share, choose Open in Safari (or Chrome), and try again.";
  if (!window.isSecureContext || !navigator.mediaDevices) return "This page can't use the microphone here. Open it in Safari or Chrome.";
  if (n === "NotAllowedError" || n === "SecurityError") {
    if (state === "prompt") return `The microphone wasn't allowed. Tap again and choose Allow. (${n})`;
    return `This phone says no to the microphone for this site, and it won't ask again. ${micSteps()} (${n}${state ? ", " + state : ""})`;
  }
  if (n === "NotFoundError" || n === "OverconstrainedError") return "No microphone found on this device.";
  if (n === "NotReadableError" || n === "AbortError") return "Another app is using the microphone. End any phone or video call, then try again.";
  return "We couldn't start the microphone. Try again.";
}
// A live sound level for the recording screen: five bars, loudest in the middle, flat while paused or silent.
// Returns the function that stops it. Without Web Audio (or a real microphone stream) the bars stay still.
function levelMeter(stream, bars, off = () => false) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !stream || typeof stream.getAudioTracks !== "function" || !bars.length) return () => {};
  let ctx, raf = 0;
  try {
    ctx = new AC(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize), shape = [0.45, 0.75, 1, 0.75, 0.45];
    const tick = () => {
      an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      const lvl = off() ? 0 : Math.min(1, Math.sqrt(sum / buf.length) * 5);
      bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.max(0.12, lvl * shape[i % shape.length]).toFixed(2)})`; });
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (ctx.state === "suspended" && ctx.resume) ctx.resume().catch(() => {}); };
    wake(); document.addEventListener("pointerdown", wake, { once: true }); // Safari can start it suspended until the next tap
    tick();
  } catch { return () => {}; }
  return () => { cancelAnimationFrame(raf); bars.forEach((b) => { b.style.transform = ""; }); try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch {} };
}
