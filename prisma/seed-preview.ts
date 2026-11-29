import 'dotenv/config';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fakerPT_BR as faker } from '@faker-js/faker';
import { PrismaPg } from '@prisma/adapter-pg';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';
import sharp from 'sharp';
import { type BookingStatus, type CourtStatus, PrismaClient } from '../generated/prisma/client';

dayjs.extend(utc);
dayjs.extend(timezone);
faker.seed(20261129);
const ownerId = process.env.PREVIEW_OWNER_ID ?? '6b1cf96f-b97c-490b-9b93-3a2d8b96d532';
const origin = new URL(
	process.env.PREVIEW_ASSET_ORIGIN ?? process.env.WEB_URL ?? 'http://localhost:5173',
);
const today = dayjs().tz('America/Sao_Paulo').startOf('day');
const now = new Date();
const hour = 3_600_000;
const db = new PrismaClient({
	adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
// Stable UUIDs identify only preview records; upserts never overwrite existing data.
function id(key: string) {
	const hex = createHash('sha256').update(`sportzone-preview-v1:${ownerId}:${key}`).digest('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
async function prepareImages(folder: 'sports' | 'avatar' | 'org-avatars') {
	const originalSource = fileURLToPath(new URL(`../../images/${folder}/`, import.meta.url));
	const destination = fileURLToPath(
		new URL(`../../web/public/seed-preview/${folder}/`, import.meta.url),
	);
	const source = existsSync(originalSource) ? originalSource : destination;
	await mkdir(destination, { recursive: true });
	const files = (await readdir(source))
		.filter((name) => /\.(jpg|jpeg|png|webp|avif)$/i.test(name))
		.sort();
	assert(files.length, `No images found in ${source}`);
	return Promise.all(
		files.map(async (file) => {
			const name = `${file.replace(/\.[^.]+$/, '')}.webp`;
			if (source !== destination)
				await sharp(`${source}/${file}`)
					.rotate()
					.resize({ width: folder === 'sports' ? 1200 : 256, withoutEnlargement: true })
					.webp({ quality: 82 })
					.toFile(`${destination}/${name}`);
			return new URL(`/seed-preview/${folder}/${name}`, origin).href;
		}),
	);
}
const courtTypes = [
	{
		name: 'Society',
		sport: 'soccer',
		photos: [8, 11],
		price: 18000,
		description:
			'Gramado sintético, iluminação LED e vestiários. Ideal para partidas de futebol society.',
	},
	{
		name: 'Vôlei de areia',
		sport: 'volley',
		photos: [1, 7],
		price: 9000,
		description: 'Areia tratada, rede ajustável e iluminação para jogar até a noite.',
	},
	{
		name: 'Basquete',
		sport: 'basketball',
		photos: [14, 15, 9, 13],
		price: 11000,
		description: 'Piso demarcado, tabelas oficiais e espaço para treinos e partidas em equipe.',
	},
	{
		name: 'Tênis',
		sport: 'tennis',
		photos: [12],
		price: 14000,
		description: 'Quadra rápida com iluminação, bancos e equipamentos de apoio.',
	},
];
const comments = [
	'Quadra bem cuidada e iluminação excelente. Nossa turma já marcou o próximo jogo!',
	'Equipe atenciosa e reserva sem complicação. Chegamos e estava tudo pronto.',
	'Estrutura muito boa, vestiários limpos e fácil acesso. Recomendo.',
	'Ótimo espaço para jogar com os amigos. O piso está em boas condições.',
	'Gostamos bastante da estrutura. Só faltou mais uma opção de horário à noite.',
	'Local organizado e bom custo-benefício. Vamos voltar no próximo fim de semana.',
	'A iluminação ajudou muito no jogo da noite. Atendimento rápido e cordial.',
	'Boa quadra e localização prática. O estacionamento estava um pouco cheio.',
];
async function main() {
	assert(process.env.DATABASE_URL, 'DATABASE_URL is required.');
	const ownerBefore = await db.user.findUniqueOrThrow({ where: { id: ownerId } });
	const [sportsImages, avatars, orgAvatars] = await Promise.all([
		prepareImages('sports'),
		prepareImages('avatar'),
		prepareImages('org-avatars'),
	]);
	assert(sportsImages.length >= 16, 'Expected the supplied collection of 16 sports photos.');
	const report = await db.$transaction(
		async (tx) => {
			if (process.argv.includes('--reset')) {
				const previous = await tx.organization.findMany({
					where: { ownerId },
					include: {
						members: true,
						invites: true,
						courts: {
							include: {
								images: true,
								openingHours: true,
								sports: true,
								reviews: true,
								bookings: true,
							},
						},
					},
				});
				const backupDirectory = fileURLToPath(
					new URL('../node_modules/.cache/preview-backups/', import.meta.url),
				);
				await mkdir(backupDirectory, { recursive: true });
				const backupPath = `${backupDirectory}/organizations-${Date.now()}.json`;
				await writeFile(backupPath, JSON.stringify(previous, null, 2));
				console.log(`Organization backup: ${backupPath}`);
				const organizationIds = previous.map((org) => org.id);
				const courtIds = previous.flatMap((org) => org.courts.map((court) => court.id));
				await tx.booking.deleteMany({ where: { courtId: { in: courtIds } } });
				await tx.review.deleteMany({ where: { courtId: { in: courtIds } } });
				await tx.court.updateMany({
					where: { id: { in: courtIds } },
					data: { coverImageId: null },
				});
				await tx.image.deleteMany({ where: { courtId: { in: courtIds } } });
				await tx.court.deleteMany({ where: { id: { in: courtIds } } });
				await tx.invite.deleteMany({ where: { organizationId: { in: organizationIds } } });
				await tx.member.deleteMany({ where: { organizationId: { in: organizationIds } } });
				await tx.organization.deleteMany({ where: { id: { in: organizationIds } } });
			}
			for (const sport of [
				{ id: 'soccer', name: 'Soccer', slug: 'soccer' },
				{ id: 'volley', name: 'Volley', slug: 'volley' },
				{ id: 'basketball', name: 'Basketball', slug: 'basketball' },
				{ id: 'tennis', name: 'Tennis', slug: 'tennis' },
			])
				await tx.sport.upsert({ where: { slug: sport.slug }, update: {}, create: sport });
			const sportIds = new Map((await tx.sport.findMany()).map((sport) => [sport.slug, sport.id]));
			const userIds = [ownerId];
			for (let index = 0; index < 48; index++) {
				const userId = id(`user:${index}`);
				const firstName = faker.person.firstName();
				const lastName = faker.person.lastName();
				await tx.user.upsert({
					where: { id: userId },
					update: {},
					create: {
						id: userId,
						name: `${firstName} ${lastName}`,
						email: faker.internet
							.email({ firstName, lastName, provider: 'example.com' })
							.toLowerCase()
							.replace('@', `.preview${index}@`),
						avatarUrl: avatars[index % avatars.length],
						createdAt: today.subtract(90 + index, 'day').toDate(),
					},
				});
				userIds.push(userId);
			}
			const organizations = [];
			for (const [index, name] of ['Arena Aurora', 'Clube Horizonte'].entries()) {
				organizations.push(
					await tx.organization.upsert({
						where: { id: id(`org:${index}`) },
						update: {},
						create: {
							id: id(`org:${index}`),
							name,
							slug: ['arena-aurora', 'clube-horizonte'][index],
							ownerId,
							avatarUrl: orgAvatars[index % orgAvatars.length],
							createdAt: today.subtract(120 - index * 15, 'day').toDate(),
						},
					}),
				);
			}
			const courtLayouts = [
				[0, 2, 1, 3, 2, 0, 1, 2],
				[2, 1, 2, 0, 1, 3, 0, 2],
			];
			const photoUsage = new Map<string, number>();
			const coverOffsets = new Map<string, number>();
			// Allocate covers in discovery order so the first page uses all eight different photos.
			for (let index = 0; index < 8; index++) {
				for (let orgIndex = 0; orgIndex < 2; orgIndex++) {
					const sport = courtTypes[courtLayouts[orgIndex][index]].sport;
					const usage = photoUsage.get(sport) ?? 0;
					coverOffsets.set(`${orgIndex}:${index}`, usage);
					photoUsage.set(sport, usage + 1);
				}
			}
			// Respect the customer's daily limit, including reservations outside this seed.
			const occupiedDays = new Set(
				(
					await tx.booking.findMany({
						where: {
							userId: { in: userIds },
							status: { in: ['CONFIRMED', 'COMPLETED', 'PENDING'] },
						},
					})
				).map(
					(booking) =>
						`${booking.userId}:${dayjs(booking.startsAt).tz('America/Sao_Paulo').format('YYYY-MM-DD')}`,
				),
			);
			const courtIds: string[] = [];
			let bookingsAdded = 0;
			let reviewsAdded = 0;
			for (const [orgIndex, org] of organizations.entries()) {
				await tx.member.upsert({
					where: { organizationId_userId: { organizationId: org.id, userId: ownerId } },
					update: {},
					create: {
						id: id(`member:${org.id}:owner`),
						organizationId: org.id,
						userId: ownerId,
						role: 'OWNER',
					},
				});
				for (let index = 0; index < 14; index++) {
					const userId = userIds[1 + ((index + orgIndex * 7) % 48)];
					await tx.member.upsert({
						where: { organizationId_userId: { organizationId: org.id, userId } },
						update: {},
						create: {
							id: id(`member:${org.id}:${userId}`),
							organizationId: org.id,
							userId,
							role: 'MEMBER',
							createdAt: today.subtract(60 - index * 3, 'day').toDate(),
						},
					});
				}
				for (let index = 0; index < 8; index++) {
					const kind = courtTypes[courtLayouts[orgIndex][index]];
					const usage = coverOffsets.get(`${orgIndex}:${index}`) ?? 0;
					const photos = [
						...kind.photos.slice(usage % kind.photos.length),
						...kind.photos.slice(0, usage % kind.photos.length),
					];
					const sportId = sportIds.get(kind.sport);
					assert(sportId, `Sport not found: ${kind.sport}`);
					const courtId = id(`court:${org.id}:${index}`);
					courtIds.push(courtId);
					const status: CourtStatus =
						index === 6
							? 'PAUSED'
							: index === 7
								? orgIndex === 0
									? 'IN_MAINTENANCE'
									: 'PENDING'
								: 'ONLINE';
					const court = await tx.court.upsert({
						where: { id: courtId },
						update: {},
						create: {
							id: courtId,
							organizationId: org.id,
							name: `${kind.name} ${['Aurora', 'Mirante', 'Brisa', 'Ipê', 'Alameda', 'Pinheiros', 'Sunset', 'Coberta', 'Horizonte', 'Jardim', 'Solar', 'Vista', 'Parque', 'Lago', 'Bosque', 'Central'][orgIndex * 8 + index]}`,
							description: kind.description,
							status,
							address: `${['Rua Harmonia, 580, Vila Madalena', 'Av. República do Líbano, 1260, Moema', 'Rua Borges Lagoa, 340, Vila Mariana', 'Av. Sabiá, 210, Moema'][orgIndex % 4]} — São Paulo, SP`,
							latitude: -23.55 - orgIndex * 0.012 - index * 0.0004,
							longitude: -46.65 - orgIndex * 0.008 - index * 0.0003,
							pricePerHour: kind.price + faker.number.int({ min: 0, max: 5 }) * 1000,
							rating: 0,
							reviewsCount: 0,
							createdAt: today.subtract(80 + index * 2 + orgIndex, 'day').toDate(),
						},
					});
					for (const [photoIndex, sourceIndex] of photos.entries()) {
						const imageId = id(`image:${courtId}:${photoIndex}`);
						await tx.image.upsert({
							where: { id: imageId },
							update: {},
							create: {
								id: imageId,
								courtId,
								title: `${court.name} · ${photoIndex + 1}`,
								url: sportsImages[sourceIndex],
							},
						});
						if (photoIndex === 0 && !court.coverImageId)
							await tx.court.update({ where: { id: courtId }, data: { coverImageId: imageId } });
					}
					await tx.courtSport.upsert({
						where: { courtId_sportId: { courtId, sportId } },
						update: {},
						create: { courtId, sportId },
					});
					for (let weekDay = 0; weekDay < 7; weekDay++)
						await tx.courtOpeningHour.upsert({
							where: { courtId_weekDay: { courtId, weekDay } },
							update: {},
							create: {
								id: id(`hours:${courtId}:${weekDay}`),
								courtId,
								weekDay,
								opensAtInMinutes: 7 * 60,
								closesAtInMinutes: 23 * 60,
							},
						});
					if (court.status !== 'ONLINE') continue;
					const completed: { userId: string; endsAt: Date }[] = [];
					const existingBookings = await tx.booking.findMany({ where: { courtId } });
					for (let dayOffset = -40; dayOffset <= 20; dayOffset++) {
						faker.seed(
							Number.parseInt(
								createHash('sha256').update(`${courtId}:${dayOffset}`).digest('hex').slice(0, 8),
								16,
							),
						);
						if (faker.number.float() > 0.68 && dayOffset !== 0) continue;
						const startsAt = today
							.add(dayOffset, 'day')
							.hour([9, 13, 18, 20][(index + dayOffset + 44) % 4])
							.toDate();
						const endsAt = new Date(startsAt.getTime() + (index % 3 === 0 ? 2 : 1) * hour);
						const bookingId = id(
							`booking:${courtId}:${dayjs(startsAt).tz('America/Sao_Paulo').format('YYYY-MM-DD')}`,
						);
						const existing = existingBookings.find((booking) => booking.id === bookingId);
						if (existing) {
							if (existing.status === 'COMPLETED')
								completed.push({ userId: existing.userId, endsAt: existing.endsAt });
							continue;
						}
						if (
							existingBookings.some(
								(booking) =>
									booking.status !== 'CANCELLED' &&
									booking.startsAt < endsAt &&
									booking.endsAt > startsAt,
							)
						)
							continue;
						const dateKey = dayjs(startsAt).tz('America/Sao_Paulo').format('YYYY-MM-DD');
						// Spread the real user's bookings across dates and organizations.
						const candidates = faker.helpers.shuffle([...userIds]);
						if ((dayOffset + 42) % 4 === orgIndex && index === 0) candidates.unshift(ownerId);
						const userId = candidates.find(
							(candidate) => !occupiedDays.has(`${candidate}:${dateKey}`),
						);
						if (!userId) continue;
						const status: BookingStatus =
							faker.number.float() < 0.14 ? 'CANCELLED' : endsAt < now ? 'COMPLETED' : 'CONFIRMED';
						const createdAt = new Date(
							Math.min(
								startsAt.getTime() - (1 + (index % 5)) * 24 * hour,
								now.getTime() - index * hour,
							),
						);
						await tx.booking.create({
							data: {
								id: bookingId,
								courtId,
								userId,
								startsAt,
								endsAt,
								status,
								price: court.pricePerHour * ((endsAt.getTime() - startsAt.getTime()) / hour),
								createdAt,
								canceledAt:
									status === 'CANCELLED' ? new Date(createdAt.getTime() + hour / 2) : null,
							},
						});
						bookingsAdded++;
						if (status !== 'CANCELLED') occupiedDays.add(`${userId}:${dateKey}`);
						if (status === 'COMPLETED') completed.push({ userId, endsAt });
					}
					const reviewed = new Set<string>();
					for (const booking of completed.reverse()) {
						if (reviewed.has(booking.userId)) continue;
						reviewed.add(booking.userId);
						const reviewId = id(`review:${courtId}:${booking.userId}`);
						if (!(await tx.review.findUnique({ where: { id: reviewId } }))) {
							await tx.review.create({
								data: {
									id: reviewId,
									courtId,
									authorId: booking.userId,
									rating: faker.helpers.arrayElement([3, 4, 4, 5, 5, 5]),
									comment: faker.helpers.arrayElement(comments),
									createdAt: new Date(Math.min(booking.endsAt.getTime() + hour, now.getTime())),
								},
							});
							reviewsAdded++;
						}
						if (reviewed.size >= 7) break;
					}
					const aggregate = await tx.review.aggregate({
						where: { courtId },
						_avg: { rating: true },
						_count: true,
					});
					await tx.court.update({
						where: { id: courtId },
						data: { rating: aggregate._avg.rating ?? 0, reviewsCount: aggregate._count },
					});
				}
			}
			assert.deepEqual(
				await tx.user.findUniqueOrThrow({ where: { id: ownerId } }),
				ownerBefore,
				'The original user must remain unchanged.',
			);
			return {
				organizations: organizations.map(({ name, slug }) => ({ name, slug })),
				demoUsers: 48,
				demoCourts: courtIds.length,
				bookingsAdded,
				reviewsAdded,
				bookings: await tx.booking.count({ where: { courtId: { in: courtIds } } }),
				reviews: await tx.review.count({ where: { courtId: { in: courtIds } } }),
				ownerBookings: await tx.booking.count({ where: { userId: ownerId } }),
				assetOrigin: origin.origin,
				originalUserPreserved: true,
			};
		},
		{ timeout: 120_000, maxWait: 10_000 },
	);
	console.log(JSON.stringify(report, null, 2));
}
try {
	await main();
} finally {
	await db.$disconnect();
}
