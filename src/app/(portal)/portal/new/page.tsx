"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createTicket } from "@/actions/tickets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export default function NewTicketPage() {
  const router = useRouter()
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError("")
    const formData = new FormData(e.currentTarget)

    startTransition(async () => {
      const result = await createTicket({
        subject: formData.get("subject") as string,
        body: formData.get("body") as string,
        priority: formData.get("priority") as string,
        channel: "portal",
      })
      if (result.success) {
        router.push("/portal")
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Submit a Ticket</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        <div className="space-y-2">
          <label htmlFor="subject" className="text-sm font-medium">Subject</label>
          <Input id="subject" name="subject" placeholder="Briefly describe your issue" required minLength={3} />
        </div>

        <div className="space-y-2">
          <label htmlFor="priority" className="text-sm font-medium">Priority</label>
          <Select name="priority" defaultValue="medium">
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label htmlFor="body" className="text-sm font-medium">Description</label>
          <Textarea id="body" name="body" placeholder="Describe your issue in detail..." rows={6} required minLength={10} />
        </div>

        <Button type="submit" disabled={isPending} className="w-full">
          {isPending ? "Submitting..." : "Submit Ticket"}
        </Button>
      </form>
    </div>
  )
}
