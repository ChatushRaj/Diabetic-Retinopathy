import { Suspense } from "react"
import DashboardLayout from "@/components/layout/dashboard-layout"
import ResultsDisplay from "@/components/results/results-display"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const CLASSES = [
  { code: "CNV", name: "Choroidal neovascularization", text: "Abnormal vessels growing under the retina; the wet form of AMD. Urgent referral.", tone: "bg-red-50 text-red-800" },
  { code: "DME", name: "Diabetic macular edema", text: "Fluid in the macula from diabetic retinopathy, the main cause of vision loss in diabetes. Urgent referral.", tone: "bg-red-50 text-red-800" },
  { code: "DRUSEN", name: "Drusen", text: "Yellow deposits under the retina, an early sign of AMD. Routine follow-up.", tone: "bg-amber-50 text-amber-800" },
  { code: "NORMAL", name: "Normal", text: "Healthy retinal layers with a preserved foveal contour.", tone: "bg-emerald-50 text-emerald-800" },
]

export default function ResultsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Scan results</h1>
          <p className="text-muted-foreground">Findings for each OCT scan you have analysed</p>
        </div>

        <Suspense fallback={null}>
          <ResultsDisplay />
        </Suspense>

        <Card>
          <CardHeader>
            <CardTitle>What the four classes mean</CardTitle>
            <CardDescription>The model sorts each OCT B-scan into one of these categories</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {CLASSES.map((c) => (
              <div key={c.code} className={`rounded-lg p-4 ${c.tone}`}>
                <div className="text-xs font-semibold">{c.code}</div>
                <h3 className="font-medium text-gray-900">{c.name}</h3>
                <p className="mt-1 text-xs text-gray-700">{c.text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  )
}
