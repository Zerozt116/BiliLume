import { describe, expect, it } from 'vitest';
import { isEditableTarget, isPlayerFullscreen, isPlayerWidescreen } from '../src/utils/dom';

describe('isEditableTarget', () => {
  it('returns true for input, textarea, select, and contenteditable nodes', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const plain = document.createElement('div');

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(editable)).toBe(true);
    expect(isEditableTarget(plain)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe('isPlayerFullscreen', () => {
  it('detects Bilibili web-fullscreen classes on player or body', () => {
    document.body.innerHTML = '';
    expect(isPlayerFullscreen(document)).toBe(false);

    const player = document.createElement('div');
    player.className = 'bpx-player-container bpx-state-web-fullscreen';
    document.body.appendChild(player);

    expect(isPlayerFullscreen(document)).toBe(true);

    document.body.innerHTML = '';
    document.body.classList.add('mode-webfullscreen');
    expect(isPlayerFullscreen(document)).toBe(true);
    document.body.classList.remove('mode-webfullscreen');

    document.body.classList.add('webscreen-fix');
    expect(isPlayerFullscreen(document)).toBe(true);
    document.body.classList.remove('webscreen-fix');

    const bpx = document.createElement('div');
    bpx.className = 'bpx-player-container';
    bpx.setAttribute('data-screen', 'normal');
    document.body.appendChild(bpx);
    expect(isPlayerFullscreen(document)).toBe(false);

    bpx.setAttribute('data-screen', 'wide');
    expect(isPlayerFullscreen(document)).toBe(false);

    bpx.setAttribute('data-screen', 'web');
    expect(isPlayerFullscreen(document)).toBe(true);

    bpx.setAttribute('data-screen', 'full');
    expect(isPlayerFullscreen(document)).toBe(true);
    document.body.innerHTML = '';
  });
});

describe('isPlayerWidescreen', () => {
  it('detects widescreen state without confusing normal mode', () => {
    document.body.innerHTML = '<div class="bpx-player-container" data-screen="normal"></div>';
    expect(isPlayerWidescreen(document)).toBe(false);

    const bpx = document.querySelector('.bpx-player-container') as HTMLElement;
    bpx.setAttribute('data-screen', 'wide');
    expect(isPlayerWidescreen(document)).toBe(true);

    document.body.innerHTML = '<div id="bilibili-player" class="mode-widescreen"></div>';
    expect(isPlayerWidescreen(document)).toBe(true);

    document.body.innerHTML = '<div class="bpx-player-ctrl-wide bpx-state-entered"></div>';
    expect(isPlayerWidescreen(document)).toBe(true);

    document.body.innerHTML = '';
  });
});
