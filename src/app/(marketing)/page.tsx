import Link from "next/link"
import { Zap } from "lucide-react"

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <Zap className="h-12 w-12 text-primary" />
      <h1 className="text-4xl font-bold">PulseDesk</h1>
      <p className="max-w-md text-lg text-muted-foreground">
        AI-powered customer support workspace. Resolve issues faster with intelligent automation.
      </p>
      <div className="flex gap-4">
        <Link
          href="/login"
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Sign In
        </Link>
        <Link
          href="/kb"
          className="inline-flex h-10 items-center justify-center rounded-md border bg-background px-6 text-sm font-medium hover:bg-accent"
        >
          Knowledge Base
        </Link>
      </div>
    </div>
  )
}
