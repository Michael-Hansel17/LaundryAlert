import type { User } from '../../auth/domain/models';
import type { LaundryOrder, LaundryStatus } from '../domain/models';
import { ApiClient, type ApiClientOptions } from './apiClient';
import { isPhotoUri } from '../domain/orderValidation';
import { ApiError, parseOrder, parseOrderList } from './orderDto';

// Typed access to the order endpoints used by the resident (list/edit/delete) and admin (list/status).
export class OrdersGateway {
  private client: ApiClient;
  constructor(baseUrl: string, user: User, options: ApiClientOptions = {}) {
    this.client = new ApiClient(baseUrl, user, options);
  }
  failNext() { this.client.failNext(); }

  async list(signal: AbortSignal): Promise<LaundryOrder[]> {
    return parseOrderList(await this.client.request('/api/orders', { method: 'GET' }, signal));
  }
  async edit(orderId: string, weight: string, notes: string, signal: AbortSignal): Promise<LaundryOrder> {
    const body = await this.client.request(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'PUT', body: JSON.stringify({ weight, notes }) }, signal);
    return parseOrder((body as { order?: unknown } | null)?.order);
  }
  async remove(orderId: string, signal: AbortSignal): Promise<void> {
    const body = await this.client.request(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' }, signal);
    if ((body as { deleted?: unknown } | null)?.deleted !== orderId) throw new ApiError('model', 'Server tidak mengonfirmasi penghapusan laundry.');
  }
  async updateStatus(orderId: string, expectedStatus: LaundryStatus, target: LaundryStatus, signal: AbortSignal): Promise<LaundryOrder> {
    const body = await this.client.request(`/api/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', body: JSON.stringify({ expectedStatus, target }) }, signal);
    return parseOrder((body as { order?: unknown } | null)?.order);
  }
  // The photo of one order (lists only carry hasPhoto). Owner or admin.
  async photo(orderId: string, signal: AbortSignal): Promise<string> {
    const body = await this.client.request(`/api/orders/${encodeURIComponent(orderId)}/photo`, { method: 'GET' }, signal);
    const photoUri = (body as { photoUri?: unknown } | null)?.photoUri;
    if (!isPhotoUri(photoUri)) throw new ApiError('model', 'Foto dari server tidak dapat dibaca.');
    return photoUri;
  }
  // Admin: hands over the finished order whose pickup code the resident showed (QR or typed).
  async confirmPickup(code: string, signal: AbortSignal): Promise<LaundryOrder> {
    const body = await this.client.request('/api/pickups', { method: 'POST', body: JSON.stringify({ code }) }, signal);
    return parseOrder((body as { order?: unknown } | null)?.order);
  }
}
