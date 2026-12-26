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
:root{color-scheme:dark;--bg:#090e18;--panel:#111b2b;--panel2:#172438;--line:#26364c;--text:#f5f7fb;--muted:#93a2b8;--lime:#c8f36c;--red:#ff777e;--gold:#f0c66c}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 50% -20%,#1c3150 0,transparent 48%),var(--bg);color:var(--text);font:15px/1.65 'Cairo',system-ui,sans-serif;min-height:100vh}
.top{height:72px;position:sticky;top:0;z-index:10;background:#090e18ed;backdrop-filter:blur(18px);border-bottom:1px solid #ffffff12}
.top-inner{max-width:1080px;height:100%;margin:auto;padding:0 22px;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:12px;font-weight:900;font-size:20px;letter-spacing:.3px}.mark{width:45px;height:45px;border-radius:15px;background:linear-gradient(145deg,#d9ff83,#a9df45);color:#101827;display:grid;place-items:center;box-shadow:0 6px 25px #c8f36c35;border:1px solid #e6ffae55}.mark svg{width:31px;height:31px}.brand b{color:var(--lime)}.brand-name{display:flex;align-items:baseline;gap:5px;white-space:nowrap}.brand-name small{font-size:9px;letter-spacing:2px;color:#91a2b9;font-weight:800;margin-inline-start:3px}#connection{display:none!important}
.connection{display:flex;align-items:center;gap:8px;color:#b9c6d8;font-size:12px;background:#121d2d;border:1px solid var(--line);border-radius:30px;padding:7px 12px}.dot{width:8px;height:8px;border-radius:50%;background:var(--lime);box-shadow:0 0 0 4px #c8f36c18}
main{max-width:1080px;margin:auto;padding:34px 22px 64px}
.hero{position:relative;overflow:hidden;border:1px solid #ffffff14;border-radius:25px;padding:29px 30px;margin-bottom:30px;background:linear-gradient(115deg,#192941,#101a2a 65%,#142033);box-shadow:0 20px 55px #0003}
.hero:after{content:'⚽';position:absolute;left:30px;top:15px;font-size:110px;opacity:.045;transform:rotate(-18deg)}
.kicker{color:var(--lime);font-size:12px;font-weight:800;display:flex;align-items:center;gap:8px}
h1{font-size:clamp(27px,5vw,43px);line-height:1.35;margin:10px 0 5px;font-weight:900;letter-spacing:-1px}.hero p{margin:0;color:#aab8cb;font-size:14px;max-width:610px}
.hero-foot{display:flex;align-items:center;gap:9px;margin-top:21px;color:#d8e1ed;font-size:12px}.hero-foot strong{color:var(--lime)}
.heading{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:28px 0 17px}.heading h2{margin:0;font-size:21px;font-weight:900}.heading p{margin:3px 0 0;color:var(--muted);font-size:12px}.date{border:1px solid var(--line);background:#111b2b;padding:7px 12px;border-radius:11px;color:#cbd5e3;font-size:11px;white-space:nowrap}
.day{margin-top:27px}.status-group{margin:16px 0 22px}.status-group>.day-head{font-size:14px;margin-bottom:10px}.status-group.live>.day-head{color:var(--red)}.status-group.upcoming>.day-head{color:var(--lime)}.status-group.finished>.day-head{color:#aebbd0}.day-head{display:flex;align-items:center;gap:10px;margin:0 0 13px;font-size:15px;font-weight:900}.day-head:after{content:'';height:1px;background:var(--line);flex:1}.count{font-size:11px;color:var(--muted);font-weight:600}
.grid{display:flex;gap:13px;overflow-x:auto;overflow-y:hidden;padding:2px 2px 13px;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:#53647b #111b2b;-webkit-overflow-scrolling:touch;direction:rtl}.grid::-webkit-scrollbar{height:6px}.grid::-webkit-scrollbar-track{background:#111b2b;border-radius:8px}.grid::-webkit-scrollbar-thumb{background:#53647b;border-radius:8px}.grid>.match{flex:0 0 320px;scroll-snap-align:start}.grid.single{justify-content:center}.grid>.empty{flex:0 0 100%;width:100%;scroll-snap-align:none}
.match{min-width:0;border:1px solid #29394f;border-radius:18px;padding:16px 17px;background:linear-gradient(145deg,#152237,#101a29);box-shadow:0 9px 25px #0002;transition:.2s}
.match:hover{border-color:#70884b;transform:translateY(-2px)}
.meta{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#bac6d7;font-size:11px}.league{font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.state{white-space:nowrap;border:1px solid #ffffff12;background:#ffffff08;padding:3px 9px;border-radius:20px;color:#aebbd0;font-size:10px}
.teams{display:grid;grid-template-columns:minmax(0,1fr) 58px minmax(0,1fr);align-items:center;gap:7px;padding:17px 0 16px}
.team{display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;min-width:0}.crest{width:53px;height:53px;border-radius:16px;background:linear-gradient(145deg,#263b59,#1b2b42);border:1px solid #ffffff14;display:grid;place-items:center;position:relative;overflow:hidden;color:#e8eff8;font-size:13px;font-weight:900}.crest img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:6px;background:#fff;border-radius:15px}.team-name{font-size:12px;line-height:1.45;font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:34px}
.center{text-align:center;color:var(--muted);font-size:10px;line-height:1.5}.center strong{display:block;color:#f4f7fb;font-size:16px;font-weight:900;direction:ltr}.center small{font-size:9px}
.pick{border-top:1px solid #ffffff12;padding-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px}.pick-info{min-width:0}.pick-caption{font-size:9px;color:#9aa9bd;font-weight:800}.pick-name{font-size:15px;color:var(--lime);font-weight:900;line-height:1.5}.pick-market{font-size:10px;color:#9eacc0}.confidence{text-align:left;flex:none}.confidence b{display:block;color:var(--lime);font-size:19px;line-height:1.3;direction:ltr}.confidence span{font-size:9px;color:#aab7c9}
.result{display:inline-flex;margin-top:7px;padding:3px 8px;border-radius:7px;font-size:10px;font-weight:800;background:#ffffff0b;color:#b7c4d5}.won{color:var(--lime);background:#c8f36c16}.lost{color:var(--red);background:#ff777e16}.void{color:var(--gold);background:#f0c66c16}
.no-pick{border-top:1px solid #ffffff12;padding-top:12px;color:#b5c1d1;font-size:11px;display:flex;align-items:center;gap:8px}.no-pick i{width:7px;height:7px;border-radius:50%;background:var(--gold)}
.empty{grid-column:1/-1;text-align:center;padding:27px 14px;border:1px dashed #34445a;border-radius:15px;color:#9aa9bd;background:#111b2b;font-size:12px}
.notice{margin-top:25px;border:1px solid #ffffff12;border-radius:13px;padding:12px 15px;background:#ffffff06;color:#8f9eb2;font-size:10px;line-height:1.9}

/* Centered editorial layout */
.top-inner{position:relative;justify-content:center}
.connection{position:absolute;left:22px}
.hero{text-align:center}
.kicker{justify-content:center}
.hero p{margin-inline:auto}
.hero-foot{justify-content:center;flex-wrap:wrap}
.heading{flex-direction:column;align-items:center;text-align:center}
.date{align-self:center}
.day-head{justify-content:center;text-align:center}
.day-head:before{content:'';height:1px;background:var(--line);flex:1}
.day-head:after{flex:1}
.status-group>.day-head{justify-content:center}
.meta{justify-content:center;flex-wrap:wrap;text-align:center}
.pick{justify-content:center;text-align:center}
.pick-info{text-align:center}
.confidence{text-align:center}
.no-pick{justify-content:center;text-align:center}

footer{border-top:1px solid #ffffff12;padding:18px 22px;text-align:center;color:#718096;font-size:10px}
.day-tabs{display:flex;justify-content:center;gap:10px;margin:0 auto 20px;padding:6px;background:#111b2b;border:1px solid var(--line);border-radius:15px;max-width:360px}.day-tab{flex:1;border:0;border-radius:10px;padding:11px 16px;background:transparent;color:#aebbd0;font:800 14px 'Cairo',sans-serif;cursor:pointer;transition:.2s}.day-tab.active{background:var(--lime);color:#101827;box-shadow:0 4px 16px #c8f36c22}.day-panel{min-height:160px}.day-panel[hidden]{display:none}
@media(max-width:700px){main{padding:20px 13px 45px}.top-inner{padding:0 14px}.connection{left:14px}.hero{padding:22px 19px;border-radius:20px}.hero:after{font-size:80px;left:13px}.grid{gap:10px}.grid>.match{flex-basis:min(84vw,330px)}.heading{align-items:flex-start;flex-direction:column}.date{align-self:flex-start}.match{padding:14px 15px}.crest{width:49px;height:49px}.teams{padding:14px 0 13px}.team-name{font-size:11px}.pick-name{font-size:14px}}

/* Enforce true centered alignment on desktop and mobile */
body,main,.hero,.hero h1,.hero p,.hero-foot,.heading,.heading>div,.day,.status-group,.day-head,.match,.meta,.teams,.team,.team-name,.center,.pick,.pick-info,.pick-caption,.pick-name,.pick-market,.confidence,.no-pick,.notice,footer{text-align:center}
.heading{align-items:center!important;justify-content:center}
.heading>div{width:100%}
.date{align-self:center!important}
.day-head{justify-content:center!important}
.hero p{margin-left:auto!important;margin-right:auto!important}
.hero-foot{justify-content:center!important}
.meta{justify-content:center!important}
.pick{justify-content:center!important}
.pick-info{flex:1}
.confidence{min-width:90px}
.no-pick{justify-content:center!important}

</style>
</head>
<body>
<header class="top"><div class="top-inner"><div class="brand"><span class="mark" aria-label="AI Bet Platform logo"><svg viewBox="0 0 64 64" role="img" aria-hidden="true"><path d="M32 4 55 17v30L32 60 9 47V17L32 4Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="m32 13 12 7v14l-12 7-12-7V20l12-7Z" fill="#101827" stroke="currentColor" stroke-width="2"/><path d="m26 32 6-12 6 12M28.5 27h7M18 44l7-4M46 44l-7-4M14 22l6 1M50 22l-6 1" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14" cy="22" r="2.4" fill="currentColor"/><circle cx="50" cy="22" r="2.4" fill="currentColor"/><circle cx="18" cy="44" r="2.4" fill="currentColor"/><circle cx="46" cy="44" r="2.4" fill="currentColor"/></svg></span><span class="brand-name"><b>AI</b> BET <small>PLATFORM</small></span></div><div class="connection" id="connection"><i class="dot"></i><span>جاري الاتصال</span></div></div></header>
<main>
<section class="hero"><div class="kicker">✦ منصة تحليل كرة القدم</div><h1>اقرأ المباراة قبل صافرة البداية</h1><p>تحليلات إحصائية وتوقع واحد مختار لكل مباراة، مع توضيح مستوى الثقة ونتيجة التوقع بعد نهاية اللقاء.</p><div class="hero-foot"><strong>مباراة واحدة</strong><span>•</span><strong>توقع واحد</strong><span>•</span><span>بتوقيت الجزائر</span></div></section>
<section><div class="heading"><div><h2>مباريات اليوم وغداً</h2><p>تابع المواجهات والتوقعات في مكان واحد</p></div><div class="date" id="dates">جارٍ تحميل التاريخ</div></div><div id="matches"><div class="empty">جارٍ تحميل المباريات…</div></div><div class="notice">التوقعات المعروضة تجريبية وتعتمد على تحليل إحصائي للبيانات المتاحة. نسبة الثقة تقدير احتمالي وليست ضماناً للنتيجة أو توصية بالمراهنة.</div></section>
</main><footer>© AI BET PLATFORM — جميع الحقوق محفوظة · توقيت الجزائر</footer>
<script>
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate=new Intl.DateTimeFormat('ar-DZ',{day:'numeric',month:'long',timeZone:'Africa/Algiers'});
const fmtTime=v=>new Intl.DateTimeFormat('ar-DZ',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Africa/Algiers'}).format(new Date(v));
const key=v=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Africa/Algiers'}).format(new Date(v));
const now=new Date(),tomorrow=new Date(now.getTime()+86400000),todayKey=key(now),tomorrowKey=key(tomorrow);
document.getElementById('dates').textContent=fmtDate.format(now)+' — '+fmtDate.format(tomorrow);
const statuses={scheduled:'لم تبدأ',timed:'لم تبدأ',live:'مباشرة',in_progress:'مباشرة',finished:'انتهت',postponed:'مؤجلة',cancelled:'أُلغيت'};
const markets={OVER_UNDER:'الأهداف',BTTS:'تسجيل الفريقين',DOUBLE_CHANCE:'فرصة مزدوجة','1X2':'الفائز بالمباراة',CLEAN_SHEET:'شباك نظيفة'};
function selectionLabel(v){
 const map={HOME_WIN:'فوز صاحب الأرض',DRAW:'تعادل',AWAY_WIN:'فوز الضيف',HOME_OR_DRAW:'صاحب الأرض أو تعادل',DRAW_OR_AWAY:'الضيف أو تعادل',EITHER_TEAM_WIN:'فوز أحد الفريقين',YES:'نعم',NO:'لا',HOME_TEAM:'صاحب الأرض',AWAY_TEAM:'الفريق الضيف'};
 if(map[v])return map[v];
 const m=String(v||'').match(/^(OVER|UNDER)_(\d+)_(\d+)$/);
 if(m)return (m[1]==='OVER'?'أكثر من ':'أقل من ')+m[2]+'.'+m[3]+' هدف';
 return v||'قيد التحليل';
}
const initials=n=>{const a=String(n||'').trim().split(/\s+/).filter(Boolean);return a.length>1?(a[0][0]+a[a.length-1][0]).toUpperCase():(a[0]||'FC').slice(0,2).toUpperCase()};
function crest(url,name){return '<div class="crest">'+esc(initials(name))+(url?'<img src="'+esc(url)+'" alt="" loading="lazy" onerror="this.remove()">':'')+'</div>'}
function renderMatch(m){
 const p=Array.isArray(m.predictions)?m.predictions[0]:m.predictions;
 const home=m.home_team?.name||'الفريق المضيف',away=m.away_team?.name||'الفريق الضيف';
 const done=m.home_score!==null&&m.away_score!==null;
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
  {key:'postponed',label:'⏸ المباريات المؤجلة',test:m=>['postponed'].includes(String(m.status||'').toLowerCase())},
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
 return groups.map(g=>{
  const list=buckets[g.key];
  const gridClass=list.length===1?"grid single":"grid";
  return '<section class="status-group '+g.key+'"><h4 class="day-head">'+g.label+' <span class="count">'+list.length+' مباراة</span></h4><div class="'+gridClass+'">'+(list.length?list.map(renderMatch).join(''):'<div class="empty">لا توجد مباريات في هذا القسم حالياً</div>')+'</div></section>';
 }).join('');
}
function day(label,items,id){return '<section class="day-panel" id="'+id+'"><h3 class="day-head">'+label+' <span class="count">'+items.length+' مباراة إجمالاً</span></h3>'+matchGroup(items)+'</section>'}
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
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({
      error: "Supabase connection is not configured on the Worker yet."
    }), { status: 503, headers: jsonHeaders });
  }

  const { start, end } = algeriaDayRange();
  const endpoint = new URL("/rest/v1/matches", env.SUPABASE_URL);
  endpoint.searchParams.set(
    "select",
    "id,kickoff_at,status,home_score,away_score,competition:competitions(name,country),home_team:teams!matches_home_team_id_fkey(name,crest_url),away_team:teams!matches_away_team_id_fkey(name,crest_url),predictions:experimental_predictions(market,selection,probability,confidence,issued_at,model_version,outcome)"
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

  const received = await upstream.json() as Array<{ kickoff_at?: string }>;
  const today = algeriaDateKey();
  const tomorrow = addCalendarDays(today, 1);
  // Defensively enforce the Algeria calendar window even if an upstream/cache layer returns stale rows.
  const matches = Array.isArray(received) ? received.filter((match) => {
    if (!match.kickoff_at) return false;
    const day = algeriaDateKey(new Date(match.kickoff_at));
    return day === today || day === tomorrow;
  }) : [];
  return new Response(JSON.stringify({
    date: today,
    tomorrow,
    timezone: "Africa/Algiers",
    matches
  }), { headers: noStoreJsonHeaders });
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // One bounded sync every 30 minutes: one football-data request and three
    // SportAPI fixture-list requests, staying within the configured monthly API budget.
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
