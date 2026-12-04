import type { VercelRequest } from '@vercel/node';
import { endpoint, query } from '../../lib/bookings/http.js';
import { liveDeps } from '../../lib/bookings/live.js';
import { getDays } from '../../lib/bookings/publicFlow.js';

// GET ?slug=&serviceId=&memberId=any|<uuid>&month=YYYY-MM[&token=<manage token>] -> days with at least one free slot
// (H154: with BOOK_RESCHEDULE_OWN_SLOT=1 the token's own booking does not count as busy).
export default endpoint('GET', (req: VercelRequest) => getDays({ slug: query(req, 'slug'), serviceId: query(req, 'serviceId'), memberId: query(req, 'memberId'), month: query(req, 'month'), token: query(req, 'token') }, liveDeps()), { rate: 'read', tag: 'book/days' });
