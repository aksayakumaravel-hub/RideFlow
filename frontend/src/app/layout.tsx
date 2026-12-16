import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'RideFlow | Real-Time Cab Booking & Ride-Hailing Platform',
  description:
    'Book instant multi-stop rides, track drivers live on the map, pay securely with Stripe, and manage trips in real time.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <AuthProvider>
          <SocketProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
          </SocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
