/* Shared workspace: optimistic revision checks, local recovery, explicit migration. */
const CLOUD_LEGACY='gdk-before-cloud-v1',CLOUD_PENDING='gdk-cloud-pending-v1';
let cloudReady=false,cloudFull=false,cloudRevision=0,cloudDirty=false,cloudSaving=false,cloudConflict=false,cloudReading=false,cloudSequence=0,cloudTimer,cloudAttempt=null,cloudMessage='공용 자료를 불러오는 중입니다.';
function cloudLocalGet(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
let cloudLegacy=cloudLocalGet(CLOUD_LEGACY);
if(!cloudLegacy){cloudLegacy={version:1,projects:copyData(library.projects),assemblies:copyData(assemblyRecords),draft:meaningful(state)?copyData(state):null};try{localStorage.setItem(CLOUD_LEGACY,JSON.stringify(cloudLegacy));}catch{}}
const cloudPreviousPending=cloudLocalGet(CLOUD_PENDING);
const aggregateBeforeCloud=aggregate;
aggregate=function(entries,year){
 const result=aggregateBeforeCloud(entries,year);
 for(const entry of entries.filter(p=>p.data.publicOnly&&p.data.meta.startDate?.slice(0,4)===String(year))){
  const summary=entry.data.publicSummary||{},month=result.months[Number(entry.data.meta.startDate.slice(5,7))-1];
  for(const key of Object.keys(categoryNames)){const amount=Number(summary.costs?.[key])||0;result.costs[key]+=amount;if(month&&['diving','lodging','food'].includes(key))month[key]+=amount;}
  result.support+=Number(summary.support)||0;result.external+=Number(summary.external)||0;if(month){month.support+=Number(summary.support)||0;month.external+=Number(summary.external)||0;}
 }return result;
};
function cloudSnapshot(){return {version:1,projects:library.projects.map(p=>{const a=aggregateBeforeCloud([p],p.data.meta.startDate?.slice(0,4));return {...copyData(p),publicSummary:{costs:a.costs,support:a.support,external:a.external}};}),assemblies:copyData(assemblyRecords),draft:copyData(state)};}
function cloudDownload(data,name){downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name+'-'+new Date().toISOString().slice(0,10)+'.json');}
function cloudBackup(){cloudDownload({format:'gdk-cloud-backup',version:1,exportedAt:new Date().toISOString(),data:cloudFull?cloudSnapshot():cloudLegacy},'GDK-전체자료');}
function cloudLegacyBackup(){cloudDownload({format:'gdk-cloud-backup',version:1,data:cloudLegacy},'GDK-전환전-기기자료');}
function cloudCanWrite(){if(!adminUnlocked||!cloudFull||!cloudReady||cloudConflict){cloudMessage=cloudConflict?'저장 충돌을 먼저 해결해 주세요. 내 작업 백업 후 최신 자료를 불러오세요.':'공용 자료를 불러온 뒤 관리자 로그인 상태에서 수정할 수 있습니다.';cloudPaintStatus();return false;}return true;}
function cloudPaintStatus(){
 let bar=document.getElementById('cloudStatusBar');if(!bar){bar=document.createElement('section');bar.id='cloudStatusBar';bar.className='cloud-status';document.getElementById('paper').before(bar);}
 bar.innerHTML='<strong role="status">'+esc(cloudMessage)+'</strong>'+(adminUnlocked?'<div><button onclick="cloudFlush()" '+(!cloudDirty||cloudSaving||cloudConflict?'disabled':'')+'>저장 재시도</button><button onclick="cloudReload()">최신 자료 불러오기</button><button onclick="cloudBackup()">내 작업 백업</button><details><summary>이전 자료 · 저장 이력</summary><p>이전 컴퓨터의 자료는 그 컴퓨터에서 이 사이트에 접속해 로그인한 뒤 이전하세요.</p><button onclick="cloudMigrate()">이 기기 기존 자료 이전</button><button onclick="cloudLegacyBackup()">전환 전 자료 백업</button><button onclick="chooseBackup()">백업 파일 가져오기</button><button onclick="cloudHistory()">최근 저장 이력</button>'+(cloudPreviousPending?'<button onclick="cloudRecoverPending()">이 기기 미전송 작업 복원</button>':'')+'<div id="cloudHistory"></div></details></div>':'');
 const status=document.getElementById('saveStatus');if(status)status.textContent=cloudMessage;
}
function cloudQueue(){
 if(!cloudCanWrite())return;cloudDirty=true;cloudSequence++;cloudMessage='변경 내용이 있습니다 · 공용 저장 중…';
 try{localStorage.setItem(CLOUD_PENDING,JSON.stringify({revision:cloudRevision,data:cloudSnapshot(),savedAt:new Date().toISOString()}));}catch{cloudMessage='공용 저장 대기 · 기기 백업 공간 부족';}
 clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudFlush,1200);cloudPaintStatus();
}
async function cloudRequest(url,options={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);try{const response=await fetch(url,{...options,cache:'no-store',signal:controller.signal}),data=await response.json();if(!response.ok){const error=Error(data.message||'공용 저장소 요청에 실패했습니다.');error.status=response.status;throw error;}return data;}finally{clearTimeout(timer);}}
async function cloudFlush(){
 if(!cloudDirty)return true;if(cloudSaving||!cloudCanWrite())return false;clearTimeout(cloudTimer);cloudSaving=true;cloudPaintStatus();
 try{
  while(cloudDirty){
   if(!cloudAttempt)cloudAttempt={sequence:cloudSequence,body:{revision:cloudRevision,operationId:crypto.randomUUID(),data:cloudSnapshot()}};
   const attempt=cloudAttempt,result=await cloudRequest('/api/shared-data',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(attempt.body)});
   cloudRevision=result.revision;cloudAttempt=null;cloudDirty=cloudSequence!==attempt.sequence;
   if(!cloudDirty){try{localStorage.removeItem(CLOUD_PENDING);}catch{}cloudMessage='공용 저장 완료 · '+new Date().toLocaleTimeString('ko-KR');}
  }return true;
 }catch(e){cloudConflict=e.status===409;cloudMessage=e.name==='AbortError'?'저장 응답이 늦습니다. 이 기기에 작업을 보관했습니다. 저장 재시도를 눌러 주세요.':e.message;if(e.status===401){adminUnlocked=false;cloudFull=false;cloudReady=false;}return false;}
 finally{cloudSaving=false;cloudPaintStatus();if(cloudConflict)render();}
}
function cloudApply(result){
 const data=result.data;cloudRevision=result.revision;cloudFull=!!result.authenticated;adminUnlocked=cloudFull;cloudReady=true;cloudConflict=false;cloudAttempt=null;
 library={version:1,projects:(data.projects||[]).map(p=>({...p,data:normalizeTeamSlots(upgrade(p.data))}))};libraryReady=true;
 assemblyRecords=data.assemblies||{};state=cloudFull&&data.draft?normalizeTeamSlots(upgrade(data.draft)):fresh();metadata();
 cloudMessage=cloudFull?'공용 자료 연결됨 · 수정하면 자동 저장됩니다.':'공용 보고서 조회 중';
}
async function cloudRead(){
 if(cloudReading||cloudSaving||cloudDirty)return;cloudReading=true;const sequence=cloudSequence;
 try{const result=await cloudRequest('/api/shared-data');if(sequence!==cloudSequence||cloudDirty)return;cloudApply(result);render();}
 catch(e){cloudMessage=e.message;cloudPaintStatus();}finally{cloudReading=false;}
}
async function cloudReload(){
 if(cloudSaving){cloudMessage='저장 처리 중입니다. 완료 후 다시 눌러 주세요.';cloudPaintStatus();return;}
 if(cloudDirty||cloudConflict){if(!confirm('내 작업 백업 파일을 내려받은 뒤 공용 최신 자료를 불러옵니다. 현재 화면은 최신 자료로 바뀝니다. 계속할까요?'))return;cloudBackup();}
 cloudDirty=false;cloudConflict=false;cloudAttempt=null;cloudReady=false;clearTimeout(cloudTimer);await cloudRead();
}
function cloudCloneProject(p){const clone=copyData(p),id='p-'+crypto.randomUUID();clone.id=id;clone.data.projectId=id;clone.data.meta.project=(clone.data.meta.project||'프로젝트')+' (이전 자료)';return clone;}
async function cloudMerge(incoming){
 if(!cloudCanWrite())return;
 const source=validateImport({format:'gdk-project-backup',version:1,projects:incoming.projects||[],draft:incoming.draft||null});
 const assemblies=incoming.assemblies||{};for(const [year,r]of Object.entries(assemblies)){if(!/^\d{4}$/.test(year)||!r||typeof r!=='object'||Array.isArray(r)||Object.values(r).some(v=>typeof v!=='string'))throw Error('총회 기록 형식을 확인하세요.');}
 cloudBackup();let count=0,duplicates=0;const next=copyData(library);
 for(const p of source.projects){const old=next.projects.find(x=>x.id===p.id);if(!old){next.projects.push(p);count++;}else if(JSON.stringify(old.data)!==JSON.stringify(p.data)){next.projects.push(cloudCloneProject(p));count++;duplicates++;}}
 let assemblyConflicts=0;for(const [year,r]of Object.entries(assemblies)){if(!assemblyRecords[year])assemblyRecords[year]=r;else if(JSON.stringify(assemblyRecords[year])!==JSON.stringify(r))assemblyConflicts++;}
 library=next;
 if(source.draft&&meaningful(source.draft)){
  if(!meaningful(state))state=source.draft;
  else if(JSON.stringify(state)!==JSON.stringify(source.draft)){
   cloudDownload({format:'gdk-cloud-backup',version:1,data:{version:1,projects:[],assemblies:{},draft:source.draft}},'GDK-이전-작성중자료');
   if(confirm('현재 공용 작성 중 자료가 있습니다. 이전 기기의 작성 중 자료를 편집 화면으로 가져올까요? 현재 공용 작업은 방금 내려받은 전체 백업에 보존됩니다.'))state=source.draft;
  }
 }
 metadata();cloudQueue();render();const saved=await cloudFlush();if(saved){cloudMessage='이전 완료 · 프로젝트 '+count+'건 추가'+(duplicates?' · 같은 번호의 다른 내용은 별도 프로젝트로 보관':'')+(assemblyConflicts?' · 총회 '+assemblyConflicts+'건은 기존 공용 기록 유지 (원본 백업에서 확인)':'');cloudPaintStatus();}
}
async function cloudMigrate(){if(!cloudCanWrite())return;const n=cloudLegacy.projects.length,a=Object.keys(cloudLegacy.assemblies).length;if(!n&&!a&&!cloudLegacy.draft){alert('이 브라우저에 이전할 기존 자료가 없습니다. 자료를 작성했던 브라우저에서 접속하거나 백업 파일을 가져와 주세요.');return;}if(!confirm('이 기기의 기존 프로젝트 '+n+'건과 총회 '+a+'건을 공용 저장소로 옮깁니다. 같은 번호의 다른 내용은 별도 보관하고, 같은 연도의 공용 총회 기록은 유지합니다. 계속할까요?'))return;cloudLegacyBackup();try{await cloudMerge(cloudLegacy);}catch(e){alert(e.message);}}
async function cloudRecoverPending(){if(!cloudPreviousPending||!cloudCanWrite())return;if(!confirm('이 기기에 남아 있는 미전송 작업을 가져옵니다. 기존 공용 내용은 백업하고 다른 내용은 별도로 보관합니다. 계속할까요?'))return;try{await cloudMerge(cloudPreviousPending.data);}catch(e){alert(e.message);}}
chooseBackup=function(){if(!cloudCanWrite())return;const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{const file=input.files?.[0];if(!file)return;if(file.size>3*1024*1024)throw Error('3MB 이하의 백업 파일을 선택하세요.');const payload=JSON.parse(await file.text()),data=payload.format==='gdk-cloud-backup'?payload.data:payload.format==='gdk-project-backup'?{projects:payload.projects,draft:payload.draft,assemblies:{}}:null;if(!data)throw Error('지원하는 GDK 백업 파일이 아닙니다.');if(!confirm('백업 자료를 공용 저장소로 가져옵니다. 충돌하는 프로젝트는 별도 보관합니다. 계속할까요?'))return;await cloudMerge(data);}catch(e){alert(e.message);}};input.click();};
async function cloudHistory(){if(!cloudCanWrite())return;try{const result=await cloudRequest('/api/shared-data?history=list');document.getElementById('cloudHistory').innerHTML='<p>최근 30회 저장본 · 내려받은 뒤 백업 파일 가져오기로 복원할 수 있습니다.</p>'+result.history.map(r=>'<button onclick="cloudHistoryDownload('+Number(r.revision)+')">'+esc(new Date(r.saved_at).toLocaleString('ko-KR'))+' · 버전 '+Number(r.revision)+' 백업</button>').join('');}catch(e){cloudMessage=e.message;cloudPaintStatus();}}
async function cloudHistoryDownload(revision){try{const result=await cloudRequest('/api/shared-data?history='+Number(revision));cloudDownload({format:'gdk-cloud-backup',version:1,data:result.data},'GDK-저장이력-'+revision);}catch(e){alert(e.message);}}
const persistBeforeCloud=persist;persist=function(){persistBeforeCloud();if(cloudReady&&cloudFull&&adminUnlocked)cloudQueue();};
const writeLibraryBeforeCloud=writeLibrary;writeLibrary=function(next){if(!cloudCanWrite())return false;const ok=writeLibraryBeforeCloud(next);if(ok)cloudQueue();return ok;};
const archiveBeforeCloud=archiveProject;archiveProject=function(...args){if(!cloudCanWrite())return false;const ok=archiveBeforeCloud(...args);if(ok){cloudMessage='프로젝트 보관 중 · 공용 저장 완료를 확인해 주세요.';cloudPaintStatus();cloudFlush();}return ok;};
const assemblySaveBeforeCloud=assemblySave;assemblySave=function(){if(!cloudCanWrite())return false;const ok=assemblySaveBeforeCloud();if(ok){cloudQueue();const el=document.getElementById('assemblyStatus');if(el)el.textContent='공용 저장 중 · 상단 저장 상태를 확인하세요.';}return ok;};
const assemblyRestoreBeforeCloud=assemblyRestore;assemblyRestore=async function(file){if(!cloudCanWrite())return;await assemblyRestoreBeforeCloud(file);cloudQueue();};
backupAll=cloudBackup;
const adminLoginBeforeCloud=adminLogin;adminLogin=async function(form){await adminLoginBeforeCloud(form);if(adminUnlocked){if(cloudDirty){cloudReady=true;cloudFull=true;await cloudFlush();}else{cloudReady=false;cloudFull=false;await cloudRead();}}};
const adminLogoutBeforeCloud=adminLogout;adminLogout=async function(){if(cloudDirty&&!(await cloudFlush())){cloudMessage='미전송 작업이 있어 로그아웃을 중단했습니다. 저장 재시도 또는 내 작업 백업 후 최신 자료 불러오기를 진행하세요.';cloudPaintStatus();return;}await adminLogoutBeforeCloud();cloudReady=false;cloudFull=false;state=fresh();library={version:1,projects:[]};await cloudRead();};
const renderBeforeCloud=render;render=function(){
 renderBeforeCloud();
 if(adminUnlocked&&adminViews.has(view)&&(!cloudReady||!cloudFull||cloudConflict)){
  document.getElementById('paper').innerHTML='<article class="report-panel"><h1>공용 자료 연결</h1><p>'+esc(cloudMessage)+'</p><p>상단의 최신 자료 불러오기와 백업 버튼을 이용하세요.</p></article>';
  document.getElementById('settings').hidden=true;document.querySelectorAll('.toolbar .actions button').forEach(b=>b.hidden=true);
 }
 cloudPaintStatus();
 if(cloudReady&&adminUnlocked!==cloudFull&&!cloudDirty){cloudReady=false;setTimeout(cloudRead,0);}
};
document.addEventListener('input',()=>{if(cloudReady&&cloudFull&&adminUnlocked)setTimeout(cloudPaintStatus,0);});
window.addEventListener('beforeunload',e=>{if(cloudDirty||cloudSaving){e.preventDefault();e.returnValue='';}});
window.addEventListener('online',()=>{if(cloudDirty&&!cloudConflict)cloudFlush();else if(!cloudDirty)cloudRead();});
setInterval(()=>{if(!cloudDirty&&!cloudSaving&&!cloudReading&&!adminViews.has(view))cloudRead();},30000);
cloudRead();render();
