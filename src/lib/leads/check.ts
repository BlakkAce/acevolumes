import { Resolver, resolveMx } from "dns/promises";
import { fetchPage } from "./fetch-page";
import { FINDINGS } from "./kinds";

// Every finding here may be told to the business, so anything uncertain
// (blocked, slow, odd reply) is "unchecked", never a fault.

const publicDns = new Resolver({ timeout: 4000, tries: 2 });
publicDns.setServers(["8.8.8.8", "1.1.1.1"]);

export type Check =
  | { state: "checked"; findings: string[]; score: number; email: string | null; noPitch: boolean }
  | { state: "unchecked"; why: string };

const BAD_CERT = new Set(["CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID", "DEPTH_ZERO_SELF_SIGNED_CERT"]);
const FREE_MAIL = /^(gmail|yahoo|outlook|hotmail|aol|icloud|live|msn|ymail|comcast|att|sbcglobal)\.(com|net|co\.uk)$/;
const NOT_A_PERSON = /^(no-?reply|do-?not-?reply|webmaster|hostmaster|postmaster|abuse|privacy|dmca|legal|careers|jobs|user|name|you|your-?name|your-?email|email|test|example)$/;
const NOT_A_DOMAIN = /\.(png|jpe?g|gif|webp|svg|avif|js|css|ico|woff2?)$|(^|\.)(example\.(com|org)|domain\.com|email\.com|yourdomain\.com|sentry\.io|wixpress\.com)$/;
const FRONT_DESK = /^(info|hello|contact|office|admin|enquir|inquir|frontdesk|reception|team|mail|sales)/;

export const hostOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");

/** The best published address: on the business's own domain, or an ordinary mail account. */
export function pickEmail(html: string, host: string): string | null {
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/&#64;/g, "@").replace(/%20/g, " ");
  const seen = new Set((text.match(/[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,15}\b/gi) ?? []).map((e) => e.toLowerCase()));
  const rank = (e: string) => {
    const [user, domain] = e.split("@");
    if (NOT_A_PERSON.test(user) || NOT_A_DOMAIN.test(domain)) return 0;
    const own = domain === host || host.endsWith(`.${domain}`);
    return own ? (FRONT_DESK.test(user) ? 4 : 3) : FREE_MAIL.test(domain) ? 2 : 0;
  };
  return [...seen].filter(rank).sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

export async function canReceive(email: string): Promise<boolean> {
  const domain = email.split("@")[1];
  for (const look of [resolveMx, publicDns.resolveMx.bind(publicDns)]) {
    try {
      return (await look(domain)).some((m) => m.exchange);
    } catch (e) {
      if (["ENOTFOUND", "ENODATA"].includes((e as { code?: string }).code ?? "")) return false;
    }
  }
  throw new Error("Mail lookup failed"); // the prospect stays in line for the next run
}

const metaTag = (html: string, name: string) =>
  (html.match(/<meta\b[^>]*>/gi) ?? []).find((t) => new RegExp(`(name|property)\\s*=\\s*["']?${name}["'\\s/>]`, "i").test(t));

/** Faults visible in a homepage's code. */
export function readHome(html: string): string[] {
  const f: string[] = [];
  if (!metaTag(html, "viewport")) f.push("mobile");
  if (/noindex/i.test(metaTag(html, "robots") ?? "")) f.push("hidden");
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  if (title.length < 4 || /^(home|homepage|index|untitled|welcome)$/i.test(title)) f.push("title");
  if (!metaTag(html, "description")) f.push("description");
  if (!metaTag(html, "og:image")) f.push("share");
  // Any machine-readable business entry counts, whichever of the many types it uses.
  if (!/"(streetAddress|openingHours|openingHoursSpecification|telephone)"\s*:|itemprop\s*=\s*["']?(address|telephone|openingHours)/i.test(html)) f.push("details");
  const years = [...html.matchAll(/(?:©|&copy;|&#169;|copyright)[^<]{0,40}?((?:19|20)\d\d)(?:\s*(?:-|–|&ndash;)\s*((?:19|20)\d\d))?/gi)].map((m) => Number(m[2] ?? m[1]));
  if (years.length && Math.max(...years) <= new Date().getFullYear() - 3) f.push("old");
  return f;
}

export async function checkWebsite(website: string): Promise<Check> {
  const home = await fetchPage(website);
  const done = (findings: string[], email: string | null = null, noPitch = false): Check => ({
    state: "checked",
    findings: findings.sort((a, b) => FINDINGS[b].points - FINDINGS[a].points),
    score: Math.min(100, findings.reduce((n, k) => n + FINDINGS[k].points, 0)),
    email,
    noPitch,
  });
  if (!home.ok) {
    if (BAD_CERT.has(home.code)) return done(["cert"]);
    if (home.code === "ENOTFOUND") {
      const u = new URL(website);
      if (u.hostname.startsWith("www.")) return done(["dead"]);
      u.hostname = `www.${u.hostname}`;
      return checkWebsite(u.href);
    }
    return { state: "unchecked", why: `Could not open it (${home.code})` };
  }
  if (home.status === 404 || home.status === 410) {
    // The listing may point at an old page: judge the front page instead.
    const root = new URL("/", website).href;
    return root === new URL(website).href ? done(["dead"]) : checkWebsite(root);
  }
  if (home.status !== 200) return { state: "unchecked", why: `The site turned us away (${home.status})` };
  const host = hostOf(home.url);
  const visible = home.html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (visible.length < 200 || /just a moment|checking your browser|verify you are human|domain (is )?for sale|coming soon|under construction/i.test(visible.slice(0, 1500))) {
    return { state: "unchecked", why: "The page has too little on it to judge" };
  }
  const findings = readHome(home.html);
  if (home.url.startsWith("http:")) {
    const secure = await fetchPage(home.url.replace(/^http:/, "https:"));
    if (!secure.ok && (BAD_CERT.has(secure.code) || secure.code === "ECONNREFUSED")) findings.push("insecure");
  }
  let email = pickEmail(home.html, host);
  let all = visible;
  let pages = 0;
  // Up to two more pages: contact first, then about.
  const links = [...home.html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]*(contact|about|team)[^"'#]*)["']/gi)].flatMap((m) => {
    try {
      const u = new URL(m[1].replace(/&amp;/g, "&"), home.url);
      return hostOf(u.href) === host && u.pathname !== "/" ? [{ url: u.href, first: /contact/i.test(m[2]) ? 0 : 1 }] : [];
    } catch { return []; }
  }).sort((a, b) => a.first - b.first);
  for (const url of new Set(links.map((l) => l.url).slice(0, 12))) {
    if (email || pages++ >= 2) break;
    const page = await fetchPage(url);
    if (page.ok && page.status === 200) {
      email = pickEmail(page.html, host);
      all += page.html;
    }
  }
  return done(findings, email, /unsolicited (commercial )?e-?mail|no solicit/i.test(all));
}
