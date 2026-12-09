"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertTriangle, BarChart3, Eye, Upload } from "lucide-react"
import { api, formatDate, getUser, SEVERITY_STYLE, type Scan } from "@/lib/api"

export default function DashboardPage() {
  const [scans, setScans] = useState<Scan[] | null>(null)
  const [model, setModel] = useState<string>("")
  const [name, setName] = useState("")

  useEffect(() => {
    setName(getUser()?.name ?? "")
    api.scans().then((d) => setScans(d.scans)).catch(() => setScans([]))
    api.health().then((h) => setModel(h.model_status)).catch(() => setModel("offline"))
  }, [])

  const urgent = scans?.filter((s) => s.prediction.severity === "urgent").length ?? 0

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{name ? `Welcome, ${name}` : "Dashboard"}</h1>
          <p className="text-muted-foreground">Retinal OCT screening for CNV, diabetic macular edema and drusen</p>
        </div>

        {model && model !== "ready" && (
          <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5" />
            {model === "offline"
              ? "The analysis server is not reachable. Start the backend (see README)."
              : "The backend is running without a model file, so scans cannot be analysed."}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2"><CardDescription>Scans analysed</CardDescription>
              <CardTitle className="text-4xl tabular-nums">{scans?.length ?? "–"}</CardTitle></CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardDescription>Flagged for urgent referral</CardDescription>
              <CardTitle className="text-4xl tabular-nums text-red-700">{scans ? urgent : "–"}</CardTitle></CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardDescription>Model</CardDescription>
              <CardTitle className="text-xl">MobileNetV2 · OCT</CardTitle></CardHeader>
            <CardContent>
              <Link href="/dashboard/performance" className="text-sm text-primary hover:underline">See test-set performance</Link>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {[
            { title: "Upload scan", text: "Analyse a new OCT B-scan", href: "/dashboard/upload", icon: Upload, cta: "Upload image" },
            { title: "Scan history", text: "Open earlier results", href: "/dashboard/results", icon: Eye, cta: "View history" },
            { title: "Model performance", text: "Accuracy, confusion matrix, ROC AUC", href: "/dashboard/performance", icon: BarChart3, cta: "View metrics" },
          ].map((c, i) => (
            <Card key={c.title}>
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2"><c.icon className="h-5 w-5 text-primary" />{c.title}</CardTitle>
                <CardDescription>{c.text}</CardDescription></CardHeader>
              <CardContent>
                <Link href={c.href}><Button className="w-full" variant={i === 0 ? "default" : "outline"}>{c.cta}</Button></Link>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent scans</CardTitle>
            <CardDescription>Your five latest analyses</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {scans && scans.length === 0 && <p className="py-4 text-sm text-muted-foreground">No scans yet.</p>}
            {scans?.slice(0, 5).map((s) => (
              <Link key={s.id} href={`/dashboard/results?id=${s.id}`} className="flex items-center justify-between py-3 hover:bg-gray-50">
                <div>
                  <p className="font-medium">{s.patientRef || s.filename}</p>
                  <p className="text-sm text-muted-foreground">{formatDate(s.createdAt)}</p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${SEVERITY_STYLE[s.prediction.severity].badge}`}>
                  {s.prediction.label}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  )
}
