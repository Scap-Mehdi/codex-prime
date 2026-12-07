import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT} from 'jose';
import {authenticate} from '../src/auth.js';
import {createHandler,validate} from '../src/index.js';
const env={TEAM_DOMAIN:'https://test.cloudflareaccess.com',POLICY_AUD:'test-audience',PUBLIC_ORIGIN:'https://scap-mehdi.github.io'};
const {publicKey,privateKey}=await generateKeyPair('RS256');
const {privateKey:otherKey}=await generateKeyPair('RS256');
const origin='https://example.workers.dev';
async function token({issuer=env.TEAM_DOMAIN,audience=env.POLICY_AUD,exp='1h',key=privateKey,email='editor@example.com'}={}){
 return new SignJWT({email}).setProtectedHeader({alg:'RS256'}).setIssuer(issuer).setAudience(audience).setSubject('editor-id').setIssuedAt().setExpirationTime(exp).sign(key);
}
const request=(path,options={})=>new Request(origin+path,options);
const jwtRequest=async options=>request('/edition',{headers:{'Cf-Access-Jwt-Assertion':await token(options)}});
test('JWT valide et identité vérifiée',async()=>assert.deepEqual(await authenticate(await jwtRequest(),env,publicKey),{email:'editor@example.com',sub:'editor-id'}));
test('JWT absent, falsifié, expiré, mauvais issuer ou AUD',async()=>{
 assert.equal(await authenticate(request('/edition',{headers:{'Cf-Access-Authenticated-User-Email':'editor@example.com'}}),env,publicKey),null);
 for(const options of [{key:otherKey},{exp:'-1h'},{issuer:'https://wrong.cloudflareaccess.com'},{audience:'other'},{email:''}])
  assert.equal(await authenticate(await jwtRequest(options),env,publicKey),null);
 assert.equal(await authenticate(await jwtRequest(),{...env,POLICY_AUD:''},publicKey),null);
});
test('Lecture publique et CORS limité',async()=>{
 const DB={prepare:()=>({all:async()=>({results:[{id:1}]})})};
 const handler=createHandler();
 const res=await handler.fetch(request('/api/outils',{headers:{Origin:env.PUBLIC_ORIGIN}}),{...env,DB});
 assert.equal(res.status,200);assert.equal(res.headers.get('Access-Control-Allow-Origin'),env.PUBLIC_ORIGIN);
 assert.equal((await handler.fetch(request('/api/outils',{headers:{Origin:'https://evil.example'}}),{...env,DB})).headers.get('Access-Control-Allow-Origin'),null);
});
test('Routes privées sans JWT et chemins alternatifs refusés',async()=>{
 const handler=createHandler();
 for(const path of ['/edition','/edition/','/edition/client.js','/edition/api/outils','/edition/api/outils/1','/edition%2fapi/outils/1','/api/outils/1']){
  for(const method of ['GET','PATCH','POST','DELETE']){
   const res=await handler.fetch(request(path,{method}),env);assert.ok([403,404].includes(res.status),path+' '+method);
  }
 }
});
test('Validation des champs',()=>{
 assert.deepEqual(validate({description:'  test ',access:' gratuit '}),{description:'test',access:'gratuit'});
 for(const data of [null,[],{description:'x',access:''},{description:'x',access:'y',id:1},{description:'x'.repeat(2001),access:'x'}])assert.equal(validate(data),null);
});
test('Mutation : CSRF, types, SQL paramétré et audit groupé',async()=>{
 let statements=[];
 const DB={prepare:sql=>({bind:(...params)=>({sql,params})}),batch:async s=>{statements=s;return [{meta:{changes:1}},{meta:{changes:1}}];}};
 const handler=createHandler(async()=>({email:'editor@example.com',sub:'editor-id'}));
 const data={description:"test ' <script>alert(1)</script>",access:'gratuit'};
 const patch=(headers,body=JSON.stringify(data))=>request('/edition/api/outils/1',{method:'PATCH',headers,body});
 assert.equal((await handler.fetch(patch({'Content-Type':'application/json',Origin:'https://evil.example'}),{...env,DB})).status,403);
 assert.equal((await handler.fetch(patch({Origin:origin,'Content-Type':'text/plain'}),{...env,DB})).status,415);
 assert.equal((await handler.fetch(patch({Origin:origin,'Content-Type':'application/json'},'{"bad":1}'),{...env,DB})).status,400);
 assert.equal(statements.length,0);
 const res=await handler.fetch(patch({Origin:origin,'Content-Type':'application/json'}),{...env,DB});
 assert.equal(res.status,200);assert.equal(statements.length,2);
 assert.equal(statements[0].params[0],data.description);assert.ok(!statements[0].sql.includes(data.description));
 assert.equal(statements[1].params[0],'editor-id');
});

