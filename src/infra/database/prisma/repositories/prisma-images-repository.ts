import type { ImagesRepository } from '@/domain/booking/application/repositories/images-repository';
import type { Image } from '@/domain/booking/enterprise/entities/image';
import { PrismaImageMapper } from '../mappers/booking/prisma-image-mapper';
import { prisma } from '../prisma';

export class PrismaImagesRepository implements ImagesRepository {
	async areAvailableForCourt(ids: string[], courtId?: string) {
		const uniqueIds = [...new Set(ids)];
		const count = await prisma.image.count({
			where: {
				id: { in: uniqueIds },
				AND: [
					{ OR: [{ courtId: null }, ...(courtId ? [{ courtId }] : [])] },
					{ OR: [{ courtCoverOn: null }, ...(courtId ? [{ courtCoverOn: { id: courtId } }] : [])] },
				],
			},
		});
		return count === uniqueIds.length;
	}

	async create(image: Image): Promise<void> {
		await prisma.image.create({
			data: PrismaImageMapper.toPrisma(image),
		});
	}
}
