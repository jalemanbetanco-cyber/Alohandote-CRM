import {adminServices,requireAdmin} from '../lib/lead-bot/admin.mjs';
import {createVisibilityHandler} from '../lib/reseller/assetVisibility.mjs';
const handler=createVisibilityHandler({getServices:adminServices,authorizeAdmin:requireAdmin});
export const GET=handler;
export const POST=handler;
