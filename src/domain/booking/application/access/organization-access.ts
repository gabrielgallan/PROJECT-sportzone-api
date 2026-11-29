import type { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import type { Either } from '@/core/types/either';
import type { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';

export interface OrganizationAccess {
	verify(
		userId: string,
		organizationSlug: string,
		ownerOnly?: boolean,
	): Promise<
		Either<ResourceNotFoundError | InsufficientPermissionsError, { organizationId: string }>
	>;
}
