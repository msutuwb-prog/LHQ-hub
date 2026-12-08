/* Cloudflare: Netlify Blobs don't exist here. The Hub keeps everything in the database; reads find nothing, writes refuse. */
const store = { get: async () => null, getWithMetadata: async () => null, list: async () => ({ blobs: [] }),
  set: async () => { throw new Error("Netlify Blobs aren't available on Cloudflare"); }, setJSON: async () => { throw new Error("Netlify Blobs aren't available on Cloudflare"); }, delete: async () => {} };
export const getStore = () => store;
export default { getStore };
