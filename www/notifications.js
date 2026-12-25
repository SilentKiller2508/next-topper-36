
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export async function requestReminderPermission() {
  if (!Capacitor.isNativePlatform()) {
    if (!('Notification' in window)) return 'unsupported';
    return await Notification.requestPermission();
  }
  const result = await LocalNotifications.requestPermissions();
  return result.display;
}

export async function scheduleDailyReminder(time) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Reliable reminders while the PWA is closed require Web Push plus a configured push server. Browser notifications alone cannot guarantee a daily schedule.');
  }
  const [hour, minute] = time.split(':').map(Number);
  await LocalNotifications.cancel({ notifications: [{ id: 3601 }] });
  await LocalNotifications.schedule({
    notifications: [{
      id: 3601,
      title: 'NextToppers 36',
      body: 'Your daily study check-in is waiting. Make today count.',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
      smallIcon: 'ic_stat_icon_config_sample',
      channelId: 'study-reminders'
    }]
  });
}
