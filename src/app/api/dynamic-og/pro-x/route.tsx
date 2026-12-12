import { ImageResponse } from 'next/og';

import { ASSET_URL } from '@/constants/ASSET_URL';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
import { convertToJpegUrl } from '@/utils/cloudinary';
import { formatString, loadOgFont } from '@/utils/ogHelpers';

const DYNAMIC_OG_PRO_X_PATH = '/api/dynamic-og/pro-x';
if (!PUBLIC_ROUTES.has(DYNAMIC_OG_PRO_X_PATH)) {
  throw new Error(
    `${DYNAMIC_OG_PRO_X_PATH} must stay on the public-route list`,
  );
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const getParam = (
      name: string,
      processFn: (value: string) => string | null = (value) => value,
    ): string | null => {
      if (!searchParams.has(name)) {
        return null;
      }
      return processFn(searchParams.get(name) ?? '');
    };

    const name = getParam('name', (x) => formatString(x, 24));
    const username = getParam('username', (x) => formatString(x, 28));
    const photo = getParam('photo', (x) => convertToJpegUrl(x));

    const allText = `${name || ''}${username || ''}`;

    const [interRegular, interMedium] = await Promise.all([
      loadOgFont('Inter:wght@400', allText),
      loadOgFont('Inter:wght@500', allText),
    ]);

    return new ImageResponse(
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundImage: `url(${ASSET_URL}/pro/x.png)`,
          backgroundSize: '100% 100%',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          height: '100%',
          width: '100%',
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: '24px',
            marginTop: '423px',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {photo ? (
            <img
              style={{
                width: '104px',
                height: '104px',
                borderRadius: '104px',
                objectFit: 'cover',
              }}
              alt="pfp"
              src={photo}
            />
          ) : (
            <div
              style={{
                width: '104px',
                height: '104px',
                borderRadius: '104px',
                backgroundColor: '#E5E7EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '36px',
                color: '#9CA3AF',
              }}
            >
              {name
                ? name[0]?.toUpperCase() +
                    (name.split(' ')[1]?.[0]?.toUpperCase() || '') || '?'
                : '?'}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                fontSize: 42,
                fontStyle: 'normal',
                color: 'white',
                lineHeight: 1.4,
                whiteSpace: 'pre-wrap',
                fontFamily: '"Medium"',
              }}
            >
              {name}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 26,
                fontStyle: 'normal',
                color: '#A3ABB6',
                lineHeight: 1.4,
                whiteSpace: 'pre-wrap',
                fontFamily: '"Regular"',
                marginTop: '6px',
              }}
            >
              @{username}
            </div>
          </div>
        </div>
      </div>,
      {
        width: 1200,
        height: 630,
        fonts: [
          { name: 'Regular', data: interRegular, style: 'normal' },
          { name: 'Medium', data: interMedium, style: 'normal' },
        ],
      },
    );
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'unknown';
    logger.info(`${message}`);
    return new Response(`Failed to generate the image`, {
      status: 500,
    });
  }
}
