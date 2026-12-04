import {adminServices,requireAdmin} from '../lib/lead-bot/admin.mjs';
import {createMediaHandler} from '../lib/lead-bot/media.mjs';
const handler=createMediaHandler({getServices:adminServices,authorize:requireAdmin});
export const GET=handler;
export const POST=handler;
