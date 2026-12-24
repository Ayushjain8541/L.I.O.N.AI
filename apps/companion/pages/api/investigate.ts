import { investigate } from '@lion/investigation/server';

// Keep the original socket and bound the raw body before parsing it.
export const config = { api: { bodyParser: false }, maxDuration: 15 };
export default investigate;
