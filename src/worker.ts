import { servePage } from './lib/page-delivery';
import { cleanupExpired } from './lib/cleanup';

export default {
  fetch: servePage,
  async scheduled(controller, env) {
    await cleanupExpired(env.DB, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<CloudflareBindings>;
