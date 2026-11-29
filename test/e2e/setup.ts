import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
	throw new Error(
		'TEST_DATABASE_URL must explicitly target a disposable database ending in _test.',
	);
}
process.env.DATABASE_URL = databaseUrl;
process.env.NODE_ENV = 'test';
const keys = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
});
process.env.JWT_PRIVATE_KEY = Buffer.from(keys.privateKey).toString('base64');
process.env.JWT_PUBLIC_KEY = Buffer.from(keys.publicKey).toString('base64');
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
	stdio: 'pipe',
	env: process.env,
});
