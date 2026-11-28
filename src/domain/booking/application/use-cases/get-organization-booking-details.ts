import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import { OrganizationBooking } from '../../enterprise/entities/value-objects/organization-booking';
import type { OrganizationAccess } from '../access/organization-access';
import type { OrganizationOperationsRepository } from '../repositories/organization-operations-repository';

interface OrganizationRequest {
	userId: string;
	organizationSlug: string;
}

export class GetOrganizationBookingDetailsUseCase {
	constructor(
		private access: OrganizationAccess,
		private operations: OrganizationOperationsRepository,
	) {}

	async execute(
		request: OrganizationRequest & { bookingId: string },
	): Promise<Either<ResourceNotFoundError | InsufficientPermissionsError, OrganizationBooking>> {
		const access = await this.access.verify(request.userId, request.organizationSlug);
		if (access.isLeft()) return left(access.value);
		const details = await this.operations.bookingDetails(
			request.bookingId,
			access.value.organizationId,
		);
		if (!details) return left(new ResourceNotFoundError());
		return right(OrganizationBooking.create(details));
	}
}
