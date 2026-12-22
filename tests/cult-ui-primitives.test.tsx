import { cleanup, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CultSwitch,
  DirectionAwareTabs,
  DynamicIslandSearch,
  FloatingPanel,
  MinimalCard,
  MinimalCardBody,
  MinimalCardMedia,
  TextureButton,
  TextureCard,
  TextureCardContent,
  TextureCardHeader,
} from '../src/components/cult';

afterEach(() => {
  cleanup();
});

describe('Cult UI primitives (React 19 + Tailwind + Motion)', () => {
  it('renders DirectionAwareTabs in button and link modes with directional tracking and ARIA attributes', () => {
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <DirectionAwareTabs
        tabs={[
          { id: 'a', label: '推荐', icon: 'sparkles' },
          { id: 'b', label: '热门', icon: 'flame' },
        ]}
        activeId="a"
        layoutId="test-tabs"
        ariaLabel="测试标签"
        onSelect={onSelect}
      />,
    );

    const tabs = container.querySelectorAll('button[role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(tabs[1]!);
    expect(onSelect).toHaveBeenCalledWith('b', 1);

    // Sync activeId via prop and verify reverse direction (-1)
    rerender(
      <DirectionAwareTabs
        tabs={[
          { id: 'a', label: '推荐', icon: 'sparkles' },
          { id: 'b', label: '热门', icon: 'flame' },
        ]}
        activeId="b"
        layoutId="test-tabs"
        ariaLabel="测试标签"
        onSelect={onSelect}
      />,
    );
    fireEvent.click(container.querySelectorAll('button[role="tab"]')[0]!);
    expect(onSelect).toHaveBeenLastCalledWith('a', -1);

    rerender(
      <DirectionAwareTabs
        tabs={[
          { id: 'home', label: '首页', href: 'https://www.bilibili.com/' },
          { id: 'moments', label: '动态', href: 'https://t.bilibili.com/' },
        ]}
        activeId="moments"
        layoutId="test-links"
        variant="bare"
      />,
    );
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(2);
    expect(links[1]?.getAttribute('aria-current')).toBe('page');
    expect(container.querySelector('.cult-texture-surface')).toBeNull();
  });

  it('expands DynamicIslandSearch with suggestions/history and toggles shortcut badge to submit button', () => {
    const inputRef = createRef<HTMLInputElement>();
    const onSubmit = vi.fn();
    const onClearHistory = vi.fn();

    const { container, rerender } = render(
      <DynamicIslandSearch
        inputRef={inputRef}
        query=""
        focused={true}
        suggestions={[]}
        history={['Rust', 'WXT']}
        hotwords={['BiliLume']}
        showHotwords={true}
        onQueryChange={vi.fn()}
        onFocus={vi.fn()}
        onBlur={vi.fn()}
        onSubmit={onSubmit}
        onClearHistory={onClearHistory}
      />,
    );

    const islandShell = container.querySelector('.bui-search-wrap > div');
    expect(islandShell?.className).toContain('absolute');
    expect(islandShell?.className).toContain('top-0');

    expect(container.querySelector('.bui-kbd')?.textContent).toBe('/');
    const chips = container.querySelectorAll('button.bui-chip');
    expect(chips.length).toBe(3);
    fireEvent.click(chips[0]!);
    expect(onSubmit).toHaveBeenCalledWith('Rust');

    const clearBtn = container.querySelector('button.bui-text-btn') as HTMLButtonElement;
    fireEvent.click(clearBtn);
    expect(onClearHistory).toHaveBeenCalledTimes(1);

    rerender(
      <DynamicIslandSearch
        inputRef={inputRef}
        query="TypeScript"
        focused={true}
        suggestions={['TypeScript 5.8']}
        history={[]}
        hotwords={[]}
        showHotwords={false}
        onQueryChange={vi.fn()}
        onFocus={vi.fn()}
        onBlur={vi.fn()}
        onSubmit={onSubmit}
        onClearHistory={onClearHistory}
      />,
    );
    const submitBtn = container.querySelector('button.bui-search-btn') as HTMLButtonElement;
    expect(submitBtn).not.toBeNull();
    expect(submitBtn.textContent).toBe('搜索');
  });

  it('renders FloatingPanel strictly inside its local container (no document.body portal), sets dialog semantics, and closes on backdrop/Escape', () => {
    const onClose = vi.fn();
    const { container, unmount } = render(
      <FloatingPanel open={true} onClose={onClose} backdrop ariaLabel="测试浮层">
        <div>Panel Body</div>
      </FloatingPanel>,
    );

    const aside = container.querySelector('aside[aria-label="测试浮层"]');
    expect(aside).not.toBeNull();
    expect(aside?.getAttribute('role')).toBe('dialog');
    expect(aside?.getAttribute('aria-modal')).toBe('true');

    const backdrop = container.querySelector('.bui-drawer-backdrop') as HTMLElement;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    unmount();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders TextureCard, MinimalCard, TextureButton, and CultSwitch cleanly', () => {
    const onToggle = vi.fn();
    const onClick = vi.fn();
    const { container } = render(
      <div>
        <TextureCard variant="elevated">
          <TextureCardHeader>Header</TextureCardHeader>
          <TextureCardContent>Content</TextureCardContent>
        </TextureCard>
        <MinimalCard>
          <MinimalCardMedia>Media</MinimalCardMedia>
          <MinimalCardBody>Body</MinimalCardBody>
        </MinimalCard>
        <TextureButton variant="accent" onClick={onClick}>
          确认
        </TextureButton>
        <CultSwitch checked={true} ariaLabel="开关测试" onToggle={onToggle} />
      </div>,
    );

    expect(container.querySelector('.cult-texture-surface-elevated')).not.toBeNull();
    expect(container.querySelector('article')).not.toBeNull();
    const btn = container.querySelector('button:not([role="switch"])') as HTMLButtonElement;
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    const sw = container.querySelector('button[role="switch"]') as HTMLButtonElement;
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
