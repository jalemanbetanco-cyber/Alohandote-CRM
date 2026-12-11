import test from 'node:test';import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createWebhook} from '../lib/lead-bot/webhook.mjs';
const stamp=Math.floor(Date.now()/1000),phone='56912345678';
const env={BOT_ENABLED:'true',BOT_LIVE:'true',WHATSAPP_PROVIDER:'kapso',KAPSO_WEBHOOK_SECRET:'fake-kapso-secret',META_WA_PHONE_NUMBER_ID:'1',BOT_LEARNING_ENABLED:'true',BOT_LEARNING_SECRET:'x'.repeat(40)};
const payload={object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'1'},messages:[{id:'a',from:phone,timestamp:String(stamp),type:'text',text:{body:'¿Tiene piscina el apartamento?'}}]}}]}]};
const make=(valid=true)=>{const body=JSON.stringify(payload);return new Request('https://example.test',{method:'POST',body,headers:{'x-webhook-signature':valid?createHmac('sha256',env.KAPSO_WEBHOOK_SECRET).update(body).digest('hex'):'0'.repeat(64)}})};
test('signed webhook keeps processing on learning failure; unsigned never captures',async()=>{let enqueue=0,drain=0,dbCalls=0;const handler=createWebhook({env,getDb:()=>{dbCalls++;return{collection(){throw Error('learning unavailable');}}},enqueue:async()=>{enqueue++;return 's';},drain:async()=>{drain++;}});assert.equal((await handler(make(false))).status,403);assert.equal(dbCalls,0);assert.equal((await handler(make())).status,200);assert.equal(enqueue,1);assert.equal(drain,1);});
test('learning disabled does not query learning storage',async()=>{let reads=0;const handler=createWebhook({env:{...env,BOT_LEARNING_ENABLED:'false'},getDb:()=>({collection(){reads++;throw Error('unexpected');}}),enqueue:async()=> 's',drain:async()=>{}});assert.equal((await handler(make())).status,200);assert.equal(reads,0);});
