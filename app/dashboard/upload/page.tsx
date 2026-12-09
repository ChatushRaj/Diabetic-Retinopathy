import DashboardLayout from "@/components/layout/dashboard-layout"
import UploadForm from "@/components/upload/upload-form"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function UploadPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analyse an OCT scan</h1>
          <p className="text-muted-foreground">Upload a retinal OCT B-scan to screen for CNV, diabetic macular edema and drusen</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Upload Image</CardTitle>
            <CardDescription>Select an OCT B-scan (JPG or PNG) from your device</CardDescription>
          </CardHeader>
          <CardContent>
            <UploadForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Guidelines for Optimal Results</CardTitle>
            <CardDescription>Follow these guidelines to ensure accurate analysis</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-inside list-disc space-y-2 text-sm">
              <li>Use a single foveal-centred OCT B-scan (Spectralis-style greyscale cross-section)</li>
              <li>Colour fundus photos are not supported: the model was trained on OCT only</li>
              <li>Crop out device overlays and patient names before uploading</li>
              <li>Supported formats: JPG and PNG, up to 10 MB</li>
              <li>Results support, not replace, an ophthalmologist&apos;s reading</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  )
}
