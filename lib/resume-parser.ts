// Resume parser: extracts raw text from PDF and DOCX files, client-side only.
// The raw text is then passed to AI for structured JSON extraction.

export async function extractTextFromFile(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase()

  if (ext === "pdf") {
    return extractFromPDF(file)
  } else if (ext === "docx" || ext === "doc") {
    return extractFromDOCX(file)
  } else {
    throw new Error("Unsupported file format. Please upload a PDF or DOCX file.")
  }
}

async function extractFromPDF(file: File): Promise<string> {
  // Load pdf.js from CDN to bypass Next.js Webpack chunking issues with pdfjs-dist
  if (!(window as any).pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script")
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"
      script.onload = () => resolve()
      script.onerror = () => reject(new Error("Failed to load PDF.js"))
      document.head.appendChild(script)
    })
  }
  
  const pdfjsLib = (window as any).pdfjsLib
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"

  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise

  const textParts: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item: any) => ("str" in item ? item.str : ""))
      .join(" ")
    textParts.push(pageText)
  }

  return textParts.join("\n").trim()
}

async function extractFromDOCX(file: File): Promise<string> {
  const mammoth = await import("mammoth")
  const arrayBuffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer })
  return result.value.trim()
}
