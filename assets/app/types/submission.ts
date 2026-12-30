import type { default as Form, DeliveryDestination } from 'types/form';

export type DeliveryState =
  'pending' | 'retrying' | 'delivered' | 'failed' | 'held';

export type DeliveryError =
  | 'timeout'
  | 'dns'
  | 'connection'
  | 'http_4xx'
  | 'http_5xx'
  | 'auth'
  | 'rejected'
  | 'unsafe_destination'
  | 'retries_exhausted';

export interface Delivery extends DeliveryDestination {
  id: number | null;
  state: DeliveryState;
  attempts: number;
  max_attempts: number;
  last_attempt_at: string | null;
  error_code: DeliveryError | null;
  response_status: number | null;
  can_retry: boolean;
  retry_destination_label?: string;
}

export interface FileUploadField {
  field_name: string;
  file_name: string;
  file_size: number;
  url: string;
}

export default interface Submission {
  body: string;
  data: Record<string, string | FileUploadField | FileUploadField[]>;
  flagged_at: string | null;
  flagged_type: { type: string } | string | null;
  moderation_status?:
    'unclassified' | 'pending' | 'accepted' | 'review' | 'spam' | 'approved';
  spam_assessment?: {
    engine: string;
    decision: string;
    mode: string;
    score: number;
    reasons: string[];
  } | null;
  reviewed_at?: string | null;
  reviewed_by_id?: number | null;
  // Whether the signed-in member has read it.
  read?: boolean | null;
  form: Pick<Form, 'id' | 'name'>;
  deliveries: Delivery[];
  delivery_state: DeliveryState | null;
  id: string;
  inserted_at: string;
  sender: string;
  sender_ip: string;
  sender_referrer: string;
  sender_user_agent: string;
  updated_at: string;
}
