"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { AlertCircle, ArrowLeft, Loader2, Upload } from "lucide-react"
import { api, formatDate, imageSrc, SEVERITY_STYLE, type Scan } from "@/lib/api"

function ScanDetail({ scan }: { scan: Scan }) {
  const style = SEVERITY_STYLE[scan.prediction.severity]
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{scan.patientRef ? `Patient ${scan.patientRef}` : "OCT scan"}</CardTitle>
          <CardDescription>{scan.filename} · {formatDate(scan.createdAt)}</CardDescription>
        </CardHeader>
        <CardContent>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageSrc(scan)} alt="Uploaded OCT scan" className="w-full rounded-lg bg-black object-contain" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Model finding</CardTitle>
          <CardDescription>MobileNetV2 trained on 83,484 OCT scans (Kermany OCT2017)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className={`rounded-lg border p-4 ${style.ring}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-semibold">{scan.prediction.label}</h3>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${style.badge}`}>{style.text}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {(scan.prediction.confidence * 100).toFixed(1)}% confidence ({scan.prediction.code})
            </p>
            <p className="mt-3 text-sm">{scan.prediction.advice}</p>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-medium">Probability per class</h4>
            {scan.probabilities.map((p) => (
              <div key={p.code} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span>{p.label}</span>
                  <span className="tabular-nums">{(p.value * 100).toFixed(1)}%</span>
                </div>
                <Progress value={p.value * 100} className="h-2" />
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Decision support only. A qualified ophthalmologist must confirm every finding.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function History({ scans }: { scans: Scan[] }) {
  if (scans.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No scans yet</CardTitle>
          <CardDescription>Upload an OCT image to get the first result.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/dashboard/upload"><Button><Upload className="mr-2 h-4 w-4" />Upload a scan</Button></Link>
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>All scans</CardTitle>
        <CardDescription>{scans.length} scan{scans.length === 1 ? "" : "s"} analysed with your account</CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {scans.map((s) => (
          <Link key={s.id} href={`/dashboard/results?id=${s.id}`}
            className="flex items-center justify-between gap-4 py-3 hover:bg-gray-50">
            <div className="min-w-0">
              <p className="truncate font-medium">{s.patientRef || s.filename}</p>
              <p className="text-sm text-muted-foreground">{formatDate(s.createdAt)}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${SEVERITY_STYLE[s.prediction.severity].badge}`}>
              {s.prediction.label} · {(s.prediction.confidence * 100).toFixed(0)}%
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}

export default function ResultsDisplay() {
  const params = useSearchParams()
  const router = useRouter()
  const id = params.get("id")
  const [scan, setScan] = useState<Scan | null>(null)
  const [scans, setScans] = useState<Scan[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    setError("")
    if (id) {
      setScan(null)
      api.scan(id).then(setScan).catch((e) => setError(e.message))
    } else {
      api.scans().then((d) => setScans(d.scans)).catch((e) => setError(e.message))
    }
  }, [id])

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-6 text-red-700">
          <AlertCircle className="h-5 w-5" /> {error}
        </CardContent>
      </Card>
    )
  }
  if (id && !scan) {
    return <div className="flex justify-center py-16"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
  }
  if (id && scan) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => router.push("/dashboard/results")}>
          <ArrowLeft className="mr-2 h-4 w-4" />All scans
        </Button>
        <ScanDetail scan={scan} />
      </div>
    )
  }
  if (!scans) {
    return <div className="flex justify-center py-16"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
  }
  return <History scans={scans} />
}
