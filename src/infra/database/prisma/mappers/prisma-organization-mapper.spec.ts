import { PrismaOrganizationMapper } from './prisma-organization-mapper';

describe('PrismaOrganizationMapper', () => {
	it('preserves the persisted slug when the organization name would produce another URL', () => {
		const raw = {
			id: 'organization-id',
			ownerId: 'owner-id',
			name: 'Arena Vila Madalena',
			slug: 'arena-vila-madalena-preview',
			avatarUrl: null,
			createdAt: new Date('2026-11-29T12:00:00Z'),
			updatedAt: null,
		};
		const organization = PrismaOrganizationMapper.toDomain(raw);
		expect(organization.slug.value).toBe(raw.slug);
		expect(PrismaOrganizationMapper.toPrisma(organization)).toEqual(raw);
	});
});
