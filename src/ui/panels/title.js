// The registers the title page needs: the cities, the options, what is chosen for a new one. Fetched as soon as the page is idle; those of a city are in index.js.
import { system } from './system.js';
import { server } from './server.js';
import { life } from '../life/index.js';
import { TOPIC_OF } from '../topics.js';
export function registerTitle(app) {
  const W = app.windows; W.topics = TOPIC_OF; for (const [id, topic] of Object.entries(TOPIC_OF)) { const d = W.defs.get(id); if (d) d.help = topic; }
  for (const reg of [system, server, life]) reg(app);
}
