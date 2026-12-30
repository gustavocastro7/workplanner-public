export async function resizeImage(
  file: File,
  maxWidth = 1600,
  quality = 0.75,
  format = "image/webp",
): Promise<Blob> {
  const img = await loadImage(file)
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")!

  const ratio = Math.min(maxWidth / img.width, 1)
  canvas.width = img.width * ratio
  canvas.height = img.height * ratio

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob!),
      format,
      quality,
    )
  })
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}