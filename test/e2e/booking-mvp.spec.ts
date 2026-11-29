import { randomUUID } from 'node:crypto';
import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { Cash } from '@/core/shared/value-objects/cash';
import { Booking } from '@/domain/booking/enterprise/entities/booking';
import { CourtImage } from '@/domain/booking/enterprise/entities/court-image';
import { CourtImagesList } from '@/domain/booking/enterprise/entities/court-images-list';
import { bookingDay } from '@/domain/booking/enterprise/services/booking-schedule';
import { prisma } from '@/infra/database/prisma/prisma';
import { PrismaBookingsRepository } from '@/infra/database/prisma/repositories/prisma-bookings-repository';
import { PrismaCourtsRepository } from '@/infra/database/prisma/repositories/prisma-courts-repository';
import { app } from '@/infra/http/app';

const ownerId = randomUUID();
const memberId = randomUUID();
const billingId = randomUUID();
const customerId = randomUUID();
const outsiderId = randomUUID();
const organizationId = randomUUID();
const courtId = randomUUID();
const foreignCourtId = randomUUID();
const foreignOrganizationId = randomUUID();
const foreignSlug = `foreign-${randomUUID()}`;
const coverId = randomUUID();
const slug = `mvp-${randomUUID()}`;
const day = bookingDay(new Date()).add(2, 'day');
const startsAt = day.add(10, 'hour').toDate();
const endsAt = day.add(11, 'hour').toDate();
const payload = { startDate: startsAt.toISOString(), endDate: endsAt.toISOString() };
const organizationUrl = `/api/organizations/${slug}`;
let token: (id: string) => { authorization: string };

beforeAll(async () => {
	await app.ready();
	token = (id) => ({ authorization: `Bearer ${app.jwt.sign({ sub: id })}` });
	for (const id of [ownerId, memberId, billingId, customerId, outsiderId]) {
		await prisma.user.create({ data: { id, email: `${id}@example.com`, name: id } });
	}
	await prisma.organization.create({
		data: {
			id: organizationId,
			slug,
			name: 'MVP',
			ownerId,
			members: {
				create: [
					{ userId: ownerId, role: 'OWNER' },
					{ userId: memberId, role: 'MEMBER' },
					{ userId: billingId, role: 'BILLING' },
				],
			},
		},
	});
	await prisma.image.create({
		data: { id: coverId, title: 'cover', url: 'https://example.com/cover.jpg' },
	});
	await prisma.organization.create({
		data: { id: foreignOrganizationId, slug: foreignSlug, name: 'Foreign', ownerId: outsiderId },
	});
	await prisma.court.create({
		data: {
			id: foreignCourtId,
			organizationId: foreignOrganizationId,
			name: 'Foreign court',
			address: 'Other street',
			latitude: -23,
			longitude: -46,
			pricePerHour: 5000,
			rating: 0,
			reviewsCount: 0,
			status: 'ONLINE',
			openingHours: {
				create: Array.from({ length: 7 }, (_, weekDay) => ({
					weekDay,
					opensAtInMinutes: 480,
					closesAtInMinutes: 1320,
				})),
			},
		},
	});

	await prisma.court.create({
		data: {
			id: courtId,
			organizationId,
			coverImageId: coverId,
			name: 'MVP court',
			address: 'Test street',
			latitude: -23,
			longitude: -46,
			pricePerHour: 5000,
			rating: 0,
			reviewsCount: 0,
			status: 'ONLINE',
			openingHours: {
				create: Array.from({ length: 7 }, (_, weekDay) => ({
					weekDay,
					opensAtInMinutes: 480,
					closesAtInMinutes: 1320,
				})),
			},
		},
	});
});

beforeEach(async () => {
	await prisma.booking.deleteMany({ where: { courtId: { in: [courtId, foreignCourtId] } } });
	await prisma.court.update({
		where: { id: courtId },
		data: { status: 'ONLINE', pricePerHour: 5000 },
	});
});

afterAll(async () => {
	await app.close();
	await prisma.$disconnect();
});

async function createBooking(userId = customerId) {
	const response = await app.inject({
		method: 'POST',
		url: `/api/courts/${courtId}/bookings`,
		headers: token(userId),
		payload,
	});
	expect(response.statusCode, response.body).toBe(201);
	return response.json().bookingId as string;
}

