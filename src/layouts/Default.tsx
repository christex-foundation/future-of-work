import { useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';

import { Header } from '@/features/navbar/components/Header';
import { Footer } from '@/features/navbar/components/Footer';
import { useProUpgradeFlow } from '@/features/pro/state/pro-upgrade-flow';
import { isBrowserOutdated } from '@/utils/browser-detection';
import { cn } from '@/utils/cn';

interface IDefaultProps {
  readonly meta: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly hideFooter?: boolean;
  readonly topBanner?: ReactNode;
}

function OutdatedBrowserWarningHost() {
  const [View, setView] = useState<ComponentType | null>(null);

  useEffect(() => {
    if (!isBrowserOutdated() || View) {
      return;
    }
    let cancelled = false;
    void import('@/features/navbar/components/OutdatedBrowserWarning').then(
      (mod) => {
        if (!cancelled) {
          setView(() => mod.OutdatedBrowserWarning);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [View]);

  if (!View) {
    return null;
  }
  return <View />;
}

function ProUpgradeOverlayHost() {
  const { flow } = useProUpgradeFlow();
  const [View, setView] = useState<ComponentType | null>(null);
  const needed = flow.status !== 'idle';

  useEffect(() => {
    if (!needed || View) {
      return;
    }
    let cancelled = false;
    void import('@/features/pro/components/ProUpgradeOverlay').then((mod) => {
      if (!cancelled) {
        setView(() => mod.ProUpgradeOverlay);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needed, View]);

  if (!View) {
    return null;
  }
  return <View />;
}

export const Default = ({
  className,
  meta,
  children,
  hideFooter,
  topBanner,
}: IDefaultProps) => {
  return (
    <div
      className={cn('flex min-h-screen flex-col justify-between', className)}
    >
      {meta}
      <OutdatedBrowserWarningHost />
      {topBanner}
      <Header />
      <div className="flex flex-1 flex-col">{children}</div>
      {!hideFooter && <Footer />}
      <ProUpgradeOverlayHost />
    </div>
  );
};
