// Test-only anonymous submissions: authorizes no approval or roster management.
const ORIGIN="https://freesky4u.github.io";
const API="https://api.github.com/repos/freesky4u/CGB-7-staff-public-test/contents/staff.json";
const ranks=["Главный врач","Заместитель Главного врача","Заведующий отделением","Заместитель заведующего отделением","Врач Высшей Категории","Врач Первой Категории","Врач Второй Категории","Врач-специалист","Ординатор","Фельдшер","Санитар","Фармацевт","Водитель скорой помощи"];
const day=86400000;
const mskDay=t=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Moscow",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(t));
const promotedToday=(e,t=Date.now())=>!!e?.last_promotion_at&&mskDay(e.last_promotion_at)>=mskDay(t);
function promotionNote(e,t=Date.now()){if(!e?.last_promotion_at)return "Дата последнего повышения не зафиксирована. Проверьте её в Discord.";return "Последнее повышение: "+format(e.last_promotion_at)+". "+(promotedToday(e,t)?"Сегодня уже повышался. Следующее повышение — с 00:00 следующего дня МСК.":"По дате последнего повышения ограничений на сегодня нет.");}
const normalize=v=>String(v||"").trim().replace(/\s+/g," ");
const normalizedName=v=>normalize(v).toLocaleLowerCase("ru").replace(/ё/g,"е");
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

function format(t){if(!t)return "—";return new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Moscow",dateStyle:"short",timeStyle:"short"}).format(new Date(t))+" МСК";}

const linkOk=s=>/^https:\/\/(?:www\.)?(?:discord(?:app)?\.com)\/channels\/\d+\/\d+\/\d+\/?$/i.test(s);
const submissionLinkOk=s=>/^https:\/\/(?:www\.)?(?:discord(?:app)?\.com)\/channels\/1367600737579958312\/\d{15,22}\/\d{15,22}\/?$/i.test(s);
function parseDatabase(raw){
 if(typeof raw!=="string"||raw.length>900000)err("Файл слишком большой.");
 let d;try{d=JSON.parse(raw)}catch(_){err("Некорректный JSON.");}
 if(!d||d.schema!==1||d.mode!=="test"||!Number.isSafeInteger(d.revision)||d.revision<0||!Array.isArray(d.employees)||!Array.isArray(d.requests)||!Array.isArray(d.sanctions))err("Нужен staff.json тестовой кадровой базы.");
 const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
 const validId=v=>typeof v==="string"&&v.length>0&&v.length<100;
 const validPerson=p=>p&&validId(p.id)&&validName(p.name)&&!!stat(p.stat)&&stat(p.stat)===p.stat&&!!tag(p.tag)&&tag(p.tag)===p.tag&&rankOk(p.rank);
 if(d.employees.some(p=>!validPerson(p)||(p.last_promotion_at!==null&&!date(p.last_promotion_at))||(p.dismissed_at!=null&&!date(p.dismissed_at))||(p.last_dismissed_at!=null&&!date(p.last_dismissed_at))||(p.restored_at!=null&&!date(p.restored_at))))err("Некорректные карточки сотрудников.");
 if(new Set(d.employees.map(p=>p.id)).size!==d.employees.length||new Set(d.employees.map(p=>p.stat)).size!==d.employees.length||new Set(d.employees.map(p=>p.tag)).size!==d.employees.length)err("Дубликаты в составе.");
 if(d.requests.some(q=>!validPerson(q)||!["hire","promotion"].includes(q.kind)||!["pending","approved","rejected"].includes(q.status)||!rankOk(q.target_rank)||q.target_rank!==(q.kind==="hire"?q.rank:q.rank-1)||!date(q.created_at)||(q.employee_id!==null&&!d.employees.some(p=>p.id===q.employee_id))||(q.kind==="promotion"&&!linkOk(q.link))||(q.status!=="pending"&&!date(q.decision_at))||typeof q.decision_reason!=="string"))err("Некорректные заявки.");
 if(d.sanctions.some(x=>!x||!validId(x.id)||!d.employees.some(p=>p.id===x.employee_id)||!["warning","reprimand"].includes(x.type)||typeof x.reason!=="string"||!date(x.issued_at)||!date(x.expires_at)||Date.parse(x.expires_at)-Date.parse(x.issued_at)!==7*day||(x.cancelled_at!==null&&!date(x.cancelled_at))))err("Некорректные взыскания.");
 if(new Set(d.requests.map(x=>x.id)).size!==d.requests.length||new Set(d.sanctions.map(x=>x.id)).size!==d.sanctions.length)err("Повторяющиеся идентификаторы.");
 return d;
}
const utf8Encode=s=>{let bytes=new TextEncoder().encode(s),binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(binary)};
const utf8Decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));

function cors(req){return req.headers.get("Origin")===ORIGIN?{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600","Vary":"Origin"}:{};}
function reply(req,code,body){return new Response(JSON.stringify(body),{status:code,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors(req)}})}
function assertBody(v){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!["name","stat","tag","rank","link","when"].includes(k))||typeof v.name!=="string"||typeof v.stat!=="string"||typeof v.tag!=="string"||!Number.isInteger(v.rank)||typeof v.link!=="string"||!["yes","no","unknown"].includes(v.when))throw new Error("Некорректные поля заявки.");if(v.name.length>100||v.stat.length>20||v.tag.length>30||v.link.length>180)throw new Error("Слишком длинные поля заявки.");const p=person(v);if(!validName(p.name)||!p.stat||!p.tag||!rankOk(p.rank)||p.rank<=0||!submissionLinkOk(v.link))throw new Error("Проверьте ФИО, статик, Discord-тег, должность и ссылку на сообщение заявления.");return {...p,link:v.link.replace(/\/$/,""),when:v.when}}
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


