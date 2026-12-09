"use client"

import type React from "react"

import { useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import { AlertCircle, FileImage, Loader2, Upload } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"

export default function UploadForm() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [patientRef, setPatientRef] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const { toast } = useToast()

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("")
    const file = e.target.files?.[0] || null

    if (!file) {
      setSelectedFile(null)
      setPreview(null)
      return
    }

    // Check file type
    if (!file.type.match("image/jpeg") && !file.type.match("image/png")) {
      setError("Please select a JPG or PNG OCT image")
      setSelectedFile(null)
      setPreview(null)
      return
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError("File size exceeds 10MB limit")
      setSelectedFile(null)
      setPreview(null)
      return
    }

    setSelectedFile(file)

    // Create preview
    const reader = new FileReader()
    reader.onloadend = () => {
      setPreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile) {
      setError("Please select an OCT image to analyse")
      return
    }
    setIsLoading(true)
    setError("")
    try {
      const scan = await api.analyse(selectedFile, patientRef)
      toast({ title: `Result: ${scan.prediction.label}`, description: `${(scan.prediction.confidence * 100).toFixed(1)}% confidence` })
      router.push(`/dashboard/results?id=${scan.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed. Please try again.")
      setIsLoading(false)
    }
  }

  const triggerFileInput = () => {
    fileInputRef.current?.click()
  }

  return (
    <form onSubmit={handleUpload} className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div
        className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 ${
          preview ? "border-gray-300" : "border-gray-300 hover:border-primary"
        }`}
        onClick={!preview ? triggerFileInput : undefined}
        style={{ cursor: !preview ? "pointer" : "default" }}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/jpeg,image/png"
          className="hidden"
        />

        {preview ? (
          <div className="space-y-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="OCT scan preview" className="mx-auto max-h-64 w-full max-w-md rounded-lg bg-black object-contain" />
            <div className="text-sm font-medium">{selectedFile?.name}</div>
            <Button type="button" variant="outline" size="sm" onClick={triggerFileInput}>
              Change Image
            </Button>
          </div>
        ) : (
          <div className="space-y-2 text-center">
            <FileImage className="mx-auto h-12 w-12 text-gray-400" />
            <div className="text-sm font-medium">Click to select or drag and drop</div>
            <div className="text-xs text-muted-foreground">JPG or PNG (max. 10MB)</div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="patientRef">Patient reference (optional)</Label>
        <Input id="patientRef" value={patientRef} onChange={(e) => setPatientRef(e.target.value)}
          placeholder="e.g. MRN-20431 — avoid names" maxLength={64} />
      </div>

      <Button type="submit" className="w-full" disabled={!selectedFile || isLoading}>
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Analysing…
          </>
        ) : (
          <>
            <Upload className="mr-2 h-4 w-4" />
            Analyse scan
          </>
        )}
      </Button>
    </form>
  )
}
