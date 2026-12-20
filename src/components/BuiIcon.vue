<script lang="ts">
export type BuiIconName =
  | 'bili'
  | 'home'
  | 'moments'
  | 'library'
  | 'clock'
  | 'search'
  | 'bell'
  | 'palette'
  | 'user'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'close'
  | 'chevron-right'
  | 'upload'
  | 'trash';
</script>

<script setup lang="ts">
withDefaults(
  defineProps<{
    name: BuiIconName;
    size?: number;
  }>(),
  {
    size: 16,
  },
);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.85"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    style="display: block; flex-shrink: 0"
  >
    <!-- Minimalist rounded TV with antennas (Bilibili mark) -->
    <template v-if="name === 'bili'">
      <path d="M8 3.5 10.5 6.5" />
      <path d="M16 3.5 13.5 6.5" />
      <rect x="3" y="6.5" width="18" height="13.5" rx="3.5" />
      <path d="M8.5 11.5v2" />
      <path d="M15.5 11.5v2" />
    </template>

    <template v-else-if="name === 'home'">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
    </template>

    <template v-else-if="name === 'moments'">
      <circle cx="12" cy="12" r="9" />
      <path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" />
    </template>

    <template v-else-if="name === 'library'">
      <path d="M5 4h14a1 1 0 0 1 1 1v15l-8-4.5L4 20V5a1 1 0 0 1 1-1Z" />
    </template>

    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7.5 12 12 15 14" />
    </template>

    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    </template>

    <template v-else-if="name === 'bell'">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5" />
      <path d="M10.3 20.5a2 2 0 0 0 3.4 0" />
    </template>

    <template v-else-if="name === 'palette'">
      <path
        d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 7.5 9 9 0 0 0 12 3Z"
      />
      <circle cx="7.5" cy="10.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
    </template>

    <template v-else-if="name === 'user'">
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </template>

    <template v-else-if="name === 'sun'">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2" />
      <path d="M12 19.5v2" />
      <path d="m4.9 4.9 1.4 1.4" />
      <path d="m17.7 17.7 1.4 1.4" />
      <path d="M2.5 12h2" />
      <path d="M19.5 12h2" />
      <path d="m4.9 19.1 1.4-1.4" />
      <path d="m17.7 6.3 1.4-1.4" />
    </template>

    <template v-else-if="name === 'moon'">
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.5 6.5 0 0 0 11 11Z" />
    </template>

    <template v-else-if="name === 'monitor'">
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20h7" />
      <path d="M12 16.5V20" />
    </template>

    <template v-else-if="name === 'close'">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </template>

    <template v-else-if="name === 'chevron-right'">
      <polyline points="9 6 15 12 9 18" />
    </template>

    <template v-else-if="name === 'upload'">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </template>

    <template v-else-if="name === 'trash'">
      <polyline points="3 6 5 6 21 6" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
    </template>
  </svg>
</template>
