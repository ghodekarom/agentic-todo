import type { Metadata } from 'next';
import { Bricolage_Grotesque, Public_Sans, IBM_Plex_Mono } from 'next/font/google';
import { getClientEnv } from '@/lib/env';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-bricolage',
  display: 'swap',
});

const publicSans = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-public-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

const clientEnv = getClientEnv();

export const metadata: Metadata = {
  title: `${clientEnv.NEXT_PUBLIC_APP_NAME} — Smart Task & AI Workspace`,
  description: 'Organize tasks in Classic mode or collaborate with your Todo AI assistant.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bricolage.variable} ${publicSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-screen bg-app text-ink antialiased">{children}</body>
    </html>
  );
}
