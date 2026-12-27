type PushChannel = 'chat' | 'radar';

export function handleWebPush(
  data: unknown,
  refresh: (channel: PushChannel) => void,
  open: (channel: PushChannel) => void,
) {
  if (!data || typeof data !== 'object') return;
  const message = data as Record<string, unknown>;
  if (message.type !== 'wystawka-push' || typeof message.open !== 'boolean') return;
  const channel = message.channel;
  if (channel !== 'chat' && channel !== 'radar') return;
  refresh(channel);
  if (message.open) open(channel);
}
