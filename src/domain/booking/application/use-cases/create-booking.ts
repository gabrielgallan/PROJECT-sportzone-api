import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { Cash } from '@/core/shared/value-objects/cash';
import { type Either, left, right } from '@/core/types/either';
import { Booking } from '../../enterprise/entities/booking';
import {
	bookingDay,
	isWithinBookingWindow,
	isWithinOpeningHours,
} from '../../enterprise/services/booking-schedule';
import type { BookingsRepository } from '../repositories/bookings-repository';
import type { CourtOpeningHoursRepository } from '../repositories/court-opening-hours-repository';
import type { CourtsRepository } from '../repositories/courts-repository';
import type { CustomersRepository } from '../repositories/customers-repository';
import { CourtAlreadyReservedError } from './errors/court-already-reserved';
import { CourtUnavailableError } from './errors/court-unavailable-error';
import { CustomerBookingLimitError } from './errors/customer-booking-limit-error';
import { InvalidBookingDatetimeError } from './errors/invalid-booking-datetime-error';

type CreateBookingUseCaseRequest = {
	userId: string;
	courtId: string;
	startDate: Date;
	endDate: Date;
};

type CreateBookingError =
	| ResourceNotFoundError
	| CourtUnavailableError
	| InvalidBookingDatetimeError
	| CustomerBookingLimitError
	| CourtAlreadyReservedError;

type CreateBookingUseCaseResponse = Either<CreateBookingError, { booking: Booking }>;

export class CreateBookingUseCase {
	constructor(
		private bookingsRepository: BookingsRepository,
		private courtsRepository: CourtsRepository,
		private customersRepository: CustomersRepository,
		private courtOpeningHoursRepository: CourtOpeningHoursRepository,
	) {}

	async execute({
		userId,
		courtId,
		startDate,
		endDate,
	}: CreateBookingUseCaseRequest): Promise<CreateBookingUseCaseResponse> {
		const [court, customer] = await Promise.all([
			this.courtsRepository.findById(courtId),
			this.customersRepository.findById(userId),
		]);

		// Court and Customer validations

		if (!court || !customer) {
			return left(new ResourceNotFoundError('Court or customer was not found.'));
		}

		// Validate if the court is available for bookings.
		if (court.status !== 'ONLINE') {
			return left(new CourtUnavailableError());
		}

		const now = new Date();

		if (!isWithinBookingWindow(startDate, now)) {
			return left(
				new InvalidBookingDatetimeError(
					'Booking must start at least 1 hour and no more than 90 days in advance.',
				),
			);
		}

		const openingHour = await this.courtOpeningHoursRepository.findByCourtIdAndWeekDay(
			courtId,
			bookingDay(startDate).day(),
		);

		// Validate if the court has opening hours for the selected day.
		if (!openingHour) {
			return left(
				new InvalidBookingDatetimeError('The selected court is closed on the requested day.'),
			);
		}

		const dayStartsAt = bookingDay(startDate).toDate();
		const dayEndsAt = bookingDay(startDate).add(1, 'day').toDate();
		if (
			!isWithinOpeningHours(
				startDate,
				endDate,
				openingHour.opensAtInMinutes,
				openingHour.closesAtInMinutes,
			)
		) {
			return left(
				new InvalidBookingDatetimeError(
					'Booking must use full available hourly slots within opening hours.',
				),
			);
		}

		// Booking validations

		const activeStatuses = ['PENDING', 'CONFIRMED'] as const;

		const [courtBookings, customerBookings] = await Promise.all([
			this.bookingsRepository.findManyByCourtIdBetweenDates(
				courtId,
				{ startsAt: dayStartsAt, endsAt: dayEndsAt },
				[...activeStatuses],
			),
			this.bookingsRepository.findManyByCustomerIdBetweenDates(
				userId,
				{ startsAt: dayStartsAt, endsAt: dayEndsAt },
				[...activeStatuses],
			),
		]);

		const validCourtBookings = courtBookings.filter((booking) => booking.isActive(now));
		const validCustomerBookings = customerBookings.filter((booking) => booking.isActive(now));

		// Validate if the user already has a booking for today.
		if (validCustomerBookings.length > 0) {
			return left(
				new CustomerBookingLimitError(
					'Customer already has an active booking on the requested day.',
				),
			);
		}

		// Validate if the court already has a booking in the requested time range.
		if (
			validCourtBookings.some((booking) => {
				return booking.startsAt < endDate && booking.endsAt > startDate;
			})
		) {
			return left(new CourtAlreadyReservedError());
		}

		const durationInHours = (endDate.getTime() - startDate.getTime()) / (60 * 60 * 1000);

		const booking = Booking.create({
			customerId: new UniqueEntityID(userId),
			courtId: new UniqueEntityID(courtId),
			startsAt: startDate,
			endsAt: endDate,
			price: Cash.fromCents(durationInHours * court.pricePerHour.toCents()),
			createdAt: now,
			status: 'CONFIRMED',
			expiresAt: null,
		});

		const creationResult = await this.bookingsRepository.create(booking, {
			dayStartsAt,
			dayEndsAt,
			now,
		});

		if (creationResult?.status === 'COURT_UNAVAILABLE') return left(new CourtUnavailableError());
		if (creationResult?.status === 'INVALID_SCHEDULE')
			return left(new InvalidBookingDatetimeError());
		if (creationResult?.status === 'COURT_CONFLICT') {
			return left(new CourtAlreadyReservedError());
		}

		if (creationResult?.status === 'CUSTOMER_DAILY_LIMIT') {
			return left(
				new CustomerBookingLimitError(
					'Customer already has an active booking on the requested day.',
				),
			);
		}

		return right({ booking });
	}
}
