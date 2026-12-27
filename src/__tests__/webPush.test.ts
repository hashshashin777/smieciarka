/// <reference types="node" />
import { handleWebPush } from '../utils/webPush';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function windowClient(visible = false) {
  const postMessage = jest.fn();
  const focus = jest.fn(async () => ({ postMessage }));
  return { visibilityState: visible ? 'visible' : 'hidden', postMessage, focus };
}

type PushEvent = {
  waitUntil: (work: Promise<unknown>) => void;
  notification: { close: () => void };
};

function loadWorker(channel: string, clients: ReturnType<typeof windowClient>[]) {
  const handlers: Record<string, (event: PushEvent) => void> = {};
  const showNotification = jest.fn().mockResolvedValue(undefined);
  const matchAll = jest.fn().mockResolvedValue(clients);
  const openWindow = jest.fn().mockResolvedValue(null);
  const close = jest.fn();
  const self = {
    registration: { showNotification },
    clients: { matchAll, openWindow },
    addEventListener(type: string, handler: (event: PushEvent) => void) {
      handlers[type] = handler;
    },
  };
  runInNewContext(readFileSync(`public/${channel}-sw.js`, 'utf8'), { self });
  async function emit(type: string) {
    const waitUntil = jest.fn();
    handlers[type]({ waitUntil, notification: { close } });
    expect(waitUntil).toHaveBeenCalled();
    await Promise.all(waitUntil.mock.calls.map(([work]) => work));
  }
  return { emit, close, matchAll, openWindow, showNotification };
}

describe.each(['chat', 'radar'])('%s Web Push', channel => {
  test('always shows a notification and refreshes all windows without navigating', async () => {
    const clients = [windowClient(), windowClient(true)];
    const sw = loadWorker(channel, clients);
    await sw.emit('push');
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    expect(sw.showNotification).toHaveBeenCalledWith(
      expect.any(String), expect.objectContaining({ tag: 'wystawka-' + channel }),
    );
    expect(sw.matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      expect(client.postMessage).toHaveBeenCalledWith({ type: 'wystawka-push', channel, open: false });
      expect(client.focus).not.toHaveBeenCalled();
    }
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  test('click only navigates the window that received focus', async () => {
    const idle = windowClient();
    const active = windowClient(true);
    const sw = loadWorker(channel, [idle, active]);
    await sw.emit('notificationclick');
    expect(sw.close).toHaveBeenCalled();
    expect(active.focus).toHaveBeenCalled();
    expect(active.postMessage).toHaveBeenCalledWith({ type: 'wystawka-push', channel, open: true });
    expect(idle.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  test('shows a notification when closed and launches the relevant view on click', async () => {
    const sw = loadWorker(channel, []);
    await sw.emit('push');
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    await sw.emit('notificationclick');
    expect(sw.openWindow).toHaveBeenCalledWith('/?' + channel + '=1');
  });

  test('falls back to a new window if the selected one closed', async () => {
    const stale = windowClient();
    stale.focus.mockRejectedValueOnce(new Error('closed'));
    const sw = loadWorker(channel, [stale]);
    await sw.emit('notificationclick');
    expect(sw.openWindow).toHaveBeenCalledWith('/?' + channel + '=1');
  });
});

test('the installation manifest references real 192 and 512 px icons', () => {
  const html = readFileSync('public/index.html', 'utf8');
  expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  expect(manifest).toMatchObject({ start_url: '/', display: 'standalone', scope: '/' });
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((entry: { sizes: string }) => entry.sizes === `${size}x${size}`);
    const bytes = readFileSync('public' + icon.src);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  }
});

describe.each(['chat', 'radar'])('%s app push handling', channel => {
  it('updates the count on delivery, then opens the destination only on click', () => {
    const refresh = jest.fn();
    const open = jest.fn();
    const delivery = { type: 'wystawka-push', channel, open: false };
    handleWebPush(delivery, refresh, open);
    expect(refresh).toHaveBeenCalledWith(channel);
    expect(open).not.toHaveBeenCalled();
    handleWebPush({ ...delivery, open: true }, refresh, open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(channel);
  });
});

it('ignores malformed and unrelated worker events', () => {
  const action = jest.fn();
  for (const data of [null, {}, { channel: 'chat', open: true },
    { type: 'wystawka-push', channel: 'other', open: true },
    { type: 'wystawka-push', channel: 'chat', open: 'false' }]) {
    handleWebPush(data, action, action);
  }
  expect(action).not.toHaveBeenCalled();
});
