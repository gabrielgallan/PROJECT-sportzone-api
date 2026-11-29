import { z } from 'zod';

const fields = {
	name: z.string().trim().min(1),
	description: z.string().nullable().optional(),
	address: z.string().trim().min(1),
	latitude: z.number().min(-90).max(90),
	longitude: z.number().min(-180).max(180),
	pricePerHour: z.number().int().nonnegative().max(2147483647),
	coverImageId: z.uuid(),
	imagesIds: z.array(z.uuid()).refine((ids) => new Set(ids).size === ids.length),
	sportIds: z.array(z.string().min(1)).optional(),
	opensAtInMinutes: z.number().int().min(0).max(1439),
	closesAtInMinutes: z.number().int().min(1).max(1440),
	weekDays: z
		.array(z.number().int().min(0).max(6))
		.min(1)
		.refine((days) => new Set(days).size === days.length),
};

function validHours(data: {
	opensAtInMinutes?: number;
	closesAtInMinutes?: number;
	weekDays?: number[];
}) {
	const { opensAtInMinutes: opens, closesAtInMinutes: closes, weekDays } = data;
	if (opens === undefined && closes === undefined && weekDays === undefined) return true;
	return (
		opens !== undefined &&
		closes !== undefined &&
		weekDays !== undefined &&
		closes > opens &&
		(closes - opens) % 60 === 0
	);
}

export const createCourtSchema = z
	.object(fields)
	.refine(validHours, { message: 'Invalid opening hours.' });
export const editCourtSchema = z
	.object(fields)
	.partial()
	.refine(validHours, { message: 'Provide complete valid opening hours.' })
	.refine((data) => Object.values(data).some((value) => value !== undefined), {
		message: 'Provide at least one field.',
	});
