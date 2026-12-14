/* Cloudflare: Workers have no node:vm (the topic lists come from cf/gen/topics-ctx.mjs instead) */
const no = () => { throw new Error("node:vm isn't available on Cloudflare"); };
export const createContext = no, runInContext = no;
export default { createContext, runInContext };
