import { UploadedPhoto } from '@/components/bulk-uploader'

export function autoGroupByDate(photos: Array<{ date: Date | string | number }>): Array<{ date: string; photos: UploadedPhoto[] }> {
  const groups: Record<string, UploadedPhoto[]> = {}
  photos.forEach((p) => {
    const date = new Date(p.date as any)
    const key = date.toISOString().split('T')[0]
    if (!groups[key]) groups[key] = []
    groups[key].push(p as any)
  })
  return Object.entries(groups).map(([date, data]) => ({ date, photos: data }))
}
