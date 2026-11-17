import { describe, it, expect } from 'vitest';
import { getPrismaClient } from '../src/index';

describe('Veyora Prisma Database Client Factory', () => {
  it('should instantiate and return a singleton Prisma client', () => {
    const client1 = getPrismaClient();
    const client2 = getPrismaClient();
    expect(client1).toBeDefined();
    expect(client2).toBe(client1);
  });
});
