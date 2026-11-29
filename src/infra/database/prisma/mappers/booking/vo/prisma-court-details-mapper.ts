import type { Prisma } from 'generated/prisma/browser';
import { CourtDetails } from '@/domain/booking/enterprise/entities/value-objects/court-details';
import { PrismaImageMapper } from '../prisma-image-mapper';

type PrismaCourtDetails = Prisma.CourtGetPayload<{
	include: {
		images: true;
		coverImage: true;
	};
}>;

export class PrismaCourtDetailsMapper {
	static toDomain(raw: PrismaCourtDetails): CourtDetails {
		return CourtDetails.create({
			courtId: raw.id,
			status: raw.status,
			name: raw.name,
			description: raw.description,
			address: raw.address,
			latitude: raw.latitude.toNumber(),
			longitude: raw.longitude.toNumber(),
			pricePerHour: raw.pricePerHour,
			rating: raw.rating.toNumber(),
			reviewsCount: raw.reviewsCount,
			images: [
				...new Map(
					[...raw.images, ...(raw.coverImage ? [raw.coverImage] : [])].map((image) => [
						image.id,
						image,
					]),
				).values(),
			].map(PrismaImageMapper.toDomain),
		});
	}
}
