import type { VercelRequest } from '@vercel/node';
import { endpoint, query } from '../../lib/bookings/http.js';
import { liveDeps } from '../../lib/bookings/live.js';
import { getSlots } from '../../lib/bookings/publicFlow.js';

// GET ?slug=&serviceId=&memberId=any|<uuid>&date=YYYY-MM-DD[&token=<manage token>] -> free start times
// (H154: with BOOK_RESCHEDULE_OWN_SLOT=1 the token's own booking does not count as busy).
export default endpoint('GET', (req: VercelRequest) => getSlots({ slug: query(req, 'slug'), serviceId: query(req, 'serviceId'), memberId: query(req, 'memberId'), date: query(req, 'date'), token: query(req, 'token') }, liveDeps()), { rate: 'read', tag: 'book/slots' });
