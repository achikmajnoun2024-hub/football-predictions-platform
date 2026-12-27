import { algeriaDateKey } from "./domain/daily-fixtures";
import { syncTodaysFixtures } from "./ingestion/sync";
import { backfillHistoricalSeason } from "./ingestion/historical";
import { runExperimentalPredictions } from "./ingestion/experimental-predictions";

export interface Env {
  APP_TIMEZONE: string;
  APP_ENV: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  FOOTBALL_DATA_API_KEY?: string;
  SPORTAPI_API_KEY?: string;
  TEAM_LOGOS?: R2Bucket;
  HISTORICAL_SYNC_TOKEN?: string;
}

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=30, s-maxage=60"
};

const noStoreJsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store, no-cache, must-revalidate"
};

const page = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#090e18">
<meta name="description" content="AI BET PLATFORM — تحليلات وتوقعات كرة القدم">
<title>AI BET PLATFORM | توقعات كرة القدم</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap');
:root{color-scheme:dark;--bg:#080d17;--surface:#101a2a;--surface-2:#152238;--surface-3:#1b2a40;--line:#293a52;--text:#f4f7fc;--muted:#91a2b9;--lime:#c9f36b;--lime-2:#a8dc45;--red:#ff737d;--gold:#f2c66d;--blue:#78aaff}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -18%,#1b3454 0,transparent 48%),radial-gradient(ellipse at 100% 45%,#12213a 0,transparent 34%),var(--bg);color:var(--text);font:15px/1.7 'Cairo',system-ui,sans-serif}
button{font:inherit}
.top{height:76px;position:sticky;top:0;z-index:20;background:#080d17eF;backdrop-filter:blur(18px);border-bottom:1px solid #ffffff12}
.top-inner{max-width:1240px;height:100%;margin:auto;padding:0 26px;display:flex;align-items:center;justify-content:space-between;position:relative}
.brand{display:flex;align-items:center;gap:12px;font-weight:900;font-size:21px;letter-spacing:.4px}
.mark{width:46px;height:46px;border-radius:16px;background:linear-gradient(145deg,#e2ff9b,#a7df45);color:#101827;display:grid;place-items:center;box-shadow:0 8px 28px #c8f36c30;border:1px solid #efffc477}
.mark svg{width:31px;height:31px}
.brand b{color:var(--lime)}
.brand-name{display:flex;align-items:baseline;gap:5px;white-space:nowrap}
.brand-name small{font-size:9px;letter-spacing:2px;color:#9aabc2;font-weight:800;margin-inline-start:4px}
#connection{display:flex!important}
.connection{align-items:center;gap:9px;color:#c0cddd;font-size:11px;background:#111c2c;border:1px solid var(--line);border-radius:30px;padding:8px 13px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--lime);box-shadow:0 0 0 4px #c8f36c18;flex:none}
main{max-width:1240px;margin:auto;padding:34px 26px 70px}
.hero{position:relative;overflow:hidden;border:1px solid #ffffff17;border-radius:28px;padding:38px 34px 34px;margin-bottom:35px;background:linear-gradient(115deg,#1b2e49,#111d30 62%,#17263b);box-shadow:0 24px 65px #0004;text-align:center}
.hero:before{content:'';position:absolute;width:320px;height:320px;border:1px solid #c8f36c13;border-radius:50%;left:-115px;top:-170px;box-shadow:0 0 0 28px #c8f36c08,0 0 0 58px #c8f36c05}
.hero:after{content:'⚽';position:absolute;right:30px;bottom:-42px;font-size:150px;opacity:.045;transform:rotate(-18deg);pointer-events:none}
.kicker{color:var(--lime);font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:9px;letter-spacing:.2px}
.kicker:before,.kicker:after{content:'';width:24px;height:1px;background:#c8f36c70}
h1{font-size:clamp(28px,5vw,46px);line-height:1.35;margin:13px 0 9px;font-weight:900;letter-spacing:-1px}
.hero p{margin:0 auto;color:#b3c1d3;font-size:14px;max-width:650px}
.hero-foot{display:flex;align-items:center;justify-content:center;gap:11px;flex-wrap:wrap;margin-top:24px;color:#dce5f1;font-size:12px}
.hero-foot strong{color:var(--lime);font-weight:900}
.heading{display:flex;align-items:center;justify-content:space-between;gap:15px;margin:0 0 18px}
.heading h2{margin:0;font-size:23px;font-weight:900;letter-spacing:-.3px}
.heading p{margin:3px 0 0;color:var(--muted);font-size:12px}
.date{border:1px solid var(--line);background:#111c2c;padding:8px 14px;border-radius:12px;color:#cbd6e5;font-size:11px;white-space:nowrap}
.day-tabs{display:flex;justify-content:center;gap:7px;margin:0 auto 24px;padding:6px;background:#0e1827;border:1px solid #293a52;border-radius:16px;max-width:390px;box-shadow:0 8px 24px #0002}
.day-tab{flex:1;border:0;border-radius:11px;padding:11px 15px;background:transparent;color:#aebdd0;font:800 14px 'Cairo',sans-serif;cursor:pointer;transition:background .18s,color .18s,transform .18s}
.day-tab:hover{color:#fff;background:#ffffff0a}
.day-tab.active{background:linear-gradient(135deg,#d9fb8e,#b9e85a);color:#101827;box-shadow:0 5px 18px #c8f36c25}
.day-panel{min-height:150px}
.day-panel[hidden]{display:none}
.day-overview{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 17px;margin:0 0 22px;border:1px solid #ffffff12;border-radius:17px;background:linear-gradient(100deg,#15243a,#101a2a)}
.day-overview h3{margin:0;font-size:17px;font-weight:900}
.day-overview p{margin:2px 0 0;color:var(--muted);font-size:11px}
.day-stats{display:flex;gap:8px;flex-wrap:wrap}
.day-stat{padding:5px 10px;border:1px solid #ffffff13;background:#ffffff08;border-radius:9px;color:#bdc9d9;font-size:10px;font-weight:800;white-space:nowrap}
.day-stat.live{color:var(--red);border-color:#ff737d35;background:#ff737d0c}
.day-stat.upcoming{color:var(--lime);border-color:#c8f36c30;background:#c8f36c0b}
.status-group{margin:0 0 28px}
.status-group>.day-head{display:flex;align-items:center;gap:10px;margin:0 0 13px;font-size:15px;font-weight:900}
.day-head:after{content:'';height:1px;background:linear-gradient(90deg,var(--line),transparent);flex:1}
.day-head:before{content:'';height:1px;background:linear-gradient(270deg,var(--line),transparent);flex:1}
.status-group.live>.day-head{color:var(--red)}
.status-group.upcoming>.day-head{color:var(--lime)}
.status-group.finished>.day-head{color:#aebbd0}
.status-group.postponed>.day-head{color:var(--gold)}
.count{font-size:10px;color:var(--muted);font-weight:700;white-space:nowrap}
.grid{display:flex;gap:14px;overflow-x:auto;overflow-y:hidden;padding:3px 2px 15px;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:#53647b #111b2b;-webkit-overflow-scrolling:touch;direction:rtl}
.grid::-webkit-scrollbar{height:6px}
.grid::-webkit-scrollbar-track{background:#111b2b;border-radius:8px}
.grid::-webkit-scrollbar-thumb{background:#53647b;border-radius:8px}
.grid>.match{flex:0 0 326px;scroll-snap-align:start}
.grid.single{justify-content:center}
.grid>.empty{flex:0 0 100%;width:100%;scroll-snap-align:none}
.match{min-width:0;position:relative;border:1px solid #2a3c55;border-radius:20px;padding:16px 17px 15px;background:linear-gradient(150deg,#17263b,#101a29 78%);box-shadow:0 12px 28px #00025;transition:border-color .2s,transform .2s,box-shadow .2s}
.match:hover{border-color:#819d53;transform:translateY(-3px);box-shadow:0 17px 34px #0004}
.meta{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:10px;border-bottom:1px solid #ffffff0c;color:#bac7d8;font-size:10px}
.league{font-weight:900;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:70%;text-align:right}
.state{white-space:nowrap;border:1px solid #ffffff15;background:#ffffff08;padding:3px 9px;border-radius:20px;color:#b8c5d6;font-size:9px;font-weight:800}
.live .state{color:var(--red);border-color:#ff737d3b;background:#ff737d10}
.teams{display:grid;grid-template-columns:minmax(0,1fr) 68px minmax(0,1fr);align-items:center;gap:7px;padding:19px 0 17px}
.team{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;min-width:0}
.crest{width:61px;height:61px;border-radius:18px;display:grid;place-items:center;position:relative;overflow:hidden;color:#fff;font-size:15px;font-weight:900;isolation:isolate;box-shadow:0 7px 18px #0003}
.crest.is-fallback{background:linear-gradient(145deg,hsl(var(--crest-hue) 72% 48%),hsl(calc(var(--crest-hue) + 32) 72% 24%));border:1px solid #ffffff35}
.crest.is-fallback:before{content:'';position:absolute;inset:5px;border:1px solid #ffffff65;border-radius:13px;opacity:.65}
.crest.is-fallback:after{content:'✦';position:absolute;top:3px;right:8px;font-size:9px;color:#ffffffa8}
.crest.has-image{background:#f6f8fb;border:1px solid #ffffff25}
.crest img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:6px;background:#f6f8fb;border-radius:17px;z-index:2}
.crest-fallback{position:relative;z-index:1;text-shadow:0 2px 5px #0005;letter-spacing:.4px}
.team-name{font-size:12px;line-height:1.45;font-weight:900;max-width:100%;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:35px;color:#eef3fa}
.center{text-align:center;color:var(--muted);font-size:10px;line-height:1.45}
.center strong{display:block;color:#f7f9fc;font-size:18px;font-weight:900;direction:ltr;letter-spacing:.4px}
.center small{font-size:9px;color:#91a2b9}
.pick{border-top:1px solid #ffffff13;padding-top:13px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.pick-info{min-width:0;text-align:right;flex:1}
.pick-caption{font-size:9px;color:#9eafc4;font-weight:800}
.pick-name{font-size:15px;color:var(--lime);font-weight:900;line-height:1.55}
.pick-market{font-size:10px;color:#a4b2c5}
.confidence{text-align:center;flex:none;min-width:83px;padding:5px 8px;border-radius:12px;background:#c8f36c0b;border:1px solid #c8f36c20}
.confidence b{display:block;color:var(--lime);font-size:19px;line-height:1.3;direction:ltr}
.confidence span{font-size:9px;color:#b1c0d2}
.result{display:inline-flex;margin-top:7px;padding:3px 8px;border-radius:7px;font-size:10px;font-weight:800;background:#ffffff0b;color:#b7c4d5}
.won{color:var(--lime);background:#c8f36c16}
.lost{color:var(--red);background:#ff777e16}
.void{color:var(--gold);background:#f0c66c16}
.no-pick{border-top:1px solid #ffffff12;padding-top:13px;color:#b5c1d1;font-size:11px;display:flex;align-items:center;gap:8px}
.no-pick i{width:7px;height:7px;border-radius:50%;background:var(--gold);box-shadow:0 0 0 4px #f0c66c12}
.empty{grid-column:1/-1;text-align:center;padding:28px 16px;border:1px dashed #3a4d66;border-radius:17px;color:#aab8ca;background:#111c2b;font-size:12px}
.notice{margin-top:28px;border:1px solid #ffffff12;border-radius:14px;padding:13px 16px;background:#ffffff05;color:#91a1b6;font-size:10px;line-height:1.9;text-align:center}
footer{border-top:1px solid #ffffff12;padding:20px 22px;text-align:center;color:#718096;font-size:10px}
@media(max-width:760px){.top{height:68px}.top-inner{padding:0 14px}.brand{font-size:18px;gap:9px}.mark{width:41px;height:41px;border-radius:14px}.brand-name small{font-size:8px;letter-spacing:1.4px}.connection{font-size:0;padding:9px}.connection .dot{width:9px;height:9px}main{padding:22px 13px 48px}.hero{padding:27px 17px 25px;border-radius:22px;margin-bottom:27px}.hero:after{font-size:95px;right:4px;bottom:-25px}h1{font-size:29px}.hero p{font-size:12px}.hero-foot{font-size:10px;gap:7px;margin-top:18px}.heading{align-items:flex-start;flex-direction:column;gap:9px}.heading h2{font-size:20px}.date{align-self:flex-start}.day-tabs{margin-bottom:19px}.day-overview{align-items:flex-start;flex-direction:column;padding:13px}.day-overview h3{font-size:16px}.day-stats{gap:6px}.day-stat{font-size:9px;padding:4px 8px}.status-group{margin-bottom:23px}.status-group>.day-head{font-size:13px}.grid{gap:11px}.grid>.match{flex-basis:min(86vw,340px)}.match{padding:14px 14px 13px}.crest{width:56px;height:56px;border-radius:16px}.teams{grid-template-columns:minmax(0,1fr) 61px minmax(0,1fr);padding:16px 0 14px}.team-name{font-size:11px}.pick-name{font-size:14px}.confidence{min-width:76px}.notice{font-size:9px}}
@media(min-width:1100px){main{padding-top:40px}.hero{padding-top:43px;padding-bottom:39px}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{scroll-behavior:auto!important;transition:none!important}}
</style>
</head>
<body>
<header class="top"><div class="top-inner"><div class="brand"><span class="mark" aria-label="AI Bet Platform logo"><svg viewBox="0 0 64 64" role="img" aria-hidden="true"><path d="M32 4 55 17v30L32 60 9 47V17L32 4Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="m32 13 12 7v14l-12 7-12-7V20l12-7Z" fill="#101827" stroke="currentColor" stroke-width="2"/><path d="m26 32 6-12 6 12M28.5 27h7M18 44l7-4M46 44l-7-4M14 22l6 1M50 22l-6 1" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14" cy="22" r="2.4" fill="currentColor"/><circle cx="50" cy="22" r="2.4" fill="currentColor"/><circle cx="18" cy="44" r="2.4" fill="currentColor"/><circle cx="46" cy="44" r="2.4" fill="currentColor"/></svg></span><span class="brand-name"><b>AI</b> BET <small>PLATFORM</small></span></div><div class="connection" id="connection"><i class="dot"></i><span>جاري الاتصال</span></div></div></header>
<main>
<section class="hero"><div class="kicker">✦ مركز التحليل الذكي لكرة القدم</div><h1>كل مواجهة… قراءة أعمق قبل صافرة البداية</h1><p>تحليلات إحصائية وتوقع واحد مختار لكل مباراة، مع توضيح مستوى الثقة ونتيجة التوقع بعد نهاية اللقاء.</p><div class="hero-foot"><strong>مباراة واحدة</strong><span>•</span><strong>توقع واحد</strong><span>•</span><span>بتوقيت الجزائر</span></div></section>
<section><div class="heading"><div><h2>مباريات اليوم وغداً</h2><p>تابع المواجهات والتوقعات في مكان واحد</p></div><div class="date" id="dates">جارٍ تحميل التاريخ</div></div><div id="matches"><div class="empty">جارٍ تحميل المباريات…</div></div><div class="notice">التوقعات المعروضة تجريبية وتعتمد على تحليل إحصائي للبيانات المتاحة. نسبة الثقة تقدير احتمالي وليست ضماناً للنتيجة أو توصية بالمراهنة.</div></section>
</main><footer>© AI BET PLATFORM — جميع الحقوق محفوظة · توقيت الجزائر</footer>
<script>
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate=new Intl.DateTimeFormat('ar-DZ',{day:'numeric',month:'long',timeZone:'Africa/Algiers'});
const fmtTime=v=>new Intl.DateTimeFormat('ar-DZ',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Africa/Algiers'}).format(new Date(v));
const key=v=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Africa/Algiers'}).format(new Date(v));
const now=new Date(),tomorrow=new Date(now.getTime()+86400000),todayKey=key(now),tomorrowKey=key(tomorrow);
document.getElementById('dates').textContent=fmtDate.format(now)+' — '+fmtDate.format(tomorrow);
const statuses={scheduled:'لم تبدأ',timed:'لم تبدأ',live:'مباشرة',in_progress:'مباشرة',finished:'انتهت',postponed:'مؤجلة',suspended:'متوقفة',cancelled:'أُلغيت'};
const markets={OVER_UNDER:'الأهداف',BTTS:'تسجيل الفريقين',DOUBLE_CHANCE:'فرصة مزدوجة','1X2':'الفائز بالمباراة',CLEAN_SHEET:'شباك نظيفة'};
function selectionLabel(v){
 const map={HOME_WIN:'فوز صاحب الأرض',DRAW:'تعادل',AWAY_WIN:'فوز الضيف',HOME_OR_DRAW:'صاحب الأرض أو تعادل',DRAW_OR_AWAY:'الضيف أو تعادل',EITHER_TEAM_WIN:'فوز أحد الفريقين',YES:'نعم',NO:'لا',HOME_TEAM:'صاحب الأرض',AWAY_TEAM:'الفريق الضيف'};
 if(map[v])return map[v];
 const m=String(v||'').match(/^(OVER|UNDER)_(\d+)_(\d+)$/);
 if(m)return (m[1]==='OVER'?'أكثر من ':'أقل من ')+m[2]+'.'+m[3]+' هدف';
 return v||'قيد التحليل';
}
const initials=n=>{const a=String(n||'').trim().split(/\s+/).filter(Boolean);return a.length>1?(a[0][0]+a[a.length-1][0]).toUpperCase():(a[0]||'FC').slice(0,2).toUpperCase()};
function crest(url,name){const letters=initials(name);const hue=[...String(name||'')].reduce((n,c)=>((n*31+c.charCodeAt(0))>>>0),7)%360;const source=typeof url==='string'&&/^https:\/\//i.test(url)?url:'';const hasImage=Boolean(source);return '<div class="crest '+(hasImage?'has-image':'is-fallback')+'" style="--crest-hue:'+hue+'"><span class="crest-fallback">'+esc(letters)+'</span>'+(hasImage?'<img src="'+esc(source)+'" alt="شعار '+esc(name)+'" loading="lazy" onerror="this.remove();this.parentElement.classList.remove(&quot;has-image&quot;);this.parentElement.classList.add(&quot;is-fallback&quot;)">':'')+'</div>'}
function renderMatch(m){
 const p=Array.isArray(m.predictions)?m.predictions[0]:m.predictions;
 const home=m.home_team?.name||'الفريق المضيف',away=m.away_team?.name||'الفريق الضيف';
 const done=m.home_score!=null&&m.away_score!=null;
 const center=done?'<strong>'+esc(m.home_score)+' – '+esc(m.away_score)+'</strong><small>النتيجة النهائية</small>':'<strong>'+esc(fmtTime(m.kickoff_at))+'</strong><small>توقيت الجزائر</small>';
 const o=String(p?.outcome||''),oText={won:'✓ توقع صحيح',lost:'✕ توقع غير صحيح',void:'توقع ملغى'}[o]||'بانتظار النتيجة';
 const pick=p?'<div class="pick"><div class="pick-info"><div class="pick-caption">التوقع الإحصائي</div><div class="pick-name">'+esc(selectionLabel(p.selection))+'</div><div class="pick-market">'+esc(markets[p.market]||'توقع المباراة')+'</div><div class="result '+(o==='won'?'won':o==='lost'?'lost':o==='void'?'void':'')+'">'+oText+'</div></div><div class="confidence"><b>'+Math.round(Number(p.probability)*100)+'٪</b><span>مستوى الثقة: '+esc(({low:'منخفض',medium:'متوسط',high:'مرتفع'})[p.confidence]||'غير محدد')+'</span></div></div>':'<div class="no-pick"><i></i>لا تتوفر بيانات كافية لإصدار توقع حالياً</div>';
 return '<article class="match"><div class="meta"><span class="league">'+esc(m.competition?.name||'بطولة')+'</span><span class="state">'+esc(statuses[String(m.status||'').toLowerCase()]||'قريباً')+'</span></div><div class="teams"><div class="team">'+crest(m.home_team?.crest_url,home)+'<span class="team-name">'+esc(home)+'</span></div><div class="center">'+center+'</div><div class="team">'+crest(m.away_team?.crest_url,away)+'<span class="team-name">'+esc(away)+'</span></div></div>'+pick+'</article>';
}
function competitionPriority(m){
 const name=String(m.competition?.name||'').toLowerCase();
 const country=String(m.competition?.country||'').toLowerCase();
 const text=name+' '+country;
 if(/premier league|la liga|serie a|bundesliga|ligue 1|الدوري الممتاز|الدوري الإسباني|الدوري الإيطالي|الدوري الألماني|الدوري الفرنسي/.test(text))return 0;
 if(/championship|league one|league two|segunda|serie b|2\. bundesliga|ligue 2|segunda división|segunda division/.test(text))return 1;
 if(/champions league|europa league|conference league|fa cup|carabao|copa del rey|coppa italia|dfb|coupe de france|cup|كأس/.test(text))return 2;
 if(/portugal|primeira|liga portugal|netherlands|eredivisie|turkey|super lig|belgium|pro league|هولندا|البرتغال|تركيا|بلجيكا/.test(text))return 3;
 return 4;
}
function matchGroup(items){
 const groups=[
  {key:'live',label:'🔴 المباريات المباشرة',test:m=>['live','in_progress','in-play','paused','1h','2h','ht'].includes(String(m.status||'').toLowerCase())},
  {key:'upcoming',label:'🕒 المباريات القادمة',test:m=>['scheduled','timed'].includes(String(m.status||'').toLowerCase())},
  {key:'postponed',label:'⏸ المباريات المؤجلة أو المتوقفة',test:m=>['postponed','suspended'].includes(String(m.status||'').toLowerCase())},
  {key:'finished',label:'✓ المباريات المنتهية',test:m=>['finished','ft','awarded','after_extra_time','after_penalties'].includes(String(m.status||'').toLowerCase())}
 ];
 const nowMs=Date.now();
 const buckets={live:[],upcoming:[],postponed:[],finished:[]};
 for(const m of items){
  const status=String(m.status||'').toLowerCase();
  if(['cancelled','canceled','abandoned'].includes(status))continue;
  let group=groups.find(g=>g.test(m))?.key;
  if(!group) group=Date.parse(m.kickoff_at)>nowMs?'upcoming':'finished';
  buckets[group].push(m);
 }
 for(const k of Object.keys(buckets)) buckets[k].sort((a,b)=>competitionPriority(a)-competitionPriority(b)||new Date(a.kickoff_at)-new Date(b.kickoff_at));
 const sections=groups.filter(g=>buckets[g.key].length>0).map(g=>{
  const list=buckets[g.key];
  const gridClass=list.length===1?"grid single":"grid";
  return '<section class="status-group '+g.key+'"><h4 class="day-head">'+g.label+' <span class="count">'+list.length+' مباراة</span></h4><div class="'+gridClass+'">'+list.map(renderMatch).join('')+'</div></section>';
 }).join('');
 return sections||'<div class="empty">لا توجد مباريات مسجلة لهذا اليوم حالياً</div>';
}
function day(label,items,id){const live=items.filter(m=>['live','in_progress','in-play','paused','1h','2h','ht'].includes(String(m.status||'').toLowerCase())).length;const upcoming=items.filter(m=>['scheduled','timed'].includes(String(m.status||'').toLowerCase())).length;const finished=items.filter(m=>['finished','ft','awarded','after_extra_time','after_penalties'].includes(String(m.status||'').toLowerCase())).length;return '<section class="day-panel" id="'+id+'"><div class="day-overview"><div><h3>'+label+'</h3><p>'+items.length+' مباراة ضمن جدول هذا اليوم</p></div><div class="day-stats"><span class="day-stat live">مباشرة '+live+'</span><span class="day-stat upcoming">قادمة '+upcoming+'</span><span class="day-stat">منتهية '+finished+'</span></div></div>'+matchGroup(items)+'</section>'}
function showDay(which){
 document.querySelectorAll('.day-tab').forEach(button=>{const active=button.dataset.day===which;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
 document.getElementById('today-panel').hidden=which!=='today';
 document.getElementById('tomorrow-panel').hidden=which!=='tomorrow';
}
async function load(){
 const target=document.getElementById('matches'),badge=document.getElementById('connection');
 try{
  const res=await fetch('/api/matches/today',{cache:'no-store'});const data=await res.json();if(!res.ok)throw new Error(data.error||'تعذر تحميل المباريات');
  badge.innerHTML='<i class="dot"></i><span>البيانات متصلة</span>';
  const all=Array.isArray(data.matches)?data.matches:[];
  const todayMatches=all.filter(x=>key(x.kickoff_at)===todayKey);
  const tomorrowMatches=all.filter(x=>key(x.kickoff_at)===tomorrowKey);
  target.innerHTML='<div class="day-tabs" role="tablist" aria-label="اختيار يوم المباريات"><button type="button" class="day-tab active" data-day="today" role="tab" aria-selected="true" aria-pressed="true">اليوم <span class="count">('+todayMatches.length+')</span></button><button type="button" class="day-tab" data-day="tomorrow" role="tab" aria-selected="false" aria-pressed="false">الغد <span class="count">('+tomorrowMatches.length+')</span></button></div>'+day('مباريات اليوم',todayMatches,'today-panel')+day('مباريات الغد',tomorrowMatches,'tomorrow-panel');
  target.querySelectorAll('.day-tab').forEach(button=>button.addEventListener('click',()=>showDay(button.dataset.day)));
  showDay('today');
 }catch(e){badge.innerHTML='<span style="color:#ff9a9a">الاتصال غير متاح</span>';target.innerHTML='<div class="empty">'+esc(e.message||'حدث خطأ أثناء تحميل المباريات')+'</div>'}
}
load();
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
  const now = new Date();
  const today = algeriaDateKey(now);
  const tomorrow = addCalendarDays(today, 1);
  const cacheKey = new Request(
    `https://football-predictions-platform-cache.internal/api/matches/today?date=${today}`
  );
  const edgeCache = caches.default;

  // Reuse a short-lived per-edge response instead of querying Supabase for
  // every visitor. The short TTL keeps live scores reasonably fresh.
  try {
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
  } catch (error) {
    console.warn("Fixture edge-cache read failed; falling back to Supabase.", error);
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({
      error: "Supabase connection is not configured on the Worker yet."
    }), { status: 503, headers: noStoreJsonHeaders });
  }

  const { start, end } = algeriaDayRange(now);
  const endpoint = new URL("/rest/v1/matches", env.SUPABASE_URL);
  endpoint.searchParams.set(
    "select",
    "id,kickoff_at,status,home_score,away_score,competition:competitions(name,country),home_team:teams!matches_home_team_id_fkey(id,name,crest_url),away_team:teams!matches_away_team_id_fkey(id,name,crest_url),predictions:predictions(market,selection,probability,confidence,issued_at,model_version,outcome)"
  );
  endpoint.searchParams.set("and", `(kickoff_at.gte.${start},kickoff_at.lt.${end})`);
  endpoint.searchParams.set("order", "kickoff_at.asc");
  endpoint.searchParams.set("limit", "500");

  let upstream: Response;
  try {
    upstream = await fetch(endpoint.toString(), {
      headers: {
        "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Accept": "application/json"
      }
    });
  } catch (error) {
    console.error("Supabase public match request failed before receiving a response.", {
      message: error instanceof Error ? error.message : String(error)
    });
    return new Response(JSON.stringify({
      error: "تعذر تحميل المباريات حالياً. يرجى المحاولة بعد قليل."
    }), { status: 502, headers: noStoreJsonHeaders });
  }

  if (!upstream.ok) {
    // Keep upstream diagnostics in Worker logs; never expose database internals
    // or provider response bodies to anonymous website visitors.
    console.error("Supabase public match read failed.", { status: upstream.status });
    return new Response(JSON.stringify({
      error: "تعذر تحميل المباريات حالياً. يرجى المحاولة بعد قليل."
    }), { status: 502, headers: noStoreJsonHeaders });
  }

  let received: Array<{ kickoff_at?: string }>;
  try {
    const payload: unknown = await upstream.json();
    if (!Array.isArray(payload)) throw new Error("Supabase returned a non-array match payload.");
    received = payload as Array<{ kickoff_at?: string }>;
  } catch (error) {
    console.error("Supabase public match response was not valid JSON.", {
      message: error instanceof Error ? error.message : String(error)
    });
    return new Response(JSON.stringify({
      error: "تعذر تحميل المباريات حالياً. يرجى المحاولة بعد قليل."
    }), { status: 502, headers: noStoreJsonHeaders });
  }

  // Defensively enforce the Algeria calendar window even if an upstream/cache layer returns stale rows.
  const matches = received.filter((match) => {
    if (!match.kickoff_at) return false;
    const day = algeriaDateKey(new Date(match.kickoff_at));
    return day === today || day === tomorrow;
  });
  const response = new Response(JSON.stringify({
    date: today,
    tomorrow,
    timezone: "Africa/Algiers",
    matches
  }), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30",
      "x-content-type-options": "nosniff"
    }
  });

  // Cache API failures are non-fatal: the live Supabase result is still served.
  try {
    await edgeCache.put(cacheKey, response.clone());
  } catch (error) {
    console.warn("Fixture edge-cache write failed; returning fresh data.", error);
  }
  return response;
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // One bounded sync every 30 minutes: one football-data request, up to three
    // SportAPI fixture-list requests, and at most one team-profile lookup while
    // controlled logo backfill still has unprocessed teams.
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
        databaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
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
    const teamLogoMatch = url.pathname.match(/^\/api\/team-logo\/(\d+)$/);
    if (teamLogoMatch && request.method === "GET") {
      const teamId = teamLogoMatch[1];
      const objectKey = `teams/${teamId}`;
      const imageHeaders = (contentType: string) => ({
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "x-content-type-options": "nosniff"
      });

      // Prefer a permanent R2 copy. Once stored, this team never needs another
      // SportAPI logo request unless its R2 object is manually removed.
      if (env.TEAM_LOGOS) {
        const saved = await env.TEAM_LOGOS.get(objectKey);
        if (saved) {
          const contentType = saved.httpMetadata?.contentType || "image/png";
          return new Response(saved.body, { headers: imageHeaders(contentType) });
        }
      }

      // Public image requests must never consume the paid SportAPI quota.
      // Logos are served only from our durable R2 cache. A cache miss falls
      // back to the initials rendered by the page; controlled ingestion is
      // responsible for discovering and storing logos outside visitor traffic.
      if (!env.TEAM_LOGOS) {
        return new Response("Team logo cache is not configured.", {
          status: 503,
          headers: { "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" }
        });
      }
      return new Response("Team logo is not cached.", {
        status: 404,
        headers: { "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" }
      });
    }
    if (url.pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: jsonHeaders });
    }
    return new Response(page, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=60, s-maxage=300",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=(), microphone=(), geolocation=()"
      }
    });
  }
};
