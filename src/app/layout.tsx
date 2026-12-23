import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { TrackingBanner } from '@/components/trips/TrackingBanner';
import { DatabaseProvider } from '@/providers/DatabaseProvider';

export const metadata: Metadata = {
  title: 'MotoCare',
  description: 'Motorcycle maintenance reminders, service logbook and GPS trips.',
  manifest: '/manifest.json',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'MotoCare', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#16181d', viewportFit: 'cover', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>
          <DatabaseProvider>
            <TrackingBanner />
            {children}
          </DatabaseProvider>
        </AppShell>
      </body>
    </html>
  );
}
