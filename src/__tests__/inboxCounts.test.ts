import { badgeText, radarCount } from '../utils/inboxCounts';
import type { AppNotificationRecord } from '../services/storageCache';

const alert: AppNotificationRecord = {
  id: 'one', itemId: 'item', kind: 'radar_item', title: '', body: '', read: false, createdAt: '',
};

test('bell excludes chat, expiry reminders and previously read alerts', () => {
  expect(radarCount([{...alert, kind:'chat_message'}, {...alert, kind:'oddam_expiring'},
    {...alert, read:true}], [])).toBe(0);
});

test('one radar listing delivered locally and remotely is counted once', () => {
  expect(radarCount([alert], ['item', 'item', 'offline'])).toBe(2);
});

test('separate local notifications still count separately', () => {
  expect(radarCount([alert, {...alert,id:'two'}], ['item'])).toBe(2);
});

test('badge stays compact', () => {
  expect([1, 23, 99, 100].map(badgeText)).toEqual(['1','23','99','99+']);
});

