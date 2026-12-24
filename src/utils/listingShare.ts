import type { PostItem } from '../types';

export function listingUrl(id: string) {
  const host = typeof window !== 'undefined' && window.location?.hostname === 'wystawka-test.vercel.app'
    ? 'wystawka-test.vercel.app' : 'wystawka-app.vercel.app';
  return 'https://' + host + '/?item=' + encodeURIComponent(id);
}

export function listingShareData(item: Pick<PostItem, 'title' | 'id'>) {
  return {
    title: 'Wystawka – ' + item.title,
    text: 'Zobacz na Wystawce „' + item.title + '”',
    url: listingUrl(item.id),
  };
}

// A desktop browser may implement Web Share too, even with a mouse and keyboard.
export function isMobileBrowser(browser: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>) {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(browser.userAgent) ||
    (/Macintosh/i.test(browser.userAgent) && browser.maxTouchPoints > 1);
}

export function shareDestinations(item: Pick<PostItem, 'id' | 'title' | 'photos'>) {
  const { url, text } = listingShareData(item);
  const link = encodeURIComponent(url);
  const description = encodeURIComponent(text);
  const photo = item.photos[0];
  const media = photo?.startsWith('https://') ? '&media=' + encodeURIComponent(photo) : '';
  return [
    { name: 'Facebook', icon: 'facebook-f', color: '#0866FF',
      href: 'https://www.facebook.com/sharer/sharer.php?u=' + link },
    { name: 'Instagram', icon: 'instagram', color: '#C13574', copyFirst: true,
      href: 'https://www.instagram.com/direct/inbox/' },
    { name: 'TikTok', icon: 'tiktok', color: '#101114', copyFirst: true,
      href: 'https://www.tiktok.com/messages' },
    { name: 'Pinterest', icon: 'pinterest-p', color: '#BD081C',
      href: 'https://www.pinterest.com/pin/create/button/?url=' + link + '&description=' + description + media },
    { name: 'WhatsApp', icon: 'whatsapp', color: '#128C52',
      href: 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url) },
    { name: 'Telegram', icon: 'telegram', color: '#1286C2',
      href: 'https://t.me/share/url?url=' + link + '&text=' + description },
  ];
}
