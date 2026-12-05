import { route } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { loadState } from '../lib/state.js';

export default route({ async GET(req) { await requireUser(req); return loadState(); } });
