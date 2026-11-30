export const PDTG = 'https://t.me/pratikdholani/';
export const ABTG = 'https://t.me/abhwshek/';
export const JTTG = 'https://t.me/jilltodkar/';

const TELEGRAM_BOT_URL = 'https://t.me/EarnNotificationsStagingBot';

export function generateTelegramBotUrl(
  email: string | null | undefined,
): string {
  if (!email) {
    return TELEGRAM_BOT_URL;
  }
  const encodedEmail = Buffer.from(email).toString('base64');
  return `${TELEGRAM_BOT_URL}?start=${encodedEmail}`;
}
