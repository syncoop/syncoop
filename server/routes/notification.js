import { sendError } from './errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const notifications = container.get('notification');

  /**
   * @openapi
   * tags:
   *   name: Notification
   *   description: API to manage notifications.
   */

  /**
   * @openapi
   * /notification/user:
   *   get:
   *     description: Get notifications for current user.
   *     tags: [Notification]
   *     responses:
   *       200:
   *         description: The user's notifications.
   *       401:
   *         description: User is not authorized.
   *       500:
   *         description: Unexpected error server side.
   */
  app.get('/notification/user', authService.authenticateAccessToken, (req, res) => {
    notifications.getAll(req.user._id, undefined, req.query.readIncluded === 'true', parseInt(req.query.limit)).then((notifs) => {
      res.json(notifs);
    }).catch((error) => sendError(res, error));
  });

  /**
   * @openapi
   * /notification/condominium/{condoid}:
   *   get:
   *     description: Get condominium's notifications for current user.
   *     tags: [Notification]
   *     parameters:
   *       - in: path
   *         name: condoid
   *         schema:
   *           type: string
   *         required: true
   *         description: The condominium identifier.
   *     responses:
   *       200:
   *         description: The condominium's notifications for current user.
   *       401:
   *         description: User is not authorized.
   *       500:
   *         description: Unexpected error server side.
   */
  app.get('/notification/condominium/:condoid', authService.authenticateAccessToken, (req, res) => {
    notifications.getAll(req.user._id, req.params.condoid, req.query.readIncluded === 'true', parseInt(req.query.limit)).then((notifs) => {
      res.json(notifs);
    }).catch((error) => sendError(res, error));
  });

  /**
   * @openapi
   * /notification/read:
   *   put:
   *     description: Mark all the notifications of the current user as read, or only the ones of a condominium.
   *     tags: [Notification]
   *     responses:
   *       200:
   *         description: The number of changed notifications.
   *       401:
   *         description: User is not authorized.
   *       500:
   *         description: Unexpected error server side.
   */
  app.put('/notification/read', authService.authenticateAccessToken, (req, res) => {
    Promise.resolve().then(() => notifications.markAllAsRead(req.user._id, req.body?.condo)).then((result) => {
      res.json(result);
    }).catch((error) => sendError(res, error));
  });

  /**
   * @openapi
   * /notification/{notifid}/read:
   *   put:
   *     description: Mark a notification as read.
   *     tags: [Notification]
   *     parameters:
   *       - in: path
   *         name: notifid
   *         schema:
   *           type: string
   *         required: true
   *         description: The notification identifier.
   *     responses:
   *       200:
   *         description: The notification as been marked as read. Return the notification details.
   *       401:
   *         description: User is not authorized.
   *       500:
   *         description: Unexpected error server side.
   */
  app.put('/notification/:notifid/read', authService.authenticateAccessToken, (req, res) => {
    notifications.markAsRead(req.user._id, req.params.notifid).then((notif) => {
      res.json(notif);
    }).catch((error) => sendError(res, error));
  });

  /**
   * @openapi
   * /notification/{notifid}:
   *   delete:
   *     description: Mark a notification as read.
   *     tags: [Notification]
   *     parameters:
   *       - in: path
   *         name: notifid
   *         schema:
   *           type: string
   *         required: true
   *         description: The notification identifier.
   *     responses:
   *       200:
   *         description: The notification removal status. True on success, false otherwise.
   *       401:
   *         description: User is not authorized.
   *       500:
   *         description: Unexpected error server side.
   */
  app.delete('/notification/:notifid', authService.authenticateAccessToken, (req, res) => {
    notifications.remove(req.user._id, req.params.notifid).then((removal) => {
      res.json(removal);
    }).catch((error) => sendError(res, error));
  });
}
