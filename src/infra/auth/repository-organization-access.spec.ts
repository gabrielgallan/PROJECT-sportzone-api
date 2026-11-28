import { makeOrganization } from 'test/unit/factories/make-organization';
import { InMemoryMembersRepository } from 'test/unit/repositories/in-memory-members-repository';
import { InMemoryOrganizationsRepository } from 'test/unit/repositories/in-memory-organizations-reporitory';
import { InMemoryUsersRepository } from 'test/unit/repositories/in-memory-users-repository';
import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { Slug } from '@/core/shared/value-objects/slug';
import { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import { Member } from '@/domain/identity/enterprise/entities/member';
import { RepositoryOrganizationAccess } from './repository-organization-access';

it('allows owner management and member/billing reads, rejecting outsiders and missing organizations', async () => {
	const organizations = new InMemoryOrganizationsRepository();
	const members = new InMemoryMembersRepository(new InMemoryUsersRepository(), organizations);
	await organizations.create(
		await makeOrganization(
			{ ownerId: new UniqueEntityID('owner'), slug: Slug.createFromText('club') },
			new UniqueEntityID('org'),
		),
	);
	for (const role of ['MEMBER', 'BILLING'] as const)
		await members.create(
			Member.create({
				organizationId: new UniqueEntityID('org'),
				userId: new UniqueEntityID(role),
				role,
			}),
		);
	const access = new RepositoryOrganizationAccess(organizations, members);
	expect((await access.verify('owner', 'club', true)).isRight()).toBe(true);
	for (const role of ['MEMBER', 'BILLING']) {
		expect((await access.verify(role, 'club')).isRight()).toBe(true);
		expect((await access.verify(role, 'club', true)).value).toBeInstanceOf(
			InsufficientPermissionsError,
		);
	}
	expect((await access.verify('other', 'club')).value).toBeInstanceOf(InsufficientPermissionsError);
	expect((await access.verify('owner', 'missing')).value).toBeInstanceOf(ResourceNotFoundError);
});
