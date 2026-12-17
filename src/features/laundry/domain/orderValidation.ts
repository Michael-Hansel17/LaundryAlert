// Shape checks for orders and photos, shared by local storage, the API client and the server.
import { LAUNDRY_STATUSES, type LaundryOrder } from './models';
import { isPickupCode } from './pickup';

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
export const MAX_PHOTO_CHARS = 600_000;
export const isPhotoUri = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_PHOTO_CHARS && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
export function validOrder(value: unknown): value is LaundryOrder {
  if (!isRecord(value)) return false;
  return ['id', 'userId', 'userName', 'roomNumber', 'notes'].every((key) => typeof value[key] === 'string')
    && !!value.id && !!value.userId
    && typeof value.estimatedWeightKg === 'number' && value.estimatedWeightKg > 0
    && Number.isSafeInteger(Math.round(value.estimatedWeightKg * 100))
    && date(value.submittedAt) && date(value.updatedAt)
    && LAUNDRY_STATUSES.includes(value.status as LaundryOrder['status'])
    && Array.isArray(value.statusHistory) && value.statusHistory.length > 0
    && value.statusHistory.every((event) => isRecord(event) && LAUNDRY_STATUSES.includes(event.status as LaundryOrder['status']) && date(event.at))
    && (value.photoUri === undefined || isPhotoUri(value.photoUri))
    && (value.hasPhoto === undefined || typeof value.hasPhoto === 'boolean')
    && (value.completedAt === undefined || date(value.completedAt))
    && (value.pickedUpAt === undefined || date(value.pickedUpAt))
    && (value.pickupCode === undefined || isPickupCode(value.pickupCode));
}
