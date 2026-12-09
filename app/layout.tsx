import type React from "react"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import "@fontsource-variable/inter"
import "./globals.css"

export const metadata = {
  title: "RetinaScan OCT",
  description: "Retinal OCT classification (CNV, DME, drusen, normal) with MobileNetV2",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="light">
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
