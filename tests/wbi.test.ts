import { describe, expect, it } from 'vitest';
import { extractWbiKeys, getMixinKey, md5, signWbiParams } from '../src/utils/wbi';

describe('md5 (RFC 1321)', () => {
  it('matches standard RFC 1321 test vectors and UTF-8 strings', () => {
    expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0');
    expect(md5('哔哩哔哩')).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('WBI key extraction and signing', () => {
  const imgUrl = 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png';
  const subUrl = 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png';

  it('extracts imgKey and subKey stems from nav wbi_img URLs', () => {
    expect(extractWbiKeys(imgUrl, subUrl)).toEqual({
      imgKey: '7cd084941338484aae1ad9425b84077c',
      subKey: '4932caff0ff746eab6f01bf08b70ac45',
    });
  });

  it('computes 32-char mixinKey using MIXIN_KEY_ENC_TAB', () => {
    const mixin = getMixinKey(
      '7cd084941338484aae1ad9425b84077c',
      '4932caff0ff746eab6f01bf08b70ac45',
    );
    expect(mixin).toBe('ea1db124af3c7062474693fa704f4ff8');
  });

  it('sorts params, strips disallowed characters, and produces deterministic w_rid', () => {
    const signed = signWbiParams(
      { ps: 16, fresh_idx: 1, tag: "test!*'()" },
      '7cd084941338484aae1ad9425b84077c',
      '4932caff0ff746eab6f01bf08b70ac45',
      1700000000,
    );

    expect(signed).toContain('fresh_idx=1&ps=16&tag=test&wts=1700000000&w_rid=');
    const expectedRid = md5(
      'fresh_idx=1&ps=16&tag=test&wts=1700000000ea1db124af3c7062474693fa704f4ff8',
    );
    expect(signed.endsWith(`w_rid=${expectedRid}`)).toBe(true);
  });
});
