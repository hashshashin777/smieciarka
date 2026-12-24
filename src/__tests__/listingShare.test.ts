import { extractItemIdFromUrl } from '../hooks/useDeepLinks';
import { isMobileBrowser, listingShareData, listingUrl, shareDestinations } from '../utils/listingShare';

const item = {
  id: 'post-a+b?x=3&y=#4',
  title: 'Komoda & stół #1',
  photos: ['https://example.com/photo.jpg?a=1&b=2'],
};

test('a shared URL opens the same offer, independently of other query parameters', () => {
  const { url, text } = listingShareData(item);
  expect(url).toBe('https://wystawka-app.vercel.app/?item=' + encodeURIComponent(item.id));
  expect(text).toContain(item.title);
  expect(extractItemIdFromUrl(url + '&ref=chat')).toBe(item.id);
  expect(extractItemIdFromUrl('wystawka://item/post-123')).toBe('post-123');
  expect(extractItemIdFromUrl('https://wystawka-app.vercel.app/?item=%AB')).toBeNull();
});

test('share links carry the correct URL and never include a local device photo', () => {
  const targets = shareDestinations(item);
  const params = (name: string) => new URL(targets.find(t => t.name === name)!.href).searchParams;
  expect(params('Facebook').get('u')).toBe(listingUrl(item.id));
  expect(params('Pinterest').get('url')).toBe(listingUrl(item.id));
  expect(params('Pinterest').get('media')).toBe(item.photos[0]);
  expect(params('Telegram').get('url')).toBe(listingUrl(item.id));
  expect(params('WhatsApp').get('text')).toContain(listingUrl(item.id));
  expect(targets.filter(t => t.copyFirst).map(t => t.name)).toEqual(['Instagram', 'TikTok']);
  expect(shareDestinations({ ...item, photos: ['file:///private.jpg'] }).some(t => t.href.includes('media='))).toBe(false);
});

test('desktop keeps its own dialog even on a touchscreen, phones and iPads use Web Share', () => {
  expect(isMobileBrowser({ userAgent: 'Windows NT 10.0', maxTouchPoints: 5 })).toBe(false);
  expect(isMobileBrowser({ userAgent: 'iPhone', maxTouchPoints: 5 })).toBe(true);
  expect(isMobileBrowser({ userAgent: 'Android', maxTouchPoints: 5 })).toBe(true);
  expect(isMobileBrowser({ userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe(true);
});
