import type { DateRange } from '@/core/types/date-range';
import type { PaginatedList, PaginationInput } from '@/core/types/pagination';
import type { Booking, BookingStatus } from '../../enterprise/entities/booking';
import type { BookingWithCourt } from '../../enterprise/entities/value-objects/booking-with-court';
import type { OrganizationBooking } from '../../enterprise/entities/value-objects/organization-booking';

export type BookingCreationResult =
	| { status: 'COURT_UNAVAILABLE' }
	| { status: 'INVALID_SCHEDULE' }
	| { status: 'CREATED' }
	| { status: 'COURT_CONFLICT' }
	| { status: 'CUSTOMER_DAILY_LIMIT' };

export interface BookingCreationConstraints {
	dayStartsAt: Date;
	dayEndsAt: Date;
	now: Date;
}

export interface ListUserBookingsFilters {
	dateRange?: DateRange;
	status?: BookingStatus;
}

export interface ListOrganizationBookingsFilters {
	dateRange?: DateRange;
	status?: BookingStatus;
}

export interface BookingsRepository {
	create(
		booking: Booking,
		constraints?: BookingCreationConstraints,
	): Promise<BookingCreationResult | undefined>;
	findById(bookingId: string): Promise<Booking | null>;
	findByIdWithCourt(bookingId: string): Promise<BookingWithCourt | null>;
	listByOrganizationId(
		organizationId: string,
		filters: ListOrganizationBookingsFilters,
		pagination: PaginationInput,
	): Promise<PaginatedList<OrganizationBooking[]>>;
	listByUserId(
		userId: string,
		filters: ListUserBookingsFilters,
		pagination: PaginationInput,
	): Promise<PaginatedList<BookingWithCourt[]>>;
	findManyByCourtIdBetweenDates(
		courtId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses: BookingStatus[],
	): Promise<Booking[]>;
	findManyByCustomerIdBetweenDates(
		customerId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses: BookingStatus[],
	): Promise<Booking[]>;
	save(booking: Booking): Promise<void>;
	saveIfStatus(booking: Booking, expectedStatus: BookingStatus): Promise<boolean>;
}
