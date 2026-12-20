import { createBgProxyHandler, type BgProxyRequest } from '../src/utils/bg-proxy';

export default defineBackground(() => {
  const handleRequest = createBgProxyHandler();

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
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
