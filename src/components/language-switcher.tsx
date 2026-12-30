"use client"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useLocale } from "@/lib/i18n"

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale()
  return (
    <Select value={locale} onValueChange={(v) => setLocale(v as "pt-BR" | "en-US")}>
      <SelectTrigger className="w-[120px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="pt-BR">Português</SelectItem>
        <SelectItem value="en-US">English</SelectItem>
      </SelectContent>
    </Select>
  )
}