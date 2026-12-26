import { algeriaDateKey } from "./domain/daily-fixtures";
import { syncTodaysFixtures } from "./ingestion/sync";
import { backfillHistoricalSeason } from "./ingestion/historical";
import { runExperimentalPredictions } from "./ingestion/experimental-predictions";

export interface Env {
  APP_TIMEZONE: string;
  APP_ENV: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  SPORTAPI_API_KEY?: string;
  HISTORICAL_SYNC_TOKEN?: string;
}

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300"
};

const page = \`<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#080d18">
<meta name="description" content="Analyses et pronostics statistiques de football. Un match, un pronostic.">
<title>MatchPoint — Football Intelligence</title>
<style>
:root{color-scheme:dark;--bg:#080d18;--surface:#101827;--surface2:#151f31;--line:#263248;--text:#f4f7fb;--muted:#8e9bb0;--lime:#c7f36b;--lime2:#a9d94e;--blue:#7da7ff;--red:#ff8585;--gold:#f2cb70}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 50% -30%,#1b2a47 0,transparent 58%),var(--bg);color:var(--text);font:15px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh}
a{color:inherit;text-decoration:none}
.topbar{height:76px;border-bottom:1px solid #ffffff12;background:#080d18d9;backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:space-between;padding:0 max(22px,calc((100% - 1160px)/2));position:sticky;top:0;z-index:5}
.brand{display:flex;align-items:center;gap:11px;font-weight:850;letter-spacing:.04em;font-size:16px}
.brand-mark{width:34px;height:34px;border-radius:11px;background:var(--lime);color:#101827;display:grid;place-items:center;font-weight:950;font-size:18px;box-shadow:0 5px 20px #c7f36b35}
.brand span:last-child{color:var(--lime)}
.top-right{display:flex;align-items:center;gap:12px}.live-status{font-size:12px;color:#b8c4d5;display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid var(--line);border-radius:99px;background:#111a29}
.dot{width:7px;height:7px;background:var(--lime);border-radius:50%;box-shadow:0 0 0 4px #c7f36b18}
.wrap{max-width:1160px;margin:0 auto;padding:42px 22px 70px}
.hero{display:grid;grid-template-columns:1.35fr .65fr;gap:24px;align-items:stretch;margin-bottom:30px}
.hero-copy{padding:22px 0}.eyebrow{display:inline-flex;align-items:center;gap:8px;color:var(--lime);font-size:11px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
h1{font-size:clamp(34px,5.2vw,58px);line-height:1.02;letter-spacing:-.045em;margin:17px 0 14px;font-weight:850}
h1 span{color:var(--lime)}.intro{max-width:590px;color:var(--muted);font-size:15px;line-height:1.8;margin:0}
.hero-card{border:1px solid #ffffff14;border-radius:22px;background:linear-gradient(145deg,#17243a,#101827 75%);padding:22px;display:flex;flex-direction:column;justify-content:space-between;min-height:190px;box-shadow:0 18px 50px #0003}
.hero-card-top{display:flex;justify-content:space-between;align-items:center;color:var(--muted);font-size:12px}.shield{width:34px;height:34px;border-radius:11px;background:#c7f36b18;color:var(--lime);display:grid;place-items:center;font-size:18px}
.hero-card strong{font-size:25px;letter-spacing:-.03em}.hero-card p{margin:6px 0 0;color:var(--muted);font-size:12px}
.section-head{display:flex;align-items:end;justify-content:space-between;gap:16px;margin:35px 0 16px}.section-head h2{margin:0;font-size:22px;letter-spacing:-.025em}.section-head p{margin:5px 0 0;color:var(--muted);font-size:12px}
.date-pill{font-size:12px;color:#c4cfdf;border:1px solid var(--line);background:#111a29;padding:9px 12px;border-radius:10px;white-space:nowrap}
.day-section{margin-top:25px}.day-title{display:flex;align-items:center;gap:10px;margin:0 0 13px;font-size:13px;font-weight:800;letter-spacing:.04em;color:#dce5f2}.day-title:after{content:"";height:1px;background:var(--line);flex:1}.day-count{font-size:11px;color:var(--muted);font-weight:600}
.match-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.match{background:linear-gradient(145deg,#131e30,#0f1725);border:1px solid #29364c;border-radius:18px;padding:17px 18px;transition:transform .18s,border-color .18s,box-shadow .18s;min-width:0}
.match:hover{transform:translateY(-2px);border-color:#60764a;box-shadow:0 12px 28px #0003}
.match-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted);font-size:11px;min-width:0}.league{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650;color:#b7c3d4}
.status-tag{padding:4px 8px;border-radius:99px;background:#ffffff0b;border:1px solid #ffffff12;white-space:nowrap;font-size:10px}
.teams{display:grid;grid-template-columns:minmax(0,1fr) 48px minmax(0,1fr);align-items:center;gap:8px;padding:22px 0 18px}
.team{display:flex;flex-direction:column;align-items:center;text-align:center;gap:9px;min-width:0;font-weight:750;font-size:13px}
.team-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crest{width:48px;height:48px;border-radius:16px;background:linear-gradient(145deg,#263752,#1a2639);border:1px solid #ffffff15;display:grid;place-items:center;color:#dce7f8;font-weight:850;font-size:14px;letter-spacing:.03em}
.center-info{text-align:center;color:var(--muted);font-size:10px}.center-info strong{display:block;color:#eaf0f8;font-size:13px;margin-bottom:3px}
.pick-box{border-top:1px solid #ffffff12;padding-top:13px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.pick-left{min-width:0}.pick-label{font-size:9px;text-transform:uppercase;letter-spacing:.12em;color:var(--muted);font-weight:800}.pick{color:var(--lime);font-size:14px;font-weight:850;overflow-wrap:anywhere}
.pick-market{font-size:10px;color:#9eacc0;margin-top:2px}.confidence{text-align:right;flex:0 0 auto}.confidence strong{display:block;font-size:17px;color:var(--lime);letter-spacing:-.03em}.confidence span{display:block;color:var(--muted);font-size:10px}
.outcome{display:inline-flex;margin-top:8px;font-size:10px;font-weight:750;border-radius:7px;padding:4px 7px;background:#ffffff0b;color:#aebbd0}
.outcome.won{color:var(--lime);background:#c7f36b15}.outcome.lost{color:var(--red);background:#ff858515}.outcome.void{color:var(--gold);background:#f2cb7015}
.no-pick{border-top:1px solid #ffffff12;padding-top:13px;color:#aab6c8;font-size:11px;display:flex;align-items:center;gap:8px}
.no-pick i{width:7px;height:7px;border-radius:50%;background:var(--gold);display:inline-block}
.empty-state{grid-column:1/-1;border:1px dashed #344258;border-radius:16px;padding:30px 18px;text-align:center;background:#101827;color:var(--muted);font-size:13px}
.empty-icon{font-size:24px;margin-bottom:8px;display:block}
.loading{padding:28px;text-align:center;color:var(--muted);border:1px solid var(--line);border-radius:16px;background:#101827}
.error{color:#ffaaaa}
.disclaimer{margin-top:24px;padding:14px 16px;border:1px solid #ffffff12;border-radius:12px;background:#ffffff06;color:#8795aa;font-size:11px;line-height:1.7}
.footer{border-top:1px solid #ffffff10;padding:22px max(22px,calc((100% - 1160px)/2));color:#718096;font-size:11px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:760px){.hero{grid-template-columns:1fr}.hero-card{min-height:145px}.match-grid{grid-template-columns:1fr}.wrap{padding-top:28px}.topbar{height:66px}}
@media(max-width:460px){.topbar{padding:0 15px}.brand{font-size:13px}.live-status{font-size:10px;padding:7px 9px}.wrap{padding-left:14px;padding-right:14px}.hero-copy{padding:12px 0}.section-head{align-items:start;flex-direction:column}.date-pill{align-self:flex-start}.match{padding:15px}.teams{padding:18px 0 15px}.crest{width:43px;height:43px;border-radius:14px}.team{font-size:12px}}
</style>
</head>
<body>
<header class="topbar">
  <div class="brand"><div class="brand-mark">M</div><div>MATCH<span>POINT</span></div></div>
  <div class="top-right"><div class="live-status" id="connection"><i class="dot"></i><span>Connexion en cours</span></div></div>
</header>
<main class="wrap">
  <section class="hero">
    <div class="hero-copy">
      <div class="eyebrow">✦ Football intelligence</div>
      <h1>Le jeu se lit.<br><span>Les données parlent.</span></h1>
      <p class="intro">Des analyses statistiques pour les rencontres à venir. Notre modèle sélectionne un seul pronostic par match lorsque les données disponibles le permettent.</p>
    </div>
    <aside class="hero-card">
      <div class="hero-card-top"><span>NOTRE APPROCHE</span><div class="shield">✦</div></div>
      <div><strong>Un match.<br>Un pronostic.</strong><p>Une sélection statistique, accompagnée de son niveau de confiance.</p></div>
    </aside>
  </section>
  <section>
    <div class="section-head">
      <div><h2>Calendrier des rencontres</h2><p>Les matchs d’aujourd’hui et de demain · Heure d’Algérie</p></div>
      <div class="date-pill" id="today">Chargement des dates…</div>
    </div>
    <div id="matches"><div class="loading">Chargement des rencontres…</div></div>
    <div class="disclaimer">Les pronostics sont des estimations statistiques expérimentales. Ils ne constituent pas une garantie de résultat ni un conseil de pari. La confiance affichée reflète la probabilité estimée par le modèle.</div>
  </section>
</main>
<footer class="footer"><span>© MatchPoint · Football Intelligence</span><span>Fuseau horaire : Africa/Algiers</span></footer>
<script>
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateFormatter = new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:"Africa/Algiers"});
const localDate = (value) => new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
const timeText = (value) => new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Algiers"}).format(new Date(value));
const todayKey = localDate(new Date());
const tomorrowKey = localDate(new Date(Date.now()+86400000));
document.getElementById("today").textContent = dateFormatter.format(new Date()) + " — " + dateFormatter.format(new Date(Date.now()+86400000));
const statusText = (value) => ({scheduled:"À venir",live:"En direct",finished:"Terminé",in_progress:"En direct",postponed:"Reporté",cancelled:"Annulé"}[String(value||"").toLowerCase()] || value || "Statut indisponible");
const initials = (name) => {
  const parts = String(name||"").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "FC";
  return (parts.length > 1 ? parts[0][0]+parts[parts.length-1][0] : parts[0].slice(0,2)).toUpperCase();
};
function renderMatch(m){
  const prediction = Array.isArray(m.predictions) ? m.predictions[0] : m.predictions;
  const competition = m.competition?.name || "Compétition";
  const home = m.home_team?.name || "Équipe domicile";
  const away = m.away_team?.name || "Équipe extérieur";
  const finished = m.home_score !== null && m.away_score !== null;
  const center = finished ? '<strong>'+escapeHtml(m.home_score)+' – '+escapeHtml(m.away_score)+'</strong><span>Score final</span>' : '<strong>'+escapeHtml(timeText(m.kickoff_at))+'</strong><span>Heure locale</span>';
  const outcome = String(prediction?.outcome || "");
  const outcomeText = ({won:"✓ Pronostic réussi",lost:"✕ Pronostic non réussi",void:"Pronostic annulé"}[outcome] || "En attente du résultat");
  const outcomeClass = outcome === "won" ? "won" : outcome === "lost" ? "lost" : outcome === "void" ? "void" : "";
  const pick = prediction
    ? '<div class="pick-box"><div class="pick-left"><div class="pick-label">Pronostic expérimental · Poisson v1</div><div class="pick">'+escapeHtml(prediction.selection)+'</div><div class="pick-market">'+escapeHtml(prediction.market)+'</div><div class="outcome '+outcomeClass+'">'+outcomeText+'</div></div><div class="confidence"><strong>'+Math.round(Number(prediction.probability)*100)+'%</strong><span>Confiance '+escapeHtml(prediction.confidence)+'</span></div></div>'
    : '<div class="no-pick"><i></i>Analyse en attente ou données insuffisantes</div>';
  return '<article class="match"><div class="match-meta"><span class="league">'+escapeHtml(competition)+'</span><span class="status-tag">'+escapeHtml(statusText(m.status))+'</span></div><div class="teams"><div class="team"><div class="crest">'+escapeHtml(initials(home))+'</div><span class="team-name">'+escapeHtml(home)+'</span></div><div class="center-info">'+center+'</div><div class="team"><div class="crest">'+escapeHtml(initials(away))+'</div><span class="team-name">'+escapeHtml(away)+'</span></div></div>'+pick+'</article>';
}
function renderDay(label, items){
  return '<section class="day-section"><h3 class="day-title">'+label+' <span class="day-count">'+items.length+' match(s)</span></h3><div class="match-grid">'+(items.length ? items.map(renderMatch).join("") : '<div class="empty-state"><span class="empty-icon">⚽</span>Aucune rencontre enregistrée pour cette journée.</div>')+'</div></section>';
}
async function loadMatches(){
  const target = document.getElementById("matches");
  const badge = document.getElementById("connection");
  try{
    const response = await fetch("/api/matches/today");
    const result = await response.json();
    if(!response.ok) throw new Error(result.error || "Erreur de connexion");
    badge.innerHTML = '<i class="dot"></i><span>Base connectée</span>';
    const matches = Array.isArray(result.matches) ? result.matches : [];
    const todayMatches = matches.filter(m => localDate(m.kickoff_at) === todayKey);
    const tomorrowMatches = matches.filter(m => localDate(m.kickoff_at) === tomorrowKey);
    target.innerHTML = renderDay("Aujourd’hui",todayMatches)+renderDay("Demain",tomorrowMatches);
  }catch(error){
    badge.innerHTML = '<span style="color:#ffaaaa">● Connexion indisponible</span>';
    target.innerHTML = '<div class="empty-state error"><span class="empty-icon">!</span>'+escapeHtml(error.message || "Impossible de charger les rencontres.")+'</div>';
  }
}
loadMatches();
</script>
</body>
</html>\`;

function addCalendarDays(date: string, amount: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + amount));
  return [value.getUTCFullYear(), String(value.getUTCMonth() + 1).padStart(2, "0"), String(value.getUTCDate()).padStart(2, "0")].join("-");
}

function algeriaDayRange(now = new Date()): { start: string; end: string } {
  const today = algeriaDateKey(now);
  const dayAfterTomorrow = addCalendarDays(today, 2);
  return {
    start: new Date(`${today}T00:00:00+01:00`).toISOString(),
    end: new Date(`${dayAfterTomorrow}T00:00:00+01:00`).toISOString()
  };
}

async function getTodaysMatches(env: Env): Promise<Response> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({
      error: "Supabase connection is not configured on the Worker yet."
    }), { status: 503, headers: jsonHeaders });
  }

  const { start, end } = algeriaDayRange();
  const endpoint = new URL("/rest/v1/matches", env.SUPABASE_URL);
  endpoint.searchParams.set(
    "select",
    "id,kickoff_at,status,home_score,away_score,competition:competitions(name,country),home_team:teams!matches_home_team_id_fkey(name),away_team:teams!matches_away_team_id_fkey(name),predictions:experimental_predictions(market,selection,probability,confidence,issued_at,model_version,outcome)"
  );
  endpoint.searchParams.set("and", `(kickoff_at.gte.${start},kickoff_at.lt.${end})`);
  endpoint.searchParams.set("order", "kickoff_at.asc");
  endpoint.searchParams.set("limit", "200");
  endpoint.searchParams.set("experimental_predictions.experiment_key", "eq.2026-27-poisson-v1");

  const upstream = await fetch(endpoint.toString(), {
    headers: {
      "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
      "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Accept": "application/json"
    }
  });

  if (!upstream.ok) {
    const detail = await upstream.text();
    return new Response(JSON.stringify({
      error: "Supabase Data API request failed.",
      status: upstream.status,
      detail: detail.slice(0, 500)
    }), { status: 502, headers: jsonHeaders });
  }

  const matches = await upstream.json();
  return new Response(JSON.stringify({
    date: algeriaDateKey(),
    tomorrow: addCalendarDays(algeriaDateKey(), 1),
    timezone: "Africa/Algiers",
    matches
  }), { headers: jsonHeaders });
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // One bounded sync: one football-data request, two SportAPI fixture-list requests,
    // One bounded sync with a fixed provider and database request budget.
    ctx.waitUntil(syncTodaysFixtures(env).then(async (result) => {
      console.log("Daily fixtures sync completed", result);
      const experiment = await runExperimentalPredictions(env);
      console.log("Private forward-test cycle completed", experiment);
    }).catch((error) => {
      console.error("Daily fixtures sync failed", {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    }));
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({
        ok: true,
        service: "football-predictions-platform",
        environment: env.APP_ENV,
        timezone: env.APP_TIMEZONE,
        databaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
        fixtureProviderConfigured: Boolean(env.FOOTBALL_DATA_API_KEY),
        sportApiConfigured: Boolean(env.SPORTAPI_API_KEY),
        ingestionConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.FOOTBALL_DATA_API_KEY)
      }), { headers: jsonHeaders });
    }
    if (url.pathname === "/api/admin/historical/backfill" && request.method === "POST") {
      if (!env.HISTORICAL_SYNC_TOKEN) {
        return new Response(JSON.stringify({ error: "Historical backfill is not configured." }), {
          status: 503, headers: { ...jsonHeaders, "cache-control": "no-store" }
        });
      }
      if (request.headers.get("authorization") !== `Bearer ${env.HISTORICAL_SYNC_TOKEN}`) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...jsonHeaders, "cache-control": "no-store" }
        });
      }
      const competitionId = url.searchParams.get("competition");
      const season = Number(url.searchParams.get("season"));
      if (!competitionId || !Number.isInteger(season)) {
        return new Response(JSON.stringify({ error: "Provide competition and season query parameters." }), {
          status: 400, headers: { ...jsonHeaders, "cache-control": "no-store" }
        });
      }
      try {
        const result = await backfillHistoricalSeason(env, competitionId, season);
        return new Response(JSON.stringify(result), {
          headers: { ...jsonHeaders, "cache-control": "no-store" }
        });
      } catch (error) {
        return new Response(JSON.stringify({
          error: error instanceof Error ? error.message : "Historical backfill failed."
        }), { status: 502, headers: { ...jsonHeaders, "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/matches/today" && request.method === "GET") {
      return getTodaysMatches(env);
    }
    if (url.pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: jsonHeaders });
    }
    return new Response(page, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
};
