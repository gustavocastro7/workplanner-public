import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

interface FieldLabelProps {
  htmlFor: string
  required?: boolean
  children: React.ReactNode
}

export function FieldLabel({ htmlFor, required = false, children }: FieldLabelProps) {
  return (
    <Label
      htmlFor={htmlFor}
      data-required={required ? "true" : undefined}
      data-optional={required ? undefined : "true"}
    >
      {children}
    </Label>
  )
}

interface FieldProps {
  label: string
  htmlFor: string
  required?: boolean
  className?: string
  children: React.ReactNode
}

export function Field({ label, htmlFor, required = false, className, children }: FieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <FieldLabel htmlFor={htmlFor} required={required}>
        {label}
      </FieldLabel>
      {children}
    </div>
  )
}
