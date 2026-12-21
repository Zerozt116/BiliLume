import { createBgProxyHandler, isTrustedSender, type BgProxyRequest } from '../src/utils/bg-proxy';

export default defineBackground(() => {
  const handleRequest = createBgProxyHandler();

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const runtimeId = typeof browser !== 'undefined' ? browser.runtime?.id : undefined;
    if (!isTrustedSender(sender, runtimeId)) {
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
