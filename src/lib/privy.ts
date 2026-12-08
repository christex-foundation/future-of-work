import { PrivyClient } from '@privy-io/node';

let client: PrivyClient | undefined;

export function getPrivy(): PrivyClient {
  if (client === undefined) {
    const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
    const appSecret = process.env.PRIVY_APP_SECRET;
    if (appId === undefined || appSecret === undefined) {
      throw new Error(
        'Privy is not configured: NEXT_PUBLIC_PRIVY_APP_ID and PRIVY_APP_SECRET are required',
      );
    }
    const jwtVerificationKey = process.env.PRIVY_VERIFICATION_KEY;
    client = new PrivyClient(
      jwtVerificationKey === undefined
        ? { appId, appSecret }
        : { appId, appSecret, jwtVerificationKey },
    );
  }
  return client;
}
