import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Reservas de Horas | Dirección de Tránsito - Municipalidad de Lebu",
  description:
    "Sistema de reservas de horas online para trámites de licencias de conducir de la Dirección de Tránsito de la Ilustre Municipalidad de Lebu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${geistSans.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-slate-100 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