it('rejects absent/invalid auth and isolates organization reads and mutations', async () => {
	for (const headers of [{}, { authorization: 'Bearer invalid' }])
		expect((await app.inject({ url: organizationUrl, headers })).statusCode).toBe(401);
	for (const id of [ownerId, memberId, billingId])
		expect((await app.inject({ url: organizationUrl, headers: token(id) })).statusCode).toBe(200);
	expect((await app.inject({ url: organizationUrl, headers: token(outsiderId) })).statusCode).toBe(
		403,
	);
	for (const id of [memberId, billingId, outsiderId]) {
		expect(
			(
				await app.inject({
					method: 'PATCH',
					url: `${organizationUrl}/courts/${courtId}/status`,
					headers: token(id),
					payload: { status: 'PAUSED' },
				})
			).statusCode,
		).toBe(403);
	}
	expect((await app.inject({ method: 'POST', url: '/api/images' })).statusCode).toBe(401);
});

it('creates confirmed bookings without expiration and isolates customer details', async () => {
	const id = await createBooking();
	const booking = await prisma.booking.findUniqueOrThrow({ where: { id } });
	expect(booking.status).toBe('CONFIRMED');
	expect(booking.expiresAt).toBeNull();
	expect(booking.price).toBe(5000);
	expect(
		(await app.inject({ url: `/api/bookings/${id}`, headers: token(outsiderId) })).statusCode,
	).toBe(404);
	const detail = await app.inject({ url: `/api/bookings/${id}`, headers: token(customerId) });
	expect(detail.statusCode, detail.body).toBe(200);
	expect(detail.json().booking.booking.isExpired).toBe(false);
	expect(
		(await app.inject({ url: `${organizationUrl}/bookings/${id}`, headers: token(memberId) }))
			.statusCode,
	).toBe(200);
	await prisma.booking.update({
		where: { id },
		data: { createdAt: new Date(Date.now() - 3600000) },
	});
	const slots = await app.inject({
		url: `/api/courts/${courtId}/time-slots/${day.format('YYYY-MM-DD')}`,
	});
	expect(
		slots.json().timeSlots.find((slot: { time: string }) => slot.time === startsAt.toISOString())
			.available,
	).toBe(false);
});

it('serializes concurrent court conflicts and customer daily limits', async () => {
	const responses = await Promise.all(
		[customerId, outsiderId].map((id) =>
			app.inject({
				method: 'POST',
				url: `/api/courts/${courtId}/bookings`,
				headers: token(id),
				payload,
			}),
		),
	);
	expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 409]);
	await prisma.booking.deleteMany({ where: { courtId } });
	const ranges = [
		payload,
		{ startDate: day.add(12, 'hour').toISOString(), endDate: day.add(13, 'hour').toISOString() },
	];
	const sameCustomer = await Promise.all(
		ranges.map((range, index) =>
			app.inject({
				method: 'POST',
				url: `/api/courts/${index ? foreignCourtId : courtId}/bookings`,
				headers: token(customerId),
				payload: range,
			}),
		),
	);
	expect(sameCustomer.map((response) => response.statusCode).sort()).toEqual([201, 409]);
});

it('cancels idempotently, retains timestamp and releases the slot', async () => {
	const id = await createBooking();
	const request = {
		method: 'PATCH' as const,
		url: `/api/bookings/${id}/cancel`,
		headers: token(customerId),
	};
	expect((await app.inject(request)).statusCode).toBe(204);
	const first = await prisma.booking.findUniqueOrThrow({ where: { id } });
	expect((await app.inject(request)).statusCode).toBe(204);
	expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).canceledAt).toEqual(
		first.canceledAt,
	);
	await createBooking(outsiderId);
});

it('enforces completion deadlines and prevents conflicting final state changes', async () => {
	const id = await createBooking();
	const complete = {
		method: 'PATCH' as const,
		url: `${organizationUrl}/bookings/${id}/complete`,
		headers: token(ownerId),
	};
	expect((await app.inject(complete)).statusCode).toBe(409);
	await prisma.booking.update({
		where: { id },
		data: { startsAt: new Date(Date.now() - 7200000), endsAt: new Date(Date.now() - 3600000) },
	});
	const responses = await Promise.all([
		app.inject(complete),
		app.inject({
			method: 'PATCH',
			url: `${organizationUrl}/bookings/${id}/cancel`,
			headers: token(ownerId),
		}),
	]);
	expect(responses.map((response) => response.statusCode).sort()).toEqual([204, 409]);
	expect((await app.inject(complete)).statusCode).toBe(204);
	expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('COMPLETED');
});

