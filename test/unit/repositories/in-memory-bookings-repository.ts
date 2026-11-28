import type { PaginationInput } from '@/core/types/pagination';
import type {
	BookingsRepository,
	ListOrganizationBookingsFilters,
	ListUserBookingsFilters,
} from '@/domain/booking/application/repositories/bookings-repository';
import type { Booking, BookingStatus } from '@/domain/booking/enterprise/entities/booking';
import type { Image } from '@/domain/booking/enterprise/entities/image';
import { BookingWithCourt } from '@/domain/booking/enterprise/entities/value-objects/booking-with-court';
import { OrganizationBooking } from '@/domain/booking/enterprise/entities/value-objects/organization-booking';
import type { InMemoryCourtsRepository } from './in-memory-courts-repository';
import type { InMemoryCustomersRepository } from './in-memory-customers-repository';
import type { InMemoryImagesRepository } from './in-memory-images-repository';

export class InMemoryBookingsRepository implements BookingsRepository {
	public items: Booking[] = [];

	constructor(
		private courtsRepository: InMemoryCourtsRepository,
		private customersRepository: InMemoryCustomersRepository,
		private imagesRepository: InMemoryImagesRepository,
	) {}

	async create(booking: Booking) {
		this.items.push(booking);
		return { status: 'CREATED' as const };
	}

	async findById(bookingId: string) {
		const booking = this.items.find((item) => item.id.toString() === bookingId);

		return booking ?? null;
	}

	async findByIdWithCourt(bookingId: string) {
		const booking = this.items.find((item) => item.id.toString() === bookingId);

		if (!booking) return null;

		const court = await this.courtsRepository.findById(booking.courtId.toString());

		if (!court) {
			throw new Error(`Court ID ${booking.courtId.toString()} does not exists!`);
		}

		let coverImage: Image | undefined;

		if (court.coverImage) {
			coverImage = this.imagesRepository.items.find(
				(image) => image.id.toString() === court.coverImage?.imageId.toString(),
			);
		}

		return BookingWithCourt.create({
			booking,
			court: {
				id: court.id.toString(),
				name: court.name,
				address: court.address,
				coverImage: coverImage ?? null,
			},
		});
	}

	async listByUserId(
		userId: string,
		{ dateRange, status }: ListUserBookingsFilters,
		{ page, limit }: PaginationInput,
	) {
		const userBookings = this.items.filter((item) => {
			const isFromUser = item.customerId.toString() === userId;

			if (!isFromUser) {
				return false;
			}

			if (status && item.status !== status) {
				return false;
			}

			if (!dateRange) {
				return true;
			}

			const bookingDate = item.startsAt;

			if (dateRange.from && bookingDate < dateRange.from) {
				return false;
			}

			if (dateRange.to && bookingDate > dateRange.to) {
				return false;
			}

			return true;
		});

		const paginated = userBookings.slice((page - 1) * limit, page * limit);

		const bookingWithCourt = paginated.map((booking) => {
			const court = this.courtsRepository.items.find((court) => court.id.equals(booking.courtId));

			if (!court) {
				throw new Error(`Court ID ${booking.courtId.toString()} does not exists!`);
			}

			let coverImage: Image | undefined;

			if (court.coverImage) {
				coverImage = this.imagesRepository.items.find(
					(image) => image.id.toString() === court.coverImage?.imageId.toString(),
				);
			}

			return BookingWithCourt.create({
				booking,
				court: {
					id: court.id.toString(),
					name: court.name,
					address: court.address,
					coverImage: coverImage ?? null,
				},
			});
		});

		return {
			data: bookingWithCourt,
			meta: {
				page,
				limit,
				total: userBookings.length,
			},
		};
	}

	async listByOrganizationId(
		organizationId: string,
		{ dateRange, status }: ListOrganizationBookingsFilters,
		{ page, limit }: PaginationInput,
	) {
		const organizationBookings = this.items.filter((item) => {
			const court = this.courtsRepository.items.find((court) => court.id.equals(item.courtId));

			if (!court) {
				throw new Error(`Court ID ${item.courtId.toString()} does not exists!`);
			}

			if (court.organizationId.toString() !== organizationId) {
				return false;
			}

			if (status && item.status !== status) {
				return false;
			}

			if (!dateRange) {
				return true;
			}

			if (item.startsAt < dateRange.from) {
				return false;
			}

			if (item.startsAt > dateRange.to) {
				return false;
			}

			return true;
		});

		const paginated = organizationBookings.slice((page - 1) * limit, page * limit);

		const details = paginated.map((booking) => {
			const court = this.courtsRepository.items.find((court) => court.id.equals(booking.courtId));
			const customer = this.customersRepository.items.find((customer) =>
				customer.id.equals(booking.customerId),
			);

			if (!court) {
				throw new Error(`Court ID ${booking.courtId.toString()} does not exists!`);
			}
			if (!customer) {
				throw new Error(`Customer ID ${booking.courtId.toString()} does not exists!`);
			}

			return OrganizationBooking.create({
				booking,
				court: {
					id: court.id.toString(),
					name: court.name,
				},
				customer: {
					id: customer.id.toString(),
					email: customer.email,
				},
			});
		});

		return {
			data: details,
			meta: {
				page,
				limit,
				total: organizationBookings.length,
			},
		};
	}

	async findManyByCourtIdBetweenDates(
		courtId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses?: BookingStatus[],
	) {
		return this.items.filter((booking) => {
			const isSameCourt = booking.courtId.toString() === courtId;
			const matchesStatus = statuses ? statuses.includes(booking.status) : true;
			const intersectsRange = booking.startsAt < range.endsAt && booking.endsAt > range.startsAt;

			return isSameCourt && matchesStatus && intersectsRange;
		});
	}

	async findManyByCustomerIdBetweenDates(
		customerId: string,
		range: { startsAt: Date; endsAt: Date },
		statuses?: BookingStatus[],
	) {
		return this.items.filter((booking) => {
			const isSameCustomer = booking.customerId.toString() === customerId;
			const matchesStatus = statuses ? statuses.includes(booking.status) : true;
			const intersectsRange = booking.startsAt < range.endsAt && booking.endsAt > range.startsAt;

			return isSameCustomer && matchesStatus && intersectsRange;
		});
	}

	async saveIfStatus(booking: Booking, _expectedStatus: BookingStatus) {
		await this.save(booking);
		return true;
	}

	async save(booking: Booking) {
		const bookingIndex = this.items.findIndex((item) => item.id.equals(booking.id));

		if (bookingIndex >= 0) {
			this.items[bookingIndex] = booking;
		}
	}
}
