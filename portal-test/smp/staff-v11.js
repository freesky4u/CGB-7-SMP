"use strict";
(() => {
const E=id=>document.getElementById(id);
const ranks=window.staffRanks;
const day=86400000;
const mskDay=t=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Moscow",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(t));
const promotedToday=(e,t=Date.now())=>!!e?.last_promotion_at&&mskDay(e.last_promotion_at)>=mskDay(t);
function promotionNote(e,t=Date.now()){if(!e?.last_promotion_at)return "Дата последнего повышения не зафиксирована. Проверьте её в Discord.";return "Последнее повышение: "+format(e.last_promotion_at)+". "+(promotedToday(e,t)?"Сегодня уже повышался. Следующее повышение — с 00:00 следующего дня МСК.":"По дате последнего повышения ограничений на сегодня нет.");}
const normalize=v=>String(v||"").trim().replace(/\s+/g," ");
const normalizedName=v=>normalize(v).toLocaleLowerCase("ru").replace(/ё/g,"е");
const swapName=v=>{const parts=normalize(v).split(" ");if(parts.length<2)return normalize(v);[parts[0],parts[1]]=[parts[1],parts[0]];return parts.join(" ")};
const stat=v=>{let s=normalize(v).replace(/[–—−]/g,"-").replace(/\s/g,"");return /^\d{6}$/.test(s)?s.slice(0,3)+"-"+s.slice(3):/^\d{3}-\d{3}$/.test(s)?s:""};
const tag=v=>{let m=normalize(v).match(/^(?:<@!?(\d{15,22})>|@?(\d{15,22}))$/);return m?(m[1]||m[2]):""};
const person=p=>({name:normalize(p.name),stat:stat(p.stat),tag:tag(p.tag),rank:p.rank!==""&&p.rank!==null&&p.rank!==undefined?Number(p.rank):-1});
const validName=s=>/^[\p{L}]+(?:[-'][\p{L}]+)*(?: [\p{L}]+(?:[-'][\p{L}]+)*){1,3}$/u.test(s)&&s.length<=100;
const rankOk=r=>Number.isInteger(r)&&r>=0&&r<ranks.length;
const err=e=>{throw new Error(e)};
const ident=(p,q)=>p.stat&&p.stat===q.stat||p.tag&&p.tag===q.tag;
const isActive=(s,t=Date.now())=>!s.cancelled_at&&Date.parse(s.expires_at)>t;
const count=(d,id,type,t=Date.now())=>d.sanctions.filter(s=>s.employee_id===id&&s.type===type&&isActive(s,t)).length;
const dismissed=e=>!!e?.dismissed_at;
function promotionBlock(d,e,t=Date.now()){
 if(!e)return "";
 if(dismissed(e))return "ПОВЫШЕНИЕ ЗАПРЕЩЕНО: сотрудник уволен. Восстановите его в составе.";
 const active=d.sanctions.filter(s=>s.employee_id===e.id&&s.type==="reprimand"&&isActive(s,t));
 if(!active.length)return "";
 const until=Math.max(...active.map(s=>Date.parse(s.expires_at)));
 return "⛔ ПОВЫШЕНИЕ ЗАПРЕЩЕНО! Действующих выговоров: "+active.length+". До снятия всех выговоров повышать нельзя. Срок действия последнего: до "+format(until)+".";
}
function blockForCheck(d,c,t=Date.now()){
 if(c.match)return promotionBlock(d,c.match,t);
 const matches=d.employees.filter(e=>(c.p.stat&&e.stat===c.p.stat)||(c.p.tag&&e.tag===c.p.tag)||(c.p.name&&normalizedName(e.name)===normalizedName(c.p.name)));
 return matches.map(e=>promotionBlock(d,e,t)).find(Boolean)||"";
}
function assertPromotion(d,e,t=Date.now()){const block=promotionBlock(d,e,t);if(block)err(block)}

function check(raw,employees) {
 const p=person(raw), missing=[],conflicts=[], notes=[];
 if(!validName(p.name))missing.push("Имя и фамилия");if(!p.stat)missing.push("Статик");if(!p.tag)missing.push("Discord-тег");if(!rankOk(p.rank))missing.push("Должность");
 const byStat=p.stat?employees.find(e=>e.stat===p.stat):null,byTag=p.tag?employees.find(e=>e.tag===p.tag):null;
 if(byStat&&byTag&&byStat.id!==byTag.id){conflicts.push("Статик и тег относятся к разным сотрудникам.");return {p,missing,conflicts,notes,match:null};}
 const match=byStat||byTag||null;
 if(match){if(dismissed(match))conflicts.push("Сотрудник уволен. Восстановление доступно редактору.");if(p.name&&normalizedName(p.name)!==normalizedName(match.name))conflicts.push("Имя и фамилия не совпадают: в составе "+match.name+".");if(p.stat&&p.stat!==match.stat)conflicts.push("Статик не совпадает с карточкой: "+match.stat+".");if(p.tag&&p.tag!==match.tag)conflicts.push("Discord-тег не совпадает с карточкой.");if(rankOk(p.rank)&&p.rank!==match.rank)conflicts.push("Должность в составе: "+ranks[match.rank]+".");}
 else if(p.name&&employees.some(e=>normalizedName(e.name)===normalizedName(p.name)))conflicts.push("Такое имя уже есть, но статик и тег не совпадают. Проверьте личность.");
 else if(!missing.length)notes.push("Сотрудника пока нет в составе. Редактор сможет создать заявку на добавление.");
 return {p,missing,conflicts,notes,match};
}
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2);
const linkOk=s=>/^https:\/\/(?:www\.)?(?:discord(?:app)?\.com)\/channels\/\d+\/\d+\/\d+\/?$/i.test(s);

const sameEmployee=(p,q)=>p.stat===q.stat&&p.tag===q.tag&&normalizedName(p.name)===normalizedName(q.name);
const canonicalLink=s=>String(s||"").replace(/\/$/,"");
const waitDate=q=>q.wait_since||q.created_at;
function promotionContext(d,raw,now=Date.now()){
 const c=check(raw,d.employees),p=c.p;
 const related=d.requests.filter(q=>q.status==="pending"&&(ident(p,q)||c.match&&q.employee_id===c.match.id));
 const exact=related.filter(q=>q.kind==="promotion"&&sameEmployee(p,q));
 const same=exact.find(q=>q.rank===p.rank&&q.target_rank===p.rank-1);
 const prev=exact.find(q=>q.target_rank===p.rank&&q.rank===p.rank+1);
 const invalid=related.some(q=>!sameEmployee(p,q)||q.kind!=="promotion");
 let chain=false;
 if(prev&&!invalid&&rankOk(p.rank)&&(!c.match||c.match.rank>p.rank)){
  let rank=c.match?.rank??Math.max(...exact.map(q=>q.rank));
  chain=rank>p.rank;
  while(chain&&rank>p.rank){if(!exact.some(q=>q.rank===rank&&q.target_rank===rank-1)){chain=false;break}rank--;}
 }
 if(chain&&c.match)c.conflicts=c.conflicts.filter(x=>x!=="Должность в составе: "+ranks[c.match.rank]+".");
 const conflict=invalid?"В очереди уже есть заявка с несовпадающей личностью или на приём. Проверьте данные.":related.length&&!same&&!chain?"В очереди уже есть заявка на другую ступень. Можно подать только следующую ступень по порядку.":"";
 const sameDay=!same&&chain&&(mskDay(prev.created_at)>=mskDay(now)||promotedToday(c.match,now));
 return {c,related,same,prev,chain,conflict,sameDay};
}
const sameDayMessage="⛔ ПОВЫШЕНИЕ ЗАПРЕЩЕНО! Сотрудник уже повышался или подал запрос на предыдущую ступень сегодня. Следующая заявка — только с 00:00 МСК. Текст можно скопировать, но в очередь он не добавится.";

