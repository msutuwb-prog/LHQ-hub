/* Cloudflare build step (wrangler.toml [build]): the server reads the browser's topic lists and card rules (site/topics.js,
   site/card.js) to count a card's topics. On Netlify it runs them in node:vm; Workers have no vm and no eval, so here they are
   wrapped once into a module the Worker imports (cf/gen/topics-ctx.mjs). */
import fs from "node:fs";
const here = new URL(".", import.meta.url), site = new URL("../site/", here);
const topics = fs.readFileSync(new URL("topics.js", site), "utf8"), card = fs.readFileSync(new URL("card.js", site), "utf8");
fs.mkdirSync(new URL("gen/", here), { recursive: true });
fs.writeFileSync(new URL("gen/topics-ctx.mjs", here), `/* made by cf/build.mjs from site/topics.js and site/card.js: do not edit */
const window = {};
${topics}
const TOPICS = window.TOPICS;
${card}
export default { TOPICS, cardTopicNames: typeof cardTopicNames === "function" ? cardTopicNames : null };
`);
console.log("cf/gen/topics-ctx.mjs written");
