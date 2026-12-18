import type { User } from '../../auth/domain/models';
import { ApiClient, type ApiClientOptions } from './apiClient';

// Tells the server which phone should receive this resident's push notifications.
//   PUT    /api/push-token { token }   this device belongs to the signed-in resident
//   DELETE /api/push-token { token }   stop sending to this device (notifications off, signing out)
export class PushApi {
  private client: ApiClient;
  constructor(baseUrl: string, user: User, options: ApiClientOptions = {}) {
    this.client = new ApiClient(baseUrl, user, options);
  }
  async register(token: string): Promise<void> {
    await this.client.request('/api/push-token', { method: 'PUT', body: JSON.stringify({ token }) }, new AbortController().signal);
  }
  async unregister(token: string): Promise<void> {
    await this.client.request('/api/push-token', { method: 'DELETE', body: JSON.stringify({ token }) }, new AbortController().signal);
  }
}
