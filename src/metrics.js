import { DurableObject } from "cloudflare:workers";
import { setupMetrics, recordMetric, removeMetric, pruneMetrics, recordAccount, removeAccount, metricSnapshot } from "./metrics-core.js";

export class ProductMetrics extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    setupMetrics(ctx.storage.sql);
  }
  async track(id, event) {
    recordMetric(this.ctx.storage.sql, id, event);
    // Daily expiration, including inactive installations.
    await this.#schedule();
  }
  async #schedule() { if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 86400000); }
  async forget(id) { removeMetric(this.ctx.storage.sql, id); await this.#schedule(); }
  account(id, created) { recordAccount(this.ctx.storage.sql, id, created); }
  async remove(id) { removeAccount(this.ctx.storage.sql, id); await this.#schedule(); }
  snapshot() { return metricSnapshot(this.ctx.storage.sql); }
  async alarm() {
    pruneMetrics(this.ctx.storage.sql);
    if ([...this.ctx.storage.sql.exec("SELECT 1 FROM activity UNION ALL SELECT 1 FROM erased_devices UNION ALL SELECT 1 FROM erased_accounts LIMIT 1")].length) await this.ctx.storage.setAlarm(Date.now()+86400000);
  }
}
