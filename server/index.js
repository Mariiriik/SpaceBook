import http from 'node:http';
import {readFileSync, existsSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, extname, sep} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=name=>JSON.parse(readFileSync(new URL(`../data/${name}.json`,import.meta.url),'utf8'));
const spaces=data('spaces'), services=data('services'), tariffs=data('tariffs');
const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function nextDay(weekend){const d=new Date();do{d.setDate(d.getDate()+1)}while(([0,6].includes(d.getDay()))!==weekend);return dateKey(d)}
const fixtureDates={weekday:nextDay(false),weekend:nextDay(true)};
let sequence=100;
const bookings=data('bookings').map(({dayOffset,...b})=>({...b,id:++sequence,date:fixtureDates[dayOffset],seed:true}));
const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body))};
const fail=(res,status,message)=>json(res,status,{message});
const overlap=(a,b)=>a.spaceId===b.spaceId&&a.date===b.date&&a.startHour<b.startHour+b.hours&&b.startHour<a.startHour+a.hours;
function validate(b){
 if(!b||typeof b!=='object')return 'Неверные данные';
 const room=spaces.find(s=>s.id===b.spaceId); if(!room)return 'Помещение не найдено';
 if(typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date))return 'Неверная дата';
 const d=new Date(b.date+'T12:00:00');if(Number.isNaN(+d)||dateKey(d)!==b.date||b.date<dateKey(new Date()))return 'Недопустимая дата';
 if(!Number.isInteger(b.startHour)||!Number.isInteger(b.hours)||b.hours<tariffs.minHours||b.hours>tariffs.maxHours||b.startHour<tariffs.openHour||b.startHour+b.hours>tariffs.closeHour)return 'Недопустимое время';
 if(!Number.isInteger(b.people)||b.people<1||b.people>room.capacity)return 'Превышена вместимость';
 if(!Array.isArray(b.serviceIds)||new Set(b.serviceIds).size!==b.serviceIds.length||b.serviceIds.some(s=>!room.services.includes(s)))return 'Недоступные или повторяющиеся услуги';
 return null;
}
function price(b){const room=spaces.find(s=>s.id===b.spaceId);const weekend=[0,6].includes(new Date(b.date+'T12:00:00').getDay());const rent=room.hourlyRate*b.hours*(weekend?tariffs.weekendFactor:1);const discount=b.hours>=tariffs.discountFromHours?rent*tariffs.discountRate:0;return Math.round(rent-discount+services.filter(s=>b.serviceIds.includes(s.id)).reduce((sum,s)=>sum+s.price,0));}
async function body(req){let raw='';for await(const c of req){raw+=c;if(raw.length>10000)throw Error('too large')}return JSON.parse(raw)}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const dist=process.argv.includes('--dist');
const staticRoot=dist?resolve(root,'dist'):root;
if(dist&&!existsSync(resolve(staticRoot,'index.html'))){console.error('Run npm run build first');process.exit(1)}
const server=http.createServer(async(req,res)=>{
 try{
 const u=new URL(req.url,'http://localhost');const path=u.pathname;const method=req.method;
 if(path.startsWith('/api/')){
  if(method==='GET'&&path==='/api/spaces')return json(res,200,spaces);
  if(method==='GET'&&/^\/api\/spaces\/\d+$/.test(path)){const room=spaces.find(s=>s.id===Number(path.split('/').at(-1)));return room?json(res,200,room):fail(res,404,'Помещение не найдено')}
  if(method==='GET'&&path==='/api/services')return json(res,200,services);
  if(method==='GET'&&path==='/api/tariffs')return json(res,200,tariffs);
  if(method==='GET'&&path==='/api/meta')return json(res,200,{today:dateKey(new Date()),fixtureDates});
  if(method==='GET'&&path==='/api/bookings'){const room=u.searchParams.get('spaceId'),date=u.searchParams.get('date');return json(res,200,bookings.filter(b=>(!room||b.spaceId===Number(room))&&(!date||b.date===date)))}
  if(method==='GET'&&/^\/api\/bookings\/\d+$/.test(path)){const b=bookings.find(b=>b.id===Number(path.split('/').at(-1))&&!b.seed);return b?json(res,200,b):fail(res,404,'Бронирование не найдено')}
  if(method==='POST'&&path==='/api/bookings'){
   let b;try{b=await body(req)}catch{return fail(res,400,'Некорректный JSON')}
   const error=validate(b);if(error)return fail(res,422,error);
   if(bookings.some(x=>overlap(x,b)))return fail(res,409,'Помещение уже занято на выбранное время');
   // No await between check and insertion: atomic in this single-process training server.
   const {spaceId,date,startHour,hours,people,serviceIds}=b;
   const result={id:++sequence,spaceId,date,startHour,hours,people,serviceIds,total:price(b),seed:false};bookings.push(result);return json(res,201,result);
  }
  return fail(res,404,'Маршрут API не найден');
 }
 if(method!=='GET'&&method!=='HEAD')return fail(res,405,'Метод не поддерживается');
 const decoded=decodeURIComponent(path);
 let file=resolve(staticRoot,'.'+decoded);
 if(file!==staticRoot&&!file.startsWith(staticRoot.endsWith(sep)?staticRoot:staticRoot+sep))return fail(res,403,'Forbidden');
 // Serve only public frontend source (never server files or arbitrary data).
 if(!dist&&decoded!=='/index.html'&&!decoded.startsWith('/src/'))file=resolve(staticRoot,'index.html');
 if(!existsSync(file)||!statSync(file).isFile()){if(extname(decoded))return fail(res,404,'File not found');file=resolve(staticRoot,'index.html')}
 res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(method==='HEAD'?undefined:readFileSync(file));
 }catch(e){console.error(e);if(!res.headersSent)fail(res,500,'Ошибка учебного сервера');else res.end()}
});
const port=Number(process.env.PORT||4173);server.listen(port,'127.0.0.1',()=>console.log(`SpaceBook: http://127.0.0.1:${port} (${dist?'dist':'source'})`));
