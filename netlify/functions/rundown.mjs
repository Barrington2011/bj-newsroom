// Serves the latest rundown.json to the screens. Read-only, cached at the edge.
import { getStore } from "@netlify/blobs";

export default async function handler() {
  const store = getStore("newsroom");
  const data = await store.get("rundown", { type: "json" });
  return new Response(JSON.stringify(data || { sections: [] }), {
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=60"
    }
  });
}
