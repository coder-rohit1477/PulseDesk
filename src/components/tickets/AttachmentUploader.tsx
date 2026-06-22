"use client"

import { useState, useRef } from "react"
import { Paperclip, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getUploadUrl, saveAttachment } from "@/lib/s3"

type PendingFile = {
  file: File
  status: "pending" | "uploading" | "done" | "error"
  storageKey?: string
}

export function AttachmentUploader({
  messageId,
  onUploaded,
}: {
  messageId?: string
  onUploaded?: (attachment: { filename: string; storageKey: string; sizeBytes: number; contentType: string }) => void
}) {
  const [files, setFiles] = useState<PendingFile[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFiles(fileList: FileList) {
    const newFiles = Array.from(fileList).map((file) => ({ file, status: "pending" as const }))
    setFiles((prev) => [...prev, ...newFiles])

    for (const pf of newFiles) {
      try {
        setFiles((prev) => prev.map((f) => f.file === pf.file ? { ...f, status: "uploading" } : f))

        // Get upload URL
        const res = await fetch(`/api/upload?key=${encodeURIComponent(`attachments/${Date.now()}-${pf.file.name}`)}`, {
          method: "POST",
          body: (() => { const fd = new FormData(); fd.append("file", pf.file); return fd })(),
        })

        if (!res.ok) throw new Error("Upload failed")
        const { storageKey } = await res.json()

        setFiles((prev) => prev.map((f) => f.file === pf.file ? { ...f, status: "done", storageKey } : f))
        onUploaded?.({ filename: pf.file.name, storageKey, sizeBytes: pf.file.size, contentType: pf.file.type })
      } catch {
        setFiles((prev) => prev.map((f) => f.file === pf.file ? { ...f, status: "error" } : f))
      }
    }
  }

  function removeFile(file: File) {
    setFiles((prev) => prev.filter((f) => f.file !== file))
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
        accept="image/*,.pdf,.zip,.txt,.json,.csv"
      />
      <Button type="button" variant="ghost" size="sm" onClick={() => inputRef.current?.click()} className="gap-1">
        <Paperclip className="h-3.5 w-3.5" />
        Attach
      </Button>
      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((pf, i) => (
            <span key={i} className="flex items-center gap-1 rounded border px-2 py-1 text-xs">
              📎 {pf.file.name}
              {pf.status === "uploading" && <span className="text-muted-foreground">uploading...</span>}
              {pf.status === "error" && <span className="text-destructive">failed</span>}
              <button onClick={() => removeFile(pf.file)} className="ml-1 hover:text-destructive">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
