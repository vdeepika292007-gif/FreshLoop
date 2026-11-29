/**
 * Future POS Integration Architecture Adapter
 *
 * MVP Product Decision:
 * - Manual stock recording is the primary workflow.
 * - POS sales do NOT automatically equal actual kitchen ingredient consumption (due to prep waste,
 *   portion variance, spoilage, and staff meals).
 * - No live POS API integration is active in MVP; external credentials are not configured.
 */

export type SupportedPosProvider = 'square' | 'toast' | 'clover' | 'lightspeed' | 'custom_webhook';

export interface PosProviderSpec {
  provider: SupportedPosProvider;
  displayName: string;
  status: 'architecture_ready_not_connected';
  requiredEnvVars: string[];
  notes: string;
}

export const SUPPORTED_POS_PROVIDERS: PosProviderSpec[] = [
  {
    provider: 'square',
    displayName: 'Square for Restaurants',
    status: 'architecture_ready_not_connected',
    requiredEnvVars: ['SQUARE_ACCESS_TOKEN', 'SQUARE_WEBHOOK_SIGNATURE_KEY'],
    notes: 'Maps Square catalog_object_id to FreshLoop Recipe.posMenuItemId for advisory variance comparison.',
  },
  {
    provider: 'toast',
    displayName: 'Toast POS',
    status: 'architecture_ready_not_connected',
    requiredEnvVars: ['TOAST_CLIENT_ID', 'TOAST_CLIENT_SECRET', 'TOAST_RESTAURANT_GUID'],
    notes: 'Requires Toast Partner API credentials and restaurant GUID.',
  },
  {
    provider: 'clover',
    displayName: 'Clover POS',
    status: 'architecture_ready_not_connected',
    requiredEnvVars: ['CLOVER_API_TOKEN', 'CLOVER_MERCHANT_ID'],
    notes: 'Syncs daily order item counts for theoretical vs. actual kitchen usage comparison.',
  },
  {
    provider: 'custom_webhook',
    displayName: 'Generic POS / CSV Sales Import',
    status: 'architecture_ready_not_connected',
    requiredEnvVars: ['POS_WEBHOOK_SECRET'],
    notes: 'Accepts standardized sales summary payloads mapped to Recipe.posMenuItemId.',
  },
];