it('lets the owner cancel during use, but customer cannot cancel after start', async () => {
	const id = await createBooking();
	await prisma.booking.update({
		where: { id },
		data: { startsAt: new Date(Date.now() - 60000), endsAt: new Date(Date.now() + 60000) },
	});
	expect(
		(
			await app.inject({
				method: 'PATCH',
				url: `/api/bookings/${id}/cancel`,
				headers: token(customerId),
			})
		).statusCode,
	).toBe(409);
	expect(
		(
			await app.inject({
				method: 'PATCH',
				url: `${organizationUrl}/bookings/${id}/cancel`,
				headers: token(ownerId),
			})
		).statusCode,
	).toBe(204);
});

it('preserves legacy pending bookings and only blocks before expiration', async () => {
	const legacy = await prisma.booking.create({
		data: {
			courtId,
			userId: customerId,
			startsAt,
			endsAt,
			price: 5000,
			status: 'PENDING',
			expiresAt: new Date(Date.now() + 60000),
		},
	});
	expect(
		(
			await app.inject({
				method: 'POST',
				url: `/api/courts/${courtId}/bookings`,
				headers: token(outsiderId),
				payload,
			})
		).statusCode,
	).toBe(409);
	await prisma.booking.update({
		where: { id: legacy.id },
		data: { expiresAt: new Date(Date.now() - 60000) },
	});
	await createBooking(outsiderId);
	const detail = await app.inject({
		url: `/api/bookings/${legacy.id}`,
		headers: token(customerId),
	});
	expect(detail.json().booking.booking.isExpired).toBe(true);
	expect((await prisma.booking.findUniqueOrThrow({ where: { id: legacy.id } })).status).toBe(
		'PENDING',
	);
});

it('edits partially, preserves historical price and pauses without deleting bookings', async () => {
	const id = await createBooking();
	const edit = await app.inject({
		method: 'PUT',
		url: `${organizationUrl}/courts/${courtId}`,
		headers: token(ownerId),
		payload: { pricePerHour: 9000, description: null },
	});
	expect(edit.statusCode, edit.body).toBe(204);
	expect(await prisma.courtOpeningHour.count({ where: { courtId } })).toBe(7);
	expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).price).toBe(5000);
	expect(
		(
			await app.inject({
				method: 'PATCH',
				url: `${organizationUrl}/courts/${courtId}/status`,
				headers: token(ownerId),
				payload: { status: 'PAUSED' },
			})
		).statusCode,
	).toBe(204);
	expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('CONFIRMED');
	expect(
		(
			await app.inject({
				method: 'POST',
				url: `/api/courts/${courtId}/bookings`,
				headers: token(outsiderId),
				payload,
			})
		).statusCode,
	).toBe(409);
});

it('returns full editing data, real totals and zero-filled summary', async () => {
	const response = await app.inject({
		url: `${organizationUrl}/courts/${courtId}`,
		headers: token(ownerId),
	});
	expect(response.statusCode, response.body).toBe(200);
	expect(response.json().court.openingHours).toHaveLength(7);
	const counts = await app.inject({ url: organizationUrl, headers: token(memberId) });
	expect(counts.json().courtsByStatus.ONLINE).toBe(1);
	const summary = await app.inject({
		url: `${organizationUrl}/summary?period=7_days`,
		headers: token(memberId),
	});
	expect(summary.statusCode, summary.body).toBe(200);
	expect(summary.json().bookingsSeries).toHaveLength(7);
	expect(summary.json().bookingsSeries.every((row: { count: number }) => row.count === 0)).toBe(
		true,
	);
});

