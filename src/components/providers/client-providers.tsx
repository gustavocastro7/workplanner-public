"use client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}