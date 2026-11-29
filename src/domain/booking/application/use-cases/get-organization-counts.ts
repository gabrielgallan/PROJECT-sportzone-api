import type { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { type Either, left, right } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import type { OrganizationAccess } from '../access/organization-access';
import type {
	OrganizationCounts,
	OrganizationOperationsRepository,
} from '../repositories/organization-operations-repository';

interface OrganizationRequest {
	userId: string;
	organizationSlug: string;
}

export class GetOrganizationCountsUseCase {
	constructor(
		private access: OrganizationAccess,
		private operations: OrganizationOperationsRepository,
	) {}

	async execute(
		request: OrganizationRequest,
	): Promise<Either<ResourceNotFoundError | InsufficientPermissionsError, OrganizationCounts>> {
		const access = await this.access.verify(request.userId, request.organizationSlug);
		if (access.isLeft()) return left(access.value);
		return right(await this.operations.counts(access.value.organizationId));
	}
}
