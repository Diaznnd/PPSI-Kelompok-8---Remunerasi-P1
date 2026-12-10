import { RouterProvider } from "react-router-dom"
import { ThemeProvider } from "next-themes"
import { AuthProvider } from "@/context/AuthContext"
import { router } from "@/routes"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="siremun-tema" disableTransitionOnChange>
      <AuthProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}