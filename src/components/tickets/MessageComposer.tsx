"use client"

import { useState, useTransition } from "react"
import { sendReply } from "@/actions/tickets"
import { RichTextEditor } from "@/components/shared/RichTextEditor"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { cannedResponses } from "@/lib/canned-responses"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Send, StickyNote } from "lucide-react"
import { AttachmentUploader } from "@/components/tickets/AttachmentUploader"

type PendingAttachment = { filename: string; storageKey: string; sizeBytes: number; contentType: string }

export function MessageComposer({ ticketId, isCustomer = false }: { ticketId: string; isCustomer?: boolean }) {
  const [bodyHtml, setBodyHtml] = useState("")
  const [bodyText, setBodyText] = useState("")
  const [isNote, setIsNote] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [key, setKey] = useState(0) // Force re-mount editor on send
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])

  function handleSend() {
    if (!bodyText.trim()) return
    setError("")

    startTransition(async () => {
      const result = await sendReply({ ticketId, bodyHtml, bodyText, isInternalNote: isNote, attachments })
      if (result.success) {
        setBodyHtml("")
        setBodyText("")
        setIsNote(false)
        setKey((k) => k + 1)
        setAttachments([])
      } else {
        setError(result.error)
      }
    })
  }

  function insertCanned(id: string | null) {
    if (!id) return
    const response = cannedResponses.find((r) => r.id === id)
    if (!response) return
    setBodyHtml(`<p>${response.body.replace(/\n/g, "</p><p>")}</p>`)
    setBodyText(response.body)
    setKey((k) => k + 1)
  }

  return (
    <div className={cn("rounded-lg border", isNote && "border-amber-300 dark:border-amber-700")}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        {!isCustomer && (
          <Button
            type="button"
            variant={isNote ? "default" : "ghost"}
            size="sm"
            onClick={() => setIsNote(!isNote)}
            className={cn("gap-1", isNote && "bg-amber-500 hover:bg-amber-600")}
          >
            <StickyNote className="h-3.5 w-3.5" />
            {isNote ? "Internal Note" : "Reply"}
          </Button>
        )}
        {!isCustomer && (
          <Select onValueChange={insertCanned}>
            <SelectTrigger className="h-8 w-[160px] text-xs">
              <SelectValue placeholder="Canned response" />
            </SelectTrigger>
            <SelectContent>
              {cannedResponses.map((r) => (
                <SelectItem key={r.id} value={r.id}>{r.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <RichTextEditor
        key={key}
        content={bodyHtml}
        onChange={(html, text) => { setBodyHtml(html); setBodyText(text) }}
        placeholder={isNote ? "Write an internal note..." : "Type your reply..."}
      />

      {error && <p className="px-3 py-1 text-sm text-destructive">{error}</p>}

      <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
        <AttachmentUploader onUploaded={(att) => setAttachments((prev) => [...prev, att])} />
        <Button onClick={handleSend} disabled={isPending || !bodyText.trim()} size="sm" className="gap-1">
          <Send className="h-3.5 w-3.5" />
          {isPending ? "Sending..." : isNote ? "Add Note" : "Send Reply"}
        </Button>
      </div>
    </div>
  )
}
