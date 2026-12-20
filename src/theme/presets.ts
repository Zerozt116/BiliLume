import type { PresetId } from '../stores/settings-schema';

export interface ThemePreset {
  id: PresetId;
  name: string;
  hex: string;
}

export const PRESET_THEMES: readonly ThemePreset[] = [
  { id: 'sakura', name: '樱粉雾光', hex: '#FB7299' },
  { id: 'aurora', name: '晴空极光', hex: '#38BDF8' },
  { id: 'mint', name: '松石薄荷', hex: '#10B981' },
  { id: 'violet', name: '暮光紫罗兰', hex: '#8B5CF6' },
  { id: 'amber', name: '琥珀暖阳', hex: '#F59E0B' },
  { id: 'mist', name: '极简纯灰', hex: '#64748B' },
] as const;

export function getPresetHex(id: PresetId): string {
  return PRESET_THEMES.find((p) => p.id === id)?.hex ?? '#FB7299';
}
