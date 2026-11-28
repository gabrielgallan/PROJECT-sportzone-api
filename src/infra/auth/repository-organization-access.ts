import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { left, right } from '@/core/types/either';
import type { OrganizationAccess } from '@/domain/booking/application/access/organization-access';
import type { MembersRepository } from '@/domain/identity/application/repositories/members-repository';
import type { OrganizationsRepository } from '@/domain/identity/application/repositories/organizations-repository';
import { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';

export class RepositoryOrganizationAccess implements OrganizationAccess {
	constructor(
		private organizations: OrganizationsRepository,
		private members: MembersRepository,
	) {}

	async verify(
		userId: string,
		slug: string,
		ownerOnly = false,
	): ReturnType<OrganizationAccess['verify']> {
		const organization = await this.organizations.findBySlug(slug);
		if (!organization) return left(new ResourceNotFoundError());
		const organizationId = organization.id.toString();
		if (organization.ownerId.toString() === userId) return right({ organizationId });
		if (!ownerOnly && (await this.members.findByUserIdAndOrganizationId(userId, organizationId))) {
			return right({ organizationId });
		}
		return left(new InsufficientPermissionsError());
	}
}
