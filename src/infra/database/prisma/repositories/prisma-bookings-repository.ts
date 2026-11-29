import { Prisma } from 'generated/prisma/client';
import { Cash } from '@/core/shared/value-objects/cash';
import type { PaginationInput } from '@/core/types/pagination';
import type {
	BookingCreationConstraints,
	BookingCreationResult,
	BookingsRepository,
	ListOrganizationBookingsFilters,
	ListUserBookingsFilters,
} from '@/domain/booking/application/repositories/bookings-repository';
import type { Booking, BookingStatus } from '@/domain/booking/enterprise/entities/booking';
import {
	bookingDay,
	isWithinOpeningHours,
} from '@/domain/booking/enterprise/services/booking-schedule';
import { PrismaBookingMapper } from '../mappers/booking/prisma-booking-mapper';
import { PrismaBookingWithCourtMapper } from '../mappers/booking/vo/prisma-booking-with-court-mapper';
import { PrismaOrganizationBookingMapper } from '../mappers/booking/vo/prisma-organization-booking-mapper';
import { prisma } from '../prisma';

const bookingOrderBy: Prisma.BookingOrderByWithRelationInput[] = [
	{ createdAt: 'desc' },
	{ id: 'desc' },
];

export class PrismaBookingsRepository implements BookingsRepository {
	async create(
		booking: Booking,
		constraints?: BookingCreationConstraints,
	): Promise<BookingCreationResult> {
		return prisma.$transaction(async (transaction) => {
			await transaction.$queryRaw(
				Prisma.sql`SELECT id FROM courts WHERE id = ${booking.courtId.toString()} FOR UPDATE`,
			);
			await transaction.$queryRaw(
				Prisma.sql`SELECT id FROM users WHERE id = ${booking.customerId.toString()} FOR UPDATE`,
			);

			if (constraints) {
				const court = await transaction.court.findUnique({
					where: { id: booking.courtId.toString() },
					include: { openingHours: true },
				});
				if (!court || court.status !== 'ONLINE') return { status: 'COURT_UNAVAILABLE' };
				const hours = court.openingHours.find(
					(item) => item.weekDay === bookingDay(booking.startsAt).day(),
				);
				if (
					!hours ||
					!isWithinOpeningHours(
						booking.startsAt,
						booking.endsAt,
						hours.opensAtInMinutes,
						hours.closesAtInMinutes,
					)
				) {
					return { status: 'INVALID_SCHEDULE' };
				}
				booking.price = Cash.fromCents(
					court.pricePerHour * ((booking.endsAt.getTime() - booking.startsAt.getTime()) / 3600000),
				);
				const activeBookingWhere: Prisma.BookingWhereInput = {
					OR: [{ status: 'CONFIRMED' }, { status: 'PENDING', expiresAt: { gt: constraints.now } }],
				};

				const [courtConflict, customerBooking] = await Promise.all([
					transaction.booking.findFirst({
						where: {
							AND: [activeBookingWhere],
							courtId: booking.courtId.toString(),
							startsAt: { lt: booking.endsAt },
							endsAt: { gt: booking.startsAt },
						},
						select: { id: true },
					}),
					transaction.booking.findFirst({
						where: {
							AND: [activeBookingWhere],
							userId: booking.customerId.toString(),
							startsAt: { lt: constraints.dayEndsAt },
							endsAt: { gt: constraints.dayStartsAt },
						},
						select: { id: true },
					}),
				]);

				if (courtConflict) return { status: 'COURT_CONFLICT' };
				if (customerBooking) return { status: 'CUSTOMER_DAILY_LIMIT' };
			}

			await transaction.booking.create({ data: PrismaBookingMapper.toPrisma(booking) });

			return { status: 'CREATED' };
		});
	}

	async findById(bookingId: string) {
		const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
		return booking ? PrismaBookingMapper.toDomain(booking) : null;
	}

	async findByIdWithCourt(bookingId: string) {
		const booking = await prisma.booking.findUnique({
			where: { id: bookingId },
			include: {
				court: {
					select: { id: true, name: true, address: true, coverImage: true },
				},
			},
		});

		return booking ? PrismaBookingWithCourtMapper.toDomain(booking) : null;
	}

	async listByOrganizationId(
		organizationId: string,
		{ dateRange, status }: ListOrganizationBookingsFilters,
		{ page, limit }: PaginationInput,
	) {
		const where: Prisma.BookingWhereInput = {
			court: { organizationId },
			status,
			startsAt: dateRange
				? {
						gte: dateRange.from,
						lte: dateRange.to,
					}
				: undefined,
		};
		const [bookings, total] = await Promise.all([
			prisma.booking.findMany({
				where,
				include: {
					court: { select: { id: true, name: true } },
					user: { select: { id: true, email: true } },
				},
				orderBy: bookingOrderBy,
				skip: (page - 1) * limit,
				take: limit,
			}),
			prisma.booking.count({ where }),
		]);

		return {
			data: bookings.map((booking) => PrismaOrganizationBookingMapper.toDomain(booking)),
			meta: { page, limit, total },
		};
	}

	async listByUserId(
		userId: string,
		{ dateRange, status }: ListUserBookingsFilters,
		{ page, limit }: PaginationInput,
	) {
		const where: Prisma.BookingWhereInput = {
			userId,
			status,
			startsAt: dateRange
				? {
						gte: dateRange.from,
						lte: dateRange.to,
					}
				: undefined,
		};
		const [bookings, total] = await Promise.all([
			prisma.booking.findMany({
				where,
				include: {
					court: {
						select: { id: true, name: true, address: true, coverImage: true },
					},
				},
				orderBy: bookingOrderBy,
				skip: (page - 1) * limit,
				take: limit,
			}),
			prisma.booking.count({ where }),
		]);

		return {
			data: bookings.map((booking) => PrismaBookingWithCourtMapper.toDomain(booking)),
			meta: { page, limit, total },
		};
	}

	async findManyByCourtIdBetweenDates(
		courtId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses: BookingStatus[],
	) {
		return this.findManyBetweenDates({ courtId }, range, statuses);
	}

	async findManyByCustomerIdBetweenDates(
		customerId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses: BookingStatus[],
	) {
		return this.findManyBetweenDates({ userId: customerId }, range, statuses);
	}

	async save(booking: Booking) {
		await prisma.booking.update({
			where: { id: booking.id.toString() },
			data: PrismaBookingMapper.toPrisma(booking),
		});
	}

	async saveIfStatus(booking: Booking, expectedStatus: BookingStatus) {
		const result = await prisma.booking.updateMany({
			where: { id: booking.id.toString(), status: expectedStatus },
			data: {
				status: booking.status,
				canceledAt: booking.cancelledAt,
				updatedAt: booking.updatedAt,
			},
		});
		return result.count === 1;
	}

	private async findManyBetweenDates(
		owner: Pick<Prisma.BookingWhereInput, 'courtId' | 'userId'>,
		range: { startsAt: Date; endsAt: Date },
		statuses: BookingStatus[],
	) {
		const bookings = await prisma.booking.findMany({
			where: {
				...owner,
				status: { in: statuses },
				startsAt: { lt: range.endsAt },
				endsAt: { gt: range.startsAt },
			},
			orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
		});

		return bookings.map(PrismaBookingMapper.toDomain);
	}
}
