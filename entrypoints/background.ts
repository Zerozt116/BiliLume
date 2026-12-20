import { createBgProxyHandler, type BgProxyRequest } from '../src/utils/bg-proxy';

function isTrustedSender(sender: { id?: string; url?: string } | undefined): boolean {
  const runtimeId = typeof browser !== 'undefined' ? browser.runtime?.id : undefined;
  if (runtimeId && sender?.id && sender.id !== runtimeId) {
    return false;
  }
  const url = sender?.url;
  if (!url) return true;
  if (url.startsWith('chrome-extension://') || url.startsWith('moz-extension://')) {
    return true;
  }
  return /^https?:\/\/([a-z0-9-]+\.)*bilibili\.com\//i.test(url);
}

export default defineBackground(() => {
  const handleRequest = createBgProxyHandler();

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (!isTrustedSender(sender)) {
      return false;
    }
    if (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      typeof (message as { type?: unknown }).type === 'string' &&
      (message as { type: string }).type.startsWith('bui:')
    ) {
      handleRequest(message as BgProxyRequest)
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }
    return false;
  });
});
