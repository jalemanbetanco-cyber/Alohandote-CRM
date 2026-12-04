import {adminServices} from '../lib/lead-bot/admin.mjs';
import {enqueue,drain} from '../lib/lead-bot/engine.mjs';
import {createWebhook} from '../lib/lead-bot/webhook.mjs';
const handler=createWebhook({env:process.env,getDb:()=>adminServices().db,enqueue,drain});
export const GET=handler;
export const POST=handler;
