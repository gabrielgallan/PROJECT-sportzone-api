import { writeFile } from 'node:fs/promises';
import { prisma } from '../src/infra/database/prisma/prisma';
import { app } from '../src/infra/http/app';

try {
	await app.ready();
	await writeFile(
		new URL('../../web/openapi.json', import.meta.url),
		`${JSON.stringify(app.swagger(), null, 2)}\n`,
	);
} finally {
	await app.close();
	await prisma.$disconnect();
}
