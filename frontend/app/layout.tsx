import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
export const metadata: Metadata = { title:"CollabAI", description:"An AI whiteboard for ideas, systems, and strategy." };
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}<Toaster richColors position="bottom-right"/></body></html>;
}
