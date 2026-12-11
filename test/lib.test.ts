import { describe, expect, it } from 'vitest';
import { list } from '../src/env';
import { lit, upsert } from '../scripts/lib';

describe('env.list', () => {
  it('tách, trim, lowercase, bỏ rỗng', () => expect(list(' A@x.com, ,b@X.com ')).toEqual(['a@x.com', 'b@x.com']));
  it('undefined → []', () => expect(list(undefined)).toEqual([]));
});

describe('sql helpers', () => {
  it('escape dấu nháy', () => expect(lit("o'brien")).toBe("'o''brien'"));
  it('null/boolean/number', () => expect([lit(null), lit(true), lit(7)]).toEqual(['NULL', '1', '7']));
  it('upsert', () => expect(upsert('t', { a: 1, b: 'x' })).toBe("INSERT OR REPLACE INTO t (a,b) VALUES (1,'x');"));
});
