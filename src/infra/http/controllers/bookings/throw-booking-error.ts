import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { CourtAlreadyReservedError } from '@/domain/booking/application/use-cases/errors/court-already-reserved';
import { CourtUnavailableError } from '@/domain/booking/application/use-cases/errors/court-unavailable-error';
import { CustomerBookingConflictError } from '@/domain/booking/application/use-cases/errors/customer-booking-conflict-error';
import { CustomerBookingLimitError } from '@/domain/booking/application/use-cases/errors/customer-booking-limit-error';
import { InvalidBookingDatetimeError } from '@/domain/booking/application/use-cases/errors/invalid-booking-datetime-error';
import { InvalidBookingStateError } from '@/domain/booking/application/use-cases/errors/invalid-booking-state-error';
import { InvalidCourtDataError } from '@/domain/booking/application/use-cases/errors/invalid-court-data-error';
import { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import { BadRequestError } from '../../errors/bad-request-error';
import { ConflictError } from '../../errors/conflict-error';
import { ForbiddenError } from '../../errors/forbidden-error';
import { NotFoundError } from '../../errors/not-found-error';

export function throwBookingError(error: Error): never {
	if (error instanceof ResourceNotFoundError) throw new NotFoundError(error.message);
	if (error instanceof InsufficientPermissionsError) throw new ForbiddenError(error.message);
	if (error instanceof InvalidBookingDatetimeError || error instanceof InvalidCourtDataError) {
		throw new BadRequestError(error.message);
	}
	if (
		error instanceof InvalidBookingStateError ||
		error instanceof CourtAlreadyReservedError ||
		error instanceof CourtUnavailableError ||
		error instanceof CustomerBookingLimitError ||
		error instanceof CustomerBookingConflictError
	)
		throw new ConflictError(error.message);
	throw error;
}
