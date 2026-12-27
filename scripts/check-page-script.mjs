import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const syncSource = readFileSync(new URL("../src/ingestion/sync.ts", import.meta.url), "utf8");
const providerSource = readFileSync(new URL("../src/providers/football-data.ts", import.meta.url), "utf8");
const match = source.match(/<script>([\s\S]*?)<\/script>/);
if (!match) throw new Error("Could not find the inline page script in src/index.ts");

// Parse the exact JavaScript delivered to browsers.
new Function(match[1]);

// Guard the two production-critical behaviors against accidental regressions.
const logoRouteStart = source.indexOf('const teamLogoMatch = url.pathname.match');
const apiFallbackStart = source.indexOf('if (url.pathname.startsWith("/api/"))', logoRouteStart);
if (logoRouteStart < 0 || apiFallbackStart < 0) {
  throw new Error("Could not locate the public team-logo route.");
}
const logoRoute = source.slice(logoRouteStart, apiFallbackStart);
if (/sportapi\.ai|X-Api-Key|SPORTAPI_API_KEY/.test(logoRoute)) {
  throw new Error("Public team-logo requests must never call SportAPI.");
}
const wranglerConfig = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
if (!wranglerConfig.includes("[cache]") ||
    !wranglerConfig.includes("enabled = true") ||
    !/"cache-control": "public, max-age=15, s-maxage=30(?:, stale-while-revalidate=\d+)?"/.test(source)) {
  throw new Error("Public Worker caching must be enabled and the match response must be cacheable.");
}
if (source.includes("caches.default") || source.includes("edgeCache")) {
  throw new Error("Use native tiered Worker caching; do not add a duplicate local Cache API layer.");
}
if (/detail:\s*detail\.slice/.test(source)) {
  throw new Error("Database response details must not be exposed to public clients.");
}
if (!match[1].includes("this.parentElement.classList.add(&quot;is-fallback&quot;)")) {
  throw new Error("The team-crest initials fallback is missing.");
}

const publicSelectStart = source.indexOf('endpoint.searchParams.set(\n    "select"');
const publicSelectEnd = source.indexOf('endpoint.searchParams.set("and"', publicSelectStart);
if (publicSelectStart < 0 || publicSelectEnd < 0) {
  throw new Error("Could not locate the public match query.");
}
const publicMatchQuery = source.slice(publicSelectStart, publicSelectEnd);
if (!publicMatchQuery.includes("predictions:predictions(") ||
    publicMatchQuery.includes("experimental_predictions")) {
  throw new Error("The public API must not expose private experimental predictions.");
}
const matchesRouteStart = source.indexOf('if (url.pathname === "/api/matches/today"');
const matchesRouteEnd = source.indexOf('const teamLogoMatch', matchesRouteStart);
const matchesRoute = source.slice(matchesRouteStart, matchesRouteEnd);
if (matchesRouteStart < 0 || !matchesRoute.includes("if (url.search)")) {
  throw new Error("Public matches API must reject query-string cache bypasses.");
}

if (!syncSource.includes("const teamsWithoutCrest = teamRows") ||
    !syncSource.includes('Prefer: "resolution=ignore-duplicates,return=minimal"') ||
    !syncSource.includes('await insertMissing(env, "teams", teamsWithoutCrest)') ||
    !syncSource.includes('await upsert(env, "teams", teamsWithCrest)')) {
  throw new Error("Team sync must never clear a previously stored crest.");
}

if (!syncSource.includes('await insertMissing(env, "competitions", competitions)') ||
    syncSource.includes("tier: 3,") ||
    syncSource.includes("active: true")) {
  throw new Error("Fixture sync must preserve curated competition tier and active settings.");
}
const historicalSource = readFileSync(
  new URL("../src/ingestion/historical.ts", import.meta.url),
  "utf8"
);
if (!historicalSource.includes('await upsertRows(env, "teams", teams, "ignore-duplicates")')) {
  throw new Error("Historical imports must not overwrite existing team crest URLs.");
}
if (!historicalSource.includes('["FINISHED", "AWARDED"].includes(m.status ?? "")')) {
  throw new Error("Historical imports must accept scored awarded results as completed fixtures.");
}

if (!providerSource.includes('status === "CANCELED"')) {
  throw new Error("football-data canceled status must be normalized.");
}
if (syncSource.includes("backfillOneTeamLogo") || syncSource.includes("team_logo_backfill")) {
  throw new Error("Nonessential logo backfill must stay disabled to protect SportAPI quota.");
}

const crestRenderer = source.slice(
  source.indexOf("function crest("),
  source.indexOf("function renderMatch(")
);
if (crestRenderer.includes("/api/team-logo/")) {
  throw new Error("Missing crests must use the local initials fallback without extra Worker requests.");
}

const experimentSource = readFileSync(
  new URL("../src/ingestion/experimental-predictions.ts", import.meta.url),
  "utf8"
);
const noPendingFixturesCheck = experimentSource.indexOf("if (!pendingFixtures.length) continue;");
const snapshotLookup = experimentSource.indexOf("const snapshots = await readRows");
const historyRead = experimentSource.indexOf("const history = await readHistory");
if (noPendingFixturesCheck < 0 || snapshotLookup < noPendingFixturesCheck || historyRead < snapshotLookup) {
  throw new Error("Historical data must only be read after pending fixtures have source snapshots.");
}

console.log("Page JavaScript syntax and public-route safeguards: OK");
