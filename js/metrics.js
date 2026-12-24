"use strict";
// Enable only after the owner confirms the PostHog data processing agreement.
const STORY_METRICS_AVAILABLE = false;
function storyAnalyticsEnabled() {
  return STORY_METRICS_AVAILABLE && localStorage.getItem("story.metrics") === "yes";
}

function captureMilestone(event) {
  try {
    if (!["recording saved","story created","publication opened"].includes(event)) return;
    if (!storyAnalyticsEnabled()) return;
    void fetch("https://eu.i.posthog.com/i/v0/e/", {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
      body: JSON.stringify({
        api_key: "phc_yL8CafwtScjPU2HYpqnmtEj9gxGGDMvXuZAG8SXYRqWT",
        event: "tell-me-again " + event,
        properties: {
          distinct_id: crypto.randomUUID(),
          product: "tell-me-again",
          $process_person_profile: false,
          $geoip_disable: true
        }
      })
    }).catch(() => {});
  } catch { /* Analytics must never interrupt the user. */ }
}
