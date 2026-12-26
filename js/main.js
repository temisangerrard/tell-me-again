"use strict";
// Start the app
navRestore(); render(); navMark();
loadClips().then(() => { groupOldClips(); pruneStories(); const sit = document.getElementById("sit"); if (sit && !sit.hidden && !live) renderSit(sit); });
watchForUpdates();
refreshAccount().then(() => { measure("app_open"); if (S.step === 0 && account && !document.querySelector(".authwrap")) render(); // the landing page shows who is signed in
  const f = document.getElementById("family"); if (f && !f.hidden && typeof renderFamily === "function") renderFamily(f); });

retryUsageDeletion();
