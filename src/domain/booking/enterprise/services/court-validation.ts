interface CourtData {
	name?: string;
	address?: string;
	latitude?: number;
	longitude?: number;
	pricePerHour?: number;
	opensAtInMinutes?: number;
	closesAtInMinutes?: number;
	weekDays?: number[];
}

export function isValidCourtData(data: CourtData) {
	if (data.name !== undefined && !data.name.trim()) return false;
	if (data.address !== undefined && !data.address.trim()) return false;
	if (
		data.latitude !== undefined &&
		(!Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90)
	)
		return false;
	if (
		data.longitude !== undefined &&
		(!Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180)
	)
		return false;
	if (
		data.pricePerHour !== undefined &&
		(!Number.isInteger(data.pricePerHour) ||
			data.pricePerHour < 0 ||
			data.pricePerHour > 2147483647)
	)
		return false;
	const { opensAtInMinutes: opens, closesAtInMinutes: closes, weekDays } = data;
	if (opens === undefined && closes === undefined && weekDays === undefined) return true;
	return (
		opens !== undefined &&
		closes !== undefined &&
		weekDays !== undefined &&
		Number.isInteger(opens) &&
		Number.isInteger(closes) &&
		opens >= 0 &&
		closes <= 1440 &&
		closes > opens &&
		(closes - opens) % 60 === 0 &&
		weekDays.length > 0 &&
		new Set(weekDays).size === weekDays.length &&
		weekDays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
	);
}
