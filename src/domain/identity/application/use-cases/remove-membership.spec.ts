import { makeMember } from 'test/unit/factories/make-member';
import { makeOrganization } from 'test/unit/factories/make-organization';
import { makeUser } from 'test/unit/factories/make-user';
import { InMemoryMembersRepository } from 'test/unit/repositories/in-memory-members-repository';
import { InMemoryOrganizationsRepository } from 'test/unit/repositories/in-memory-organizations-reporitory';
import { InMemoryUsersRepository } from 'test/unit/repositories/in-memory-users-repository';
import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { Slug } from '@/core/shared/value-objects/slug';
import { InsufficientPermissionsError } from './errors/insufficient-permissions-error';
import { RemoveMembershipUseCase } from './remove-membership';

let usersRepository: InMemoryUsersRepository;
let membersRepository: InMemoryMembersRepository;
let organizationsRepository: InMemoryOrganizationsRepository;

let sut: RemoveMembershipUseCase;

describe('Remove membership use case', () => {
	beforeEach(() => {
		usersRepository = new InMemoryUsersRepository();
		organizationsRepository = new InMemoryOrganizationsRepository();
		membersRepository = new InMemoryMembersRepository(usersRepository, organizationsRepository);

		sut = new RemoveMembershipUseCase(usersRepository, membersRepository, organizationsRepository);
	});

	it('should be able to remove a membership from your organization', async () => {
		await usersRepository.create(await makeUser({}, new UniqueEntityID('user-1')));

		await usersRepository.create(await makeUser({}, new UniqueEntityID('user-2')));

		await organizationsRepository.create(
			await makeOrganization(
				{
					ownerId: new UniqueEntityID('user-1'),
					slug: Slug.createFromText('org-1'),
				},
				new UniqueEntityID('org-1'),
			),
		);

		await membersRepository.create(
			await makeMember(
				{
					userId: new UniqueEntityID('user-2'),
					organizationId: new UniqueEntityID('org-1'),
					role: 'MEMBER',
				},
				new UniqueEntityID('member-1'),
			),
		);

		const result = await sut.execute({
			userId: 'user-1',
			organizationSlug: 'org-1',
			memberId: 'member-1',
		});

		expect(result.isRight()).toBe(true);
		expect(membersRepository.items).toHaveLength(0);
	});

	it('should not be able to remove a membership when user is not the organization owner', async () => {
		await usersRepository.create(await makeUser({}, new UniqueEntityID('user-1')));

		await usersRepository.create(await makeUser({}, new UniqueEntityID('user-2')));

		await organizationsRepository.create(
			await makeOrganization(
				{
					ownerId: new UniqueEntityID('user-1'),
					slug: Slug.createFromText('org-1'),
				},
				new UniqueEntityID('org-1'),
			),
		);

		await membersRepository.create(
			await makeMember(
				{
					userId: new UniqueEntityID('user-2'),
					organizationId: new UniqueEntityID('org-1'),
					role: 'MEMBER',
				},
				new UniqueEntityID('member-1'),
			),
		);

		const result = await sut.execute({
			userId: 'user-2',
			organizationSlug: 'org-1',
			memberId: 'member-1',
		});

		expect(result.isLeft()).toBe(true);
		expect(result.value).toBeInstanceOf(InsufficientPermissionsError);
	});
	it.each(['foreign', 'owner'])('rejects removal of a %s membership', async (kind) => {
		const owner = await makeUser({}, new UniqueEntityID('owner'));
		await usersRepository.create(owner);
		const org = await makeOrganization(
			{ ownerId: owner.id, slug: Slug.createFromText('arena') },
			new UniqueEntityID('arena'),
		);
		await organizationsRepository.create(org);
		const member = await makeMember({
			userId: kind === 'owner' ? owner.id : new UniqueEntityID('other'),
			organizationId: kind === 'foreign' ? new UniqueEntityID('foreign') : org.id,
			role: kind === 'owner' ? 'OWNER' : 'MEMBER',
		});
		await membersRepository.create(member);
		const result = await sut.execute({
			userId: owner.id.toString(),
			organizationSlug: 'arena',
			memberId: member.id.toString(),
		});
		expect(result.isLeft()).toBe(true);
		expect(result.value).toBeInstanceOf(
			kind === 'foreign' ? ResourceNotFoundError : InsufficientPermissionsError,
		);
		expect(membersRepository.items).toHaveLength(1);
	});
});
