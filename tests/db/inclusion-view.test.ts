import { describe, expect, it } from 'vitest';

import { prisma } from '@/prisma';

import { createUser, dbId } from './helpers';

describe('InclusionReport view', () => {
  it('returns aggregate columns only and excludes learners without consent', async () => {
    const hub = await prisma.hub.create({
      data: {
        slug: `hub-${dbId().slice(0, 8)}`,
        name: 'Freetown',
        district: 'Western Area',
      },
    });
    const consented = await createUser();
    const withheld = await createUser();
    await prisma.cohortMember.create({
      data: {
        userId: consented.id,
        hubId: hub.id,
        district: 'Western Area',
        ageBand: '18-24',
        gender: 'FEMALE',
        disabilityWgss: {
          seeing: 3,
          hearing: 1,
          mobility: 1,
          cognition: 1,
          selfCare: 1,
          communication: 1,
        },
        demographicsConsentAt: new Date(),
      },
    });
    await prisma.cohortMember.create({
      data: {
        userId: withheld.id,
        hubId: hub.id,
        district: 'Western Area',
        ageBand: '18-24',
        gender: 'MALE',
        disabilityWgss: { seeing: 4 },
        demographicsConsentAt: null,
      },
    });

    const rows = await prisma.$queryRaw<
      Array<Record<string, unknown>>
    >`SELECT * FROM "InclusionReport"`;
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.userId).toBe(consented.id);
    expect(row.pwd).toBe(true);
    expect(Object.keys(row).sort()).toEqual(
      [
        'communicationFlag',
        'cognitionFlag',
        'district',
        'gender',
        'hearingFlag',
        'hubId',
        'mobilityFlag',
        'pwd',
        'seeingFlag',
        'selfCareFlag',
        'userId',
      ].sort(),
    );
    expect(row).not.toHaveProperty('email');
    expect(row).not.toHaveProperty('firstName');
    expect(row).not.toHaveProperty('name');
  });
});
