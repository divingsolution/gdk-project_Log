/* Global form mapping checked against Diving Project Report, 2026-12-08. */
const GLOBAL_FORM_URL='https://www.bit.ly/divingreport';
const GLOBAL_CHAPTERS=['Ghost Diving Global','Ghost Diving Netherlands','Ghost Diving Adriatic','Ghost Diving Austria','Ghost Diving East Med','Ghost Diving Egypt','Ghost Diving Germany','Ghost Diving Greece','Ghost Diving Hong Kong','Ghost Diving Korea','Ghost Diving Lake Iseo','Ghost Diving Mexico','Ghost Diving New Zealand','Ghost Diving Poland','Ghost Diving Portugal','Ghost Diving Spain','Ghost Diving United Kingdom','Ghost Diving USA','Ghost Diving Southeast Asia','Malta','Healthy Seas'];
const GLOBAL_FIELDS=[
 ['chapters','참여 지부','Chapter(s)'],['action','활동 유형','Type of action'],
 ['from','시작일','From date'],['to','종료일','To date'],['dives','다이빙 횟수','Number of dives'],
 ['volunteers','참여 봉사자 수','Number of volunteers'],['location','장소 설명','Short description of the location'],
 ['depth','최대 수심 (m)','Max depth'],['litter','수거물 종류','What type of nets or marine litter did you recover?'],
 ['kg','수거 무게 (kg)','How many Kg of nets or other marine litter did you recover?'],
 ['nets','수거한 그물 면적 (㎡)','How many square meter of nets did you recover?'],
 ['animals','해양생물 관찰·구조·폐사 내용','Tell us about the marine animals you encountered. Did you save them or find them already deceased?']
];
function globalSource(s=state){
 const g=s.globalReport||{}, waste=(s.waste||[]).filter(w=>String(w.type||'').trim()), valid=waste.filter(w=>String(w.kg).trim()!==''&&Number.isFinite(Number(w.kg))&&Number(w.kg)>=0);
 const fallback=(key,value)=>g[key]===undefined?String(value??''):String(g[key]);
 return {chapters:Array.isArray(g.chapters)?g.chapters:['Ghost Diving Korea'],otherChapter:g.otherChapter||'',action:g.action||'Underwater Cleanup',otherAction:g.otherAction||'',
 from:s.meta.startDate||'',to:s.meta.endDate||'',dives:fallback('dives',''),volunteers:fallback('volunteers',s.rows.filter(r=>String(r[1]||'').trim()).length||''),
 location:fallback('location',s.meta.place||''),depth:fallback('depth',''),litter:fallback('litter',waste.map(w=>w.type).join(', ')),
 kg:fallback('kg',valid.length===waste.length&&valid.length?Number(valid.reduce((n,w)=>n+Number(w.kg),0).toFixed(3)):''),nets:fallback('nets',''),animals:fallback('animals',''),
 hasNets:g.hasNets===undefined?/그물|어망|net/i.test(waste.map(w=>w.type).join(' ')):!!g.hasNets};
}
function globalErrors(s){
 const e=[];if(!s.chapters.length&&!s.otherChapter.trim())e.push('참여 지부를 선택하세요.');
 if(s.action==='Other'&&!s.otherAction.trim())e.push('기타 활동 유형을 입력하세요.');
 if(!validDate(s.from)||!validDate(s.to)||s.to<s.from)e.push('프로젝트 시작일·종료일을 확인하세요.');
 for(const [k,label,min,integer] of [['dives','다이빙 횟수',0,true],['volunteers','참여 봉사자 수',1,true],['depth','최대 수심',0,false],['kg','수거 무게',0,false]])
  if(s[k].trim()===''||!Number.isFinite(Number(s[k]))||Number(s[k])<min||(integer&&!Number.isInteger(Number(s[k]))))e.push(label+'을 확인하세요.');
 if(!s.location.trim())e.push('장소 설명을 입력하세요.');if(!s.litter.trim())e.push('수거물 종류를 입력하세요. 수거하지 않았다면 “수거 없음”으로 적어 주세요.');
 if((s.hasNets||/그물|어망|net/i.test(s.litter)||s.nets.trim()!=='')&&(s.nets.trim()===''||!Number.isFinite(Number(s.nets))||Number(s.nets)<0))e.push('수거한 그물 면적을 ㎡로 입력하세요.');
 return e;
}
function globalInput(k,label,value,help='',type='text'){
 return `<label class="global-field"><strong>${esc(label)}</strong>${type==='textarea'?`<textarea rows="4" maxlength="2000" data-global="${k}" aria-label="${esc(label)}">${esc(value)}</textarea>`:`<input type="${type}" ${type==='number'?'min="0" step="any"':''} data-global="${k}" aria-label="${esc(label)}" value="${esc(value)}">`}${help?`<small>${esc(help)}</small>`:''}</label>`;
}
function globalReportHTML(){
 const g=globalSource(),saved=state.globalReport?.english,stale=!!saved&&state.globalReport.source!==JSON.stringify(g);
 return `<article class="report-panel global-editor"><div class="brand">GHOST DIVING KOREA / GLOBAL REPORT</div><h1>프로젝트 보고서 작성</h1><p>한글로 작성한 뒤 <b>변환</b>을 누르면 글로벌 양식 순서에 맞는 영문 답변이 나옵니다. 기존 프로젝트 정보와 참여 인원·수거 기록을 가져옵니다.</p>
 <section><h2>1. 참여 지부와 활동 기간</h2><p>참여 지부: ${esc([...g.chapters,g.otherChapter].filter(Boolean).join(', '))}</p><details><summary>참여 지부 선택 · 여러 지부 공동 활동 시</summary><div class="global-chapters">${GLOBAL_CHAPTERS.map(c=>`<label><input type="checkbox" data-global-chapter="${esc(c)}" ${g.chapters.includes(c)?'checked':''}> ${esc(c)}</label>`).join('')}</div>${globalInput('otherChapter','기타 참여 지부',g.otherChapter)}</details>
 <div class="global-grid"><label class="global-field"><strong>활동 유형 *</strong><select data-global="action" aria-label="활동 유형"><option value="Underwater Cleanup" ${g.action==='Underwater Cleanup'?'selected':''}>수중 정화</option><option value="Survey" ${g.action==='Survey'?'selected':''}>수중 조사</option><option value="Other" ${g.action==='Other'?'selected':''}>기타</option></select></label>${globalInput('otherAction','기타 활동 설명',g.otherAction,'활동 유형이 기타인 경우 작성')}</div>
 <p>활동 기간: ${esc(g.from||'시작일 미입력')} ~ ${esc(g.to||'종료일 미입력')} <small>상단 프로젝트 기본정보에서 수정</small></p></section>
 <section><h2>2. 다이빙과 참여 인원</h2><div class="global-grid">${globalInput('dives','다이빙 횟수 *',g.dives,'글로벌 보고용 횟수를 직접 확인해 입력하세요. 개인별 참석 횟수에서 자동 합산하지 않습니다.','number')}${globalInput('volunteers','참여 봉사자 수 *',g.volunteers,'멤버·객원 포함 실제 봉사자 수. 필요하면 수정하세요.','number')}${globalInput('depth','최대 수심 (m) *',g.depth,'','number')}</div></section>
 <section><h2>3. 활동 장소</h2>${globalInput('location','장소 설명 *',g.location,'지명, 난파선·암초 이름, 해양보호구역 여부와 현장 특징을 한글로 작성하세요.','textarea')}</section>
 <section><h2>4. 수거 결과</h2>${globalInput('litter','수거물 종류 *',g.litter,'그물 종류, 로프, 통발, 낚싯줄 등 실제 수거한 내용을 적어 주세요.','textarea')}<div class="global-grid">${globalInput('kg','수거 무게 (kg) *',g.kg,'수거 기록 합계를 가져옵니다. 측정된 값으로 확인하세요.','number')}${globalInput('nets','수거한 그물 면적 (㎡)',g.nets,'그물을 수거했다면 필수입니다. 무게로 면적을 추정하지 않습니다.','number')}</div><label><input type="checkbox" data-global="hasNets" ${g.hasNets?'checked':''}> 그물 수거 있음</label></section>
 <section><h2>5. 해양생물</h2>${globalInput('animals','해양생물 관찰·구조·폐사 내용',g.animals,'발견한 생물, 구조한 생물, 이미 폐사한 생물과 수량을 구분해 적어 주세요. 관찰하지 않았다면 그 사실을 적어 주세요.','textarea')}</section>
 <div class="global-actions"><button onclick="convertGlobalReport()" id="globalConvert">변환</button><button onclick="archiveProject()">프로젝트 보관</button><a href="${GLOBAL_FORM_URL}" target="_blank" rel="noopener noreferrer">글로벌 로그 열기 ↗</a></div>
 <p class="global-help">변환 시 한글 설명만 MyMemory 번역 서비스로 전송합니다. 무료 번역은 하루 5,000자 한도가 있으며, 지명·생물명은 영문 초안을 확인하고 수정해 주세요. 이 화면에서 글로벌 로그를 자동 제출하지 않습니다.</p>
 <p id="globalMessage" role="status">${stale?'한글 내용이 변경되었습니다. 다시 변환해 주세요.':''}</p>
 <section id="globalOutput">${saved?globalOutputHTML(saved,stale):''}</section></article>`;
}
function globalOutputHTML(values,stale=false){return `<h2>글로벌 로그 붙여넣기용 영문</h2><p>각 번호의 답변만 복사해 같은 번호에 붙여 넣으세요. 1·2번은 선택 항목이고, 3·4번은 날짜 입력입니다. 5번은 Other에 횟수를 입력하세요.</p><button onclick="copyGlobalAnswer()" ${stale?'disabled':''}>전체 답변 복사</button>${GLOBAL_FIELDS.map(([k,ko,en],i)=>`<div class="global-answer"><div><h3>${i+1}. ${esc(ko)}</h3><small>${esc(en)}</small></div><textarea rows="${['location','litter','animals'].includes(k)?4:2}" data-global-english="${k}" aria-label="${i+1}번 영문 답변" ${stale?'disabled':''}>${esc(values[k]||'')}</textarea><button onclick="copyGlobalAnswer('${k}')" ${stale?'disabled':''}>${i+1}번 답변 복사</button></div>`).join('')}`;}
function renderGlobalReport(){
 const paper=document.getElementById('paper');paper.dataset.view='globalReport';paper.innerHTML=globalReportHTML();
 document.getElementById('settings').hidden=false;document.querySelector('.guide').hidden=true;
 document.querySelectorAll('.toolbar .actions button').forEach(b=>b.hidden=!['프로젝트 보관','새 프로젝트'].includes(b.textContent.trim()));
 document.getElementById('tabs').innerHTML=navigationHTML();document.querySelector('.toolbar b').innerHTML='<small>GHOST DIVING KOREA</small>프로젝트 보고서 작성';document.title='고스트다이빙코리아 · 프로젝트 보고서 작성';
}
function globalNotice(message){const el=document.getElementById('globalMessage');if(el)el.textContent=message;}
document.addEventListener('input',e=>{
 if(!adminUnlocked)return;const target=e.target,k=target.dataset.global,chapter=target.dataset.globalChapter,en=target.dataset.globalEnglish;
 if(k!==undefined||chapter!==undefined){state.globalReport??={};if(chapter!==undefined){const selected=new Set(globalSource().chapters);target.checked?selected.add(chapter):selected.delete(chapter);state.globalReport.chapters=[...selected];}else state.globalReport[k]=target.type==='checkbox'?target.checked:target.value;
  persist();globalNotice('입력 내용 저장됨 · 영문 답변은 다시 변환해 주세요.');document.querySelectorAll('#globalOutput button,#globalOutput textarea').forEach(el=>el.disabled=true);
 }else if(en!==undefined){state.globalReport.english[en]=target.value;persist();}
});
function globalChunks(text,maxBytes=480){
 const parts=[];let part='';for(const word of text.split(/(?<=[.!?。\n])|(?<=\s)/u)){if(new TextEncoder().encode(part+word).length<=maxBytes){part+=word;continue;}if(part){parts.push(part);part='';}for(const ch of word){if(new TextEncoder().encode(part+ch).length>maxBytes){parts.push(part);part='';}part+=ch;}}if(part)parts.push(part);return parts;
}
async function translateGlobalText(text,cache){
 if(!text.trim()||!/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(text))return text;
 if(Object.prototype.hasOwnProperty.call(cache,text))return cache[text];
 const translated=[];for(const chunk of globalChunks(text)){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{const url=new URL('https://api.mymemory.translated.net/get');url.searchParams.set('q',chunk);url.searchParams.set('langpair','ko|en');
   const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'}),data=await response.json();
   if(!response.ok||Number(data.responseStatus)!==200||data.quotaFinished||!data.responseData?.translatedText)throw Error('무료 번역 한도 또는 번역 서비스 오류입니다. 잠시 후 다시 시도해 주세요.');
   const decoder=document.createElement('textarea');decoder.innerHTML=data.responseData.translatedText;translated.push(decoder.value);
  }finally{clearTimeout(timer);}
 }const result=translated.join(' ');if(/[가-힣]/.test(result))throw Error('일부 문장이 번역되지 않았습니다. 문장을 짧게 나누어 다시 시도해 주세요.');cache[text]=result;return result;
}
let globalConverting=false;
async function convertGlobalReport(){
 if(!adminUnlocked||globalConverting)return;const source=globalSource(),errors=globalErrors(source);if(errors.length){globalNotice(errors.join(' '));return;}
 const project=state,sourceKey=JSON.stringify(source),g=project.globalReport??={};globalConverting=true;const button=document.getElementById('globalConvert');if(button)button.disabled=true;
 globalNotice('영문 답변으로 변환 중입니다…');
 try{const cache={...(g.translationCache||{})},values={chapters:[...source.chapters,await translateGlobalText(source.otherChapter,cache)].filter(Boolean).join('\n'),action:source.action==='Other'?await translateGlobalText(source.otherAction,cache):source.action,from:source.from,to:source.to,dives:source.dives,volunteers:source.volunteers,depth:source.depth,kg:source.kg,nets:source.nets};
  for(const key of ['location','litter','animals'])values[key]=await translateGlobalText(source[key],cache);
  if(state!==project||JSON.stringify(globalSource())!==sourceKey)throw Error('변환 중 입력 내용이 변경되었습니다. 다시 변환해 주세요.');
  g.english=values;g.source=sourceKey;g.translationCache=cache;g.convertedAt=new Date().toISOString();persist();if(view==='globalReport'){render();globalNotice('변환 완료 · 영문을 확인한 뒤 번호별로 복사하세요.');}
 }catch(e){globalNotice(e.name==='AbortError'?'번역 응답이 늦습니다. 잠시 후 다시 시도해 주세요.':e.message);}finally{globalConverting=false;const b=document.getElementById('globalConvert');if(b)b.disabled=false;}
}
async function copyGlobalAnswer(key){
 const g=state.globalReport;if(!g?.english||g.source!==JSON.stringify(globalSource())){globalNotice('입력 내용이 바뀌었습니다. 먼저 다시 변환해 주세요.');return;}
 const text=key?g.english[key]||'':GLOBAL_FIELDS.map(([k,ko,en],i)=>`${i+1}. ${en}\n${g.english[k]||''}`).join('\n\n');
 try{await navigator.clipboard.writeText(text);globalNotice(key?'답변을 복사했습니다.':'전체 답변을 복사했습니다.');}catch{globalNotice('자동 복사가 제한되었습니다. 영문 답변을 선택하여 직접 복사해 주세요.');}
}
function globalReportSummary(s){
 if(!s.globalReport)return '';const g=globalSource(s),type={'Underwater Cleanup':'수중 정화',Survey:'수중 조사',Other:g.otherAction}[g.action]||g.action;
 const rows=[['참여 지부',[...g.chapters,g.otherChapter].filter(Boolean).join(', ')],['활동 유형',type],['다이빙 횟수',g.dives?g.dives+'회':''],['참여 봉사자',g.volunteers?g.volunteers+'명':''],['장소 설명',g.location],['최대 수심',g.depth!==''?g.depth+' m':''],['수거물 종류',g.litter],['수거 무게',g.kg!==''?g.kg+' kg':''],['그물 면적',g.nets!==''?g.nets+' ㎡':''],['해양생물 관찰·구조·폐사',g.animals]];
 return '<section class="global-summary"><h2>글로벌 활동 보고</h2><dl>'+rows.filter(([,v])=>v!=='').map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl></section>';
}
const projectSummaryBeforeGlobal=projectSummary;
projectSummary=function(p){const html=projectSummaryBeforeGlobal(p),at=html.lastIndexOf('</article>');return html.slice(0,at)+globalReportSummary(p.data)+html.slice(at);};
const refreshBeforeGlobal=refresh;
refresh=function(){if(view==='globalReport')return;return refreshBeforeGlobal();};
const meaningfulBeforeGlobal=meaningful;
meaningful=function(s){return meaningfulBeforeGlobal(s)||!!s.globalReport;};
views.globalReport='프로젝트 보고서 작성';adminViews.add('globalReport');
render();
