/* LHQ Hub on Cloudflare Workers (the test copy first). The pages are static assets (site/); the API is the same code as on
   Netlify (netlify/functions/*.mjs), called with a Netlify-shaped context. The database comes through Hyperdrive (env.HYPERDRIVE),
   one pool per request (netlify/lib/db.mjs reqScope). Phone notifications run on a cron trigger every 15 minutes. */
import hub, { pushTick } from "../netlify/functions/hub.mjs";
import v2 from "../netlify/functions/v2.mjs";
import sendEmail from "../netlify/functions/send-email.mjs";
import sendWa from "../netlify/functions/send-whatsapp.mjs";
import { reqScope } from "../netlify/lib/db.mjs";
import TCTX from "./gen/topics-ctx.mjs";
globalThis.LHQ_TOPICS_CTX = TCTX;

const ctxOf = env => ({ deploy: { context: env.LHQ_CONTEXT || "branch-deploy" }, site: { name: env.LHQ_SITE_NAME || "lhqhub-test-cf" } });
/* env values reach the code the way Netlify gives them (process.env, read at call time) */
function useEnv(env) { for (const [k, v] of Object.entries(env)) if (typeof v === "string") process.env[k] = v;
  const url = env.HYPERDRIVE ? env.HYPERDRIVE.connectionString : env.DATABASE_URL; if (url) process.env.DATABASE_URL = url; return url; }
async function scoped(env, ctx, fn) {
  const url = useEnv(env), sc = { url, ssl: env.HYPERDRIVE ? false : (/sslmode=require/.test(url || "") ? undefined : false) };
  try { return await reqScope.run(sc, fn); }
  finally { if (sc.pool) ctx.waitUntil(sc.pool.end().catch(() => {})); }
}
export default {
  async fetch(req, env, ctx) {
    const p = new URL(req.url).pathname;
    if (p === "/api/hub" || p.startsWith("/api/hub/")) return scoped(env, ctx, () => hub(req, ctxOf(env)));
    if (p.startsWith("/api/v2/")) return scoped(env, ctx, () => v2(req, ctxOf(env)));
    if (p === "/api/send-email") return scoped(env, ctx, () => sendEmail(req, ctxOf(env)));
    if (p === "/api/send-whatsapp") return scoped(env, ctx, () => sendWa(req, ctxOf(env)));
    if (p === "/" || p === "") return env.ASSETS.fetch(new Request(new URL("/index.html", req.url), req));
    return env.ASSETS.fetch(req);
  },
  async scheduled(ev, env, ctx) { await scoped(env, ctx, () => pushTick(ctxOf(env)).catch(e => console.error("push", e && e.message))); }
};
