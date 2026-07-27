import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/devgate";

/** La página de demo solo existe en desarrollo. */
export default function DemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!devPagesEnabled()) notFound();
  return <>{children}</>;
}
