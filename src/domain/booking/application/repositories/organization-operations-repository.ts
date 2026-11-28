import type { BookingStatus } from '../../enterprise/entities/booking';
import type { CourtStatus } from '../../enterprise/entities/court';

export interface OrganizationCounts {
	membersCount: number;
	courtsCount: number;
	courtsByStatus: Record<CourtStatus, number>;
}

export interface OrganizationSummary {
	bookingsByStatus: Record<BookingStatus, number>;
	bookingsSeries: { date: string; count: number }[];
}

export interface OrganizationOperationsRepository {
	counts(organizationId: string): Promise<OrganizationCounts>;
	summary(
		organizationId: string,
		from: Date,
		to: Date,
		courtId?: string,
	): Promise<OrganizationSummary>;
	bookingDetails(
		bookingId: string,
		organizationId: string,
	): Promise<{
		booking: import('../../enterprise/entities/booking').Booking;
		court: { id: string; name: string };
		customer: { id: string; email: string };
	} | null>;
}
