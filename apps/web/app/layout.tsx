import type { Metadata, Viewport } from 'next';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './globals.css';
import { SessionProvider } from '@/lib/session';

export const metadata: Metadata = {
  title: 'FuNPath — Learn. Play. Create. Share. Build.',
  description: 'Lessons, quizzes, games, a business simulator and a creative studio for learners from KG to adult.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-48.png', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#FFC83D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
