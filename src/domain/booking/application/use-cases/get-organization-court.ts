import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import type { Court } from '../../enterprise/entities/court';
import type { CourtOpeningHour } from '../../enterprise/entities/court-opening-hour';
import type { OrganizationAccess } from '../access/organization-access';
import type { CourtOpeningHoursRepository } from '../repositories/court-opening-hours-repository';
import type { CourtsRepository } from '../repositories/courts-repository';

export class GetOrganizationCourtUseCase {
	constructor(
		private access: OrganizationAccess,
		private courts: CourtsRepository,
		private openingHours: CourtOpeningHoursRepository,
	) {}

	async execute(request: {
		userId: string;
		organizationSlug: string;
		courtId: string;
		ownerOnly?: boolean;
	}): Promise<
		Either<
			ResourceNotFoundError | InsufficientPermissionsError,
			{ court: Court; openingHours: CourtOpeningHour[] }
		>
	> {
		const access = await this.access.verify(
			request.userId,
			request.organizationSlug,
			request.ownerOnly,
		);
		if (access.isLeft()) return left(access.value);
		const court = await this.courts.findById(request.courtId);
		if (!court || court.organizationId.toString() !== access.value.organizationId) {
			return left(new ResourceNotFoundError());
		}
		const openingHours = await this.openingHours.findManyByCourtId(request.courtId);
		return right({ court, openingHours });
	}
}
