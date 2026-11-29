import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import { bookingDay } from '../../enterprise/services/booking-schedule';
import type { OrganizationAccess } from '../access/organization-access';
import type { CourtsRepository } from '../repositories/courts-repository';
import type {
	OrganizationOperationsRepository,
	OrganizationSummary,
} from '../repositories/organization-operations-repository';

interface OrganizationRequest {
	userId: string;
	organizationSlug: string;
}

export class GetOrganizationSummaryUseCase {
	constructor(
		private access: OrganizationAccess,
		private operations: OrganizationOperationsRepository,
		private courts: CourtsRepository,
	) {}

	async execute(
		request: OrganizationRequest & { period: 'today' | '7_days' | '30_days'; courtId?: string },
	): Promise<Either<ResourceNotFoundError | InsufficientPermissionsError, OrganizationSummary>> {
		const access = await this.access.verify(request.userId, request.organizationSlug);
		if (access.isLeft()) return left(access.value);
		if (request.courtId) {
			const court = await this.courts.findById(request.courtId);
			if (!court || court.organizationId.toString() !== access.value.organizationId)
				return left(new ResourceNotFoundError());
		}
		const days = request.period === 'today' ? 1 : request.period === '7_days' ? 7 : 30;
		const today = bookingDay(new Date());
		return right(
			await this.operations.summary(
				access.value.organizationId,
				today.subtract(days - 1, 'day').toDate(),
				today.add(1, 'day').toDate(),
				request.courtId,
			),
		);
	}
}
