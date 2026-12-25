export interface Env {
  APP_TIMEZONE: string;
  APP_ENV: string;
}

const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

const page = `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#07110d"><title>Football Predictions</title>
<style>
:root{color-scheme:dark;--bg:#07110d;--panel:#101d17;--line:#20352a;--green:#6ee7a0;--muted:#9aada2}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% -20%,#173b29 0,transparent 55%),var(--bg);color:#f4fff7;font:16px system-ui,sans-serif;min-height:100vh}
header{padding:24px max(20px,calc((100% - 1080px)/2));border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}
.brand{font-weight:800;letter-spacing:.12em}.brand span{color:var(--green)}.status{font-size:12px;color:var(--green);border:1px solid #28583c;padding:7px 11px;border-radius:99px}
main{max-width:1080px;margin:auto;padding:64px 20px}.eyebrow{color:var(--green);font-size:12px;letter-spacing:.18em;text-transform:uppercase}
h1{font-size:clamp(34px,7vw,64px);line-height:1.05;margin:14px 0}.lead{color:var(--muted);max-width:620px;line-height:1.7}
.panel{margin-top:38px;padding:28px;border:1px solid var(--line);border-radius:22px;background:linear-gradient(145deg,#13241a,#0b1711);box-shadow:0 24px 70px #0005}
.panel h2{margin:0 0 8px;font-size:20px}.empty{color:var(--muted);padding:28px 0;text-align:center}
footer{max-width:1080px;margin:0 auto;padding:20px;color:#71857a;font-size:12px}
</style></head><body>
<header><div class="brand">FOOTBALL<span>PREDICTIONS</span></div><div class="status">● Prototype en construction</div></header>
<main><div class="eyebrow">Analyse football • Données • Probabilités</div>
<h1>Un match.<br><span style="color:var(--green)">Un seul pronostic.</span></h1>
<p class="lead">Une plateforme qui analyse les rencontres et sélectionne le marché le plus pertinent à partir des données disponibles. Les pronostics sont probabilistes et ne garantissent aucun résultat.</p>
<section class="panel"><h2>Rencontres du jour</h2><p class="lead">Le calendrier et le moteur d’analyse seront connectés après la configuration sécurisée des sources de données.</p><div class="empty">Les rencontres seront affichées ici.</div></section>
</main><footer>Les probabilités sont des estimations statistiques, pas des garanties. • Fuseau horaire : Algérie</footer>
</body></html>`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({ ok: true, service: "football-predictions-platform", environment: env.APP_ENV, timezone: env.APP_TIMEZONE }), { headers });
    }
    if (url.pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Not implemented yet" }), { status: 501, headers });
    }
    return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
};