function apply(d,action,a,role,now=Date.now(),id=uuid) {
 const editor=role==="editor",stamp=new Date(now).toISOString();
 if(!editor)err("Нет права на это действие.");
 if(action==="submit"){
   const kind=a.kind==="hire"?"hire":"promotion";
   const ctx=kind==="promotion"?promotionContext(d,a,now):null,c=ctx?ctx.c:check(a,d.employees),p=c.p;
   if(c.missing.length||c.conflicts.length)err([...c.missing.map(x=>"Укажите: "+x),...c.conflicts].join(" "));
   if(kind==="hire"&&c.match)err("Сотрудник уже есть в составе.");if(kind==="promotion")assertPromotion(d,c.match,now);
   if(kind==="promotion"&&(p.rank<=0||!linkOk(a.link||"")))err("Укажите допустимую должность и ссылку на сообщение Discord.");
   if(ctx?.conflict)err(ctx.conflict);if(ctx?.sameDay)err(sameDayMessage);
   const link=kind==="promotion"?canonicalLink(a.link):"";
   if(d.requests.some(q=>q.status==="pending"&&q.id!==ctx?.same?.id&&(kind==="hire"&&ident(p,q)||kind==="promotion"&&canonicalLink(q.link)===link)))err("Эта заявка уже ожидает решения.");
   if(kind==="promotion"&&d.requests.some(q=>q.status==="approved"&&canonicalLink(q.link)===link))err("Это заявление уже было утверждено.");
   const when=kind==="promotion"&&promotedToday(c.match,now)?"yes":["no","yes","unknown"].includes(a.when)?a.when:"unknown";
   if(ctx?.same&&a.skipExisting)return {existing:true,id:ctx.same.id};
   if(ctx?.same){
    Object.assign(ctx.same,p,{link,when,employee_id:c.match?.id||ctx.same.employee_id||null,updated_at:stamp,wait_since:when==="yes"?stamp:null});
    return {updated:true,id:ctx.same.id};
   }
   const q={...p,id:id(),employee_id:c.match?.id||null,kind,link,target_rank:kind==="promotion"?p.rank-1:p.rank,when,created_at:stamp,status:"pending",decision_at:null,decision_reason:""};
   d.requests.unshift(q);return {updated:false,id:q.id};
 }
 if(!editor)err("Нет права на это действие.");
 if(action==="admit"){
  const q=d.requests.find(q=>q.id===a.id);if(!q||q.status!=="pending"||q.kind!=="promotion"||q.employee_id)err("Заявка уже обработана или сотрудник уже в составе.");if(d.requests.some(x=>x.status==="pending"&&x.kind==="promotion"&&sameEmployee(q,x)&&x.target_rank===q.rank))err("Сначала обработайте заявку на предыдущую ступень.");
  const c=check(q,d.employees);if(c.match||c.missing.length||c.conflicts.length)err("Нельзя включить: проверьте данные и возможное дублирование.");
  const e={id:id(),name:q.name,stat:q.stat,tag:q.tag,rank:q.rank,last_promotion_at:null};
  d.employees.push(e);q.employee_id=e.id;return;
 }
 if(action==="approve_all"){
  const result={approved:[],skipped:[]};
  const ids=new Set(Array.isArray(a.ids)?a.ids:[]);
  for(const q of [...d.requests].filter(q=>q.status==="pending"&&ids.has(q.id)).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at))){
   if(q.kind!=="promotion"){result.skipped.push({id:q.id,name:q.name,reason:"Отдельная заявка на приём"});continue}
   const emp=d.employees.find(e=>e.id===q.employee_id);
   if(q.when==="unknown"&&!emp?.last_promotion_at){result.skipped.push({id:q.id,name:q.name,reason:"Неизвестна дата прошлого повышения: проверьте вручную"});continue}
   try{apply(d,"decide",{id:q.id,status:"approved",reason:"Массовое утверждение"},role,now,id);result.approved.push({id:q.id,name:q.name});}
   catch(e){result.skipped.push({id:q.id,name:q.name,reason:e.message});}
  }
  return result;
 }
 if(action==="decide"){
  const q=d.requests.find(q=>q.id===a.id);if(!q||q.status!=="pending")err("Заявка уже обработана.");
  if(!["approved","rejected"].includes(a.status))err("Недопустимое решение.");
  if(a.status==="rejected"&&!normalize(a.reason))err("Укажите причину отказа.");
  if(a.status==="approved"){
   if(q.kind==="promotion"&&d.requests.some(x=>x.status==="pending"&&x.kind==="promotion"&&sameEmployee(q,x)&&x.target_rank===q.rank))err("Сначала утвердите заявку на предыдущую ступень.");
    const c=check(q,d.employees);if(c.missing.length||c.conflicts.length)err("Данные изменились. Сначала проверьте заявку и состав.");
   if(q.employee_id&&c.match?.id!==q.employee_id)err("Карточка сотрудника изменилась.");if(q.kind==="promotion"&&!c.match&&d.requests.some(x=>x.kind==="promotion"&&x.status==="rejected"&&sameEmployee(q,x)&&x.target_rank===q.rank&&Date.parse(x.created_at)<=Date.parse(q.created_at)))err("Предыдущая ступень не утверждена. Проверьте состав.");
   if(q.kind==="hire"&&c.match)err("Сотрудник уже принят.");
   if(q.kind==="promotion")assertPromotion(d,c.match,now);
   if(q.kind==="promotion"&&promotedToday(c.match,now))err(promotionNote(c.match,now));
   
   if(q.kind==="promotion"&&q.when==="yes"&&mskDay(now)<=mskDay(waitDate(q)))err("В запросе указано повышение после 00:00 МСК.");
   if(c.match){c.match.rank=q.target_rank;if(q.kind==="promotion")c.match.last_promotion_at=stamp;q.employee_id=c.match.id;}
   else{const e={id:id(),name:q.name,stat:q.stat,tag:q.tag,rank:q.target_rank,last_promotion_at:q.kind==="promotion"?stamp:null};d.employees.push(e);q.employee_id=e.id;}
  }
  q.status=a.status;q.decision_at=stamp;q.decision_reason=normalize(a.reason);return;
 }
 if(action==="edit"){
  const e=d.employees.find(e=>e.id===a.id);if(!e||dismissed(e))err("Действующая карточка не найдена.");
  const p=person(a);const isPromotion=rankOk(p.rank)&&p.rank<e.rank;if(isPromotion){assertPromotion(d,e,now);if(promotedToday(e,now))err(promotionNote(e,now));}const c=check(p,d.employees.filter(e=>e.id!==a.id));if(c.missing.length||c.conflicts.length||c.match)err("Проверьте данные: возможно дублирование сотрудника.");
  const pending=d.requests.filter(q=>q.status==="pending"&&(q.employee_id===e.id||!q.employee_id&&q.stat===e.stat&&q.tag===e.tag));
  const onlySwap=p.stat===e.stat&&p.tag===e.tag&&p.rank===e.rank&&normalizedName(p.name)===normalizedName(swapName(e.name));
  if(pending.length&&!onlySwap)err("Сначала обработайте ожидающую заявку сотрудника.");
  if(onlySwap)for(const q of pending){if(q.stat===e.stat&&q.tag===e.tag&&normalizedName(q.name)===normalizedName(e.name))q.name=p.name;}
  Object.assign(e,p);if(isPromotion)e.last_promotion_at=stamp;return;
 }
 if(action==="dismiss"){
  const e=d.employees.find(e=>e.id===a.id);if(!e||dismissed(e))err("Сотрудник уже уволен или не найден.");
  e.dismissed_at=stamp;e.last_dismissed_at=stamp;
  for(const q of d.requests)if(q.status==="pending"&&(q.employee_id===e.id||(!q.employee_id&&ident(e,q)))){q.status="rejected";q.decision_at=stamp;q.decision_reason="Сотрудник уволен.";}
  return;
 }
 if(action==="restore"){
  const e=d.employees.find(e=>e.id===a.id);if(!dismissed(e))err("Сотрудник не находится в архиве.");e.dismissed_at=null;e.restored_at=stamp;return;
 }
 if(action==="sanction"){
  if(!d.employees.some(e=>e.id===a.employee_id&&!dismissed(e))||!["warning","reprimand"].includes(a.type)||!normalize(a.reason))err("Укажите сотрудника, тип и причину.");
  d.sanctions.unshift({id:id(),employee_id:a.employee_id,type:a.type,reason:normalize(a.reason).slice(0,500),issued_at:stamp,expires_at:new Date(now+7*day).toISOString(),cancelled_at:null});return;
 }
 if(action==="cancel_sanction"){
  const s=d.sanctions.find(s=>s.id===a.id);if(!s||!isActive(s,now))err("Взыскание уже не действует.");s.cancelled_at=stamp;return;
 }
 err("Неизвестное действие.");
}
const repo="freesky4u/CGB-7-staff-public-test",filePath="/repos/"+repo+"/contents/staff.json";
const empty=()=>({schema:1,mode:"test",revision:0,employees:[],requests:[],sanctions:[]});
let role="",session=null,db=empty(),tab="",search="",busy=false,manual=false,dirty=false,restoring=true,restoreRetry=false;
function status(s,bad=false){E("staffStatus").textContent=s;E("staffStatus").className="status "+(bad?"warn":"ok")}
function authStatus(s,bad=false){const n=E("staffAuthStatus");n.textContent=s;n.hidden=!s;n.className="status "+(bad?"warn":"ok");}
function ds(s,bad=true){E("staffDialogStatus").textContent=s;E("staffDialogStatus").className="status "+(bad?"warn":"ok")}
function parseDatabase(raw){
 if(typeof raw!=="string"||raw.length>900000)err("Файл слишком большой.");
 let d;try{d=JSON.parse(raw)}catch(_){err("Некорректный JSON.");}
 if(!d||d.schema!==1||d.mode!=="test"||!Number.isSafeInteger(d.revision)||d.revision<0||!Array.isArray(d.employees)||!Array.isArray(d.requests)||!Array.isArray(d.sanctions))err("Нужен staff.json тестовой кадровой базы.");
 const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
 const validId=v=>typeof v==="string"&&v.length>0&&v.length<100;
 const validPerson=p=>p&&validId(p.id)&&validName(p.name)&&!!stat(p.stat)&&stat(p.stat)===p.stat&&!!tag(p.tag)&&tag(p.tag)===p.tag&&rankOk(p.rank);
 if(d.employees.some(p=>!validPerson(p)||(p.last_promotion_at!==null&&!date(p.last_promotion_at))||(p.dismissed_at!=null&&!date(p.dismissed_at))||(p.last_dismissed_at!=null&&!date(p.last_dismissed_at))||(p.restored_at!=null&&!date(p.restored_at))))err("Некорректные карточки сотрудников.");
 if(new Set(d.employees.map(p=>p.id)).size!==d.employees.length||new Set(d.employees.map(p=>p.stat)).size!==d.employees.length||new Set(d.employees.map(p=>p.tag)).size!==d.employees.length)err("Дубликаты в составе.");
 if(d.requests.some(q=>!validPerson(q)||!["hire","promotion"].includes(q.kind)||!["pending","approved","rejected"].includes(q.status)||!rankOk(q.target_rank)||q.target_rank!==(q.kind==="hire"?q.rank:q.rank-1)||!date(q.created_at)||(q.updated_at!=null&&!date(q.updated_at))||(q.wait_since!=null&&!date(q.wait_since))||(q.employee_id!==null&&!d.employees.some(p=>p.id===q.employee_id))||(q.kind==="promotion"&&!linkOk(q.link))||(q.status!=="pending"&&!date(q.decision_at))||typeof q.decision_reason!=="string"))err("Некорректные заявки.");
 if(d.sanctions.some(x=>!x||!validId(x.id)||!d.employees.some(p=>p.id===x.employee_id)||!["warning","reprimand"].includes(x.type)||typeof x.reason!=="string"||!date(x.issued_at)||!date(x.expires_at)||Date.parse(x.expires_at)-Date.parse(x.issued_at)!==7*day||(x.cancelled_at!==null&&!date(x.cancelled_at))))err("Некорректные взыскания.");
 if(new Set(d.requests.map(x=>x.id)).size!==d.requests.length||new Set(d.sanctions.map(x=>x.id)).size!==d.sanctions.length)err("Повторяющиеся идентификаторы.");
 return d;
}
const utf8Encode=s=>{let bytes=new TextEncoder().encode(s),binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(binary)};
const utf8Decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
async function request(path,token,method="GET",data){
 if(!token||!token.startsWith("github_pat_"))err("Требуется ограниченный fine-grained token.");
 const response=await fetch("https://api.github.com"+path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json",...(method==="PUT"?{"Content-Type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{}),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
 if(!response.ok){if(response.status===401||response.status===403||response.status===404){const e=new Error("GitHub не предоставил доступ. Проверьте срок токена, репозиторий и Contents: Read and write.");e.httpStatus=response.status;throw e;}if(response.status===409||response.status===422)err("Файл изменился у другого редактора. Обновите данные и повторите действие.");err("GitHub вернул HTTP "+response.status+".");}
 return response.json();
}
async function openRemote(token){
 const account=await request("/user",token);
 if(!account.login)err("Не удалось проверить аккаунт GitHub.");
 const meta=await request("/repos/"+repo,token);
 if(meta.private!==false||meta.full_name.toLowerCase()!==repo.toLowerCase()||!meta.permissions?.push){const e=new Error("У этого аккаунта нет права записи в репозиторий кадровой базы.");e.httpStatus=403;throw e;}
 const file=await request(filePath+"?ref=main",token);if(file.encoding!=="base64"||!file.sha)err("Не удалось получить staff.json.");
 return {db:parseDatabase(utf8Decode(file.content)),sha:file.sha};
}
async function refresh(){
 if(!session){
 const response=await fetch("https://raw.githubusercontent.com/freesky4u/CGB-7-staff-public-test/main/staff.json?v="+Date.now(),{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
 if(!response.ok)err("Не удалось загрузить опубликованный состав (HTTP "+response.status+").");
 const published=parseDatabase(await response.text());if(session)return;db=published;role="viewer";renderAll();return;
 }
 const x=await openRemote(session.token);db=x.db;session.sha=x.sha;renderAll();
}
async function mutate(action,payload){
 if(busy)err("Дождитесь сохранения.");
 if(role!=="editor")err("Откройте закрытую базу в кадровой вкладке.");
 busy=true;try{
  if(session){
   const remote=await openRemote(session.token),next=remote.db;
   if(remote.sha!==session.sha){db=next;session.sha=remote.sha;renderAll();err("Другой редактор обновил базу. Проверьте новые сведения и повторите действие.");}
   const result=apply(next,action,payload,role);if(action==="approve_all"&&!result.approved.length||action==="submit"&&result?.existing)return result;next.revision++;
   const data=JSON.stringify(next,null,2)+"\n";
   parseDatabase(data);
   const saved=await request(filePath,session.token,"PUT",{message:"Кадровая запись: "+action,content:utf8Encode(data),sha:remote.sha,branch:"main"});
   if(!saved.content?.sha)err("GitHub не подтвердил сохранение. Обновите базу.");
   db=next;session.sha=saved.content.sha;renderAll();status("Записано в GitHub.");return result;
  }else if(manual){
   const next=JSON.parse(JSON.stringify(db));const result=apply(next,action,payload,role);if(action==="approve_all"&&!result.approved.length||action==="submit"&&result?.existing)return result;if(!dirty)next.revision++;
   db=parseDatabase(JSON.stringify(next));dirty=true;renderAll();status("Локальный черновик. Чтобы изменения увидели редакторы, скопируйте JSON и опубликуйте в GitHub.",true);return result;
  }else err("Нет доступа.");
 }finally{busy=false}
}
function el(tagName,txt,cls){const node=document.createElement(tagName);if(txt!==undefined)node.textContent=txt;if(cls)node.className=cls;return node;}
function btn(txt,fn,primary=false){const b=el("button",txt,"btn "+(primary?"primary":"small"));b.type="button";b.addEventListener("click",fn);return b;}
function format(t){if(!t)return "—";return new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",dateStyle:"short",timeStyle:"short"}).format(new Date(t))+" МСК";}
function rankName(r){return ranks[r]||"Не указана";}
function period(s){if(s.cancelled_at)return "Снято "+format(s.cancelled_at);if(!isActive(s))return "Истекло "+format(s.expires_at);const ms=Date.parse(s.expires_at)-Date.now();return "Действует ещё "+Math.floor(Math.ceil(ms/3600000)/24)+" д. "+(Math.ceil(ms/3600000)%24)+" ч.";}
function dialog(title){E("staffDialogTitle").textContent=title;E("staffDialogBody").replaceChildren();ds("");const d=E("staffDialog");if(!d.open)d.showModal();return E("staffDialogBody")}
function close(){E("staffDialog").close()}
function field(label,value,type="text"){const box=el("div",undefined,"field"),l=el("label",label),input=el("input");input.type=type;input.value=value||"";input.autocomplete="off";l.append(input);box.append(l);return [box,input]}
function personForm(parent,p,onChange,individual=false,allowSwap=false){const g=el("div",undefined,"staff-grid");const [a,n]=field("Имя и фамилия",p.name),[b,s]=field("Статик",p.stat),[c,t]=field("Discord-тег",p.tag?"<@"+tag(p.tag)+">":"");const d=el("div",undefined,"field"),l=el("label","Должность"),r=el("select");const blank=el("option","Выберите должность");blank.value="";r.append(blank);ranks.forEach((v,i)=>{const o=el("option",v);o.value=String(i);r.append(o)});r.value=rankOk(p.rank)?String(p.rank):"";l.append(r);d.append(l);g.append(a,b,c,d);parent.append(g);const get=()=>({name:n.value,stat:s.value,tag:t.value,rank:r.value});const set=p=>{n.value=p.name;s.value=p.stat;t.value="<@"+p.tag+">";r.value=String(p.rank);onChange?.()};for(const x of [n,s,t,r])x.addEventListener("input",()=>onChange?.());
 if(allowSwap){
  a.style.cssText="display:grid;grid-template-columns:minmax(0,1fr) 42px;gap:8px;align-items:end";n.style.cssText+=";min-width:0;width:100%";
  const swap=btn("⇄",()=>{n.value=swapName(n.value);onChange?.();n.focus()});swap.title="Поменять имя и фамилию местами";swap.setAttribute("aria-label","Поменять имя и фамилию местами");swap.style.cssText="flex:0 0 42px;width:42px;height:42px;padding:0;border-radius:50%;font-size:23px;line-height:1;display:grid;place-items:center";a.append(swap);
  const toggle=()=>swap.disabled=normalize(n.value).split(" ").length<2;n.addEventListener("input",toggle);toggle();
 }
 const fix={};const values={name:n,stat:s,tag:t,rank:r};const containers={name:a,stat:b,tag:c,rank:d};
 if(individual)for(const k of Object.keys(values)){const b=btn("Подставить из состава",()=>{const match=check(get(),db.employees).match;if(!match)return;values[k].value=k==="tag"?"<@"+match.tag+">":String(match[k]);onChange?.()});b.classList.add("staff-field-fix");b.hidden=true;containers[k].append(b);fix[k]=b}
 function corrections(result){for(const [k,b] of Object.entries(fix)){let wrong=false;if(result.match&&!dismissed(result.match)){const current=result.p[k],expected=result.match[k];wrong=k==="name"?normalizedName(current)!==normalizedName(expected):current!==expected;}b.hidden=!wrong;}}
 return {get,set,corrections}
}
function errorSummary(c){return [...c.missing.map(x=>"Не указано: "+x),...c.conflicts,...c.notes].join("\n")||"Данные совпадают с составом."}
function checkWidgets(body,form,info,fill){const c=check(form.get(),db.employees);info.textContent=errorSummary(c);info.className="staff-summary "+(c.missing.length||c.conflicts.length?"staff-warn":"staff-good");fill.hidden=!c.match||(c.missing.length===0&&c.conflicts.length===0);form.corrections(c);return c}
function personDialog(type,p={}){const body=dialog(type==="edit"?"Редактирование карточки":"Добавить нового сотрудника");let form;const info=el("div",undefined,"staff-summary"),fill=btn("Подставить данные из состава",()=>{const c=check(form.get(),db.employees);if(c.match)form.set(c.match)});const update=()=>{if(type==="hire")checkWidgets(body,form,info,fill)};form=personForm(body,p,update,false,type==="edit");if(type==="edit")body.append(el("p","Изменение должности на более высокую считается повышением; дата и ограничения применяются автоматически.","field-note"));if(type==="hire")body.append(info,fill);body.append(btn(type==="edit"?"Сохранить":"Отправить на утверждение",async()=>{try{await mutate(type==="edit"?"edit":"submit",{...person(form.get()),id:p.id,kind:"hire"});close();tab=type==="edit"?tab:"queue";renderAll()}catch(e){ds(e.message)}},true));update()}
function disciplineDialog(type,id){const body=dialog(type==="warning"?"Выдать предупреждение":"Выдать выговор"),select=el("select");db.employees.filter(e=>!dismissed(e)).forEach(e=>{const o=el("option",e.name+" · "+e.stat);o.value=e.id;select.append(o)});if(id)select.value=id;const [box,reason]=field("Причина","");body.append(el("p","Срок действия: 7 суток с момента выдачи.","field-note"),select,box,btn("Выдать",async()=>{try{await mutate("sanction",{type,employee_id:select.value,reason:reason.value});close()}catch(e){ds(e.message)}},true))}
async function approvePromotion(q,button,card){
 if(busy||role!=="editor"||q.kind!=="promotion")return;
 let warning=card.querySelector(".approval-result");if(!warning){warning=el("p",undefined,"status approval-result");warning.setAttribute("role","alert");card.append(warning)}
 warning.textContent="";button.disabled=true;button.textContent="Утверждаем…";
 try{await mutate("decide",{id:q.id,status:"approved",reason:""});status("Повышение утверждено: "+q.name+".")}
 catch(e){warning.textContent=e.message;warning.className="status warn approval-result";status(e.message,true);button.textContent="Утвердить";button.disabled=false;}
}
function decision(q,statusValue){const body=dialog(statusValue==="approved"?"Утвердить заявку":"Отказать в заявке");body.append(el("p",q.name+" · "+rankName(q.rank)+" → "+rankName(q.target_rank)));if(q.kind==="promotion")body.append(el("p",promotionNote(db.employees.find(e=>e.id===q.employee_id)),promotedToday(db.employees.find(e=>e.id===q.employee_id))?"staff-warn":"field-note"));if(statusValue==="approved"&&q.when==="unknown")body.append(el("p","Дата предыдущего повышения неизвестна. Перед утверждением проверьте её в Discord.","staff-warn"));const block=q.kind==="promotion"?promotionBlock(db,db.employees.find(e=>e.id===q.employee_id)):"";if(statusValue==="approved"&&block){body.append(el("div",block,"staff-block"));return}const [b,reason]=field(statusValue==="approved"?"Комментарий (необязательно)":"Причина отказа","");body.append(b,btn(statusValue==="approved"?"Подтвердить повышение / приём":"Подтвердить отказ",async()=>{try{await mutate("decide",{id:q.id,status:statusValue,reason:reason.value});close()}catch(e){ds(e.message)}},true))}
function employmentDialog(e,restore=false){const body=dialog(restore?"Восстановить сотрудника":"Уволить сотрудника");body.append(el("p",e.name+" · "+e.stat+" · "+rankName(e.rank)));body.append(el("p",restore?"Сотрудник вернётся в действующий состав на прежнюю должность. Взыскания сохраняются.":"Сотрудник будет перемещён в список уволенных. Ожидающие заявки будут отклонены, а история и взыскания сохранятся.","field-note"));body.append(btn(restore?"Восстановить":"Уволить",async()=>{try{await mutate(restore?"restore":"dismiss",{id:e.id});close();tab=restore?"":"dismissed";renderAll()}catch(e){ds(e.message)}},true))}
function cell(tr,txt){let td=el("td",txt);tr.append(td);return td}
function staffRosterStatus(d,e,t=Date.now()){
 if(count(d,e.id,"reprimand",t)>0)return {label:"Повышение запрещено",cls:"staff-block-cell"};
 const q=d.requests.find(x=>x.status==="pending"&&x.kind==="promotion"&&x.rank===e.rank&&(x.employee_id===e.id||!x.employee_id&&x.stat===e.stat&&x.tag===e.tag));if(!q)return {label:"В составе",cls:""};
 const wait=promotedToday(e,t)||q.when==="yes"&&mskDay(waitDate(q))>=mskDay(t);
 return wait?{label:"Ждёт повышения после 00:00",cls:"staff-wait-midnight"}:{label:"Ждёт повышения",cls:"staff-wait-ready",title:q.when==="unknown"?"Необходимо проверить дату предыдущего повышения":""};
}
function roster(panel){const head=el("div",undefined,"staff-bar"),input=el("input");input.placeholder="Поиск по имени, статику или должности";input.value=search;head.append(input);panel.append(head);const wrap=el("div",undefined,"staff-tablebox"),table=el("table",undefined,"staff-table"),thead=el("thead"),tr=el("tr");["Имя и фамилия","Статик","Должность","Последнее повышение","Пред.","Выг.","Статус",...(role==="editor"?["Действия"]:[])].forEach(x=>tr.append(el("th",x)));thead.append(tr);const tbody=el("tbody");table.append(thead,tbody);wrap.append(table);panel.append(wrap);const fill=()=>{tbody.replaceChildren();let rows=db.employees.filter(e=>!dismissed(e)).map(e=>({...e,pending:false})).filter(e=>[e.name,e.stat,rankName(e.rank)].join(" ").toLocaleLowerCase("ru").includes(search.toLocaleLowerCase("ru"))).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,"ru"));for(const e of rows){const tr=el("tr");cell(tr,e.name);cell(tr,e.stat);cell(tr,rankName(e.rank));cell(tr,e.pending?"—":format(e.last_promotion_at));cell(tr,e.pending?"—":String(count(db,e.id,"warning")));const reprimands=count(db,e.id,"reprimand");const reprimandCell=cell(tr,e.pending?"—":String(reprimands));if(!e.pending&&reprimands){reprimandCell.className="staff-block-cell";reprimandCell.textContent=String(reprimands)+" ⛔";reprimandCell.title="Повышение запрещено до снятия выговора";}const state=staffRosterStatus(db,e),st=cell(tr,state.label);if(state.cls)st.className=state.cls;if(state.title)st.title=state.title;if(role==="editor"){const actions=cell(tr,"");if(!e.pending){actions.append(btn("Изменить",()=>personDialog("edit",e)),btn("Пред.",()=>disciplineDialog("warning",e.id)),btn("Выг.",()=>disciplineDialog("reprimand",e.id)));const fire=btn("Уволить",()=>employmentDialog(e));fire.classList.add("staff-danger");actions.append(fire)}}tbody.append(tr)}if(!rows.length){let tr=el("tr"),td=cell(tr,"Нет сотрудников");td.colSpan=role==="editor"?8:7;tbody.append(tr)}};input.addEventListener("input",()=>{search=input.value;fill()});fill()}
function dismissedList(panel){if(role!=="editor")return;const list=el("div",undefined,"staff-list");const entries=db.employees.filter(dismissed).sort((a,b)=>Date.parse(b.dismissed_at)-Date.parse(a.dismissed_at));for(const e of entries){const c=el("article",undefined,"staff-record");c.append(el("h3",e.name),el("p",e.stat+" · "+rankName(e.rank)),el("p","Уволен: "+format(e.dismissed_at)),el("p","Последнее повышение: "+format(e.last_promotion_at)),btn("Восстановить",()=>employmentDialog(e,true)));list.append(c)}if(!entries.length)list.append(el("div","Уволенных сотрудников нет","staff-empty"));panel.append(list)}
function admitDialog(q){
 const body=dialog("Включить в состав без повышения");body.append(el("p",q.name+" · "+q.stat+" · "+rankName(q.rank)),el("p","Сотрудник появится в составе на текущей должности. Запрос повышения останется в очереди.","field-note"));
 body.append(btn("Включить в состав",async()=>{try{await mutate("admit",{id:q.id});close();renderAll()}catch(e){ds(e.message)}},true));
}
function bulkDialog(){
 const ids=db.requests.filter(q=>q.status==="pending").map(q=>q.id),copy=JSON.parse(JSON.stringify(db));
 const preview=apply(copy,"approve_all",{ids},"editor");
 const body=dialog("Массовое повышение");body.append(el("p","Будет повышено: "+preview.approved.length+" · Пропущено: "+preview.skipped.length));
 if(preview.approved.length)body.append(el("p","К повышению:\n"+preview.approved.map(x=>x.name).join("\n"),"staff-bulk-preview staff-good"));
 if(preview.skipped.length)body.append(el("p","Останутся в ожидании:\n"+preview.skipped.map(x=>x.name+": "+x.reason).join("\n"),"staff-bulk-preview staff-warn"));
 if(!preview.approved.length)return;
 const eligibleIds=preview.approved.map(x=>x.id);body.append(btn("Подтвердить повышение "+eligibleIds.length+" чел.",async()=>{try{const result=await mutate("approve_all",{ids:eligibleIds});close();renderAll();status("Повышено: "+result.approved.length+". Оставлены в ожидании: "+db.requests.filter(q=>q.status==="pending").length+(result.skipped.length?". Новые ограничения: "+result.skipped.map(x=>x.name+": "+x.reason).join("; "):""),result.skipped.length>0)}catch(e){ds(e.message)}},true));
}
function queue(panel,history=false){if(!history&&role!=="editor")return;const list=el("div",undefined,"staff-list");const entries=db.requests.filter(q=>history?q.status!=="pending":q.status==="pending").filter(q=>!history||role==="editor"||q.decision_reason!=="Сотрудник уволен.");if(!history&&entries.some(q=>q.kind==="promotion"))panel.append(btn("Повысить всех",()=>bulkDialog(),true));for(const q of entries){const card=el("article",undefined,"staff-record");card.append(el("h3",q.name+" · "+(q.kind==="hire"?"Приём":q.employee_id?"Повышение":"Новый сотрудник + повышение")),el("p",q.stat),el("p",rankName(q.rank)+(q.kind==="promotion"?" → "+rankName(q.target_rank):"")),el("p","Создана: "+format(q.created_at)+(q.when==="yes"?(mskDay(Date.now())<=mskDay(waitDate(q))?" · ждёт 00:00 МСК":" · 00:00 МСК уже наступило"):q.when==="unknown"&&q.kind==="promotion"?" · проверить дату повышения":"")));if(q.updated_at)card.append(el("p","Обновлена: "+format(q.updated_at),"field-note"));if(q.link&&linkOk(q.link)){const a=el("a","Открыть заявление в Discord");a.href=q.link;a.target="_blank";a.rel="noopener noreferrer";card.append(a)}if(!history&&q.employee_id){const emp=db.employees.find(e=>e.id===q.employee_id);card.append(el("p","Действующие взыскания: "+count(db,q.employee_id,"warning")+" пред. · "+count(db,q.employee_id,"reprimand")+" выг. · Последнее подтверждённое повышение: "+format(emp?.last_promotion_at)));}if(history)card.append(el("p",(q.status==="approved"?"Утверждено":"Отказано")+" · "+format(q.decision_at)+(q.decision_reason?" · "+q.decision_reason:"")));else if(role==="editor"){const a=el("div",undefined,"actions"),approve=btn("Утвердить",()=>q.kind==="promotion"?approvePromotion(q,approve,card):decision(q,"approved"),true);const emp=db.employees.find(e=>e.id===q.employee_id);if(q.kind==="promotion"&&q.when==="unknown")card.append(el("p","Дата предыдущего повышения неизвестна. Перед утверждением проверьте её в Discord.","staff-warn"));const block=q.kind==="promotion"?promotionBlock(db,emp):"";const predecessor=db.requests.some(x=>x.status==="pending"&&x.kind==="promotion"&&sameEmployee(q,x)&&x.target_rank===q.rank);const timeBlock=q.kind==="promotion"&&(promotedToday(emp)||q.when==="yes"&&mskDay(Date.now())<=mskDay(waitDate(q)));if(block){card.append(el("div",block,"staff-block"));approve.disabled=true}else if(predecessor){card.append(el("p","Сначала утвердите заявку на предыдущую ступень.","staff-warn"));approve.disabled=true}else if(timeBlock){card.append(el("p","Повышение разрешено с 00:00 следующего дня МСК.","staff-warn"));approve.disabled=true}a.append(approve,btn("Отказать",()=>decision(q,"rejected")));if(q.kind==="promotion"&&!q.employee_id&&!predecessor)a.append(btn("Включить в состав без повышения",()=>admitDialog(q)));card.append(a)}list.append(card)}if(!entries.length)list.append(el("div",history?"Решений пока нет":"Нет заявок в ожидании","staff-empty"));panel.append(list)}
function sanctions(panel,type){if(role==="editor")panel.append(btn(type==="warning"?"＋ Выдать предупреждение":"＋ Выдать выговор",()=>disciplineDialog(type),true));const list=el("div",undefined,"staff-list");list.style.marginTop="12px";const rows=db.sanctions.filter(s=>s.type===type).sort((a,b)=>Number(isActive(b))-Number(isActive(a))||Date.parse(b.issued_at)-Date.parse(a.issued_at));for(const s of rows){const e=db.employees.find(e=>e.id===s.employee_id);const c=el("article",undefined,"staff-record");c.append(el("h3",e?.name||"Сотрудник"),el("p",s.reason),el("p","Выдано: "+format(s.issued_at)),el("p",period(s),isActive(s)?"staff-warn":"staff-good"));if(role==="editor"&&isActive(s))c.append(btn("Снять досрочно",async()=>{if(!confirm("Снять взыскание? Оно останется в истории."))return;try{await mutate("cancel_sanction",{id:s.id})}catch(e){status(e.message,true)}}));list.append(c)}if(!rows.length)list.append(el("div","Нет записей","staff-empty"));panel.append(list)}
const criteriaPath="/repos/"+repo+"/contents/criteria.json";
let criteriaState=null,criteriaSha="",criteriaDirty=false,criteriaLoading=false,criteriaOwner=null;
function criteriaStatus(msg,bad=false){E("criteriaStatus").textContent=msg;E("criteriaStatus").className="status "+(bad?"warn":"ok")}
function resetCriteriaEditor(){criteriaState=null;criteriaSha="";criteriaDirty=false;criteriaOwner=null;E("criteriaGrid").replaceChildren();E("criteriaSave").disabled=true;criteriaStatus("");}
const criteriaLabels={pmp:"ПМП",tablets:"Таблетки",supplies:"Поставки",patrol:"Патруль",lecture:"Лекция",exam:"Экзамен"};
function renderCriteriaEditor(){
 if(role!=="editor"||!session||!criteriaState)return;
 const root=el("div",undefined,"criteria-cards"); E("criteriaGrid").replaceChildren(root);
 const mark=()=>{criteriaDirty=true;E("criteriaSave").disabled=false;criteriaStatus("Есть неопубликованные изменения.")};
 for(const [i,row] of criteriaState.rows.entries()){
  const card=el("article",undefined,"criteria-row"),title=el("h3",ranks[10-i]+" → "+ranks[9-i]);card.append(title);const grid=el("div",undefined,"criteria-grid-inner");card.append(grid);
  for(const k of ["pmp","tablets","supplies","patrol","lecture","exam"]){
   const item=row[k],box=el("div",undefined,"criteria-field"+(["patrol","lecture","exam"].includes(k)?" wide":""));const label=el("label"),check=el("input");check.type="checkbox";check.checked=item.enabled;label.append(check,document.createTextNode(criteriaLabels[k]));box.append(label);
   const inputs=[],field=(name,key,type)=>{const wrap=el("div"),cap=el("small",name,"muted"),input=el("input");input.type=type;input.value=item[key];input.setAttribute("aria-label",ranks[10-i]+" — "+criteriaLabels[k]+": "+name);if(type==="number"){input.min="1";input.max="100000";input.step="1";input.inputMode="numeric"}else input.maxLength=key==="text"?250:1000;input.disabled=!item.enabled;input.addEventListener("input",()=>{item[key]=type==="number"?Number(input.value):input.value;mark()});wrap.append(cap,input);inputs.push(input);return wrap};
   if(k==="patrol"){const nested=el("div",undefined,"criteria-nested");nested.append(field("Минуты","minutes","number"),field("Доклад каждые, мин.","interval","number"));box.append(nested)}
   else if(k==="lecture"||k==="exam")box.append(field("Название","text","text"),field("Ссылка на канал (необязательно)","url","url"));
   else box.append(field("Количество","count","number"));
   check.addEventListener("change",()=>{item.enabled=check.checked;for(const x of inputs)x.disabled=!check.checked;mark()});grid.append(box);
  }root.append(card);
 }
 E("criteriaSave").disabled=!criteriaDirty;
}
async function loadCriteriaEditor(force=false){
 if(!session||role!=="editor"||criteriaLoading)return;
 const current=session;
 if(criteriaState&&criteriaOwner===current&&!force)return;
 if(force&&criteriaDirty&&!confirm("Обновить сетку и сбросить несохранённые правки?"))return;
 criteriaLoading=true;E("criteriaRefresh").disabled=true;E("criteriaSave").disabled=true;criteriaStatus("Загрузка опубликованной сетки…");
 try{const f=await request(criteriaPath+"?ref=main",current.token);if(session!==current)return;if(f.encoding!=="base64"||!f.sha)err("Не удалось получить сетку.");
  const incoming=JSON.parse(utf8Decode(f.content));if(!Array.isArray(incoming.rows)||incoming.rows.length!==6)err("Некорректный формат сетки.");
  criteriaState=window.staffNormalizeCriteria(incoming);criteriaSha=f.sha;criteriaOwner=current;criteriaDirty=false;renderCriteriaEditor();criteriaStatus("Загружены опубликованные критерии тестового портала.");
 }catch(e){if(session===current)criteriaStatus(e.message,true)}finally{criteriaLoading=false;E("criteriaRefresh").disabled=false;if(session===current)E("criteriaSave").disabled=!criteriaDirty}
}
function validateCriteria(c){
 for(let i=0;i<c.rows.length;i++)for(const [k,v] of Object.entries(c.rows[i])){
  for(const n of ["count","minutes","interval"])if(n in v&&(!Number.isInteger(v[n])||v[n]<1||v[n]>100000))err(ranks[10-i]+": "+criteriaLabels[k]+" — укажите целое положительное число.");
  if(k==="patrol"&&v.enabled&&v.interval>v.minutes)err(ranks[10-i]+": интервал доклада не должен превышать длительность патруля.");
  if((k==="lecture"||k==="exam")&&v.enabled&&!v.text.trim())err(ranks[10-i]+": заполните название "+criteriaLabels[k].toLowerCase()+".");
  if(v.url){let u;try{u=new URL(v.url)}catch(_){err(ranks[10-i]+": некорректная ссылка.")}if(!["https:","http:"].includes(u.protocol))err("Используйте ссылку HTTPS или HTTP.")}
 }
}
async function saveCriteriaEditor(){
 if(!session||role!=="editor"||!criteriaDirty||!criteriaState||busy||criteriaLoading)return;
 const current=session; const next=JSON.parse(JSON.stringify(criteriaState));try{validateCriteria(next)}catch(e){criteriaStatus(e.message,true);return}
 if(!confirm("Опубликовать критерии для всех пользователей нового тестового портала?"))return;
 busy=true;E("criteriaSave").disabled=true;E("criteriaRefresh").disabled=true;criteriaStatus("Сохраняем изменения в GitHub…");
 const grid=E("criteriaGrid");grid.querySelectorAll("input").forEach(x=>x.disabled=true);
 try{const f=await request(criteriaPath+"?ref=main",current.token);if(session!==current)return;if(f.sha!==criteriaSha)err("Другой редактор изменил сетку. Обновите данные и повторите правки.");
 const saved=await request(criteriaPath,current.token,"PUT",{message:"Обновление критериев повышения (тест)",content:utf8Encode(JSON.stringify(window.staffNormalizeCriteria(next),null,2)+"\n"),sha:f.sha,branch:"main"});
 if(!saved.content?.sha)err("GitHub не подтвердил запись.");
 if(session!==current)return;criteriaSha=saved.content.sha;criteriaState=window.staffNormalizeCriteria(next);criteriaDirty=false;criteriaStatus("Критерии опубликованы для всех пользователей тестового портала.");window.staffReloadCriteria?.();
 }catch(e){if(session===current)criteriaStatus(e.message,true)}finally{busy=false;E("criteriaRefresh").disabled=false;if(session===current)renderCriteriaEditor();}
}
window.staffOpenCriteria=()=>loadCriteriaEditor();
E("criteriaRefresh").addEventListener("click",()=>loadCriteriaEditor(true));
E("criteriaSave").addEventListener("click",saveCriteriaEditor);
function renderAll(){
 const allowCriteria=role==="editor"&&!!session;
 E("navCriteria").hidden=!allowCriteria;
 if(!allowCriteria){if(criteriaState||criteriaOwner)resetCriteriaEditor();if(location.hash==="#criteria"&&!E("criteriaView").hidden){location.hash="approval";window.staffSetView?.("approval")}}

 if(role!=="editor"&&["queue","dismissed"].includes(tab))tab="";
 E("staffAccessBtn").textContent=restoring?"Проверяем вход СС…":session?"Выход СС":"Вход СС";E("staffAccessBtn").disabled=restoring;
 E("staffMode").textContent=session?"GitHub · редактор":role==="viewer"?"Только просмотр":"Загрузка";
 E("staffModeNote").textContent=session?"Изменения сохраняются в GitHub.":"Просмотр открыт всем. Редактирование доступно после входа СС.";
 E("staffContent").hidden=!role;E("staffAdd").hidden=role!=="editor";if(!role){E("staffPanel").hidden=true;return;}
 const stats=E("staffStats");stats.replaceChildren();for(const [n,v] of [["В составе",db.employees.filter(e=>!dismissed(e)).length],...(role==="editor"?[["В ожидании",db.requests.filter(q=>q.status==="pending").length]]:[]),["Предупреждения",db.sanctions.filter(s=>s.type==="warning"&&isActive(s)).length],["Выговоры",db.sanctions.filter(s=>s.type==="reprimand"&&isActive(s)).length]]){const card=el("div",undefined,"staff-stat");card.append(el("strong",String(v)),el("small",n));stats.append(card)}
 const rosterPanel=E("staffRoster");rosterPanel.replaceChildren();roster(rosterPanel);
 document.querySelectorAll("[data-stab]").forEach(b=>{b.hidden=role!=="editor"&&["queue","dismissed"].includes(b.dataset.stab);b.setAttribute("aria-pressed",String(b.dataset.stab===tab));b.setAttribute("aria-expanded",String(b.dataset.stab===tab));});
 const panel=E("staffPanel");panel.replaceChildren();panel.hidden=!tab;if(!tab)return;
 const title=el("div",undefined,"section-title");title.append(el("h2",{queue:"Список ожидания",warning:"Предупреждения",reprimand:"Выговоры",history:"История решений",dismissed:"Уволенные сотрудники"}[tab]),btn("Закрыть",()=>{tab="";renderAll()}));panel.append(title);
 if(tab==="queue"||tab==="history")queue(panel,tab==="history");else if(tab==="dismissed")dismissedList(panel);else sanctions(panel,tab);
}
window.staffRefreshForCheck=async()=>{await refresh();if(!role)err("Кадровая база недоступна. Обновите состав и повторите попытку.");};
const QUEUE_URL="https://cgb-7-queue-test.idrozd1999.workers.dev/submit";
async function submitGuest(p,link,when){
 const opts={method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...p,link,when}),credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:"no-store"};let response;try{response=await fetch(QUEUE_URL+"-v10",opts)}catch(_){response=await fetch(QUEUE_URL,opts)}if(response.status===404)response=await fetch(QUEUE_URL,opts);
 let x;try{x=await response.json()}catch(_){err("Приёмщик не подтвердил запись заявки. Повторите позже.")}
 if(!response.ok||!x.ok||!x.id)err(typeof x.error==="string"?x.error:"Приёмщик не подтвердил запись заявки.");
 return x;
}
window.staffOpenApproval=async()=>{
 if(E("generateBtn").disabled)return;
 const trigger=E("generateBtn");trigger.disabled=true;
 let initialError="";
 try{await window.staffRefreshForCheck()}catch(e){initialError=e.message}finally{trigger.disabled=false}
 const body=dialog("Проверка данных перед запросом"),parsed=applicant;
 let form,submitting=false;const info=el("div",undefined,"staff-summary"),prior=el("p",undefined,"staff-summary"),alert=el("div",undefined,"staff-block"),buttons=el("div",undefined,"actions");alert.setAttribute("role","alert");alert.hidden=true;
 const fill=btn("Подставить все данные из состава",()=>{const c=check(form.get(),db.employees);if(c.match)form.set(c.match)});
 const update=()=>{const ctx=promotionContext(db,form.get()),c=ctx.c,block=blockForCheck(db,c);
   info.textContent=errorSummary(c)+(ctx.same?"\nТакая ступень уже в очереди. Запрос будет сформирован, очередь не изменится.":ctx.chain?"\nПредыдущая ступень уже в очереди.":"")+(ctx.conflict?"\n"+ctx.conflict:"")+(initialError?"\nКадровая база недоступна: "+initialError:"");
   info.className="staff-summary "+(c.missing.length||c.conflicts.length||ctx.conflict||initialError?"staff-warn":"staff-good");
   fill.hidden=!c.match||(!c.missing.length&&!c.conflicts.length);form.corrections(ctx.chain&&c.match?{...c,match:{...c.match,rank:c.p.rank}}:c);
   prior.textContent=promotionNote(c.match);prior.className="staff-summary "+(!c.match?.last_promotion_at||promotedToday(c.match)?"staff-warn":"staff-good");
   alert.textContent=block||(ctx.sameDay?sameDayMessage:"");alert.hidden=!alert.textContent;
   for(const b of buttons.querySelectorAll("button"))b.disabled=submitting;return {ctx,block};
  };
 form=personForm(body,{...parsed,tag:parsed.discord},update,true);body.append(info,fill,prior,alert);body.append(el("p","Текст запроса формируется независимо от записи в очередь. При повторном запросе на ту же должность очередь не меняется. Новая допустимая ступень отправляется на проверку СС.","field-note"));
 const generate=async()=>{if(submitting)return;submitting=true;update();ds("Формируем запрос…",false);
  let refreshError="";
  try{await window.staffRefreshForCheck()}catch(e){refreshError=e.message}
  try{
   const p=person(form.get()),{ctx,block}=update(),verification=ctx.c,link=E("approvalLink").value.trim();
   const selected=document.querySelector('input[name="promotedToday"]:checked'),when=ctx.sameDay||promotedToday(verification.match)?"yes":selected.value;
   let notice="",queueAllowed=false,red=false;
   if(block){notice=block+" Запрос сформирован только как текст; в очередь не добавлен.";red=true;}
   else if(ctx.sameDay){notice=sameDayMessage;red=true;}
   else if(ctx.same){notice="Такая ступень уже ожидает решения. Запрос сформирован, очередь не изменена.";}
   else if(refreshError){notice="Кадровая база не проверена: "+refreshError+". Запрос сформирован, в очередь не добавлен.";red=true;}
   else if(verification.missing.length||verification.conflicts.length||ctx.conflict){notice="Запрос сформирован, но не добавлен в очередь: "+[...verification.missing.map(x=>"не указано "+x),...verification.conflicts,ctx.conflict].filter(Boolean).join(" · ");red=true;}
   else if(!linkOk(link)||p.rank<=0){notice="Запрос сформирован, но не добавлен в очередь: проверьте должность и ссылку на заявление Discord.";red=true;}
   else queueAllowed=true;
   applicant={...applicant,name:p.name,stat:p.stat,discord:p.tag?"<@"+p.tag+">":"",rank:p.rank};
   if(when!==selected.value)document.querySelector('input[name="promotedToday"][value="'+when+'"]').checked=true;
   render();selected.checked=true;
   lastWarnings.push(promotionNote(verification.match));if(notice)lastWarnings.push(notice);
   const generatedText=E("outputText").value;
   close();await copyReport(true);
   const showResult=(message,bad=false)=>{if(E("outputText").value!==generatedText||stale)return;if(bad)E("status").className="status staff-block";if(message)E("status").textContent+=" "+message;};
   if(red)showResult("",true);
   if(!queueAllowed)return;
   showResult("Отправляем заявку в очередь…");
   try{
    const result=role==="editor"?await mutate("submit",{...p,kind:"promotion",link,when,skipExisting:true}):await submitGuest(p,link,when);
    showResult(result?.duplicate||result?.existing?"Такая ступень уже ожидает решения, очередь не изменена.":"Заявка отправлена в очередь ожидания.");
   }catch(e){showResult("Текст готов. В очередь не добавлен: "+e.message,true);}
  }catch(e){ds(e.message)}finally{submitting=false;update()}};
 buttons.append(btn("Сформировать запрос",generate,true));body.append(buttons);update();
};
window.staffEmployeeWarnings=(data,currentRank)=>{
 window.staffEmployeeBlocked="";if(!role)return ["Кадровая сверка недоступна: обновите состав"];
 const parts=normalize(data.fio).split(" "),p={name:parts.length>=2?parts[1]+" "+parts[0]:"",stat:data.stat,tag:data.tag,rank:ranks.indexOf(currentRank)},c=check(p,db.employees);
 const msg=[...c.missing.map(x=>"Кадры: не указано "+x),...c.conflicts,...c.notes.map(x=>x.replace("Будет создана заявка на добавление.","При запросе повышения будет создана заявка."))];
 const block=blockForCheck(db,c);window.staffEmployeeBlocked=block;if(block)msg.unshift(block);const box=E("staffEmployeeCheck");box.hidden=false;box.replaceChildren(el("p",msg.join(" · ")||"Кадровая сверка: данные совпадают.",msg.length?"staff-warn":"staff-good"));if(block)box.prepend(el("div",block,"staff-block"));
 if(c.match&&c.missing.length+ c.conflicts.length>0){
 box.append(btn("Подставить статик, тег и должность из состава",()=>{E("myStatic").value=c.match.stat;E("myDiscord").value="<@"+c.match.tag+">";for(const id of ["myStatic","myDiscord"])E(id).dispatchEvent(new Event("input",{bubbles:true}));const o=[...E("employeeRank").options].find(o=>o.textContent===ranks[c.match.rank]);if(o){E("employeeRank").value=o.value;E("employeeRank").dispatchEvent(new Event("change",{bubbles:true}))}box.textContent="Данные подставлены. Проверьте ФИО вручную и сформируйте отчёт заново."}));
 }
 return msg;
};
E("staffDialogClose").addEventListener("click",close);
document.querySelectorAll("[data-stab]").forEach(b=>b.addEventListener("click",()=>{if(role!=="editor"&&["queue","dismissed"].includes(b.dataset.stab))return;tab=tab===b.dataset.stab?"":b.dataset.stab;renderAll();if(tab)E("staffPanel").scrollIntoView({block:"nearest",behavior:"smooth"})}));
E("staffRefresh").addEventListener("click",()=>refresh().then(()=>status("Данные обновлены из GitHub.")).catch(e=>status(e.message,true)));
const login=E("staffLogin"),loginStatus=E("staffLoginStatus");
const vaultName="cgb7-staff-github-test-login-v1";
function vaultOpen(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB||!globalThis.crypto?.subtle)return reject(new Error("Браузер не поддерживает сохранение входа."));const q=indexedDB.open(vaultName,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains("vault"))q.result.createObjectStore("vault")};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(new Error("Хранилище браузера недоступно."));q.onblocked=()=>reject(new Error("Хранилище занято другой вкладкой."));})}
async function vaultRead(){const d=await vaultOpen();try{return await new Promise((resolve,reject)=>{const q=d.transaction("vault","readonly").objectStore("vault").get("editor");q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error)})}finally{d.close()}}
async function vaultWrite(record){const d=await vaultOpen();try{await new Promise((resolve,reject)=>{const tx=d.transaction("vault","readwrite"),s=tx.objectStore("vault");if(record)s.put(record,"editor");else s.delete("editor");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Сохранение отменено."))})}finally{d.close()}}
async function rememberToken(token){const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(token));await vaultWrite({key,iv,data});}
async function savedToken(){const v=await vaultRead();if(!v)return "";try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:v.iv},v.key,v.data))}catch(e){throw new Error("Сохранённый вход не удалось прочитать. Войдите СС заново.")}}
function closeLogin(){login.close();E("staffToken").value="";loginStatus.textContent="";}
function activateLogin(token,x){session={token,sha:x.sha};db=x.db;role="editor";manual=false;dirty=false;renderAll();if(location.hash==="#criteria")window.staffSetView?.("criteria");}
E("staffAccessBtn").addEventListener("click",async()=>{if(busy)return;if(session){busy=true;restoreRetry=false;session=null;role="viewer";manual=false;dirty=false;renderAll();let saved=true;try{await vaultWrite(null)}catch(e){saved=false}finally{busy=false}status(saved?"Выход выполнен. Сохранённый токен удалён.":"Выход выполнен, но сохранённый вход удалить не удалось. Очистите данные сайта в браузере.",!saved);authStatus(saved?"":"Сохранённый вход удалить не удалось. Очистите данные сайта в браузере.",!saved);refresh().catch(e=>status(e.message,true));return;}loginStatus.textContent="";login.showModal();E("staffToken").focus();});
E("staffLoginClose").addEventListener("click",closeLogin);
login.addEventListener("close",()=>{E("staffToken").value="";loginStatus.textContent=""});
E("staffAdd").addEventListener("click",()=>personDialog("hire"));
E("staffToken").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();E("staffSignIn").click()}});
E("staffSignIn").addEventListener("click",async()=>{
 if(busy)return;const token=E("staffToken").value.trim();if(!token){loginStatus.textContent="Введите токен GitHub.";loginStatus.className="status warn";return;}
 busy=true;E("staffSignIn").disabled=true;E("staffToken").value="";loginStatus.textContent="Проверяем доступ…";loginStatus.className="status";
 try{const x=await openRemote(token);let saved=false,saveError=false;try{if(E("staffRemember").checked){await rememberToken(token);saved=true}else await vaultWrite(null)}catch(e){saveError=true}restoreRetry=false;activateLogin(token,x);const message=saveError?"Вход выполнен, но браузер не разрешил сохранить токен.":saved?"Вход выполнен и сохранён на этом устройстве.":"Вход выполнен до закрытия страницы.";status(message,saveError);authStatus(message,saveError);closeLogin();}
 catch(e){session=null;renderAll();loginStatus.textContent=e.message;loginStatus.className="status warn"}finally{busy=false;E("staffSignIn").disabled=false}
});
async function autoLogin(retry=true){
 if(busy||session)return;restoring=true;busy=true;renderAll();
 try{
  let token;try{token=await savedToken()}catch(e){authStatus("Не удалось прочитать сохранённый вход. Войдите СС с включённым «Запомнить вход».",true);return}
  if(!token){restoreRetry=false;return}
  let x;
  try{x=await openRemote(token)}catch(e){
   if(e.httpStatus===401)throw e;
   if(!retry)throw e;
   authStatus("Восстанавливаем сохранённый вход, повторяем проверку GitHub…");
   await new Promise(resolve=>setTimeout(resolve,1500));x=await openRemote(token);
  }
  restoreRetry=false;activateLogin(token,x);status("Сохранённый вход СС восстановлен.");authStatus("");
 }catch(e){
  if(e.httpStatus===401){restoreRetry=false;try{await vaultWrite(null)}catch(_){}authStatus("Сохранённый токен недействителен или просрочен. Войдите СС заново.",true)}
  else{restoreRetry=true;authStatus("GitHub временно не подтвердил вход. Токен сохранён; проверка повторится при возвращении на вкладку.",true)}
 }finally{busy=false;restoring=false;renderAll();}
}
window.addEventListener("hashchange",()=>{if(location.hash==="#staff"&&!session)refresh().catch(e=>status(e.message,true));});
setInterval(()=>{if(location.hash==="#staff"&&role&&!busy&&!E("staffDialog").open&&!E("staffLogin").open){if(role==="editor"&&tab==="queue"||role==="viewer")refresh().catch(e=>status(e.message,true));else renderAll()}},30000);
async function initializeStaff(){await autoLogin();if(!session)try{await refresh();status("Данные загружены из GitHub.")}catch(e){status(e.message,true)}}
window.addEventListener("pageshow",e=>{if(e.persisted&&!session&&!busy){autoLogin(false).then(()=>{if(!session&&!role)refresh().catch(e=>status(e.message,true))})}});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&restoreRetry&&!session&&!busy)autoLogin(false)});
renderAll();initializeStaff();
})();