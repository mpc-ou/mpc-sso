import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canLogin, verifySignature } from '../src/services/portal';

const sign = (secret: string, body: string, t: number) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const now = 1_800_000_000;

describe('canLogin', () => {
  it.each(['active', 'paused', 'candidate', 'invited', 'alumni', 'inactive', 'left', 'pending'])('%s (chưa bị vô hiệu) → true', (status) =>
    expect(canLogin({ status, accountDisabled: false })).toBe(true));
  it.each(['active', 'alumni', 'left'])('%s (bị vô hiệu) → false', (status) =>
    expect(canLogin({ status, accountDisabled: true })).toBe(false));
});

describe('verifySignature', () => {
  const body = '{"type":"ping"}';
  it('chữ ký đúng', async () => expect(await verifySignature('s', body, sign('s', body, now), now)).toBe(true));
  it('sai bí mật', async () => expect(await verifySignature('s', body, sign('x', body, now), now)).toBe(false));
  it('body bị sửa', async () => expect(await verifySignature('s', body + ' ', sign('s', body, now), now)).toBe(false));
  it('lệch giờ > 5 phút', async () => expect(await verifySignature('s', body, sign('s', body, now - 301), now)).toBe(false));
  it('header sai định dạng / thiếu', async () => {
    expect(await verifySignature('s', body, 'garbage', now)).toBe(false);
    expect(await verifySignature('s', body, undefined, now)).toBe(false);
  });
});
