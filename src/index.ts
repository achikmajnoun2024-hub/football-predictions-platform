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

const page = `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#07110d"><title>Football Predictions</title>
<style>
:root{color-scheme:dark;--bg:#07110d;--panel:#101d17;--line:#20352a;--green:#6ee7a0;--muted:#9aada2}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% -20%,#173b29 0,transparent 55%),var(--bg);color:#f4fff7;font:16px system-ui,sans-serif;min-height:100vh}
header{padding:24px max(20px,calc((100% - 1080px)/2));border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:12px}
.brand{font-weight:800;letter-spacing:.12em}.brand span{color:var(--green)}.status{font-size:12px;color:var(--green);border:1px solid #28583c;padding:7px 11px;border-radius:99px;white-space:nowrap}
main{max-width:1080px;margin:auto;padding:64px 20px}.eyebrow{color:var(--green);font-size:12px;letter-spacing:.18em;text-transform:uppercase}
h1{font-size:clamp(34px,7vw,64px);line-height:1.05;margin:14px 0}.lead{color:var(--muted);max-width:620px;line-height:1.7}
.panel{margin-top:38px;padding:clamp(18px,4vw,28px);border:1px solid var(--line);border-radius:22px;background:linear-gradient(145deg,#13241a,#0b1711);box-shadow:0 24px 70px #0005}
.panel-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.panel h2{margin:0;font-size:20px}.date{color:var(--muted);font-size:13px}
.matches{display:grid;gap:14px;margin-top:22px}.match{padding:18px;border:1px solid var(--line);border-radius:16px;background:#0b1711}.match-top{display:flex;justify-content:space-between;gap:12px;color:var(--muted);font-size:12px}.teams{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;margin:18px 0}.team{font-weight:700}.team:last-child{text-align:right}.vs{color:var(--muted);font-size:12px}.prediction{border-top:1px solid var(--line);padding-top:14px;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}.pick{font-weight:700;color:var(--green)}.confidence{font-size:12px;color:var(--muted)}.empty{color:var(--muted);padding:28px 0;text-align:center}.error{color:#ffb4a8}.small{font-size:12px;color:var(--muted)}
footer{max-width:1080px;margin:0 auto;padding:20px;color:#71857a;font-size:12px}
@media(max-width:560px){header{padding:18px 16px}.brand{font-size:13px;letter-spacing:.08em}main{padding:42px 16px}.match{padding:14px}.teams{font-size:14px}}
</style></head><body>
<header><div class="brand">FOOTBALL<span>PREDICTIONS</span></div><div class="status" id="connection">● Connexion à la base...</div></header>
<main><div class="eyebrow">Analyse football • Données • Probabilités</div>
<h1>Un match.<br><span style="color:var(--green)">Un seul pronostic.</span></h1>
<p class="lead">Une plateforme qui analyse les rencontres et sélectionne le marché le plus pertinent à partir des données disponibles. Les pronostics sont probabilistes et ne garantissent aucun résultat.</p>
<section class="panel"><div class="panel-head"><h2>Rencontres du jour et de demain</h2><span class="date" id="today"></span></div>
<div id="matches" class="matches"><div class="empty">Chargement des rencontres...</div></div>
</section>
</main><footer>Les probabilités sont des estimations statistiques, pas des garanties. • Fuseau horaire : Algérie</footer>
<script>
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateFormatter = new Intl.DateTimeFormat("fr-FR",{dateStyle:"full",timeZone:"Africa/Algiers"});
const dateText = dateFormatter.format(new Date());
const tomorrowDate = new Date(Date.now() + 86400000);
document.getElementById("today").textContent = dateText + " · " + dateFormatter.format(tomorrowDate);
const timeText = (value) => new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Algiers"}).format(new Date(value));
const statusText = (value) => ({scheduled:"À venir",live:"En direct",finished:"Terminé",in_progress:"En direct"}[String(value||"").toLowerCase()] || value || "Statut indisponible");
async function loadMatches(){
  const target = document.getElementById("matches");
  const badge = document.getElementById("connection");
  try {
    const response = await fetch("/api/matches/today");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Erreur de connexion");
    badge.textContent = "● Base de données connectée";
    if (!result.matches || result.matches.length === 0) {
      target.innerHTML = "<div class='empty'>Aucune rencontre enregistrée pour aujourd'hui ou demain.</div>";
      return;
    }
    const localDate = (value) => new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
    const todayKey = localDate(new Date());
    const tomorrowKey = localDate(new Date(Date.now() + 86400000));
    const renderMatch = (m) => {
      const prediction = Array.isArray(m.predictions) ? m.predictions[0] : m.predictions;
      const competition = m.competition?.name || "Compétition";
      const home = m.home_team?.name || "Équipe domicile";
      const away = m.away_team?.name || "Équipe extérieur";
      const score = m.home_score !== null && m.away_score !== null ? m.home_score + " – " + m.away_score : timeText(m.kickoff_at);
      const outcomeLabel = ({won:"✓ Réussi",lost:"✕ Échoué",void:"Annulé"}[String(prediction?.outcome || "")] || "En attente");
      const pick = prediction ? '<div class="prediction"><div><div class="small">Pronostic expérimental unique · Poisson v1</div><div class="pick">'+escapeHtml(prediction.selection)+' · '+escapeHtml(prediction.market)+'</div></div><div class="confidence">'+Math.round(Number(prediction.probability)*100)+'% · Confiance '+escapeHtml(prediction.confidence)+' · '+outcomeLabel+'</div></div>' : '<div class="prediction"><span class="small">Analyse en attente / données insuffisantes</span></div>';
      return '<article class="match"><div class="match-top"><span>'+escapeHtml(competition)+'</span><span>'+escapeHtml(statusText(m.status))+'</span></div><div class="teams"><div class="team">'+escapeHtml(home)+'</div><div class="vs">'+escapeHtml(score)+'</div><div class="team">'+escapeHtml(away)+'</div></div>'+pick+'</article>';
    };
    const todayMatches = result.matches.filter((m) => localDate(m.kickoff_at) === todayKey);
    const tomorrowMatches = result.matches.filter((m) => localDate(m.kickoff_at) === tomorrowKey);
    const heading = (label, items) => '<div class="day-heading" style="margin:8px 0 2px;color:var(--green);font-weight:700">'+label+' ('+items.length+')</div>' + (items.length ? items.map(renderMatch).join("") : '<div class="empty">Aucune rencontre prévue.</div>');
    target.innerHTML = heading("Aujourd’hui", todayMatches) + heading("Demain", tomorrowMatches);
  } catch (error) {
    badge.textContent = "● Connexion à configurer";
    target.innerHTML = '<div class="empty error">'+escapeHtml(error.message || "Impossible de charger les rencontres.")+'</div>';
  }
}
loadMatches();
</script>
</body></html>`;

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
