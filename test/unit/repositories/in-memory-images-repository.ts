import type { ImagesRepository } from '@/domain/booking/application/repositories/images-repository';
import type { Image } from '@/domain/booking/enterprise/entities/image';

export class InMemoryImagesRepository implements ImagesRepository {
	public items: Image[] = [];

	async areAvailableForCourt(ids: string[]) {
		return ids.every((id) => this.items.some((image) => image.id.toString() === id));
	}

	async create(image: Image) {
		this.items.push(image);
	}
}
