import type { Metadata } from 'next';
import { Chakra_Petch, IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import './globals.css';
import { MotionPreferenceSync } from '@/components/shared/MotionPreferenceSync';

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-chakra-petch',
  display: 'swap',
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MOIRAI — The living map of technology',
  description:
    'An open-source, local-first interactive technology atlas connecting hardware, operating systems, software, AI, databases, networking, cloud, and robotics.',
  openGraph: {
    title: 'MOIRAI — The living map of technology',
    description:
      'Explore how hardware, software, AI, networking, databases, robotics, and cloud infrastructure connect.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MOIRAI — The living map of technology',
    description:
      'An open-source, local-first interactive technology atlas.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} dark`}
    >
      <body className="font-sans antialiased bg-[#090b0e] text-[#e6eaf0]" suppressHydrationWarning>
        <MotionPreferenceSync />
        {children}
      </body>
    </html>
  );
}
