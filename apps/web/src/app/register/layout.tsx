import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Criar conta",
  description: `Crie sua conta no ${BRAND.name}.`,
};

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
