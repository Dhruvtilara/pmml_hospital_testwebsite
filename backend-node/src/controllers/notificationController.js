import Notification from '../models/Notification.js';

export const listNotifications = async (req, res) => {
  const list = await Notification.find({ user_id: req.user.sub })
    .sort({ created_at: -1 })
    .limit(50)
    .lean();

  res.json({
    notifications: list.map((n) => ({
      _id: String(n._id),
      appointment_id: n.appointment_id ? String(n.appointment_id) : null,
      event: n.event,
      message: n.message,
      read: Boolean(n.read),
      created_at: new Date(n.created_at).toISOString(),
    })),
  });
};

export const markNotificationsRead = async (req, res) => {
  const result = await Notification.updateMany(
    { user_id: req.user.sub, read: false },
    { $set: { read: true } }
  );
  res.json({ updated: result.modifiedCount || 0 });
};
