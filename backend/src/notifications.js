import { z } from 'zod';

const envelope = z.object({ message: z.object({ data: z.base64().min(1) }) });
const purchase = z.object({ purchaseToken: z.string().min(1).max(4096) });
const notification = z.object({
  packageName: z.string().min(1),
  testNotification: z.object({ version: z.string().min(1) }).optional(),
  voidedPurchaseNotification: purchase.optional(),
  oneTimeProductNotification: purchase.optional(),
  subscriptionNotification: z.object({}).optional()
});

export function installNotifications(app, config, log, google, onPurchase) {
  const audience = config.GOOGLE_PUBSUB_AUDIENCE;
  const account = config.GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT;
  if (!audience || !account || !config.GOOGLE_PLAY_PACKAGE_NAME) return;

  app.post('/api/play/notifications', async (req, res) => {
    const bearer = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '');
    if (!bearer) return res.sendStatus(403);
    try {
      const ticket = await google.verifyIdToken({ audience, idToken: bearer[1] });
      const claims = ticket.getPayload();
      if (claims?.aud !== audience || claims.email_verified !== true || claims.email !== account) {
        return res.sendStatus(403);
      }
    } catch { return res.sendStatus(403); }

    let event;
    try {
      const { message } = envelope.parse(req.body);
      event = notification.parse(JSON.parse(Buffer.from(message.data, 'base64').toString('utf8')));
    } catch { return res.sendStatus(400); }
    if (event.packageName !== config.GOOGLE_PLAY_PACKAGE_NAME) return res.sendStatus(403);
    const { testNotification, voidedPurchaseNotification, oneTimeProductNotification, subscriptionNotification } = event;
    if ([testNotification, voidedPurchaseNotification, oneTimeProductNotification, subscriptionNotification]
      .filter(Boolean).length !== 1) return res.sendStatus(400);
    if (testNotification) {
      log.info({ event: 'rtdn_test', environment: config.APP_ENV }, 'Authenticated Play test notification received');
    } else if (!subscriptionNotification) {
      // Do not acknowledge an unprocessed purchase while billing is disabled.
      if (!onPurchase) return res.sendStatus(503);
      const notice = voidedPurchaseNotification ?? oneTimeProductNotification;
      await onPurchase(notice.purchaseToken, !!voidedPurchaseNotification);
    }
    res.sendStatus(204);
  });
}
