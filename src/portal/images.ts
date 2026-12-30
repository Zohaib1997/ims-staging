const MAX_SIDE = 1600 // phone photos are huge — downscale before sending

// read an image file and re-encode it as a ≤1600px JPEG data URL
export function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => resolve(reader.result as string) // not decodable here — send as-is
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

// the image files of a file input, shrunk
export async function shrinkAll(files: FileList | null): Promise<string[]> {
  const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'))
  return Promise.all(list.map(shrink))
}
