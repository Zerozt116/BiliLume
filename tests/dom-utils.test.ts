import { describe, expect, it } from 'vitest';
import { isEditableTarget, isPlayerFullscreen } from '../src/utils/dom';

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
  });
});
