import { describe, expect, it } from 'vitest';
import { canAccess, checkLink, LINK_SECONDS, signLink } from '../src/policy';

const kofi = { uid: 'kofi', orgId: 'o1', role: 'student' };
const adjoa = { uid: 'adjoa', orgId: 'o1', role: 'teacher' };
const other = { uid: 'x', orgId: 'o2', role: 'orgAdmin' };

describe('media access policy', () => {
  it('lets anyone signed in read catalog media, nobody write it', () => {
    expect(canAccess(kofi, 'catalog/fractions/oranges.png', 'GET')).toBe(true);
    expect(canAccess(adjoa, 'catalog/fractions/oranges.png', 'PUT')).toBe(false);
  });
  it('keeps organisations apart', () => {
    expect(canAccess(other, 'orgs/o1/lessons/a.png', 'GET')).toBe(false);
    expect(canAccess(kofi, 'orgs/o1/lessons/a.png', 'GET')).toBe(true);
    expect(canAccess(kofi, 'orgs/o1/lessons/a.png', 'PUT')).toBe(false);
    expect(canAccess(adjoa, 'orgs/o1/lessons/a.png', 'PUT')).toBe(true);
  });
  it('lets learners use only their own folder', () => {
    expect(canAccess(kofi, 'orgs/o1/learners/kofi/pic.png', 'PUT')).toBe(true);
    expect(canAccess(kofi, 'orgs/o1/learners/ama/pic.png', 'GET')).toBe(false);
    expect(canAccess(adjoa, 'orgs/o1/learners/ama/pic.png', 'GET')).toBe(true);
  });
  it('refuses path tricks', () => {
    expect(canAccess(kofi, 'orgs/o1/learners/kofi/../ama/p.png', 'GET')).toBe(false);
    expect(canAccess(kofi, 'orgs//o1/learners/kofi/p.png', 'GET')).toBe(false);
  });
});

describe('signed links', () => {
  it('accepts a fresh link and refuses tampered, expired or swapped ones', async () => {
    const now = 1_800_000_000;
    const exp = now + LINK_SECONDS;
    const sig = await signLink('secret', 'GET', 'orgs/o1/lessons/a.png', exp);
    expect(await checkLink('secret', 'GET', 'orgs/o1/lessons/a.png', exp, sig, now)).toBe(true);
    expect(await checkLink('secret', 'PUT', 'orgs/o1/lessons/a.png', exp, sig, now)).toBe(false);
    expect(await checkLink('secret', 'GET', 'orgs/o1/lessons/b.png', exp, sig, now)).toBe(false);
    expect(await checkLink('secret', 'GET', 'orgs/o1/lessons/a.png', exp, sig, exp + 1)).toBe(false);
    expect(await checkLink('other', 'GET', 'orgs/o1/lessons/a.png', exp, sig, now)).toBe(false);
  });
});
