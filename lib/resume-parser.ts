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
  // Dynamically import pdfjs to avoid SSR issues
  const pdfjsLib = await import("pdfjs-dist")
  
  // Set worker — use CDN for simplicity
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`

  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise

  const textParts: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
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
