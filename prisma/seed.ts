import { prisma } from '../src/infra/database/prisma/prisma';

try {
	for (const sport of [
		{ id: 'soccer', name: 'Soccer', slug: 'soccer' },
		{ id: 'volley', name: 'Volley', slug: 'volley' },
		{ id: 'basketball', name: 'Basketball', slug: 'basketball' },
	]) {
		await prisma.sport.upsert({ where: { slug: sport.slug }, update: {}, create: sport });
	}
} finally {
	await prisma.$disconnect();
}
