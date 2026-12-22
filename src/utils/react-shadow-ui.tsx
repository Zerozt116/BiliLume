import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

export interface ReactShadowBridge<S extends Record<string, unknown>> {
  getState: () => S;
  setState: (patch: Partial<S>) => void;
  subscribe: (listener: () => void) => () => void;
  mountRoot: (
    container: HTMLElement,
    shadow: ShadowRoot,
    renderView: (state: S, updateShadowTokens: (css: string) => void) => ReactNode,
    initialTokenCss?: string,
  ) => Root;
}

/**
 * Bridges imperative WXT content-script events (locationchange, MutationObserver, mediaQuery)
 * into a React 19 createRoot mounted inside an isolated ShadowRoot.
 */
export function createReactShadowBridge<S extends Record<string, unknown>>(
  initialState: S,
  tokenStyleId: string,
): ReactShadowBridge<S> {
  let state: S = { ...initialState };
  const listeners = new Set<() => void>();

  const getState = (): S => state;

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const setState = (patch: Partial<S>): void => {
    let changed = false;
    for (const key of Object.keys(patch) as Array<keyof S>) {
      if (!Object.is(state[key], patch[key])) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    state = { ...state, ...patch };
    for (const listener of Array.from(listeners)) {
      listener();
    }
  };

  const mountRoot = (
    container: HTMLElement,
    shadow: ShadowRoot,
    renderView: (current: S, updateShadowTokens: (css: string) => void) => ReactNode,
    initialTokenCss?: string,
  ): Root => {
    let tokenStyle = shadow.getElementById(tokenStyleId) as HTMLStyleElement | null;
    if (!tokenStyle) {
      tokenStyle = document.createElement('style');
      tokenStyle.id = tokenStyleId;
      shadow.appendChild(tokenStyle);
    }
    if (initialTokenCss && tokenStyle.textContent !== initialTokenCss) {
      tokenStyle.textContent = initialTokenCss;
    }

    const updateShadowTokens = (css: string) => {
      if (tokenStyle && tokenStyle.textContent !== css) {
        tokenStyle.textContent = css;
      }
    };

    function ShadowHostApp() {
      const snapshot = useSyncExternalStore(subscribe, getState, getState);
      return <>{renderView(snapshot, updateShadowTokens)}</>;
    }

    const root = createRoot(container);
    root.render(<ShadowHostApp />);
    return root;
  };

  return {
    getState,
    setState,
    subscribe,
    mountRoot,
  };
}
