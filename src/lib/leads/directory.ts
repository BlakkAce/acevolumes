import { AGENT } from "./fetch-page";
import { COUNTRIES, KINDS } from "./kinds";

// OpenStreetMap, the open map directory (ODbL: the page shows the credit).
// One place lookup and one directory query per search, then nothing for 90 days.

export type Listing = { key: string; name: string; website: string | null; email: string | null; phone: string | null };

type Element = { type: string; id: number; tags?: Record<string, string> };

export async function findBusinesses(kind: string, place: string, country: string): Promise<Listing[]> {
  const headers = { "User-Agent": AGENT };
  const q = new URLSearchParams({ q: `${place}, ${COUNTRIES[country]}`, countrycodes: country, format: "json", limit: "1" });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error("The map directory is busy. It will be tried again on the next run.");
  const [hit] = (await res.json()) as { osm_type: string; osm_id: number; boundingbox: string[] }[];
  if (!hit) throw new Error(`Could not find “${place}”. Check the spelling, or add the state.`);
  const [s, n, w, e] = hit.boundingbox.map(Number);
  if ((n - s) * (e - w) > 6) throw new Error("That area is too big. Pick a city or a county.");
  const where = hit.osm_type === "relation" ? "(area.a)" : `(${s},${w},${n},${e})`;
  const area = hit.osm_type === "relation" ? `area(${3_600_000_000 + hit.osm_id})->.a;` : "";
  const query = `[out:json][timeout:60][maxsize:67108864];${area}(${KINDS[kind].tags.map((t) => `nwr[${t}]["name"]${where};`).join("")});out tags 1000;`;
  const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(70_000) });
  if (!r.ok) throw new Error("The map directory is busy. It will be tried again on the next run.");
  const { elements, remark } = (await r.json()) as { elements: Element[]; remark?: string };
  if (remark && elements.length === 0) throw new Error("The map directory took too long. It will be tried again on the next run.");
  return elements.flatMap(({ type, id, tags: t = {} }) => {
    // Chains decide about websites at head office, not here.
    if (t.brand || t["brand:wikidata"] || t["disused"] === "yes") return [];
    const first = (...keys: string[]) => keys.map((k) => t[k]?.split(";")[0].trim()).find(Boolean) ?? null;
    return [{
      key: `osm:${type}/${id}`,
      name: t.name.slice(0, 200),
      website: first("website", "contact:website", "url"),
      email: first("email", "contact:email")?.toLowerCase() ?? null,
      phone: first("phone", "contact:phone"),
    }];
  });
}
