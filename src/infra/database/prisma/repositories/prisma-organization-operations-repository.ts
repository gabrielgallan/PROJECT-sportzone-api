import type { OrganizationOperationsRepository } from '@/domain/booking/application/repositories/organization-operations-repository';
import { bookingDay } from '@/domain/booking/enterprise/services/booking-schedule';
import { PrismaBookingMapper } from '../mappers/booking/prisma-booking-mapper';
import { prisma } from '../prisma';

export class PrismaOrganizationOperationsRepository implements OrganizationOperationsRepository {
	async counts(organizationId: string) {
		const [membersCount, groups] = await Promise.all([
			prisma.member.count({ where: { organizationId } }),
			prisma.court.groupBy({ by: ['status'], where: { organizationId }, _count: true }),
		]);
		const courtsByStatus = { ONLINE: 0, PAUSED: 0, PENDING: 0, IN_MAINTENANCE: 0 };
		for (const group of groups) courtsByStatus[group.status] = group._count;
		return {
			membersCount,
			courtsCount: Object.values(courtsByStatus).reduce((a, b) => a + b, 0),
			courtsByStatus,
		};
	}

	async summary(organizationId: string, from: Date, to: Date, courtId?: string) {
		const rows = await prisma.booking.findMany({
			where: {
				court: { organizationId },
				courtId,
				startsAt: { gte: from, lt: to },
				OR: [{ status: { not: 'PENDING' } }, { status: 'PENDING', expiresAt: { gt: new Date() } }],
			},
			select: { startsAt: true, status: true },
		});
		const bookingsByStatus = { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
		const dates = new Map<string, number>();
		for (let day = bookingDay(from); day.toDate() < to; day = day.add(1, 'day'))
			dates.set(day.format('YYYY-MM-DD'), 0);
		for (const row of rows) {
			bookingsByStatus[row.status]++;
			const date = bookingDay(row.startsAt).format('YYYY-MM-DD');
			dates.set(date, (dates.get(date) ?? 0) + 1);
		}
		return {
			bookingsByStatus,
			bookingsSeries: Array.from(dates, ([date, count]) => ({ date, count })),
		};
	}

	async bookingDetails(bookingId: string, organizationId: string) {
		const row = await prisma.booking.findFirst({
			where: { id: bookingId, court: { organizationId } },
			include: {
				court: { select: { id: true, name: true } },
				user: { select: { id: true, email: true } },
			},
		});
		return row
			? { booking: PrismaBookingMapper.toDomain(row), court: row.court, customer: row.user }
			: null;
	}
}
