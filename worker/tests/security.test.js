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
