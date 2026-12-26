// Node 24. Offline tests of the real middleware with synthetic dependencies.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {isAuthConfigured} from '../lib/supabase/config.ts';

const fixture = { calls:0 };
globalThis.middlewareStub=fixture;
const mock = {
  'next/server': `export class NextResponse extends Response {
    static next(){return new NextResponse(null,{headers:{'x-middleware-next':'1'}})}
  }`,
  '@supabase/ssr': `export function createServerClient(){
    globalThis.middlewareStub.calls++;
    return {auth:{getClaims: async()=>({data:{claims:{sub:"fixture"}}})}};
  }`
};
const hooks=registerHooks({resolve(name,context,next){
  if(Object.hasOwn(mock,name)) return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(mock[name])};
  if(name==='@/lib/supabase/config') return next(new URL('../lib/supabase/config.ts',import.meta.url).href,context);
  return next(name,context);
}});
const {updateSession}=await import('../lib/supabase/middleware.ts');
hooks.deregister();
const act=path=>updateSession({nextUrl:new URL(path,'https://preview.example.invalid')});
const configure=(url,key)=>{
  process.env.NEXT_PUBLIC_SUPABASE_URL=url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY=key;
  fixture.calls=0;
};
test('blank and malformed configuration never starts the SDK',async()=>{
  for(const pair of [['','fixture'],['https://fixture.invalid','   '],['bad url','fixture'],['http://fixture.invalid','fixture'],['https://fixture.invalid','sb_secret_fake']]){
    configure(...pair);
    assert.equal(isAuthConfigured(),false);
    const r=await act('/');
    assert.equal(r.headers.get('x-middleware-next'),'1');
    assert.match(r.headers.get('cache-control'),/no-store/);
    assert.equal(fixture.calls,0);
  }
});
test('misconfigured previews do not expose projects or callback parameters',async()=>{
  configure('','');
  for(const path of ['/api/projects','/api/seed','/dashboard']){
    const r=await act(path);
    assert.equal(r.status,503);
    assert.equal((await r.json()).error.code,'AUTH_UNAVAILABLE');
    assert.match(r.headers.get('cache-control'),/no-store/);
  }
  const r=await act('/auth/callback?code=demo');
  assert.equal(r.status,303);
  assert.equal(r.headers.get('location'),'/');
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  assert.equal(fixture.calls,0);
});
test('configured previews and local development still delegate to Supabase',async()=>{
  for(const url of ['http://127.0.0.1:54321','https://fixture.invalid']){
    configure(url,'sb_publishable_fixture');
    assert.equal((await act('/auth/callback')).status,200);
    assert.equal(fixture.calls,0);
    assert.equal((await act('/api/projects')).headers.get('x-middleware-next'),'1');
    assert.equal(fixture.calls,1);
  }
});
