"use client"

import { Fragment, useEffect, useState } from "react"
import DashboardLayout from "@/components/layout/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle, Loader2 } from "lucide-react"
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { api, type Metrics } from "@/lib/api"

const pct = (v: number) => `${(v * 100).toFixed(2)}%`

export default function PerformancePage() {
  const [m, setM] = useState<Metrics | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    api.metrics().then(setM).catch((e) => setError(e.message))
  }, [])

  const curves = m ? m.history.accuracy.map((_, i) => ({
    epoch: i + 1,
    train: m.history.accuracy[i], validation: m.history.val_accuracy[i],
    trainLoss: m.history.loss[i], valLoss: m.history.val_loss[i],
  })) : []
  const cm = m?.confusion_matrix ?? []
  const rowTotals = cm.map((r) => r.reduce((a, b) => a + b, 0))
  const perClass = m ? m.classes.map((c, i) => {
    const tp = cm[i][i]
    const predicted = cm.reduce((a, r) => a + r[i], 0)
    const precision = predicted ? tp / predicted : 0
    const recall = rowTotals[i] ? tp / rowTotals[i] : 0
    return { code: c, label: m.classDetails[i]?.label ?? c, precision, recall,
      f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0, auc: m.roc_auc[c] }
  }) : []

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Model performance</h1>
          <p className="text-muted-foreground">Measured on the held-out OCT2017 test set (patients not seen in training)</p>
        </div>

        {error && (
          <Card><CardContent className="flex items-center gap-3 py-6 text-red-700"><AlertCircle className="h-5 w-5" />{error}</CardContent></Card>
        )}
        {!m && !error && <div className="flex justify-center py-16"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>}

        {m && (
          <>
            <div className="grid gap-6 md:grid-cols-4">
              {[
                ["Test accuracy", pct(m.test_accuracy)],
                ["Macro F1", m.macro_f1.toFixed(3)],
                ["Test images", m.test_images.toLocaleString()],
                ["Training images", m.train_counts.reduce((a, b) => a + b, 0).toLocaleString()],
              ].map(([k, v]) => (
                <Card key={k}>
                  <CardHeader className="pb-2"><CardDescription>{k}</CardDescription>
                    <CardTitle className="text-3xl tabular-nums">{v}</CardTitle></CardHeader>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Confusion matrix</CardTitle>
                  <CardDescription>Rows are the true class, columns the model's prediction</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-1 text-center text-sm" style={{ gridTemplateColumns: `7rem repeat(${m.classes.length}, minmax(0, 1fr))` }}>
                    <div />
                    {m.classes.map((c) => <div key={c} className="pb-1 text-xs font-medium text-muted-foreground">{c}</div>)}
                    {cm.map((row, i) => (
                      <Fragment key={i}>
                        <div className="flex items-center justify-end pr-2 text-xs font-medium text-muted-foreground">{m.classes[i]}</div>
                        {row.map((v, j) => {
                          const share = rowTotals[i] ? v / rowTotals[i] : 0
                          return (
                            <div key={j} className="rounded py-3 tabular-nums"
                              style={{ background: i === j ? `rgba(37, 99, 235, ${0.15 + share * 0.75})` : share > 0 ? `rgba(220, 38, 38, ${0.1 + share * 2})` : "#f9fafb",
                                color: i === j && share > 0.5 ? "white" : "#111827" }}>
                              {v}
                            </div>
                          )
                        })}
                      </Fragment>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Per-class results</CardTitle>
                  <CardDescription>Precision, recall, F1 and one-vs-rest ROC AUC</CardDescription>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 font-medium">Class</th><th className="font-medium">Precision</th>
                      <th className="font-medium">Recall</th><th className="font-medium">F1</th><th className="font-medium">AUC</th></tr></thead>
                    <tbody>
                      {perClass.map((r) => (
                        <tr key={r.code} className="border-b last:border-0">
                          <td className="py-2"><div className="font-medium">{r.code}</div><div className="text-xs text-muted-foreground">{r.label}</div></td>
                          <td className="tabular-nums">{pct(r.precision)}</td><td className="tabular-nums">{pct(r.recall)}</td>
                          <td className="tabular-nums">{r.f1.toFixed(3)}</td><td className="tabular-nums">{r.auc?.toFixed(3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Training curves</CardTitle>
                <CardDescription>Epochs 1–3 train the new classifier head; later epochs fine-tune the top MobileNetV2 layers</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 lg:grid-cols-2">
                {[
                  { title: "Accuracy", a: "train", b: "validation", fmt: (v: number) => `${(v * 100).toFixed(0)}%` },
                  { title: "Loss", a: "trainLoss", b: "valLoss", fmt: (v: number) => v.toFixed(2) },
                ].map((c) => (
                  <div key={c.title} className="h-72">
                    <p className="mb-2 text-sm font-medium">{c.title}</p>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={curves} margin={{ top: 5, right: 16, left: 0, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="epoch" tickLine={false} />
                        <YAxis tickFormatter={c.fmt} tickLine={false} width={48} domain={["auto", "auto"]} />
                        <Tooltip formatter={(v) => c.fmt(Number(v))} labelFormatter={(l) => `Epoch ${l}`} />
                        <Legend />
                        <Line type="monotone" dataKey={c.a} name="Train" stroke="#2563eb" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey={c.b} name="Validation" stroke="#d97706" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>About the model</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>{m.model}. Dataset: {m.dataset}.</p>
                <p>Training images per class: {m.classes.map((c, i) => `${c} ${m.train_counts[i].toLocaleString()}`).join(", ")}. Class weights compensate for the imbalance.</p>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
