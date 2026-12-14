import { requireAccessToken, requestJson } from './mpesaPayoutService';

type ApplicationFeePaymentStatus = 'pending' | 'initiating' | 'paid' | 'applied' | 'failed' | 'expired' | 'refund_pending' | 'refunded';

export type AdminApplicationFeePayment = {
  id: string;
  project_id: string;
  project_title: string;
  tester_id: string;
  tester_name: string;
  tester_email: string;
  amount_kes: number;
  phone_number: string;
  status: ApplicationFeePaymentStatus;
  refund_status: 'none' | 'pending' | 'processing' | 'completed' | 'failed';
  mpesa_receipt: string | null;
  created_at: string;
  refund_failure_reason: string | null;
};

export async function fetchAdminApplicationFeePayments(): Promise<AdminApplicationFeePayment[]> {
  const token = await requireAccessToken();
  const result = await requestJson<{ payments: AdminApplicationFeePayment[] }>('/api/admin/application-fee-payments', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return result.payments;
}

export async function refundApplicationFeePayment(paymentId: string): Promise<void> {
  const token = await requireAccessToken();
  await requestJson(`/api/admin/application-fee-payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
}