test('Catalogue dynamique : échappement, URL sûre et CSP',async()=>{
 const row={id:1,name:'<script>bad</script>',url:'javascript:alert(1)',category:'Code',source:'Dépôt',description:'<img src=x onerror=alert(1)>',access:'gratuit',verification:'test',updated_at:'2026-12-07'};
 const DB={prepare:()=>({all:async()=>({results:[row]})})};
 const h=createHandler();const res=await h.fetch(request('/outils'),{...env,DB});const body=await res.text();
 assert.equal(res.status,200);assert.ok(body.includes('&lt;script&gt;bad'));assert.ok(body.includes('&lt;img'));assert.ok(!body.includes('href="javascript:'));assert.ok(!body.includes('<img src=x'));
 assert.ok(res.headers.get('Content-Security-Policy').includes("script-src 'self'"));
 assert.equal((await h.fetch(request('/outils.js'),env)).status,200);
});
test('Historique : authentification, données échappées, pagination et aucune route publique',async()=>{
 const row={id:1,outil_id:1,name:'Aider',editor:'<script>x</script>',changed_at:'2026-12-07',description:'<img src=x>',access:'test'};
 let queried=0;const DB={prepare:()=>{queried++;return {all:async()=>({results:[row]})}}};
 const anonymous=createHandler();for(const path of ['/edition/historique','/edition/historique/','/edition/historique?before=1'])assert.equal((await anonymous.fetch(request(path),{...env,DB})).status,403);
 assert.equal(queried,0);assert.equal((await anonymous.fetch(request('/historique'),{...env,DB})).status,404);
 const h=createHandler(async()=>({email:'editor@example.com',sub:'id'}));const r=await h.fetch(request('/edition/historique'),{...env,DB});const body=await r.text();
 assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.ok(body.includes('Aider'));assert.ok(body.includes('&lt;script&gt;'));assert.ok(!body.includes('<img src=x'));
 assert.equal((await h.fetch(request('/edition/historique?before=bad'),{...env,DB})).status,400);
});

test('Accueil : bouton Connexion par défaut et détection de session protégée',async()=>{
 const DB={prepare:()=>({all:async()=>({results:[{id:1,name:'Aider',url:'https://example.com',category:'Code',source:'Dépôt'}]})})};
 const h=createHandler();const r=await h.fetch(request('/'),{...env,DB});const body=await r.text();
 assert.equal(r.status,200);assert.ok(body.includes('id="auth-button"'));assert.ok(body.includes('>Connexion</a>'));assert.ok(body.includes('justify-content:flex-end'));assert.ok(body.includes('/outils.js'));assert.ok(body.includes('Aider'));assert.ok(body.includes('id="logout-button"'));assert.ok(body.includes('href="/cdn-cgi/access/logout" hidden'));assert.ok(body.includes('>Déconnexion</a>'));
 assert.equal((await h.fetch(request('/edition/session'),env)).status,403);
 assert.equal((await h.fetch(request('/edition/connexion'),env)).status,403);
 const client=await (await h.fetch(request('/outils.js'),env)).text();assert.ok(client.includes("button.textContent='Édition'"));assert.ok(client.includes("redirect:'manual'"));assert.ok(client.includes('logout.hidden=false'));assert.ok(client.includes('logout.hidden=true'));
 const authorized=createHandler(async()=>({email:'editor@example.com',sub:'id'}));
 const session=await authorized.fetch(request('/edition/session'),env);assert.deepEqual(await session.json(),{authenticated:true});assert.equal(session.headers.get('Cache-Control'),'no-store');
 const login=await authorized.fetch(request('/edition/connexion'),env);assert.equal(login.status,303);assert.equal(login.headers.get('Location'),'/');
});
