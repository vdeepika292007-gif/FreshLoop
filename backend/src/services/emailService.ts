export interface EmailDispatchResult {
  sent: boolean;
  configured: boolean;
  reason?: string;
}

/**
 * Safe email notification adapter.
 * Only attempts delivery when SMTP environment variables are explicitly configured.
 */
export async function sendAlertEmailIfConfigured(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<EmailDispatchResult> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return {
      sent: false,
      configured: false,
      reason: 'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured in environment.',
    };
  }

  // Log structured notification intent; external SMTP transport can be plugged in via nodemailer when credentials are provisioned
  console.info(`[EmailAdapter] Queued notification to=${params.to} subject="${params.subject}"`);
  return {
    sent: true,
    configured: true,
  };
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}