it('rejects invalid input, inaccessible court IDs and incomplete opening hours', async () => {
	for (const data of [
		{ opensAtInMinutes: 480 },
		{ pricePerHour: -1 },
		{ weekDays: [1, 1], opensAtInMinutes: 480, closesAtInMinutes: 1320 },
	]) {
		expect(
			(
				await app.inject({
					method: 'PUT',
					url: `${organizationUrl}/courts/${courtId}`,
					headers: token(ownerId),
					payload: data,
				})
			).statusCode,
		).toBe(400);
	}
	expect(
		(
			await app.inject({
				url: `${organizationUrl}/courts/${foreignCourtId}`,
				headers: token(ownerId),
			})
		).statusCode,
	).toBe(404);
	expect(
		(await app.inject({ url: `/api/courts/${courtId}/time-slots/2026-02-30` })).statusCode,
	).toBe(400);
	expect(
		(
			await app.inject({
				url: `${organizationUrl}/bookings?dateFrom=2026-12-01&dateTo=2026-11-01`,
				headers: token(ownerId),
			})
		).statusCode,
	).toBe(400);
});

it('creates, publishes and edits courts with valid image references', async () => {
	const image = await prisma.image.create({
		data: { title: 'new cover', url: 'https://example.com/new.jpg' },
	});
	const input = {
		name: 'Created court',
		description: 'Description',
		address: 'Created street',
		latitude: -23.5,
		longitude: -46.6,
		pricePerHour: 4000,
		coverImageId: image.id,
		imagesIds: [image.id],
		weekDays: [0, 1, 2, 3, 4, 5, 6],
		opensAtInMinutes: 480,
		closesAtInMinutes: 1320,
	};
	const create = await app.inject({
		method: 'POST',
		url: `${organizationUrl}/courts`,
		headers: token(ownerId),
		payload: input,
	});
	expect(create.statusCode, create.body).toBe(201);
	const court = await prisma.court.findFirstOrThrow({
		where: { organizationId, name: input.name },
	});
	expect(court.status).toBe('PENDING');
	try {
		expect(
			(
				await app.inject({
					method: 'PATCH',
					url: `${organizationUrl}/courts/${court.id}/status`,
					headers: token(ownerId),
					payload: { status: 'ONLINE' },
				})
			).statusCode,
		).toBe(204);
		const update = await app.inject({
			method: 'PUT',
			url: `${organizationUrl}/courts/${court.id}`,
			headers: token(ownerId),
			payload: {
				name: 'Edited',
				address: 'Edited street',
				latitude: -22,
				longitude: -45,
				description: null,
			},
		});
		expect(update.statusCode, update.body).toBe(204);
		const edited = await prisma.court.findUniqueOrThrow({ where: { id: court.id } });
		expect(edited.address).toBe('Edited street');
		expect(edited.description).toBeNull();
		expect(edited.coverImageId).toBe(image.id);
		const invalidImage = await app.inject({
			method: 'PUT',
			url: `${organizationUrl}/courts/${court.id}`,
			headers: token(ownerId),
			payload: { name: 'Must not persist', imagesIds: [coverId] },
		});
		expect(invalidImage.statusCode, invalidImage.body).toBe(400);
		expect((await prisma.court.findUniqueOrThrow({ where: { id: court.id } })).name).toBe('Edited');
	} finally {
		await prisma.courtOpeningHour.deleteMany({ where: { courtId: court.id } });
		await prisma.image.updateMany({ where: { courtId: court.id }, data: { courtId: null } });
		await prisma.court.delete({ where: { id: court.id } });
		await prisma.image.delete({ where: { id: image.id } });
	}
});

it('filters customer bookings by scheduled date rather than creation', async () => {
	const id = await createBooking();
	await prisma.booking.update({
		where: { id },
		data: { createdAt: new Date('2020-01-01T00:00:00Z') },
	});
	const response = await app.inject({
		url: `/api/bookings?dateFrom=${encodeURIComponent(day.toISOString())}&dateTo=${encodeURIComponent(day.add(1, 'day').toISOString())}`,
		headers: token(customerId),
	});
	expect(response.statusCode, response.body).toBe(200);
	expect(response.json().meta.total).toBe(1);
});

it('conditionally saves only one of two conflicting terminal updates', async () => {
	const id = await createBooking();
	const repository = new PrismaBookingsRepository();
	const cancelled = await repository.findById(id);
	const completed = await repository.findById(id);
	if (!cancelled || !completed) throw new Error('Missing test booking');
	cancelled.cancel(new Date());
	completed.complete(new Date());
	const outcomes = await Promise.all([
		repository.saveIfStatus(cancelled, 'CONFIRMED'),
		repository.saveIfStatus(completed, 'CONFIRMED'),
	]);
	expect(outcomes.filter(Boolean)).toHaveLength(1);
});