function appendRequest(d,v,now=Date.now(),v10=false){
 const ctx=v10?promotionContext(d,v,now):null,c=ctx?ctx.c:check(v,d.employees),p=c.p;if(c.missing.length||c.conflicts.length)throw new Error([...c.missing,...c.conflicts].join(" "));
 const block=promotionBlock(d,c.match,now);if(block)throw new Error(block);if(ctx?.conflict)throw new Error(ctx.conflict);if(ctx?.sameDay)throw new Error(sameDayMessage);if(ctx?.same)return {duplicate:true,id:ctx.same.id};
 const duplicate=d.requests.find(q=>q.status==="pending"&&String(q.link||"").replace(/\/$/,"")===v.link&&ident(p,q)&&q.rank===p.rank&&p.stat===q.stat&&p.tag===q.tag);if(duplicate)return {duplicate:true,id:duplicate.id};
 if(d.requests.some(q=>q.status==="pending"&&((!ctx?.chain&&ident(p,q))||String(q.link||"").replace(/\/$/,"")===v.link)))throw new Error("Заявка уже ожидает решения. Проверьте данные.");
 if(d.requests.some(q=>q.status==="approved"&&String(q.link||"").replace(/\/$/,"")===v.link))throw new Error("Это заявление уже утверждено.");
 if(d.requests.filter(q=>now-Date.parse(q.created_at)<60000).length>=20)throw new Error("Слишком много заявок за минуту. Повторите позже.");
 if(d.requests.filter(q=>q.status==="pending").length>=250)throw new Error("Очередь временно заполнена. Обратитесь к руководству.");
 const id=crypto.randomUUID();d.requests.unshift({...p,id,employee_id:c.match?.id||null,kind:"promotion",link:v.link,target_rank:p.rank-1,when:promotedToday(c.match,now)?"yes":v.when,created_at:new Date(now).toISOString(),status:"pending",decision_at:null,decision_reason:""});
 d.revision++;return {duplicate:false,id};
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname;if(path==="/health"&&req.method==="GET")return reply(req,200,{ok:true,configured:!!env.GITHUB_QUEUE_TOKEN,mode:"test"});
 if(path!=="/submit"&&path!=="/submit-v10")return reply(req,404,{ok:false,error:"Not found"});
 if(req.headers.get("Origin")!==ORIGIN)return reply(req,403,{ok:false,error:"Недопустимый источник."});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(req)});
 if(req.method!=="POST")return reply(req,405,{ok:false,error:"Допустим только POST."});
 if(!env.GITHUB_QUEUE_TOKEN)return reply(req,503,{ok:false,error:"Приём заявок ещё не настроен."});
 if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return reply(req,415,{ok:false,error:"Нужен JSON."});
 if(env.QUEUE_LIMITER){const key=req.headers.get("CF-Connecting-IP")||"global";const limit=await env.QUEUE_LIMITER.limit({key});if(!limit.success)return reply(req,429,{ok:false,error:"Слишком много заявок. Повторите позже."});}
 let v;try{const reader=req.body?.getReader();if(!reader)throw new Error("Пустая заявка.");let size=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw new Error("Заявка слишком большая.");}parts.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const x of parts){bytes.set(x,offset);offset+=x.length;}v=assertBody(JSON.parse(new TextDecoder().decode(bytes)));}catch(e){return reply(req,400,{ok:false,error:e.message||"Некорректная заявка."})}
 const heads={"Authorization":"Bearer "+env.GITHUB_QUEUE_TOKEN,"Accept":"application/vnd.github+json","Content-Type":"application/json","User-Agent":"CGB-7-test-queue"};
 try{for(let attempt=0;attempt<3;attempt++){const x=await fetch(API+"?ref=main",{headers:heads,cache:"no-store",redirect:"error"});if(!x.ok)return reply(req,503,{ok:false,error:"База временно недоступна."});const f=await x.json();const d=parseDatabase(utf8Decode(f.content));let entry;try{entry=appendRequest(d,v,Date.now(),path==="/submit-v10")}catch(e){return reply(req,409,{ok:false,error:e.message})}if(entry.duplicate)return reply(req,200,{ok:true,duplicate:true,id:entry.id});
 const data=JSON.stringify(d,null,2)+"\n";parseDatabase(data);
 const updated=await fetch(API,{method:"PUT",headers:heads,redirect:"error",body:JSON.stringify({message:"Test: anonymous promotion request",content:utf8Encode(data),sha:f.sha,branch:"main"})});
 if(updated.ok){const result=await updated.json();if(!result.content?.sha)return reply(req,503,{ok:false,error:"Запись не подтверждена. Повторите запрос."});return reply(req,201,{ok:true,id:entry.id})}
 if(![409,422].includes(updated.status))return reply(req,503,{ok:false,error:"Запись не подтверждена. Повторите позже."});
 }return reply(req,409,{ok:false,error:"Базу обновляет другой редактор. Повторите заявку."});}catch(e){return reply(req,503,{ok:false,error:"Приём заявок временно недоступен."});}
 }};
