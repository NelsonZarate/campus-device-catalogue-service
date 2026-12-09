export type NotificationType =
  | 'RESERVATION_CONFIRMED'
  | 'LOAN_PICKED_UP'
  | 'RETURN_REMINDER'
  | 'LOAN_OVERDUE'
  | 'LOAN_RETURNED'
  | 'WAITLIST_AVAILABLE';

export type NotificationChannel = 'email' | 'in_app';

export type NotificationDeliveryStatus = 'pending' | 'sent' | 'failed';


export interface NotificationLog {
  id: string;
  userId: string;
  recipientEmail: string;
  type: NotificationType;
  channel: NotificationChannel;
  subject: string;
  relatedLoanId?: string | null;
  relatedModelId?: string | null;
  status: NotificationDeliveryStatus;
  errorMessage?: string | null;
  sentAt?: string | null;
  createdAt: string;          // ISO 8601
}
