import type { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import type { CourtStatus } from '../../enterprise/entities/court';
import type { CourtsRepository } from '../repositories/courts-repository';
import { InvalidCourtDataError } from './errors/invalid-court-data-error';
import type { GetOrganizationCourtUseCase } from './get-organization-court';

export class UpdateCourtStatusUseCase {
	constructor(
		private getCourt: GetOrganizationCourtUseCase,
		private courts: CourtsRepository,
	) {}
	async execute(request: {
		userId: string;
		organizationSlug: string;
		courtId: string;
		status: Exclude<CourtStatus, 'PENDING'>;
	}): Promise<
		Either<ResourceNotFoundError | InsufficientPermissionsError | InvalidCourtDataError, null>
	> {
		const result = await this.getCourt.execute({ ...request, ownerOnly: true });
		if (result.isLeft()) return left(result.value);
		const { court, openingHours } = result.value;
		if (
			request.status === 'ONLINE' &&
			(!openingHours.length || !court.coverImage || !court.name.trim() || !court.address.trim())
		) {
			return left(
				new InvalidCourtDataError('Publishing requires a valid court, cover and opening hours.'),
			);
		}
		court.status = request.status;
		await this.courts.save(court);
		return right(null);
	}
}
