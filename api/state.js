import { route } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { pickBook } from '../lib/books.js';
import { loadState } from '../lib/state.js';

export default route({
  async GET(req) {
    const user = await requireUser(req);
    return loadState(user, await pickBook(user, new URL(req.url, 'http://x').searchParams.get('book')));
  },
});
