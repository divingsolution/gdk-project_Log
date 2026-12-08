const crypto = require('node:crypto');
const { neon } = require('@neondatabase/serverless');
const EMPTY = { version: 1, projects: [], assemblies: {}, draft: null };
const COSTS = ['diving','lodging','food','transport','rental','other'];
function authenticated(req) {
 const secret=process.env.GDK_SESSION_SECRET;if(!secret||!process.env.GDK_ADMIN_PASSWORD)return false;
 const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gdk_admin='))?.slice(10)||'';
 const [expires,sig]=token.split('.');if(!/^\d+$/.test(expires||'')||Number(expires)<=Date.now()||!sig)return false;
 const expected=crypto.createHmac('sha256',secret).update(expires).digest('hex');
 const a=Buffer.from(sig),b=Buffer.from(expected);return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
function validProject(s) {
 return s&&s.version===2&&typeof s.projectId==='string'&&s.projectId.length<160&&s.meta&&typeof s.meta==='object'&&!Array.isArray(s.meta)&&Object.values(s.meta).every(x=>typeof x==='string')&&Array.isArray(s.rows)&&[25,35].includes(s.rows.length)&&s.rows.every(r=>Array.isArray(r)&&r.length<=100&&r.every(x=>typeof x==='string'))&&Array.isArray(s.waste||[]);
}
function validSnapshot(s) {
 if(!s||s.version!==1||!Array.isArray(s.projects)||s.projects.length>2000||!s.assemblies||typeof s.assemblies!=='object'||Array.isArray(s.assemblies)||s.draft&&!validProject(s.draft))return false;
 const ids=new Set();for(const p of s.projects){if(!p||typeof p.id!=='string'||ids.has(p.id)||!validProject(p.data)||p.id!==p.data.projectId)return false;ids.add(p.id);}
 return Object.entries(s.assemblies).every(([year,r])=>/^\d{4}$/.test(year)&&r&&typeof r==='object'&&!Array.isArray(r)&&Object.values(r).every(x=>typeof x==='string'));
}
function publicProject(p) {
 const s=p.data,allowed=[1,2,3,4,5,6,7,8,9,16,29,38,39,44,46];
 const data={version:2,projectId:s.projectId,meta:Object.fromEntries(['project','period','place','resort','startDate','endDate'].map(k=>[k,String(s.meta[k]||'')])),
 rows:s.rows.map(r=>Array.from({length:52},(_,i)=>allowed.includes(i)?String(r[i]||''):'')),waste:(s.waste||[]).map(w=>({type:String(w.type||''),kg:String(w.kg??'')})),results:String(s.results||''),
 days:s.days||[],roomNames:s.roomNames||[],teamNames:s.teamNames||[],categories:{},sharedTotals:{},publicOnly:true};
 if(s.globalReport){const g=s.globalReport;data.globalReport={};for(const key of ['chapters','otherChapter','action','otherAction','dives','volunteers','location','depth','litter','kg','nets','animals','hasNets'])if(g[key]!==undefined)data.globalReport[key]=g[key];}
 const n=x=>Number.isFinite(Number(x))?Math.max(0,Number(x)):0;
 data.publicSummary={costs:Object.fromEntries(COSTS.map(k=>[k,n(p.publicSummary?.costs?.[k])])),support:n(p.publicSummary?.support),external:n(p.publicSummary?.external)};
 return {id:p.id,savedAt:p.savedAt,data};
}
function publicSnapshot(s){return {version:1,projects:s.projects.map(publicProject),assemblies:s.assemblies,draft:null};}
let init;
async function schema(sql){
 if(!init)init=(async()=>{
  await sql.query('CREATE TABLE IF NOT EXISTS gdk_workspace (id integer PRIMARY KEY CHECK (id = 1), revision integer NOT NULL DEFAULT 0, data jsonb NOT NULL, operation_id text, updated_at timestamptz NOT NULL DEFAULT now())');
  await sql.query('CREATE TABLE IF NOT EXISTS gdk_history (revision integer PRIMARY KEY, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now())');
  await sql.query('INSERT INTO gdk_workspace (id,data) VALUES (1,$1::jsonb) ON CONFLICT (id) DO NOTHING',[JSON.stringify(EMPTY)]);
 })().catch(e=>{init=null;throw e;});return init;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');res.setHeader('X-Content-Type-Options','nosniff');
 const admin=authenticated(req),url=new URL(req.url,'https://'+req.headers.host);
 if(!['GET','POST'].includes(req.method))return res.status(405).json({message:'지원하지 않는 요청입니다.'});
 if(req.method==='POST'&&!admin)return res.status(401).json({message:'관리자 로그인이 필요합니다.'});
 if(req.method==='POST'&&req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({message:'허용되지 않은 요청입니다.'});
 const connection=process.env.DATABASE_URL||process.env.POSTGRES_URL;
 if(!connection)return res.status(503).json({message:'공용 저장소 연결을 준비 중입니다. 기존 자료는 이 기기에 보존됩니다.'});
 try{
  let body;
  if(req.method==='POST'){
   try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({message:'저장 자료 형식이 올바르지 않습니다.'});}
   if(Buffer.byteLength(JSON.stringify(body||{}))>3*1024*1024)return res.status(413).json({message:'저장 자료가 3MB를 넘었습니다. 관리자에게 문의하세요.'});
   if(!body||!Number.isSafeInteger(body.revision)||body.revision<0||typeof body.operationId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(body.operationId)||!validSnapshot(body.data))return res.status(400).json({message:'저장 자료 형식이 올바르지 않습니다.'});
  }
  const sql=neon(connection);await schema(sql);
  if(req.method==='GET'){
   if(url.searchParams.has('history')){
    if(!admin)return res.status(401).json({message:'관리자 로그인이 필요합니다.'});
    const revision=url.searchParams.get('history');
    if(revision==='list')return res.json({history:await sql.query('SELECT revision,saved_at FROM gdk_history ORDER BY revision DESC LIMIT 30')});
    if(!/^\d+$/.test(revision))return res.status(400).end();
    const rows=await sql.query('SELECT revision,data,saved_at FROM gdk_history WHERE revision=$1',[Number(revision)]);
    return rows.length?res.json(rows[0]):res.status(404).json({message:'보관 이력이 없습니다.'});
   }
   const [row]=await sql.query('SELECT revision,data,updated_at FROM gdk_workspace WHERE id=1');
   const full=admin&&url.searchParams.get('public')!=='1';
   return res.json({revision:row.revision,updatedAt:row.updated_at,authenticated:full,data:full?row.data:publicSnapshot(row.data)});
  }
  const [previous]=await sql.query('SELECT revision,operation_id FROM gdk_workspace WHERE id=1');
  if(previous.operation_id===body.operationId)return res.json({revision:previous.revision,saved:true});
  const rows=await sql.query(`WITH changed AS (
   UPDATE gdk_workspace SET data=$1::jsonb,revision=revision+1,operation_id=$3,updated_at=now()
   WHERE id=1 AND revision=$2 RETURNING revision,data,updated_at
  ), history AS (INSERT INTO gdk_history (revision,data) SELECT revision,data FROM changed RETURNING revision),
  trimmed AS (DELETE FROM gdk_history WHERE revision < (SELECT revision-29 FROM changed))
  SELECT revision,updated_at FROM changed`,[JSON.stringify(body.data),body.revision,body.operationId]);
  if(!rows.length)return res.status(409).json({message:'다른 기기에서 먼저 저장했습니다. 내 작업을 백업한 뒤 최신 자료를 불러오세요.'});
  return res.json({saved:true,revision:rows[0].revision,updatedAt:rows[0].updated_at});
 }catch(e){console.error('Shared storage failure:',e.code||e.name);return res.status(503).json({message:'공용 저장소에 연결하지 못했습니다. 이 기기의 미전송 자료를 백업하고 다시 시도해 주세요.'});}
};