it('revalidates status, opening hours and current price inside booking transaction', async () => {
	const repository = new PrismaBookingsRepository();
	const make = () =>
		Booking.create({
			courtId: new UniqueEntityID(courtId),
			customerId: new UniqueEntityID(customerId),
			startsAt,
			endsAt,
			price: Cash.fromCents(5000),
		});
	const constraints = {
		dayStartsAt: day.toDate(),
		dayEndsAt: day.add(1, 'day').toDate(),
		now: new Date(),
	};
	await prisma.court.update({ where: { id: courtId }, data: { status: 'PAUSED' } });
	expect(await repository.create(make(), constraints)).toEqual({ status: 'COURT_UNAVAILABLE' });
	await prisma.court.update({
		where: { id: courtId },
		data: { status: 'ONLINE', pricePerHour: 7000 },
	});
	const booking = make();
	expect(await repository.create(booking, constraints)).toEqual({ status: 'CREATED' });
	expect(
		(await prisma.booking.findUniqueOrThrow({ where: { id: booking.id.toString() } })).price,
	).toBe(7000);
	await prisma.booking.deleteMany({ where: { courtId } });
	const key = { courtId_weekDay: { courtId, weekDay: day.day() } };
	try {
		await prisma.courtOpeningHour.update({ where: key, data: { closesAtInMinutes: 600 } });
		expect(await repository.create(make(), constraints)).toEqual({ status: 'INVALID_SCHEDULE' });
	} finally {
		await prisma.courtOpeningHour.update({ where: key, data: { closesAtInMinutes: 1320 } });
	}
});

it('rolls back all court changes when linking an invalid image fails', async () => {
	const repository = new PrismaCourtsRepository();
	const court = await repository.findById(courtId);
	if (!court) throw new Error('Missing test court');
	const originalName = court.name;
	court.name = 'Must roll back';
	court.images = new CourtImagesList([]);
	court.images.update([
		CourtImage.create({ courtId: court.id, imageId: new UniqueEntityID(randomUUID()) }),
	]);
	await expect(repository.saveWithOpeningHours(court, [])).rejects.toThrow();
	expect((await prisma.court.findUniqueOrThrow({ where: { id: courtId } })).name).toBe(
		originalName,
	);
	expect(await prisma.courtOpeningHour.count({ where: { courtId } })).toBe(7);
});

it('returns actual status with organization courts without changing public discovery', async () => {
	const response = await app.inject({
		method: 'GET',
		url: `${organizationUrl}/courts?page=1&limit=10`,
		headers: token(ownerId),
	});
	expect(response.statusCode).toBe(200);
	expect(
		response.json().data.find((court: { courtId: string }) => court.courtId === courtId).status,
	).toBe('ONLINE');
});

it('prevents removing or demoting the owner using common member operations', async () => {
	const owner = await prisma.member.findUniqueOrThrow({
		where: { organizationId_userId: { organizationId, userId: ownerId } },
	});
	expect(
		(
			await app.inject({
				method: 'DELETE',
				url: `${organizationUrl}/members/${owner.id}`,
				headers: token(ownerId),
			})
		).statusCode,
	).toBe(403);
	expect(
		(
			await app.inject({
				method: 'PATCH',
				url: `${organizationUrl}/members/${owner.id}/role`,
				headers: token(ownerId),
				payload: { role: 'MEMBER' },
			})
		).statusCode,
	).toBe(400);
	expect((await prisma.member.findUniqueOrThrow({ where: { id: owner.id } })).role).toBe('OWNER');
});

it('prevents removing a member through a different organization', async () => {
	const foreign = await prisma.member.create({
		data: { userId: outsiderId, organizationId: foreignOrganizationId, role: 'OWNER' },
	});
	expect(
		(
			await app.inject({
				method: 'DELETE',
				url: `${organizationUrl}/members/${foreign.id}`,
				headers: token(ownerId),
			})
		).statusCode,
	).toBe(404);
	expect(await prisma.member.findUnique({ where: { id: foreign.id } })).not.toBeNull();
});
