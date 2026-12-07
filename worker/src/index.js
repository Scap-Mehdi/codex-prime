import { authenticate } from './auth.js';
import { page, client } from './ui.js';
import { catalogPage, catalogClient, historyPage } from './catalog.js';
import { homePage, homeClient } from './home.js';
const headers = {
 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer', 'X-Frame-Options':'DENY',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const respond = (body,status=200,extra={}) => new Response(body,{status,headers:{...headers,...extra}});
const json = (body,status=200,extra={}) => respond(JSON.stringify(body),status,{'Content-Type':'application/json; charset=utf-8',...extra});
const columns = 'id, category, source, url, name, description, access, verification, updated_at';
export function validate(data) {
 if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 2 ||
     !Object.hasOwn(data,'description') || !Object.hasOwn(data,'access')) return null;
 const {description,access} = data;
 if(typeof description !== 'string' || typeof access !== 'string' ||
    !description.trim() || !access.trim() || description.length>2000 || access.length>500) return null;
 return {description:description.trim(),access:access.trim()};
}
export function createHandler(auth = authenticate) {
 return {async fetch(request,env) {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  try {
   if((path==='/'||path==='/index.html') && method==='GET') return respond(homePage,200,{'Content-Type':'text/html; charset=utf-8'});
   if(path==='/accueil.js' && method==='GET') return respond(homeClient,200,{'Content-Type':'text/javascript; charset=utf-8'});
   if((path==='/outils'||path==='/outils/') && method==='GET') {
    const {results}=await env.DB.prepare('SELECT '+columns+' FROM outils ORDER BY id').all();
    return respond(catalogPage(results),200,{'Content-Type':'text/html; charset=utf-8'});
   }
   if(path==='/outils.js' && method==='GET') return respond(catalogClient,200,{'Content-Type':'text/javascript; charset=utf-8'});
   if(path==='/api/outils' && method==='GET') {
    const {results}=await env.DB.prepare('SELECT '+columns+' FROM outils ORDER BY id').all();
    const cors=request.headers.get('Origin')===env.PUBLIC_ORIGIN && env.PUBLIC_ORIGIN ? {'Access-Control-Allow-Origin':env.PUBLIC_ORIGIN,'Vary':'Origin'} : {'Vary':'Origin'};
    return json(results,200,cors);
   }
   if(path!=='/edition' && !path.startsWith('/edition/')) return json({error:'Introuvable'},404);
   const identity=await auth(request,env);
   if(!identity) return json({error:'Accès refusé'},403);
   if(path==='/edition/session' && method==='GET') return json({authenticated:true});
   if(path==='/edition/connexion' && method==='GET') return respond(null,303,{'Location':'/'});
   if((path==='/edition'||path==='/edition/') && method==='GET') return respond(page,200,{'Content-Type':'text/html; charset=utf-8'});
   if((path==='/edition/historique'||path==='/edition/historique/') && method==='GET') {
    const cursor=url.searchParams.get('before');
    if(cursor!==null&&(!/^\d{1,15}$/.test(cursor)||Number(cursor)<1))return json({error:'Curseur invalide'},400);
    const query='SELECT a.id,a.outil_id,o.name,a.editor,a.changed_at,a.description,a.access FROM audit a LEFT JOIN outils o ON o.id=a.outil_id';
    const statement=cursor===null?env.DB.prepare(query+' ORDER BY a.id DESC LIMIT 101'):env.DB.prepare(query+' WHERE a.id < ? ORDER BY a.id DESC LIMIT 101').bind(Number(cursor));
    const {results}=await statement.all();
    const rows=results.slice(0,100), next=results.length>100?rows[99].id:null;
    return respond(historyPage(rows,next,identity),200,{'Content-Type':'text/html; charset=utf-8'});
   }
   if(path==='/edition/client.js' && method==='GET') return respond(client,200,{'Content-Type':'text/javascript; charset=utf-8'});
   if(path==='/edition/api/outils' && method==='GET') {
    const {results}=await env.DB.prepare('SELECT '+columns+' FROM outils ORDER BY id').all();
    return json({editor:identity.email,outils:results});
   }
   const match=path.match(/^\/edition\/api\/outils\/(\d{1,9})$/);
   if(match && method==='PATCH') {
    if(request.headers.get('Origin')!==url.origin) return json({error:'Origine refusée'},403);
    if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json') return json({error:'JSON requis'},415);
    // Limit actual bytes even if Content-Length is missing or incorrect.
    const reader=request.body?.getReader();
    if(!reader) return json({error:'Corps requis'},400);
    let bytes=0; const decoder=new TextDecoder('utf-8',{fatal:true}); let raw='';
    try {
     for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;
      if(bytes>12000){await reader.cancel();return json({error:'Requête trop grande'},413);}
      raw+=decoder.decode(value,{stream:true});
     }
     raw+=decoder.decode();
    } catch {return json({error:'Corps invalide'},400);}
    let input; try{input=JSON.parse(raw);}catch{return json({error:'JSON invalide'},400);}
    const fields=validate(input);
    if(!fields) return json({error:'Description et accès invalides'},400);
    const id=Number(match[1]), now=new Date().toISOString();
    const result=await env.DB.batch([
     env.DB.prepare('UPDATE outils SET description=?, access=?, updated_at=? WHERE id=?').bind(fields.description,fields.access,now,id),
     env.DB.prepare('INSERT INTO audit (outil_id,editor,changed_at,description,access) SELECT id,?,?,?,? FROM outils WHERE id=?').bind(identity.sub,now,fields.description,fields.access,id)
    ]);
    if(!result[0].meta.changes) return json({error:'Fiche introuvable'},404);
    return json({ok:true,id,updated_at:now});
   }
   return json({error:'Route ou méthode non autorisée'},404);
  } catch {return json({error:'Service indisponible'},503);}
 }};
}
export default createHandler();
