import { createPrisma, describeTarget, getDatabaseUrl } from './prisma.mjs';

const databaseUrl = getDatabaseUrl();
const prisma = createPrisma();
console.log(`Connected to ${describeTarget(databaseUrl)}`);

const rows = await prisma.bounties.findMany({
  orderBy: { createdAt: 'desc' },
  select: {
    id: true,
    title: true,
    slug: true,
    type: true,
    isPublished: true,
    isActive: true,
    description: true,
    skills: true,
    createdAt: true,
    sponsor: { select: { name: true } },
  },
});

console.log('TOTAL:', rows.length);
for (const row of rows) {
  const len = row.description ? row.description.length : 0;
  console.log(`\n--- ${row.title}`);
  console.log(
    `   slug=${row.slug} type=${row.type} pub=${row.isPublished} active=${row.isActive} sponsor=${row.sponsor.name}`,
  );
  console.log(
    `   skills=${row.skills ? JSON.stringify(row.skills).slice(0, 140) : '-'}`,
  );
  console.log(`   descLen=${len}`);
  console.log(
    `   descPreview=${(row.description || '').replace(/\s+/g, ' ').slice(0, 220)}`,
  );
}
await prisma.$disconnect();
