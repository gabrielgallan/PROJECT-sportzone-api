import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import type { OrganizationAccess } from '../access/organization-access';
import type { BookingsRepository } from '../repositories/bookings-repository';
import type { CourtsRepository } from '../repositories/courts-repository';
import { InvalidBookingStateError } from './errors/invalid-booking-state-error';

interface ChangeBookingStatusRequest {
	userId: string;
	bookingId: string;
	organizationSlug?: string;
	action: 'cancel' | 'complete';
}

export class ChangeBookingStatusUseCase {
	constructor(
		private bookings: BookingsRepository,
		private courts: CourtsRepository,
		private access: OrganizationAccess,
	) {}

	async execute({
		userId,
		bookingId,
		organizationSlug,
		action,
	}: ChangeBookingStatusRequest): Promise<
		Either<ResourceNotFoundError | InsufficientPermissionsError | InvalidBookingStateError, null>
	> {
		const booking = await this.bookings.findById(bookingId);
		if (!booking) return left(new ResourceNotFoundError());
		if (organizationSlug) {
			const access = await this.access.verify(userId, organizationSlug, true);
			if (access.isLeft()) return left(access.value);
			const court = await this.courts.findById(booking.courtId.toString());
			if (!court || court.organizationId.toString() !== access.value.organizationId)
				return left(new ResourceNotFoundError());
		} else if (booking.customerId.toString() !== userId || action === 'complete') {
			return left(new ResourceNotFoundError());
		}
		const target = action === 'cancel' ? 'CANCELLED' : 'COMPLETED';
		if (booking.status === target) return right(null);
		const now = new Date();
		const expectedStatus = booking.status;
		if (action === 'cancel') {
			const deadline = organizationSlug ? booking.endsAt : booking.startsAt;
			if (!['PENDING', 'CONFIRMED'].includes(booking.status) || now >= deadline)
				return left(new InvalidBookingStateError());
			booking.cancel(now);
		} else {
			if (booking.status !== 'CONFIRMED' || now < booking.endsAt)
				return left(new InvalidBookingStateError());
			booking.complete(now);
		}
		if (!(await this.bookings.saveIfStatus(booking, expectedStatus))) {
			const current = await this.bookings.findById(bookingId);
			if (current?.status !== target) return left(new InvalidBookingStateError());
		}
		return right(null);
	}
}
